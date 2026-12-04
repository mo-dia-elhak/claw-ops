import fs from 'node:fs/promises';
import path from 'node:path';

export const DEFAULT_ALLOWED_EXTENSIONS = ['.txt', '.md', '.json', '.csv', '.html'];

export class SandboxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SandboxError';
  }
}

function isWithinBase(baseReal: string, targetReal: string): boolean {
  const rel = path.relative(baseReal, targetReal);
  if (rel === '') return true;
  return !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Resolves a user-supplied relative or absolute path strictly inside `workspaceDir`.
 * Prevents directory traversal (`../`) and symlink escapes outside the sandbox.
 */
export async function resolveSafePath(
  workspaceDir: string,
  inputPath: string
): Promise<string> {
  if (!inputPath || typeof inputPath !== 'string') {
    throw new SandboxError('Path must be a non-empty string.');
  }
  if (inputPath.includes('\0')) {
    throw new SandboxError('Path contains invalid null byte.');
  }

  const workspaceAbs = path.resolve(workspaceDir);
  const workspaceReal = await fs.realpath(workspaceAbs).catch(() => workspaceAbs);

  const candidateAbs = path.isAbsolute(inputPath)
    ? path.resolve(inputPath)
    : path.resolve(workspaceAbs, inputPath);

  if (!isWithinBase(workspaceAbs, candidateAbs)) {
    throw new SandboxError(
      `Access denied: "${inputPath}" escapes the sandbox workspace.`
    );
  }

  // Verify realpath for existing target or nearest existing ancestor (prevents symlink escape)
  let probe = candidateAbs;
  const missingParts: string[] = [];
  while (true) {
    try {
      const realProbe = await fs.realpath(probe);
      if (!isWithinBase(workspaceReal, realProbe)) {
        throw new SandboxError(
          `Access denied: "${inputPath}" resolves outside the sandbox via symlink.`
        );
      }
      return missingParts.length > 0
        ? path.join(realProbe, ...missingParts.reverse())
        : realProbe;
    } catch (err) {
      if (err instanceof SandboxError) throw err;
      const parent = path.dirname(probe);
      if (parent === probe) {
        throw new SandboxError(`Unable to resolve path "${inputPath}".`);
      }
      missingParts.push(path.basename(probe));
      probe = parent;
    }
  }
}

/**
 * Ensures the file extension is permitted for workspace file operations.
 */
export function assertAllowedExtension(
  filePath: string,
  allowedExtensions: string[] = DEFAULT_ALLOWED_EXTENSIONS
): void {
  const ext = path.extname(filePath).toLowerCase();
  if (!ext || !allowedExtensions.includes(ext)) {
    throw new SandboxError(
      `File extension "${ext || '(none)'}" is not allowed. Permitted: ${allowedExtensions.join(', ')}`
    );
  }
}
