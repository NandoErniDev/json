/**
 * JSON core: public types, formatting and minification.
 *
 * The strict parser lives in ./parser, the scalar scanners in ./scanner and the
 * character helpers in ./syntax. Everything is re-exported here so callers only
 * ever import from this module.
 */
import { isWhitespace } from './syntax';

export type IndentStyle = '2' | '4' | 'tab';

export interface JsonError {
  message: string;
  hint?: string;
  /** Character offset where the problem starts. */
  offset: number;
  /** Number of characters worth highlighting. */
  length: number;
  /** 1-based line number. */
  line: number;
  /** 1-based column number. */
  column: number;
}

export interface JsonStats {
  bytes: number;
  characters: number;
  lines: number;
  nodes: number;
  keys: number;
  depth: number;
  objects: number;
  arrays: number;
}

export interface JsonEntry {
  key: string;
  keyStart: number;
  keyEnd: number;
  value: JsonNode;
}

export type JsonNode =
  | { kind: 'object'; id: number; start: number; end: number; entries: JsonEntry[] }
  | { kind: 'array'; id: number; start: number; end: number; items: JsonNode[] }
  | { kind: 'string'; id: number; start: number; end: number; value: string }
  | { kind: 'number'; id: number; start: number; end: number; raw: string }
  | { kind: 'boolean'; id: number; start: number; end: number; value: boolean }
  | { kind: 'null'; id: number; start: number; end: number };

export type ObjectNode = Extract<JsonNode, { kind: 'object' }>;
export type ArrayNode = Extract<JsonNode, { kind: 'array' }>;
export type ScalarNode = Extract<JsonNode, { kind: 'string' | 'number' | 'boolean' | 'null' }>;

export { analyze } from './parser';
export type { AnalyzeOptions, AnalyzeResult } from './parser';
export { byteLength, countLines, locate } from './syntax';

export function indentUnit(style: IndentStyle): string {
  if (style === 'tab') return '\t';
  return ' '.repeat(Number(style));
}

/**
 * Pretty-print valid JSON. The scan works on raw characters, so number
 * literals such as 12345678901234567890 or 1e400 keep their exact spelling.
 */
export function formatJson(text: string, style: IndentStyle = '2'): string {
  const unit = indentUnit(style);
  const out: string[] = [];
  const length = text.length;
  let depth = 0;
  let index = 0;

  while (index < length) {
    const char = text[index];

    if (char === '"') {
      const start = index;
      index += 1;
      while (index < length) {
        const inner = text[index];
        if (inner === '\\') {
          index += 2;
          continue;
        }
        index += 1;
        if (inner === '"') break;
      }
      out.push(text.slice(start, index));
      continue;
    }

    if (char === '{' || char === '[') {
      depth += 1;
      let lookahead = index + 1;
      while (lookahead < length && isWhitespace(text[lookahead])) lookahead += 1;
      const closing = char === '{' ? '}' : ']';
      if (text[lookahead] === closing) {
        out.push(char + closing);
        index = lookahead + 1;
        depth -= 1;
        continue;
      }
      out.push(char, '\n', unit.repeat(depth));
      index += 1;
      continue;
    }

    if (char === '}' || char === ']') {
      depth = Math.max(0, depth - 1);
      out.push('\n', unit.repeat(depth), char);
      index += 1;
      continue;
    }

    if (char === ',') {
      out.push(',', '\n', unit.repeat(depth));
      index += 1;
      continue;
    }

    if (char === ':') {
      out.push(': ');
      index += 1;
      continue;
    }

    if (isWhitespace(char)) {
      index += 1;
      continue;
    }

    out.push(char);
    index += 1;
  }

  return out.join('');
}

/** Remove all insignificant whitespace, keeping string contents untouched. */
export function minifyJson(text: string): string {
  const out: string[] = [];
  const length = text.length;
  let index = 0;

  while (index < length) {
    const char = text[index];
    if (char === '"') {
      const start = index;
      index += 1;
      while (index < length) {
        const inner = text[index];
        if (inner === '\\') {
          index += 2;
          continue;
        }
        index += 1;
        if (inner === '"') break;
      }
      out.push(text.slice(start, index));
      continue;
    }
    if (!isWhitespace(char)) out.push(char);
    index += 1;
  }

  return out.join('');
}

/** Short one-line representation of a scalar node. */
export function scalarPreview(node: JsonNode): string {
  switch (node.kind) {
    case 'string':
      return JSON.stringify(node.value);
    case 'number':
      return node.raw;
    case 'boolean':
      return String(node.value);
    case 'null':
      return 'null';
    default:
      return '';
  }
}

export function containerSize(node: JsonNode): number {
  if (node.kind === 'object') return node.entries.length;
  if (node.kind === 'array') return node.items.length;
  return 0;
}

/** Human readable summary of a node, used in the tree view. */
export function nodeSizeLabel(node: JsonNode): string {
  if (node.kind === 'object') {
    const count = node.entries.length;
    return `${count} ${count === 1 ? 'key' : 'keys'}`;
  }
  if (node.kind === 'array') {
    const count = node.items.length;
    return `${count} ${count === 1 ? 'item' : 'items'}`;
  }
  return '';
}
