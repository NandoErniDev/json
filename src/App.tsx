import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppHeader, ErrorNotice, StatusBar, WorkspaceToolbar } from './components/AppChrome';
import type { CodeEditorHandle } from './components/CodeEditor';
import { InputPanel } from './components/InputPanel';
import { OutputPanel, type OutputMode, type Panel } from './components/OutputPanel';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import type { IndentStyle, JsonError } from './core/json';
import { searchTree } from './core/tree';
import { toTypeScript } from './core/typescript';
import { useJsonProcessor } from './hooks/useJsonProcessor';
import { useTheme } from './hooks/useTheme';
import { copyText, downloadJson, filenameFor, formatNumber } from './lib/browser';
import { SAMPLE_JSON } from './lib/sample';

const DOCUMENT_STORAGE_KEY = 'json-document';
const INDENT_STORAGE_KEY = 'json-indent';
const MAX_STORED_DOCUMENT = 512 * 1024;
const MAX_UPLOAD_BYTES = 32 * 1024 * 1024;

function loadDocument(): string {
  try {
    const stored = window.localStorage.getItem(DOCUMENT_STORAGE_KEY);
    if (stored && stored.trim().length > 0 && stored.length <= MAX_STORED_DOCUMENT) return stored;
  } catch {
    // storage can be unavailable
  }
  return SAMPLE_JSON;
}

function loadIndent(): IndentStyle {
  try {
    const stored = window.localStorage.getItem(INDENT_STORAGE_KEY);
    if (stored === '2' || stored === '4' || stored === 'tab') return stored;
  } catch {
    // storage can be unavailable
  }
  return '2';
}

export default function App() {
  const [source, setSource] = useState<string>(loadDocument);
  const [indent, setIndent] = useState<IndentStyle>(loadIndent);
  const [panel, setPanel] = useState<Panel>('output');
  const [outputMode, setOutputMode] = useState<OutputMode>('pretty');
  const [rootName, setRootName] = useState('Root');
  const [query, setQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [resetKey, setResetKey] = useState(0);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const { theme, toggleTheme } = useTheme();
  const { result, pending, failure, request } = useJsonProcessor(source, indent);

  const editorRef = useRef<CodeEditorHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const toastTimer = useRef<number | null>(null);

  const error: JsonError | null = result.valid ? null : (result.error ?? null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (source.length > MAX_STORED_DOCUMENT) return;
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(DOCUMENT_STORAGE_KEY, source);
      } catch {
        // ignore quota errors
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [source]);

  useEffect(() => {
    try {
      window.localStorage.setItem(INDENT_STORAGE_KEY, indent);
    } catch {
      // ignore storage errors
    }
  }, [indent]);

  const revealError = useCallback(() => {
    if (!error) return;
    editorRef.current?.reveal(error.offset, error.offset + Math.max(1, error.length));
  }, [error]);

  const revealAt = useCallback((offset: number, length: number) => {
    editorRef.current?.reveal(offset, offset + Math.max(1, length));
  }, []);

  const handleValidate = useCallback(async () => {
    const processed = await request(source, indent);
    if (!processed) {
      showToast('The document could not be processed');
      return;
    }
    if (processed.valid) {
      showToast(`Valid JSON · ${formatNumber(processed.stats.nodes)} values`);
    } else {
      showToast(
        processed.error
          ? `Invalid JSON · line ${processed.error.line}, column ${processed.error.column}`
          : 'Invalid JSON',
      );
      if (processed.error) revealAt(processed.error.offset, processed.error.length);
    }
  }, [request, source, indent, showToast, revealAt]);

  const handleFormat = useCallback(async () => {
    const processed = await request(source, indent);
    if (!processed) {
      showToast('The document could not be processed');
      return;
    }
    if (!processed.valid) {
      showToast('Fix the JSON error before formatting');
      if (processed.error) revealAt(processed.error.offset, processed.error.length);
      return;
    }
    setSource(processed.formatted);
    setOutputMode('pretty');
    setPanel('output');
    showToast('Formatted');
  }, [request, source, indent, showToast, revealAt]);

  const handleMinify = useCallback(async () => {
    const processed = await request(source, indent);
    if (!processed) {
      showToast('The document could not be processed');
      return;
    }
    if (!processed.valid) {
      showToast('Fix the JSON error before minifying');
      if (processed.error) revealAt(processed.error.offset, processed.error.length);
      return;
    }
    setSource(processed.minified);
    setOutputMode('minify');
    setPanel('output');
    showToast('Minified');
  }, [request, source, indent, showToast, revealAt]);

  const handleCopy = useCallback(async () => {
    const processed = await request(source, indent);
    if (!processed?.valid) {
      showToast('Nothing to copy — the JSON is invalid');
      return;
    }
    const text = outputMode === 'minify' ? processed.minified : processed.formatted;
    const copied = await copyText(text);
    showToast(
      copied
        ? `Copied ${outputMode === 'minify' ? 'minified' : 'formatted'} JSON`
        : 'Copying is blocked by the browser',
    );
  }, [request, source, indent, outputMode, showToast]);

  const handleDownload = useCallback(async () => {
    const processed = await request(source, indent);
    if (!processed?.valid) {
      showToast('Nothing to download — the JSON is invalid');
      return;
    }
    const text = outputMode === 'minify' ? processed.minified : processed.formatted;
    downloadJson(text, filenameFor(uploadedName, outputMode === 'minify'));
    showToast('Download started');
  }, [request, source, indent, outputMode, uploadedName, showToast]);

  const handleFile = useCallback(
    async (file: File) => {
      if (file.size > MAX_UPLOAD_BYTES) {
        showToast('That file is larger than 32 MB');
        return;
      }
      try {
        const text = await file.text();
        setSource(text);
        setUploadedName(file.name);
        setResetKey((current) => current + 1);
        setPanel('output');
        showToast(`Loaded ${file.name}`);
      } catch {
        showToast('That file could not be read');
      }
    },
    [showToast],
  );

  const matches = useMemo(
    () => (result.tree && query.trim() ? searchTree(result.tree, query) : []),
    [result.tree, query],
  );

  const jumpToMatch = useCallback(
    (index: number) => {
      if (matches.length === 0) return;
      const next = ((index % matches.length) + matches.length) % matches.length;
      setActiveMatchIndex(next);
      const match = matches[next];
      if (match) editorRef.current?.reveal(match.start, match.end);
    },
    [matches],
  );

  const activeIndex = matches.length === 0 ? -1 : Math.min(activeMatchIndex, matches.length - 1);
  const activeMatch = activeIndex >= 0 ? matches[activeIndex] : null;

  const typescript = useMemo(() => {
    if (!result.tree) return null;
    try {
      return toTypeScript(result.tree, { rootName });
    } catch {
      return null;
    }
  }, [result.tree, rootName]);

  const handleCopyTypes = useCallback(async () => {
    if (!typescript) return;
    const copied = await copyText(typescript);
    showToast(copied ? 'Copied TypeScript interfaces' : 'Copying is blocked');
  }, [typescript, showToast]);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inField =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (event.key === '?' && !event.metaKey && !event.ctrlKey && !inField) {
        event.preventDefault();
        setShortcutsOpen(true);
        return;
      }

      const modifier = event.metaKey || event.ctrlKey;
      if (!modifier) return;
      const key = event.key.toLowerCase();

      if (key === 'enter') {
        event.preventDefault();
        void handleFormat();
      } else if (key === 'm' && event.shiftKey) {
        event.preventDefault();
        void handleMinify();
      } else if (key === 's') {
        event.preventDefault();
        void handleDownload();
      } else if (key === 'o') {
        event.preventDefault();
        fileInputRef.current?.click();
      } else if (key === 'v' && event.shiftKey) {
        event.preventDefault();
        void handleValidate();
      } else if (key === 'f' && event.shiftKey) {
        event.preventDefault();
        setPanel('tree');
        window.requestAnimationFrame(() => searchRef.current?.focus());
      }
    };

    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, [handleFormat, handleMinify, handleDownload, handleValidate]);

  const handleSearchChange = (value: string) => {
    setQuery(value);
    setActiveMatchIndex(0);
  };

  const downloadName = filenameFor(uploadedName, outputMode === 'minify');

  return (
    <div className="app">
      <AppHeader
        theme={theme}
        onToggleTheme={toggleTheme}
        onShowShortcuts={() => setShortcutsOpen(true)}
      />

      <main className="workspace">
        <WorkspaceToolbar
          indent={indent}
          valid={result.valid}
          pending={pending}
          downloadName={downloadName}
          onIndentChange={setIndent}
          onUpload={() => fileInputRef.current?.click()}
          onFormat={() => void handleFormat()}
          onMinify={() => void handleMinify()}
          onCopy={() => void handleCopy()}
          onDownload={() => void handleDownload()}
        />

        <ErrorNotice error={error} failure={failure} onJump={revealError} />

        <div className="panels">
          <InputPanel
            source={source}
            onChange={setSource}
            theme={theme}
            indent={indent}
            error={error}
            uploadedName={uploadedName}
            editorRef={editorRef}
            lines={result.stats.lines}
            bytes={result.stats.bytes}
            onValidate={() => void handleValidate()}
          />

          <OutputPanel
            result={result}
            error={error}
            theme={theme}
            indent={indent}
            panel={panel}
            outputMode={outputMode}
            query={query}
            matches={matches}
            activeIndex={activeIndex}
            activeMatch={activeMatch}
            typescript={typescript}
            rootName={rootName}
            resetKey={resetKey}
            searchRef={searchRef}
            onPanelChange={setPanel}
            onOutputModeChange={setOutputMode}
            onQueryChange={handleSearchChange}
            onJumpMatch={jumpToMatch}
            onCollapse={() => setResetKey((current) => current + 1)}
            onReveal={(start, end) => editorRef.current?.reveal(start, end)}
            onRootNameChange={setRootName}
            onCopyTypes={() => void handleCopyTypes()}
          />
        </div>

        <StatusBar
          stats={result.stats}
          valid={result.valid}
          pending={pending}
          elapsedMs={result.elapsedMs}
        />
      </main>

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json,text/plain"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleFile(file);
          event.target.value = '';
        }}
      />

      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      {toast ? (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
