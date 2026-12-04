export type ProviderId =
  | 'offline'
  | 'openai'
  | 'deepseek'
  | 'qwen'
  | 'moonshot'
  | 'ollama'
  | 'custom';

export interface ProviderPreset {
  id: ProviderId;
  name: string;
  baseUrl: string;
  defaultModel: string;
  requiresApiKey: boolean;
  envKeyName: string;
}

export interface LlmConfig {
  provider: ProviderId;
  baseUrl: string;
  model: string;
  apiKey?: string;
  temperature: number;
  maxTokensPerResponse: number;
}

export interface BudgetConfig {
  maxSteps: number;
  maxTokensPerRun: number;
}

export interface AgentConfig {
  workspaceDir: string;
  pluginsDir: string;
  llm: LlmConfig;
  budget: BudgetConfig;
  autoConfirm: boolean;
  allowedExtensions: string[];
}

export interface JsonSchemaProperty {
  type: string;
  description?: string;
  enum?: string[];
  items?: JsonSchemaProperty;
}

export interface ToolParameterSchema {
  type: 'object';
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
}

export interface ToolExecutionResult {
  ok: boolean;
  data?: unknown;
  summary: string;
  error?: string;
}

export interface ToolContext {
  workspaceDir: string;
  allowedExtensions: string[];
  runId: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  category: 'workspace' | 'tasks' | 'documents' | 'plugin';
  requiresConfirmation?: boolean;
  parameters: ToolParameterSchema;
  execute: (
    args: Record<string, unknown>,
    context: ToolContext
  ) => Promise<ToolExecutionResult>;
}

export interface ToolCallRequest {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface AgentStep {
  step: number;
  type: 'thought' | 'tool_call' | 'confirmation' | 'tool_result' | 'answer' | 'error';
  timestamp: string;
  toolName?: string;
  args?: Record<string, unknown>;
  confirmed?: boolean;
  result?: ToolExecutionResult;
  content?: string;
  tokensUsed?: number;
}

export interface BudgetSnapshot {
  stepsUsed: number;
  maxSteps: number;
  tokensUsed: number;
  maxTokensPerRun: number;
}

export interface AgentRunResult {
  runId: string;
  provider: ProviderId;
  model: string;
  answer: string;
  steps: AgentStep[];
  budget: BudgetSnapshot;
  aborted: boolean;
  abortReason?: string;
}

export type ConfirmationHandler = (
  toolName: string,
  args: Record<string, unknown>,
  description: string
) => Promise<boolean>;

export type StepListener = (step: AgentStep) => void;

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'todo' | 'in_progress' | 'done';
  tags: string[];
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  filePath: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  timestamp: string;
  runId: string;
  toolName: string;
  args: Record<string, unknown>;
  requiresConfirmation: boolean;
  confirmed: boolean;
  ok: boolean;
  durationMs: number;
  summary: string;
  error?: string;
}
