import http from 'node:http';
import fs from 'node:fs/promises';
import { URL } from 'node:url';
import type { AgentConfig, ProviderId } from '../types/index.js';
import { ClawOpsAgent } from '../agent/loop.js';
import { saveConfig } from '../config/config.js';
import { getProviderPreset, listProviderPresets } from '../llm/providers.js';
import { assertAllowedExtension, resolveSafePath } from '../security/sandbox.js';
import { readTasks } from '../tools/task-manager.js';
import { ToolRegistry } from '../tools/registry.js';
import { renderDashboardHtml } from './dashboard.js';

export interface ServerOptions {
  port?: number;
  host?: string;
}

function sendJson(res: http.ServerResponse, statusCode: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
  });
  res.end(body);
}

async function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

export function createDashboardServer(
  agent: ClawOpsAgent,
  registry: ToolRegistry
): http.Server {
  return http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const method = req.method ?? 'GET';
      const config = agent.getConfig();

      if (method === 'GET' && reqUrl.pathname === '/') {
        const html = renderDashboardHtml();
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': Buffer.byteLength(html, 'utf8'),
        });
        res.end(html);
        return;
      }

      if (method === 'GET' && reqUrl.pathname === '/api/status') {
        sendJson(res, 200, {
          ok: true,
          config: {
            workspaceDir: config.workspaceDir,
            autoConfirm: config.autoConfirm,
            budget: config.budget,
            llm: {
              provider: config.llm.provider,
              baseUrl: config.llm.baseUrl,
              model: config.llm.model,
              hasApiKey: Boolean(config.llm.apiKey),
            },
          },
          presets: listProviderPresets(),
          tools: registry.list().map((t) => ({
            name: t.name,
            category: t.category,
            description: t.description,
            requiresConfirmation: Boolean(t.requiresConfirmation),
          })),
        });
        return;
      }

      if (method === 'POST' && reqUrl.pathname === '/api/settings') {
        const body = await readJsonBody(req);
        const provider = (body.provider as ProviderId) ?? config.llm.provider;
        const preset = getProviderPreset(provider);

        config.llm.provider = provider;
        config.llm.baseUrl =
          typeof body.baseUrl === 'string' ? body.baseUrl : preset.baseUrl;
        config.llm.model =
          typeof body.model === 'string' && body.model ? body.model : preset.defaultModel;
        if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
          config.llm.apiKey = body.apiKey.trim();
        }
        if (typeof body.maxSteps === 'number') {
          config.budget.maxSteps = Math.max(1, body.maxSteps);
        }
        if (typeof body.maxTokensPerRun === 'number') {
          config.budget.maxTokensPerRun = Math.max(100, body.maxTokensPerRun);
        }
        if (typeof body.autoConfirm === 'boolean') {
          config.autoConfirm = body.autoConfirm;
        }

        await saveConfig(config);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (method === 'GET' && reqUrl.pathname === '/api/files') {
        const listResult = await registry.execute(
          'workspace_list',
          {},
          {
            workspaceDir: config.workspaceDir,
            allowedExtensions: config.allowedExtensions,
            runId: 'ui_list',
          }
        );
        sendJson(res, 200, listResult.data ?? { files: [] });
        return;
      }

      if (method === 'GET' && reqUrl.pathname === '/api/file') {
        const relPath = reqUrl.searchParams.get('path') ?? '';
        const safePath = await resolveSafePath(config.workspaceDir, relPath);
        assertAllowedExtension(safePath, config.allowedExtensions);
        const content = await fs.readFile(safePath, 'utf8');
        sendJson(res, 200, { ok: true, path: relPath, content });
        return;
      }

      if (method === 'GET' && reqUrl.pathname === '/api/tasks') {
        const tasks = await readTasks(config.workspaceDir);
        sendJson(res, 200, { ok: true, tasks });
        return;
      }

      if (method === 'GET' && reqUrl.pathname === '/api/audit') {
        const entries = await agent.getAuditLogger().readRecent(50);
        sendJson(res, 200, { ok: true, entries });
        return;
      }

      if (method === 'POST' && reqUrl.pathname === '/api/memory/clear') {
        agent.getMemory().clear();
        sendJson(res, 200, { ok: true });
        return;
      }

      if (method === 'POST' && reqUrl.pathname === '/api/run') {
        const body = await readJsonBody(req);
        const message = String(body.message ?? '').trim();
        if (!message) {
          sendJson(res, 400, { ok: false, error: 'Message is required.' });
          return;
        }
        const prevAuto = config.autoConfirm;
        if (typeof body.autoConfirm === 'boolean') {
          config.autoConfirm = body.autoConfirm;
        }
        try {
          const result = await agent.run(message, {
            confirmHandler: async () => config.autoConfirm,
          });
          sendJson(res, 200, result);
        } finally {
          config.autoConfirm = prevAuto;
        }
        return;
      }

      sendJson(res, 404, { ok: false, error: 'Not found' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sendJson(res, 500, { ok: false, error: msg });
    }
  });
}

export async function startDashboardServer(
  agent: ClawOpsAgent,
  registry: ToolRegistry,
  options: ServerOptions = {}
): Promise<{ server: http.Server; url: string }> {
  const port = options.port ?? 3777;
  const host = options.host ?? '127.0.0.1';
  const server = createDashboardServer(agent, registry);

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : port;
  return { server, url: `http://${host}:${actualPort}` };
}
