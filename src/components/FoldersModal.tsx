import { useState, type FormEvent } from 'react';
import { FolderPlus, RotateCcw, Trash2, X } from 'lucide-react';

interface FoldersModalProps {
  scanRoots: string[];
  hiddenIds: string[];
  onClose: () => void;
  onAddRoot: (dirPath: string) => Promise<void>;
  onRemoveRoot: (dirPath: string) => Promise<void>;
  onRestoreHidden: (id?: string) => Promise<void>;
}

export function FoldersModal({
  scanRoots,
  hiddenIds,
  onClose,
  onAddRoot,
  onRemoveRoot,
  onRestoreHidden,
}: FoldersModalProps) {
  const [newPath, setNewPath] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!newPath.trim()) return;
    setError('');
    setBusy(true);
    try {
      await onAddRoot(newPath.trim());
      setNewPath('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add folder');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Folders"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 className="modal-title">Folders</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <span className="field-label">Scan folders</span>
            <div className="file-list">
              {scanRoots.map((root) => (
                <div key={root} className="file-row" style={{ height: 'auto', padding: '8px' }}>
                  <span style={{ wordBreak: 'break-all' }}>{root}</span>
                  {scanRoots.length > 1 && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onRemoveRoot(root)}
                      aria-label={`Remove ${root}`}
                    >
                      <Trash2 size={14} strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleAdd} className="field">
            <label className="field-label" htmlFor="add-root-input">
              Add directory
            </label>
            <div className="input-with-action">
              <input
                id="add-root-input"
                className="input mono"
                placeholder="C:\Users\ThinkPad\Projects"
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
              />
              <button type="submit" className="btn-secondary" disabled={!newPath.trim() || busy}>
                <FolderPlus size={16} strokeWidth={1.5} />
                <span>Add</span>
              </button>
            </div>
            {error && (
              <span style={{ fontSize: 12, color: 'var(--negative)' }}>{error}</span>
            )}
          </form>

          {hiddenIds.length > 0 && (
            <div className="field" style={{ paddingTop: 8, borderTop: '1px solid var(--hairline)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="field-label">Hidden ({hiddenIds.length})</span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => onRestoreHidden(undefined)}
                >
                  <RotateCcw size={14} strokeWidth={1.5} />
                  <span>Restore all</span>
                </button>
              </div>
              <div className="file-list">
                {hiddenIds.map((id) => (
                  <div key={id} className="file-row">
                    <span>{id.replace(/^local:/, '')}</span>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onRestoreHidden(id)}
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
