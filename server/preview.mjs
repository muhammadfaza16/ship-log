import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFile } from 'node:child_process';

const BROWSER_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const STATIC_MIME = {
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
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

export function safePreviewKey(projectId) {
  return projectId.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
}

export function getPreviewUrl(previewsDir, projectId) {
  const key = safePreviewKey(projectId);
  for (const ext of ['.png', '.jpg', '.webp']) {
    const full = path.join(previewsDir, `${key}${ext}`);
    if (fs.existsSync(full)) {
      const stat = fs.statSync(full);
      return `/api/previews/${key}${ext}?v=${Math.floor(stat.mtimeMs)}`;
    }
  }
  return '';
}

export function clearPreviewFiles(previewsDir, projectId) {
  const key = safePreviewKey(projectId);
  for (const ext of ['.png', '.jpg', '.webp']) {
    const full = path.join(previewsDir, `${key}${ext}`);
    if (fs.existsSync(full)) {
      fs.unlinkSync(full);
    }
  }
}

function findBrowser() {
  for (const candidate of BROWSER_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return '';
}

function startStaticServer(rootDir, entryFile = 'index.html') {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname);
      if (rel === '/') rel = '/' + entryFile;
      let filePath = path.resolve(rootDir, '.' + rel);
      if (!filePath.startsWith(path.resolve(rootDir))) {
        res.writeHead(403);
        return res.end();
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(rootDir, entryFile);
      }
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        return res.end();
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': STATIC_MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ server: srv, url: `http://127.0.0.1:${addr.port}/` });
    });
  });
}

function runHeadlessScreenshot(browserPath, targetUrl, outPath) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--window-size=1280,800',
      '--virtual-time-budget=3500',
      `--screenshot=${outPath}`,
      targetUrl,
    ];
    execFile(browserPath, args, { timeout: 20000 }, (err) => {
      if (err) return reject(err);
      if (!fs.existsSync(outPath)) return reject(new Error('Screenshot file was not created'));
      resolve(outPath);
    });
  });
}

export async function captureProjectPreview(previewsDir, project) {
  const browserPath = findBrowser();
  if (!browserPath) {
    throw new Error('Chrome or Edge not found for preview capture');
  }

  if (!fs.existsSync(previewsDir)) {
    fs.mkdirSync(previewsDir, { recursive: true });
  }

  let targetUrl = '';
  let tempServer = null;

  if (project.liveUrl && project.liveUrl.trim()) {
    const raw = project.liveUrl.trim();
    targetUrl = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  } else if (project.path && fs.existsSync(project.path)) {
    const distIdx = path.join(project.path, 'dist', 'index.html');
    const rootIdx = path.join(project.path, 'index.html');
    const firstHtml = (project.entryFiles || []).find((f) => f.toLowerCase().endsWith('.html'));
    const firstPdf = (project.entryFiles || []).find((f) => f.toLowerCase().endsWith('.pdf'));

    if (fs.existsSync(distIdx)) {
      const started = await startStaticServer(path.join(project.path, 'dist'), 'index.html');
      tempServer = started.server;
      targetUrl = started.url;
    } else if (fs.existsSync(rootIdx)) {
      const started = await startStaticServer(project.path, 'index.html');
      tempServer = started.server;
      targetUrl = started.url;
    } else if (firstHtml && fs.existsSync(path.join(project.path, firstHtml))) {
      const started = await startStaticServer(project.path, firstHtml);
      tempServer = started.server;
      targetUrl = started.url;
    } else if (firstPdf && fs.existsSync(path.join(project.path, firstPdf))) {
      const started = await startStaticServer(project.path, firstPdf);
      tempServer = started.server;
      targetUrl = started.url;
    }
  }

  if (!targetUrl) {
    throw new Error('Add a live URL or have a local HTML entry file to capture a preview');
  }

  clearPreviewFiles(previewsDir, project.id);
  const outPath = path.join(previewsDir, `${safePreviewKey(project.id)}.png`);

  try {
    await runHeadlessScreenshot(browserPath, targetUrl, outPath);
  } finally {
    if (tempServer) {
      tempServer.close();
    }
  }

  return getPreviewUrl(previewsDir, project.id);
}

export function saveUploadedPreview(previewsDir, projectId, dataUrl) {
  const match = String(dataUrl || '').match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) {
    throw new Error('Unsupported image format (use PNG, JPG, or WebP)');
  }
  const ext = match[1].toLowerCase() === 'jpeg' ? '.jpg' : `.${match[1].toLowerCase()}`;
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5 MB');
  }
  if (!fs.existsSync(previewsDir)) {
    fs.mkdirSync(previewsDir, { recursive: true });
  }
  clearPreviewFiles(previewsDir, projectId);
  const outPath = path.join(previewsDir, `${safePreviewKey(projectId)}${ext}`);
  fs.writeFileSync(outPath, buffer);
  return getPreviewUrl(previewsDir, projectId);
}
