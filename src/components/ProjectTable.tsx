import { useState } from 'react';
import { ArrowUpRight, FileText, FolderOpen, Pin, Plus } from 'lucide-react';
import type { Project } from '../types';
import {
  formatDisplayUrl,
  formatShortDate,
  KIND_SHORT,
  nextStatus,
  normalizeUrl,
  STATUS_LABELS,
} from '../utils';

export type SortKey = 'updated' | 'name' | 'status';

interface ProjectTableProps {
  projects: Project[];
  selectedId: string | null;
  onSelect: (project: Project) => void;
  onCycleStatus: (project: Project) => void;
  onQuickSetUrl: (project: Project, url: string) => Promise<void>;
  onOpenPath: (targetPath: string) => void;
}

export function ProjectTable({
  projects,
  selectedId,
  onSelect,
  onCycleStatus,
  onQuickSetUrl,
  onOpenPath,
}: ProjectTableProps) {
  const showKindInline = projects.some((p) => p.kind !== 'app');
  const [editingUrlId, setEditingUrlId] = useState<string | null>(null);
  const [draftUrl, setDraftUrl] = useState('');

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
    <section aria-label="Projects">
      <table className="ledger-table">
        <thead>
          <tr>
            <th className="col-project">Project</th>
            <th className="col-live">Link</th>
            <th className="col-stack">Format</th>
            <th className="col-status">Status</th>
            <th className="col-updated align-right">Updated</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => {
            const isSelected = project.id === selectedId;
            const isEditingUrl = editingUrlId === project.id;
            const primaryFilePath =
              project.path && project.primaryFile ? `${project.path}\\${project.primaryFile}` : '';

            return (
              <tr
                key={project.id}
                className={`ledger-row ${isSelected ? 'selected' : ''}`}
                onClick={() => onSelect(project)}
              >
                <td className="col-project">
                  <div className="project-cell">
                    <div className="project-name-row">
                      <span className="project-name">{project.name}</span>
                      {project.pinned && (
                        <span className="pin-indicator" title="Pinned">
                          <Pin size={13} strokeWidth={1.75} />
                        </span>
                      )}
                      {showKindInline && project.kind !== 'app' && (
                        <span className="kind-inline">· {KIND_SHORT[project.kind]}</span>
                      )}
                    </div>
                    {(project.summary || project.folderName) && (
                      <span className="project-summary">
                        {project.summary || project.folderName}
                      </span>
                    )}
                  </div>
                </td>

                <td className="col-live" onClick={(e) => e.stopPropagation()}>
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
                      className="live-add-btn"
                      onClick={() => {
                        setEditingUrlId(project.id);
                        setDraftUrl('');
                      }}
                    >
                      <Plus size={12} strokeWidth={1.75} />
                      <span>Add link</span>
                    </button>
                  )}
                </td>

                <td className="col-stack">
                  <span className="stack-text">
                    {project.stack.length > 0 ? project.stack.slice(0, 2).join(' · ') : '—'}
                  </span>
                </td>

                <td className="col-status">
                  <button
                    type="button"
                    className="status-cell"
                    title={`Click to set ${STATUS_LABELS[nextStatus(project.status)]}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onCycleStatus(project);
                    }}
                  >
                    <span className={`status-dot ${project.status}`} />
                    <span>{STATUS_LABELS[project.status]}</span>
                  </button>
                </td>

                <td className="col-updated align-right">
                  <div className="updated-cell">
                    {project.path && (
                      <button
                        type="button"
                        className="row-quick-btn"
                        title="Open folder"
                        aria-label={`Open ${project.name} folder`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenPath(project.path);
                        }}
                      >
                        <FolderOpen size={15} strokeWidth={1.5} />
                      </button>
                    )}
                    <span className="date-mono">{formatShortDate(project.updatedAt)}</span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
