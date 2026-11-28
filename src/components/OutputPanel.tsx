import type { RefObject } from 'react';
import { TREE_LIMIT_CHARACTERS, type ProcessResult } from '../core/engine';
import type { IndentStyle, JsonError } from '../core/json';
import type { TreeMatch } from '../core/tree';
import type { Theme } from '../hooks/useTheme';
import { formatBytes } from '../lib/browser';
import { CodeEditor } from './CodeEditor';
import { EmptyState } from './AppChrome';
import { TreeView } from './TreeView';
import { IconArrowDown, IconArrowUp, IconClose, IconCopy, IconSearch } from './icons';

export type Panel = 'output' | 'tree' | 'types';
export type OutputMode = 'pretty' | 'minify';

export interface OutputPanelProps {
  result: ProcessResult;
  error: JsonError | null;
  theme: Theme;
  indent: IndentStyle;
  panel: Panel;
  outputMode: OutputMode;
  query: string;
  matches: TreeMatch[];
  activeIndex: number;
  activeMatch: TreeMatch | null;
  typescript: string | null;
  rootName: string;
  resetKey: number;
  searchRef: RefObject<HTMLInputElement | null>;
  onPanelChange: (panel: Panel) => void;
  onOutputModeChange: (mode: OutputMode) => void;
  onQueryChange: (value: string) => void;
  onJumpMatch: (index: number) => void;
  onCollapse: () => void;
  onReveal: (start: number, end: number) => void;
  onRootNameChange: (value: string) => void;
  onCopyTypes: () => void;
}

export function OutputPanel({
  result,
  error,
  theme,
  indent,
  panel,
  outputMode,
  query,
  matches,
  activeIndex,
  activeMatch,
  typescript,
  rootName,
  resetKey,
  searchRef,
  onPanelChange,
  onOutputModeChange,
  onQueryChange,
  onJumpMatch,
  onCollapse,
  onReveal,
  onRootNameChange,
  onCopyTypes,
}: OutputPanelProps) {
  const outputText = outputMode === 'minify' ? result.minified : result.formatted;

  return (
    <section className="panel" aria-label="JSON output">
      <div className="panel-head">
        <div className="tabs" role="tablist" aria-label="Output views">
          <button
            type="button"
            role="tab"
            aria-selected={panel === 'output'}
            className={`tab${panel === 'output' ? ' is-active' : ''}`}
            onClick={() => onPanelChange('output')}
          >
            Output
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panel === 'tree'}
            className={`tab${panel === 'tree' ? ' is-active' : ''}`}
            onClick={() => onPanelChange('tree')}
          >
            Tree
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={panel === 'types'}
            className={`tab${panel === 'types' ? ' is-active' : ''}`}
            onClick={() => onPanelChange('types')}
          >
            TypeScript
          </button>
        </div>

        <div className="panel-actions">
          {panel === 'output' ? (
            <div className="segmented segmented-small" role="group" aria-label="Output format">
              <button
                type="button"
                className={`segment${outputMode === 'pretty' ? ' is-active' : ''}`}
                aria-pressed={outputMode === 'pretty'}
                onClick={() => onOutputModeChange('pretty')}
              >
                Pretty
              </button>
              <button
                type="button"
                className={`segment${outputMode === 'minify' ? ' is-active' : ''}`}
                aria-pressed={outputMode === 'minify'}
                onClick={() => onOutputModeChange('minify')}
                disabled={!result.valid}
              >
                Minified
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="panel-body">
        {panel === 'output' ? (
          result.valid && outputText.length > 0 ? (
            <CodeEditor
              value={outputText}
              readOnly
              theme={theme}
              indent={indent}
              label={`${outputMode === 'minify' ? 'Minified' : 'Formatted'} JSON output`}
            />
          ) : (
            <EmptyState
              title="No output yet"
              body={
                error
                  ? 'Fix the error shown above to see the formatted result.'
                  : 'Paste JSON into the editor to format, minify or copy it.'
              }
            />
          )
        ) : null}

        {panel === 'tree' ? (
          <>
            <div className="tree-toolbar">
              <div className="search-field">
                <IconSearch className="search-icon" />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(event) => onQueryChange(event.target.value)}
                  placeholder="Search keys and values"
                  aria-label="Search inside the JSON"
                  spellCheck={false}
                />
                {query ? (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => onQueryChange('')}
                    aria-label="Clear the search"
                  >
                    <IconClose size={12} />
                  </button>
                ) : null}
              </div>

              <div className="tree-nav">
                <span className="match-count" aria-live="polite">
                  {query.trim()
                    ? matches.length > 0
                      ? `${activeIndex + 1} / ${matches.length}`
                      : 'No matches'
                    : ''}
                </span>
                <button
                  type="button"
                  className="icon-button icon-button-small"
                  onClick={() => onJumpMatch(activeIndex - 1)}
                  disabled={matches.length === 0}
                  aria-label="Previous match"
                  title="Previous match"
                >
                  <IconArrowUp />
                </button>
                <button
                  type="button"
                  className="icon-button icon-button-small"
                  onClick={() => onJumpMatch(activeIndex + 1)}
                  disabled={matches.length === 0}
                  aria-label="Next match"
                  title="Next match"
                >
                  <IconArrowDown />
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={onCollapse}
                  title="Collapse every branch"
                >
                  Collapse
                </button>
              </div>
            </div>

            <div className="tree-scroll">
              {result.tree ? (
                <TreeView
                  root={result.tree}
                  query={query}
                  matches={matches}
                  activeMatchId={activeMatch?.id ?? null}
                  resetKey={resetKey}
                  onReveal={onReveal}
                />
              ) : (
                <EmptyState
                  title={error ? 'The tree needs valid JSON' : 'Tree view unavailable'}
                  body={
                    error
                      ? 'Fix the error shown above, then the tree appears here.'
                      : `Documents larger than ${formatBytes(
                          TREE_LIMIT_CHARACTERS,
                        )} skip the tree. Formatting, minification and validation still work.`
                  }
                />
              )}
            </div>
          </>
        ) : null}

        {panel === 'types' ? (
          <>
            <div className="types-toolbar">
              <label className="field-label" htmlFor="root-name">
                Root name
              </label>
              <input
                id="root-name"
                className="text-input"
                value={rootName}
                onChange={(event) => onRootNameChange(event.target.value)}
                spellCheck={false}
                autoComplete="off"
              />
              <button
                type="button"
                className="button button-small"
                onClick={onCopyTypes}
                disabled={!typescript}
              >
                <IconCopy size={13} />
                Copy
              </button>
            </div>

            <div className="types-scroll">
              {typescript ? (
                <pre className="types-code" aria-label="Generated TypeScript interfaces">
                  {typescript}
                </pre>
              ) : (
                <EmptyState
                  title="Interfaces need valid JSON"
                  body="Fix the error shown above to generate TypeScript types from this document."
                />
              )}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
