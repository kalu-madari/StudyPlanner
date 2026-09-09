import { useState, useEffect } from 'react';
import type { FileEntry } from '../types';
import { getDisplayName } from '../utils/helpers';
import { X, Minimize2 } from 'lucide-react';

interface PdfViewerProps {
  pdfEntry: FileEntry;
  onClose: () => void;
  onMinimize?: () => void;
  onDragStart?: (e: React.MouseEvent) => void;
  layoutDir?: 'row' | 'col';
}

export default function PdfViewer({ pdfEntry, onClose, onMinimize, onDragStart, layoutDir }: PdfViewerProps) {
  const [pdfUrl, setPdfUrl] = useState('');

  // Load PDF url
  useEffect(() => {
    let cancelled = false;
    const loadPdf = async () => {
      try {
        const url = await window.electronAPI.getPdfUrl(pdfEntry.file_path);
        if (!cancelled) {
          // If layout is column (top/bottom split, PDF is wide/short), fit the height. 
          // If row (left/right split, PDF is tall/narrow), fit the width.
          const viewHash = layoutDir === 'col' ? '#view=Fit' : '#view=FitH';
          setPdfUrl(url + viewHash);
        }
      } catch (err) {
        console.error('Failed to load PDF:', err);
      }
    };
    loadPdf();
    return () => { cancelled = true; };
  }, [pdfEntry, layoutDir]);

  return (
    <div className="flex flex-col w-full h-full bg-sp-bg min-w-0 min-h-0 relative">
      {/* Header */}
      <div 
        className="h-[40px] shrink-0 bg-sp-surface border-b border-sp-border flex items-center justify-between px-3 cursor-grab active:cursor-grabbing select-none"
        onMouseDown={onDragStart}
      >
        <div className="flex items-center gap-2 truncate pr-4">
          <span className="text-xl">📄</span>
          <span className="text-sm font-medium text-sp-text truncate" title={getDisplayName(pdfEntry)}>
            {getDisplayName(pdfEntry)}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0" onMouseDown={e => e.stopPropagation()}>
          {onMinimize && (
            <button 
              onClick={onMinimize}
              className="p-1.5 rounded hover:bg-sp-surface-2 text-sp-text-secondary transition-colors"
              title="Minimize"
            >
              <Minimize2 size={14} />
            </button>
          )}
          <button 
            onClick={onClose}
            className="p-1.5 rounded hover:bg-sp-danger hover:text-white text-sp-text-secondary transition-colors"
            title="Close"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-hidden relative bg-[#323639]">
        {!pdfUrl ? (
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="text-sp-text-secondary text-sm">Loading PDF...</p>
          </div>
        ) : (
          <iframe
            src={pdfUrl}
            className="w-full h-full border-0"
            title={getDisplayName(pdfEntry)}
          />
        )}
      </div>
    </div>
  );
}
