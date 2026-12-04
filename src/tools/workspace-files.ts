import fs from 'node:fs/promises';
import path from 'node:path';
import type { ToolDefinition } from '../types/index.js';
import {
  assertAllowedExtension,
  DEFAULT_ALLOWED_EXTENSIONS,
  resolveSafePath,
} from '../security/sandbox.js';

async function walkWorkspaceFiles(
  rootDir: string,
  currentDir: string,
  allowedExtensions: string[],
  maxDepth = 5,
  depth = 0
): Promise<string[]> {
  if (depth > maxDepth) return [];
  const entries = await fs.readdir(currentDir, { withFileTypes: true });
  const results: string[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue; // skip hidden/.claw-ops
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(
        ...(await walkWorkspaceFiles(rootDir, fullPath, allowedExtensions, maxDepth, depth + 1))
      );
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (allowedExtensions.includes(ext)) {
        results.push(path.relative(rootDir, fullPath));
      }
    }
  }
  return results.sort();
}

export const workspaceListTool: ToolDefinition = {
  name: 'workspace_list',
  description:
    'List readable files (.txt, .md, .json, .csv, .html) inside the sandboxed workspace.',
  category: 'workspace',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      subdir: {
        type: 'string',
        description: 'Optional relative subdirectory inside the workspace.',
      },
    },
  },
  async execute(args, context) {
    const allowed = context.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS;
    const targetDir = args.subdir
      ? await resolveSafePath(context.workspaceDir, String(args.subdir))
      : await resolveSafePath(context.workspaceDir, '.');

    const files = await walkWorkspaceFiles(context.workspaceDir, targetDir, allowed);
    return {
      ok: true,
      data: { files, count: files.length },
      summary: `Found ${files.length} workspace file(s).`,
    };
  },
};

export const workspaceReadTool: ToolDefinition = {
  name: 'workspace_read',
  description:
    'Read the text content of a file (.txt, .md, .json, .csv, .html) inside the sandboxed workspace.',
  category: 'workspace',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Relative file path inside the workspace.',
      },
      maxChars: {
        type: 'number',
        description: 'Maximum characters to return (default 12000).',
      },
    },
    required: ['path'],
  },
  async execute(args, context) {
    const relPath = String(args.path ?? '');
    const safePath = await resolveSafePath(context.workspaceDir, relPath);
    assertAllowedExtension(safePath, context.allowedExtensions);

    const content = await fs.readFile(safePath, 'utf8');
    const maxChars = typeof args.maxChars === 'number' ? Math.max(100, args.maxChars) : 12000;
    const truncated = content.length > maxChars;
    const output = truncated ? content.slice(0, maxChars) : content;

    return {
      ok: true,
      data: {
        path: path.relative(context.workspaceDir, safePath),
        content: output,
        length: content.length,
        truncated,
      },
      summary: `Read "${relPath}" (${content.length} chars${truncated ? ', truncated' : ''}).`,
    };
  },
};

export const workspaceSearchTool: ToolDefinition = {
  name: 'workspace_search',
  description:
    'Search for a keyword or phrase across allowed files in the sandboxed workspace.',
  category: 'workspace',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'Search keyword or case-insensitive substring.',
      },
      limit: {
        type: 'number',
        description: 'Maximum number of matching lines to return (default 25).',
      },
    },
    required: ['query'],
  },
  async execute(args, context) {
    const query = String(args.query ?? '').trim();
    if (!query) {
      return { ok: false, summary: 'Search query cannot be empty.', error: 'Empty query' };
    }

    const limit = typeof args.limit === 'number' ? Math.max(1, args.limit) : 25;
    const allowed = context.allowedExtensions ?? DEFAULT_ALLOWED_EXTENSIONS;
    const files = await walkWorkspaceFiles(context.workspaceDir, context.workspaceDir, allowed);
    const needle = query.toLowerCase();

    const matches: Array<{ file: string; line: number; text: string }> = [];

    for (const rel of files) {
      if (matches.length >= limit) break;
      const safePath = await resolveSafePath(context.workspaceDir, rel);
      const raw = await fs.readFile(safePath, 'utf8');
      const lines = raw.split('\n');
      for (let idx = 0; idx < lines.length; idx++) {
        if (lines[idx].toLowerCase().includes(needle)) {
          matches.push({
            file: rel,
            line: idx + 1,
            text: lines[idx].trim().slice(0, 220),
          });
          if (matches.length >= limit) break;
        }
      }
    }

    return {
      ok: true,
      data: { query, matches, totalMatches: matches.length },
      summary: `Found ${matches.length} match(es) for "${query}" across ${files.length} file(s).`,
    };
  },
};

export const workspaceSummarizeTool: ToolDefinition = {
  name: 'workspace_summarize',
  description:
    'Summarize a workspace file (.txt, .md, .json, .csv, .html) with structure, headings/columns, and key lines.',
  category: 'workspace',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      path: {
        type: 'string',
        description: 'Relative file path inside the workspace.',
      },
    },
    required: ['path'],
  },
  async execute(args, context) {
    const relPath = String(args.path ?? '');
    const safePath = await resolveSafePath(context.workspaceDir, relPath);
    assertAllowedExtension(safePath, context.allowedExtensions);

    const content = await fs.readFile(safePath, 'utf8');
    const ext = path.extname(safePath).toLowerCase();
    const lines = content.split('\n');
    const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean);
    const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

    let structure: Record<string, unknown> = {};
    if (ext === '.md') {
      const headings = nonEmptyLines.filter((l) => /^#{1,4}\s+/.test(l)).slice(0, 15);
      structure = { type: 'markdown', headings };
    } else if (ext === '.json') {
      try {
        const parsed = JSON.parse(content) as unknown;
        if (Array.isArray(parsed)) {
          structure = { type: 'json_array', itemCount: parsed.length };
        } else if (parsed && typeof parsed === 'object') {
          structure = { type: 'json_object', keys: Object.keys(parsed as object).slice(0, 20) };
        }
      } catch {
        structure = { type: 'json_invalid' };
      }
    } else if (ext === '.csv') {
      const headers = lines[0]?.split(',').map((h) => h.trim()) ?? [];
      structure = { type: 'csv', columns: headers, rowCount: Math.max(0, nonEmptyLines.length - 1) };
    } else if (ext === '.html') {
      const titleMatch = content.match(/<title[^>]*>([^<]+)<\/title>/i);
      const plain = content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      structure = { type: 'html', title: titleMatch?.[1]?.trim() ?? null, textPreview: plain.slice(0, 300) };
    } else {
      structure = { type: 'text', preview: nonEmptyLines.slice(0, 5) };
    }

    const preview = nonEmptyLines.slice(0, 6).join(' | ').slice(0, 400);

    return {
      ok: true,
      data: {
        path: relPath,
        lines: lines.length,
        words: wordCount,
        characters: content.length,
        structure,
        preview,
      },
      summary: `Summarized "${relPath}": ${lines.length} lines, ${wordCount} words.`,
    };
  },
};
