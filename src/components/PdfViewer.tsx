import { forwardRef, useEffect, useState } from 'react';
import type { FileEntry } from '../types';
import { getDisplayName } from '../utils/helpers';
import { AlertCircle, Loader2, Minimize2, RotateCcw, X } from 'lucide-react';
import PdfCanvasViewer, { type PdfCanvasViewerHandle } from './pdf/PdfCanvasViewer';

export type { PdfCanvasViewerHandle };

interface PdfViewerProps {
  pdfEntry: FileEntry;
  onClose: () => void;
  onMinimize?: () => void;
  onDragStart?: (e: React.MouseEvent) => void;
  layoutDir?: 'row' | 'col';
}

const PdfViewer = forwardRef<PdfCanvasViewerHandle, PdfViewerProps>(
  function PdfViewer({ pdfEntry, onClose, onMinimize, onDragStart, layoutDir }, ref) {
  const [pdfUrl, setPdfUrl] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  // Load PDF url
  useEffect(() => {
    let cancelled = false;
    setPdfUrl('');
    setLoadError(null);

    const loadPdf = async () => {
      try {
        const url = await window.electronAPI.getPdfUrl(pdfEntry.file_path);
        if (cancelled) return;
        if (!url) {
          setLoadError('Could not resolve a URL for this PDF file.');
          return;
        }
        setPdfUrl(url);
      } catch (err) {
        console.error('Failed to load PDF:', err);
        if (!cancelled) {
          const message = err instanceof Error ? err.message : 'Failed to load PDF file.';
          setLoadError(message || 'Failed to load PDF file.');
        }
      }
    };
    loadPdf();
    return () => { cancelled = true; };
  }, [pdfEntry.file_path, retryKey]);

  const displayName = getDisplayName(pdfEntry);

  return (
    <div className="flex flex-col w-full h-full bg-sp-bg min-w-0 min-h-0 relative">
      {/* Header */}
      <div 
        className="h-[40px] shrink-0 bg-sp-surface border-b border-sp-border flex items-center justify-between px-3 cursor-grab active:cursor-grabbing select-none"
        onMouseDown={onDragStart}
      >
        <div className="flex items-center gap-2 truncate pr-4">
          <span className="text-xl">📄</span>
          <span className="text-sm font-medium text-sp-text truncate" title={displayName}>
            {displayName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0" onMouseDown={e => e.stopPropagation()}>
          {onMinimize && (
            <button 
              type="button"
              onClick={onMinimize}
              className="p-1.5 rounded hover:bg-sp-surface-2 text-sp-text-secondary transition-colors"
              title="Minimize"
            >
              <Minimize2 size={14} />
            </button>
          )}
          <button 
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-sp-danger hover:text-white text-sp-text-secondary transition-colors"
            title="Close"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-hidden relative bg-white">
        {loadError ? (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/90 p-6 text-center shadow-lg">
              <AlertCircle className="h-6 w-6 text-red-400" />
              <h3 className="text-sm font-semibold text-zinc-100">Could not open PDF</h3>
              <p className="max-w-full truncate text-xs text-zinc-400">{displayName}</p>
              <p className="text-xs leading-relaxed text-zinc-400">{loadError}</p>
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="mt-1 inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:bg-zinc-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          </div>
        ) : !pdfUrl ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-zinc-500">
            <Loader2 className="h-6 w-6 animate-spin text-zinc-600" />
            <p className="text-xs font-medium">Loading PDF...</p>
          </div>
        ) : (
          <PdfCanvasViewer
            ref={ref}
            pdfUrl={pdfUrl}
            fileName={displayName}
            preferredFitMode={layoutDir === 'col' ? 'page' : 'width'}
          />
        )}
      </div>
    </div>
  );
  },
);

export default PdfViewer;
