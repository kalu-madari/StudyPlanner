import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useAppStore } from '../stores/appStore';
import { useLatestRef } from '../hooks/useLatestRef';
import { getDisplayName, getBaseName, createExternalPdfEntry } from '../utils/helpers';
import {
  isEditableTarget,
  hasBlockingModifier,
  hasNoModifiers,
  isPrimaryAccel,
  isPrimaryOpenSearchShortcut,
  routePdfNavigationKeyDown,
  routePdfNavigationKeyUp,
  routePdfZoomAccelKeyDown,
  routePdfBareZoomKeyDown,
} from '../utils/keyboard';
import { AlertCircle, ArrowLeft, ChevronDown, FileText, FolderOpen, Loader2, Maximize, Minimize, PictureInPicture, Play, RotateCcw, SplitSquareHorizontal, X } from 'lucide-react';
import PdfCanvasViewer, { type PdfCanvasViewerHandle } from './pdf/PdfCanvasViewer';
import type { FileEntry } from '../types';

export interface VideoPopupHandle {
  togglePlay: () => void;
  skip: (seconds: number) => void;
}

const VideoPopup = forwardRef<VideoPopupHandle, { video: FileEntry; onClose: () => void }>(
  function VideoPopup({ video, onClose }, ref) {
  const [pos, setPos] = useState({ x: 20, y: 80 });
  const [size, setSize] = useState({ w: 400, h: 250 });
  const [url, setUrl] = useState('');
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [showControls, setShowControls] = useState(false);
  const [isActionActive, setIsActionActive] = useState(false);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  
  useEffect(() => {
    let cancelled = false;
    setUrl('');
    window.electronAPI.getVideoUrl(video.file_path).then((resolved) => {
      if (!cancelled) setUrl(resolved);
    }).catch((err) => {
      if (!cancelled) console.error('Failed to load popup video URL:', err);
    });
    return () => {
      cancelled = true;
    };
  }, [video.file_path]);

  const isDragging = useRef(false);
  const dragOffset = useRef({ x: 0, y: 0 });
  const handleDragStart = (e: React.MouseEvent) => {
    isDragging.current = true;
    dragOffset.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
    setIsActionActive(true);
  };

  const isResizing = useRef(false);
  const resizeStart = useRef({ w: 0, h: 0, x: 0, y: 0 });
  const handleResizeStart = (e: React.MouseEvent) => {
    e.stopPropagation();
    isResizing.current = true;
    resizeStart.current = { w: size.w, h: size.h, x: e.clientX, y: e.clientY };
    setIsActionActive(true);
  };

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (isDragging.current) {
        setPos({ x: e.clientX - dragOffset.current.x, y: e.clientY - dragOffset.current.y });
      } else if (isResizing.current) {
        setSize({
          w: Math.max(200, resizeStart.current.w + (e.clientX - resizeStart.current.x)),
          h: Math.max(150, resizeStart.current.h + (e.clientY - resizeStart.current.y))
        });
      }
    };
    const handleUp = () => {
      isDragging.current = false;
      isResizing.current = false;
      setIsActionActive(false);
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => { window.removeEventListener('mousemove', handleMove); window.removeEventListener('mouseup', handleUp); };
  }, []);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) videoRef.current.play();
    else videoRef.current.pause();
  };

  const skip = (seconds: number) => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const target = videoEl.currentTime + seconds;
    const dur = videoEl.duration;
    videoEl.currentTime = Number.isFinite(dur) && dur > 0
      ? Math.max(0, Math.min(dur, target))
      : Math.max(0, target);
  };

  useImperativeHandle(ref, () => ({ togglePlay, skip }), []);

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    if (Number.isFinite(videoRef.current.duration) && videoRef.current.duration > 0) {
      setProgress((videoRef.current.currentTime / videoRef.current.duration) * 100);
    }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!progressRef.current || !videoRef.current) return;
    const dur = videoRef.current.duration;
    if (!Number.isFinite(dur) || dur <= 0) return;
    const rect = progressRef.current.getBoundingClientRect();
    const clickPos = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    videoRef.current.currentTime = clickPos * dur;
  };

  if (!url) return null;

  return (
    <div className="absolute z-50 rounded-xl overflow-hidden shadow-2xl border border-sp-border bg-black flex flex-col"
      style={{ left: pos.x, top: pos.y, width: size.w, height: size.h }}
      onMouseEnter={() => setShowControls(true)}
      onMouseLeave={() => setShowControls(false)}
    >
      <div className={`flex-none flex items-center justify-between px-3 py-2 bg-sp-surface border-b border-sp-border cursor-move transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0'}`} onMouseDown={handleDragStart}>
        <div className="flex items-center gap-2 text-xs text-sp-text truncate pr-4 pointer-events-none">
          <Play size={12} className="text-accent-main shrink-0" />
          <span className="truncate">{video.custom_title || video.relative_path}</span>
        </div>
        <button onMouseDown={(e) => { e.stopPropagation(); onClose(); }} className="p-1 hover:bg-sp-bg rounded-lg text-sp-text-secondary hover:text-sp-text">
          <X size={14} />
        </button>
      </div>
      
      <div className="flex-1 w-full bg-black relative">
        <video 
          ref={videoRef} 
          src={url} 
          className="w-full h-full object-contain" 
          autoPlay 
          onClick={togglePlay}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onTimeUpdate={handleTimeUpdate}
        />
        
        <div className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-6 transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
          <div ref={progressRef} onClick={handleProgressClick} className="w-full h-1.5 bg-white/20 rounded-full cursor-pointer group hover:h-2 transition-all">
            <div className="h-full bg-accent-main rounded-full relative" style={{ width: `${progress}%` }}>
               <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full opacity-0 group-hover:opacity-100 shadow-lg" />
            </div>
          </div>
        </div>

        {isActionActive && <div className="fixed inset-0 z-[9999]" style={{ cursor: isResizing.current ? 'nwse-resize' : 'move' }} />}
      </div>

      <div 
        className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-50"
        onMouseDown={handleResizeStart}
      />
    </div>
  );
  },
);

export default function StandalonePdfViewer() {
  const { pdfPlayer, closePdf, courseFiles, openVideo, openPdf } = useAppStore();
  const [pdfUrl, setPdfUrl] = useState('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  
  const [showVideoSelector, setShowVideoSelector] = useState(false);
  const [showPdfSelector, setShowPdfSelector] = useState(false);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [popupVideo, setPopupVideo] = useState<FileEntry | null>(null);

  const fileEntry = pdfPlayer?.fileEntry;
  const courseId = pdfPlayer?.courseId;

  // Use a ref for the dropdowns to click outside
  const menuRef = useRef<HTMLDivElement>(null);
  const pdfViewerRef = useRef<PdfCanvasViewerHandle | null>(null);
  const videoPopupRef = useRef<VideoPopupHandle | null>(null);

  useEffect(() => {
    let cancelled = false;
    window.electronAPI.isFullscreen().then((fs) => {
      if (!cancelled) setIsFullscreen(fs);
    }).catch((err) => {
      if (!cancelled) console.error('Failed to read fullscreen state:', err);
    });
    return () => {
      cancelled = true;
    };
  }, []);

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

  const filePath = fileEntry?.file_path;

  useEffect(() => {
    if (!filePath) {
      setPdfUrl('');
      setLoadError(null);
      return;
    }

    let cancelled = false;
    setPdfUrl('');
    setLoadError(null);

    const loadPdf = async () => {
      try {
        const url = await window.electronAPI.getPdfUrl(filePath);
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
  }, [filePath, retryKey]);

  const handleToggleFullscreen = async () => {
    const result = await window.electronAPI.toggleFullscreen();
    setIsFullscreen(result);
  };

  // Centralized document keyboard router (useLatestRef prevents stale closures & churn)
  const handleDocumentKeyDown = (e: KeyboardEvent) => {
    if (!fileEntry) return;

    // 1. Ctrl+F / Cmd+F opens PDF search stub (even from inputs; never toggles fullscreen)
    if (isPrimaryOpenSearchShortcut(e)) {
      e.preventDefault();
      pdfViewerRef.current?.openSearch();
      return;
    }

    // 2. Ctrl/Cmd + =, +, -, 0 (and numpad variants) zoom/reset PDF even from inputs
    if (routePdfZoomAccelKeyDown(e, pdfViewerRef.current)) {
      return;
    }

    // 2b. Ctrl/Cmd + D toggles bookmark on current PDF page
    if (isPrimaryAccel(e) && !e.shiftKey && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      pdfViewerRef.current?.toggleCurrentPageBookmark();
      return;
    }

    // 3. Escape hierarchy
    if (e.key === 'Escape') {
      e.preventDefault();
      if (pdfViewerRef.current?.cancelPageJump()) {
        // Layer 1: Jump-to-page edit cancelled
      } else if (pdfViewerRef.current?.closeSearch()) {
        // Layer 2: Search bar closed
      } else {
        const hadHostMenu = showVideoSelector || showPdfSelector || showLayoutMenu;
        const closedToolbarMenu = pdfViewerRef.current?.closeToolbarMenus() ?? false;
        if (hadHostMenu || closedToolbarMenu) {
          // Layer 3: Dismiss host dropdowns and toolbar zoom popover together
          setShowVideoSelector(false);
          setShowPdfSelector(false);
          setShowLayoutMenu(false);
        } else if (popupVideo) {
          setPopupVideo(null);
        } else {
          pdfViewerRef.current?.stopAllScrolling();
          closePdf();
        }
      }
      return;
    }

    // 4. Block single-key shortcuts inside editable targets
    if (isEditableTarget(e.target)) return;

    // 5. Block Ctrl/Meta/Alt chords from falling through to bare shortcuts
    if (hasBlockingModifier(e)) return;

    // 6. Bare zoom keys (+, =, - and numpad variants)
    if (routePdfBareZoomKeyDown(e, pdfViewerRef.current)) return;

    // 7. PDF navigation keys (ArrowUp/ArrowDown/PageUp/PageDown/Home/End)
    if (routePdfNavigationKeyDown(e, pdfViewerRef.current)) return;

    // 8. Bare 'f' toggles fullscreen
    if (hasNoModifiers(e) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      void handleToggleFullscreen();
      return;
    }

    // 9. Route playback keys ONLY when VideoPopup is mounted (bare Space unbound otherwise)
    if (popupVideo && !e.shiftKey) {
      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          videoPopupRef.current?.togglePlay();
          break;
        case 'j':
          videoPopupRef.current?.skip(-10);
          break;
        case 'l':
          videoPopupRef.current?.skip(10);
          break;
        case 'h':
          videoPopupRef.current?.skip(-30);
          break;
        case ';':
          videoPopupRef.current?.skip(30);
          break;
      }
    }
  };

  const handleDocumentKeyUp = (e: KeyboardEvent) => {
    routePdfNavigationKeyUp(e, pdfViewerRef.current);
  };

  const keyDownHandlerRef = useLatestRef(handleDocumentKeyDown);
  const keyUpHandlerRef = useLatestRef(handleDocumentKeyUp);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyDownHandlerRef.current(e);
    const onKeyUp = (e: KeyboardEvent) => keyUpHandlerRef.current(e);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  if (!fileEntry) return null;

  const courseFilesList = courseId ? courseFiles[courseId] || [] : [];
  const folderVideos = courseFilesList.filter(f => f.file_type === 'video' && f.parent_path === fileEntry.parent_path);
  const folderPdfs = courseFilesList.filter(f => f.file_type === 'pdf' && f.parent_path === fileEntry.parent_path && f.id !== fileEntry.id);

  const pdfBaseName = getBaseName(fileEntry.file_path);
  const associatedVideo = folderVideos.find(v => getBaseName(v.file_path) === pdfBaseName);

  const handleOpenVideoSplit = (video: FileEntry, layout: 'custom' | 'popup') => {
    if (layout === 'custom') {
      if (courseId) {
        pdfViewerRef.current?.stopAllScrolling();
        openVideo(video, courseId, fileEntry, 'custom', false);
      }
    } else {
      setPopupVideo(video);
      setShowLayoutMenu(false);
    }
  };

  const handleBrowsePdf = async () => {
    setShowPdfSelector(false);
    try {
      const pickedPath = await window.electronAPI.selectPdf();
      if (!pickedPath) return;
      pdfViewerRef.current?.stopAllScrolling();
      openPdf(createExternalPdfEntry(pickedPath, courseId ?? 0), courseId ?? 0);
    } catch (err) {
      console.error('Failed to browse PDF:', err);
    }
  };

  return (
    <div className="relative w-full h-full bg-sp-bg overflow-hidden flex flex-col">
      {/* Top Bar */}
      <div className="flex-none flex items-center justify-between p-3 bg-sp-surface border-b border-sp-border z-10">
        <button 
          onClick={() => { pdfViewerRef.current?.stopAllScrolling(); closePdf(); }} 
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
                    <PictureInPicture size={14} /> Popup View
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
                  <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-1 min-w-[300px] z-50">
                    <div className="px-3 py-2 border-b border-sp-border text-xs text-sp-text-secondary font-medium">Folder Videos</div>
                    <div className="max-h-[300px] overflow-y-auto">
                      {folderVideos.map((video) => (
                        <div key={video.id} className="w-full flex items-center justify-between gap-2 px-3 py-1.5 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors">
                          <div className="flex items-center gap-2 truncate">
                            <Play size={14} className="text-accent-main shrink-0" />
                            <span className="truncate">{getDisplayName(video)}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button onClick={(e) => { e.stopPropagation(); handleOpenVideoSplit(video, 'custom'); }} className="p-1.5 rounded hover:bg-sp-bg text-sp-text-secondary hover:text-sp-text" title="Split View">
                              <SplitSquareHorizontal size={14} />
                            </button>
                            <button onClick={(e) => { e.stopPropagation(); handleOpenVideoSplit(video, 'popup'); }} className="p-1.5 rounded hover:bg-sp-bg text-sp-text-secondary hover:text-sp-text" title="Popup View">
                              <PictureInPicture size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
              )}
            </div>
          )}

          {/* PDFs Dropdown / Browse */}
          {folderPdfs.length > 0 ? (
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
                      <button key={pdf.id} onClick={() => { pdfViewerRef.current?.stopAllScrolling(); setShowPdfSelector(false); if (courseId) openPdf(pdf, courseId); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors text-left">
                        <FileText size={14} className="text-red-400 shrink-0" />
                        <span className="truncate">{getDisplayName(pdf)}</span>
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-sp-border mt-1 pt-1">
                    <button onClick={() => void handleBrowsePdf()}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-accent-main hover:bg-sp-surface-2 transition-colors text-left">
                      <FolderOpen size={14} className="shrink-0" />
                      <span>Browse other PDF...</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => void handleBrowsePdf()}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sp-surface-2 hover:bg-sp-border text-sp-text transition-colors text-sm"
            >
              <FolderOpen size={16} />
              Browse PDF
            </button>
          )}

          <button 
            onClick={handleToggleFullscreen} 
            className="p-1.5 ml-2 rounded-full hover:bg-sp-surface-2 text-sp-text-secondary hover:text-sp-text transition-colors"
          >
            {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
          </button>
        </div>
      </div>

      {/* PDF Viewer */}
      <div className="flex-1 w-full min-h-0 overflow-hidden relative bg-white">
        {loadError ? (
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/90 p-6 text-center shadow-lg">
              <AlertCircle className="h-6 w-6 text-red-400" />
              <h3 className="text-sm font-semibold text-zinc-100">Could not open PDF</h3>
              <p className="max-w-full truncate text-xs text-zinc-400">{getDisplayName(fileEntry)}</p>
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
            ref={pdfViewerRef}
            pdfUrl={pdfUrl}
            fileName={getDisplayName(fileEntry)}
            preferredFitMode="width"
          />
        )}
        {popupVideo && <VideoPopup ref={videoPopupRef} video={popupVideo} onClose={() => setPopupVideo(null)} />}
      </div>
    </div>
  );
}





