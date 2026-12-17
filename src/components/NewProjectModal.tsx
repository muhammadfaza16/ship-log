import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { NewProjectInput, ProjectKind, ProjectStatus } from '../types';
import {
  KIND_FORMAT_PLACEHOLDERS,
  KIND_LABELS,
  KIND_URL_PLACEHOLDERS,
  STATUS_LABELS,
  STATUS_ORDER,
} from '../utils';

interface NewProjectModalProps {
  onClose: () => void;
  onCreate: (input: NewProjectInput) => Promise<void>;
}

export function NewProjectModal({ onClose, onCreate }: NewProjectModalProps) {
  const [name, setName] = useState('');
  const [summary, setSummary] = useState('');
  const [kind, setKind] = useState<ProjectKind>('app');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [stack, setStack] = useState('');
  const [liveUrl, setLiveUrl] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [path, setPath] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim(),
        summary: summary.trim(),
        kind,
        status,
        stack: stack.trim(),
        liveUrl: liveUrl.trim(),
        repoUrl: repoUrl.trim(),
        path: path.trim(),
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="New project"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="modal-card" onSubmit={handleSubmit}>
        <div className="modal-header">
          <h2 className="modal-title">New project</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field">
            <label className="field-label" htmlFor="new-name">
              Name
            </label>
            <input
              id="new-name"
              className="input"
              autoFocus
              required
              placeholder="Project name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="new-summary">
              Summary
            </label>
            <input
              id="new-summary"
              className="input"
              placeholder="What it does"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor="new-kind">
                Kind
              </label>
              <select
                id="new-kind"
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
              <label className="field-label" htmlFor="new-status">
                Status
              </label>
              <select
                id="new-status"
                className="select"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              >
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="new-stack">
              Format / Stack
            </label>
            <input
              id="new-stack"
              className="input mono"
              placeholder={KIND_FORMAT_PLACEHOLDERS[kind]}
              value={stack}
              onChange={(e) => setStack(e.target.value)}
            />
          </div>

          <div className="field-row">
            <div className="field">
              <label className="field-label" htmlFor="new-live">
                URL
              </label>
              <input
                id="new-live"
                className="input mono"
                placeholder={KIND_URL_PLACEHOLDERS[kind]}
                value={liveUrl}
                onChange={(e) => setLiveUrl(e.target.value)}
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="new-repo">
                Source / Repo
              </label>
              <input
                id="new-repo"
                className="input mono"
                placeholder="GitHub, Notion, Drive..."
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="new-path">
              Folder path
            </label>
            <input
              id="new-path"
              className="input mono"
              placeholder="C:\Users\..."
              value={path}
              onChange={(e) => setPath(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="new-notes">
              Notes
            </label>
            <textarea
              id="new-notes"
              className="textarea"
              placeholder="Next steps or notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-accent" disabled={!name.trim() || submitting}>
            {submitting ? 'Adding' : 'Add'}
          </button>
        </div>
      </form>
    </div>
  );
}
