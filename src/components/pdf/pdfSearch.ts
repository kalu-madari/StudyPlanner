export const SEARCH_BATCH_SIZE = 8;
export const MAX_SEARCH_MATCHES = 5000;
export const MATCH_HIGHLIGHT_NAME = 'pdf-search-match';
export const ACTIVE_HIGHLIGHT_NAME = 'pdf-search-active';

export interface PdfSearchPageLike {
  getTextContent: () => Promise<{ items: ReadonlyArray<unknown> }>;
}

export interface PdfSearchProxyLike {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfSearchPageLike>;
}

export interface CachedPageText {
  rawText: string;
  searchLower: string;
  eolRawOffsets: number[];
  hasCaseExpansion: boolean;
}

export interface SearchMatch {
  matchIndex: number;
  pageIndex: number;
  pageNumber: number;
  rawStart: number;
  rawEnd: number;
}

export interface SearchCancelToken {
  cancelled: boolean;
}

export interface SearchRunResult {
  matches: SearchMatch[];
  isTruncated: boolean;
  cancelled: boolean;
}

interface OwnerHighlightBucket {
  matchRanges: Range[];
  activeRanges: Range[];
}

const EMPTY_CACHED_PAGE: CachedPageText = {
  rawText: '',
  searchLower: '',
  eolRawOffsets: [],
  hasCaseExpansion: false,
};

const WHITESPACE_CHAR = /\s/;
const ownerBuckets = new Map<symbol, OwnerHighlightBucket>();

export function isCssHighlightSupported(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    'highlights' in CSS &&
    typeof Highlight !== 'undefined'
  );
}

function syncGlobalHighlights(): void {
  if (!isCssHighlightSupported()) return;

  const matchHighlight = new Highlight();
  matchHighlight.priority = 0;
  const activeHighlight = new Highlight();
  activeHighlight.priority = 1;

  let matchCount = 0;
  let activeCount = 0;
  for (const bucket of ownerBuckets.values()) {
    for (const range of bucket.matchRanges) {
      matchHighlight.add(range);
      matchCount++;
    }
    for (const range of bucket.activeRanges) {
      activeHighlight.add(range);
      activeCount++;
    }
  }

  if (matchCount > 0) {
    CSS.highlights.set(MATCH_HIGHLIGHT_NAME, matchHighlight);
  } else {
    CSS.highlights.delete(MATCH_HIGHLIGHT_NAME);
  }

  if (activeCount > 0) {
    CSS.highlights.set(ACTIVE_HIGHLIGHT_NAME, activeHighlight);
  } else {
    CSS.highlights.delete(ACTIVE_HIGHLIGHT_NAME);
  }
}

export function syncSearchHighlights(
  ownerToken: symbol,
  matchRanges: Range[],
  activeRanges: Range[],
): void {
  if (matchRanges.length === 0 && activeRanges.length === 0) {
    clearSearchHighlights(ownerToken);
    return;
  }
  ownerBuckets.set(ownerToken, { matchRanges, activeRanges });
  syncGlobalHighlights();
}

export function clearSearchHighlights(ownerToken: symbol): void {
  if (ownerBuckets.delete(ownerToken)) {
    syncGlobalHighlights();
  }
}

export async function extractPageText(page: PdfSearchPageLike): Promise<CachedPageText> {
  const content = await page.getTextContent();
  const items: Array<{ str: string; hasEOL: boolean }> = [];

  for (const item of content.items) {
    if (
      item !== null &&
      typeof item === 'object' &&
      'str' in item &&
      typeof item.str === 'string' &&
      item.str.length > 0
    ) {
      const hasEOL = 'hasEOL' in item && item.hasEOL === true;
      items.push({ str: item.str, hasEOL });
    }
  }

  if (items.length === 0) {
    return EMPTY_CACHED_PAGE;
  }

  let rawText = '';
  let searchText = '';
  const eolRawOffsets: number[] = [];

  for (let i = 0; i < items.length; i++) {
    const current = items[i];
    rawText += current.str;
    searchText += current.str;

    if (current.hasEOL && i + 1 < items.length) {
      const next = items[i + 1];
      const lastChar = current.str[current.str.length - 1];
      const firstChar = next.str[0];
      if (!WHITESPACE_CHAR.test(lastChar) && !WHITESPACE_CHAR.test(firstChar)) {
        eolRawOffsets.push(rawText.length);
        searchText += ' ';
      }
    }
  }

  let searchLower = '';
  let hasCaseExpansion = false;
  for (let i = 0; i < searchText.length; ) {
    const cp = searchText.codePointAt(i);
    if (cp === undefined) break;
    const ch = String.fromCodePoint(cp);
    const lower = ch.toLowerCase();
    if (lower.length !== ch.length) {
      hasCaseExpansion = true;
    }
    searchLower += lower;
    i += ch.length;
  }

  return {
    rawText,
    searchLower,
    eolRawOffsets,
    hasCaseExpansion,
  };
}

export function mapSearchSpanToRaw(
  cached: CachedPageText,
  searchStart: number,
  searchEnd: number,
): { rawStart: number; rawEnd: number } {
  if (cached.eolRawOffsets.length === 0 && !cached.hasCaseExpansion) {
    return { rawStart: searchStart, rawEnd: searchEnd };
  }

  const { rawText, eolRawOffsets } = cached;
  let rawCursor = 0;
  let searchCursor = 0;
  let eolPtr = 0;
  let rawStart = -1;
  let rawEnd = -1;

  while (rawCursor < rawText.length) {
    if (eolPtr < eolRawOffsets.length && eolRawOffsets[eolPtr] === rawCursor) {
      if (rawStart === -1 && searchCursor >= searchStart) {
        rawStart = rawCursor;
      }
      searchCursor += 1;
      eolPtr += 1;
      if (rawEnd === -1 && searchCursor >= searchEnd) {
        rawEnd = rawCursor;
        break;
      }
    }

    const cp = rawText.codePointAt(rawCursor);
    if (cp === undefined) break;
    const ch = String.fromCodePoint(cp);
    const charLen = ch.length;
    const lowerLen = ch.toLowerCase().length;

    if (rawStart === -1 && searchCursor >= searchStart) {
      rawStart = rawCursor;
    }
    searchCursor += lowerLen;
    rawCursor += charLen;
    if (rawEnd === -1 && searchCursor >= searchEnd) {
      rawEnd = rawCursor;
      break;
    }
  }

  if (rawStart === -1) rawStart = rawText.length;
  if (rawEnd === -1) rawEnd = rawText.length;
  return { rawStart, rawEnd };
}

export async function searchDocumentLazy(
  pdf: PdfSearchProxyLike,
  pageTextCache: Map<number, CachedPageText>,
  query: string,
  token: SearchCancelToken,
  onProgress?: (matches: SearchMatch[], isTruncated: boolean) => void,
): Promise<SearchRunResult> {
  const matches: SearchMatch[] = [];
  let isTruncated = false;

  if (!query.trim() || pdf.numPages === 0) {
    return { matches, isTruncated: false, cancelled: false };
  }

  const needle = query.toLowerCase();
  const advanceStep = Math.max(1, needle.length);

  for (let startPage = 1; startPage <= pdf.numPages; startPage += SEARCH_BATCH_SIZE) {
    if (token.cancelled) {
      return { matches, isTruncated, cancelled: true };
    }

    const endPage = Math.min(pdf.numPages, startPage + SEARCH_BATCH_SIZE - 1);

    for (let pageNumber = startPage; pageNumber <= endPage; pageNumber++) {
      const pageIndex = pageNumber - 1;
      let cached = pageTextCache.get(pageIndex);

      if (!cached) {
        try {
          const page = await pdf.getPage(pageNumber);
          if (token.cancelled) {
            return { matches, isTruncated, cancelled: true };
          }
          cached = await extractPageText(page);
          if (token.cancelled) {
            return { matches, isTruncated, cancelled: true };
          }
          pageTextCache.set(pageIndex, cached);
        } catch {
          if (token.cancelled) {
            return { matches, isTruncated, cancelled: true };
          }
          cached = EMPTY_CACHED_PAGE;
          pageTextCache.set(pageIndex, cached);
        }
      }

      const haystack = cached.searchLower;
      let from = 0;
      while (from <= haystack.length - needle.length) {
        const idx = haystack.indexOf(needle, from);
        if (idx === -1) break;
        if (matches.length >= MAX_SEARCH_MATCHES) {
          isTruncated = true;
          break;
        }
        const { rawStart, rawEnd } = mapSearchSpanToRaw(cached, idx, idx + needle.length);
        matches.push({
          matchIndex: matches.length,
          pageIndex,
          pageNumber,
          rawStart,
          rawEnd,
        });
        from = idx + advanceStep;
      }

      if (isTruncated) break;
    }

    if (isTruncated) {
      onProgress?.(matches.slice(), true);
      break;
    }

    onProgress?.(matches.slice(), false);

    if (endPage < pdf.numPages) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (token.cancelled) {
        return { matches, isTruncated, cancelled: true };
      }
    }
  }

  return { matches, isTruncated, cancelled: token.cancelled };
}

export function buildRangesForPage(
  layer: HTMLElement,
  pageMatches: ReadonlyArray<SearchMatch>,
  activeMatchIndex: number,
): { matchRanges: Range[]; activeRanges: Range[] } {
  const matchRanges: Range[] = [];
  const activeRanges: Range[] = [];
  if (pageMatches.length === 0) {
    return { matchRanges, activeRanges };
  }

  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  const nodes: Array<{ node: Text; start: number; end: number; length: number }> = [];
  let cursor = 0;
  let current = walker.nextNode();

  while (current) {
    const textNode = current as Text;
    const length = textNode.nodeValue?.length ?? 0;
    if (length > 0) {
      nodes.push({ node: textNode, start: cursor, end: cursor + length, length });
      cursor += length;
    }
    current = walker.nextNode();
  }

  if (nodes.length === 0) {
    return { matchRanges, activeRanges };
  }

  let nodePtr = 0;
  for (const match of pageMatches) {
    if (match.rawStart >= cursor) break;
    const clampedEnd = Math.min(match.rawEnd, cursor);
    if (clampedEnd <= match.rawStart) continue;

    while (nodePtr < nodes.length && nodes[nodePtr].end <= match.rawStart) {
      nodePtr++;
    }

    const isActive = match.matchIndex === activeMatchIndex;
    for (let i = nodePtr; i < nodes.length && nodes[i].start < clampedEnd; i++) {
      const seg = nodes[i];
      const startOff = Math.max(0, match.rawStart - seg.start);
      const endOff = Math.min(seg.length, clampedEnd - seg.start);
      if (endOff > startOff) {
        const range = document.createRange();
        range.setStart(seg.node, startOff);
        range.setEnd(seg.node, endOff);
        if (isActive) {
          activeRanges.push(range);
        } else {
          matchRanges.push(range);
        }
      }
    }
  }

  return { matchRanges, activeRanges };
}

export function startMatchIndexNearPage(
  matches: ReadonlyArray<SearchMatch>,
  currentPage: number,
): number {
  if (matches.length === 0) return 0;
  const idx = matches.findIndex((match) => match.pageNumber >= currentPage);
  return idx >= 0 ? idx : 0;
}
