import crypto from 'node:crypto';
import type {
  AgentConfig,
  AgentRunResult,
  AgentStep,
  ChatMessage,
  ConfirmationHandler,
  StepListener,
  ToolCallRequest,
  ToolContext,
  ToolExecutionResult,
} from '../types/index.js';
import { callOpenAICompatibleLlm } from '../llm/client.js';
import { AuditLogger } from '../security/audit.js';
import { BudgetExceededError, BudgetTracker, estimateTokens } from '../security/budget.js';
import { ToolRegistry } from '../tools/registry.js';
import { ConversationMemory } from './memory.js';
import { planOfflineActions } from './offline-planner.js';

export interface RunOptions {
  confirmHandler?: ConfirmationHandler;
  onStep?: StepListener;
}

const SYSTEM_PROMPT = `You are claw-ops, a local, privacy-first AI Agent and Task Assistant.
You operate strictly inside the user's sandboxed workspace.
Use the provided tools whenever you need to read/search workspace files, manage tasks/notes, extract structured data, or invoke plugins.
Be concise, accurate, and cite exact file paths or task IDs returned by tools.`;

export class ClawOpsAgent {
  private readonly config: AgentConfig;
  private readonly registry: ToolRegistry;
  private readonly memory: ConversationMemory;
  private readonly audit: AuditLogger;

  constructor(config: AgentConfig, registry: ToolRegistry, memory?: ConversationMemory) {
    this.config = config;
    this.registry = registry;
    this.memory = memory ?? new ConversationMemory(40);
    this.audit = new AuditLogger(config.workspaceDir);
  }

  public getConfig(): AgentConfig {
    return this.config;
  }

  public getMemory(): ConversationMemory {
    return this.memory;
  }

  public getAuditLogger(): AuditLogger {
    return this.audit;
  }

  public async run(userInput: string, options: RunOptions = {}): Promise<AgentRunResult> {
    const runId = `run_${crypto.randomBytes(4).toString('hex')}`;
    const budget = new BudgetTracker(this.config.budget);
    const steps: AgentStep[] = [];
    const emit = (step: AgentStep): void => {
      steps.push(step);
      options.onStep?.(step);
    };

    const toolContext: ToolContext = {
      workspaceDir: this.config.workspaceDir,
      allowedExtensions: this.config.allowedExtensions,
      runId,
    };

    // Ensure system prompt is present in memory
    const existing = this.memory.getAll();
    if (existing.length === 0 || existing[0].role !== 'system') {
      this.memory.add({ role: 'system', content: SYSTEM_PROMPT });
    }
    this.memory.add({ role: 'user', content: userInput });

    const tools = this.registry.list();

    // Offline deterministic mode
    if (this.config.llm.provider === 'offline') {
      try {
        const stepNum = budget.beginStep();
        budget.addTokens(estimateTokens(userInput));
        const plan = planOfflineActions(userInput, tools);

        if (plan.toolCalls.length === 0) {
          const answer = plan.directAnswer ?? 'No action taken.';
          budget.addTokens(estimateTokens(answer));
          this.memory.add({ role: 'assistant', content: answer });
          emit({
            step: stepNum,
            type: 'answer',
            timestamp: new Date().toISOString(),
            content: answer,
            tokensUsed: budget.snapshot().tokensUsed,
          });
          return {
            runId,
            provider: 'offline',
            model: this.config.llm.model,
            answer,
            steps,
            budget: budget.snapshot(),
            aborted: false,
          };
        }

        const summaries: string[] = [];
        for (const call of plan.toolCalls) {
          const res = await this.executeToolWithGuardrails(
            call,
            stepNum,
            toolContext,
            emit,
            options.confirmHandler
          );
          summaries.push(this.formatOfflineToolResult(call.name, res));
        }

        const answer = summaries.join('\n\n');
        budget.addTokens(estimateTokens(answer));
        this.memory.add({ role: 'assistant', content: answer });

        emit({
          step: stepNum,
          type: 'answer',
          timestamp: new Date().toISOString(),
          content: answer,
          tokensUsed: budget.snapshot().tokensUsed,
        });

        return {
          runId,
          provider: 'offline',
          model: this.config.llm.model,
          answer,
          steps,
          budget: budget.snapshot(),
          aborted: false,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        emit({
          step: budget.snapshot().stepsUsed,
          type: 'error',
          timestamp: new Date().toISOString(),
          content: msg,
        });
        return {
          runId,
          provider: 'offline',
          model: this.config.llm.model,
          answer: `Run aborted: ${msg}`,
          steps,
          budget: budget.snapshot(),
          aborted: true,
          abortReason: msg,
        };
      }
    }

    // LLM ReAct / Tool-Calling Loop
    try {
      while (budget.canContinue()) {
        const stepNum = budget.beginStep();
        const messages = this.memory.getAll();
        const llmRes = await callOpenAICompatibleLlm(this.config.llm, messages, tools);
        budget.addTokens(llmRes.tokensUsed);

        if (llmRes.toolCalls.length === 0) {
          const answer = llmRes.content || 'Completed.';
          this.memory.add({ role: 'assistant', content: answer });
          emit({
            step: stepNum,
            type: 'answer',
            timestamp: new Date().toISOString(),
            content: answer,
            tokensUsed: llmRes.tokensUsed,
          });
          return {
            runId,
            provider: this.config.llm.provider,
            model: this.config.llm.model,
            answer,
            steps,
            budget: budget.snapshot(),
            aborted: false,
          };
        }

        // Record assistant message with tool_calls
        const assistantMsg: ChatMessage = {
          role: 'assistant',
          content: llmRes.content || '',
          tool_calls: llmRes.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: {
              name: tc.name,
              arguments: JSON.stringify(tc.arguments),
            },
          })),
        };
        this.memory.add(assistantMsg);

        if (llmRes.content) {
          emit({
            step: stepNum,
            type: 'thought',
            timestamp: new Date().toISOString(),
            content: llmRes.content,
            tokensUsed: llmRes.tokensUsed,
          });
        }

        for (const call of llmRes.toolCalls) {
          const result = await this.executeToolWithGuardrails(
            call,
            stepNum,
            toolContext,
            emit,
            options.confirmHandler
          );
          const toolContent = JSON.stringify(result);
          budget.addTokens(estimateTokens(toolContent));
          this.memory.add({
            role: 'tool',
            tool_call_id: call.id,
            name: call.name,
            content: toolContent,
          });
        }
      }

      throw new BudgetExceededError(
        `Step budget exhausted (${this.config.budget.maxSteps} steps).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      emit({
        step: budget.snapshot().stepsUsed,
        type: 'error',
        timestamp: new Date().toISOString(),
        content: msg,
      });
      return {
        runId,
        provider: this.config.llm.provider,
        model: this.config.llm.model,
        answer: `Run stopped: ${msg}`,
        steps,
        budget: budget.snapshot(),
        aborted: true,
        abortReason: msg,
      };
    }
  }

  private async executeToolWithGuardrails(
    call: ToolCallRequest,
    stepNum: number,
    context: ToolContext,
    emit: (step: AgentStep) => void,
    confirmHandler?: ConfirmationHandler
  ): Promise<ToolExecutionResult> {
    const tool = this.registry.get(call.name);
    emit({
      step: stepNum,
      type: 'tool_call',
      timestamp: new Date().toISOString(),
      toolName: call.name,
      args: call.arguments,
    });

    const requiresConfirmation = Boolean(tool?.requiresConfirmation);
    let confirmed = true;

    if (requiresConfirmation && !this.config.autoConfirm) {
      if (confirmHandler) {
        confirmed = await confirmHandler(
          call.name,
          call.arguments,
          tool?.description ?? 'Sensitive action'
        );
      } else {
        confirmed = false;
      }

      emit({
        step: stepNum,
        type: 'confirmation',
        timestamp: new Date().toISOString(),
        toolName: call.name,
        args: call.arguments,
        confirmed,
      });
    }

    const startedAt = Date.now();
    let result: ToolExecutionResult;

    if (!confirmed) {
      result = {
        ok: false,
        summary: `Action "${call.name}" was declined or requires explicit user confirmation.`,
        error: 'Confirmation declined',
      };
    } else {
      result = await this.registry.execute(call.name, call.arguments, context);
    }

    const durationMs = Date.now() - startedAt;
    await this.audit.log({
      timestamp: new Date().toISOString(),
      runId: context.runId,
      toolName: call.name,
      args: call.arguments,
      requiresConfirmation,
      confirmed,
      ok: result.ok,
      durationMs,
      summary: result.summary,
      error: result.error,
    });

    emit({
      step: stepNum,
      type: 'tool_result',
      timestamp: new Date().toISOString(),
      toolName: call.name,
      result,
    });

    return result;
  }

  private formatOfflineToolResult(toolName: string, result: ToolExecutionResult): string {
    if (!result.ok) {
      return `[${toolName}] Error: ${result.summary}`;
    }
    const payload = result.data ? `\n${JSON.stringify(result.data, null, 2)}` : '';
    return `[${toolName}] ${result.summary}${payload}`;
  }
}
