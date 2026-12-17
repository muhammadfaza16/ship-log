import { useState } from 'react';
import { ArrowUpRight, BookOpen, Camera, FileText, FolderOpen, Pin, Plus } from 'lucide-react';
import type { Project } from '../types';
import {
  formatDisplayUrl,
  formatShortDate,
  KIND_LABELS,
  KIND_SHORT,
  nextStatus,
  normalizeUrl,
  STATUS_LABELS,
} from '../utils';

interface ProjectCardsProps {
  projects: Project[];
  selectedId: string | null;
  capturingId: string | null;
  browserMode: boolean;
  onSelect: (project: Project) => void;
  onCycleStatus: (project: Project) => void;
  onQuickSetUrl: (project: Project, url: string) => Promise<void>;
  onCapturePreview: (project: Project) => Promise<void>;
  onOpenPath: (targetPath: string) => void;
}

function PreviewFallback({ project }: { project: Project }) {
  if (project.kind === 'book') {
    return (
      <div className="fallback-book" aria-hidden="true">
        <div className="fallback-book-spine" />
        <div className="fallback-book-cover">
          <div className="fallback-book-top">
            <BookOpen size={13} strokeWidth={1.6} />
            <span>{KIND_LABELS.book}</span>
          </div>
          <span className="fallback-title">{project.name}</span>
          <span className="fallback-stack">
            {project.stack.length > 0 ? project.stack.slice(0, 3).join(' · ') : 'Ebook'}
          </span>
        </div>
      </div>
    );
  }

  if (project.kind === 'tool') {
    return (
      <div className="card-preview-fallback" aria-hidden="true">
        <div className="fallback-bar">
          <span className="fallback-address">$ {project.folderName || project.name.toLowerCase()}</span>
        </div>
        <div className="fallback-body">
          <span className="fallback-title">{project.name}</span>
          {project.stack.length > 0 && (
            <span className="fallback-stack">{project.stack.slice(0, 3).join(' · ')}</span>
          )}
        </div>
      </div>
    );
  }

  if (project.kind === 'design' || project.kind === 'other') {
    return (
      <div className="card-preview-fallback" aria-hidden="true">
        <div className="fallback-bar">
          <span className="fallback-address">{KIND_LABELS[project.kind]}</span>
        </div>
        <div className="fallback-body">
          <span className="fallback-title">{project.name}</span>
          {project.stack.length > 0 && (
            <span className="fallback-stack">{project.stack.slice(0, 3).join(' · ')}</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="card-preview-fallback" aria-hidden="true">
      <div className="fallback-bar">
        <span className="fallback-dots">
          <span />
          <span />
          <span />
        </span>
        <span className="fallback-address">
          {project.liveUrl ? formatDisplayUrl(project.liveUrl) : project.folderName || 'local'}
        </span>
      </div>
      <div className="fallback-body">
        <span className="fallback-title">{project.name}</span>
        {project.stack.length > 0 && (
          <span className="fallback-stack">{project.stack.slice(0, 3).join(' · ')}</span>
        )}
      </div>
    </div>
  );
}

export function ProjectCards({
  projects,
  selectedId,
  capturingId,
  browserMode,
  onSelect,
  onCycleStatus,
  onQuickSetUrl,
  onCapturePreview,
  onOpenPath,
}: ProjectCardsProps) {
  const [editingUrlId, setEditingUrlId] = useState<string | null>(null);
  const [draftUrl, setDraftUrl] = useState('');
  const hasMixedKinds = projects.some((p) => p.kind !== 'app');

  async function commitUrl(project: Project) {
    const cleaned = draftUrl.trim();
    setEditingUrlId(null);
    setDraftUrl('');
    if (!cleaned || cleaned === project.liveUrl) return;
    await onQuickSetUrl(project, cleaned);
  }

  if (projects.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-title">No matches</div>
        <div className="empty-desc">Clear filters or press N to add a project</div>
      </div>
    );
  }

  return (
    <section className="cards-grid" aria-label="Projects">
      {projects.map((project) => {
        const isSelected = project.id === selectedId;
        const isEditingUrl = editingUrlId === project.id;
        const isCapturing = capturingId === project.id;
        const canCapture = !browserMode && Boolean(
          project.liveUrl ||
            (project.path &&
              (project.entryFiles.some((f) => /\.(html|pdf)$/i.test(f)) || project.kind === 'app'))
        );
        const primaryFilePath =
          project.path && project.primaryFile ? `${project.path}\\${project.primaryFile}` : '';

        return (
          <article
            key={project.id}
            className={`project-card ${isSelected ? 'selected' : ''}`}
            onClick={() => onSelect(project)}
          >
            <div className="card-preview">
              <div className={`card-preview-window ${project.kind === 'book' && !project.previewUrl ? 'is-book' : ''}`}>
                {project.previewUrl ? (
                  <img
                    src={project.previewUrl}
                    alt={`${project.name} preview`}
                    className="card-preview-img"
                    loading="lazy"
                  />
                ) : (
                  <PreviewFallback project={project} />
                )}
              </div>

              <div className="card-preview-actions" onClick={(e) => e.stopPropagation()}>
                {canCapture && (
                  <button
                    type="button"
                    className="preview-action-btn"
                    disabled={isCapturing}
                    title={project.previewUrl ? 'Refresh preview' : 'Capture preview'}
                    onClick={() => onCapturePreview(project)}
                  >
                    <Camera size={13} strokeWidth={1.6} />
                    <span>{isCapturing ? 'Capturing' : project.previewUrl ? 'Refresh' : 'Capture'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="card-body">
              <div className="card-top-row">
                <div className="project-name-row">
                  <span className="project-name">{project.name}</span>
                  {project.pinned && (
                    <span className="pin-indicator" title="Pinned">
                      <Pin size={13} strokeWidth={1.75} />
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  className="card-status-btn"
                  title={`Click to set ${STATUS_LABELS[nextStatus(project.status)]}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCycleStatus(project);
                  }}
                >
                  <span className={`status-dot ${project.status}`} />
                  <span>{STATUS_LABELS[project.status]}</span>
                </button>
              </div>

              {(project.summary || project.folderName) && (
                <p className="card-summary">{project.summary || project.folderName}</p>
              )}

              <div className="card-footer" onClick={(e) => e.stopPropagation()}>
                <div className="card-live-slot">
                  {isEditingUrl ? (
                    <input
                      className="inline-url-input"
                      autoFocus
                      placeholder="https://..."
                      aria-label={`URL for ${project.name}`}
                      value={draftUrl}
                      onChange={(e) => setDraftUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitUrl(project);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingUrlId(null);
                          setDraftUrl('');
                        }
                      }}
                      onBlur={() => commitUrl(project)}
                    />
                  ) : project.liveUrl ? (
                    <a
                      href={normalizeUrl(project.liveUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="live-link"
                      title={normalizeUrl(project.liveUrl)}
                    >
                      <span className="live-link-text">{formatDisplayUrl(project.liveUrl)}</span>
                      <ArrowUpRight size={13} strokeWidth={1.75} className="live-link-icon" />
                    </a>
                  ) : primaryFilePath ? (
                    <button
                      type="button"
                      className="live-link"
                      title={`Open ${project.primaryFile}`}
                      onClick={() => onOpenPath(primaryFilePath)}
                    >
                      <FileText size={13} strokeWidth={1.6} className="live-link-icon" />
                      <span className="live-link-text">{project.primaryFile}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="live-add-btn card-live-add"
                      onClick={() => {
                        setEditingUrlId(project.id);
                        setDraftUrl('');
                      }}
                    >
                      <Plus size={12} strokeWidth={1.75} />
                      <span>Add link</span>
                    </button>
                  )}
                </div>

                <div className="card-meta-right">
                  {project.path && (
                    <button
                      type="button"
                      className="card-folder-btn"
                      title="Open folder"
                      aria-label={`Open ${project.name} folder`}
                      onClick={() => onOpenPath(project.path)}
                    >
                      <FolderOpen size={14} strokeWidth={1.5} />
                    </button>
                  )}
                  {hasMixedKinds && project.kind !== 'app' && (
                    <span className="card-kind-meta">{KIND_SHORT[project.kind]}</span>
                  )}
                  <span className="date-mono">{formatShortDate(project.updatedAt)}</span>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
