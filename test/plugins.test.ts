import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlugins } from '../src/plugins/loader.js';
import { DEFAULT_ALLOWED_EXTENSIONS } from '../src/security/sandbox.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

test('loadPlugins loads built-in sample plugins and executes them', async () => {
  const pluginsDir = path.resolve(__dirname, '..', '..', 'plugins');
  const res = await loadPlugins(pluginsDir);

  assert.equal(res.errors.length, 0, `Unexpected plugin errors: ${JSON.stringify(res.errors)}`);
  const names = res.tools.map((t) => t.name).sort();
  assert.deepEqual(names, ['catalog_lookup', 'report_generate', 'support_triage']);

  const catalog = res.tools.find((t) => t.name === 'catalog_lookup');
  assert.ok(catalog);
  const catalogRes = await catalog.execute(
    { query: 'CLW-101' },
    { workspaceDir: process.cwd(), allowedExtensions: DEFAULT_ALLOWED_EXTENSIONS, runId: 'p1' }
  );
  assert.equal(catalogRes.ok, true);
  assert.equal((catalogRes.data as { count: number }).count, 1);

  const triage = res.tools.find((t) => t.name === 'support_triage');
  assert.ok(triage);
  const triageRes = await triage.execute(
    { message: 'Urgent production outage 500 error!' },
    { workspaceDir: process.cwd(), allowedExtensions: DEFAULT_ALLOWED_EXTENSIONS, runId: 'p2' }
  );
  assert.equal(triageRes.ok, true);
  assert.equal((triageRes.data as { urgency: string }).urgency, 'urgent');
});
