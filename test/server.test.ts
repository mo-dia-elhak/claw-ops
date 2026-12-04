import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ClawOpsAgent } from '../src/agent/loop.js';
import { getDefaultConfig, initWorkspace } from '../src/config/config.js';
import { createDefaultToolRegistry } from '../src/tools/index.js';
import { startDashboardServer } from '../src/ui/server.js';

test('Web Dashboard HTTP server serves UI, status, files, and /api/run', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claw-ops-ui-'));
  let serverInstance: { close: (cb: () => void) => void } | null = null;
  try {
    await initWorkspace(tmp);
    const config = getDefaultConfig(tmp);
    config.llm.provider = 'offline';

    const registry = createDefaultToolRegistry();
    const agent = new ClawOpsAgent(config, registry);
    const { server, url } = await startDashboardServer(agent, registry, {
      port: 0,
      host: '127.0.0.1',
    });
    serverInstance = server;

    const homeRes = await fetch(`${url}/`);
    assert.equal(homeRes.status, 200);
    const html = await homeRes.text();
    assert.match(html, /claw-ops/);

    const statusRes = await fetch(`${url}/api/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as { ok: boolean; config: { llm: { provider: string } } };
    assert.equal(statusJson.ok, true);
    assert.equal(statusJson.config.llm.provider, 'offline');

    const runRes = await fetch(`${url}/api/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'list files', autoConfirm: true }),
    });
    assert.equal(runRes.status, 200);
    const runJson = (await runRes.json()) as { answer: string; aborted: boolean };
    assert.equal(runJson.aborted, false);
    assert.match(runJson.answer, /welcome\.md/);
  } finally {
    if (serverInstance) {
      await new Promise<void>((resolve) => serverInstance!.close(() => resolve()));
    }
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
