import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Copy,
  ExternalLink,
  EyeOff,
  FileText,
  FolderOpen,
  Pin,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Project, ProjectKind, ProjectStatus } from '../types';
import {
  formatShortDate,
  KIND_FORMAT_PLACEHOLDERS,
  KIND_LABELS,
  KIND_URL_PLACEHOLDERS,
  normalizeUrl,
  STATUS_LABELS,
  STATUS_ORDER,
} from '../utils';

interface InspectorDrawerProps {
  project: Project;
  capturing: boolean;
  browserMode: boolean;
  onClose: () => void;
  onSave: (id: string, patch: Partial<Project>) => Promise<void>;
  onRemove: (project: Project) => Promise<void>;
  onCapturePreview: (project: Project) => Promise<void>;
  onUploadPreview: (project: Project, dataUrl: string) => Promise<void>;
  onDeletePreview: (project: Project) => Promise<void>;
  onOpenPath: (targetPath: string) => void;
  onCopy: (text: string, label: string) => void;
}

export function InspectorDrawer({
  project,
  capturing,
  browserMode,
  onClose,
  onSave,
  onRemove,
  onCapturePreview,
  onUploadPreview,
  onDeletePreview,
  onOpenPath,
  onCopy,
}: InspectorDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(project.name);
  const [summary, setSummary] = useState(project.summary);
  const [status, setStatus] = useState<ProjectStatus>(project.status);
  const [kind, setKind] = useState<ProjectKind>(project.kind);
  const [stackText, setStackText] = useState(project.stack.join(', '));
  const [liveUrl, setLiveUrl] = useState(project.liveUrl);
  const [repoUrl, setRepoUrl] = useState(project.repoUrl);
  const [notes, setNotes] = useState(project.notes);
  const [pinned, setPinned] = useState(project.pinned);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(project.name);
    setSummary(project.summary);
    setStatus(project.status);
    setKind(project.kind);
    setStackText(project.stack.join(', '));
    setLiveUrl(project.liveUrl);
    setRepoUrl(project.repoUrl);
    setNotes(project.notes);
    setPinned(project.pinned);
  }, [project.id, project.name, project.summary, project.status, project.kind, project.stack, project.liveUrl, project.repoUrl, project.notes, project.pinned]);

  const isDirty =
    name !== project.name ||
    summary !== project.summary ||
    status !== project.status ||
    kind !== project.kind ||
    stackText !== project.stack.join(', ') ||
    liveUrl !== project.liveUrl ||
    repoUrl !== project.repoUrl ||
    notes !== project.notes ||
    pinned !== project.pinned;

  async function handleSave() {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onSave(project.id, {
        name: name.trim(),
        summary: summary.trim(),
        status,
        kind,
        stack: stackText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 4),
        liveUrl: liveUrl.trim(),
        repoUrl: repoUrl.trim(),
        notes,
        pinned,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${project.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div className="drawer-header">
          <div className="meta-strip">
            <span>{project.source === 'scanned' ? 'Scanned' : 'Manual'}</span>
            {project.fileCount > 0 && <span>{project.fileCount} files</span>}
            <span>Updated {formatShortDate(project.updatedAt)}</span>
          </div>

          <div className="drawer-header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setPinned((p) => !p)}
              title={pinned ? 'Unpin project' : 'Pin project'}
              aria-label={pinned ? 'Unpin project' : 'Pin project'}
              style={pinned ? { color: 'var(--accent)' } : undefined}
            >
              <Pin size={16} strokeWidth={1.5} />
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close inspector">
              <X size={16} strokeWidth={1.5} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <div className="drawer-preview-box">
            {project.previewUrl ? (
              <img
                src={project.previewUrl}
                alt={`${project.name} preview`}
                className="drawer-preview-img"
              />
            ) : (
              <div className="drawer-preview-empty">No preview image</div>
            )}
            <div className="drawer-preview-actions">
              {!browserMode && (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={capturing}
                  onClick={() => onCapturePreview(project)}
                >
                  <Camera size={15} strokeWidth={1.5} />
                  <span>{capturing ? 'Capturing' : 'Capture'}</span>
                </button>
              )}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={15} strokeWidth={1.5} />
                <span>{kind === 'book' ? 'Upload cover' : 'Upload'}</span>
              </button>
              {project.previewUrl && (
                <button
                  type="button"
                  className="btn-danger-quiet"
                  onClick={() => onDeletePreview(project)}
                >
                  Clear
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      onUploadPreview(project, reader.result);
                    }
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-name">
              Name
            </label>
            <input
              id="edit-name"
              className="input input-title"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-summary">
              Summary
            </label>
            <input
              id="edit-summary"
              className="input"
              placeholder="What it does"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </div>

          <div className="field">
            <span className="field-label">Status</span>
            <div className="status-segmented" role="radiogroup" aria-label="Project status">
              {STATUS_ORDER.map((st) => (
                <button
                  key={st}
                  type="button"
                  role="radio"
                  aria-checked={status === st}
                  className={`status-seg-btn ${status === st ? 'active' : ''}`}
                  onClick={() => setStatus(st)}
                >
                  <span className={`status-dot ${st}`} />
                  <span>{STATUS_LABELS[st]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor="edit-kind">
                Kind
              </label>
              <select
                id="edit-kind"
                className="select"
                value={kind}
                onChange={(e) => setKind(e.target.value as ProjectKind)}
              >
                {(Object.keys(KIND_LABELS) as ProjectKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="edit-stack">
                Format / Stack
              </label>
              <input
                id="edit-stack"
                className="input mono"
                placeholder={KIND_FORMAT_PLACEHOLDERS[kind]}
                value={stackText}
                onChange={(e) => setStackText(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-live">
              URL
            </label>
            <div className="input-with-action">
              <input
                id="edit-live"
                className="input mono"
                placeholder={KIND_URL_PLACEHOLDERS[kind]}
                value={liveUrl}
                onChange={(e) => setLiveUrl(e.target.value)}
              />
              {liveUrl.trim() && (
                <a
                  href={normalizeUrl(liveUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary"
                  aria-label="Open URL"
                >
                  <ExternalLink size={16} strokeWidth={1.5} />
                </a>
              )}
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-repo">
              Source / Repo
            </label>
            <div className="input-with-action">
              <input
                id="edit-repo"
                className="input mono"
                placeholder="GitHub, Notion, Figma, or Docs URL"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
              />
              {repoUrl.trim() && (
                <a
                  href={normalizeUrl(repoUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary"
                  aria-label="Open repository URL"
                >
                  <ExternalLink size={16} strokeWidth={1.5} />
                </a>
              )}
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="edit-notes">
              Notes
            </label>
            <textarea
              id="edit-notes"
              className="textarea"
              placeholder="Next steps or notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {project.path && (
            <div className="workspace-box">
              <span className="field-label">Local files</span>
              <div className="workspace-path">{project.path}</div>

              <div className="workspace-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onOpenPath(project.path)}
                >
                  <FolderOpen size={16} strokeWidth={1.5} />
                  <span>Open folder</span>
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onCopy(project.path, 'Path copied')}
                >
                  <Copy size={16} strokeWidth={1.5} />
                  <span>Copy path</span>
                </button>
                {project.devCommand && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      onCopy(`cd "${project.path}"; ${project.devCommand}`, 'Command copied')
                    }
                  >
                    <Terminal size={16} strokeWidth={1.5} />
                    <span className="mono" style={{ fontSize: 12 }}>
                      {project.devCommand}
                    </span>
                  </button>
                )}
              </div>

              {project.entryFiles.length > 0 && (
                <div className="field" style={{ marginTop: 4 }}>
                  <span className="field-label">Files</span>
                  <div className="file-list">
                    {project.entryFiles.map((fileName) => (
                      <button
                        key={fileName}
                        type="button"
                        className="file-row"
                        onClick={() => onOpenPath(`${project.path}\\${fileName}`)}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <FileText size={14} strokeWidth={1.5} />
                          <span>{fileName}</span>
                        </span>
                        <ExternalLink size={14} strokeWidth={1.5} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="drawer-footer">
          <button
            type="button"
            className="btn-danger-quiet"
            onClick={() => onRemove(project)}
          >
            {project.source === 'scanned' ? (
              <>
                <EyeOff size={15} strokeWidth={1.5} />
                <span>Hide from list</span>
              </>
            ) : (
              <>
                <Trash2 size={15} strokeWidth={1.5} />
                <span>Delete</span>
              </>
            )}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-accent"
              disabled={!isDirty || saving || !name.trim()}
              onClick={handleSave}
            >
              {saving ? 'Saving' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
