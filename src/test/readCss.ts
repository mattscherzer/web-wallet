/// <reference types="node" />
import { readFileSync } from 'node:fs';

const ENTRY = new URL('../index.css', import.meta.url);
const IMPORT = /^@import\s+(?:url\()?['"]([^'"]+)['"]\)?\s*;\s*$/gm;

export function cssImports(): string[] {
  const entry = withoutComments(readFileSync(ENTRY, 'utf8'));
  return [...entry.matchAll(IMPORT)].map((m) => m[1]);
}

export const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Top-level [header, body] pairs; comments must be stripped first. */
export function cssBlocks(text: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  let depth = 0;
  let start = 0;
  let headerStart = 0;
  let header = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') {
      if (depth === 0) {
        header = text.slice(headerStart, i).trim();
        start = i + 1;
      }
      depth++;
    } else if (text[i] === '}') {
      depth--;
      if (depth === 0) {
        out.push([header, text.slice(start, i)]);
        headerStart = i + 1;
      }
    }
  }
  return out;
}

export function readCss(): string {
  const entry = readFileSync(ENTRY, 'utf8');
  return entry.replace(IMPORT, (_all, path: string) => {
    const file = readFileSync(new URL(path, ENTRY), 'utf8');
    if (!file.trim()) throw new Error(`empty stylesheet: ${path}`);
    return file;
  });
}
