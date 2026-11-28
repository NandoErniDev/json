import { describe, expect, it } from 'vitest';
import { analyze } from './json';
import { toTypeScript } from './typescript';

const generate = (text: string, rootName = 'Root'): string => {
  const result = analyze(text);
  if (!result.root) throw new Error('expected a tree');
  return toTypeScript(result.root, { rootName });
};

describe('toTypeScript', () => {
  it('generates nested interfaces with optional fields', () => {
    const json = `{
      "id": 42,
      "name": "Ada",
      "active": true,
      "tags": ["a", "b"],
      "address": { "city": "Bern", "zip": "3000" },
      "orders": [
        { "id": 1, "total": 12.5, "note": "gift" },
        { "id": 2, "total": 7 }
      ],
      "meta": null,
      "2fa": false
    }`;

    expect(generate(json)).toBe(
      `export interface Root {
  id: number;
  name: string;
  active: boolean;
  tags: string[];
  address: Address;
  orders: Order[];
  meta: null;
  "2fa": boolean;
}

export interface Order {
  id: number;
  total: number;
  note?: string;
}

export interface Address {
  city: string;
  zip: string;
}
`,
    );
  });

  it('generates a type alias for array roots', () => {
    expect(generate('[{ "a": 1 }]')).toBe(
      `export type Root = RootItem[];

export interface RootItem {
  a: number;
}
`,
    );
  });

  it('generates a type alias for scalar roots', () => {
    expect(generate('"hello"')).toBe('export type Root = string;\n');
    expect(generate('null')).toBe('export type Root = null;\n');
  });

  it('builds unions for heterogeneous arrays', () => {
    expect(generate('[1, "a", null]')).toBe(
      'export type Root = (number | string | null)[];\n',
    );
  });

  it('handles empty containers', () => {
    expect(generate('{ "list": [], "meta": {} }')).toBe(
      `export interface Root {
  list: unknown[];
  meta: Meta;
}

export interface Meta {
  [key: string]: unknown;
}
`,
    );
  });

  it('sanitises the root name and keeps it a valid identifier', () => {
    expect(generate('{"a":1}', 'api-response')).toContain('export interface ApiResponse');
    expect(generate('{"a":1}', '2things')).toContain('export interface _2things');
    expect(generate('{"a":1}', '')).toContain('export interface Root');
  });

  it('uses singular item names for arrays of objects', () => {
    expect(generate('{"users":[{"id":1},{"id":2}]}')).toContain('export interface User');
    expect(generate('{"categories":[{"id":1}]}')).toContain('export interface Category');
    expect(generate('{"releases":[{"id":1}]}')).toContain('export interface Release');
    expect(generate('{"addresses":[{"id":1}]}')).toContain('export interface Address');
    expect(generate('{"boxes":[{"id":1}]}')).toContain('export interface Box');
  });

  it('merges differing object shapes into one interface', () => {
    const output = generate('[{"a":1,"b":"x"},{"a":2,"c":true}]');
    expect(output).toContain('a: number;');
    expect(output).toContain('b?: string;');
    expect(output).toContain('c?: boolean;');
  });

  it('quotes property names that are not identifiers', () => {
    const output = generate('{"first-name":"Ada","ok":1}');
    expect(output).toContain('"first-name": string;');
    expect(output).toContain('ok: number;');
  });
});
