import fs from 'node:fs/promises';
import type { ToolDefinition } from '../types/index.js';
import { assertAllowedExtension, resolveSafePath } from '../security/sandbox.js';

export const docExtractTool: ToolDefinition = {
  name: 'doc_extract',
  description:
    'Extract structured fields (emails, URLs, dates, monetary amounts, key-value pairs, and action items) from raw text or a workspace file.',
  category: 'documents',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'Raw text to extract fields from.' },
      path: { type: 'string', description: 'Optional workspace file path to read and extract.' },
    },
  },
  async execute(args, context) {
    let sourceText = typeof args.text === 'string' ? args.text : '';
    if (!sourceText && args.path) {
      const safe = await resolveSafePath(context.workspaceDir, String(args.path));
      assertAllowedExtension(safe, context.allowedExtensions);
      sourceText = await fs.readFile(safe, 'utf8');
    }

    if (!sourceText.trim()) {
      return {
        ok: false,
        summary: 'Provide either "text" or "path" with non-empty content.',
        error: 'Empty input',
      };
    }

    const emails = Array.from(
      new Set(sourceText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [])
    );
    const urls = Array.from(new Set(sourceText.match(/https?:\/\/[^\s)>"']+/g) ?? []));
    const dates = Array.from(
      new Set(sourceText.match(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g) ?? [])
    );
    const amounts = Array.from(
      new Set(sourceText.match(/(?:USD|CNY|RMB|EUR|\$|¥|€)\s?\d[\d,]*(?:\.\d{1,2})?/gi) ?? [])
    );

    const lines = sourceText.split('\n').map((l) => l.trim());
    const actionItems: string[] = [];
    const keyValues: Record<string, string> = {};

    for (const line of lines) {
      if (/^(- \[ \]|TODO:|ACTION:|\[ACTION\]|待办[:：])/i.test(line)) {
        actionItems.push(line.replace(/^(- \[ \]|TODO:|ACTION:|\[ACTION\]|待办[:：])\s*/i, ''));
      }
      const kv = line.match(/^([A-Za-z0-9_\u4e00-\u9fa5\s]{2,32})[:：]\s+(.+)$/);
      if (kv && !kv[1].toLowerCase().startsWith('http')) {
        keyValues[kv[1].trim()] = kv[2].trim();
      }
    }

    const extracted = {
      emails,
      urls,
      dates,
      amounts,
      actionItems,
      keyValues,
    };

    return {
      ok: true,
      data: extracted,
      summary: `Extracted ${emails.length} email(s), ${dates.length} date(s), ${amounts.length} amount(s), ${actionItems.length} action item(s), and ${Object.keys(keyValues).length} key-value field(s).`,
    };
  },
};

export const docFormatTableTool: ToolDefinition = {
  name: 'doc_format_table',
  description:
    'Format a JSON array of objects or CSV text into a clean Markdown table, CSV, or JSON output.',
  category: 'documents',
  requiresConfirmation: false,
  parameters: {
    type: 'object',
    properties: {
      data: {
        type: 'string',
        description: 'CSV string or JSON array string of records.',
      },
      format: {
        type: 'string',
        enum: ['markdown', 'csv', 'json'],
        description: 'Target output format (default markdown).',
      },
    },
    required: ['data'],
  },
  async execute(args) {
    const raw = String(args.data ?? '').trim();
    const format = (args.format as string) ?? 'markdown';
    if (!raw) {
      return { ok: false, summary: 'No input data provided.', error: 'Empty data' };
    }

    let rows: Array<Record<string, unknown>> = [];
    if (raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          rows = parsed.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
        }
      } catch (err) {
        return {
          ok: false,
          summary: 'Invalid JSON array input.',
          error: err instanceof Error ? err.message : String(err),
        };
      }
    } else {
      // Parse simple CSV
      const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        return { ok: false, summary: 'CSV input needs at least a header and one row.', error: 'Invalid CSV' };
      }
      const headers = lines[0].split(',').map((h) => h.trim());
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim());
        const obj: Record<string, unknown> = {};
        headers.forEach((h, idx) => {
          obj[h] = cols[idx] ?? '';
        });
        rows.push(obj);
      }
    }

    if (rows.length === 0) {
      return { ok: false, summary: 'No records found to format.', error: 'Empty records' };
    }

    const columns = Array.from(
      rows.reduce((set, row) => {
        Object.keys(row).forEach((k) => set.add(k));
        return set;
      }, new Set<string>())
    );

    let formatted = '';
    if (format === 'json') {
      formatted = JSON.stringify(rows, null, 2);
    } else if (format === 'csv') {
      const headerLine = columns.join(',');
      const bodyLines = rows.map((r) =>
        columns.map((c) => String(r[c] ?? '').replace(/,/g, ';')).join(',')
      );
      formatted = [headerLine, ...bodyLines].join('\n');
    } else {
      const header = `| ${columns.join(' | ')} |`;
      const divider = `| ${columns.map(() => '---').join(' | ')} |`;
      const body = rows.map(
        (r) => `| ${columns.map((c) => String(r[c] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`
      );
      formatted = [header, divider, ...body].join('\n');
    }

    return {
      ok: true,
      data: { format, rowCount: rows.length, columns, formatted },
      summary: `Formatted ${rows.length} record(s) as ${format}.`,
    };
  },
};
