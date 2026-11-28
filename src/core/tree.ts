import type { JsonNode } from './json';
import { scalarPreview } from './json';

export interface TreeMatch {
  id: number;
  path: string;
  key?: string;
  preview: string;
  start: number;
  end: number;
  /** Paths of the containers that contain this match, outermost first. */
  ancestors: string[];
}

const IDENTIFIER_PATH = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** JSONPath-like label for a node, e.g. $.users[0].name */
export function childPath(parent: string, key: string | number): string {
  if (typeof key === 'number') return `${parent}[${key}]`;
  if (IDENTIFIER_PATH.test(key)) return `${parent}.${key}`;
  return `${parent}[${JSON.stringify(key)}]`;
}

/**
 * Case-insensitive search over keys and scalar values. Returns at most `limit`
 * matches together with the paths of their ancestor containers so the tree can
 * open the path to a match.
 */
export function searchTree(root: JsonNode, query: string, limit = 500): TreeMatch[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];

  const matches: TreeMatch[] = [];
  const ancestors: string[] = [];

  const visit = (node: JsonNode, path: string, key?: string): void => {
    if (matches.length >= limit) return;

    const preview = scalarPreview(node);
    const keyHit = key !== undefined && key.toLowerCase().includes(needle);
    const valueHit = preview.length > 0 && preview.toLowerCase().includes(needle);

    if (keyHit || valueHit) {
      matches.push({
        id: node.id,
        path,
        key,
        preview,
        start: node.start,
        end: node.end,
        ancestors: [...ancestors],
      });
    }

    if (node.kind === 'object') {
      ancestors.push(path);
      for (const entry of node.entries) {
        visit(entry.value, childPath(path, entry.key), entry.key);
        if (matches.length >= limit) break;
      }
      ancestors.pop();
    } else if (node.kind === 'array') {
      ancestors.push(path);
      for (let index = 0; index < node.items.length; index += 1) {
        visit(node.items[index], childPath(path, index));
        if (matches.length >= limit) break;
      }
      ancestors.pop();
    }
  };

  visit(root, '$');
  return matches;
}

/** All container ids below a node, used by “expand all” within a bound. */
export function collectContainerIds(root: JsonNode, limit = 5000): number[] {
  const ids: number[] = [];
  const stack: JsonNode[] = [root];
  while (stack.length > 0 && ids.length < limit) {
    const node = stack.pop() as JsonNode;
    if (node.kind === 'object' || node.kind === 'array') {
      ids.push(node.id);
      if (node.kind === 'object') {
        for (let index = node.entries.length - 1; index >= 0; index -= 1) {
          stack.push(node.entries[index].value);
        }
      } else {
        for (let index = node.items.length - 1; index >= 0; index -= 1) {
          stack.push(node.items[index]);
        }
      }
    }
  }
  return ids;
}
