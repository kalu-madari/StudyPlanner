export interface PageSize {
  width: number;
  height: number;
}

export interface VirtualLayout {
  topOffsets: number[];
  heights: number[];
  totalHeight: number;
}

export interface VisiblePageRange {
  startIndex: number;
  endIndex: number;
}

export interface ScrollAnchor {
  pageIndex: number;
  fraction: number;
  anchorRatio: number;
}

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4.0;
export const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;
const ZOOM_STEP_EPSILON = 0.005;

export function clampZoom(scale: number): number {
  if (!Number.isFinite(scale)) return 1;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale));
}

export function stepZoomIn(currentScale: number): number {
  const base = Number.isFinite(currentScale) ? currentScale : 1;
  const next = ZOOM_PRESETS.find((preset) => preset > base + ZOOM_STEP_EPSILON);
  return next ?? MAX_ZOOM;
}

export function stepZoomOut(currentScale: number): number {
  const base = Number.isFinite(currentScale) ? currentScale : 1;
  for (let i = ZOOM_PRESETS.length - 1; i >= 0; i--) {
    if (ZOOM_PRESETS[i] < base - ZOOM_STEP_EPSILON) {
      return ZOOM_PRESETS[i];
    }
  }
  return MIN_ZOOM;
}

export function getPageAtOffset(layout: VirtualLayout, offset: number): number {
  const count = layout.heights.length;
  if (count === 0 || offset <= 0) return 0;
  if (offset >= layout.totalHeight) return count - 1;

  let low = 0;
  let high = count - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const top = layout.topOffsets[mid];
    const bottom = top + layout.heights[mid];
    if (offset < top) {
      high = mid - 1;
    } else if (offset >= bottom) {
      low = mid + 1;
    } else {
      return mid;
    }
  }
  return Math.max(0, Math.min(count - 1, low));
}

export function getCurrentPageNumber(
  layout: VirtualLayout,
  scrollTop: number,
  viewportHeight: number,
  actualScrollHeight?: number,
): number {
  const count = layout.heights.length;
  if (count === 0) return 0;
  if (scrollTop <= 1) return 1;

  const safeViewportHeight = Math.max(0, viewportHeight);
  const effectiveTotal = Math.max(layout.totalHeight, actualScrollHeight ?? 0);
  const maxScrollTop = Math.max(0, effectiveTotal - safeViewportHeight);
  if (maxScrollTop > 0 && scrollTop >= maxScrollTop - 2) {
    return count;
  }

  return getPageAtOffset(layout, scrollTop + safeViewportHeight * 0.5) + 1;
}

export function captureScrollAnchor(
  layout: VirtualLayout,
  scrollTop: number,
  viewportHeight: number,
  anchorRatio = 0.5,
): ScrollAnchor | null {
  const count = layout.heights.length;
  if (count === 0) return null;

  if (scrollTop <= 1) {
    return { pageIndex: 0, fraction: 0, anchorRatio: 0 };
  }

  const safeViewportHeight = Math.max(0, viewportHeight);
  const maxScrollTop = Math.max(0, layout.totalHeight - safeViewportHeight);
  if (maxScrollTop > 0 && scrollTop >= maxScrollTop - 2) {
    return { pageIndex: count - 1, fraction: 1, anchorRatio: 1 };
  }

  const focalOffset = scrollTop + safeViewportHeight * anchorRatio;
  const pageIndex = getPageAtOffset(layout, focalOffset);
  const pageTop = layout.topOffsets[pageIndex];
  const pageHeight = Math.max(1, layout.heights[pageIndex]);
  const fraction = Math.max(0, Math.min(1, (focalOffset - pageTop) / pageHeight));
  return { pageIndex, fraction, anchorRatio };
}

export function restoreAnchorScrollTop(
  layout: VirtualLayout,
  anchor: ScrollAnchor,
  viewportHeight: number,
): number {
  const count = layout.heights.length;
  if (count === 0) return 0;

  const idx = Math.max(0, Math.min(count - 1, anchor.pageIndex));
  const safeViewportHeight = Math.max(0, viewportHeight);
  const focalOffset = layout.topOffsets[idx] + anchor.fraction * layout.heights[idx];
  const target = focalOffset - safeViewportHeight * anchor.anchorRatio;
  const maxScrollTop = Math.max(0, layout.totalHeight - safeViewportHeight);
  return Math.max(0, Math.min(maxScrollTop, Math.round(target)));
}

export function computeVirtualLayout(
  pageSizes: Array<PageSize | undefined>,
  numPages: number,
  defaultSize: PageSize,
  scale: number,
  gap: number,
): VirtualLayout {
  const topOffsets: number[] = new Array(numPages);
  const heights: number[] = new Array(numPages);
  let cursor = gap;

  for (let i = 0; i < numPages; i++) {
    const size = pageSizes[i] ?? defaultSize;
    const scaledHeight = Math.max(1, Math.floor(size.height * scale));
    topOffsets[i] = cursor;
    heights[i] = scaledHeight;
    cursor += scaledHeight + gap;
  }

  return {
    topOffsets,
    heights,
    totalHeight: numPages > 0 ? cursor : 0,
  };
}

export function getVisiblePageRange(
  layout: VirtualLayout,
  scrollTop: number,
  viewportHeight: number,
  overscan = 2,
): VisiblePageRange {
  const count = layout.heights.length;
  if (count === 0) {
    return { startIndex: 0, endIndex: -1 };
  }

  const viewTop = Math.max(0, scrollTop);
  const viewBottom = viewTop + Math.max(0, viewportHeight);

  // Binary search for first page whose bottom >= viewTop
  let low = 0;
  let high = count - 1;
  let firstVisible = 0;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const bottom = layout.topOffsets[mid] + layout.heights[mid];
    if (bottom >= viewTop) {
      firstVisible = mid;
      high = mid - 1;
    } else {
      low = mid + 1;
    }
  }

  // Binary search for last page whose top <= viewBottom
  low = firstVisible;
  high = count - 1;
  let lastVisible = firstVisible;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (layout.topOffsets[mid] <= viewBottom) {
      lastVisible = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return {
    startIndex: Math.max(0, firstVisible - overscan),
    endIndex: Math.min(count - 1, lastVisible + overscan),
  };
}
