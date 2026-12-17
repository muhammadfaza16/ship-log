import crypto from 'node:crypto';

const REDIS_KEY = 'ship-log:projects';
const VALID_KINDS = new Set(['app', 'book', 'tool', 'design', 'other']);
const VALID_STATUSES = new Set(['active', 'shipped', 'paused', 'archived']);

function getRedisConfig() {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  return { url, token, configured: Boolean(url && token) };
}

function getExpectedPasscode() {
  return (process.env.SHIP_LOG_PASSCODE || '').trim();
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function checkAuth(req) {
  const expected = getExpectedPasscode();
  if (!expected) return true;
  const provided = String(req.headers?.['x-ship-log-passcode'] || '').trim();
  if (!provided) return false;
  return safeEqual(provided, expected);
}

async function redisCommand(config, command) {
  const res = await fetch(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(data.error || `Redis request failed (${res.status})`);
  }
  return data.result;
}

async function loadProjects(config) {
  const raw = await redisCommand(config, ['GET', REDIS_KEY]);
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveProjects(config, projects) {
  await redisCommand(config, ['SET', REDIS_KEY, JSON.stringify(projects)]);
}

function normalizeKind(raw) {
  if (raw === 'playbook') return 'book';
  if (raw === 'script') return 'tool';
  if (raw === 'asset') return 'design';
  return VALID_KINDS.has(raw) ? raw : 'app';
}

function parseStack(raw) {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return list.map((s) => String(s).trim()).filter(Boolean).slice(0, 4);
}

function normalizeProject(raw) {
  const now = new Date().toISOString();
  const preview =
    typeof raw.previewUrl === 'string' &&
    raw.previewUrl.startsWith('data:image/') &&
    raw.previewUrl.length <= 750_000
      ? raw.previewUrl
      : '';
  return {
    id: String(raw.id || `cloud:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`),
    source: 'manual',
    folderName: String(raw.folderName || ''),
    path: '',
    name: String(raw.name || 'Untitled project').trim() || 'Untitled project',
    summary: String(raw.summary || '').trim(),
    kind: normalizeKind(raw.kind),
    status: VALID_STATUSES.has(raw.status) ? raw.status : 'active',
    stack: parseStack(raw.stack),
    liveUrl: String(raw.liveUrl || '').trim(),
    repoUrl: String(raw.repoUrl || '').trim(),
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

function dateKey(input) {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function buildCadence(projects) {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const buckets = [];
  const map = new Map();
  for (let i = 27; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    const point = {
      date: dateKey(d),
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      count: 0,
      projects: [],
    };
    buckets.push(point);
    map.set(point.date, point);
  }
  for (const p of projects) {
    const bucket = map.get(dateKey(p.updatedAt));
    if (bucket) {
      bucket.count += 1;
      bucket.projects.push(p.name);
    }
  }
  return buckets;
}

function buildState(rawProjects) {
  const projects = rawProjects
    .map((p) => normalizeProject(p))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  const now = Date.now();
  const week = 7 * 24 * 60 * 60 * 1000;
  const age = (p) => now - new Date(p.updatedAt).getTime();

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

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    return req.body ? JSON.parse(req.body) : {};
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 6_000_000) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  const config = getRedisConfig();
  const url = new URL(req.url || '/api/cloud', 'http://localhost');

  if (req.method === 'GET' && url.searchParams.get('ping') === '1') {
    return sendJson(res, 200, {
      configured: config.configured,
      requiresPasscode: Boolean(getExpectedPasscode()),
    });
  }

  if (!config.configured) {
    return sendJson(res, 503, { error: 'Cloud database not configured', configured: false });
  }

  if (!checkAuth(req)) {
    return sendJson(res, 401, { error: 'Invalid passcode', requiresPasscode: true });
  }

  try {
    if (req.method === 'GET') {
      const projects = await loadProjects(config);
      return sendJson(res, 200, buildState(projects));
    }

    if (req.method === 'POST') {
      const body = await readBody(req);
      const action = body.action;
      const projects = await loadProjects(config);

      if (action === 'create') {
        const input = body.input || {};
        const name = String(input.name || '').trim();
        if (!name) return sendJson(res, 400, { error: 'Project name is required' });
        const project = normalizeProject({ ...input, id: undefined });
        const nextList = [...projects, project];
        await saveProjects(config, nextList);
        return sendJson(res, 201, { project, state: buildState(nextList) });
      }

      if (action === 'update') {
        const id = String(body.id || '');
        const patch = body.patch || {};
        const idx = projects.findIndex((p) => p.id === id);
        if (idx === -1) return sendJson(res, 404, { error: 'Project not found' });
        const allowed = ['name', 'summary', 'kind', 'status', 'stack', 'liveUrl', 'repoUrl', 'notes', 'pinned'];
        const updated = { ...projects[idx] };
        for (const key of allowed) {
          if (patch[key] !== undefined) updated[key] = patch[key];
        }
        updated.updatedAt = new Date().toISOString();
        const nextList = [...projects];
        nextList[idx] = normalizeProject(updated);
        await saveProjects(config, nextList);
        return sendJson(res, 200, buildState(nextList));
      }

      if (action === 'delete') {
        const id = String(body.id || '');
        const nextList = projects.filter((p) => p.id !== id);
        await saveProjects(config, nextList);
        return sendJson(res, 200, buildState(nextList));
      }

      if (action === 'uploadPreview') {
        const id = String(body.id || '');
        const dataUrl = String(body.dataUrl || '');
        if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(dataUrl)) {
          return sendJson(res, 400, { error: 'Unsupported image format' });
        }
        if (dataUrl.length > 750_000) {
          return sendJson(res, 400, { error: 'Preview image too large' });
        }
        const nextList = projects.map((p) => (p.id === id ? { ...p, previewUrl: dataUrl } : p));
        await saveProjects(config, nextList);
        return sendJson(res, 200, buildState(nextList));
      }

      if (action === 'deletePreview') {
        const id = String(body.id || '');
        const nextList = projects.map((p) => (p.id === id ? { ...p, previewUrl: '' } : p));
        await saveProjects(config, nextList);
        return sendJson(res, 200, buildState(nextList));
      }

      if (action === 'import') {
        const incoming = body.projects;
        if (!Array.isArray(incoming)) {
          return sendJson(res, 400, { error: 'Expected a JSON array of projects' });
        }
        const byId = new Map(projects.map((p) => [p.id, normalizeProject(p)]));
        for (const item of incoming) {
          if (item && typeof item === 'object') {
            const norm = normalizeProject(item);
            const existing = byId.get(norm.id);
            if (!norm.previewUrl && existing?.previewUrl) {
              norm.previewUrl = existing.previewUrl;
            }
            byId.set(norm.id, norm);
          }
        }
        const nextList = [...byId.values()];
        await saveProjects(config, nextList);
        return sendJson(res, 200, buildState(nextList));
      }

      return sendJson(res, 400, { error: 'Unknown action' });
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Cloud error' });
  }
}
