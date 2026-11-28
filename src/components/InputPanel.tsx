import type { RefObject } from 'react';
import type { IndentStyle, JsonError } from '../core/json';
import type { Theme } from '../hooks/useTheme';
import { formatBytes, formatNumber } from '../lib/browser';
import { CodeEditor, type CodeEditorHandle } from './CodeEditor';

export interface InputPanelProps {
  source: string;
  onChange: (value: string) => void;
  theme: Theme;
  indent: IndentStyle;
  error: JsonError | null;
  uploadedName: string | null;
  editorRef: RefObject<CodeEditorHandle | null>;
  lines: number;
  bytes: number;
  onValidate: () => void;
}

export function InputPanel({
  source,
  onChange,
  theme,
  indent,
  error,
  uploadedName,
  editorRef,
  lines,
  bytes,
  onValidate,
}: InputPanelProps) {
  return (
    <section className="panel" aria-label="JSON input">
      <div className="panel-head">
        <h2 className="panel-title">Input</h2>
        <span className="panel-meta">
          {uploadedName ? (
            <span className="file-name" title={uploadedName}>
              {uploadedName}
            </span>
          ) : null}
          {formatNumber(lines)} lines · {formatBytes(bytes)}
        </span>
        <div className="panel-actions">
          <button
            type="button"
            className="text-button"
            onClick={onValidate}
            title="Validate (Ctrl/Cmd + Shift + V)"
          >
            Validate
          </button>
        </div>
      </div>
      <div className="panel-body is-editor">
        <CodeEditor
          ref={editorRef}
          value={source}
          onChange={onChange}
          theme={theme}
          indent={indent}
          errorOffset={error?.offset ?? null}
          label="JSON input"
          placeholderText="Paste JSON here, or drop a file with Upload…"
        />
      </div>
    </section>
  );
}
