import type { JsonEntry, JsonError, JsonNode, JsonStats } from './json';
import { scanLiteral, scanNumber, scanString } from './scanner';
import {
  JsonSyntaxError,
  byteLength,
  countLines,
  describeAt,
  isDigit,
  isIdentifierStart,
  isWhitespace,
  locate,
} from './syntax';

export interface AnalyzeOptions {
  /** Build the node tree. Disable for very large documents. */
  buildTree?: boolean;
  /** Maximum nesting depth. */
  maxDepth?: number;
}

export interface AnalyzeResult {
  valid: boolean;
  error?: JsonError;
  root?: JsonNode;
  stats: JsonStats;
  elapsedMs: number;
}

const DEFAULT_MAX_DEPTH = 512;

const emptyStats = (): JsonStats => ({
  bytes: 0,
  characters: 0,
  lines: 0,
  nodes: 0,
  keys: 0,
  depth: 0,
  objects: 0,
  arrays: 0,
});

const now = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

class Parser {
  private pos = 0;
  private nextNodeId = 1;
  private readonly text: string;
  private readonly tree: boolean;
  private readonly maxDepth: number;
  private readonly stats: JsonStats;

  constructor(text: string, options: AnalyzeOptions, stats: JsonStats) {
    this.text = text;
    this.tree = options.buildTree !== false;
    this.maxDepth = options.maxDepth ?? DEFAULT_MAX_DEPTH;
    this.stats = stats;
  }

  parse(): JsonNode | undefined {
    // A byte-order mark is common in files saved by Windows tools; it is not
    // valid JSON but ignoring it matches what users expect from a formatter.
    if (this.text.charCodeAt(0) === 0xfeff) this.pos = 1;
    this.skipWhitespace();
    if (this.pos >= this.text.length) {
      throw new JsonSyntaxError(
        'The document is empty',
        0,
        0,
        'Paste or type a JSON value to validate it.',
      );
    }
    const root = this.parseValue(1);
    this.skipWhitespace();
    if (this.pos < this.text.length) {
      throw new JsonSyntaxError(
        `Unexpected ${describeAt(this.text, this.pos)} after the JSON value`,
        this.pos,
        1,
        'A JSON document must contain exactly one value. Remove the extra content.',
      );
    }
    return root;
  }

  private id(): number {
    return this.nextNodeId++;
  }

  private fail(message: string, offset: number, length: number, hint?: string): never {
    throw new JsonSyntaxError(message, offset, Math.max(1, length), hint);
  }

  private skipWhitespace(): void {
    while (this.pos < this.text.length && isWhitespace(this.text[this.pos])) this.pos += 1;
  }

  private parseValue(depth: number): JsonNode | undefined {
    this.skipWhitespace();
    if (depth > this.maxDepth) {
      this.fail(
        `Nesting is deeper than the supported limit of ${this.maxDepth} levels`,
        this.pos,
        1,
        'Flatten the structure or raise the depth limit before trying again.',
      );
    }
    if (this.pos >= this.text.length) {
      this.fail(
        'Unexpected end of input — a value is expected here',
        this.pos,
        0,
        'Check for a missing value after a colon, comma or opening bracket.',
      );
    }

    this.stats.depth = Math.max(this.stats.depth, depth);

    const char = this.text[this.pos];
    switch (char) {
      case '{':
        return this.parseObject(depth);
      case '[':
        return this.parseArray(depth);
      case '"': {
        const string = this.readString();
        this.stats.nodes += 1;
        return this.tree
          ? { kind: 'string', id: this.id(), start: string.start, end: string.end, value: string.value }
          : undefined;
      }
      case '-':
        return this.parseNumber();
      case 't':
        return this.parseLiteral('true', depth);
      case 'f':
        return this.parseLiteral('false', depth);
      case 'n':
        return this.parseLiteral('null', depth);
      default:
        break;
    }

    if (isDigit(char)) return this.parseNumber();

    if (char === "'") {
      this.fail(
        'JSON strings must use double quotes',
        this.pos,
        1,
        'Replace the single quotes with double quotes: "value".',
      );
    }

    if (char === '/' && (this.text[this.pos + 1] === '/' || this.text[this.pos + 1] === '*')) {
      this.fail(
        'Comments are not allowed in JSON',
        this.pos,
        2,
        'Remove the comment; JSON has no comment syntax.',
      );
    }

    if (char === '#') {
      this.fail(
        'Comments are not allowed in JSON',
        this.pos,
        1,
        'Remove the comment; JSON has no comment syntax.',
      );
    }

    if (isIdentifierStart(char)) {
      let end = this.pos;
      while (end < this.text.length && /[A-Za-z0-9_$]/.test(this.text[end])) end += 1;
      const word = this.text.slice(this.pos, end);
      if (word === 'undefined') {
        this.fail(
          'undefined is not a JSON value',
          this.pos,
          word.length,
          'Use null when a value is intentionally absent.',
        );
      }
      if (word === 'NaN' || word === 'Infinity') {
        this.fail(
          `${word} is not a valid JSON number`,
          this.pos,
          word.length,
          'JSON numbers must be finite decimal numbers such as 0, 12.5 or 1e6.',
        );
      }
      this.fail(
        `Unexpected identifier "${word}"`,
        this.pos,
        word.length,
        'JSON values must be an object, array, string, number, true, false or null.',
      );
    }

    if (char === '+' || char === '.') {
      this.fail(
        `Unexpected ${describeAt(this.text, this.pos)} — a number cannot start with it`,
        this.pos,
        1,
        'JSON numbers look like 7, -7, 0.5 or 1.2e3. A leading + or a bare decimal point is invalid.',
      );
    }

    this.fail(
      `Unexpected ${describeAt(this.text, this.pos)}`,
      this.pos,
      1,
      'Expected a value: an object, array, string, number, true, false or null.',
    );
  }

  private parseObject(depth: number): JsonNode | undefined {
    const start = this.pos;
    this.pos += 1;
    this.stats.nodes += 1;
    this.stats.objects += 1;
    this.stats.depth = Math.max(this.stats.depth, depth);

    const entries: JsonEntry[] = [];
    this.skipWhitespace();
    if (this.text[this.pos] === '}') {
      this.pos += 1;
      return this.tree ? { kind: 'object', id: this.id(), start, end: this.pos, entries } : undefined;
    }

    for (;;) {
      this.skipWhitespace();
      if (this.pos >= this.text.length) {
        this.fail(
          'Unterminated object — expected a property name and a closing "}"',
          this.pos,
          0,
          'Every "{" needs a matching "}".',
        );
      }
      const char = this.text[this.pos];
      if (char === '}') {
        this.fail(
          'Trailing comma is not allowed before "}"',
          this.pos,
          1,
          'Remove the comma: JSON does not allow trailing commas.',
        );
      }
      if (char !== '"') {
        if (char === "'") {
          this.fail(
            'JSON strings must use double quotes',
            this.pos,
            1,
            'Replace the single quotes with double quotes: "key": value.',
          );
        }
        if (char === '/' && (this.text[this.pos + 1] === '/' || this.text[this.pos + 1] === '*')) {
          this.fail(
            'Comments are not allowed in JSON',
            this.pos,
            2,
            'Remove the comment; JSON has no comment syntax.',
          );
        }
        if (char === '#') {
          this.fail(
            'Comments are not allowed in JSON',
            this.pos,
            1,
            'Remove the comment; JSON has no comment syntax.',
          );
        }
        this.fail(
          `Expected a property name in double quotes, found ${describeAt(this.text, this.pos)}`,
          this.pos,
          1,
          'Object keys must be strings wrapped in double quotes, followed by a colon.',
        );
      }

      const key = this.readString();
      this.stats.keys += 1;

      this.skipWhitespace();
      if (this.text[this.pos] !== ':') {
        if (this.pos >= this.text.length) {
          this.fail(
            'Unterminated object — expected ":" after the property name',
            this.pos,
            0,
            'Add the missing value and the closing "}".',
          );
        }
        this.fail(
          `Expected ":" after the property name ${JSON.stringify(key.value)}`,
          this.pos,
          1,
          'Every property name must be followed by a colon and a value.',
        );
      }
      this.pos += 1;

      const value = this.parseValue(depth + 1);
      if (this.tree) {
        entries.push({ key: key.value, keyStart: key.start, keyEnd: key.end, value: value as JsonNode });
      }

      this.skipWhitespace();
      const next = this.text[this.pos];
      if (next === ',') {
        this.pos += 1;
        continue;
      }
      if (next === '}') {
        this.pos += 1;
        return this.tree
          ? { kind: 'object', id: this.id(), start, end: this.pos, entries }
          : undefined;
      }
      if (this.pos >= this.text.length) {
        this.fail(
          'Unterminated object — missing closing "}"',
          this.pos,
          0,
          'Add the closing "}" for this object.',
        );
      }
      this.fail(
        `Expected "," or "}" after the property ${JSON.stringify(key.value)}`,
        this.pos,
        1,
        'Separate properties with a comma and close the object with "}".',
      );
    }
  }

  private parseArray(depth: number): JsonNode | undefined {
    const start = this.pos;
    this.pos += 1;
    this.stats.nodes += 1;
    this.stats.arrays += 1;
    this.stats.depth = Math.max(this.stats.depth, depth);

    const items: JsonNode[] = [];
    this.skipWhitespace();
    if (this.text[this.pos] === ']') {
      this.pos += 1;
      return this.tree ? { kind: 'array', id: this.id(), start, end: this.pos, items } : undefined;
    }

    for (;;) {
      this.skipWhitespace();
      if (this.text[this.pos] === ']') {
        this.fail(
          'Trailing comma is not allowed before "]"',
          this.pos,
          1,
          'Remove the comma: JSON does not allow trailing commas.',
        );
      }
      const value = this.parseValue(depth + 1);
      if (this.tree) items.push(value as JsonNode);

      this.skipWhitespace();
      const next = this.text[this.pos];
      if (next === ',') {
        this.pos += 1;
        continue;
      }
      if (next === ']') {
        this.pos += 1;
        return this.tree
          ? { kind: 'array', id: this.id(), start, end: this.pos, items }
          : undefined;
      }
      if (this.pos >= this.text.length) {
        this.fail(
          'Unterminated array — missing closing "]"',
          this.pos,
          0,
          'Add the closing "]" for this array.',
        );
      }
      this.fail(
        `Expected "," or "]" in the array, found ${describeAt(this.text, this.pos)}`,
        this.pos,
        1,
        'Separate array items with a comma and close the array with "]".',
      );
    }
  }

  private readString(): { value: string; start: number; end: number } {
    const scanned = scanString(this.text, this.pos);
    this.pos = scanned.end;
    return scanned;
  }

  private parseNumber(): JsonNode | undefined {
    const scanned = scanNumber(this.text, this.pos);
    this.pos = scanned.end;
    this.stats.nodes += 1;
    return this.tree
      ? { kind: 'number', id: this.id(), start: scanned.start, end: scanned.end, raw: scanned.raw }
      : undefined;
  }

  private parseLiteral(literal: 'true' | 'false' | 'null', depth: number): JsonNode | undefined {
    const start = this.pos;
    this.pos = scanLiteral(this.text, this.pos, literal);
    this.stats.nodes += 1;
    this.stats.depth = Math.max(this.stats.depth, depth);

    if (!this.tree) return undefined;
    if (literal === 'null') {
      return { kind: 'null', id: this.id(), start, end: this.pos };
    }
    return {
      kind: 'boolean',
      id: this.id(),
      start,
      end: this.pos,
      value: literal === 'true',
    };
  }
}

export function analyze(text: string, options: AnalyzeOptions = {}): AnalyzeResult {
  const started = now();
  const stats = emptyStats();
  stats.characters = text.length;
  stats.bytes = byteLength(text);
  stats.lines = countLines(text);

  const parser = new Parser(text, options, stats);
  try {
    const root = parser.parse();
    return { valid: true, root, stats, elapsedMs: now() - started };
  } catch (error) {
    if (error instanceof JsonSyntaxError) {
      const { line, column } = locate(text, error.offset);
      return {
        valid: false,
        error: {
          message: error.message,
          hint: error.hint,
          offset: error.offset,
          length: error.length,
          line,
          column,
        },
        stats,
        elapsedMs: now() - started,
      };
    }
    throw error;
  }
}
