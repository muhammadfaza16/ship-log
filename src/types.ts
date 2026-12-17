export type ProjectStatus = 'active' | 'shipped' | 'paused' | 'archived';
export type ProjectKind = 'app' | 'book' | 'tool' | 'design' | 'other';

export interface Project {
  id: string;
  source: 'scanned' | 'manual';
  folderName: string;
  path: string;
  name: string;
  summary: string;
  kind: ProjectKind;
  status: ProjectStatus;
  stack: string[];
  liveUrl: string;
  repoUrl: string;
  notes: string;
  pinned: boolean;
  devCommand: string;
  entryFiles: string[];
  primaryFile: string;
  hasGit: boolean;
  fileCount: number;
  previewUrl: string;
  createdAt: string;
  updatedAt: string;
}

export interface CadencePoint {
  date: string;
  label: string;
  count: number;
  projects: string[];
}

export interface LedgerStats {
  total: number;
  active: number;
  shipped: number;
  paused: number;
  archived: number;
  updatedLast7d: number;
  updatedPrev7d: number;
  withLiveUrl: number;
}

export interface LedgerState {
  projects: Project[];
  hiddenIds: string[];
  scanRoots: string[];
  lastScannedAt: string;
  stats: LedgerStats;
  cadence: CadencePoint[];
}

export interface NewProjectInput {
  name: string;
  summary: string;
  kind: ProjectKind;
  status: ProjectStatus;
  stack: string;
  liveUrl: string;
  repoUrl: string;
  path: string;
  notes: string;
}
