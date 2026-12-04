import fs from 'node:fs/promises';
import path from 'node:path';
import type { AuditEntry } from '../types/index.js';

const SENSITIVE_KEY_RE = /(api[_-]?key|token|secret|password|authorization)/i;

export function sanitizeForAudit(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForAudit(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k) && typeof v === 'string') {
        out[k] = v.length > 6 ? `${v.slice(0, 3)}***${v.slice(-2)}` : '***';
      } else {
        out[k] = sanitizeForAudit(v);
      }
    }
    return out;
  }
  if (typeof value === 'string' && value.length > 800) {
    return `${value.slice(0, 800)}...[truncated ${value.length - 800} chars]`;
  }
  return value;
}

export class AuditLogger {
  private readonly auditFile: string;

  constructor(workspaceDir: string) {
    this.auditFile = path.join(path.resolve(workspaceDir), '.claw-ops', 'audit.jsonl');
  }

  public getAuditFilePath(): string {
    return this.auditFile;
  }

  public async log(entry: AuditEntry): Promise<void> {
    await fs.mkdir(path.dirname(this.auditFile), { recursive: true });
    const sanitized: AuditEntry = {
      ...entry,
      args: sanitizeForAudit(entry.args) as Record<string, unknown>,
    };
    await fs.appendFile(this.auditFile, JSON.stringify(sanitized) + '\n', 'utf8');
  }

  public async readRecent(limit = 50): Promise<AuditEntry[]> {
    try {
      const raw = await fs.readFile(this.auditFile, 'utf8');
      const lines = raw
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const slice = lines.slice(-Math.max(1, limit));
      const entries: AuditEntry[] = [];
      for (const line of slice) {
        try {
          entries.push(JSON.parse(line) as AuditEntry);
        } catch {
          // Skip malformed lines
        }
      }
      return entries.reverse();
    } catch {
      return [];
    }
  }
}
