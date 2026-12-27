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
import { PdfViewerErrorBoundary } from './PdfViewerErrorBoundary';

export type { PdfFitMode };

const DEFAULT_PAGE_SIZE: PageSize = { width: 612, height: 792 };
const PAGE_GAP = 0;
const HORIZONTAL_PADDING = 0;
const OVERSCAN = 2;
const DIMENSION_BATCH_SIZE = 12;
const RESIZE_DEBOUNCE_MS = 100;

interface PdfProxyLike {
  numPages: number;
  getPage: (pageNumber: number) => Promise<{
    getViewport: (params: { scale: number }) => { width: number; height: number };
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

  const encodedUrl = useMemo(() => toPdfFileUrl(pdfUrl), [pdfUrl]);
  const fileProp = useMemo(() => (encodedUrl ? { url: encodedUrl } : null), [encodedUrl]);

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
    scrollByStep,
    startContinuousScroll,
    stopContinuousScroll,
    pageBy,
    scrollToTop,
    scrollToBottom,
    stopAllScrolling,
  } = usePdfScrollController(scrollContainerRef, syncVisibleRange);

  const zoomIn = useCallback(() => {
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
      hasUserOverriddenZoomRef.current = true;
      if (fitModeRef.current === mode) return;
      stopAllScrolling();
      pendingAnchorRef.current = captureCurrentAnchor();
      setFitModeState(mode);
    },
    [captureCurrentAnchor, fitModeRef, stopAllScrolling],
  );

  const resetZoom = useCallback(() => {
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

  const cancelPageJump = useCallback(() => {
    return toolbarRef.current?.cancelPageJump() ?? false;
  }, []);

  const closeToolbarMenus = useCallback(() => {
    return toolbarRef.current?.closeZoomMenu() ?? false;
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
  }, [pdfUrl, retryKey, resolvedPreferredFitRef, stopAllScrolling]);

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
      openSearch: () => {},
      closeSearch: () => false,
      isSearchOpen: () => false,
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
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onSelectZoom={setZoom}
          onSetFitMode={setFitMode}
          onJumpToPage={scrollToPage}
        />
        <div
          ref={scrollContainerRef}
          onScroll={syncVisibleRange}
          className="flex-1 min-h-0 relative w-full overflow-y-auto overflow-x-auto bg-white select-text"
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
    </PdfViewerErrorBoundary>
  );
  },
);

export default PdfCanvasViewer;
