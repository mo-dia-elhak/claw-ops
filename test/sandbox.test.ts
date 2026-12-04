import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  assertAllowedExtension,
  resolveSafePath,
  SandboxError,
} from '../src/security/sandbox.js';
import { BudgetExceededError, BudgetTracker } from '../src/security/budget.js';

test('resolveSafePath allows valid relative paths inside workspace', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claw-ops-sb-'));
  try {
    const resolved = await resolveSafePath(tmp, 'notes/todo.md');
    const tmpReal = await fs.realpath(tmp);
    assert.equal(resolved, path.join(tmpReal, 'notes', 'todo.md'));
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('resolveSafePath blocks directory traversal and outside paths', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'claw-ops-sb-'));
  try {
    await assert.rejects(
      () => resolveSafePath(tmp, '../etc/passwd'),
      SandboxError
    );
    await assert.rejects(
      () => resolveSafePath(tmp, '/etc/passwd'),
      SandboxError
    );
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('assertAllowedExtension allows supported extensions and blocks executables', () => {
  assert.doesNotThrow(() => assertAllowedExtension('report.md'));
  assert.doesNotThrow(() => assertAllowedExtension('data.csv'));
  assert.throws(() => assertAllowedExtension('script.sh'), SandboxError);
  assert.throws(() => assertAllowedExtension('binary.exe'), SandboxError);
});

test('BudgetTracker enforces maxSteps and maxTokensPerRun', () => {
  const tracker = new BudgetTracker({ maxSteps: 2, maxTokensPerRun: 200 });
  assert.equal(tracker.beginStep(), 1);
  tracker.addTokens(120);
  assert.equal(tracker.beginStep(), 2);
  assert.throws(() => tracker.beginStep(), BudgetExceededError);
  assert.throws(() => tracker.addTokens(100), BudgetExceededError);
});
