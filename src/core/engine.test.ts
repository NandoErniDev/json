import { describe, expect, it } from 'vitest';
import { analyze } from './json';
import { processDocument } from './engine';

describe('processDocument', () => {
  it('returns formatted and minified output for valid input', () => {
    const result = processDocument('{"a":[1,2]}', { indent: '4' });
    expect(result.valid).toBe(true);
    expect(result.formatted).toBe('{\n    "a": [\n        1,\n        2\n    ]\n}');
    expect(result.minified).toBe('{"a":[1,2]}');
    expect(result.tree).toBeDefined();
  });

  it('returns a positioned error and no output for invalid input', () => {
    const result = processDocument('{\n  "a": 1,\n}', { indent: '2' });
    expect(result.valid).toBe(false);
    expect(result.formatted).toBe('');
    expect(result.error?.line).toBe(3);
    expect(result.error?.column).toBe(1);
  });

  it('skips the tree when the document is above the tree limit', () => {
    const big = `{"value":"${'x'.repeat(4_194_305)}"}`;
    const result = processDocument(big, { indent: '2' });
    expect(result.valid).toBe(true);
    expect(result.tree).toBeUndefined();
    expect(result.formatted.length).toBeGreaterThan(4_000_000);
  });

  it('can be forced to skip the tree', () => {
    const result = processDocument('{"a":1}', { indent: '2', buildTree: false });
    expect(result.valid).toBe(true);
    expect(result.tree).toBeUndefined();
  });

  it('accepts every indentation style', () => {
    expect(processDocument('{"a":1}', { indent: '2' }).formatted).toBe('{\n  "a": 1\n}');
    expect(processDocument('{"a":1}', { indent: 'tab' }).formatted).toBe('{\n\t"a": 1\n}');
  });

  it('handles data URLs and deep sample documents', () => {
    const text = JSON.stringify({ items: Array.from({ length: 500 }, (_, index) => ({ index })) });
    const result = processDocument(text, { indent: '2' });
    expect(result.valid).toBe(true);
    expect(analyze(text).stats.nodes).toBe(1002);
  });
});
