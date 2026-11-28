import { describe, expect, it } from 'vitest';
import {
  analyze,
  byteLength,
  countLines,
  formatJson,
  locate,
  minifyJson,
  scalarPreview,
} from './json';

const parse = (text: string) => {
  const result = analyze(text);
  if (!result.valid) throw new Error(`Expected valid JSON, got: ${result.error?.message}`);
  return result;
};

describe('analyze', () => {
  it('accepts every JSON value type', () => {
    for (const value of ['null', 'true', 'false', '0', '-1.5e3', '"text"', '[]', '{}']) {
      expect(analyze(value).valid).toBe(true);
    }
  });

  it('parses nested documents and counts nodes', () => {
    const result = parse('{"a":[1,2,3],"b":{"c":null}}');
    expect(result.stats.nodes).toBe(7);
    expect(result.stats.keys).toBe(3);
    expect(result.stats.objects).toBe(2);
    expect(result.stats.arrays).toBe(1);
    expect(result.stats.depth).toBe(3);
  });

  it('keeps duplicate keys as separate tree entries', () => {
    const result = parse('{"a":1,"a":2}');
    expect(result.root?.kind).toBe('object');
    if (result.root?.kind !== 'object') return;
    expect(result.root.entries).toHaveLength(2);
    expect(result.root.entries[1].key).toBe('a');
  });

  it('records precise offsets for tree nodes', () => {
    const text = '{\n  "a": [10, 20]\n}';
    const result = parse(text);
    if (result.root?.kind !== 'object') throw new Error('expected object');
    const array = result.root.entries[0].value;
    expect(text.slice(array.start, array.end)).toBe('[10, 20]');
    if (array.kind !== 'array') throw new Error('expected array');
    expect(text.slice(array.items[1].start, array.items[1].end)).toBe('20');
  });

  it('ignores a leading byte-order mark', () => {
    expect(analyze('\ufeff{"a":1}').valid).toBe(true);
  });

  it('reports an empty document', () => {
    const result = analyze('   ');
    expect(result.valid).toBe(false);
    expect(result.error?.message).toBe('The document is empty');
    expect(result.error?.line).toBe(1);
  });

  it('reports trailing commas with line and column', () => {
    const result = analyze('{\n  "a": 1,\n  "b": 2,\n}\n');
    expect(result.valid).toBe(false);
    expect(result.error?.message).toBe('Trailing comma is not allowed before "}"');
    expect(result.error?.line).toBe(4);
    expect(result.error?.column).toBe(1);
  });

  it('reports trailing commas in arrays', () => {
    const result = analyze('[\n  1,\n  2,\n]');
    expect(result.error?.message).toBe('Trailing comma is not allowed before "]"');
    expect(result.error?.line).toBe(4);
  });

  it('rejects single quoted strings with a hint', () => {
    const result = analyze("{'a': 1}");
    expect(result.valid).toBe(false);
    expect(result.error?.message).toBe('JSON strings must use double quotes');
    expect(result.error?.hint).toContain('double quotes');
  });

  it('rejects comments', () => {
    const lineComment = analyze('{\n  // note\n  "a": 1\n}');
    expect(lineComment.error?.message).toBe('Comments are not allowed in JSON');
    expect(lineComment.error?.line).toBe(2);
    expect(lineComment.error?.column).toBe(3);

    const blockComment = analyze('{/* note */}');
    expect(blockComment.error?.message).toBe('Comments are not allowed in JSON');
  });

  it('rejects undefined, NaN and Infinity with useful hints', () => {
    expect(analyze('{"a": undefined}').error?.message).toBe('undefined is not a JSON value');
    expect(analyze('{"a": NaN}').error?.message).toBe('NaN is not a valid JSON number');
    expect(analyze('{"a": Infinity}').error?.message).toBe('Infinity is not a valid JSON number');
  });

  it('rejects leading zeros', () => {
    const result = analyze('{"a": 07}');
    expect(result.error?.message).toBe('Numbers cannot have leading zeros');
    expect(result.error?.column).toBe(7);
  });

  it('rejects malformed numbers', () => {
    expect(analyze('{"a": 1.}').error?.message).toBe(
      'Invalid number — the decimal point must be followed by a digit',
    );
    expect(analyze('{"a": 1e}').error?.message).toBe(
      'Invalid number — the exponent must contain at least one digit',
    );
    expect(analyze('{"a": .5}').error?.message).toContain('cannot start with it');
    expect(analyze('{"a": -}').error?.message).toBe(
      'Invalid number — a minus sign must be followed by a digit',
    );
  });

  it('reports a line break inside a string as an unterminated string', () => {
    const result = analyze('{\n  "a": "unfinished\n}');
    expect(result.error?.message).toBe(
      'Unterminated string — a line break appeared before the closing quote',
    );
    expect(result.error?.line).toBe(2);
    expect(result.error?.column).toBe(8);
  });

  it('rejects strings that never close', () => {
    const result = analyze('{"a": "unfinished}');
    expect(result.error?.message).toBe('Unterminated string — missing closing double quote');
  });

  it('rejects invalid escape sequences', () => {
    const result = analyze('"a\\x"');
    expect(result.error?.message).toBe('Invalid escape sequence "\\x"');
  });

  it('rejects control characters inside strings', () => {
    const result = analyze('"tab\tinside"');
    expect(result.error?.message).toBe('Unescaped tab inside a string');
  });

  it('rejects incomplete unicode escapes', () => {
    const result = analyze('"\\u12"');
    expect(result.error?.message).toBe('Invalid unicode escape sequence');
  });

  it('rejects content after the root value', () => {
    const result = analyze('{"a": 1} {"b": 2}');
    expect(result.error?.message).toContain('after the JSON value');
  });

  it('rejects missing values', () => {
    expect(analyze('{"a":}').error?.message).toContain('Unexpected');
    expect(analyze('[1, 2').error?.message).toBe('Unterminated array — missing closing "]"');
    expect(analyze('{"a": 1').error?.message).toBe('Unterminated object — missing closing "}"');
  });

  it('rejects missing colons and commas', () => {
    expect(analyze('{"a" 1}').error?.message).toBe('Expected ":" after the property name "a"');
    expect(analyze('{"a": 1 "b": 2}').error?.message).toBe(
      'Expected "," or "}" after the property "a"',
    );
    expect(analyze('[1 2]').error?.message).toContain('Expected "," or "]"');
  });

  it('enforces a nesting limit', () => {
    const deep = '['.repeat(600) + ']'.repeat(600);
    const result = analyze(deep);
    expect(result.valid).toBe(false);
    expect(result.error?.message).toContain('Nesting is deeper than');
  });

  it('can skip building the tree for very large documents', () => {
    const result = analyze('{"a":[1,2]}', { buildTree: false });
    expect(result.valid).toBe(true);
    expect(result.root).toBeUndefined();
    expect(result.stats.nodes).toBe(4);
  });
});

describe('locate', () => {
  it('converts offsets to 1-based line and column', () => {
    const text = '{\n  "a": 1\n}';
    expect(locate(text, 0)).toEqual({ line: 1, column: 1 });
    expect(locate(text, 4)).toEqual({ line: 2, column: 3 });
    expect(locate(text, 11)).toEqual({ line: 3, column: 1 });
  });

  it('handles CRLF line endings', () => {
    expect(locate('{\r\n  "a": 1\r\n}', 5)).toEqual({ line: 2, column: 3 });
  });
});

describe('byteLength and countLines', () => {
  it('counts UTF-8 bytes', () => {
    expect(byteLength('abc')).toBe(3);
    expect(byteLength('é')).toBe(2);
    expect(byteLength('😀')).toBe(4);
    expect(byteLength('{"a":"ü"}')).toBe(10);
  });

  it('counts logical lines', () => {
    expect(countLines('')).toBe(0);
    expect(countLines('a')).toBe(1);
    expect(countLines('a\nb\nc')).toBe(3);
    expect(countLines('a\r\nb')).toBe(2);
  });
});

describe('formatJson', () => {
  it('pretty prints with two spaces', () => {
    expect(formatJson('{"a":1,"b":[1,2],"c":{"d":true}}', '2')).toBe(
      '{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ],\n  "c": {\n    "d": true\n  }\n}',
    );
  });

  it('supports four spaces and tabs', () => {
    expect(formatJson('{"a":1}', '4')).toBe('{\n    "a": 1\n}');
    expect(formatJson('{"a":1}', 'tab')).toBe('{\n\t"a": 1\n}');
  });

  it('keeps empty containers on one line', () => {
    expect(formatJson('{"a":{},"b":[]}', '2')).toBe('{\n  "a": {},\n  "b": []\n}');
  });

  it('collapses existing whitespace', () => {
    expect(formatJson('{\n "a" :\t[ 1 ,2 ]\n}', '2')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
  });

  it('preserves number literals exactly', () => {
    const output = formatJson('{"big":12345678901234567890,"small":1e-7,"exp":1E400}', '2');
    expect(output).toContain('12345678901234567890');
    expect(output).toContain('1e-7');
    expect(output).toContain('1E400');
  });

  it('preserves escapes and whitespace inside strings', () => {
    const output = formatJson('{"a":"line\\nnext \\"quoted\\"  spaced"}', '2');
    expect(output).toContain('"line\\nnext \\"quoted\\"  spaced"');
  });
});

describe('minifyJson', () => {
  it('removes insignificant whitespace', () => {
    expect(minifyJson('{\n  "a": "x y",\n  "b": [1, 2]\n}')).toBe('{"a":"x y","b":[1,2]}');
  });

  it('keeps escapes and empty containers', () => {
    expect(minifyJson('{ "a": "\\n", "b": {}, "c": [] }')).toBe('{"a":"\\n","b":{},"c":[]}');
  });
});

describe('scalarPreview', () => {
  it('renders scalars readably', () => {
    expect(scalarPreview({ kind: 'string', id: 1, start: 0, end: 4, value: 'hi' })).toBe('"hi"');
    expect(scalarPreview({ kind: 'number', id: 2, start: 0, end: 3, raw: '1e3' })).toBe('1e3');
    expect(scalarPreview({ kind: 'boolean', id: 3, start: 0, end: 4, value: true })).toBe('true');
    expect(scalarPreview({ kind: 'null', id: 4, start: 0, end: 4 })).toBe('null');
  });
});
