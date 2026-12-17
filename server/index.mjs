import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scanRoots } from './scanner.mjs';
import {
  captureProjectPreview,
  clearPreviewFiles,
  getPreviewUrl,
  saveUploadedPreview,
} from './preview.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(APP_ROOT, 'data');
const PREVIEWS_DIR = path.join(DATA_DIR, 'previews');
const LEDGER_PATH = path.join(DATA_DIR, 'ledger.json');
const DIST_DIR = path.join(APP_ROOT, 'dist');
const DEFAULT_SCRATCH = path.resolve(APP_ROOT, '..');
const PORT = Number(process.env.PORT || 4310);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function ensureLedger() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LEDGER_PATH)) {
    const initial = {
      scanRoots: [DEFAULT_SCRATCH],
      hiddenIds: [],
      overrides: {},
      manualProjects: [],
      lastScannedAt: new Date().toISOString(),
    };
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, 'utf8'));
    return {
      scanRoots: Array.isArray(parsed.scanRoots) && parsed.scanRoots.length > 0 ? parsed.scanRoots : [DEFAULT_SCRATCH],
      hiddenIds: Array.isArray(parsed.hiddenIds) ? parsed.hiddenIds : [],
      overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
      manualProjects: Array.isArray(parsed.manualProjects) ? parsed.manualProjects : [],
      lastScannedAt: parsed.lastScannedAt || new Date().toISOString(),
    };
  } catch {
    return {
      scanRoots: [DEFAULT_SCRATCH],
      hiddenIds: [],
      overrides: {},
      manualProjects: [],
      lastScannedAt: new Date().toISOString(),
    };
  }
}

function saveLedger(ledger) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(LEDGER_PATH, JSON.stringify(ledger, null, 2), 'utf8');
}

const VALID_KINDS = new Set(['app', 'book', 'tool', 'design', 'other']);

function normalizeKind(raw) {
  if (raw === 'playbook') return 'book';
  if (raw === 'script') return 'tool';
  if (raw === 'asset') return 'design';
  return VALID_KINDS.has(raw) ? raw : 'app';
}

function defaultStatusFor(updatedAtIso) {
  const ageDays = (Date.now() - new Date(updatedAtIso).getTime()) / (1000 * 60 * 60 * 24);
  return ageDays <= 7 ? 'active' : 'shipped';
}

function localDateKey(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildCadence(projects) {
  // 28-day daily cadence (4 weeks), ending today in local time
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const buckets = [];
  const bucketMap = new Map();

  for (let i = 27; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = localDateKey(d);
    const item = {
      date: key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      count: 0,
      projects: [],
    };
    buckets.push(item);
    bucketMap.set(key, item);
  }

  for (const p of projects) {
    const key = localDateKey(p.updatedAt);
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.count += 1;
      bucket.projects.push(p.name);
    }
  }

  return buckets;
}

function buildState(ledger) {
  const hiddenSet = new Set(ledger.hiddenIds || []);
  const scanned = scanRoots(ledger.scanRoots, hiddenSet);

  const mergedScanned = scanned.map((item) => {
    const ov = ledger.overrides[item.id] || {};
    return {
      id: item.id,
      source: 'scanned',
      folderName: item.folderName,
      path: item.path,
      name: ov.name?.trim() || item.autoName,
      summary: ov.summary !== undefined ? ov.summary : item.autoSummary,
      kind: normalizeKind(ov.kind || item.autoKind),
      status: ov.status || defaultStatusFor(item.updatedAt),
      stack: Array.isArray(ov.stack) && ov.stack.length > 0 ? ov.stack : item.stack,
      liveUrl: ov.liveUrl || '',
      repoUrl: ov.repoUrl !== undefined ? ov.repoUrl : item.gitRemote,
      notes: ov.notes || '',
      pinned: Boolean(ov.pinned),
      devCommand: item.devCommand,
      entryFiles: item.entryFiles,
      primaryFile: item.primaryFile || '',
      hasGit: item.hasGit,
      fileCount: item.fileCount,
      previewUrl: getPreviewUrl(PREVIEWS_DIR, item.id),
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  });

  const manual = (ledger.manualProjects || []).map((m) => ({
    id: m.id,
    source: 'manual',
    folderName: '',
    path: m.path || '',
    name: m.name || 'Untitled project',
    summary: m.summary || '',
    kind: normalizeKind(m.kind),
    status: m.status || 'active',
    stack: Array.isArray(m.stack) ? m.stack : [],
    liveUrl: m.liveUrl || '',
    repoUrl: m.repoUrl || '',
    notes: m.notes || '',
    pinned: Boolean(m.pinned),
    devCommand: m.devCommand || '',
    entryFiles: [],
    primaryFile: '',
    hasGit: false,
    fileCount: 0,
    previewUrl: getPreviewUrl(PREVIEWS_DIR, m.id),
    createdAt: m.createdAt || new Date().toISOString(),
    updatedAt: m.updatedAt || new Date().toISOString(),
  }));

  const projects = [...mergedScanned, ...manual].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

  const updatedLast7d = projects.filter((p) => now - new Date(p.updatedAt).getTime() <= sevenDaysMs).length;
  const updatedPrev7d = projects.filter((p) => {
    const age = now - new Date(p.updatedAt).getTime();
    return age > sevenDaysMs && age <= fourteenDaysMs;
  }).length;

  const stats = {
    total: projects.length,
    active: projects.filter((p) => p.status === 'active').length,
    shipped: projects.filter((p) => p.status === 'shipped').length,
    paused: projects.filter((p) => p.status === 'paused').length,
    archived: projects.filter((p) => p.status === 'archived').length,
    updatedLast7d,
    updatedPrev7d,
    withLiveUrl: projects.filter((p) => Boolean(p.liveUrl)).length,
  };

  return {
    projects,
    hiddenIds: ledger.hiddenIds || [],
    scanRoots: ledger.scanRoots,
    lastScannedAt: ledger.lastScannedAt,
    stats,
    cadence: buildCadence(projects),
  };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 1_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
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

function openWithOS(targetPath) {
  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    throw new Error('Path does not exist');
  }
  if (process.platform === 'win32') {
    const child = spawn('explorer.exe', [resolved], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
  } else if (process.platform === 'darwin') {
    const child = spawn('open', [resolved], { detached: true, stdio: 'ignore' });
    child.unref();
  } else {
    const child = spawn('xdg-open', [resolved], { detached: true, stdio: 'ignore' });
    child.unref();
  }
}

function isInsideScanRoots(targetPath, roots) {
  const resolvedTarget = path.resolve(targetPath).toLowerCase();
  return roots.some((r) => {
    const resolvedRoot = path.resolve(r).toLowerCase();
    return resolvedTarget === resolvedRoot || resolvedTarget.startsWith(resolvedRoot + path.sep);
  });
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Ship Log API running. Run `npm run build` or use Vite dev server.');
    return;
  }

  let filePath = path.join(DIST_DIR, pathname === '/' ? 'index.html' : pathname);
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  } else {
    filePath = resolved;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const headers = { 'Content-Type': contentType };
  if (ext === '.html') {
    headers['Cache-Control'] = 'no-store';
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = url.pathname;

  try {
    if (pathname.startsWith('/api/previews/') && req.method === 'GET') {
      const fileName = path.basename(decodeURIComponent(pathname.slice('/api/previews/'.length)));
      const fullPath = path.join(PREVIEWS_DIR, fileName);
      if (!fs.existsSync(fullPath) || !fullPath.startsWith(PREVIEWS_DIR)) {
        res.writeHead(404);
        return res.end();
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'image/png',
        'Cache-Control': 'public, max-age=3600',
      });
      return fs.createReadStream(fullPath).pipe(res);
    }

    if (pathname === '/api/state' && req.method === 'GET') {
      const ledger = ensureLedger();
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname === '/api/rescan' && req.method === 'POST') {
      const ledger = ensureLedger();
      ledger.lastScannedAt = new Date().toISOString();
      saveLedger(ledger);
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname === '/api/projects' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return sendJson(res, 400, { error: 'Project name is required' });

      const ledger = ensureLedger();
      const now = new Date().toISOString();
      const project = {
        id: `manual:${Date.now().toString(36)}`,
        name,
        summary: String(body.summary || '').trim(),
        kind: normalizeKind(body.kind),
        status: ['active', 'shipped', 'paused', 'archived'].includes(body.status) ? body.status : 'active',
        stack: Array.isArray(body.stack)
          ? body.stack.map((s) => String(s).trim()).filter(Boolean).slice(0, 4)
          : String(body.stack || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 4),
        liveUrl: String(body.liveUrl || '').trim(),
        repoUrl: String(body.repoUrl || '').trim(),
        path: String(body.path || '').trim(),
        notes: String(body.notes || '').trim(),
        pinned: Boolean(body.pinned),
        createdAt: now,
        updatedAt: now,
      };
      ledger.manualProjects.push(project);
      saveLedger(ledger);
      return sendJson(res, 201, { project, state: buildState(ledger) });
    }

    if (pathname.startsWith('/api/projects/') && pathname.endsWith('/capture') && req.method === 'POST') {
      const id = decodeURIComponent(
        pathname.slice('/api/projects/'.length, -'/capture'.length)
      );
      const ledger = ensureLedger();
      const state = buildState(ledger);
      const project = state.projects.find((p) => p.id === id);
      if (!project) return sendJson(res, 404, { error: 'Project not found' });

      await captureProjectPreview(PREVIEWS_DIR, project);
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname.startsWith('/api/projects/') && pathname.endsWith('/preview') && req.method === 'POST') {
      const id = decodeURIComponent(
        pathname.slice('/api/projects/'.length, -'/preview'.length)
      );
      const body = await readJsonBody(req, 7_500_000);
      saveUploadedPreview(PREVIEWS_DIR, id, body.dataUrl);
      const ledger = ensureLedger();
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname.startsWith('/api/projects/') && pathname.endsWith('/preview') && req.method === 'DELETE') {
      const id = decodeURIComponent(
        pathname.slice('/api/projects/'.length, -'/preview'.length)
      );
      clearPreviewFiles(PREVIEWS_DIR, id);
      const ledger = ensureLedger();
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname.startsWith('/api/projects/') && req.method === 'PATCH') {
      const id = decodeURIComponent(pathname.slice('/api/projects/'.length));
      const body = await readJsonBody(req);
      const ledger = ensureLedger();

      const allowed = ['name', 'summary', 'kind', 'status', 'stack', 'liveUrl', 'repoUrl', 'notes', 'pinned', 'path'];

      if (id.startsWith('manual:')) {
        const idx = ledger.manualProjects.findIndex((p) => p.id === id);
        if (idx === -1) return sendJson(res, 404, { error: 'Project not found' });
        for (const key of allowed) {
          if (body[key] !== undefined) {
            ledger.manualProjects[idx][key] = body[key];
          }
        }
        ledger.manualProjects[idx].updatedAt = new Date().toISOString();
      } else {
        const current = ledger.overrides[id] || {};
        for (const key of allowed) {
          if (body[key] !== undefined) {
            current[key] = body[key];
          }
        }
        ledger.overrides[id] = current;
      }

      saveLedger(ledger);
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname.startsWith('/api/projects/') && req.method === 'DELETE') {
      const id = decodeURIComponent(pathname.slice('/api/projects/'.length));
      const ledger = ensureLedger();

      if (id.startsWith('manual:')) {
        ledger.manualProjects = ledger.manualProjects.filter((p) => p.id !== id);
      } else {
        if (!ledger.hiddenIds.includes(id)) {
          ledger.hiddenIds.push(id);
        }
      }

      saveLedger(ledger);
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname === '/api/hidden/restore' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const ledger = ensureLedger();
      if (body.all) {
        ledger.hiddenIds = [];
      } else if (body.id) {
        ledger.hiddenIds = ledger.hiddenIds.filter((x) => x !== body.id);
      }
      saveLedger(ledger);
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname === '/api/roots' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const dir = String(body.path || '').trim();
      if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
        return sendJson(res, 400, { error: 'Directory does not exist on disk' });
      }
      const resolved = path.resolve(dir);
      const ledger = ensureLedger();
      if (!ledger.scanRoots.some((r) => path.resolve(r).toLowerCase() === resolved.toLowerCase())) {
        ledger.scanRoots.push(resolved);
      }
      ledger.lastScannedAt = new Date().toISOString();
      saveLedger(ledger);
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname === '/api/roots' && req.method === 'DELETE') {
      const body = await readJsonBody(req);
      const dir = String(body.path || '').trim();
      const ledger = ensureLedger();
      ledger.scanRoots = ledger.scanRoots.filter(
        (r) => path.resolve(r).toLowerCase() !== path.resolve(dir).toLowerCase()
      );
      if (ledger.scanRoots.length === 0) {
        ledger.scanRoots = [DEFAULT_SCRATCH];
      }
      saveLedger(ledger);
      return sendJson(res, 200, buildState(ledger));
    }

    if (pathname === '/api/open' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const target = String(body.path || '').trim();
      const ledger = ensureLedger();
      if (!target) return sendJson(res, 400, { error: 'Path required' });

      const manualMatch = ledger.manualProjects.some(
        (m) => m.path && path.resolve(m.path).toLowerCase() === path.resolve(target).toLowerCase()
      );

      if (!isInsideScanRoots(target, ledger.scanRoots) && !manualMatch) {
        return sendJson(res, 403, { error: 'Path is outside configured scan roots' });
      }

      openWithOS(target);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'Not found' });
    }

    serveStatic(req, res, pathname);
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Ship Log listening on http://127.0.0.1:${PORT}`);
});
