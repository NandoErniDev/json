import type { ArrayNode, JsonNode, ObjectNode } from './json';

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function singular(word: string): string {
  if (/ies$/i.test(word)) return `${word.slice(0, -3)}y`;
  if (/(sses|ches|shes|xes|zes)$/i.test(word)) return word.slice(0, -2);
  if (/s$/i.test(word) && !/ss$/i.test(word)) return word.slice(0, -1);
  return word;
}

function pascal(value: string): string {
  const parts = value
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'Value';
  const name = parts
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return /^[0-9]/.test(name) ? `_${name}` : name;
}

function propertyName(key: string): string {
  return IDENTIFIER.test(key) ? key : JSON.stringify(key);
}

function simplify(types: string[]): string {
  const unique = [...new Set(types)];
  if (unique.length === 0) return 'unknown';
  if (unique.includes('unknown') && unique.length > 1) {
    return unique.filter((type) => type !== 'unknown').join(' | ');
  }
  if (unique.length === 1) return unique[0];
  const ordered = [...unique].sort((a, b) => {
    if (a === 'null') return 1;
    if (b === 'null') return -1;
    return 0;
  });
  return ordered.join(' | ');
}

const needsParens = (type: string): boolean => type.includes(' | ');

class TypeGenerator {
  private declarations: string[] = [];
  private readonly names = new Map<string, number>();
  private readonly rootName: string;

  constructor(rootName: string) {
    this.rootName = rootName.trim() ? pascal(rootName) : 'Root';
  }

  build(root: JsonNode): string {
    let rootType: string;
    if (root.kind === 'object') {
      rootType = this.interfaceFrom([root], this.rootName);
    } else if (root.kind === 'array') {
      rootType = this.arrayFrom(root, this.rootName);
    } else {
      rootType = this.typeFrom(root, this.rootName);
    }

    const declarations = [...this.declarations];
    const rootDeclaration =
      root.kind === 'object'
        ? ''
        : `export type ${this.rootName} = ${rootType};`;

    const blocks = [...declarations.reverse()];
    if (rootDeclaration) blocks.unshift(rootDeclaration);
    return `${blocks.join('\n\n')}\n`;
  }

  private unique(base: string): string {
    const used = this.names.get(base) ?? 0;
    this.names.set(base, used + 1);
    return used === 0 ? base : `${base}${used + 1}`;
  }

  private typeFrom(node: JsonNode, hint: string): string {
    switch (node.kind) {
      case 'object':
        return this.interfaceFrom([node], hint);
      case 'array':
        return this.arrayFrom(node, hint);
      case 'string':
        return 'string';
      case 'number':
        return 'number';
      case 'boolean':
        return 'boolean';
      case 'null':
        return 'null';
    }
  }

  private interfaceFrom(nodes: ObjectNode[], hint: string): string {
    const name = this.unique(pascal(hint) || 'Value');
    const fields = new Map<string, { types: string[]; count: number }>();

    for (const node of nodes) {
      for (const entry of node.entries) {
        let field = fields.get(entry.key);
        if (!field) {
          field = { types: [], count: 0 };
          fields.set(entry.key, field);
        }
        field.count += 1;
        const childHint = pascal(entry.key) || `${name}Value`;
        const type = this.typeFrom(entry.value, childHint);
        if (!field.types.includes(type)) field.types.push(type);
      }
    }

    if (fields.size === 0) {
      const declaration = `export interface ${name} {\n  [key: string]: unknown;\n}`;
      this.declarations.push(declaration);
      return name;
    }

    const lines = [...fields.entries()].map(([key, field]) => {
      const optional = nodes.length > 1 && field.count < nodes.length ? '?' : '';
      return `  ${propertyName(key)}${optional}: ${simplify(field.types)};`;
    });

    this.declarations.push(`export interface ${name} {\n${lines.join('\n')}\n}`);
    return name;
  }

  private arrayFrom(node: ArrayNode, hint: string): string {
    if (node.items.length === 0) return 'unknown[]';

    const base = pascal(hint) || 'Item';
    const single = pascal(singular(base));
    const itemHint = single === base ? `${base}Item` : single;

    const objectItems = node.items.filter((item): item is ObjectNode => item.kind === 'object');
    const hasNull = node.items.some((item) => item.kind === 'null');
    const otherItems = node.items.filter((item) => item.kind !== 'object' && item.kind !== 'null');

    const types: string[] = [];
    if (objectItems.length > 0) types.push(this.interfaceFrom(objectItems, itemHint));
    for (const item of otherItems) {
      const type = this.typeFrom(item, itemHint);
      if (!types.includes(type)) types.push(type);
    }
    if (hasNull) types.push('null');

    const element = simplify(types);
    return needsParens(element) ? `(${element})[]` : `${element}[]`;
  }
}

export interface TypeScriptOptions {
  rootName?: string;
}

/** Generate TypeScript interfaces from a parsed JSON tree. */
export function toTypeScript(root: JsonNode, options: TypeScriptOptions = {}): string {
  const generator = new TypeGenerator(options.rootName ?? 'Root');
  return generator.build(root);
}
