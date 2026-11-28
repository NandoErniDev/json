import { json } from '@codemirror/lang-json';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { Decoration, EditorView, lineNumbers, placeholder } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { basicSetup } from 'codemirror';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import type { IndentStyle } from '../core/json';

export interface CodeEditorHandle {
  reveal: (start: number, end?: number) => void;
  focus: () => void;
}

interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  theme: 'light' | 'dark';
  indent?: IndentStyle;
  errorOffset?: number | null;
  label: string;
  placeholderText?: string;
}

const darkHighlight = HighlightStyle.define([
  { tag: tags.propertyName, color: '#e7e7ea' },
  { tag: tags.string, color: '#9dc9a9' },
  { tag: tags.number, color: '#dcc08f' },
  { tag: [tags.bool, tags.null], color: '#c0aee8' },
  { tag: [tags.punctuation, tags.bracket, tags.separator], color: '#7e7e86' },
  { tag: tags.invalid, color: '#ff8f8f' },
]);

const lightHighlight = HighlightStyle.define([
  { tag: tags.propertyName, color: '#1c1c1e' },
  { tag: tags.string, color: '#2f6f4a' },
  { tag: tags.number, color: '#8a5a12' },
  { tag: [tags.bool, tags.null], color: '#5a489c' },
  { tag: [tags.punctuation, tags.bracket, tags.separator], color: '#8b8b90' },
  { tag: tags.invalid, color: '#b42318' },
]);

const chrome = (dark: boolean) =>
  EditorView.theme(
    {
      '&': {
        height: '100%',
        fontSize: '13px',
        color: 'var(--fg)',
        backgroundColor: 'var(--editor-bg)',
      },
      '.cm-scroller': {
        fontFamily: 'var(--mono)',
        lineHeight: '1.65',
        overflow: 'auto',
      },
      '.cm-content': {
        padding: '12px 0 40px',
        caretColor: 'var(--fg)',
      },
      '.cm-line': { padding: '0 14px 0 6px' },
      '.cm-gutters': {
        backgroundColor: 'var(--editor-bg)',
        color: 'var(--faint)',
        border: 'none',
        paddingRight: '4px',
      },
      '.cm-lineNumbers .cm-gutterElement': {
        padding: '0 10px 0 14px',
        minWidth: '40px',
      },
      '.cm-activeLine': { backgroundColor: 'var(--hover)' },
      '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--muted)' },
      '&.cm-focused': { outline: 'none' },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, .cm-content ::selection': {
        backgroundColor: 'var(--selection)',
      },
      '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--fg)' },
      '.cm-foldPlaceholder': {
        backgroundColor: 'var(--panel-2)',
        border: '1px solid var(--line)',
        color: 'var(--muted)',
        borderRadius: '4px',
        padding: '0 6px',
      },
      '.cm-placeholder': { color: 'var(--faint)' },
      '.cm-searchMatch': { backgroundColor: 'var(--match)', outline: '1px solid var(--match-border)' },
      '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'var(--match-active)' },
      '.cm-panels': {
        backgroundColor: 'var(--panel)',
        color: 'var(--fg)',
        borderTop: '1px solid var(--line)',
        fontFamily: 'var(--sans)',
        fontSize: '12px',
      },
      '.cm-panels input, .cm-panels button': {
        fontFamily: 'var(--sans)',
        fontSize: '12px',
        color: 'var(--fg)',
        backgroundColor: 'var(--panel-2)',
        border: '1px solid var(--line)',
        borderRadius: '6px',
        padding: '3px 6px',
      },
      '.cm-error-line': {
        backgroundColor: 'var(--error-line)',
        boxShadow: 'inset 2px 0 0 var(--bad)',
      },
    },
    { dark },
  );

function tabSize(indent: IndentStyle): number {
  return indent === 'tab' ? 4 : Number(indent);
}

function errorHighlight(offset: number | null) {
  return EditorView.decorations.compute(['doc'], (state) => {
    if (offset === null || state.doc.length === 0) return Decoration.none;
    const position = Math.min(Math.max(offset, 0), state.doc.length);
    const line = state.doc.lineAt(position);
    return Decoration.set([Decoration.line({ class: 'cm-error-line' }).range(line.from)]);
  });
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(function CodeEditor(
  { value, onChange, readOnly = false, theme, indent = '2', errorOffset = null, label, placeholderText },
  ref,
) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const themeCompartment = useRef(new Compartment());
  const indentCompartment = useRef(new Compartment());
  const errorCompartment = useRef(new Compartment());
  const initialValue = useRef(value);
  const initialReadOnly = useRef(readOnly);
  const initialLabel = useRef(label);
  const initialPlaceholder = useRef(placeholderText);

  onChangeRef.current = onChange;

  useEffect(() => {
    const parent = hostRef.current;
    if (!parent) return;

    const themeExtensions = [
      chrome(theme === 'dark'),
      syntaxHighlighting(theme === 'dark' ? darkHighlight : lightHighlight),
    ];

    const state = EditorState.create({
      doc: initialValue.current,
      extensions: [
        initialReadOnly.current
          ? [lineNumbers(), json(), EditorState.readOnly.of(true), EditorView.editable.of(false)]
          : [
              basicSetup,
              json(),
              placeholder(initialPlaceholder.current ?? ''),
              EditorState.readOnly.of(false),
              EditorView.editable.of(true),
            ],
        EditorView.contentAttributes.of({
          'aria-label': initialLabel.current,
          spellcheck: 'false',
          autocapitalize: 'off',
          autocomplete: 'off',
        }),
        themeCompartment.current.of(themeExtensions),
        indentCompartment.current.of(EditorState.tabSize.of(tabSize(indent))),
        errorCompartment.current.of(errorHighlight(null)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && onChangeRef.current) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // The view is created once; later prop changes are applied through compartments.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.current.reconfigure([
        chrome(theme === 'dark'),
        syntaxHighlighting(theme === 'dark' ? darkHighlight : lightHighlight),
      ]),
    });
  }, [theme]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: indentCompartment.current.reconfigure(EditorState.tabSize.of(tabSize(indent))) });
  }, [indent]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: errorCompartment.current.reconfigure(errorHighlight(errorOffset)) });
  }, [errorOffset]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current === value) return;
    view.dispatch({
      changes: { from: 0, to: current.length, insert: value },
    });
  }, [value]);

  useImperativeHandle(
    ref,
    () => ({
      reveal(start: number, end?: number) {
        const view = viewRef.current;
        if (!view) return;
        const docLength = view.state.doc.length;
        const from = Math.max(0, Math.min(start, docLength));
        const to = Math.max(from, Math.min(end ?? from, docLength));
        view.dispatch({
          selection: { anchor: from, head: to },
          effects: EditorView.scrollIntoView(from, { y: 'center' }),
        });
        view.focus();
      },
      focus() {
        viewRef.current?.focus();
      },
    }),
    [],
  );

  return <div className="editor-host" ref={hostRef} data-readonly={readOnly ? 'true' : 'false'} />;
});
