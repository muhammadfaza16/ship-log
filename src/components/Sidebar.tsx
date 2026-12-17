import { useRef } from 'react';
import {
  AppWindow,
  BookOpen,
  Download,
  FileText,
  FolderCog,
  Layers,
  Lock,
  Moon,
  Palette,
  RefreshCw,
  Sun,
  Terminal,
  Upload,
} from 'lucide-react';
import type { AppMode } from '../api';
import type { LedgerState, ProjectKind, ProjectStatus } from '../types';
import { formatRelativeTime, shortenPath } from '../utils';

export type StatusFilter = 'all' | ProjectStatus;
export type KindFilter = 'all' | ProjectKind;
export type CanvasPalette = 'journal' | 'gruvbox' | 'nord' | 'tokyo' | 'tty';

const CANVAS_SWATCHES: {
  id: CanvasPalette;
  label: string;
  lightBg: string;
  lightAccent: string;
  darkBg: string;
  darkAccent: string;
}[] = [
  { id: 'journal', label: 'Journal', lightBg: '#efe9dd', lightAccent: '#b83c10', darkBg: '#29251f', darkAccent: '#eb7040' },
  { id: 'gruvbox', label: 'Gruvbox', lightBg: '#f2e5bc', lightAccent: '#af3a03', darkBg: '#282828', darkAccent: '#fe8019' },
  { id: 'nord', label: 'Nord', lightBg: '#e5e9f0', lightAccent: '#2e6f86', darkBg: '#2e3440', darkAccent: '#88c0d0' },
  { id: 'tokyo', label: 'Tokyo Night', lightBg: '#d9dce4', lightAccent: '#2959aa', darkBg: '#1a1b26', darkAccent: '#7aa2f7' },
  { id: 'tty', label: 'TTY', lightBg: '#e6eae4', lightAccent: '#146c2e', darkBg: '#111511', darkAccent: '#39d353' },
];

interface SidebarProps {
  state: LedgerState;
  statusFilter: StatusFilter;
  kindFilter: KindFilter;
  theme: 'light' | 'dark';
  canvas: CanvasPalette;
  appMode: AppMode;
  showLock: boolean;
  rescanning: boolean;
  onSelectStatus: (status: StatusFilter) => void;
  onSelectKind: (kind: KindFilter) => void;
  onRescan: () => void;
  onOpenFolders: () => void;
  onToggleTheme: () => void;
  onSelectCanvas: (canvas: CanvasPalette) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onLock: () => void;
}

export function Sidebar({
  state,
  statusFilter,
  kindFilter,
  theme,
  canvas,
  appMode,
  showLock,
  rescanning,
  onSelectStatus,
  onSelectKind,
  onRescan,
  onOpenFolders,
  onToggleTheme,
  onSelectCanvas,
  onExport,
  onImport,
  onLock,
}: SidebarProps) {
  const importRef = useRef<HTMLInputElement>(null);
  const { stats, projects } = state;

  const kindItems: [ProjectKind, string, typeof AppWindow, number][] = [
    ['app', 'Web apps', AppWindow, projects.filter((p) => p.kind === 'app').length],
    ['book', 'Books', BookOpen, projects.filter((p) => p.kind === 'book').length],
    ['tool', 'Tools', Terminal, projects.filter((p) => p.kind === 'tool').length],
    ['design', 'Design', Palette, projects.filter((p) => p.kind === 'design').length],
    ['other', 'Other', FileText, projects.filter((p) => p.kind === 'other').length],
  ];

  // Only show Kinds section when the ledger actually spans more than one kind (or a kind filter is active)
  const nonEmptyKinds = kindItems.filter(([, , , count]) => count > 0);
  const showKinds = nonEmptyKinds.length > 1 || kindFilter !== 'all';

  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="brand-row">
        <span className="brand-wordmark">Ship Log</span>
        <button
          type="button"
          className="icon-btn"
          onClick={onToggleTheme}
          title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          {theme === 'light' ? <Moon size={16} strokeWidth={1.5} /> : <Sun size={16} strokeWidth={1.5} />}
        </button>
      </div>

      <nav className="nav-group" aria-label="Status views">
        <div className="nav-section-label">Status</div>

        <button
          type="button"
          className={`nav-item ${statusFilter === 'all' && kindFilter === 'all' ? 'active' : ''}`}
          onClick={() => {
            onSelectStatus('all');
            onSelectKind('all');
          }}
        >
          <span className="nav-item-left">
            <span className="nav-icon-box">
              <Layers size={16} strokeWidth={1.5} />
            </span>
            <span>All projects</span>
          </span>
          <span className="nav-count">{stats.total}</span>
        </button>

        {(
          [
            ['active', 'Active', stats.active],
            ['shipped', 'Shipped', stats.shipped],
            ['paused', 'Paused', stats.paused],
            ['archived', 'Archived', stats.archived],
          ] as [ProjectStatus, string, number][]
        ).map(([key, label, count]) => (
          <button
            key={key}
            type="button"
            className={`nav-item ${statusFilter === key ? 'active' : ''}`}
            onClick={() => onSelectStatus(statusFilter === key ? 'all' : key)}
          >
            <span className="nav-item-left">
              <span className="nav-icon-box">
                <span className={`status-dot ${key}`} />
              </span>
              <span>{label}</span>
            </span>
            <span className="nav-count">{count}</span>
          </button>
        ))}
      </nav>

      {showKinds && (
        <nav className="nav-group" aria-label="Project kinds">
          <div className="nav-section-label">Kinds</div>

          {nonEmptyKinds.map(([key, label, Icon, count]) => (
            <button
              key={key}
              type="button"
              className={`nav-item ${kindFilter === key ? 'active' : ''}`}
              onClick={() => onSelectKind(kindFilter === key ? 'all' : key)}
            >
              <span className="nav-item-left">
                <span className="nav-icon-box">
                  <Icon size={16} strokeWidth={1.5} />
                </span>
                <span>{label}</span>
              </span>
              <span className="nav-count">{count}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="sidebar-footer">
        <div className="sync-meta">
          {appMode === 'cloud' ? (
            <>
              <span className="sync-path">Cloud sync</span>
              <span>Upstash Redis</span>
            </>
          ) : appMode === 'browser' ? (
            <>
              <span className="sync-path">Browser storage</span>
              <span>Saved on this device only</span>
            </>
          ) : (
            <>
              <span className="sync-path" title={state.scanRoots[0] || ''}>
                {shortenPath(state.scanRoots[0] || 'scratch')}
                {state.scanRoots.length > 1 ? ` +${state.scanRoots.length - 1}` : ''}
              </span>
              <span>Synced {formatRelativeTime(state.lastScannedAt)}</span>
            </>
          )}
        </div>

        <div className="canvas-row">
          <span className="canvas-label">
            {CANVAS_SWATCHES.find((s) => s.id === canvas)?.label || 'Journal'}
          </span>
          <div className="canvas-swatches" role="radiogroup" aria-label="Theme">
            {CANVAS_SWATCHES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={canvas === item.id}
                className={`canvas-swatch ${canvas === item.id ? 'active' : ''}`}
                title={item.label}
                aria-label={item.label}
                onClick={() => onSelectCanvas(item.id)}
              >
                <span
                  className="canvas-swatch-half"
                  style={{ backgroundColor: theme === 'dark' ? item.darkBg : item.lightBg }}
                />
                <span
                  className="canvas-swatch-half"
                  style={{ backgroundColor: theme === 'dark' ? item.darkAccent : item.lightAccent }}
                />
              </button>
            ))}
          </div>
        </div>

        {appMode !== 'browser' && (
          <button type="button" className="nav-item" onClick={onRescan} disabled={rescanning}>
            <span className="nav-item-left">
              <span className="nav-icon-box">
                <RefreshCw size={16} strokeWidth={1.5} />
              </span>
              <span>
                {rescanning
                  ? appMode === 'cloud'
                    ? 'Syncing'
                    : 'Scanning'
                  : appMode === 'cloud'
                  ? 'Sync'
                  : 'Rescan'}
              </span>
            </span>
            <span className="kbd">R</span>
          </button>
        )}

        <div className="sidebar-actions">
          {appMode !== 'server' ? (
            <>
              <button
                type="button"
                className="icon-btn"
                style={{ flex: 1, justifyContent: 'flex-start' }}
                onClick={() => importRef.current?.click()}
              >
                <Upload size={16} strokeWidth={1.5} />
                <span>Import JSON</span>
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onImport(file);
                }}
              />
            </>
          ) : (
            <button type="button" className="icon-btn" style={{ flex: 1, justifyContent: 'flex-start' }} onClick={onOpenFolders}>
              <FolderCog size={16} strokeWidth={1.5} />
              <span>Folders</span>
            </button>
          )}
          <button type="button" className="icon-btn" onClick={onExport} title="Export JSON" aria-label="Export JSON">
            <Download size={16} strokeWidth={1.5} />
          </button>
          {showLock && (
            <button type="button" className="icon-btn" onClick={onLock} title="Lock" aria-label="Lock">
              <Lock size={15} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
