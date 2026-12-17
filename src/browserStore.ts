import type { CadencePoint, LedgerState, NewProjectInput, Project, ProjectKind, ProjectStatus } from './types';

// Browser-only ledger used when the local Node server is not available (e.g. static Vercel deploy).
const STORAGE_KEY = 'ship-log-browser-ledger';

const VALID_KINDS: ProjectKind[] = ['app', 'book', 'tool', 'design', 'other'];
const VALID_STATUSES: ProjectStatus[] = ['active', 'shipped', 'paused', 'archived'];

function readProjects(): Project[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeProjects(projects: Project[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch {
    throw new Error('Browser storage is full. Remove a preview image and try again');
  }
}

function localDateKey(input: string | Date): string {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildCadence(projects: Project[]): CadencePoint[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const buckets: CadencePoint[] = [];
  const map = new Map<string, CadencePoint>();
  for (let i = 27; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const point: CadencePoint = {
      date: localDateKey(d),
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      count: 0,
      projects: [],
    };
    buckets.push(point);
    map.set(point.date, point);
  }
  for (const p of projects) {
    const bucket = map.get(localDateKey(p.updatedAt));
    if (bucket) {
      bucket.count += 1;
      bucket.projects.push(p.name);
    }
  }
  return buckets;
}

function buildState(): LedgerState {
  const projects = readProjects().sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  const now = Date.now();
  const week = 7 * 24 * 60 * 60 * 1000;
  const age = (p: Project) => now - new Date(p.updatedAt).getTime();

  return {
    projects,
    hiddenIds: [],
    scanRoots: [],
    lastScannedAt: new Date().toISOString(),
    stats: {
      total: projects.length,
      active: projects.filter((p) => p.status === 'active').length,
      shipped: projects.filter((p) => p.status === 'shipped').length,
      paused: projects.filter((p) => p.status === 'paused').length,
      archived: projects.filter((p) => p.status === 'archived').length,
      updatedLast7d: projects.filter((p) => age(p) <= week).length,
      updatedPrev7d: projects.filter((p) => age(p) > week && age(p) <= 2 * week).length,
      withLiveUrl: projects.filter((p) => Boolean(p.liveUrl)).length,
    },
    cadence: buildCadence(projects),
  };
}

function parseStack(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return list.map((s) => String(s).trim()).filter(Boolean).slice(0, 4);
}

function normalizeProject(raw: Partial<Project> & Record<string, unknown>): Project {
  const now = new Date().toISOString();
  const preview = typeof raw.previewUrl === 'string' && raw.previewUrl.startsWith('data:') ? raw.previewUrl : '';
  return {
    id: String(raw.id || `browser:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`),
    source: 'manual',
    folderName: String(raw.folderName || ''),
    path: '',
    name: String(raw.name || 'Untitled project'),
    summary: String(raw.summary || ''),
    kind: VALID_KINDS.includes(raw.kind as ProjectKind) ? (raw.kind as ProjectKind) : 'app',
    status: VALID_STATUSES.includes(raw.status as ProjectStatus) ? (raw.status as ProjectStatus) : 'active',
    stack: parseStack(raw.stack),
    liveUrl: String(raw.liveUrl || ''),
    repoUrl: String(raw.repoUrl || ''),
    notes: String(raw.notes || ''),
    pinned: Boolean(raw.pinned),
    devCommand: '',
    entryFiles: [],
    primaryFile: '',
    hasGit: false,
    fileCount: 0,
    previewUrl: preview,
    createdAt: String(raw.createdAt || now),
    updatedAt: String(raw.updatedAt || now),
  };
}

// Downscale uploaded images so several previews fit inside the ~5 MB localStorage budget.
function compressImage(dataUrl: string, maxWidth = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Image processing failed'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => reject(new Error('Unsupported image'));
    img.src = dataUrl;
  });
}

const notAvailable = async (): Promise<never> => {
  throw new Error('Only available when running locally');
};

export const browserApi = {
  getState: async () => buildState(),

  rescan: async () => buildState(),

  createProject: async (input: NewProjectInput) => {
    const project = normalizeProject({ ...input, id: undefined } as unknown as Partial<Project> & Record<string, unknown>);
    writeProjects([...readProjects(), project]);
    return { project, state: buildState() };
  },

  updateProject: async (id: string, patch: Partial<Project>) => {
    const projects = readProjects().map((p) =>
      p.id === id
        ? normalizeProject({ ...p, ...patch, id: p.id, createdAt: p.createdAt, updatedAt: new Date().toISOString() } as Partial<Project> & Record<string, unknown>)
        : p
    );
    writeProjects(projects);
    return buildState();
  },

  removeProject: async (id: string) => {
    writeProjects(readProjects().filter((p) => p.id !== id));
    return buildState();
  },

  uploadPreview: async (id: string, dataUrl: string) => {
    const compressed = await compressImage(dataUrl);
    writeProjects(readProjects().map((p) => (p.id === id ? { ...p, previewUrl: compressed } : p)));
    return buildState();
  },

  deletePreview: async (id: string) => {
    writeProjects(readProjects().map((p) => (p.id === id ? { ...p, previewUrl: '' } : p)));
    return buildState();
  },

  importProjects: async (raw: unknown) => {
    if (!Array.isArray(raw)) throw new Error('Expected a JSON array of projects');
    const existing = readProjects();
    const byId = new Map(existing.map((p) => [p.id, p]));
    for (const item of raw) {
      if (item && typeof item === 'object') {
        const project = normalizeProject(item as Partial<Project> & Record<string, unknown>);
        byId.set(project.id, project);
      }
    }
    writeProjects([...byId.values()]);
    return buildState();
  },

  capturePreview: notAvailable,
  restoreHidden: notAvailable,
  addRoot: notAvailable,
  removeRoot: notAvailable,
  openPath: notAvailable,
};
