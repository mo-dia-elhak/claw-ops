import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDefaultToolRegistry } from '../src/tools/index.js';
import { DEFAULT_ALLOWED_EXTENSIONS } from '../src/security/sandbox.js';

test('workspace file tools list, read, search, and summarize files', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claw-ops-tools-'));
  try {
    await fs.writeFile(
      path.join(tmp, 'brief.md'),
      '# Weekly Brief\n\nRevenue grew by $12,000.\nContact: team@example.com\n',
      'utf8'
    );
    await fs.writeFile(
      path.join(tmp, 'items.csv'),
      'sku,price\nA1,10\nA2,25\n',
      'utf8'
    );

    const registry = createDefaultToolRegistry();
    const ctx = {
      workspaceDir: tmp,
      allowedExtensions: DEFAULT_ALLOWED_EXTENSIONS,
      runId: 'test_run',
    };

    const listRes = await registry.execute('workspace_list', {}, ctx);
    assert.equal(listRes.ok, true);
    assert.deepEqual((listRes.data as { files: string[] }).files, ['brief.md', 'items.csv']);

    const readRes = await registry.execute('workspace_read', { path: 'brief.md' }, ctx);
    assert.equal(readRes.ok, true);
    assert.match((readRes.data as { content: string }).content, /Weekly Brief/);

    const searchRes = await registry.execute('workspace_search', { query: 'Revenue' }, ctx);
    assert.equal(searchRes.ok, true);
    assert.equal((searchRes.data as { totalMatches: number }).totalMatches, 1);

    const sumRes = await registry.execute('workspace_summarize', { path: 'items.csv' }, ctx);
    assert.equal(sumRes.ok, true);
    assert.equal(
      ((sumRes.data as { structure: { type: string } }).structure).type,
      'csv'
    );
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('task and note tools create, update, prioritize, and save markdown notes', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claw-ops-tasks-'));
  try {
    const registry = createDefaultToolRegistry();
    const ctx = {
      workspaceDir: tmp,
      allowedExtensions: DEFAULT_ALLOWED_EXTENSIONS,
      runId: 'test_tasks',
    };

    const t1 = await registry.execute(
      'task_create',
      { title: 'Low priority chore', priority: 'low' },
      ctx
    );
    assert.equal(t1.ok, true);

    const t2 = await registry.execute(
      'task_create',
      { title: 'Urgent security review', priority: 'urgent' },
      ctx
    );
    assert.equal(t2.ok, true);

    const prio = await registry.execute('task_prioritize', {}, ctx);
    assert.equal(prio.ok, true);
    const prioritized = (prio.data as { prioritized: Array<{ title: string }> }).prioritized;
    assert.equal(prioritized[0].title, 'Urgent security review');

    const note = await registry.execute(
      'note_save',
      { title: 'Release Notes', content: 'All checks passed.', tags: ['release'] },
      ctx
    );
    assert.equal(note.ok, true);
    const notePath = path.join(tmp, (note.data as { filePath: string }).filePath);
    const noteBody = await fs.readFile(notePath, 'utf8');
    assert.match(noteBody, /All checks passed\./);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('doc_extract and doc_format_table extract fields and format markdown tables', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claw-ops-doc-'));
  try {
    const registry = createDefaultToolRegistry();
    const ctx = {
      workspaceDir: tmp,
      allowedExtensions: DEFAULT_ALLOWED_EXTENSIONS,
      runId: 'test_doc',
    };

    const extract = await registry.execute(
      'doc_extract',
      {
        text: 'Owner: Alice\nEmail: alice@example.com\nDate: 2026-12-04\nBudget: $5,000\nTODO: Finalize contract',
      },
      ctx
    );
    assert.equal(extract.ok, true);
    const data = extract.data as {
      emails: string[];
      dates: string[];
      amounts: string[];
      actionItems: string[];
    };
    assert.deepEqual(data.emails, ['alice@example.com']);
    assert.deepEqual(data.dates, ['2026-12-04']);
    assert.deepEqual(data.amounts, ['$5,000']);
    assert.deepEqual(data.actionItems, ['Finalize contract']);

    const table = await registry.execute(
      'doc_format_table',
      { data: 'name,role\nAlice,Lead\nBob,Ops', format: 'markdown' },
      ctx
    );
    assert.equal(table.ok, true);
    assert.match((table.data as { formatted: string }).formatted, /\| name \| role \|/);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
