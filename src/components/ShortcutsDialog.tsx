import { useEffect, useRef } from 'react';

interface ShortcutsDialogProps {
  open: boolean;
  onClose: () => void;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl';

const shortcuts: { keys: string[]; action: string }[] = [
  { keys: [mod, '↵'], action: 'Format and pretty-print the JSON' },
  { keys: [mod, '⇧', 'M'], action: 'Minify the JSON' },
  { keys: [mod, '⇧', 'V'], action: 'Validate against the current document' },
  { keys: [mod, 'S'], action: 'Download the JSON file' },
  { keys: [mod, 'O'], action: 'Upload a JSON file' },
  { keys: [mod, '⇧', 'F'], action: 'Search inside the JSON tree' },
  { keys: [mod, 'F'], action: 'Find and replace in the editor' },
  { keys: ['?'], action: 'Show this shortcut list' },
];

export function ShortcutsDialog({ open, onClose }: ShortcutsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="shortcuts-dialog"
      aria-labelledby="shortcuts-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="shortcuts-head">
        <h2 id="shortcuts-title">Keyboard shortcuts</h2>
        <button type="button" className="text-button" onClick={onClose}>
          Close
        </button>
      </div>
      <dl className="shortcuts-list">
        {shortcuts.map((shortcut) => (
          <div className="shortcut-row" key={shortcut.action}>
            <dt>{shortcut.action}</dt>
            <dd>
              {shortcut.keys.map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <p className="shortcuts-note">
        Shortcuts work outside text fields as well. Inside the editor, {mod}+F opens the built-in
        search panel.
      </p>
    </dialog>
  );
}
