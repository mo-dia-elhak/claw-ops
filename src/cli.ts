#!/usr/bin/env node
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { parseArgs } from 'node:util';
import type { ConfirmationHandler, ProviderId } from './types/index.js';
import { ClawOpsAgent } from './agent/loop.js';
import { initWorkspace, loadConfig } from './config/config.js';
import { loadPlugins } from './plugins/loader.js';
import { createDefaultToolRegistry } from './tools/index.js';
import { startDashboardServer } from './ui/server.js';

const VERSION = '1.0.0';

function printHelp(): void {
  console.log(`claw-ops v${VERSION} — Local Privacy-First AI Agent & Task Assistant

Usage:
  claw-ops <command> [options]

Commands:
  init                 Initialize workspace (.claw-ops/config.json, tasks.json, sample file)
  run "<task>"         Execute a single task and print the result
  chat                 Start an interactive terminal chat session
  ui                   Launch the local Web Dashboard server

Options:
  -w, --workspace <dir>  Workspace directory (default: current directory)
  -p, --provider <id>    Provider: offline | openai | deepseek | qwen | moonshot | ollama
  -m, --model <name>     Model name override
      --port <num>       Web UI port (default: 3777)
      --host <addr>      Web UI host (default: 127.0.0.1)
  -y, --yes              Auto-confirm sensitive tool actions
      --json             Output JSON for \`run\` command
  -h, --help             Show this help message
  -v, --version          Show version
`);
}

async function createInteractiveConfirm(): Promise<ConfirmationHandler> {
  return async (toolName, args, description) => {
    const rl = readline.createInterface({ input, output });
    try {
      console.log(`\n[Confirmation Required] Tool: ${toolName}`);
      console.log(`  Description: ${description}`);
      console.log(`  Arguments:   ${JSON.stringify(args)}`);
      const answer = await rl.question('Allow execution? (y/N): ');
      return /^y(es)?$/i.test(answer.trim());
    } finally {
      rl.close();
    }
  };
}

async function setupAgent(
  workspaceDir: string,
  provider?: ProviderId,
  model?: string,
  autoConfirm = false
) {
  const config = await loadConfig(workspaceDir, {
    autoConfirm,
    ...(provider || model
      ? {
          llm: {
            provider: provider ?? 'offline',
            baseUrl: '',
            model: model ?? '',
            temperature: 0.2,
            maxTokensPerResponse: 1500,
          },
        }
      : {}),
  });

  const pluginRes = await loadPlugins(config.pluginsDir);
  const registry = createDefaultToolRegistry(pluginRes.tools);
  const agent = new ClawOpsAgent(config, registry);
  return { agent, registry, config, pluginRes };
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      workspace: { type: 'string', short: 'w' },
      provider: { type: 'string', short: 'p' },
      model: { type: 'string', short: 'm' },
      port: { type: 'string' },
      host: { type: 'string' },
      yes: { type: 'boolean', short: 'y', default: false },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
      version: { type: 'boolean', short: 'v', default: false },
    },
  });

  if (values.version) {
    console.log(`claw-ops v${VERSION}`);
    return;
  }

  const command = positionals[0];
  if (values.help || !command) {
    printHelp();
    return;
  }

  const workspaceDir = path.resolve(values.workspace ?? process.cwd());
  const provider = values.provider as ProviderId | undefined;
  const model = values.model;
  const autoConfirm = Boolean(values.yes);

  if (command === 'init') {
    const info = await initWorkspace(workspaceDir);
    console.log(`Initialized claw-ops workspace at: ${info.workspaceDir}`);
    console.log(`  Config: ${info.configPath}`);
    console.log(`  Tasks:  ${info.tasksPath}`);
    return;
  }

  if (command === 'run') {
    const task = positionals.slice(1).join(' ').trim();
    if (!task) {
      console.error('Error: Please provide a task string, e.g. claw-ops run "list files"');
      process.exitCode = 1;
      return;
    }

    const { agent } = await setupAgent(workspaceDir, provider, model, autoConfirm);
    const confirmHandler = autoConfirm ? async () => true : await createInteractiveConfirm();
    const result = await agent.run(task, {
      confirmHandler,
      onStep: (step) => {
        if (!values.json && step.type === 'tool_call') {
          console.error(`> [step ${step.step}] calling ${step.toolName}...`);
        }
      },
    });

    if (values.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(result.answer);
      console.error(
        `\n[budget] steps=${result.budget.stepsUsed}/${result.budget.maxSteps}, tokens=${result.budget.tokensUsed}/${result.budget.maxTokensPerRun}`
      );
    }
    return;
  }

  if (command === 'chat') {
    const { agent, config, pluginRes } = await setupAgent(
      workspaceDir,
      provider,
      model,
      autoConfirm
    );
    console.log(`claw-ops interactive chat (${config.llm.provider} · ${config.llm.model})`);
    console.log(`Workspace: ${config.workspaceDir} | Plugins loaded: ${pluginRes.loadedFiles.length}`);
    console.log('Type "exit" or "quit" to leave.\n');

    const rl = readline.createInterface({ input, output });
    try {
      while (true) {
        const line = await rl.question('you> ');
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (trimmed === 'exit' || trimmed === 'quit') break;

        const res = await agent.run(trimmed, {
          confirmHandler: autoConfirm
            ? async () => true
            : async (toolName, args, desc) => {
                console.log(`\n[Confirmation Required] ${toolName}: ${desc}`);
                console.log(`  Args: ${JSON.stringify(args)}`);
                const ans = await rl.question('Allow? (y/N): ');
                return /^y(es)?$/i.test(ans.trim());
              },
        });
        console.log(`\nclaw-ops> ${res.answer}\n`);
      }
    } finally {
      rl.close();
    }
    return;
  }

  if (command === 'ui') {
    const port = values.port ? Number(values.port) : 3777;
    const host = values.host ?? '127.0.0.1';
    const { agent, registry, config, pluginRes } = await setupAgent(
      workspaceDir,
      provider,
      model,
      autoConfirm
    );
    const { url } = await startDashboardServer(agent, registry, { port, host });
    console.log(`claw-ops Web Dashboard running at: ${url}`);
    console.log(`Workspace: ${config.workspaceDir}`);
    console.log(`Provider:  ${config.llm.provider} (${config.llm.model})`);
    console.log(`Plugins:   ${pluginRes.loadedFiles.join(', ') || 'none'}`);
    console.log('Press Ctrl+C to stop.');
    return;
  }

  console.error(`Unknown command: ${command}`);
  printHelp();
  process.exitCode = 1;
}

main().catch((err) => {
  console.error('Fatal error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
