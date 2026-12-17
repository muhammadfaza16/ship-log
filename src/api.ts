import type { LedgerState, NewProjectInput, Project } from './types';
import { browserApi } from './browserStore';

export type AppMode = 'server' | 'cloud' | 'browser';

const PASSCODE_KEY = 'ship-log-passcode';

let mode: 'unknown' | AppMode = 'unknown';
let passcodeRequired = false;

export class PasscodeRequiredError extends Error {
  constructor(message = 'Passcode required') {
    super(message);
    this.name = 'PasscodeRequiredError';
  }
}

export function getAppMode(): AppMode {
  return mode === 'unknown' ? 'browser' : mode;
}

export function cloudRequiresPasscode(): boolean {
  return mode === 'cloud' && passcodeRequired;
}

export function getSavedPasscode(): string {
  return localStorage.getItem(PASSCODE_KEY) || '';
}

export function setSavedPasscode(code: string) {
  localStorage.setItem(PASSCODE_KEY, code.trim());
}

export function clearSavedPasscode() {
  localStorage.removeItem(PASSCODE_KEY);
}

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
      resolve(canvas.toDataURL('image/jpeg', 0.76));
    };
    img.onerror = () => reject(new Error('Unsupported image'));
    img.src = dataUrl;
  });
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    throw new PasscodeRequiredError((data as { error?: string }).error || 'Invalid passcode');
  }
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
    if (res.ok && type.includes('application/json')) {
      mode = 'server';
      return;
    }
  } catch {
    // not running local Node server
  }

  try {
    const res = await fetch('/api/cloud?ping=1', { headers: { Accept: 'application/json' } });
    const type = res.headers.get('content-type') || '';
    if (res.ok && type.includes('application/json')) {
      const info = (await res.json()) as { configured?: boolean; requiresPasscode?: boolean };
      if (info.configured) {
        mode = 'cloud';
        passcodeRequired = Boolean(info.requiresPasscode);
        return;
      }
    }
  } catch {
    // cloud API not configured
  }

  mode = 'browser';
}

function cloudHeaders(): Record<string, string> {
  const code = getSavedPasscode();
  return code ? { 'X-Ship-Log-Passcode': code } : {};
}

async function cloudPost<T>(payload: Record<string, unknown>): Promise<T> {
  return request<T>('/api/cloud', {
    method: 'POST',
    headers: cloudHeaders(),
    body: JSON.stringify(payload),
  });
}

const notAvailable = async (): Promise<never> => {
  throw new Error('Only available when running locally');
};

const cloudApi = {
  getState: async () => {
    if (passcodeRequired && !getSavedPasscode()) {
      throw new PasscodeRequiredError('Enter passcode');
    }
    return request<LedgerState>('/api/cloud', { headers: cloudHeaders() });
  },

  rescan: () => request<LedgerState>('/api/cloud', { headers: cloudHeaders() }),

  createProject: (input: NewProjectInput) =>
    cloudPost<{ project: Project; state: LedgerState }>({ action: 'create', input }),

  updateProject: (id: string, patch: Partial<Project>) =>
    cloudPost<LedgerState>({ action: 'update', id, patch }),

  removeProject: (id: string) => cloudPost<LedgerState>({ action: 'delete', id }),

  uploadPreview: async (id: string, dataUrl: string) => {
    const compressed = await compressImage(dataUrl);
    return cloudPost<LedgerState>({ action: 'uploadPreview', id, dataUrl: compressed });
  },

  deletePreview: (id: string) => cloudPost<LedgerState>({ action: 'deletePreview', id }),

  importProjects: (raw: unknown) => cloudPost<LedgerState>({ action: 'import', projects: raw }),

  capturePreview: notAvailable,
  restoreHidden: notAvailable,
  addRoot: notAvailable,
  removeRoot: notAvailable,
  openPath: notAvailable,
};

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

  importProjects: async (_raw: unknown): Promise<LedgerState> => {
    throw new Error('Import is used in cloud or browser mode');
  },
};

type Api = typeof serverApi;

function pick(): Api {
  if (mode === 'cloud') return cloudApi as unknown as Api;
  if (mode === 'browser') return browserApi as unknown as Api;
  return serverApi;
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
