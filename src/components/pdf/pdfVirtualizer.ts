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
