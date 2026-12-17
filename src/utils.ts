import type { ProjectKind, ProjectStatus } from './types';

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Active',
  shipped: 'Shipped',
  paused: 'Paused',
  archived: 'Archived',
};

export const STATUS_ORDER: ProjectStatus[] = ['active', 'shipped', 'paused', 'archived'];

export const KIND_LABELS: Record<ProjectKind, string> = {
  app: 'Web app',
  book: 'Book / Ebook',
  tool: 'Tool / Script',
  design: 'Design',
  other: 'Other',
};

export const KIND_SHORT: Record<ProjectKind, string> = {
  app: 'Web',
  book: 'Book',
  tool: 'Tool',
  design: 'Design',
  other: 'Other',
};

export const KIND_PLURALS: Record<ProjectKind, string> = {
  app: 'Web apps',
  book: 'Books',
  tool: 'Tools',
  design: 'Design',
  other: 'Other',
};

export const KIND_FORMAT_PLACEHOLDERS: Record<ProjectKind, string> = {
  app: 'React, Vite',
  book: 'PDF, EPUB',
  tool: 'Node, CLI',
  design: 'Figma, SVG',
  other: 'Markdown, Notes',
};

export const KIND_URL_PLACEHOLDERS: Record<ProjectKind, string> = {
  app: 'https://...',
  book: 'https://... (Gumroad, Drive, site)',
  tool: 'https://... (releases, docs)',
  design: 'https://... (Figma, Dribbble)',
  other: 'https://...',
};

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: '2-digit' }),
  });
}

export function formatRelativeTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms)) return '—';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(iso);
}

export function nextStatus(current: ProjectStatus): ProjectStatus {
  const idx = STATUS_ORDER.indexOf(current);
  return STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
}

export function shortenPath(fullPath: string): string {
  if (!fullPath) return '';
  const parts = fullPath.split(/[\\/]+/).filter(Boolean);
  if (parts.length <= 2) return fullPath;
  return `…/${parts.slice(-2).join('/')}`;
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function formatDisplayUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(normalizeUrl(trimmed));
    const host = u.host.replace(/^www\./i, '');
    const pathname = u.pathname === '/' ? '' : u.pathname.replace(/\/$/, '');
    return `${host}${pathname}`;
  } catch {
    return trimmed.replace(/^https?:\/\//i, '').replace(/\/$/, '');
  }
}

