import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const SOURCE_DIRS = ['src', 'plugins', 'test'];

function hasTsc() {
  try {
    execFileSync('tsc', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Zero-dependency TypeScript-to-ESM transpiler for offline environments
 * where `tsc` is not installed. Strips type-only syntax while preserving
 * strings, template literals, comments, regexes, and runtime JavaScript.
 */
function stripTypeScript(source) {
  const len = source.length;
  let i = 0;
  let out = '';

  function isIdentStart(ch) {
    return /[a-zA-Z_$]/.test(ch);
  }

  function isIdentChar(ch) {
    return /[a-zA-Z0-9_$]/.test(ch);
  }

  function isRegexStart(precedingText) {
    const trimmed = precedingText.trimEnd();
    if (!trimmed) return true;
    const last = trimmed[trimmed.length - 1];
    if ('(=,:![!&|?{};\n'.includes(last)) return true;
    if (/(^|[^a-zA-Z0-9_$])(return|throw|case|in|of|typeof|void|delete|await|yield)$/.test(trimmed)) {
      return true;
    }
    return false;
  }

  function skipRegex() {
    let buf = source[i++]; // /
    let inClass = false;
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        buf += source[i++] + (source[i++] ?? '');
        continue;
      }
      if (ch === '[') inClass = true;
      else if (ch === ']') inClass = false;
      buf += source[i++];
      if (ch === '/' && !inClass) break;
      if (ch === '\n') break;
    }
    while (i < len && /[a-zA-Z]/.test(source[i])) {
      buf += source[i++];
    }
    return buf;
  }

  function skipString(quote) {
    let buf = source[i++];
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        buf += source[i++] + (source[i++] ?? '');
        continue;
      }
      buf += source[i++];
      if (ch === quote) break;
    }
    return buf;
  }

  function skipTemplate() {
    let buf = source[i++]; // `
    while (i < len) {
      const ch = source[i];
      if (ch === '\\') {
        buf += source[i++] + (source[i++] ?? '');
        continue;
      }
      if (ch === '$' && source[i + 1] === '{') {
        buf += '${';
        i += 2;
        let depth = 1;
        while (i < len && depth > 0) {
          const inner = source[i];
          if (inner === '"' || inner === "'") {
            buf += skipString(inner);
          } else if (inner === '`') {
            buf += skipTemplate();
          } else if (inner === '/' && source[i + 1] === '/') {
            buf += skipLineComment();
          } else if (inner === '/' && source[i + 1] === '*') {
            buf += skipBlockComment();
          } else if (inner === '/' && isRegexStart(buf)) {
            buf += skipRegex();
          } else {
            if (inner === '{') depth++;
            else if (inner === '}') depth--;
            buf += inner;
            i++;
          }
        }
        continue;
      }
      buf += source[i++];
      if (ch === '`') break;
    }
    return buf;
  }

  function skipLineComment() {
    let buf = '';
    while (i < len && source[i] !== '\n') {
      buf += source[i++];
    }
    return buf;
  }

  function skipBlockComment() {
    let buf = source[i++] + source[i++]; // /*
    while (i < len) {
      if (source[i] === '*' && source[i + 1] === '/') {
        buf += '*/';
        i += 2;
        break;
      }
      buf += source[i++];
    }
    return buf;
  }

  function skipWhitespace() {
    while (i < len && /\s/.test(source[i])) {
      i++;
    }
  }

  function skipBalanced(openChar, closeChar) {
    let depth = 0;
    while (i < len) {
      const ch = source[i];
      if (ch === '"' || ch === "'") {
        skipString(ch);
        continue;
      }
      if (ch === '`') {
        skipTemplate();
        continue;
      }
      if (ch === '/' && source[i + 1] === '/') {
        skipLineComment();
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        skipBlockComment();
        continue;
      }
      if (ch === openChar) depth++;
      else if (ch === closeChar) {
        depth--;
        i++;
        if (depth <= 0) break;
        continue;
      }
      i++;
    }
  }

  function readIdent() {
    let id = '';
    while (i < len && isIdentChar(source[i])) {
      id += source[i++];
    }
    return id;
  }

  function peekWord(offset = 0) {
    let p = i + offset;
    while (p < len && (source[p] === ' ' || source[p] === '\t')) p++;
    let w = '';
    while (p < len && isIdentChar(source[p])) {
      w += source[p++];
    }
    return { word: w, next: p };
  }

  function peekNonWsChar() {
    let p = i;
    while (p < len && /\s/.test(source[p])) p++;
    return source[p] ?? '';
  }

  function skipTypeExpression(stopChars, stopOnArrow = false) {
    let paren = 0;
    let brace = 0;
    let bracket = 0;
    let angle = 0;
    while (i < len) {
      const ch = source[i];
      if (ch === '"' || ch === "'") {
        skipString(ch);
        continue;
      }
      if (ch === '`') {
        skipTemplate();
        continue;
      }
      if (ch === '/' && source[i + 1] === '/') {
        skipLineComment();
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        skipBlockComment();
        continue;
      }
      if (ch === '=' && source[i + 1] === '>') {
        if (stopOnArrow && paren === 0 && brace === 0 && bracket === 0 && angle === 0) {
          break;
        }
        i += 2;
        continue;
      }
      if (paren === 0 && brace === 0 && bracket === 0 && angle === 0 && stopChars.has(ch)) {
        break;
      }
      if (ch === '(') paren++;
      else if (ch === ')') {
        if (paren === 0 && stopChars.has(')')) break;
        paren = Math.max(0, paren - 1);
      } else if (ch === '{') brace++;
      else if (ch === '}') {
        if (brace === 0 && stopChars.has('}')) break;
        brace = Math.max(0, brace - 1);
      } else if (ch === '[') bracket++;
      else if (ch === ']') {
        if (bracket === 0 && stopChars.has(']')) break;
        bracket = Math.max(0, bracket - 1);
      } else if (ch === '<') angle++;
      else if (ch === '>') {
        if (angle > 0) angle--;
      }
      i++;
    }
  }

  function skipStatementAfterKeyword() {
    while (i < len) {
      const ch = source[i];
      if (ch === '"' || ch === "'") {
        skipString(ch);
        continue;
      }
      if (ch === '`') {
        skipTemplate();
        continue;
      }
      if (ch === '/' && source[i + 1] === '/') {
        skipLineComment();
        continue;
      }
      if (ch === '/' && source[i + 1] === '*') {
        skipBlockComment();
        continue;
      }
      if (ch === '{') {
        skipBalanced('{', '}');
        const nextNonWs = peekNonWsChar();
        if (nextNonWs !== '&' && nextNonWs !== '|') {
          if (source[i] === ';') i++;
          break;
        }
        continue;
      }
      if (ch === ';') {
        i++;
        break;
      }
      if (ch === '\n') {
        let look = i + 1;
        while (look < len && (source[look] === ' ' || source[look] === '\t')) look++;
        const nextCh = source[look];
        if (nextCh && nextCh !== '|' && nextCh !== '&' && nextCh !== '}') {
          break;
        }
      }
      i++;
    }
  }

  let atLineStart = true;

  while (i < len) {
    const ch = source[i];

    if (ch === '/' && source[i + 1] === '/') {
      out += skipLineComment();
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      out += skipBlockComment();
      continue;
    }
    if (ch === '/' && isRegexStart(out)) {
      out += skipRegex();
      atLineStart = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      out += skipString(ch);
      atLineStart = false;
      continue;
    }
    if (ch === '`') {
      out += skipTemplate();
      atLineStart = false;
      continue;
    }

    if (ch === '\n') {
      out += ch;
      i++;
      atLineStart = true;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      out += ch;
      i++;
      continue;
    }

    if (atLineStart && isIdentStart(ch)) {
      const save = i;
      const word = readIdent();

      if (word === 'import') {
        const after = peekWord();
        if (after.word === 'type') {
          // Skip multi-line `import type { ... } from '...';`
          while (i < len && source[i] !== ';') {
            if (source[i] === '"' || source[i] === "'") skipString(source[i]);
            else i++;
          }
          if (source[i] === ';') i++;
          continue;
        }
        out += word;
        atLineStart = false;
        continue;
      }

      if (word === 'export') {
        const after = peekWord();
        if (after.word === 'interface' || after.word === 'type') {
          skipStatementAfterKeyword();
          continue;
        }
        out += word;
        atLineStart = false;
        continue;
      }

      if (word === 'interface') {
        const after = peekWord();
        if (after.word && isIdentStart(after.word[0])) {
          skipStatementAfterKeyword();
          continue;
        }
      }

      if (word === 'type') {
        const after = peekWord();
        if (after.word && isIdentStart(after.word[0])) {
          let p = after.next;
          while (p < len && /\s/.test(source[p])) p++;
          if (source[p] === '=' || source[p] === '<') {
            skipStatementAfterKeyword();
            continue;
          }
        }
      }

      i = save;
    }

    // Strip `public` / `private` / `protected` / `readonly` class field modifiers
    if (atLineStart && isIdentStart(ch)) {
      const save = i;
      const word = readIdent();
      if (word === 'public' || word === 'private' || word === 'protected' || word === 'readonly') {
        const after = peekWord();
        if (after.word && isIdentStart(after.word[0])) {
          skipWhitespace();
          continue;
        }
      }
      i = save;
    }

    // Handle `as Type` expressions (not `import * as foo` or `import { a as b }`)
    if (isIdentStart(ch)) {
      const word = readIdent();
      if (word === 'as') {
        const trimmedOut = out.trimEnd();
        const prevChar = trimmedOut[trimmedOut.length - 1] ?? '';
        const stmtStart = Math.max(trimmedOut.lastIndexOf(';'), trimmedOut.lastIndexOf('\n'));
        const currentStmt = trimmedOut.slice(stmtStart + 1).trimStart();
        const isImportOrExportStmt = /^(import|export)\b/.test(currentStmt);
        if (!isImportOrExportStmt && prevChar !== '*' && prevChar !== '.') {
          skipWhitespace();
          skipTypeExpression(new Set([';', ',', ')', ']', '}', '\n', '.', '?']));
          continue;
        }
      }
      out += word;
      atLineStart = false;
      continue;
    }

    // Strip generic `<T>` on function/method calls & declarations when followed by `(`
    if (ch === '<') {
      const trimmed = out.trimEnd();
      const prevChar = trimmed[trimmed.length - 1] ?? '';
      if (isIdentChar(prevChar) && !/(return|typeof|instanceof|in|of|case|throw|yield|await|new)$/.test(trimmed)) {
        const save = i;
        let depth = 1;
        let p = i + 1;
        let validGeneric = true;
        while (p < len && depth > 0) {
          const c = source[p];
          if (c === '\n' || c === ';') {
            validGeneric = false;
            break;
          }
          if (c === '<') depth++;
          else if (c === '>') depth--;
          p++;
        }
        if (validGeneric && depth === 0) {
          let afterP = p;
          while (afterP < len && (source[afterP] === ' ' || source[afterP] === '\t')) afterP++;
          if (source[afterP] === '(') {
            i = p;
            continue;
          }
        }
        i = save;
      }
    }

    // Handle `: Type` annotations
    if (ch === ':') {
      const trimmed = out.trimEnd();
      const lastChar = trimmed[trimmed.length - 1] ?? '';

      // 1) Function return type: `): Type {` or `): Type =>`
      if (lastChar === ')') {
        const saveI = i;
        i++;
        skipWhitespace();
        const typeStart = i;
        skipTypeExpression(new Set(['{', '=', ';', '\n']), true);
        const typeLen = source.slice(typeStart, i).trim().length;
        skipWhitespace();
        if (typeLen > 0 && (source[i] === '{' || (source[i] === '=' && source[i + 1] === '>'))) {
          out += ' ';
          continue;
        }
        i = saveI;
      }

      // 2) Variable declaration `const x: Type = ...`
      const lineTail = trimmed.split('\n').pop() ?? '';
      if (/^\s*(export\s+)?(const|let|var)\s+[a-zA-Z0-9_$]+$/.test(lineTail)) {
        i++;
        skipWhitespace();
        skipTypeExpression(new Set(['=', ',', ';', '\n']));
        continue;
      }

      // 3) Class property `foo: Type;` or `foo: Type = ...` (only at class body level, never inside parens)
      const inParens = trimmed.lastIndexOf('(') > trimmed.lastIndexOf(')');
      if (!inParens && /^\s*[a-zA-Z0-9_$]+\??$/.test(lineTail)) {
        // Count open braces from the nearest `class Name {`
        const classMatch = trimmed.match(/.*\bclass\s+[a-zA-Z0-9_$]+(?:\s+extends\s+[a-zA-Z0-9_$.]+)?\s*\{/s);
        if (classMatch) {
          const afterClassOpen = trimmed.slice(classMatch[0].length);
          const openB = (afterClassOpen.match(/\{/g) ?? []).length;
          const closeB = (afterClassOpen.match(/\}/g) ?? []).length;
          if (openB === closeB) {
            if (lastChar === '?') {
              const qIdx = out.lastIndexOf('?');
              if (qIdx !== -1) out = out.slice(0, qIdx) + out.slice(qIdx + 1);
            }
            i++;
            skipWhitespace();
            skipTypeExpression(new Set(['=', ';', '\n']));
            continue;
          }
        }
      }

      // 4) Function parameter `(a: Type, b?: Type)`
      const lastOpenParen = trimmed.lastIndexOf('(');
      const lastCloseParen = trimmed.lastIndexOf(')');
      if (lastOpenParen > lastCloseParen) {
        const insideParen = trimmed.slice(lastOpenParen + 1);
        const openBraces = (insideParen.match(/\{/g) ?? []).length;
        const closeBraces = (insideParen.match(/\}/g) ?? []).length;
        const hasTernaryQ = /\?[^:]*$/.test(insideParen) && !/[a-zA-Z0-9_$]\?$/.test(insideParen);
        if (openBraces === closeBraces && !hasTernaryQ) {
          const paramHead = insideParen.split(',').pop()?.trim() ?? '';
          if (/^(\.\.\.)?[a-zA-Z0-9_$]+\??$/.test(paramHead)) {
            if (lastChar === '?') {
              const qIdx = out.lastIndexOf('?');
              if (qIdx !== -1) out = out.slice(0, qIdx) + out.slice(qIdx + 1);
            }
            i++;
            skipWhitespace();
            skipTypeExpression(new Set(['=', ',', ')']));
            continue;
          }
        }
      }
    }

    // Non-null assertion `expr!`
    if (ch === '!' && source[i + 1] !== '=') {
      const trimmed = out.trimEnd();
      const prev = trimmed[trimmed.length - 1] ?? '';
      if (isIdentChar(prev) || prev === ')' || prev === ']') {
        const afterCh = source[i + 1] ?? '';
        if (
          afterCh === '.' ||
          afterCh === '[' ||
          afterCh === '(' ||
          afterCh === ';' ||
          afterCh === ',' ||
          afterCh === ')' ||
          afterCh === '\n' ||
          afterCh === ' '
        ) {
          i++;
          continue;
        }
      }
    }

    out += ch;
    i++;
    if (ch !== ' ' && ch !== '\t') {
      atLineStart = false;
    }
  }

  return out;
}

async function collectTsFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectTsFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      files.push(full);
    }
  }
  return files;
}

async function main() {
  await fs.rm(DIST_DIR, { recursive: true, force: true });

  if (hasTsc()) {
    console.log('[claw-ops build] Found tsc, compiling with TypeScript...');
    execFileSync('tsc', ['-p', path.join(ROOT_DIR, 'tsconfig.json')], { stdio: 'inherit' });
    return;
  }

  console.log('[claw-ops build] tsc not found; using built-in zero-dependency ESM transpiler...');
  let count = 0;
  for (const relDir of SOURCE_DIRS) {
    const absDir = path.join(ROOT_DIR, relDir);
    try {
      await fs.access(absDir);
    } catch {
      continue;
    }
    const tsFiles = await collectTsFiles(absDir);
    for (const file of tsFiles) {
      const rel = path.relative(ROOT_DIR, file);
      const outPath = path.join(DIST_DIR, rel.replace(/\.ts$/, '.js'));
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      const raw = await fs.readFile(file, 'utf8');
      const compiled = stripTypeScript(raw);
      await fs.writeFile(outPath, compiled, 'utf8');
      count++;
    }
  }
  console.log(`[claw-ops build] Compiled ${count} TypeScript files to dist/.`);
}

main().catch((err) => {
  console.error('[claw-ops build] Failed:', err);
  process.exit(1);
});
