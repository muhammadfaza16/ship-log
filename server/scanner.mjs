import fs from 'node:fs';
import path from 'node:path';

const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.astro',
  '.vite',
  '.cache',
  'coverage',
  '__pycache__',
]);

function decodeHtmlEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&mdash;|&#8212;/g, '—')
    .replace(/&ndash;|&#8211;/g, '–')
    .replace(/\s+/g, ' ')
    .trim();
}

function humanizeFolderName(folderName) {
  return folderName
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^[a-z]\d+$/i.test(part) || part.length <= 2) {
        return part.toUpperCase();
      }
      if (/^(api|cli|ui|ux|ai|id|pdf|sdk|epub)$/i.test(part)) {
        return part.toUpperCase();
      }
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(' ');
}

function readTextSafe(filePath, maxBytes = 16384) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(maxBytes);
    const bytesRead = fs.readSync(fd, buf, 0, maxBytes, 0);
    fs.closeSync(fd);
    return buf.subarray(0, bytesRead).toString('utf8');
  } catch {
    return '';
  }
}

function extractHtmlTitle(filePath) {
  const html = readTextSafe(filePath, 16384);
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) return '';
  return decodeHtmlEntities(match[1]).slice(0, 140);
}

function extractReadmeSummary(readmePath) {
  const content = readTextSafe(readmePath, 8192);
  if (!content) return '';
  const lines = content.split(/\r?\n/).map((l) => l.trim());
  let heading = '';
  for (const line of lines) {
    if (
      !line ||
      line.startsWith('![') ||
      line.startsWith('[![') ||
      line.startsWith('```') ||
      line.startsWith('---') ||
      line.startsWith('<')
    ) {
      continue;
    }
    if (line.startsWith('#')) {
      if (!heading) heading = line.replace(/^#+\s*/, '').trim();
      continue;
    }
    if (line.startsWith('>')) continue;
    const cleaned = line
      .replace(/\[!\[[^\]]*\]\([^)]+\)\]\([^)]+\)/g, '')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/[`*_]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 12) {
      return cleaned.slice(0, 160);
    }
  }
  return heading.slice(0, 140);
}

function extractGitRemote(projectDir) {
  const gitConfigPath = path.join(projectDir, '.git', 'config');
  if (!fs.existsSync(gitConfigPath)) return '';
  const text = readTextSafe(gitConfigPath, 8192);
  const match = text.match(/\[remote "origin"\][\s\S]*?url\s*=\s*(.+)/);
  if (!match) return '';
  let url = match[1].trim();
  if (url.startsWith('git@github.com:')) {
    url = 'https://github.com/' + url.slice('git@github.com:'.length).replace(/\.git$/, '');
  } else if (url.endsWith('.git')) {
    url = url.slice(0, -4);
  }
  return url;
}

function walkStats(dir, depth = 0, acc = { count: 0, latestMtime: 0, earliestBirth: Infinity }) {
  if (depth > 3) return acc;
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return acc;
  }

  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    try {
      const stat = fs.statSync(full);
      if (entry.isDirectory()) {
        walkStats(full, depth + 1, acc);
      } else if (entry.isFile()) {
        acc.count += 1;
        if (stat.mtimeMs > acc.latestMtime) acc.latestMtime = stat.mtimeMs;
        const birth = stat.birthtimeMs || stat.mtimeMs;
        if (birth > 0 && birth < acc.earliestBirth) acc.earliestBirth = birth;
      }
    } catch {
      // skip inaccessible files
    }
  }
  return acc;
}

function inspectProjectDir(rootDir, folderName) {
  const fullPath = path.join(rootDir, folderName);
  let dirStat;
  try {
    dirStat = fs.statSync(fullPath);
  } catch {
    return null;
  }

  let topEntries = [];
  try {
    topEntries = fs.readdirSync(fullPath, { withFileTypes: true });
  } catch {
    return null;
  }

  const fileNames = topEntries.filter((e) => e.isFile()).map((e) => e.name);
  const lowerNames = new Set(fileNames.map((n) => n.toLowerCase()));

  let pkg = null;
  const pkgPath = path.join(fullPath, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    } catch {
      pkg = null;
    }
  }

  const htmlFiles = fileNames.filter((f) => f.toLowerCase().endsWith('.html'));
  const pdfFiles = fileNames.filter((f) => f.toLowerCase().endsWith('.pdf'));
  const epubFiles = fileNames.filter((f) => /\.(epub|mobi)$/i.test(f));
  const docFiles = fileNames.filter((f) => /\.(docx|md|txt)$/i.test(f) && f.toLowerCase() !== 'readme.md');
  const imageFiles = fileNames.filter((f) => /\.(png|jpe?g|webp|svg)$/i.test(f));
  const jsFiles = fileNames.filter((f) => /\.(m?js|ts|tsx|jsx)$/i.test(f));
  const pyFiles = fileNames.filter((f) => /\.py$/i.test(f));
  const psFiles = fileNames.filter((f) => /\.ps1$/i.test(f));
  const sgFiles = fileNames.filter((f) => /\.sgmodule$/i.test(f));

  // Detect stack / format
  const stack = [];
  const allDeps = {
    ...(pkg?.dependencies || {}),
    ...(pkg?.devDependencies || {}),
  };

  if (allDeps.astro) stack.push('Astro');
  if (allDeps.next) stack.push('Next.js');
  if (allDeps.react) stack.push('React');
  if (allDeps.vue) stack.push('Vue');
  if (allDeps.svelte) stack.push('Svelte');
  if (allDeps.vite) stack.push('Vite');
  if (allDeps.typescript || lowerNames.has('tsconfig.json')) stack.push('TypeScript');
  if (
    !stack.length &&
    (lowerNames.has('server.js') || lowerNames.has('server.mjs') || lowerNames.has('build.js') || pkg)
  ) {
    stack.push('Node');
  }
  if (epubFiles.length > 0) stack.push('EPUB');
  if (pdfFiles.length > 0) stack.push('PDF');
  if (htmlFiles.length > 0 && !stack.includes('React') && !stack.includes('Astro') && !stack.includes('Next.js')) {
    stack.push('HTML');
  }
  if (pyFiles.length > 0) stack.push('Python');
  if (sgFiles.length > 0) stack.push('Surge');
  if (psFiles.length > 0 && stack.length < 3) stack.push('PowerShell');
  if (stack.length === 0 && docFiles.length > 0) stack.push('Markdown');
  if (stack.length === 0 && jsFiles.length > 0) stack.push('JavaScript');
  if (stack.length === 0 && imageFiles.length > 0) stack.push('Images');

  // Detect kind: app | book | tool | design | other
  const lowerFolder = folderName.toLowerCase();
  let kind = 'app';
  if (
    epubFiles.length > 0 ||
    lowerFolder.includes('book') ||
    lowerFolder.includes('playbook') ||
    lowerFolder.includes('guide') ||
    lowerFolder.includes('dossier') ||
    lowerFolder.includes('manual') ||
    (pdfFiles.length > 0 && !pkg && !lowerNames.has('index.html'))
  ) {
    kind = 'book';
  } else if (
    lowerFolder.includes('ads') ||
    lowerFolder.includes('poster') ||
    lowerFolder.includes('design') ||
    lowerFolder.includes('brand')
  ) {
    kind = 'design';
  } else if (
    sgFiles.length > 0 ||
    pyFiles.length > 0 ||
    (!pkg && !lowerNames.has('index.html') && htmlFiles.length === 0 && (jsFiles.length > 0 || psFiles.length > 0))
  ) {
    kind = 'tool';
  } else if (!pkg && htmlFiles.length === 0) {
    kind = 'other';
  }

  // Detect dev command
  let devCommand = '';
  if (pkg?.scripts?.dev) {
    devCommand = 'npm run dev';
  } else if (pkg?.scripts?.start) {
    devCommand = 'npm start';
  } else if (lowerNames.has('server.mjs')) {
    devCommand = 'node server.mjs';
  } else if (lowerNames.has('server.js')) {
    devCommand = 'node server.js';
  } else if (lowerNames.has('serve.js')) {
    devCommand = 'node serve.js';
  }

  // Extract auto summary
  let autoSummary = '';
  if (pkg?.description && typeof pkg.description === 'string' && pkg.description.trim()) {
    autoSummary = pkg.description.trim();
  }
  if (!autoSummary && htmlFiles.length > 0) {
    const preferredHtml = htmlFiles.includes('index.html') ? 'index.html' : htmlFiles[0];
    const title = extractHtmlTitle(path.join(fullPath, preferredHtml));
    if (title && title.toLowerCase() !== folderName.toLowerCase() && title.toLowerCase() !== 'vite + react + ts') {
      autoSummary = title;
    }
  }
  if (!autoSummary && lowerNames.has('readme.md')) {
    const actualReadme = fileNames.find((f) => f.toLowerCase() === 'readme.md');
    if (actualReadme) {
      autoSummary = extractReadmeSummary(path.join(fullPath, actualReadme));
    }
  }

  const hasGit = fs.existsSync(path.join(fullPath, '.git'));
  const gitRemote = hasGit ? extractGitRemote(fullPath) : '';

  const walked = walkStats(fullPath);
  const updatedMs = walked.latestMtime || dirStat.mtimeMs;
  const createdMs = walked.earliestBirth !== Infinity ? walked.earliestBirth : dirStat.birthtimeMs || dirStat.mtimeMs;

  const entryFiles = [...epubFiles, ...pdfFiles, ...htmlFiles, ...docFiles].slice(0, 6);
  const primaryFile =
    kind === 'book'
      ? epubFiles[0] || pdfFiles[0] || htmlFiles[0] || ''
      : kind === 'design'
      ? htmlFiles[0] || imageFiles[0] || ''
      : '';

  return {
    id: `local:${folderName}`,
    source: 'scanned',
    folderName,
    path: fullPath,
    autoName: humanizeFolderName(folderName),
    autoSummary,
    autoKind: kind,
    stack: stack.slice(0, 3),
    devCommand,
    entryFiles,
    primaryFile,
    hasGit,
    gitRemote,
    fileCount: walked.count,
    createdAt: new Date(createdMs).toISOString(),
    updatedAt: new Date(updatedMs).toISOString(),
  };
}

export function scanRoots(roots, hiddenSet = new Set()) {
  const results = [];
  const seenIds = new Set();

  for (const rootDir of roots) {
    if (!rootDir || !fs.existsSync(rootDir)) continue;
    let entries;
    try {
      entries = fs.readdirSync(rootDir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith('.')) continue;
      const id = `local:${entry.name}`;
      if (hiddenSet.has(id) || seenIds.has(id)) continue;

      const inspected = inspectProjectDir(rootDir, entry.name);
      if (inspected) {
        seenIds.add(id);
        results.push(inspected);
      }
    }
  }

  return results;
}
