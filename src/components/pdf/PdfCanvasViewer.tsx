import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Document, Page } from 'react-pdf';
import { AlertCircle, FileQuestion, Loader2, RotateCcw } from 'lucide-react';
import { useLatestRef } from '../../hooks/useLatestRef';
import { usePdfScrollController } from '../../hooks/usePdfScrollController';
import { PDF_DOCUMENT_OPTIONS } from './pdfWorker';
import { toPdfFileUrl } from './pdfFileUrl';
import {
  captureScrollAnchor,
  clampZoom,
  computeVirtualLayout,
  getCurrentPageNumber,
  getVisiblePageRange,
  restoreAnchorScrollTop,
  stepZoomIn,
  stepZoomOut,
  type PageSize,
  type ScrollAnchor,
  type VirtualLayout,
} from './pdfVirtualizer';
import PdfToolbar, { type PdfFitMode, type PdfToolbarHandle } from './PdfToolbar';
import PdfSearchBar from './PdfSearchBar';
import {
  buildRangesForPage,
  clearSearchHighlights,
  searchDocumentLazy,
  startMatchIndexNearPage,
  syncSearchHighlights,
  type CachedPageText,
  type PdfSearchProxyLike,
  type SearchCancelToken,
  type SearchMatch,
} from './pdfSearch';
import {
  loadPdfBookmarks,
  removePdfBookmark,
  renamePdfBookmark,
  savePdfBookmarks,
  togglePdfBookmark,
  type PdfBookmark,
} from './pdfBookmarks';
import { PdfViewerErrorBoundary } from './PdfViewerErrorBoundary';

export type { PdfFitMode };

const DEFAULT_PAGE_SIZE: PageSize = { width: 612, height: 792 };
const PAGE_GAP = 0;
const HORIZONTAL_PADDING = 0;
const OVERSCAN = 2;
const DIMENSION_BATCH_SIZE = 12;
const RESIZE_DEBOUNCE_MS = 100;
const SEARCH_DEBOUNCE_MS = 120;

interface PdfProxyLike {
  numPages: number;
  getPage: (pageNumber: number) => Promise<{
    getViewport: (params: { scale: number }) => { width: number; height: number };
    getTextContent: () => Promise<{ items: ReadonlyArray<unknown> }>;
  }>;
}

export interface PdfCanvasViewerHandle {
  scrollByStep: (deltaPx: number) => void;
  startContinuousScroll: (dir: -1 | 1) => void;
  stopContinuousScroll: (dir?: -1 | 1) => void;
  pageBy: (dir: -1 | 1) => void;
  scrollToTop: () => void;
  scrollToBottom: () => void;
  stopAllScrolling: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setZoom: (scale: number) => void;
  setFitMode: (mode: 'width' | 'page') => void;
  resetZoom: () => void;
  scrollToPage: (pageNumber: number) => void;
  cancelPageJump: () => boolean;
  closeToolbarMenus: () => boolean;
  openSearch: () => void;
  closeSearch: () => boolean;
  isSearchOpen: () => boolean;
  toggleCurrentPageBookmark: () => void;
}

export interface PdfCanvasViewerProps {
  pdfUrl: string;
  fileName?: string;
  preferredFitMode?: 'width' | 'page';
  initialFitMode?: 'width' | 'page';
}

const PdfCanvasViewer = forwardRef<PdfCanvasViewerHandle, PdfCanvasViewerProps>(
  function PdfCanvasViewer(
    { pdfUrl, fileName, preferredFitMode, initialFitMode },
    ref,
  ) {
  const resolvedPreferredFit = preferredFitMode ?? initialFitMode ?? 'width';
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<PdfToolbarHandle | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [visibleRange, setVisibleRange] = useState<{ startIndex: number; endIndex: number }>({
    startIndex: 0,
    endIndex: -1,
  });
  const [numPages, setNumPages] = useState(0);
  const [defaultSize, setDefaultSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);
  const [pageSizes, setPageSizes] = useState<Array<PageSize | undefined>>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);
  const [fitMode, setFitModeState] = useState<PdfFitMode>(resolvedPreferredFit);
  const [manualScale, setManualScale] = useState(1);
  const [currentPage, setCurrentPage] = useState(0);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchFocusTick, setSearchFocusTick] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<SearchMatch[]>([]);
  const [activeMatchIndex, setActiveMatchIndex] = useState(-1);
  const [bookmarks, setBookmarks] = useState<PdfBookmark[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isSearchTruncated, setIsSearchTruncated] = useState(false);

  const ownerTokenRef = useRef<symbol>(Symbol('pdf-search'));
  const pdfProxyRef = useRef<PdfSearchProxyLike | null>(null);
  const pageTextCacheRef = useRef<Map<number, CachedPageText>>(new Map());
  const searchTokenRef = useRef<SearchCancelToken>({ cancelled: false });
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const appliedQueryRef = useRef('');
  const renderedTextLayersRef = useRef<Map<number, { el: HTMLElement; scale: number }>>(new Map());
  const pageSlotRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const textLayerCallbacksRef = useRef<Map<number, () => void>>(new Map());
  const pendingMatchJumpRef = useRef<SearchMatch | null>(null);

  const cancellationRef = useRef<{ cancelled: boolean }>({ cancelled: false });
  const lastScrollTopRef = useRef(0);
  const wasHiddenRef = useRef(false);
  const restoreFrameRef = useRef<number | null>(null);
  const containerSizeRef = useLatestRef(containerSize);
  const layoutRef = useRef<VirtualLayout>({ topOffsets: [], heights: [], totalHeight: 0 });
  const lastAnchorRef = useRef<ScrollAnchor | null>(null);
  const pendingAnchorRef = useRef<ScrollAnchor | null>(null);
  const committedLayoutRef = useRef<VirtualLayout | null>(null);
  const committedScaleRef = useRef(1);
  const isRestoringAnchorRef = useRef(false);
  const hasUserOverriddenZoomRef = useRef(false);
  const fitModeRef = useLatestRef(fitMode);
  const resolvedPreferredFitRef = useLatestRef(resolvedPreferredFit);
  const isSearchOpenRef = useLatestRef(isSearchOpen);
  const searchQueryRef = useLatestRef(searchQuery);
  const searchMatchesRef = useLatestRef(searchMatches);
  const activeMatchIndexRef = useLatestRef(activeMatchIndex);
  const currentPageRef = useLatestRef(currentPage);
  const visibleRangeRef = useLatestRef(visibleRange);
  const numPagesRef = useLatestRef(numPages);

  const encodedUrl = useMemo(() => toPdfFileUrl(pdfUrl), [pdfUrl]);
  const fileProp = useMemo(() => (encodedUrl ? { url: encodedUrl } : null), [encodedUrl]);

  // Load persisted bookmarks per document URL (independent of retryKey)
  useEffect(() => {
    setBookmarks(loadPdfBookmarks(encodedUrl));
  }, [encodedUrl]);

  const handleToggleBookmark = useCallback(
    (page: number, label = '') => {
      setBookmarks((prev) => {
        const next = togglePdfBookmark(prev, page, label);
        savePdfBookmarks(encodedUrl, next);
        return next;
      });
    },
    [encodedUrl],
  );

  const handleRemoveBookmark = useCallback(
    (page: number) => {
      setBookmarks((prev) => {
        const next = removePdfBookmark(prev, page);
        savePdfBookmarks(encodedUrl, next);
        return next;
      });
    },
    [encodedUrl],
  );

  const handleRenameBookmark = useCallback(
    (page: number, label: string) => {
      setBookmarks((prev) => {
        const next = renamePdfBookmark(prev, page, label);
        savePdfBookmarks(encodedUrl, next);
        return next;
      });
    },
    [encodedUrl],
  );

  const toggleCurrentPageBookmark = useCallback(() => {
    const page = currentPageRef.current;
    if (page < 1) return;
    handleToggleBookmark(page);
  }, [currentPageRef, handleToggleBookmark]);

  // Track scroll container size via debounced ResizeObserver while preserving
  // instant hidden -> visible restores (f5580f0) and immediate initial sizing.
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const clearDebounce = () => {
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
    };

    const scheduleRestoreFrame = () => {
      if (restoreFrameRef.current !== null) cancelAnimationFrame(restoreFrameRef.current);
      restoreFrameRef.current = requestAnimationFrame(() => {
        restoreFrameRef.current = null;
        const target = scrollContainerRef.current;
        if (target && target.clientHeight > 0) {
          target.scrollTop = lastScrollTopRef.current;
        }
      });
    };

    const handleResize = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;

      // Case 1: Hidden (e.g. minimized popup with display: none)
      if (width === 0 || height === 0) {
        clearDebounce();
        wasHiddenRef.current = true;
        return;
      }

      const prev = containerSizeRef.current;

      // Case 2: Hidden -> Visible restore (bypass debounce for instant restore)
      if (wasHiddenRef.current) {
        clearDebounce();
        wasHiddenRef.current = false;
        el.scrollTop = lastScrollTopRef.current;
        scheduleRestoreFrame();
        if (width !== prev.width || height !== prev.height) {
          setContainerSize({ width, height });
        }
        return;
      }

      // Case 3: First valid measurement on mount (bypass debounce)
      if (prev.width === 0 || prev.height === 0) {
        clearDebounce();
        setContainerSize({ width, height });
        return;
      }

      // Case 4: Live resize while visible (ignore sub-2px noise, debounce 100ms)
      if (Math.abs(width - prev.width) < 2 && Math.abs(height - prev.height) < 2) {
        return;
      }

      if (pendingAnchorRef.current === null && layoutRef.current.heights.length > 0) {
        pendingAnchorRef.current = captureScrollAnchor(
          layoutRef.current,
          el.scrollTop,
          prev.height,
        );
      }

      clearDebounce();
      debounceTimer = setTimeout(() => {
        debounceTimer = null;
        const node = scrollContainerRef.current;
        if (!node) return;
        const nextWidth = node.clientWidth;
        const nextHeight = node.clientHeight;
        if (nextWidth === 0 || nextHeight === 0) return;

        const current = containerSizeRef.current;
        if (nextWidth !== current.width || nextHeight !== current.height) {
          setContainerSize({ width: nextWidth, height: nextHeight });
        } else {
          pendingAnchorRef.current = null;
        }
      }, RESIZE_DEBOUNCE_MS);
    };

    handleResize();
    const observer = new ResizeObserver(handleResize);
    observer.observe(el);
    return () => {
      clearDebounce();
      if (restoreFrameRef.current !== null) {
        cancelAnimationFrame(restoreFrameRef.current);
        restoreFrameRef.current = null;
      }
      observer.disconnect();
    };
  }, [containerSizeRef]);

  const handleDocumentLoadSuccess = useCallback((pdf: PdfProxyLike) => {
    const token = cancellationRef.current;
    pdfProxyRef.current = pdf;
    const total = pdf.numPages;
    setNumPages(total);
    setLoadError(null);
    setIsLoaded(true);

    if (total === 0) return;

    const sizes: Array<PageSize | undefined> = new Array(total);

    const loadDimensions = async () => {
      try {
        const firstPage = await pdf.getPage(1);
        if (token.cancelled) return;
        const firstViewport = firstPage.getViewport({ scale: 1 });
        const firstSize: PageSize = {
          width: firstViewport.width,
          height: firstViewport.height,
        };
        sizes[0] = firstSize;
        setDefaultSize(firstSize);
        setPageSizes([...sizes]);

        for (let start = 2; start <= total; start += DIMENSION_BATCH_SIZE) {
          if (token.cancelled) return;
          const end = Math.min(total, start + DIMENSION_BATCH_SIZE - 1);
          const batchPromises: Array<Promise<void>> = [];

          for (let pageNumber = start; pageNumber <= end; pageNumber++) {
            batchPromises.push(
              pdf
                .getPage(pageNumber)
                .then((page) => {
                  const vp = page.getViewport({ scale: 1 });
                  sizes[pageNumber - 1] = { width: vp.width, height: vp.height };
                })
                .catch(() => {
                  // Keep fallback defaultSize for any individual page that fails metadata fetch
                }),
            );
          }

          await Promise.all(batchPromises);
          if (token.cancelled) return;
          setPageSizes([...sizes]);
        }
      } catch {
        // Fallback defaultSize remains active
      }
    };

    void loadDimensions();
  }, []);

  const handleDocumentLoadError = useCallback((error: Error) => {
    pdfProxyRef.current = null;
    const message = error?.message || 'Failed to load PDF document.';
    setLoadError(message);
    setIsLoaded(false);
  }, []);

  const handleRetry = useCallback(() => {
    setRetryKey((k) => k + 1);
  }, []);

  const effectiveScale = useMemo(() => {
    if (containerSize.width <= 0 || containerSize.height <= 0) {
      return fitMode === 'manual' ? clampZoom(manualScale) : 1;
    }
    if (fitMode === 'manual') {
      return clampZoom(manualScale);
    }

    const availableWidth = Math.max(1, containerSize.width - HORIZONTAL_PADDING * 2);
    const availableHeight = Math.max(1, containerSize.height - PAGE_GAP * 2);
    const widthScale = availableWidth / Math.max(1, defaultSize.width);

    if (fitMode === 'page') {
      const heightScale = availableHeight / Math.max(1, defaultSize.height);
      return clampZoom(Math.min(widthScale, heightScale));
    }

    return clampZoom(widthScale);
  }, [
    containerSize.width,
    containerSize.height,
    defaultSize.width,
    defaultSize.height,
    fitMode,
    manualScale,
  ]);
  const effectiveScaleRef = useLatestRef(effectiveScale);

  const layout = useMemo(() => {
    return computeVirtualLayout(pageSizes, numPages, defaultSize, effectiveScale, PAGE_GAP);
  }, [pageSizes, numPages, defaultSize, effectiveScale]);
  layoutRef.current = layout;

  const maxScaledPageWidth = useMemo(() => {
    let maxWidth = defaultSize.width;
    for (let i = 0; i < numPages; i++) {
      const w = pageSizes[i]?.width;
      if (w && w > maxWidth) maxWidth = w;
    }
    return Math.floor(maxWidth * effectiveScale);
  }, [pageSizes, numPages, defaultSize.width, effectiveScale]);

  const applyRangeAndPage = useCallback(
    (
      targetLayout: VirtualLayout,
      scrollTop: number,
      viewportHeight: number,
      scrollHeight?: number,
    ) => {
      const next = getVisiblePageRange(targetLayout, scrollTop, viewportHeight, OVERSCAN);
      setVisibleRange((prev) =>
        prev.startIndex === next.startIndex && prev.endIndex === next.endIndex ? prev : next,
      );
      const nextPage = getCurrentPageNumber(targetLayout, scrollTop, viewportHeight, scrollHeight);
      setCurrentPage((prev) => (prev === nextPage ? prev : nextPage));
    },
    [],
  );

  const captureCurrentAnchor = useCallback((): ScrollAnchor | null => {
    const el = scrollContainerRef.current;
    if (!el || el.clientWidth === 0 || el.clientHeight === 0) return null;
    const viewportHeight = el.clientHeight || containerSizeRef.current.height;
    return captureScrollAnchor(layoutRef.current, el.scrollTop, viewportHeight);
  }, [containerSizeRef]);

  const syncVisibleRange = useCallback(() => {
    const el = scrollContainerRef.current;
    if (el && (el.clientWidth === 0 || el.clientHeight === 0)) return;
    const currentScrollTop = el ? el.scrollTop : 0;
    const viewportHeight = el ? el.clientHeight : containerSize.height;
    if (el) {
      lastScrollTopRef.current = currentScrollTop;
    }
    applyRangeAndPage(
      layout,
      currentScrollTop,
      viewportHeight,
      el ? el.scrollHeight : undefined,
    );
    if (
      !isRestoringAnchorRef.current &&
      committedLayoutRef.current === layout &&
      layout.heights.length > 0
    ) {
      lastAnchorRef.current = captureScrollAnchor(layout, currentScrollTop, viewportHeight);
    }
  }, [applyRangeAndPage, layout, containerSize.height]);

  const {
    scrollByStep: rawScrollByStep,
    startContinuousScroll: rawStartContinuousScroll,
    stopContinuousScroll,
    pageBy: rawPageBy,
    scrollToTop: rawScrollToTop,
    scrollToBottom: rawScrollToBottom,
    stopAllScrolling,
  } = usePdfScrollController(scrollContainerRef, syncVisibleRange);

  const scrollByStep = useCallback(
    (deltaPx: number) => {
      pendingMatchJumpRef.current = null;
      rawScrollByStep(deltaPx);
    },
    [rawScrollByStep],
  );

  const startContinuousScroll = useCallback(
    (dir: -1 | 1) => {
      pendingMatchJumpRef.current = null;
      rawStartContinuousScroll(dir);
    },
    [rawStartContinuousScroll],
  );

  const pageBy = useCallback(
    (dir: -1 | 1) => {
      pendingMatchJumpRef.current = null;
      rawPageBy(dir);
    },
    [rawPageBy],
  );

  const scrollToTop = useCallback(() => {
    pendingMatchJumpRef.current = null;
    rawScrollToTop();
  }, [rawScrollToTop]);

  const scrollToBottom = useCallback(() => {
    pendingMatchJumpRef.current = null;
    rawScrollToBottom();
  }, [rawScrollToBottom]);

  // Cancel any pending Phase B match scroll when the user manually wheels or drags the scrollbar
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const handleWheel = () => {
      pendingMatchJumpRef.current = null;
    };
    const handlePointerDown = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const onVerticalScrollbar = e.clientX >= rect.left + el.clientLeft + el.clientWidth;
      if (onVerticalScrollbar) {
        pendingMatchJumpRef.current = null;
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: true });
    el.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  const zoomIn = useCallback(() => {
    pendingMatchJumpRef.current = null;
    const nextScale = stepZoomIn(effectiveScaleRef.current);
    if (fitModeRef.current === 'manual' && Math.abs(nextScale - effectiveScaleRef.current) < 1e-6) {
      return;
    }
    stopAllScrolling();
    if (Math.abs(nextScale - effectiveScaleRef.current) >= 1e-6) {
      pendingAnchorRef.current = captureCurrentAnchor();
    }
    hasUserOverriddenZoomRef.current = true;
    setManualScale(nextScale);
    setFitModeState('manual');
  }, [captureCurrentAnchor, effectiveScaleRef, fitModeRef, stopAllScrolling]);

  const zoomOut = useCallback(() => {
    pendingMatchJumpRef.current = null;
    const nextScale = stepZoomOut(effectiveScaleRef.current);
    if (fitModeRef.current === 'manual' && Math.abs(nextScale - effectiveScaleRef.current) < 1e-6) {
      return;
    }
    stopAllScrolling();
    if (Math.abs(nextScale - effectiveScaleRef.current) >= 1e-6) {
      pendingAnchorRef.current = captureCurrentAnchor();
    }
    hasUserOverriddenZoomRef.current = true;
    setManualScale(nextScale);
    setFitModeState('manual');
  }, [captureCurrentAnchor, effectiveScaleRef, fitModeRef, stopAllScrolling]);

  const setZoom = useCallback(
    (scale: number) => {
      pendingMatchJumpRef.current = null;
      const nextScale = clampZoom(scale);
      hasUserOverriddenZoomRef.current = true;
      if (fitModeRef.current === 'manual' && Math.abs(nextScale - effectiveScaleRef.current) < 1e-6) {
        return;
      }
      stopAllScrolling();
      if (Math.abs(nextScale - effectiveScaleRef.current) >= 1e-6) {
        pendingAnchorRef.current = captureCurrentAnchor();
      }
      setManualScale(nextScale);
      setFitModeState('manual');
    },
    [captureCurrentAnchor, effectiveScaleRef, fitModeRef, stopAllScrolling],
  );

  const setFitMode = useCallback(
    (mode: 'width' | 'page') => {
      pendingMatchJumpRef.current = null;
      hasUserOverriddenZoomRef.current = true;
      if (fitModeRef.current === mode) return;
      stopAllScrolling();
      pendingAnchorRef.current = captureCurrentAnchor();
      setFitModeState(mode);
    },
    [captureCurrentAnchor, fitModeRef, stopAllScrolling],
  );

  const resetZoom = useCallback(() => {
    pendingMatchJumpRef.current = null;
    hasUserOverriddenZoomRef.current = false;
    const nextMode = resolvedPreferredFitRef.current;
    if (fitModeRef.current === nextMode) {
      setManualScale(1);
      return;
    }
    stopAllScrolling();
    pendingAnchorRef.current = captureCurrentAnchor();
    setManualScale(1);
    setFitModeState(nextMode);
  }, [captureCurrentAnchor, fitModeRef, resolvedPreferredFitRef, stopAllScrolling]);

  const scrollToPage = useCallback(
    (pageNumber: number) => {
      pendingMatchJumpRef.current = null;
      const el = scrollContainerRef.current;
      if (!el || numPages === 0 || layout.heights.length === 0 || !Number.isFinite(pageNumber)) {
        return;
      }
      const clamped = Math.max(1, Math.min(numPages, Math.floor(pageNumber)));
      if (restoreFrameRef.current !== null) {
        cancelAnimationFrame(restoreFrameRef.current);
        restoreFrameRef.current = null;
      }
      stopAllScrolling();
      const maxScrollTop = Math.max(0, layout.totalHeight - el.clientHeight);
      const targetTop = Math.max(0, Math.min(maxScrollTop, layout.topOffsets[clamped - 1] ?? 0));
      el.scrollTop = targetTop;
      lastScrollTopRef.current = targetTop;
      lastAnchorRef.current = { pageIndex: clamped - 1, fraction: 0, anchorRatio: 0 };
      pendingAnchorRef.current = null;
      committedLayoutRef.current = layout;
      committedScaleRef.current = effectiveScale;
      const nextRange = getVisiblePageRange(layout, targetTop, el.clientHeight, OVERSCAN);
      setVisibleRange((prev) =>
        prev.startIndex === nextRange.startIndex && prev.endIndex === nextRange.endIndex
          ? prev
          : nextRange,
      );
      setCurrentPage(clamped);
    },
    [effectiveScale, layout, numPages, stopAllScrolling],
  );

  const cancelActiveSearch = useCallback(() => {
    if (searchDebounceRef.current !== null) {
      clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = null;
    }
    searchTokenRef.current.cancelled = true;
    searchTokenRef.current = { cancelled: false };
    setIsSearching(false);
  }, []);

  const resetSearchState = useCallback(() => {
    cancelActiveSearch();
    pendingMatchJumpRef.current = null;
    appliedQueryRef.current = '';
    searchQueryRef.current = '';
    searchMatchesRef.current = [];
    activeMatchIndexRef.current = -1;
    setSearchQuery('');
    setSearchMatches([]);
    setActiveMatchIndex(-1);
    setIsSearchTruncated(false);
    clearSearchHighlights(ownerTokenRef.current);
  }, [activeMatchIndexRef, cancelActiveSearch, searchMatchesRef, searchQueryRef]);

  const syncHighlightsNow = useCallback(
    (matchesArg?: ReadonlyArray<SearchMatch>, activeIdxArg?: number): Range[] => {
      const matches = matchesArg ?? searchMatchesRef.current;
      const activeIdx = activeIdxArg ?? activeMatchIndexRef.current;
      if (!isSearchOpenRef.current || matches.length === 0) {
        clearSearchHighlights(ownerTokenRef.current);
        return [];
      }

      const currentScale = effectiveScaleRef.current;
      const matchesByPage = new Map<number, SearchMatch[]>();

      for (const match of matches) {
        const entry = renderedTextLayersRef.current.get(match.pageIndex);
        if (!entry || !entry.el.isConnected || entry.scale !== currentScale) {
          continue;
        }
        let list = matchesByPage.get(match.pageIndex);
        if (!list) {
          list = [];
          matchesByPage.set(match.pageIndex, list);
        }
        list.push(match);
      }

      const allMatchRanges: Range[] = [];
      const allActiveRanges: Range[] = [];

      for (const [pageIndex, pageMatches] of matchesByPage.entries()) {
        const entry = renderedTextLayersRef.current.get(pageIndex);
        if (!entry || !entry.el.isConnected || entry.scale !== currentScale) {
          continue;
        }
        const { matchRanges, activeRanges } = buildRangesForPage(
          entry.el,
          pageMatches,
          activeIdx,
        );
        for (const range of matchRanges) allMatchRanges.push(range);
        for (const range of activeRanges) allActiveRanges.push(range);
      }

      syncSearchHighlights(ownerTokenRef.current, allMatchRanges, allActiveRanges);
      return allActiveRanges;
    },
    [activeMatchIndexRef, effectiveScaleRef, isSearchOpenRef, searchMatchesRef],
  );

  const scrollMatchIntoView = useCallback(
    (_match: SearchMatch, activeRanges: Range[]): boolean => {
      const el = scrollContainerRef.current;
      if (!el || el.clientHeight === 0 || activeRanges.length === 0) {
        return false;
      }

      const matchRect = activeRanges[0].getBoundingClientRect();
      const containerRect = el.getBoundingClientRect();
      let didScroll = false;

      const bandTop = containerRect.top + 52;
      const bandBottom = containerRect.bottom - 24;
      if (matchRect.top < bandTop || matchRect.bottom > bandBottom) {
        const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
        const targetTop = Math.max(
          0,
          Math.min(
            maxScrollTop,
            el.scrollTop + (matchRect.top - containerRect.top) - el.clientHeight * 0.36,
          ),
        );
        el.scrollTop = targetTop;
        lastScrollTopRef.current = targetTop;
        didScroll = true;
      }

      if (matchRect.left < containerRect.left + 24 || matchRect.right > containerRect.right - 24) {
        const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
        const targetLeft = Math.max(
          0,
          Math.min(
            maxScrollLeft,
            el.scrollLeft +
              (matchRect.left - containerRect.left) -
              el.clientWidth * 0.5 +
              matchRect.width * 0.5,
          ),
        );
        el.scrollLeft = targetLeft;
        didScroll = true;
      }

      if (didScroll && layoutRef.current.heights.length > 0) {
        lastAnchorRef.current = captureScrollAnchor(
          layoutRef.current,
          el.scrollTop,
          el.clientHeight,
        );
        syncVisibleRange();
      }

      return true;
    },
    [syncVisibleRange],
  );

  const jumpToMatch = useCallback(
    (
      match: SearchMatch,
      matchesArg?: ReadonlyArray<SearchMatch>,
      activeIdxArg?: number,
    ) => {
      const el = scrollContainerRef.current;
      if (!el || numPagesRef.current === 0 || layoutRef.current.heights.length === 0) {
        return;
      }

      stopAllScrolling();
      if (restoreFrameRef.current !== null) {
        cancelAnimationFrame(restoreFrameRef.current);
        restoreFrameRef.current = null;
      }

      const currentScale = effectiveScaleRef.current;
      const entry = renderedTextLayersRef.current.get(match.pageIndex);
      if (entry && entry.el.isConnected && entry.scale === currentScale) {
        pendingMatchJumpRef.current = null;
        const activeRanges = syncHighlightsNow(matchesArg, activeIdxArg);
        scrollMatchIntoView(match, activeRanges);
        return;
      }

      // Phase A: jump to unmounted/stale virtualized page so it mounts and renders its text layer
      pendingMatchJumpRef.current = match;
      const maxScrollTop = Math.max(0, layoutRef.current.totalHeight - el.clientHeight);
      const targetTop = Math.max(
        0,
        Math.min(maxScrollTop, layoutRef.current.topOffsets[match.pageIndex] ?? 0),
      );
      el.scrollTop = targetTop;
      lastScrollTopRef.current = targetTop;
      lastAnchorRef.current = { pageIndex: match.pageIndex, fraction: 0, anchorRatio: 0 };
      pendingAnchorRef.current = null;
      applyRangeAndPage(layoutRef.current, targetTop, el.clientHeight, el.scrollHeight);
    },
    [
      applyRangeAndPage,
      effectiveScaleRef,
      numPagesRef,
      scrollMatchIntoView,
      stopAllScrolling,
      syncHighlightsNow,
    ],
  );

  const handleTextLayerRendered = useCallback(
    (pageIndex: number) => {
      const slotEl = pageSlotRefs.current.get(pageIndex);
      const layerEl = slotEl?.querySelector<HTMLElement>('.react-pdf__Page__textContent');
      if (!layerEl) return;

      renderedTextLayersRef.current.set(pageIndex, {
        el: layerEl,
        scale: effectiveScaleRef.current,
      });

      const activeRanges = syncHighlightsNow();
      const pending = pendingMatchJumpRef.current;
      if (
        pending &&
        pending.pageIndex === pageIndex &&
        pending.matchIndex === activeMatchIndexRef.current
      ) {
        pendingMatchJumpRef.current = null;
        if (activeRanges.length > 0) {
          scrollMatchIntoView(pending, activeRanges);
        }
      }
    },
    [activeMatchIndexRef, effectiveScaleRef, scrollMatchIntoView, syncHighlightsNow],
  );
  const handleTextLayerRenderedRef = useLatestRef(handleTextLayerRendered);

  const getTextLayerSuccessCallback = useCallback(
    (pageIndex: number) => {
      let cb = textLayerCallbacksRef.current.get(pageIndex);
      if (!cb) {
        cb = () => {
          handleTextLayerRenderedRef.current(pageIndex);
        };
        textLayerCallbacksRef.current.set(pageIndex, cb);
      }
      return cb;
    },
    [handleTextLayerRenderedRef],
  );

  const executeSearch = useCallback(
    (rawQuery: string, autoJump: boolean) => {
      cancelActiveSearch();
      pendingMatchJumpRef.current = null;
      appliedQueryRef.current = rawQuery;

      if (!rawQuery.trim() || !pdfProxyRef.current) {
        searchMatchesRef.current = [];
        activeMatchIndexRef.current = -1;
        setSearchMatches([]);
        setActiveMatchIndex(-1);
        setIsSearchTruncated(false);
        setIsSearching(false);
        clearSearchHighlights(ownerTokenRef.current);
        return;
      }

      const token: SearchCancelToken = { cancelled: false };
      searchTokenRef.current = token;
      activeMatchIndexRef.current = -1;
      setActiveMatchIndex(-1);
      setIsSearching(true);
      setIsSearchTruncated(false);

      const pdf = pdfProxyRef.current;
      void searchDocumentLazy(
        pdf,
        pageTextCacheRef.current,
        rawQuery,
        token,
        (partialMatches, truncated) => {
          if (token.cancelled) return;
          searchMatchesRef.current = partialMatches;
          setSearchMatches(partialMatches);
          setIsSearchTruncated(truncated);
        },
      ).then((result) => {
        if (result.cancelled || token.cancelled) return;
        const startIdx =
          result.matches.length > 0
            ? startMatchIndexNearPage(result.matches, Math.max(1, currentPageRef.current))
            : -1;
        searchMatchesRef.current = result.matches;
        activeMatchIndexRef.current = startIdx;
        setSearchMatches(result.matches);
        setIsSearchTruncated(result.isTruncated);
        setIsSearching(false);
        setActiveMatchIndex(startIdx);
        syncHighlightsNow(result.matches, startIdx);
        if (autoJump && startIdx >= 0) {
          jumpToMatch(result.matches[startIdx], result.matches, startIdx);
        }
      });
    },
    [
      activeMatchIndexRef,
      cancelActiveSearch,
      currentPageRef,
      jumpToMatch,
      searchMatchesRef,
      syncHighlightsNow,
    ],
  );

  const handleSearchQueryChange = useCallback(
    (nextQuery: string) => {
      searchQueryRef.current = nextQuery;
      setSearchQuery(nextQuery);
      if (searchDebounceRef.current !== null) {
        clearTimeout(searchDebounceRef.current);
        searchDebounceRef.current = null;
      }
      if (!nextQuery.trim()) {
        executeSearch(nextQuery, false);
        return;
      }
      searchDebounceRef.current = setTimeout(() => {
        searchDebounceRef.current = null;
        executeSearch(nextQuery, true);
      }, SEARCH_DEBOUNCE_MS);
    },
    [executeSearch, searchQueryRef],
  );

  const stepMatch = useCallback(
    (step: 1 | -1) => {
      if (searchQueryRef.current !== appliedQueryRef.current) {
        executeSearch(searchQueryRef.current, true);
        return;
      }
      const matches = searchMatchesRef.current;
      if (matches.length === 0) return;
      const currentIdx = activeMatchIndexRef.current >= 0 ? activeMatchIndexRef.current : 0;
      const nextIdx = (currentIdx + step + matches.length) % matches.length;
      activeMatchIndexRef.current = nextIdx;
      setActiveMatchIndex(nextIdx);
      syncHighlightsNow(matches, nextIdx);
      jumpToMatch(matches[nextIdx], matches, nextIdx);
    },
    [
      activeMatchIndexRef,
      executeSearch,
      jumpToMatch,
      searchMatchesRef,
      searchQueryRef,
      syncHighlightsNow,
    ],
  );

  const handleNextMatch = useCallback(() => stepMatch(1), [stepMatch]);
  const handlePrevMatch = useCallback(() => stepMatch(-1), [stepMatch]);

  const openSearch = useCallback(() => {
    toolbarRef.current?.closeZoomMenu();
    toolbarRef.current?.closeBookmarksMenu();
    toolbarRef.current?.cancelPageJump();
    isSearchOpenRef.current = true;
    setIsSearchOpen(true);
    setSearchFocusTick((tick) => tick + 1);
  }, [isSearchOpenRef]);

  const closeSearch = useCallback(() => {
    if (!isSearchOpenRef.current) return false;
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLElement &&
      activeEl.closest('[data-pdf-search-bar="true"]') !== null
    ) {
      activeEl.blur();
    }
    resetSearchState();
    isSearchOpenRef.current = false;
    setIsSearchOpen(false);
    return true;
  }, [isSearchOpenRef, resetSearchState]);

  const checkIsSearchOpen = useCallback(() => isSearchOpenRef.current, [isSearchOpenRef]);

  const toggleSearch = useCallback(() => {
    if (isSearchOpenRef.current) {
      closeSearch();
    } else {
      openSearch();
    }
  }, [closeSearch, isSearchOpenRef, openSearch]);

  // Prune off-screen or stale-scale text layers and keep CSS highlights synced
  useEffect(() => {
    const { startIndex, endIndex } = visibleRangeRef.current;
    for (const [pageIndex, entry] of Array.from(renderedTextLayersRef.current.entries())) {
      if (
        pageIndex < startIndex ||
        pageIndex > endIndex ||
        entry.scale !== effectiveScale ||
        !entry.el.isConnected
      ) {
        renderedTextLayersRef.current.delete(pageIndex);
      }
    }
    syncHighlightsNow();
  }, [
    searchMatches,
    activeMatchIndex,
    visibleRange,
    effectiveScale,
    isSearchOpen,
    syncHighlightsNow,
    visibleRangeRef,
  ]);

  const cancelPageJump = useCallback(() => {
    return toolbarRef.current?.cancelPageJump() ?? false;
  }, []);

  const closeToolbarMenus = useCallback(() => {
    const closedZoom = toolbarRef.current?.closeZoomMenu() ?? false;
    const closedBookmarks = toolbarRef.current?.closeBookmarksMenu() ?? false;
    return closedZoom || closedBookmarks;
  }, []);

  // Track layout-driven preferred fit mode until the user explicitly overrides zoom/fit
  useEffect(() => {
    if (!hasUserOverriddenZoomRef.current && fitModeRef.current !== resolvedPreferredFit) {
      stopAllScrolling();
      pendingAnchorRef.current = captureCurrentAnchor();
      setFitModeState(resolvedPreferredFit);
    }
  }, [captureCurrentAnchor, resolvedPreferredFit, fitModeRef, stopAllScrolling]);

  // Restore reading focal point before paint across zoom/fit/resize commits
  // and keep mixed-size background metadata batches from shifting scroll position.
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || el.clientWidth === 0 || el.clientHeight === 0) return;

    const viewportHeight = el.clientHeight;
    const scrollHeight = el.scrollHeight;

    if (layout.heights.length === 0) {
      committedLayoutRef.current = layout;
      pendingAnchorRef.current = null;
      return;
    }

    if (committedLayoutRef.current === null || committedLayoutRef.current.heights.length === 0) {
      committedLayoutRef.current = layout;
      committedScaleRef.current = effectiveScale;
      applyRangeAndPage(layout, el.scrollTop, viewportHeight, scrollHeight);
      lastAnchorRef.current = captureScrollAnchor(layout, el.scrollTop, viewportHeight);
      return;
    }

    const scaleChanged = committedScaleRef.current !== effectiveScale;
    const hasPendingAnchor = pendingAnchorRef.current !== null;

    if (hasPendingAnchor || scaleChanged) {
      // Cancel any delayed hidden -> visible rAF restore so re-anchoring after a
      // resize-while-minimized is never overwritten by the older restore callback.
      if (restoreFrameRef.current !== null) {
        cancelAnimationFrame(restoreFrameRef.current);
        restoreFrameRef.current = null;
      }
      stopAllScrolling();
      const anchor = pendingAnchorRef.current ?? lastAnchorRef.current;
      pendingAnchorRef.current = null;
      committedLayoutRef.current = layout;
      committedScaleRef.current = effectiveScale;

      if (anchor) {
        const targetTop = restoreAnchorScrollTop(layout, anchor, viewportHeight);
        isRestoringAnchorRef.current = true;
        el.scrollTop = targetTop;
        lastScrollTopRef.current = targetTop;
        applyRangeAndPage(layout, targetTop, viewportHeight, scrollHeight);
        lastAnchorRef.current = anchor;
        isRestoringAnchorRef.current = false;
      } else {
        applyRangeAndPage(layout, el.scrollTop, viewportHeight, scrollHeight);
      }
      return;
    }

    // Background pageSizes metadata batch: do not halt active arrow scrolling
    if (el.scrollTop > 1 && lastAnchorRef.current !== null) {
      const anchor = lastAnchorRef.current;
      const targetTop = restoreAnchorScrollTop(layout, anchor, viewportHeight);
      isRestoringAnchorRef.current = true;
      if (Math.abs(targetTop - el.scrollTop) >= 1) {
        el.scrollTop = targetTop;
        lastScrollTopRef.current = targetTop;
      }
      committedLayoutRef.current = layout;
      applyRangeAndPage(layout, el.scrollTop, viewportHeight, scrollHeight);
      isRestoringAnchorRef.current = false;
    } else {
      committedLayoutRef.current = layout;
      applyRangeAndPage(layout, el.scrollTop, viewportHeight, scrollHeight);
    }
  }, [layout, effectiveScale, containerSize.height, stopAllScrolling, applyRangeAndPage]);

  // Reset per-document state and halt active scroll whenever pdfUrl or retryKey changes
  useEffect(() => {
    cancellationRef.current.cancelled = true;
    cancellationRef.current = { cancelled: false };
    resetSearchState();
    isSearchOpenRef.current = false;
    setIsSearchOpen(false);
    pdfProxyRef.current = null;
    pageTextCacheRef.current.clear();
    renderedTextLayersRef.current.clear();
    if (restoreFrameRef.current !== null) {
      cancelAnimationFrame(restoreFrameRef.current);
      restoreFrameRef.current = null;
    }
    stopAllScrolling();
    lastScrollTopRef.current = 0;
    committedLayoutRef.current = null;
    pendingAnchorRef.current = null;
    lastAnchorRef.current = null;
    committedScaleRef.current = 1;
    isRestoringAnchorRef.current = false;
    hasUserOverriddenZoomRef.current = false;
    setNumPages(0);
    setDefaultSize(DEFAULT_PAGE_SIZE);
    setPageSizes([]);
    setLoadError(null);
    setIsLoaded(false);
    setFitModeState(resolvedPreferredFitRef.current);
    setManualScale(1);
    setCurrentPage(0);
    setVisibleRange({ startIndex: 0, endIndex: -1 });
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    return () => {
      cancellationRef.current.cancelled = true;
    };
  }, [pdfUrl, retryKey, isSearchOpenRef, resetSearchState, resolvedPreferredFitRef, stopAllScrolling]);

  useEffect(() => {
    const ownerToken = ownerTokenRef.current;
    return () => {
      cancelActiveSearch();
      clearSearchHighlights(ownerToken);
      pdfProxyRef.current = null;
      pageTextCacheRef.current.clear();
      renderedTextLayersRef.current.clear();
      pageSlotRefs.current.clear();
      textLayerCallbacksRef.current.clear();
    };
  }, [cancelActiveSearch]);

  useImperativeHandle(
    ref,
    () => ({
      scrollByStep,
      startContinuousScroll,
      stopContinuousScroll,
      pageBy,
      scrollToTop,
      scrollToBottom,
      stopAllScrolling,
      zoomIn,
      zoomOut,
      setZoom,
      setFitMode,
      resetZoom,
      scrollToPage,
      cancelPageJump,
      closeToolbarMenus,
      openSearch,
      closeSearch,
      isSearchOpen: checkIsSearchOpen,
      toggleCurrentPageBookmark,
    }),
    [
      scrollByStep,
      startContinuousScroll,
      stopContinuousScroll,
      pageBy,
      scrollToTop,
      scrollToBottom,
      stopAllScrolling,
      zoomIn,
      zoomOut,
      setZoom,
      setFitMode,
      resetZoom,
      scrollToPage,
      cancelPageJump,
      closeToolbarMenus,
      openSearch,
      closeSearch,
      checkIsSearchOpen,
      toggleCurrentPageBookmark,
    ],
  );

  useEffect(() => {
    syncVisibleRange();
  }, [syncVisibleRange]);

  const dpr = useMemo(() => {
    return Math.min(window.devicePixelRatio || 1, 2);
  }, []);

  const visiblePageIndices = useMemo(() => {
    if (containerSize.width <= 0) return [];
    const indices: number[] = [];
    for (let i = visibleRange.startIndex; i <= visibleRange.endIndex; i++) {
      indices.push(i);
    }
    return indices;
  }, [containerSize.width, visibleRange.startIndex, visibleRange.endIndex]);

  const innerMinWidth = Math.max(
    containerSize.width,
    maxScaledPageWidth + HORIZONTAL_PADDING * 2,
  );

  const renderLoading = (
    <div className="flex h-full min-h-[240px] w-full flex-col items-center justify-center gap-3 text-zinc-500">
      <Loader2 className="h-6 w-6 animate-spin text-zinc-600" />
      <p className="text-xs font-medium">Loading PDF...</p>
    </div>
  );

  const renderError = (
    <div className="flex h-full min-h-[240px] w-full items-center justify-center p-6">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/90 p-6 text-center shadow-lg">
        <AlertCircle className="h-6 w-6 text-red-400" />
        <h3 className="text-sm font-semibold text-zinc-100">Could not open PDF</h3>
        {fileName && <p className="max-w-full truncate text-xs text-zinc-400">{fileName}</p>}
        <p className="text-xs leading-relaxed text-zinc-400">
          {loadError || 'This file may be corrupted, password-protected, or missing.'}
        </p>
        <button
          type="button"
          onClick={handleRetry}
          className="mt-1 inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    </div>
  );

  return (
    <PdfViewerErrorBoundary fileName={fileName} onRetry={handleRetry}>
      <div className="flex h-full w-full min-h-0 min-w-0 flex-col bg-white">
        <PdfToolbar
          ref={toolbarRef}
          currentPage={currentPage}
          numPages={numPages}
          effectiveScale={effectiveScale}
          fitMode={fitMode}
          documentKey={`${encodedUrl}-${retryKey}`}
          isSearchOpen={isSearchOpen}
          bookmarks={bookmarks}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onSelectZoom={setZoom}
          onSetFitMode={setFitMode}
          onJumpToPage={scrollToPage}
          onToggleSearch={toggleSearch}
          onToggleBookmark={handleToggleBookmark}
          onRemoveBookmark={handleRemoveBookmark}
          onRenameBookmark={handleRenameBookmark}
        />
        <div className="relative flex-1 min-h-0 w-full">
          {isSearchOpen && (
            <PdfSearchBar
              query={searchQuery}
              focusTick={searchFocusTick}
              isSearching={isSearching}
              matchCount={searchMatches.length}
              activeMatchIndex={activeMatchIndex}
              isTruncated={isSearchTruncated}
              onQueryChange={handleSearchQueryChange}
              onNextMatch={handleNextMatch}
              onPrevMatch={handlePrevMatch}
              onClose={closeSearch}
            />
          )}
          <div
            ref={scrollContainerRef}
            onScroll={syncVisibleRange}
            className="h-full w-full relative overflow-y-auto overflow-x-auto bg-white select-text"
            style={{ scrollBehavior: 'auto', scrollbarGutter: 'stable' }}
          >
        <Document
          key={`${encodedUrl}-${retryKey}`}
          file={fileProp}
          options={PDF_DOCUMENT_OPTIONS}
          onLoadSuccess={handleDocumentLoadSuccess}
          onLoadError={handleDocumentLoadError}
          loading={renderLoading}
          error={renderError}
          noData={
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-zinc-500">
              <FileQuestion className="h-6 w-6" />
              <p className="text-xs">No PDF file selected.</p>
            </div>
          }
          className="w-full"
        >
          {isLoaded && numPages === 0 ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-zinc-500">
              <FileQuestion className="h-6 w-6" />
              <p className="text-xs">This PDF has no pages.</p>
            </div>
          ) : (
            <div
              className="relative mx-auto"
              style={{
                height: `${layout.totalHeight}px`,
                width: '100%',
                minWidth: innerMinWidth > 0 ? `${innerMinWidth}px` : undefined,
              }}
            >
              {visiblePageIndices.map((pageIndex) => {
                const top = layout.topOffsets[pageIndex];
                const height = layout.heights[pageIndex];
                const pageWidth = Math.floor(
                  (pageSizes[pageIndex] ?? defaultSize).width * effectiveScale,
                );
                return (
                  <div
                    key={pageIndex}
                    ref={(node) => {
                      if (node) {
                        pageSlotRefs.current.set(pageIndex, node);
                      } else {
                        pageSlotRefs.current.delete(pageIndex);
                      }
                    }}
                    className="absolute left-0 right-0 flex justify-center select-text"
                    style={{ top: `${top}px`, height: `${height}px` }}
                  >
                    <div className="bg-white leading-none select-text">
                      <Page
                        pageNumber={pageIndex + 1}
                        scale={effectiveScale}
                        devicePixelRatio={dpr}
                        renderAnnotationLayer={false}
                        renderTextLayer={true}
                        onRenderTextLayerSuccess={getTextLayerSuccessCallback(pageIndex)}
                        className="select-text"
                        loading={
                          <div
                            className="flex items-center justify-center bg-white text-xs text-zinc-400"
                            style={{ height: `${height}px`, width: `${pageWidth}px` }}
                          >
                            Page {pageIndex + 1}
                          </div>
                        }
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Document>
          </div>
        </div>
      </div>
    </PdfViewerErrorBoundary>
  );
  },
);

export default PdfCanvasViewer;
