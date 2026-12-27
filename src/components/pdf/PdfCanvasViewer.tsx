import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Document, Page } from 'react-pdf';
import { AlertCircle, FileQuestion, Loader2, RotateCcw } from 'lucide-react';
import { usePdfScrollController } from '../../hooks/usePdfScrollController';
import { PDF_DOCUMENT_OPTIONS } from './pdfWorker';
import { toPdfFileUrl } from './pdfFileUrl';
import {
  computeVirtualLayout,
  getVisiblePageRange,
  type PageSize,
} from './pdfVirtualizer';
import { PdfViewerErrorBoundary } from './PdfViewerErrorBoundary';

const DEFAULT_PAGE_SIZE: PageSize = { width: 612, height: 792 };
const PAGE_GAP = 8;
const HORIZONTAL_PADDING = 8;
const OVERSCAN = 2;
const DIMENSION_BATCH_SIZE = 12;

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
  openSearch: () => void;
  closeSearch: () => boolean;
  isSearchOpen: () => boolean;
}

export interface PdfCanvasViewerProps {
  pdfUrl: string;
  fileName?: string;
  initialFitMode?: 'width' | 'page';
}

const PdfCanvasViewer = forwardRef<PdfCanvasViewerHandle, PdfCanvasViewerProps>(
  function PdfCanvasViewer({ pdfUrl, fileName, initialFitMode = 'width' }, ref) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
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

  const cancellationRef = useRef<{ cancelled: boolean }>({ cancelled: false });
  const lastScrollTopRef = useRef(0);
  const wasHiddenRef = useRef(false);

  const encodedUrl = useMemo(() => toPdfFileUrl(pdfUrl), [pdfUrl]);
  const fileProp = useMemo(() => (encodedUrl ? { url: encodedUrl } : null), [encodedUrl]);

  // Track scroll container size via ResizeObserver
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    let restoreFrame: number | null = null;

    const updateSize = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width === 0 || height === 0) {
        wasHiddenRef.current = true;
        return;
      }

      if (wasHiddenRef.current) {
        wasHiddenRef.current = false;
        const savedScrollTop = lastScrollTopRef.current;
        el.scrollTop = savedScrollTop;
        if (restoreFrame !== null) cancelAnimationFrame(restoreFrame);
        restoreFrame = requestAnimationFrame(() => {
          restoreFrame = null;
          if (scrollContainerRef.current && scrollContainerRef.current.clientHeight > 0) {
            scrollContainerRef.current.scrollTop = savedScrollTop;
          }
        });
      }

      setContainerSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height },
      );
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => {
      if (restoreFrame !== null) cancelAnimationFrame(restoreFrame);
      observer.disconnect();
    };
  }, []);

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
    const availableWidth = Math.max(200, containerSize.width - HORIZONTAL_PADDING * 2);
    const availableHeight = Math.max(200, containerSize.height - PAGE_GAP * 2);
    const widthScale = availableWidth / Math.max(1, defaultSize.width);

    if (initialFitMode === 'page') {
      const heightScale = availableHeight / Math.max(1, defaultSize.height);
      return Math.max(0.25, Math.min(widthScale, heightScale, 4));
    }

    return Math.max(0.25, Math.min(widthScale, 4));
  }, [containerSize.width, containerSize.height, defaultSize.width, defaultSize.height, initialFitMode]);

  const layout = useMemo(() => {
    return computeVirtualLayout(pageSizes, numPages, defaultSize, effectiveScale, PAGE_GAP);
  }, [pageSizes, numPages, defaultSize, effectiveScale]);

  const maxScaledPageWidth = useMemo(() => {
    let maxWidth = defaultSize.width;
    for (let i = 0; i < numPages; i++) {
      const w = pageSizes[i]?.width;
      if (w && w > maxWidth) maxWidth = w;
    }
    return Math.round(maxWidth * effectiveScale);
  }, [pageSizes, numPages, defaultSize.width, effectiveScale]);

  const syncVisibleRange = useCallback(() => {
    const el = scrollContainerRef.current;
    if (el && (el.clientWidth === 0 || el.clientHeight === 0)) return;
    const currentScrollTop = el ? el.scrollTop : 0;
    if (el) {
      lastScrollTopRef.current = currentScrollTop;
    }
    const next = getVisiblePageRange(layout, currentScrollTop, containerSize.height, OVERSCAN);
    setVisibleRange((prev) =>
      prev.startIndex === next.startIndex && prev.endIndex === next.endIndex ? prev : next,
    );
  }, [layout, containerSize.height]);

  const {
    scrollByStep,
    startContinuousScroll,
    stopContinuousScroll,
    pageBy,
    scrollToTop,
    scrollToBottom,
    stopAllScrolling,
  } = usePdfScrollController(scrollContainerRef, syncVisibleRange);

  // Reset per-document state and halt active scroll whenever pdfUrl or retryKey changes
  useEffect(() => {
    cancellationRef.current.cancelled = true;
    cancellationRef.current = { cancelled: false };
    stopAllScrolling();
    lastScrollTopRef.current = 0;
    setNumPages(0);
    setDefaultSize(DEFAULT_PAGE_SIZE);
    setPageSizes([]);
    setLoadError(null);
    setIsLoaded(false);
    setVisibleRange({ startIndex: 0, endIndex: -1 });
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    return () => {
      cancellationRef.current.cancelled = true;
    };
  }, [pdfUrl, retryKey, stopAllScrolling]);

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
    <div className="flex h-full min-h-[240px] w-full flex-col items-center justify-center gap-3 text-zinc-400">
      <Loader2 className="h-6 w-6 animate-spin text-zinc-300" />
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
      <div
        ref={scrollContainerRef}
        onScroll={syncVisibleRange}
        className="relative h-full w-full overflow-y-auto overflow-x-auto bg-[#323639] select-text"
        style={{ scrollBehavior: 'auto' }}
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
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-zinc-400">
              <FileQuestion className="h-6 w-6" />
              <p className="text-xs">No PDF file selected.</p>
            </div>
          }
          className="w-full"
        >
          {isLoaded && numPages === 0 ? (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-zinc-400">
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
                const pageWidth = Math.round(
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
                            className="flex items-center justify-center bg-zinc-200/90 text-xs text-zinc-500"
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
    </PdfViewerErrorBoundary>
  );
  },
);

export default PdfCanvasViewer;
