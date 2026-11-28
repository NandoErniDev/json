# JSON

A JSON workspace for developers: format, minify and validate JSON, inspect it as a
tree, search inside it and generate TypeScript interfaces. Every byte is processed
in the browser — there is no backend, no account and no document upload.

Live: <https://json.naerdev.ch>

## Features

- **Format** with 2 spaces, 4 spaces or tabs, and **minify** without touching number
  literals or string escapes.
- **Validation** with a strict, position-aware parser: exact line and column, a plain
  language message and a hint for the usual mistakes (trailing commas, single quotes,
  comments, leading zeros, `undefined`, malformed escapes).
- **Two-panel editor**: CodeMirror input with line numbers, syntax highlighting and
  find/replace; formatted or minified output beside it.
- **Tree view** with expandable objects and arrays, per-container pagination for wide
  documents, and click-to-reveal in the editor.
- **Search** across keys and values with match counts and previous/next navigation.
- **TypeScript interfaces** generated from the document, with merged array shapes and
  optional fields where objects differ.
- **Copy**, **download** and **upload** JSON files.
- **Dark and light themes**, responsive layout, keyboard shortcuts.

Large documents are validated, formatted and minified in a Web Worker, so the
interface stays responsive. Documents above 4 MB skip the tree view; everything else
keeps working.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Mod + Enter` | Format |
| `Mod + Shift + M` | Minify |
| `Mod + Shift + V` | Validate |
| `Mod + S` | Download |
| `Mod + O` | Upload |
| `Mod + Shift + F` | Search the tree |
| `?` | Shortcut list |

`Mod` is `⌘` on macOS and `Ctrl` elsewhere.

## Stack

- React 19 + TypeScript + Vite
- CodeMirror 6 (`@codemirror/lang-json`) for editing and highlighting
- Vitest for the core JSON engine
- Static build, hosted on Vercel at `json.naerdev.ch`

## Development

```bash
npm install
npm run dev        # http://localhost:3007
npm run typecheck
npm test
npm run build
```

## Project layout

```
src/core/json.ts        strict parser, formatter, minifier, stats
src/core/tree.ts        tree paths and search
src/core/typescript.ts  interface generation
src/core/engine.ts      processing pipeline shared by the UI and the worker
src/core/engine.worker.ts module worker
src/components          editor, tree view, shortcuts dialog, icons
src/App.tsx             workspace UI and actions
```

## Privacy

The application makes no network requests with document content. The last document
(up to 512 KB) and the interface preferences are kept in `localStorage` on your device.
