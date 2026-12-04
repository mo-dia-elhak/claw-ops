import type { ProviderId, ProviderPreset } from '../types/index.js';

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
  offline: {
    id: 'offline',
    name: 'Offline Deterministic Mode (No API Key)',
    baseUrl: '',
    defaultModel: 'claw-ops-offline-v1',
    requiresApiKey: false,
    envKeyName: '',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek (深度求索)',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    requiresApiKey: true,
    envKeyName: 'DEEPSEEK_API_KEY',
  },
  qwen: {
    id: 'qwen',
    name: 'Qwen / 通义千问 (DashScope)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    requiresApiKey: true,
    envKeyName: 'QWEN_API_KEY',
  },
  moonshot: {
    id: 'moonshot',
    name: 'Moonshot / Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    requiresApiKey: true,
    envKeyName: 'MOONSHOT_API_KEY',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    requiresApiKey: true,
    envKeyName: 'OPENAI_API_KEY',
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama (Local Models)',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    requiresApiKey: false,
    envKeyName: '',
  },
  custom: {
    id: 'custom',
    name: 'Custom OpenAI-Compatible Endpoint',
    baseUrl: 'http://127.0.0.1:8080/v1',
    defaultModel: 'local-model',
    requiresApiKey: false,
    envKeyName: 'CLAW_OPS_API_KEY',
  },
};

export function getProviderPreset(provider: ProviderId): ProviderPreset {
  return PROVIDER_PRESETS[provider] ?? PROVIDER_PRESETS.offline;
}

export function listProviderPresets(): ProviderPreset[] {
  return Object.values(PROVIDER_PRESETS);
}
