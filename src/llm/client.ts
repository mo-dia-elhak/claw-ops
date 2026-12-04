import type {
  ChatMessage,
  LlmConfig,
  ToolCallRequest,
  ToolDefinition,
} from '../types/index.js';
import { estimateTokens } from '../security/budget.js';
import { getProviderPreset } from './providers.js';

export interface LlmCompletionResult {
  content: string;
  toolCalls: ToolCallRequest[];
  tokensUsed: number;
}

interface OpenAIChoiceMessage {
  content?: string | null;
  tool_calls?: Array<{
    id?: string;
    type?: string;
    function?: {
      name?: string;
      arguments?: string;
    };
  }>;
}

interface OpenAIResponsePayload {
  choices?: Array<{
    message?: OpenAIChoiceMessage;
  }>;
  usage?: {
    total_tokens?: number;
  };
  error?: {
    message?: string;
  };
}

export async function callOpenAICompatibleLlm(
  config: LlmConfig,
  messages: ChatMessage[],
  tools: ToolDefinition[]
): Promise<LlmCompletionResult> {
  const preset = getProviderPreset(config.provider);
  if (preset.requiresApiKey && !config.apiKey) {
    throw new Error(
      `Provider "${config.provider}" requires an API key. Set ${preset.envKeyName} or configure it in settings.`
    );
  }

  const baseUrl = (config.baseUrl || preset.baseUrl).replace(/\/+$/, '');
  const endpoint = `${baseUrl}/chat/completions`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey) {
    headers['Authorization'] = `Bearer ${config.apiKey}`;
  }

  const openAiTools = tools.map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));

  const body: Record<string, unknown> = {
    model: config.model || preset.defaultModel,
    messages,
    temperature: config.temperature ?? 0.2,
    max_tokens: config.maxTokensPerResponse ?? 1500,
  };

  if (openAiTools.length > 0) {
    body.tools = openAiTools;
    body.tool_choice = 'auto';
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  const payload = (await response.json()) as OpenAIResponsePayload;
  if (!response.ok) {
    const errMsg = payload?.error?.message ?? `HTTP ${response.status} ${response.statusText}`;
    throw new Error(`LLM API error (${config.provider}): ${errMsg}`);
  }

  const msg = payload.choices?.[0]?.message;
  const content = msg?.content ?? '';
  const toolCalls: ToolCallRequest[] = [];

  if (Array.isArray(msg?.tool_calls)) {
    for (let idx = 0; idx < msg.tool_calls.length; idx++) {
      const tc = msg.tool_calls[idx];
      const name = tc.function?.name;
      if (!name) continue;
      let parsedArgs: Record<string, unknown> = {};
      if (tc.function?.arguments) {
        try {
          parsedArgs = JSON.parse(tc.function.arguments) as Record<string, unknown>;
        } catch {
          parsedArgs = { raw: tc.function.arguments };
        }
      }
      toolCalls.push({
        id: tc.id ?? `call_${Date.now()}_${idx}`,
        name,
        arguments: parsedArgs,
      });
    }
  }

  const promptTokens = estimateTokens(messages.map((m) => m.content).join('\n'));
  const completionTokens = estimateTokens(content + JSON.stringify(toolCalls));
  const tokensUsed = payload.usage?.total_tokens ?? promptTokens + completionTokens;

  return {
    content,
    toolCalls,
    tokensUsed,
  };
}
