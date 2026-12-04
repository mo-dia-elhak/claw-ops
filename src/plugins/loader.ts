import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ToolDefinition } from '../types/index.js';

export interface PluginLoadResult {
  tools: ToolDefinition[];
  loadedFiles: string[];
  errors: Array<{ file: string; error: string }>;
}

function isValidTool(candidate: unknown): candidate is ToolDefinition {
  if (!candidate || typeof candidate !== 'object') return false;
  const t = candidate as Partial<ToolDefinition>;
  return (
    typeof t.name === 'string' &&
    t.name.trim().length > 0 &&
    typeof t.description === 'string' &&
    typeof t.execute === 'function' &&
    Boolean(t.parameters && typeof t.parameters === 'object')
  );
}

/**
 * Loads custom plugin tools from `pluginsDir`.
 * Supports `.js` and `.mjs` directly, and maps `.ts` files to their compiled `dist/plugins/*.js` output.
 */
export async function loadPlugins(pluginsDir: string): Promise<PluginLoadResult> {
  const absDir = path.resolve(pluginsDir);
  const tools: ToolDefinition[] = [];
  const loadedFiles: string[] = [];
  const errors: Array<{ file: string; error: string }> = [];

  let entries;
  try {
    entries = await fs.readdir(absDir, { withFileTypes: true });
  } catch {
    return { tools, loadedFiles, errors };
  }

  const seenPaths = new Set<string>();

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.endsWith('.d.ts')) continue;

    let importTarget: string | null = null;
    if (entry.name.endsWith('.js') || entry.name.endsWith('.mjs')) {
      importTarget = path.join(absDir, entry.name);
    } else if (entry.name.endsWith('.ts')) {
      // Resolve compiled counterpart in dist/plugins/ if running from source root
      const distCandidate = path.resolve(
        absDir,
        '..',
        'dist',
        'plugins',
        entry.name.replace(/\.ts$/, '.js')
      );
      try {
        await fs.access(distCandidate);
        importTarget = distCandidate;
      } catch {
        // Also check if pluginsDir itself is already inside dist/
        const localJs = path.join(absDir, entry.name.replace(/\.ts$/, '.js'));
        try {
          await fs.access(localJs);
          importTarget = localJs;
        } catch {
          errors.push({
            file: entry.name,
            error: 'TypeScript plugin has not been compiled to dist/plugins/. Run npm run build first.',
          });
          continue;
        }
      }
    }

    if (!importTarget || seenPaths.has(importTarget)) continue;
    seenPaths.add(importTarget);

    try {
      const mod = (await import(pathToFileURL(importTarget).href)) as Record<string, unknown>;
      const exported = mod.default ?? mod.tool ?? mod.tools;
      const candidates = Array.isArray(exported) ? exported : [exported];
      let added = 0;
      for (const item of candidates) {
        if (isValidTool(item)) {
          tools.push({
            ...item,
            category: item.category ?? 'plugin',
          });
          added++;
        }
      }
      if (added > 0) {
        loadedFiles.push(entry.name);
      } else {
        errors.push({
          file: entry.name,
          error: 'Plugin did not export a valid ToolDefinition (default/tool/tools).',
        });
      }
    } catch (err) {
      errors.push({
        file: entry.name,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { tools, loadedFiles, errors };
}
