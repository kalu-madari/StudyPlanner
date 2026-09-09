import { useEffect, useState, useCallback } from 'react';
import { useAppStore } from '../stores/appStore';
import { getDisplayName } from '../utils/helpers';
import { ArrowLeft, Maximize, Minimize } from 'lucide-react';

export default function StandalonePdfViewer() {
  const { pdfPlayer, closePdf } = useAppStore();
  const [pdfUrl, setPdfUrl] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const fileEntry = pdfPlayer?.fileEntry;

  useEffect(() => {
    if (fileEntry) {
      window.electronAPI.getPdfUrl(fileEntry.file_path).then(url => {
        setPdfUrl(url);
      });
    }
  }, [fileEntry]);

  const handleToggleFullscreen = async () => {
    const result = await window.electronAPI.toggleFullscreen();
    setIsFullscreen(result);
  };

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    switch (e.key) {
      case 'f': case 'F':
        handleToggleFullscreen();
        break;
      case 'Escape':
        closePdf();
        break;
    }
  }, [closePdf]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!fileEntry || !pdfUrl) return null;

  return (
    <div className="relative w-full h-full bg-sp-bg overflow-hidden flex flex-col">
      {/* Top Bar */}
      <div className="flex-none flex items-center justify-between p-3 bg-sp-surface border-b border-sp-border z-10 titlebar-drag">
        <button 
          onClick={closePdf} 
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-sp-surface-2 hover:bg-sp-border text-sp-text transition-colors text-sm titlebar-no-drag"
        >
          <ArrowLeft size={18} />
          Back
        </button>

        <span className="text-sp-text text-sm font-medium max-w-xl truncate mx-4">
          {getDisplayName(fileEntry)}
        </span>

        <button 
          onClick={handleToggleFullscreen} 
          className="p-1.5 rounded-full hover:bg-sp-surface-2 text-sp-text-secondary hover:text-sp-text transition-colors titlebar-no-drag"
        >
          {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
        </button>
      </div>

      {/* PDF iframe */}
      <div className="flex-1 w-full relative">
        <iframe
          src={pdfUrl}
          className="absolute inset-0 w-full h-full border-none"
          title={getDisplayName(fileEntry)}
        />
      </div>
    </div>
  );
}

