import { describe, expect, it } from 'vitest';
import { analyze } from './json';
import { childPath, searchTree } from './tree';

const sample = `{
  "name": "json",
  "maintainer": { "name": "Nando", "url": "https://naerdev.ch" },
  "keywords": ["json", "formatter"],
  "nested": [{ "name": "deep" }]
}`;

const tree = () => {
  const result = analyze(sample);
  if (!result.root) throw new Error('expected a tree');
  return result.root;
};

describe('childPath', () => {
  it('uses dot notation for identifiers and brackets for everything else', () => {
    expect(childPath('$', 'name')).toBe('$.name');
    expect(childPath('$', 0)).toBe('$[0]');
    expect(childPath('$', 'first-name')).toBe('$["first-name"]');
    expect(childPath('$.items', 2)).toBe('$.items[2]');
  });
});

describe('searchTree', () => {
  it('finds keys and values case-insensitively', () => {
    const matches = searchTree(tree(), 'NANDO');
    expect(matches).toHaveLength(1);
    expect(matches[0].path).toBe('$.maintainer.name');
    expect(matches[0].ancestors).toEqual(['$', '$.maintainer']);
  });

  it('matches scalar values', () => {
    const matches = searchTree(tree(), 'formatter');
    expect(matches).toHaveLength(1);
    expect(matches[0].path).toBe('$.keywords[1]');
  });

  it('finds nested keys at any depth', () => {
    const matches = searchTree(tree(), 'name');
    expect(matches.map((match) => match.path)).toEqual([
      '$.name',
      '$.maintainer.name',
      '$.nested[0].name',
    ]);
  });

  it('returns nothing for a blank query', () => {
    expect(searchTree(tree(), '   ')).toEqual([]);
  });

  it('respects the match limit', () => {
    const matches = searchTree(tree(), 'e', 2);
    expect(matches).toHaveLength(2);
  });

  it('includes offsets that point at the matching value', () => {
    const matches = searchTree(tree(), 'formatter');
    expect(sample.slice(matches[0].start, matches[0].end)).toBe('"formatter"');
  });
});
