import { useState, useEffect, useRef } from 'react';
import type { FileEntry } from '../types';
import { getDisplayName } from '../utils/helpers';
import {
  X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut,
  Maximize2, Minimize2
} from 'lucide-react';

interface PdfViewerProps {
  pdfEntry: FileEntry;
  onClose: () => void;
  onMinimize?: () => void;
  onDragStart?: (e: React.MouseEvent) => void;
}

export default function PdfViewer({ pdfEntry, onClose, onMinimize, onDragStart }: PdfViewerProps) {
  const [pdfUrl, setPdfUrl] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [scale, setScale] = useState(1.0);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<any>(null);

  // Load PDF using pdfjs
  useEffect(() => {
    let cancelled = false;

    const loadPdf = async () => {
      try {
        const url = await window.electronAPI.getPdfUrl(pdfEntry.file_path);
        setPdfUrl(url);

        // Dynamically import pdfjs
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
          'pdfjs-dist/build/pdf.worker.mjs',
          import.meta.url,
        ).toString();

        const doc = await pdfjsLib.getDocument(url).promise;
        if (!cancelled) {
          setPdfDoc(doc);
          setTotalPages(doc.numPages);
          setCurrentPage(1);
        }
      } catch (err) {
        console.error('Failed to load PDF:', err);
      }
    };

    loadPdf();
    return () => { cancelled = true; };
  }, [pdfEntry]);

  // Render current page
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;

    const renderPage = async () => {
      try {
        // Cancel previous render
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }

        const page = await pdfDoc.getPage(currentPage);
        const viewport = page.getViewport({ scale: scale * 1.5 });
        const canvas = canvasRef.current!;
        const ctx = canvas.getContext('2d')!;

        canvas.width = viewport.width;
        canvas.height = viewport.height;

        const renderTask = page.render({
          canvasContext: ctx,
          viewport: viewport,
        });
        renderTaskRef.current = renderTask;

        await renderTask.promise;
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          console.error('Render error:', err);
        }
      }
    };

    renderPage();
  }, [pdfDoc, currentPage, scale]);

  const goToPrevPage = () => {
    if (currentPage > 1) setCurrentPage(currentPage - 1);
  };

  const goToNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(currentPage + 1);
  };

  const zoomIn = () => setScale(s => Math.min(3, s + 0.25));
  const zoomOut = () => setScale(s => Math.max(0.5, s - 0.25));
  const resetZoom = () => setScale(1.0);

  // Keyboard navigation
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToPrevPage();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToNextPage();
      } else if (e.key === '+' || e.key === '=') {
        zoomIn();
      } else if (e.key === '-') {
        zoomOut();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [currentPage, totalPages]);

  return (
    <div className="h-full flex flex-col bg-sp-bg">
      {/* PDF Header */}
      <div 
        className="flex items-center justify-between px-4 py-2 bg-sp-surface border-b border-sp-border shrink-0 cursor-move"
        onMouseDown={onDragStart}
      >
        <span className="text-sm text-sp-text font-medium truncate max-w-[200px]">
          {getDisplayName(pdfEntry)}
        </span>

        <div className="flex items-center gap-2" onMouseDown={e => e.stopPropagation()}>
          {/* Page navigation */}
          <button onClick={goToPrevPage} disabled={currentPage <= 1}
            className="p-1.5 rounded hover:bg-sp-surface-2 text-sp-text-secondary disabled:opacity-30 transition-colors">
            <ChevronLeft size={16} />
          </button>
          <span className="text-xs text-sp-text-secondary min-w-[60px] text-center">
            {currentPage} / {totalPages}
          </span>
          <button onClick={goToNextPage} disabled={currentPage >= totalPages}
            className="p-1.5 rounded hover:bg-sp-surface-2 text-sp-text-secondary disabled:opacity-30 transition-colors">
            <ChevronRight size={16} />
          </button>

          <div className="w-px h-5 bg-sp-border mx-1" />

          {/* Zoom */}
          <button onClick={zoomOut} className="p-1.5 rounded hover:bg-sp-surface-2 text-sp-text-secondary transition-colors">
            <ZoomOut size={16} />
          </button>
          <button onClick={resetZoom} className="text-xs text-sp-text-secondary hover:text-sp-text px-1">
            {Math.round(scale * 100)}%
          </button>
          <button onClick={zoomIn} className="p-1.5 rounded hover:bg-sp-surface-2 text-sp-text-secondary transition-colors">
            <ZoomIn size={16} />
          </button>

          <div className="w-px h-5 bg-sp-border mx-1" />

          {/* Window Controls */}
          {onMinimize && (
            <button onClick={onMinimize} className="p-1.5 rounded hover:bg-sp-surface-2 text-sp-text-secondary transition-colors">
              <Minimize2 size={16} />
            </button>
          )}
          <button onClick={onClose} className="p-1.5 rounded hover:bg-sp-surface-2 text-sp-text-secondary hover:text-sp-danger transition-colors">
            <X size={16} />
          </button>
        </div>
      </div>

      {/* PDF Canvas */}
      <div
        ref={canvasContainerRef}
        className="flex-1 overflow-auto flex items-start justify-center p-4"
        style={{ backgroundColor: '#1a1a24' }}
      >
        {!pdfDoc ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-sp-text-secondary text-sm">Loading PDF...</p>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="shadow-2xl"
            style={{ maxWidth: '100%', height: 'auto' }}
          />
        )}
      </div>
    </div>
  );
}
