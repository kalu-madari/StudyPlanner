export interface PdfBookmark {
  page: number;
  label: string;
  createdAt: number;
}

const STORAGE_KEY_PREFIX = 'study-planner:pdf-bookmarks:v1:';

function getStorageKey(documentKey: string): string {
  return `${STORAGE_KEY_PREFIX}${documentKey}`;
}

function normalizeBookmarks(raw: unknown): PdfBookmark[] {
  if (!Array.isArray(raw)) return [];

  const byPage = new Map<number, PdfBookmark>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const page = rec.page;
    if (typeof page !== 'number' || !Number.isInteger(page) || page < 1) continue;

    const label = typeof rec.label === 'string' ? rec.label.trim().slice(0, 80) : '';
    const createdAt =
      typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt)
        ? rec.createdAt
        : 0;

    if (!byPage.has(page)) {
      byPage.set(page, { page, label, createdAt });
    }
  }

  return Array.from(byPage.values()).sort((a, b) => a.page - b.page);
}

export function loadPdfBookmarks(documentKey: string): PdfBookmark[] {
  if (!documentKey) return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(documentKey));
    if (!raw) return [];
    return normalizeBookmarks(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function savePdfBookmarks(documentKey: string, bookmarks: PdfBookmark[]): void {
  if (!documentKey) return;
  try {
    const key = getStorageKey(documentKey);
    if (bookmarks.length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(bookmarks));
    }
  } catch {
    // Ignore storage quota or access errors in restricted environments
  }
}

export function togglePdfBookmark(
  bookmarks: PdfBookmark[],
  page: number,
  label = '',
): PdfBookmark[] {
  if (!Number.isInteger(page) || page < 1) return bookmarks;
  if (bookmarks.some((b) => b.page === page)) {
    return bookmarks.filter((b) => b.page !== page);
  }
  const cleanLabel = label.trim().slice(0, 80);
  return [...bookmarks, { page, label: cleanLabel, createdAt: Date.now() }].sort(
    (a, b) => a.page - b.page,
  );
}

export function removePdfBookmark(bookmarks: PdfBookmark[], page: number): PdfBookmark[] {
  return bookmarks.filter((b) => b.page !== page);
}

export function renamePdfBookmark(
  bookmarks: PdfBookmark[],
  page: number,
  label: string,
): PdfBookmark[] {
  const cleanLabel = label.trim().slice(0, 80);
  return bookmarks.map((b) => (b.page === page ? { ...b, label: cleanLabel } : b));
}
