import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Theme } from './backgrounds.js';

// For tests in Node and in jsdom: the tokens of docs/design/tokens.css as they are written, read from the file itself,
// the one place for them (DEC-PF-28).

/** The text of docs/design/tokens.css. */
export const TOKENS_CSS = readFileSync(path.resolve(import.meta.dirname, '../../../../docs/design/tokens.css'), 'utf8');

/** The custom properties a block of CSS declares, with their values. */
function declarations(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], (match[2] as string).trim()]));
}

/** The value of every token in a theme: those of `:root`, and by night those of `[data-theme="dark"]` over them. */
export function tokenValues(theme: Theme): Readonly<Record<string, string>> {
  const css = TOKENS_CSS.replace(/\/\*[\s\S]*?\*\//g, '');
  const day = declarations(/:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '');
  return theme === 'dark' ? { ...day, ...declarations(/\[data-theme="dark"\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? '') } : day;
}
