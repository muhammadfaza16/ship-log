import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import {
  api,
  clearSavedPasscode,
  cloudRequiresPasscode,
  getAppMode,
  PasscodeRequiredError,
  setSavedPasscode,
  type AppMode,
} from './api';
import type { LedgerState, NewProjectInput, Project } from './types';
import { inlinePreviewUrl, KIND_LABELS, KIND_PLURALS, nextStatus, STATUS_LABELS, STATUS_ORDER } from './utils';
import { Sidebar, type CanvasPalette, type KindFilter, type StatusFilter } from './components/Sidebar';
import { LedgerPulse } from './components/LedgerPulse';
import { ProjectCards } from './components/ProjectCards';
import { ProjectTable, type SortKey } from './components/ProjectTable';
import { InspectorDrawer } from './components/InspectorDrawer';
import { NewProjectModal } from './components/NewProjectModal';
import { FoldersModal } from './components/FoldersModal';
import { PasscodeGate } from './components/PasscodeGate';

const SORT_OPTIONS: [SortKey, string][] = [
  ['updated', 'Recent'],
  ['name', 'Name'],
  ['status', 'Status'],
];

export function App() {
  const [state, setState] = useState<LedgerState | null>(null);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('updated');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [foldersModalOpen, setFoldersModalOpen] = useState(false);
  const [rescanning, setRescanning] = useState(false);
  const [capturingId, setCapturingId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [appMode, setAppMode] = useState<AppMode>('server');
  const [locked, setLocked] = useState(false);
  const [passcodeError, setPasscodeError] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const [viewMode, setViewMode] = useState<'cards' | 'list'>(() => {
    const saved = localStorage.getItem('ship-log-view');
    return saved === 'list' ? 'list' : 'cards';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('ship-log-theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [canvas, setCanvas] = useState<CanvasPalette>(() => {
    const saved = localStorage.getItem('ship-log-canvas');
    if (saved === 'gruvbox' || saved === 'nord' || saved === 'tokyo' || saved === 'tty') {
      return saved;
    }
    return 'journal';
  });

  const searchRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(''), 2200);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ship-log-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-canvas', canvas);
    localStorage.setItem('ship-log-canvas', canvas);
  }, [canvas]);

  useEffect(() => {
    localStorage.setItem('ship-log-view', viewMode);
  }, [viewMode]);

  const loadState = useCallback(async () => {
    try {
      const next = await api.getState();
      setAppMode(getAppMode());
      setState(next);
      setLocked(false);
      setPasscodeError('');
      setError('');
    } catch (err) {
      setAppMode(getAppMode());
      if (err instanceof PasscodeRequiredError) {
        setLocked(true);
        setError('');
      } else {
        setError(err instanceof Error ? err.message : 'Failed to connect');
      }
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  const filteredProjects = useMemo(() => {
    if (!state) return [];
    const q = query.trim().toLowerCase();

    const list = state.projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (kindFilter !== 'all' && p.kind !== kindFilter) return false;
      if (!q) return true;
      const haystack = `${p.name} ${p.folderName} ${p.summary} ${p.stack.join(' ')} ${p.notes}`.toLowerCase();
      return haystack.includes(q);
    });

    return [...list].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'status') {
        const diff = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
        if (diff !== 0) return diff;
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [state, statusFilter, kindFilter, query, sortBy]);

  const selectedProject = useMemo(() => {
    if (!state || !selectedId) return null;
    return state.projects.find((p) => p.id === selectedId) || null;
  }, [state, selectedId]);

  const handleRescan = useCallback(async () => {
    if (getAppMode() === 'browser') return;
    setRescanning(true);
    try {
      const next = await api.rescan();
      setState(next);
      showToast(getAppMode() === 'cloud' ? 'Synced' : `Scanned ${next.projects.length} projects`);
    } catch (err) {
      if (err instanceof PasscodeRequiredError) {
        clearSavedPasscode();
        setLocked(true);
      } else {
        showToast(getAppMode() === 'cloud' ? 'Sync failed' : 'Scan failed');
      }
    } finally {
      setRescanning(false);
    }
  }, [showToast]);

  async function handleUnlock(passcode: string) {
    setUnlocking(true);
    setPasscodeError('');
    setSavedPasscode(passcode);
    try {
      const next = await api.getState();
      setAppMode(getAppMode());
      setState(next);
      setLocked(false);
    } catch (err) {
      clearSavedPasscode();
      setPasscodeError(err instanceof PasscodeRequiredError ? 'Wrong passcode' : 'Unlock failed');
    } finally {
      setUnlocking(false);
    }
  }

  function handleLock() {
    clearSavedPasscode();
    setState(null);
    setDrawerOpen(false);
    setLocked(true);
    setPasscodeError('');
  }

  // Keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (e.key === 'Escape') {
        if (newModalOpen) setNewModalOpen(false);
        else if (foldersModalOpen) setFoldersModalOpen(false);
        else if (drawerOpen) setDrawerOpen(false);
        else if (query) setQuery('');
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }

      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        setNewModalOpen(true);
        return;
      }

      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleRescan();
        return;
      }

      if (drawerOpen || newModalOpen || foldersModalOpen) return;

      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        if (filteredProjects.length === 0) return;
        const idx = filteredProjects.findIndex((p) => p.id === selectedId);
        const nextIdx = idx < 0 ? 0 : Math.min(filteredProjects.length - 1, idx + 1);
        setSelectedId(filteredProjects[nextIdx].id);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        if (filteredProjects.length === 0) return;
        const idx = filteredProjects.findIndex((p) => p.id === selectedId);
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        setSelectedId(filteredProjects[prevIdx].id);
      } else if (e.key === 'Enter' && selectedId) {
        e.preventDefault();
        setDrawerOpen(true);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, newModalOpen, foldersModalOpen, query, filteredProjects, selectedId, handleRescan]);

  async function handleSaveProject(id: string, patch: Partial<Project>) {
    const next = await api.updateProject(id, patch);
    setState(next);
    setDrawerOpen(false);
    showToast('Saved');
  }

  async function handleCycleStatus(project: Project) {
    const nextSt = nextStatus(project.status);
    const next = await api.updateProject(project.id, { status: nextSt });
    setState(next);
    showToast(`${project.name} → ${STATUS_LABELS[nextSt]}`);
  }

  async function handleQuickSetUrl(project: Project, url: string) {
    const next = await api.updateProject(project.id, { liveUrl: url });
    setState(next);
    showToast('URL saved');
  }

  async function handleCapturePreview(project: Project) {
    setCapturingId(project.id);
    try {
      const next = await api.capturePreview(project.id);
      setState(next);
      showToast('Preview captured');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Capture failed');
    } finally {
      setCapturingId(null);
    }
  }

  async function handleUploadPreview(project: Project, dataUrl: string) {
    try {
      const next = await api.uploadPreview(project.id, dataUrl);
      setState(next);
      showToast('Preview updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload failed');
    }
  }

  async function handleDeletePreview(project: Project) {
    const next = await api.deletePreview(project.id);
    setState(next);
    showToast('Preview cleared');
  }

  async function handleCreateProject(input: NewProjectInput) {
    const { project, state: next } = await api.createProject(input);
    setState(next);
    setSelectedId(project.id);
    showToast(`Added ${project.name}`);
  }

  async function handleRemoveProject(project: Project) {
    const next = await api.removeProject(project.id);
    setState(next);
    setDrawerOpen(false);
    setSelectedId(null);
    showToast(project.source === 'scanned' ? `${project.name} hidden` : `${project.name} deleted`);
  }

  async function handleOpenPath(targetPath: string) {
    try {
      await api.openPath(targetPath);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not open path');
    }
  }

  async function handleCopy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label);
    } catch {
      showToast('Copy failed');
    }
  }

  async function handleExport() {
    if (!state) return;
    const exported = await Promise.all(
      state.projects.map(async (project) => ({
        ...project,
        previewUrl: await inlinePreviewUrl(project.previewUrl),
      }))
    );
    const withPreviews = exported.filter((p) => p.previewUrl.startsWith('data:image/')).length;
    const blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ship-log-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    showToast(
      withPreviews > 0
        ? `Exported ${exported.length} projects (${withPreviews} previews)`
        : `Exported ${exported.length} projects`
    );
  }

  async function handleImport(file: File) {
    try {
      const parsed = JSON.parse(await file.text());
      const next = await api.importProjects(parsed);
      setState(next);
      showToast(`Imported ${next.projects.length} projects`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed');
    }
  }

  const pageTitle = useMemo(() => {
    if (statusFilter !== 'all' && kindFilter !== 'all') {
      return `${STATUS_LABELS[statusFilter]} · ${KIND_LABELS[kindFilter]}`;
    }
    if (statusFilter !== 'all') return STATUS_LABELS[statusFilter];
    if (kindFilter !== 'all') return KIND_PLURALS[kindFilter];
    return 'All projects';
  }, [statusFilter, kindFilter]);

  if (locked) {
    return <PasscodeGate error={passcodeError} busy={unlocking} onUnlock={handleUnlock} />;
  }

  if (error) {
    return (
      <div className="empty-state" style={{ marginTop: 80 }}>
        <div className="empty-title">Server offline</div>
        <div className="empty-desc">{error}</div>
        <button type="button" className="btn-secondary" style={{ marginTop: 12 }} onClick={loadState}>
          Retry
        </button>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="empty-state" style={{ marginTop: 80 }}>
        <div className="empty-desc">Loading</div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        state={state}
        statusFilter={statusFilter}
        kindFilter={kindFilter}
        theme={theme}
        canvas={canvas}
        appMode={appMode}
        showLock={cloudRequiresPasscode()}
        rescanning={rescanning}
        onSelectStatus={setStatusFilter}
        onSelectKind={setKindFilter}
        onRescan={handleRescan}
        onOpenFolders={() => setFoldersModalOpen(true)}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onSelectCanvas={setCanvas}
        onExport={handleExport}
        onImport={handleImport}
        onLock={handleLock}
      />

      <main className="main-area">
        <header className="page-header">
          <div className="page-title-block">
            <h1 className="page-title">{pageTitle}</h1>
            {query.trim() && (
              <p className="page-meta-line">
                <span>Matching “{query.trim()}”</span>
              </p>
            )}
          </div>

          <div className="header-controls">
            <div className="search-box">
              <Search size={16} strokeWidth={1.5} />
              <input
                ref={searchRef}
                className="search-input"
                type="search"
                placeholder="Search"
                aria-label="Search projects"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {!query && <span className="kbd">/</span>}
            </div>

            <button
              type="button"
              className="btn-primary"
              onClick={() => setNewModalOpen(true)}
            >
              <Plus size={16} strokeWidth={1.75} />
              <span>New project</span>
              <span className="kbd">N</span>
            </button>
          </div>
        </header>

        <LedgerPulse stats={state.stats} cadence={state.cadence} />

        <div className="sort-bar">
          <div className="sort-group" role="group" aria-label="Sort projects">
            {SORT_OPTIONS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`sort-pill ${sortBy === key ? 'active' : ''}`}
                onClick={() => setSortBy(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="toolbar-right">
            <span className="shortcut-hint">
              <span className="kbd">J</span>
              <span className="kbd">K</span>
              <span>move</span>
              <span className="kbd">↵</span>
              <span>open</span>
            </span>

            <div className="view-toggle" role="group" aria-label="View mode">
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === 'cards' ? 'active' : ''}`}
                title="Cards view"
                aria-label="Cards view"
                onClick={() => setViewMode('cards')}
              >
                <LayoutGrid size={15} strokeWidth={1.6} />
              </button>
              <button
                type="button"
                className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
                title="List view"
                aria-label="List view"
                onClick={() => setViewMode('list')}
              >
                <List size={15} strokeWidth={1.6} />
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'cards' ? (
          <ProjectCards
            projects={filteredProjects}
            selectedId={selectedId}
            capturingId={capturingId}
            browserMode={appMode !== 'server'}
            onSelect={(project) => {
              setSelectedId(project.id);
              setDrawerOpen(true);
            }}
            onCycleStatus={handleCycleStatus}
            onQuickSetUrl={handleQuickSetUrl}
            onCapturePreview={handleCapturePreview}
            onOpenPath={handleOpenPath}
          />
        ) : (
          <ProjectTable
            projects={filteredProjects}
            selectedId={selectedId}
            onSelect={(project) => {
              setSelectedId(project.id);
              setDrawerOpen(true);
            }}
            onCycleStatus={handleCycleStatus}
            onQuickSetUrl={handleQuickSetUrl}
            onOpenPath={handleOpenPath}
          />
        )}
      </main>

      {drawerOpen && selectedProject && (
        <InspectorDrawer
          project={selectedProject}
          capturing={capturingId === selectedProject.id}
          browserMode={appMode !== 'server'}
          onClose={() => setDrawerOpen(false)}
          onSave={handleSaveProject}
          onRemove={handleRemoveProject}
          onCapturePreview={handleCapturePreview}
          onUploadPreview={handleUploadPreview}
          onDeletePreview={handleDeletePreview}
          onOpenPath={handleOpenPath}
          onCopy={handleCopy}
        />
      )}

      {newModalOpen && (
        <NewProjectModal
          onClose={() => setNewModalOpen(false)}
          onCreate={handleCreateProject}
        />
      )}

      {foldersModalOpen && (
        <FoldersModal
          scanRoots={state.scanRoots}
          hiddenIds={state.hiddenIds}
          onClose={() => setFoldersModalOpen(false)}
          onAddRoot={async (dirPath) => {
            const next = await api.addRoot(dirPath);
            setState(next);
            showToast('Folder added');
          }}
          onRemoveRoot={async (dirPath) => {
            const next = await api.removeRoot(dirPath);
            setState(next);
            showToast('Folder removed');
          }}
          onRestoreHidden={async (id) => {
            const next = await api.restoreHidden(id ? { id } : { all: true });
            setState(next);
            showToast('Restored');
          }}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
