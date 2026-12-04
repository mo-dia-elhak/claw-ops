import fs from 'node:fs/promises';
import path from 'node:path';
import type { AgentConfig, ProviderId } from '../types/index.js';
import { getProviderPreset } from '../llm/providers.js';
import { DEFAULT_ALLOWED_EXTENSIONS } from '../security/sandbox.js';

export const CONFIG_DIR_NAME = '.claw-ops';
export const CONFIG_FILE_NAME = 'config.json';

export function getDefaultConfig(workspaceDir: string, pluginsDir?: string): AgentConfig {
  const absWorkspace = path.resolve(workspaceDir);
  const envProvider = (process.env.CLAW_OPS_PROVIDER as ProviderId | undefined) ?? 'offline';
  const preset = getProviderPreset(envProvider);
  const envApiKey =
    process.env.CLAW_OPS_API_KEY ??
    (preset.envKeyName ? process.env[preset.envKeyName] : undefined);

  const effectiveProvider: ProviderId =
    preset.requiresApiKey && !envApiKey && !process.env.CLAW_OPS_PROVIDER
      ? 'offline'
      : envProvider;

  const effectivePreset = getProviderPreset(effectiveProvider);

  return {
    workspaceDir: absWorkspace,
    pluginsDir: pluginsDir ? path.resolve(pluginsDir) : path.join(process.cwd(), 'plugins'),
    llm: {
      provider: effectiveProvider,
      baseUrl: process.env.CLAW_OPS_BASE_URL ?? effectivePreset.baseUrl,
      model: process.env.CLAW_OPS_MODEL ?? effectivePreset.defaultModel,
      apiKey: envApiKey,
      temperature: 0.2,
      maxTokensPerResponse: 1500,
    },
    budget: {
      maxSteps: 10,
      maxTokensPerRun: 24000,
    },
    autoConfirm: false,
    allowedExtensions: [...DEFAULT_ALLOWED_EXTENSIONS],
  };
}

export async function loadConfig(
  workspaceDir: string,
  overrides?: Partial<AgentConfig>
): Promise<AgentConfig> {
  const base = getDefaultConfig(workspaceDir, overrides?.pluginsDir);
  const configPath = path.join(base.workspaceDir, CONFIG_DIR_NAME, CONFIG_FILE_NAME);

  let fileConfig: Partial<AgentConfig> = {};
  try {
    const raw = await fs.readFile(configPath, 'utf8');
    fileConfig = JSON.parse(raw) as Partial<AgentConfig>;
  } catch {
    // Config file optional
  }

  const mergedProvider = overrides?.llm?.provider ?? fileConfig.llm?.provider ?? base.llm.provider;
  const preset = getProviderPreset(mergedProvider);

  const merged: AgentConfig = {
    workspaceDir: base.workspaceDir,
    pluginsDir: overrides?.pluginsDir ?? fileConfig.pluginsDir ?? base.pluginsDir,
    llm: {
      provider: mergedProvider,
      baseUrl: overrides?.llm?.baseUrl ?? fileConfig.llm?.baseUrl ?? preset.baseUrl,
      model: overrides?.llm?.model ?? fileConfig.llm?.model ?? preset.defaultModel,
      apiKey: overrides?.llm?.apiKey ?? fileConfig.llm?.apiKey ?? base.llm.apiKey,
      temperature: overrides?.llm?.temperature ?? fileConfig.llm?.temperature ?? base.llm.temperature,
      maxTokensPerResponse:
        overrides?.llm?.maxTokensPerResponse ??
        fileConfig.llm?.maxTokensPerResponse ??
        base.llm.maxTokensPerResponse,
    },
    budget: {
      maxSteps: overrides?.budget?.maxSteps ?? fileConfig.budget?.maxSteps ?? base.budget.maxSteps,
      maxTokensPerRun:
        overrides?.budget?.maxTokensPerRun ??
        fileConfig.budget?.maxTokensPerRun ??
        base.budget.maxTokensPerRun,
    },
    autoConfirm: overrides?.autoConfirm ?? fileConfig.autoConfirm ?? base.autoConfirm,
    allowedExtensions:
      overrides?.allowedExtensions ?? fileConfig.allowedExtensions ?? base.allowedExtensions,
  };

  return merged;
}

export async function saveConfig(config: AgentConfig): Promise<string> {
  const configDir = path.join(path.resolve(config.workspaceDir), CONFIG_DIR_NAME);
  await fs.mkdir(configDir, { recursive: true });
  const configPath = path.join(configDir, CONFIG_FILE_NAME);
  await fs.writeFile(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
  return configPath;
}

export async function initWorkspace(workspaceDir: string, pluginsDir?: string): Promise<{
  workspaceDir: string;
  configPath: string;
  tasksPath: string;
}> {
  const absWorkspace = path.resolve(workspaceDir);
  const metaDir = path.join(absWorkspace, CONFIG_DIR_NAME);
  const notesDir = path.join(metaDir, 'notes');

  await fs.mkdir(absWorkspace, { recursive: true });
  await fs.mkdir(metaDir, { recursive: true });
  await fs.mkdir(notesDir, { recursive: true });

  const config = getDefaultConfig(absWorkspace, pluginsDir);
  const configPath = await saveConfig(config);

  const tasksPath = path.join(metaDir, 'tasks.json');
  try {
    await fs.access(tasksPath);
  } catch {
    await fs.writeFile(tasksPath, JSON.stringify({ tasks: [] }, null, 2) + '\n', 'utf8');
  }

  const readmeSample = path.join(absWorkspace, 'welcome.md');
  try {
    await fs.access(readmeSample);
  } catch {
    await fs.writeFile(
      readmeSample,
      `# claw-ops Workspace\n\nWelcome to your local privacy-first AI workspace.\n\n- Put \`.txt\`, \`.md\`, \`.json\`, \`.csv\`, or \`.html\` files here.\n- Tasks and notes are stored locally in \`.claw-ops/\`.\n`,
      'utf8'
    );
  }

  return { workspaceDir: absWorkspace, configPath, tasksPath };
}
