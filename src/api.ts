import type { LedgerState, NewProjectInput, Project } from './types';
import { browserApi } from './browserStore';

// 'server' = local Node API is reachable (full features).
// 'browser' = static hosting (e.g. Vercel), data lives in localStorage.
let mode: 'unknown' | 'server' | 'browser' = 'unknown';

export function isBrowserMode() {
  return mode === 'browser';
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

async function detectMode(): Promise<void> {
  if (mode !== 'unknown') return;
  try {
    const res = await fetch('/api/state', { headers: { Accept: 'application/json' } });
    const type = res.headers.get('content-type') || '';
    mode = res.ok && type.includes('application/json') ? 'server' : 'browser';
  } catch {
    mode = 'browser';
  }
}

const serverApi = {
  getState: () => request<LedgerState>('/api/state'),

  rescan: () => request<LedgerState>('/api/rescan', { method: 'POST' }),

  createProject: (input: NewProjectInput) =>
    request<{ project: Project; state: LedgerState }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateProject: (id: string, patch: Partial<Project>) =>
    request<LedgerState>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  removeProject: (id: string) =>
    request<LedgerState>(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  restoreHidden: (payload: { id?: string; all?: boolean }) =>
    request<LedgerState>('/api/hidden/restore', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  addRoot: (dirPath: string) =>
    request<LedgerState>('/api/roots', {
      method: 'POST',
      body: JSON.stringify({ path: dirPath }),
    }),

  removeRoot: (dirPath: string) =>
    request<LedgerState>('/api/roots', {
      method: 'DELETE',
      body: JSON.stringify({ path: dirPath }),
    }),

  openPath: (targetPath: string) =>
    request<{ ok: boolean }>('/api/open', {
      method: 'POST',
      body: JSON.stringify({ path: targetPath }),
    }),

  capturePreview: (id: string) =>
    request<LedgerState>(`/api/projects/${encodeURIComponent(id)}/capture`, {
      method: 'POST',
    }),

  uploadPreview: (id: string, dataUrl: string) =>
    request<LedgerState>(`/api/projects/${encodeURIComponent(id)}/preview`, {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  deletePreview: (id: string) =>
    request<LedgerState>(`/api/projects/${encodeURIComponent(id)}/preview`, {
      method: 'DELETE',
    }),
};

type Api = typeof serverApi & { importProjects: (raw: unknown) => Promise<LedgerState> };

function pick(): Api {
  if (mode === 'browser') return browserApi as unknown as Api;
  return {
    ...serverApi,
    importProjects: async () => {
      throw new Error('Import is only available in browser mode');
    },
  };
}

export const api: Api = new Proxy({} as Api, {
  get(_target, key: keyof Api) {
    return async (...args: unknown[]) => {
      await detectMode();
      const fn = pick()[key] as (...a: unknown[]) => Promise<unknown>;
      return fn(...args);
    };
  },
});
