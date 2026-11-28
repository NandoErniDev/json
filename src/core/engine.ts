import {
  analyze,
  formatJson,
  minifyJson,
  type IndentStyle,
  type JsonError,
  type JsonNode,
  type JsonStats,
} from './json';

/** Documents above this size skip the tree: formatting and validation still work. */
export const TREE_LIMIT_CHARACTERS = 4_194_304;

export interface ProcessOptions {
  indent: IndentStyle;
  buildTree?: boolean;
}

export interface ProcessResult {
  valid: boolean;
  error?: JsonError;
  stats: JsonStats;
  formatted: string;
  minified: string;
  tree?: JsonNode;
  elapsedMs: number;
}

export function processDocument(text: string, options: ProcessOptions): ProcessResult {
  const buildTree = options.buildTree ?? text.length <= TREE_LIMIT_CHARACTERS;
  const result = analyze(text, { buildTree });

  if (!result.valid) {
    return {
      valid: false,
      error: result.error,
      stats: result.stats,
      formatted: '',
      minified: '',
      tree: undefined,
      elapsedMs: result.elapsedMs,
    };
  }

  return {
    valid: true,
    stats: result.stats,
    formatted: formatJson(text, options.indent),
    minified: minifyJson(text),
    tree: result.root,
    elapsedMs: result.elapsedMs,
  };
}

export function emptyResult(): ProcessResult {
  return {
    valid: true,
    stats: {
      bytes: 0,
      characters: 0,
      lines: 0,
      nodes: 0,
      keys: 0,
      depth: 0,
      objects: 0,
      arrays: 0,
    },
    formatted: '',
    minified: '',
    elapsedMs: 0,
  };
}
