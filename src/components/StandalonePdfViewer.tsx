import { useEffect, useState, useCallback, useRef } from 'react';
import { useAppStore } from '../stores/appStore';
import { getDisplayName } from '../utils/helpers';
import { ArrowLeft, Maximize, Minimize, FileText, Play, ChevronDown, SplitSquareHorizontal, PictureInPicture } from 'lucide-react';
import type { FileEntry } from '../types';

export default function StandalonePdfViewer() {
  const { pdfPlayer, closePdf, courseFiles, openVideo, openPdf } = useAppStore();
  const [pdfUrl, setPdfUrl] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  const [showVideoSelector, setShowVideoSelector] = useState(false);
  const [showPdfSelector, setShowPdfSelector] = useState(false);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);

  const fileEntry = pdfPlayer?.fileEntry;
  const courseId = pdfPlayer?.courseId;

  // Use a ref for the dropdowns to click outside
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowVideoSelector(false);
        setShowPdfSelector(false);
        setShowLayoutMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  const courseFilesList = courseId ? courseFiles[courseId] || [] : [];
  const folderVideos = courseFilesList.filter(f => f.file_type === 'video' && f.parent_path === fileEntry.parent_path);
  const folderPdfs = courseFilesList.filter(f => f.file_type === 'pdf' && f.parent_path === fileEntry.parent_path && f.id !== fileEntry.id);

  const getBaseName = (pathStr: string) => {
    const parts = pathStr.split(/[\\/]/);
    return parts[parts.length - 1].replace(/\.[^/.]+$/, '');
  };
  const pdfBaseName = getBaseName(fileEntry.file_path);
  const associatedVideo = folderVideos.find(v => getBaseName(v.file_path) === pdfBaseName);

  const handleOpenVideoSplit = (video: FileEntry, layout: 'custom' | 'popup') => {
    if (courseId) {
      openVideo(video, courseId, fileEntry, layout);
    }
  };

  return (
    <div className="relative w-full h-full bg-sp-bg overflow-hidden flex flex-col">
      {/* Top Bar */}
      <div className="flex-none flex items-center justify-between p-3 bg-sp-surface border-b border-sp-border z-10">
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

        {/* Right Controls */}
        <div className="flex items-center gap-2 titlebar-no-drag" ref={menuRef}>
          {/* Associated Video Layout Menu */}
          {associatedVideo && (
            <div className="relative">
              <button 
                onClick={() => { setShowLayoutMenu(!showLayoutMenu); setShowVideoSelector(false); setShowPdfSelector(false); }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-accent-main/20 hover:bg-accent-main/30 text-accent-main transition-colors text-sm"
              >
                <Play size={16} />
                Open Video <ChevronDown size={14} className="ml-1 opacity-70" />
              </button>
              {showLayoutMenu && (
                <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-1 min-w-[200px] z-50">
                  <div className="px-3 py-2 border-b border-sp-border text-xs text-sp-text-secondary font-medium">Split Screen Layout</div>
                  <button onClick={() => handleOpenVideoSplit(associatedVideo, 'custom')} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors text-left">
                    <SplitSquareHorizontal size={14} /> Split View
                  </button>
                  <button onClick={() => handleOpenVideoSplit(associatedVideo, 'popup')} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors text-left">
                    <PictureInPicture size={14} /> PDF in Popup
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Videos Dropdown */}
          {folderVideos.length > 0 && (
            <div className="relative">
              <button 
                onClick={() => { setShowVideoSelector(!showVideoSelector); setShowLayoutMenu(false); setShowPdfSelector(false); }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sp-surface-2 hover:bg-sp-border text-sp-text transition-colors text-sm"
              >
                <Play size={16} />
                Videos ({folderVideos.length}) <ChevronDown size={14} className="ml-1 opacity-70" />
              </button>
              {showVideoSelector && (
                <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-1 min-w-[250px] z-50">
                  <div className="px-3 py-2 border-b border-sp-border text-xs text-sp-text-secondary font-medium">Folder Videos</div>
                  <div className="max-h-[300px] overflow-y-auto">
                    {folderVideos.map((video) => (
                      <button key={video.id} onClick={() => { if (courseId) openVideo(video, courseId); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors text-left">
                        <Play size={14} className="text-accent-main shrink-0" />
                        <span className="truncate">{getDisplayName(video)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PDFs Dropdown */}
          {folderPdfs.length > 0 && (
            <div className="relative">
              <button 
                onClick={() => { setShowPdfSelector(!showPdfSelector); setShowLayoutMenu(false); setShowVideoSelector(false); }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sp-surface-2 hover:bg-sp-border text-sp-text transition-colors text-sm"
              >
                <FileText size={16} />
                PDFs ({folderPdfs.length}) <ChevronDown size={14} className="ml-1 opacity-70" />
              </button>
              {showPdfSelector && (
                <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-1 min-w-[250px] z-50">
                  <div className="px-3 py-2 border-b border-sp-border text-xs text-sp-text-secondary font-medium">Other Folder PDFs</div>
                  <div className="max-h-[300px] overflow-y-auto">
                    {folderPdfs.map((pdf) => (
                      <button key={pdf.id} onClick={() => { if (courseId) openPdf(pdf, courseId); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors text-left">
                        <FileText size={14} className="text-red-400 shrink-0" />
                        <span className="truncate">{getDisplayName(pdf)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <button 
            onClick={handleToggleFullscreen} 
            className="p-1.5 ml-2 rounded-full hover:bg-sp-surface-2 text-sp-text-secondary hover:text-sp-text transition-colors"
          >
            {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        </div>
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
