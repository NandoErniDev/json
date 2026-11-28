import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { nodeSizeLabel, scalarPreview, type JsonNode } from '../core/json';
import { childPath, type TreeMatch } from '../core/tree';
import { IconChevron } from './icons';

const CHILD_BATCH = 100;

interface TreeViewProps {
  root: JsonNode;
  query: string;
  matches: TreeMatch[];
  activeMatchId: number | null;
  resetKey: number;
  onReveal: (start: number, end: number) => void;
}

function Highlighted({ text, query }: { text: string; query: string }): ReactNode {
  const needle = query.trim().toLowerCase();
  if (!needle) return text;

  const lower = text.toLowerCase();
  const parts: ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  for (;;) {
    const found = lower.indexOf(needle, cursor);
    if (found === -1) {
      parts.push(text.slice(cursor));
      break;
    }
    if (found > cursor) parts.push(text.slice(cursor, found));
    parts.push(<mark key={key++}>{text.slice(found, found + needle.length)}</mark>);
    cursor = found + needle.length;
    if (cursor >= text.length) break;
  }

  return <>{parts}</>;
}

interface TreeRowProps {
  node: JsonNode;
  label?: string;
  path: string;
  depth: number;
  query: string;
  expanded: Set<string>;
  onToggle: (path: string) => void;
  matchIds: Set<number>;
  activeId: number | null;
  onReveal: (start: number, end: number) => void;
}

function TreeRow({
  node,
  label,
  path,
  depth,
  query,
  expanded,
  onToggle,
  matchIds,
  activeId,
  onReveal,
}: TreeRowProps) {
  const [limit, setLimit] = useState(CHILD_BATCH);
  const isContainer = node.kind === 'object' || node.kind === 'array';
  const isExpanded = isContainer && expanded.has(path);
  const isMatch = matchIds.has(node.id);
  const isActive = activeId === node.id;

  const activate = () => {
    if (isContainer) onToggle(path);
    else onReveal(node.start, node.end);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      activate();
    } else if (isContainer && event.key === 'ArrowRight' && !isExpanded) {
      event.preventDefault();
      onToggle(path);
    } else if (isContainer && event.key === 'ArrowLeft' && isExpanded) {
      event.preventDefault();
      onToggle(path);
    }
  };

  const children: { node: JsonNode; label: string; path: string }[] = [];
  if (isExpanded && node.kind === 'object') {
    for (const entry of node.entries.slice(0, limit)) {
      children.push({ node: entry.value, label: entry.key, path: childPath(path, entry.key) });
    }
  } else if (isExpanded && node.kind === 'array') {
    node.items.slice(0, limit).forEach((item, index) => {
      children.push({ node: item, label: String(index), path: childPath(path, index) });
    });
  }

  const total = node.kind === 'object' ? node.entries.length : node.kind === 'array' ? node.items.length : 0;
  const remaining = total - children.length;

  return (
    <>
      <div
        className={`tree-row${isActive ? ' is-active' : ''}${isMatch ? ' is-match' : ''}`}
        style={{ paddingLeft: `${8 + depth * 15}px` }}
        role="treeitem"
        aria-expanded={isContainer ? isExpanded : undefined}
        aria-level={depth + 1}
        tabIndex={0}
        data-path={path}
        onClick={activate}
        onKeyDown={handleKeyDown}
        title={isContainer ? `${path} — click to ${isExpanded ? 'collapse' : 'expand'}` : `${path} — click to reveal`}
      >
        <span className="tree-chevron" aria-hidden="true">
          {isContainer ? <IconChevron open={isExpanded} /> : <span className="tree-leaf" />}
        </span>

        {label !== undefined ? (
          <>
            <span className="tree-key">
              <Highlighted text={label} query={query} />
            </span>
            <span className="tree-colon">:</span>
          </>
        ) : null}

        {node.kind === 'object' || node.kind === 'array' ? (
          <span className="tree-summary">
            <span className="tree-bracket">{node.kind === 'object' ? '{' : '['}</span>
            <span className="tree-count">{nodeSizeLabel(node)}</span>
            <span className="tree-bracket">{node.kind === 'object' ? '}' : ']'}</span>
          </span>
        ) : (
          <span className={`tree-scalar tree-${node.kind}`}>
            <Highlighted text={scalarPreview(node)} query={query} />
          </span>
        )}
      </div>

      {children.map((child) => (
        <TreeRow
          key={child.path}
          node={child.node}
          label={child.label}
          path={child.path}
          depth={depth + 1}
          query={query}
          expanded={expanded}
          onToggle={onToggle}
          matchIds={matchIds}
          activeId={activeId}
          onReveal={onReveal}
        />
      ))}

      {isExpanded && remaining > 0 ? (
        <button
          type="button"
          className="tree-more"
          style={{ marginLeft: `${8 + (depth + 1) * 15}px` }}
          onClick={(event) => {
            event.stopPropagation();
            setLimit((current) => current + CHILD_BATCH);
          }}
        >
          Show {Math.min(CHILD_BATCH, remaining)} more of {total}
        </button>
      ) : null}
    </>
  );
}

export function TreeView({ root, query, matches, activeMatchId, resetKey, onReveal }: TreeViewProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['$']));

  useEffect(() => {
    setExpanded(new Set(['$']));
  }, [resetKey]);

  useEffect(() => {
    if (matches.length === 0) return;
    setExpanded((current) => {
      const next = new Set(current);
      for (const match of matches) {
        for (const ancestor of match.ancestors) next.add(ancestor);
      }
      return next;
    });
  }, [matches]);

  const toggle = (path: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const matchIds = new Set(matches.map((match) => match.id));

  return (
    <div className="tree" role="tree" aria-label="JSON tree">
      <TreeRow
        node={root}
        path="$"
        depth={0}
        query={query}
        expanded={expanded}
        onToggle={toggle}
        matchIds={matchIds}
        activeId={activeMatchId}
        onReveal={onReveal}
      />
    </div>
  );
}
