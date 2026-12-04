import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ClawOpsAgent } from '../src/agent/loop.js';
import { getDefaultConfig, initWorkspace } from '../src/config/config.js';
import { createDefaultToolRegistry } from '../src/tools/index.js';

test('ClawOpsAgent enforces user confirmation for sensitive tools and writes audit trail', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claw-ops-agent-'));
  try {
    await initWorkspace(tmp);
    const config = getDefaultConfig(tmp);
    config.llm.provider = 'offline';
    config.autoConfirm = false;

    const registry = createDefaultToolRegistry();
    const agent = new ClawOpsAgent(config, registry);

    // 1. Declined confirmation blocks task_create
    const declined = await agent.run('add task Blocked action', {
      confirmHandler: async () => false,
    });
    assert.match(declined.answer, /declined/i);

    // 2. Approved confirmation executes task_create
    const approved = await agent.run('add task Approved action high', {
      confirmHandler: async () => true,
    });
    assert.match(approved.answer, /Created task "Approved action"/);

    // 3. Audit log contains both runs
    const auditEntries = await agent.getAuditLogger().readRecent(10);
    assert.equal(auditEntries.length, 2);
    assert.equal(auditEntries[0].confirmed, true);
    assert.equal(auditEntries[0].ok, true);
    assert.equal(auditEntries[1].confirmed, false);
    assert.equal(auditEntries[1].ok, false);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('ClawOpsAgent lists workspace files in offline mode without confirmation', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claw-ops-agent-list-'));
  try {
    await initWorkspace(tmp);
    const config = getDefaultConfig(tmp);
    config.llm.provider = 'offline';

    const agent = new ClawOpsAgent(config, createDefaultToolRegistry());
    const res = await agent.run('list files');
    assert.equal(res.aborted, false);
    assert.match(res.answer, /welcome\.md/);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
