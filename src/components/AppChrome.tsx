import type { JsonError, JsonStats } from '../core/json';
import type { Theme } from '../hooks/useTheme';
import { formatBytes, formatNumber } from '../lib/browser';
import {
  IconAlert,
  IconCopy,
  IconDownload,
  IconFormat,
  IconGithub,
  IconKeyboard,
  IconMinify,
  IconMoon,
  IconSun,
  IconUpload,
} from './icons';

export interface AppHeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  onShowShortcuts: () => void;
}

export function AppHeader({ theme, onToggleTheme, onShowShortcuts }: AppHeaderProps) {
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          {'{ }'}
        </span>
        <span className="brand-name">JSON</span>
        <span className="brand-host">json.naerdev.ch</span>
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="icon-button"
          onClick={onShowShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <IconKeyboard />
        </button>
        <a
          className="icon-button"
          href="https://github.com/NandoErniDev/json"
          target="_blank"
          rel="noreferrer noopener"
          aria-label="Source on GitHub"
          title="Source on GitHub"
        >
          <IconGithub />
        </a>
        <button
          type="button"
          className="icon-button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${nextTheme} theme`}
          title={`Switch to ${nextTheme} theme`}
        >
          {theme === 'dark' ? <IconSun /> : <IconMoon />}
        </button>
      </div>
    </header>
  );
}

interface IndentOption {
  value: '2' | '4' | 'tab';
  label: string;
  title: string;
}

const INDENT_OPTIONS: IndentOption[] = [
  { value: '2', label: '2', title: 'Indent with two spaces' },
  { value: '4', label: '4', title: 'Indent with four spaces' },
  { value: 'tab', label: 'Tab', title: 'Indent with tabs' },
];

export interface WorkspaceToolbarProps {
  indent: '2' | '4' | 'tab';
  valid: boolean;
  pending: boolean;
  downloadName: string;
  onIndentChange: (value: '2' | '4' | 'tab') => void;
  onUpload: () => void;
  onFormat: () => void;
  onMinify: () => void;
  onCopy: () => void;
  onDownload: () => void;
}

export function WorkspaceToolbar({
  indent,
  valid,
  pending,
  downloadName,
  onIndentChange,
  onUpload,
  onFormat,
  onMinify,
  onCopy,
  onDownload,
}: WorkspaceToolbarProps) {
  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <div className="segmented" role="group" aria-label="Indentation">
          {INDENT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`segment${indent === option.value ? ' is-active' : ''}`}
              aria-pressed={indent === option.value}
              title={option.title}
              onClick={() => onIndentChange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        <span className={`status-chip ${valid ? 'is-valid' : 'is-invalid'}`} aria-live="polite">
          <span className="status-dot" aria-hidden="true" />
          {valid ? 'Valid JSON' : 'Invalid JSON'}
        </span>

        {pending ? (
          <span className="pending-label" aria-live="polite">
            Processing…
          </span>
        ) : null}
      </div>

      <div className="toolbar-group toolbar-actions">
        <button
          type="button"
          className="button"
          onClick={onUpload}
          title="Upload a JSON file (Ctrl/Cmd + O)"
        >
          <IconUpload />
          <span className="button-label">Upload</span>
        </button>
        <button
          type="button"
          className="button"
          onClick={onFormat}
          title="Format (Ctrl/Cmd + Enter)"
        >
          <IconFormat />
          <span className="button-label">Format</span>
        </button>
        <button
          type="button"
          className="button"
          onClick={onMinify}
          title="Minify (Ctrl/Cmd + Shift + M)"
        >
          <IconMinify />
          <span className="button-label">Minify</span>
        </button>
        <button type="button" className="button" onClick={onCopy} title="Copy the output">
          <IconCopy />
          <span className="button-label">Copy</span>
        </button>
        <button
          type="button"
          className="button button-primary"
          onClick={onDownload}
          title={`Download ${downloadName} (Ctrl/Cmd + S)`}
        >
          <IconDownload />
          <span className="button-label">Download</span>
        </button>
      </div>
    </div>
  );
}

export interface ErrorNoticeProps {
  error: JsonError | null;
  failure: string | null;
  onJump: () => void;
}

export function ErrorNotice({ error, failure, onJump }: ErrorNoticeProps) {
  return (
    <>
      {error ? (
        <div className="error-banner" role="alert">
          <span className="error-icon" aria-hidden="true">
            <IconAlert />
          </span>
          <div className="error-copy">
            <div className="error-title-row">
              <strong>{error.message}</strong>
              <span className="error-location">
                Line {error.line}, column {error.column}
              </span>
            </div>
            {error.hint ? <p className="error-hint">{error.hint}</p> : null}
          </div>
          <button type="button" className="button button-small" onClick={onJump}>
            Jump to error
          </button>
        </div>
      ) : null}

      {failure ? (
        <div className="error-banner is-warning" role="alert">
          <span className="error-icon" aria-hidden="true">
            <IconAlert />
          </span>
          <div className="error-copy">
            <strong>{failure}</strong>
          </div>
        </div>
      ) : null}
    </>
  );
}

export interface StatusBarProps {
  stats: JsonStats;
  valid: boolean;
  pending: boolean;
  elapsedMs: number;
}

export function StatusBar({ stats, valid, pending, elapsedMs }: StatusBarProps) {
  return (
    <footer className="statusbar">
      <div className="status-group">
        <span className={`status-dot ${valid ? 'is-good' : 'is-bad'}`} aria-hidden="true" />
        <span>{valid ? 'Valid JSON' : 'Invalid JSON'}</span>
        <span className="status-sep" aria-hidden="true" />
        <span>
          {formatNumber(stats.lines)} {stats.lines === 1 ? 'line' : 'lines'}
        </span>
        <span>{formatBytes(stats.bytes)}</span>
        <span>{formatNumber(stats.nodes)} values</span>
        <span className="status-depth">depth {stats.depth}</span>
      </div>
      <div className="status-group status-group-right">
        <span className="status-local">Runs locally — nothing is uploaded</span>
        <span className="status-sep" aria-hidden="true" />
        <span>{pending ? 'processing…' : `${elapsedMs.toFixed(1)} ms`}</span>
        <a
          className="status-link"
          href="https://github.com/NandoErniDev/json"
          target="_blank"
          rel="noreferrer noopener"
        >
          Source
        </a>
      </div>
    </footer>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="panel-empty">
      <strong>{title}</strong>
      <p>{body}</p>
    </div>
  );
}
