import { useState, useRef, useEffect, useCallback } from 'react';
import { useAppStore } from '../stores/appStore';
import { formatDuration, calcProgress, getDisplayName } from '../utils/helpers';
import PdfViewer from './PdfViewer';
import type { FileEntry, LayoutMode } from '../types';
import {
  ArrowLeft, ArrowLeftRight, Play, Pause, Volume2, VolumeX, Maximize,
  Minimize, SkipBack, SkipForward, StepBack, StepForward, FileText, ChevronDown,
  Layout, Columns, Rows, Square, SlidersHorizontal, X
} from 'lucide-react';

/*
  Layout modes for Video + PDF split:
  - 'none'         → video only, no PDF
  - 'popup'        → PDF in floating popup overlay
  - 'custom'       → custom slider
*/
interface LayoutPreset {
  id: LayoutMode;
  label: string;
  icon: string;
  group: string;
}

const LAYOUT_PRESETS: LayoutPreset[] = [
  { id: 'popup', label: 'Pop-up', icon: '🔲', group: 'Overlay' },
  { id: 'custom', label: 'Custom Slider', icon: '⇔', group: 'Custom' },
];


export default function VideoPlayer() {
  const { videoPlayer, closeVideo, courseFiles, openVideo } = useAppStore();

  const videoRef = useRef<HTMLVideoElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const saveIntervalRef = useRef<ReturnType<typeof setInterval>>();

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [videoUrl, setVideoUrl] = useState('');
  const [isCompleted, setIsCompleted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [showCompletionModal, setShowCompletionModal] = useState(false);
  const [reminderTitle, setReminderTitle] = useState('');
  const [selectedReminders, setSelectedReminders] = useState<Set<'tomorrow' | 'sunday' | 'month_end'>>(new Set());

  // Layout states
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(videoPlayer?.initialLayout || 'none');
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [showPdfSelector, setShowPdfSelector] = useState(false);
  const [showVideoSelector, setShowVideoSelector] = useState(false);
  const [activePdf, setActivePdf] = useState<FileEntry | null>(videoPlayer?.initialPdf || null);
  const [customSplit, setCustomSplit] = useState(50); // percentage for video
  const [customDirection, setCustomDirection] = useState<'horizontal' | 'vertical'>('horizontal');
  const [isVideoFirst, setIsVideoFirst] = useState(videoPlayer?.initialVideoFirst ?? true);
  
  // Popup window states
  const [popupPos, setPopupPos] = useState({ x: window.innerWidth - 420, y: 80 });
  const [popupSize, setPopupSize] = useState({ w: 400, h: Math.min(600, window.innerHeight - 160) });
  const [isPopupMinimized, setIsPopupMinimized] = useState(false);
  const isPopupDragging = useRef(false);
  const popupDragOffset = useRef({ x: 0, y: 0 });

  // Custom Divider Drag State
  const isDividerDragging = useRef(false);
  const [isGlobalDragging, setIsGlobalDragging] = useState(false);

  const fileEntry = videoPlayer?.fileEntry;
  const siblingPdfs = videoPlayer?.siblingPdfs || [];

  // Playlist Navigation
  const courseId = videoPlayer?.courseId;
  const playlist = courseId ? (courseFiles[courseId] || []).filter(f => f.file_type === 'video') : [];
  const currentIndex = playlist.findIndex(v => v.id === fileEntry?.id);
  const hasNext = currentIndex >= 0 && currentIndex < playlist.length - 1;
  const hasPrev = currentIndex > 0;
  
  const folderVideos = playlist.filter(v => v.parent_path === fileEntry?.parent_path && v.id !== fileEntry?.id);
  const otherPdfs = siblingPdfs.filter(p => p.id !== activePdf?.id);

  const playNext = useCallback(() => {
    if (hasNext && courseId) openVideo(playlist[currentIndex + 1], courseId);
  }, [hasNext, courseId, playlist, currentIndex, openVideo]);

  const playPrev = useCallback(() => {
    if (hasPrev && courseId) openVideo(playlist[currentIndex - 1], courseId);
  }, [hasPrev, courseId, playlist, currentIndex, openVideo]);

  // Load video URL
  useEffect(() => {
    if (fileEntry) {
      window.electronAPI.getVideoUrl(fileEntry.file_path).then(url => {
        setVideoUrl(url);
      });

      // Auto-select PDF if only one or if there's an exact match
      if (!activePdf) {
        const getBaseName = (pathStr: string) => {
          const parts = pathStr.split(/[\\/]/);
          return parts[parts.length - 1].replace(/\.[^/.]+$/, '');
        };
        const videoBaseName = getBaseName(fileEntry.file_path);
        const primaryPdf = siblingPdfs.find(pdf => getBaseName(pdf.file_path) === videoBaseName);
        
        if (primaryPdf) {
          setActivePdf(primaryPdf);
        } else if (siblingPdfs.length === 1) {
          setActivePdf(siblingPdfs[0]);
        }
      }
    }

    return () => {
      if (saveIntervalRef.current) clearInterval(saveIntervalRef.current);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [fileEntry]);

  // Global drag listeners for Popup and Custom Divider
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isPopupDragging.current) {
        setPopupPos({
          x: e.clientX - popupDragOffset.current.x,
          y: e.clientY - popupDragOffset.current.y
        });
      } else if (isDividerDragging.current) {
        const isHz = customDirection === 'horizontal';
        const total = isHz ? window.innerWidth : window.innerHeight;
        const current = isHz ? e.clientX : e.clientY;
        let percentage = (current / total) * 100;
        percentage = Math.max(5, Math.min(95, percentage));
        
        // Wait, if it's left-to-right (horizontal), videoFirst is true by default, so video is on the left.
        // Wait, 'custom' mode render logic: if videoFirst, video is first.
        // The logic for split is: customSplit is the percentage of the first element.
        setCustomSplit(percentage);
      }
    };

    const handleMouseUp = () => {
      isPopupDragging.current = false;
      isDividerDragging.current = false;
      setIsGlobalDragging(false);
      document.body.style.cursor = '';
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [customDirection]);

  const handlePopupDragStart = (e: React.MouseEvent) => {
    isPopupDragging.current = true;
    setIsGlobalDragging(true);
    popupDragOffset.current = {
      x: e.clientX - popupPos.x,
      y: e.clientY - popupPos.y
    };
  };

  const handleDividerDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    isDividerDragging.current = true;
    setIsGlobalDragging(true);
    document.body.style.cursor = customDirection === 'horizontal' ? 'col-resize' : 'row-resize';
  };

  // Save progress every 5s
  useEffect(() => {
    saveIntervalRef.current = setInterval(() => { saveProgress(); }, 5000);
    return () => { if (saveIntervalRef.current) clearInterval(saveIntervalRef.current); };
  }, []);

  useEffect(() => {
    const checkFs = async () => {
      const fs = await window.electronAPI.isFullscreen();
      setIsFullscreen(fs);
    };
    checkFs();
  }, []);

  const saveProgress = useCallback(async () => {
    if (!fileEntry || !videoRef.current) return;
    const video = videoRef.current;
    if (video.currentTime > 0 && video.duration > 0) {
      const result = await window.electronAPI.updateVideoProgress(fileEntry.id, video.currentTime, video.duration);
      if (result.isCompleted && !isCompleted) {
        setIsCompleted(true);
        window.electronAPI.showNotification('✅ Video Completed!', `You finished watching "${getDisplayName(fileEntry)}"`);
      }
    }
  }, [fileEntry, isCompleted]);

  const handleLoadedMetadata = () => {
    if (!videoRef.current || !fileEntry) return;
    const video = videoRef.current;
    setDuration(video.duration);
    window.electronAPI.setVideoDuration(fileEntry.id, video.duration);
    if (fileEntry.watched_seconds > 0 && fileEntry.watched_seconds < video.duration * 0.98) {
      video.currentTime = fileEntry.watched_seconds;
    }
  };

  const handleTimeUpdate = () => { if (videoRef.current) setCurrentTime(videoRef.current.currentTime); };

  const handleEnded = async () => {
    setIsPlaying(false);
    if (fileEntry) {
      await window.electronAPI.updateVideoProgress(fileEntry.id, duration, duration);
      setIsCompleted(true);
      window.electronAPI.showNotification('✅ Video Completed!', `You finished watching "${getDisplayName(fileEntry)}"`);
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) { videoRef.current.play(); setIsPlaying(true); }
    else { videoRef.current.pause(); setIsPlaying(false); }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vol = parseFloat(e.target.value);
    if (videoRef.current) { videoRef.current.volume = vol; setVolume(vol); setIsMuted(vol === 0); }
  };

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressRef.current || !videoRef.current) return;
    const rect = progressRef.current.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    videoRef.current.currentTime = pos * duration;
  };

  const skip = (seconds: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = Math.max(0, Math.min(duration, videoRef.current.currentTime + seconds));
  };

  const handleToggleFullscreen = async () => {
    const result = await window.electronAPI.toggleFullscreen();
    setIsFullscreen(result);
  };

  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => { if (isPlaying) setShowControls(false); }, 3000);
  };

  const handleBack = async () => {
    await saveProgress();
    
    // Check if we just completed it or are very close
    const prog = calcProgress(videoRef.current?.currentTime || 0, videoRef.current?.duration || duration || 1);
    if (prog >= 98) {
      if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
      if (fileEntry) setReminderTitle(`Review: ${getDisplayName(fileEntry)}`);
      setShowCompletionModal(true);
    } else {
      closeVideo();
    }
  };

  const handleSetPlaybackRate = (rate: number) => {
    if (videoRef.current) { videoRef.current.playbackRate = rate; setPlaybackRate(rate); }
    setShowSpeedMenu(false);
  };

  const openPdfInLayout = (pdf: FileEntry, mode: LayoutMode) => {
    setActivePdf(pdf);
    setLayoutMode(mode);
    setIsPopupMinimized(false);
    setShowPdfSelector(false);
    setShowLayoutMenu(false);
  };

  const handlePdfButtonClick = () => {
    if (siblingPdfs.length === 0) return;
    
    const getBaseName = (pathStr: string) => {
      const parts = pathStr.split(/[\\/]/);
      return parts[parts.length - 1].replace(/\.[^/.]+$/, '');
    };
    const videoBaseName = fileEntry?.file_path ? getBaseName(fileEntry.file_path) : '';
    const primaryPdf = siblingPdfs.find(pdf => getBaseName(pdf.file_path) === videoBaseName);

    if (activePdf || primaryPdf || siblingPdfs.length === 1) {
      if (!activePdf) {
        setActivePdf(primaryPdf || siblingPdfs[0]);
      }
      setShowLayoutMenu(!showLayoutMenu);
      setShowPdfSelector(false);
    } else {
      setShowPdfSelector(!showPdfSelector);
      setShowLayoutMenu(false);
    }
  };

  const handleSelectPdfThenLayout = (pdf: FileEntry) => {
    setActivePdf(pdf);
    setShowPdfSelector(false);
    setShowLayoutMenu(true);
  };

  const autoOpenPdfMode = (mode: LayoutMode) => {
    if (siblingPdfs.length === 0) return;
    
    if (activePdf) {
      setLayoutMode(mode);
      return;
    }
    
    const getBaseName = (pathStr: string) => {
      const parts = pathStr.split(/[\\/]/);
      return parts[parts.length - 1].replace(/\.[^/.]+$/, '');
    };
    const videoBaseName = fileEntry?.file_path ? getBaseName(fileEntry.file_path) : '';
    const primaryPdf = siblingPdfs.find(pdf => getBaseName(pdf.file_path) === videoBaseName);
    
    setActivePdf(primaryPdf || siblingPdfs[0]);
    setLayoutMode(mode);
    setIsPopupMinimized(false);
  };

  // Keyboard
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    // Don't intercept if PDF viewer has focus
    if ((e.target as HTMLElement)?.closest('.pdf-viewer-container')) return;

    switch (e.key.toLowerCase()) {
      case ' ': case 'k': e.preventDefault(); togglePlay(); break;
      case 'arrowleft': case 'j': skip(-10); break;
      case 'arrowright': case 'l': skip(10); break;
      case 'h': skip(-30); break;
      case ';': skip(30); break;
      case 'n': if (hasNext) playNext(); break;
      case 'p': 
        if (e.ctrlKey && e.shiftKey) { e.preventDefault(); autoOpenPdfMode('popup'); }
        else if (e.ctrlKey) { e.preventDefault(); handlePdfButtonClick(); }
        else if (hasPrev) playPrev();
        break;
      case 'c':
        if (e.ctrlKey && e.shiftKey) { e.preventDefault(); autoOpenPdfMode('custom'); }
        break;
      case 'arrowup':
        if (videoRef.current) { const nv = Math.min(1, volume + 0.1); videoRef.current.volume = nv; setVolume(nv); }
        break;
      case 'arrowdown':
        if (videoRef.current) { const nv = Math.max(0, volume - 0.1); videoRef.current.volume = nv; setVolume(nv); }
        break;
      case 'm': toggleMute(); break;
      case 'f': handleToggleFullscreen(); break;
      case 'escape':
        if (layoutMode !== 'none') { setLayoutMode('none'); setIsPopupMinimized(false); }
        else { handleBack(); }
        break;
    }
  }, [isPlaying, volume, isMuted, layoutMode]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (!fileEntry) return null;

  const progress = calcProgress(currentTime, duration);
  const showPdfButton = siblingPdfs.length > 0;

  // Compute layout styles
  const getLayoutStyles = () => {
    const isPdfVisible = layoutMode !== 'none' && activePdf;
    if (!isPdfVisible) return { container: 'flex-col', video: 'w-full h-full', pdf: 'hidden', dir: 'col' as const };

    if (layoutMode === 'popup') {
      return { container: 'flex-col', video: 'w-full h-full', pdf: 'popup', dir: 'col' as const };
    }

    if (layoutMode === 'custom') {
      const isHz = customDirection === 'horizontal';
      return {
        container: isHz ? 'flex-row' : 'flex-col',
        video: isHz ? `h-full` : `w-full`,
        videoSize: customSplit,
        pdf: isHz ? `h-full` : `w-full`,
        pdfSize: 100 - customSplit,
        dir: isHz ? 'row' as const : 'col' as const,
        videoFirst: isVideoFirst,
      };
    }

    return {
      container: 'flex-col',
      video: 'w-full h-full',
      pdf: 'hidden',
      videoSize: 100,
      pdfSize: 0,
      videoFirst: true,
      dir: 'col' as const,
    };
  };

  const layout = getLayoutStyles();
  const isPdfVisible = layoutMode !== 'none' && activePdf;

  // Group presets by group
  const groupedPresets: Record<string, LayoutPreset[]> = {};
  for (const p of LAYOUT_PRESETS) {
    if (!groupedPresets[p.group]) groupedPresets[p.group] = [];
    groupedPresets[p.group].push(p);
  }

  const renderVideoSection = () => (
    <div
      className="relative bg-black flex items-center justify-center overflow-hidden"
      onMouseMove={handleMouseMove}
      style={
        isPdfVisible && layoutMode !== 'popup'
          ? layout.dir === 'row'
            ? { width: `${(layout as any).videoFirst !== false ? (layout as any).videoSize : (100 - ((layout as any).pdfSize || 50))}%`, height: '100%' }
            : { height: `${(layout as any).videoFirst !== false ? (layout as any).videoSize : (100 - ((layout as any).pdfSize || 50))}%`, width: '100%' }
          : { width: '100%', height: '100%' }
      }
    >
      <video
        ref={videoRef}
        src={videoUrl}
        className="w-full h-full object-contain"
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onClick={togglePlay}
        autoPlay
      />

      {/* Top Bar */}
      <div className={`absolute top-0 left-0 right-0 flex items-center justify-between p-3 bg-gradient-to-b from-black/70 to-transparent transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        <button onClick={handleBack} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/40 hover:bg-black/60 text-white transition-colors text-sm">
          <ArrowLeft size={18} />
          Back
        </button>

        <span className="text-white text-sm font-medium max-w-xs truncate mx-4">
          {getDisplayName(fileEntry)}
          {isCompleted && <span className="ml-2 text-xs bg-sp-success/20 text-sp-success px-2 py-0.5 rounded-full">✓ Done</span>}
        </span>

        {/* Header Right Group */}
        <div className="flex items-center gap-2">
          {/* Video Selector */}
          {folderVideos.length > 0 && (
            <div className="relative">
              <button 
                onClick={() => { setShowVideoSelector(!showVideoSelector); setShowPdfSelector(false); setShowLayoutMenu(false); }} 
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/40 hover:bg-black/60 text-white transition-colors text-sm"
              >
                <Play size={16} />
                Video <ChevronDown size={14} className="ml-1 opacity-70" />
              </button>
              {showVideoSelector && (
                <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-1 min-w-[250px] z-50">
                  <div className="px-3 py-2 border-b border-sp-border text-xs text-sp-text-secondary font-medium">Other Videos</div>
                  <div className="max-h-[300px] overflow-y-auto">
                    {folderVideos.map((video) => (
                      <button key={video.id} onClick={() => { if (courseId) openVideo(video, courseId); setShowVideoSelector(false); }}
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

          {/* PDF Button */}
          <div className="relative flex items-center gap-2">
          {isPdfVisible && (
            <button onClick={() => { setLayoutMode('none'); setIsPopupMinimized(false); }} className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-red-500/30 hover:bg-red-500/50 text-white transition-colors text-sm">
              <X size={14} />
              Close PDF
            </button>
          )}
          {showPdfButton && (
            <button onClick={handlePdfButtonClick} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/40 hover:bg-black/60 text-white transition-colors text-sm">
              <FileText size={16} />
              {isPdfVisible ? 'Layout' : 'PDF'}
              {siblingPdfs.length > 1 && !isPdfVisible && <span className="ml-1 text-xs opacity-70">({siblingPdfs.length})</span>}
            </button>
          )}

          {/* PDF Selector Dropdown */}
          {showPdfSelector && (
            <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-1 min-w-[250px] z-50">
              <div className="px-3 py-2 border-b border-sp-border text-xs text-sp-text-secondary font-medium">Select PDF</div>
              {siblingPdfs.map((pdf) => (
                <button key={pdf.id} onClick={() => handleSelectPdfThenLayout(pdf)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors text-left">
                  <FileText size={14} className="text-red-400 shrink-0" />
                  <span className="truncate">{getDisplayName(pdf)}</span>
                </button>
              ))}
            </div>
          )}

          {/* Layout Menu */}
          {showLayoutMenu && activePdf && (
            <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-2 min-w-[220px] z-50 max-h-[400px] overflow-y-auto">
              <div className="px-3 py-1 text-xs text-sp-text-secondary font-medium border-b border-sp-border mb-1">
                Layout: {getDisplayName(activePdf)}
              </div>
              {Object.entries(groupedPresets).map(([group, presets]) => (
                <div key={group}>
                  <div className="px-3 py-1 text-[10px] text-sp-text-secondary uppercase tracking-wider mt-1">{group}</div>
                  {presets.map(preset => (
                    <button key={preset.id} onClick={() => openPdfInLayout(activePdf, preset.id)}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 text-sm hover:bg-sp-surface-2 transition-colors text-left ${layoutMode === preset.id ? 'text-accent-main bg-accent-main/10' : 'text-sp-text'}`}>
                      <span className="w-5 text-center text-xs">{preset.icon}</span>
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>
              ))}
              {siblingPdfs.length > 1 && (
                <div className="border-t border-sp-border mt-2 pt-1">
                  <button onClick={() => { setShowLayoutMenu(false); setShowPdfSelector(true); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-sp-surface-2 transition-colors text-left text-sp-text-secondary hover:text-sp-text">
                    <FileText size={14} className="shrink-0" />
                    <span>Other PDFs ({siblingPdfs.length - 1})</span>
                  </button>
                </div>
              )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Controls */}
      <div className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3 transition-opacity duration-300 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
        {/* Progress Bar */}
        <div ref={progressRef} onClick={handleProgressClick}
          className="w-full h-1.5 bg-white/20 rounded-full cursor-pointer mb-3 group hover:h-2.5 transition-all">
          <div className="h-full bg-accent-main rounded-full relative progress-fill" style={{ width: `${progress}%` }}>
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg" />
          </div>
        </div>

        {/* Controls Row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button 
              onClick={playPrev} 
              disabled={!hasPrev}
              className="p-1.5 rounded-full hover:bg-white/10 text-white transition-colors disabled:opacity-30 disabled:hover:bg-transparent" 
              title="Previous Video (P)"
            >
              <StepBack size={20} />
            </button>
            <button onClick={() => skip(-30)} className="p-1.5 rounded-full hover:bg-white/10 text-white transition-colors flex items-center gap-1" title="Rewind 30s (H)">
              <SkipBack size={16} />
              <span className="text-[10px] font-bold">30</span>
            </button>
            <button onClick={() => skip(-10)} className="p-1.5 rounded-full hover:bg-white/10 text-white transition-colors flex items-center gap-1" title="Rewind 10s (J)">
              <SkipBack size={18} />
              <span className="text-[10px] font-bold">10</span>
            </button>
            <button onClick={togglePlay} className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors" title="Play/Pause (Space, K)">
              {isPlaying ? <Pause size={20} /> : <Play size={20} />}
            </button>
            <button onClick={() => skip(10)} className="p-1.5 rounded-full hover:bg-white/10 text-white transition-colors flex items-center gap-1" title="Forward 10s (L)">
              <span className="text-[10px] font-bold">10</span>
              <SkipForward size={18} />
            </button>
            <button onClick={() => skip(30)} className="p-1.5 rounded-full hover:bg-white/10 text-white transition-colors flex items-center gap-1" title="Forward 30s (;)">
              <span className="text-[10px] font-bold">30</span>
              <SkipForward size={16} />
            </button>
            <button 
              onClick={playNext} 
              disabled={!hasNext}
              className="p-1.5 rounded-full hover:bg-white/10 text-white transition-colors disabled:opacity-30 disabled:hover:bg-transparent" 
              title="Next Video (N)"
            >
              <StepForward size={20} />
            </button>
            <span className="text-white text-xs ml-2">{formatDuration(currentTime)} / {formatDuration(duration)}</span>
          </div>

          <div className="flex items-center gap-2">
            {/* Speed */}
            <div className="relative">
              <button onClick={() => setShowSpeedMenu(!showSpeedMenu)} className="px-2 py-1 rounded text-white text-xs hover:bg-white/10">{playbackRate}x</button>
              {showSpeedMenu && (
                <div className="absolute bottom-full right-0 mb-2 bg-sp-surface border border-sp-border rounded-lg shadow-xl py-1 min-w-[70px]">
                  {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(r => (
                    <button key={r} onClick={() => handleSetPlaybackRate(r)}
                      className={`w-full px-3 py-1 text-xs text-left hover:bg-sp-surface-2 ${playbackRate === r ? 'text-accent-main' : 'text-sp-text'}`}>{r}x</button>
                  ))}
                </div>
              )}
            </div>
            {/* Volume */}
            <div className="flex items-center gap-1 group/vol">
              <button onClick={toggleMute} className="p-1.5 rounded-full hover:bg-white/10 text-white">{isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
              <input type="range" min="0" max="1" step="0.05" value={isMuted ? 0 : volume} onChange={handleVolumeChange}
                className="w-0 opacity-0 pointer-events-none group-hover/vol:w-16 group-hover/vol:opacity-100 group-hover/vol:pointer-events-auto transition-all duration-200 accent-accent-main" />
            </div>
            {/* Fullscreen */}
            <button onClick={handleToggleFullscreen} className="p-1.5 rounded-full hover:bg-white/10 text-white">{isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}</button>
          </div>
        </div>
      </div>
    </div>
  );

  const renderPdfSection = () => {
    if (!activePdf || layoutMode === 'none') return null;

    if (layoutMode === 'popup') {
      if (isPopupMinimized) {
        return (
          <div 
            className="absolute z-50 flex items-center gap-2 bg-sp-surface border border-sp-border shadow-xl rounded-lg px-4 py-2 cursor-move hover:bg-sp-surface-2 transition-colors"
            style={{ left: popupPos.x, top: popupPos.y }}
            onMouseDown={handlePopupDragStart}
            onDoubleClick={() => setIsPopupMinimized(false)}
          >
            <FileText size={16} className="text-accent-main" />
            <span className="text-sm font-medium select-none truncate max-w-[150px]">{getDisplayName(activePdf)}</span>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); setIsPopupMinimized(false); }}
              className="p-1 ml-2 rounded hover:bg-sp-bg cursor-pointer"
              title="Restore PDF"
            >
              <Maximize size={14} />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); setLayoutMode('none'); setIsPopupMinimized(false); }}
              className="p-1 rounded hover:bg-sp-bg text-sp-danger cursor-pointer"
              title="Close PDF"
            >
              <X size={14} />
            </button>
          </div>
        );
      }

      return (
        <div 
          className="absolute z-40 rounded-xl overflow-hidden shadow-2xl border border-sp-border bg-sp-bg pdf-viewer-container"
          style={{ 
            left: popupPos.x, 
            top: popupPos.y, 
            width: popupSize.w, 
            height: popupSize.h,
            resize: 'both', 
            minWidth: 300, 
            minHeight: 200,
            maxWidth: '90vw',
            maxHeight: '90vh'
          }}
          onMouseUp={(e) => {
            // Update size after resize via CSS resize handle
            const el = e.currentTarget;
            setPopupSize({ w: el.offsetWidth, h: el.offsetHeight });
          }}
        >
          <PdfViewer 
            pdfEntry={activePdf} 
            onClose={() => { setLayoutMode('none'); setIsPopupMinimized(false); }} 
            onMinimize={() => setIsPopupMinimized(true)}
            onDragStart={handlePopupDragStart}
          />
        </div>
      );
    }

    const styles: React.CSSProperties = {};
    if (layout.dir === 'row') {
      styles.width = `${(layout as any).pdfSize || 50}%`;
      styles.height = '100%';
    } else {
      styles.height = `${(layout as any).pdfSize || 50}%`;
      styles.width = '100%';
    }

    return (
      <div className="pdf-viewer-container border-sp-border shrink-0 min-w-0 min-h-0 overflow-hidden relative" style={{
        ...styles,
        borderLeft: layout.dir === 'row' ? '1px solid #2e2e44' : undefined,
        borderTop: layout.dir === 'col' ? '1px solid #2e2e44' : undefined,
      }}>
        <PdfViewer pdfEntry={activePdf} onClose={() => setLayoutMode('none')} layoutDir={layout.dir} />
      </div>
    );
  };

  const renderDivider = () => {
    if (layoutMode !== 'custom' || !activePdf) return null;
    const isHz = customDirection === 'horizontal';
    
    return (
      <div 
        className={`bg-sp-border hover:bg-accent-main transition-colors flex items-center justify-center relative z-40 ${isHz ? 'w-2 h-full cursor-col-resize' : 'h-2 w-full cursor-row-resize'}`}
        onMouseDown={handleDividerDragStart}
      >
        <div className={`absolute bg-sp-surface border border-sp-border rounded-full flex items-center justify-center p-1 shadow-lg gap-1 ${isHz ? 'flex-col -ml-4' : 'flex-row -mt-4'}`}>
          <button 
            onMouseDown={(e) => { e.stopPropagation(); setIsVideoFirst(!isVideoFirst); }}
            className="p-1 rounded-full hover:bg-sp-surface-2 text-sp-text-secondary cursor-pointer"
            title="Swap Positions"
          >
            <ArrowLeftRight size={14} className={isHz ? '' : 'rotate-90'} />
          </button>
          <div className={`bg-sp-border ${isHz ? 'w-full h-px' : 'h-full w-px'}`} />
          <button 
            onMouseDown={(e) => { e.stopPropagation(); setCustomDirection(d => d === 'horizontal' ? 'vertical' : 'horizontal'); }}
            className="p-1 rounded-full hover:bg-sp-surface-2 text-sp-text-secondary cursor-pointer"
            title="Switch Split Direction"
          >
            {isHz ? <Rows size={14} /> : <Columns size={14} />}
          </button>
        </div>
      </div>
    );
  };

  const toggleReminder = (type: 'tomorrow' | 'sunday' | 'month_end') => {
    const newSet = new Set(selectedReminders);
    if (newSet.has(type)) newSet.delete(type);
    else newSet.add(type);
    setSelectedReminders(newSet);
  };

  const handleSaveReminders = async () => {
    for (const type of Array.from(selectedReminders)) {
      let remindAt = new Date();
      if (type === 'tomorrow') {
        remindAt.setDate(remindAt.getDate() + 1);
        remindAt.setHours(6, 0, 0, 0); // 6 AM tomorrow
      } else if (type === 'sunday') {
        remindAt.setDate(remindAt.getDate() + (7 - remindAt.getDay()));
        remindAt.setHours(6, 0, 0, 0); // 6 AM next Sunday
      } else if (type === 'month_end') {
        remindAt = new Date(remindAt.getFullYear(), remindAt.getMonth() + 1, 0, 6, 0, 0, 0); // 6 AM on last day of month
      }

      await window.electronAPI.addReminder({
        title: reminderTitle || `Review: ${getDisplayName(fileEntry!)}`,
        description: 'Automated review reminder from completed video.',
        remindAt: remindAt.toISOString(),
        courseId: videoPlayer!.courseId
      });
    }

    closeVideo();
  };

  const renderCompletionModal = () => {
    if (!showCompletionModal) return null;
    return (
      <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
        <div className="bg-sp-surface border border-sp-border rounded-2xl p-8 max-w-md w-full shadow-2xl animate-fade-in text-center">
          <div className="w-16 h-16 bg-sp-success/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl text-sp-success">âœ“</span>
          </div>
          <h2 className="text-xl font-bold text-sp-text mb-2">Video Completed!</h2>
          <p className="text-sp-text-secondary mb-4 text-sm">
            You've finished watching this video. Select any automatic reminders you'd like to set for your notes.
          </p>
          
          <div className="text-left mb-6">
            <label className="block text-sm text-sp-text-secondary mb-1">Reminder Name</label>
            <input 
              type="text" 
              value={reminderTitle}
              onChange={(e) => setReminderTitle(e.target.value)}
              className="w-full bg-sp-bg border border-sp-border rounded-lg px-3 py-2 text-sp-text outline-none focus:border-accent-main"
            />
          </div>
          
          <div className="space-y-3 mb-6 text-left">
            <button 
              onClick={() => toggleReminder('tomorrow')} 
              className={`w-full flex items-center justify-between p-3 rounded-lg border transition-all ${selectedReminders.has('tomorrow') ? 'border-accent-main bg-accent-main/10' : 'border-sp-border bg-sp-bg hover:border-accent-main/50'}`}
            >
              <span className="text-sp-text text-sm font-medium">Anytime Tomorrow</span>
              <span className="text-xs text-sp-text-secondary">Remind me tomorrow</span>
            </button>
            <button 
              onClick={() => toggleReminder('sunday')} 
              className={`w-full flex items-center justify-between p-3 rounded-lg border transition-all ${selectedReminders.has('sunday') ? 'border-accent-main bg-accent-main/10' : 'border-sp-border bg-sp-bg hover:border-accent-main/50'}`}
            >
              <span className="text-sp-text text-sm font-medium">Next Sunday</span>
              <span className="text-xs text-sp-text-secondary">Weekly review day</span>
            </button>
            <button 
              onClick={() => toggleReminder('month_end')} 
              className={`w-full flex items-center justify-between p-3 rounded-lg border transition-all ${selectedReminders.has('month_end') ? 'border-accent-main bg-accent-main/10' : 'border-sp-border bg-sp-bg hover:border-accent-main/50'}`}
            >
              <span className="text-sp-text text-sm font-medium">Last Day of Month</span>
              <span className="text-xs text-sp-text-secondary">Monthly recap</span>
            </button>
          </div>

          <div className="flex gap-3">
            <button 
              onClick={closeVideo}
              className="flex-1 py-2.5 rounded-lg font-medium text-sp-text-secondary hover:bg-sp-surface-2 transition-colors"
            >
              Skip
            </button>
            <button 
              onClick={handleSaveReminders}
              disabled={selectedReminders.size === 0}
              className="flex-1 py-2.5 rounded-lg bg-accent-main text-accent-foreground font-medium hover:bg-accent-main-hover disabled:opacity-50 transition-colors"
            >
              Save Selected
            </button>
          </div>
        </div>
      </div>
    );
  };

  const videoFirst = (layout as any).videoFirst !== false;

  return (
    <div className="h-full w-full bg-black relative select-none overflow-hidden flex"
      style={{ flexDirection: layout.dir === 'row' ? 'row' : 'column' }}
    >
      {isGlobalDragging && <div className="fixed inset-0 z-[9999]" style={{ cursor: document.body.style.cursor }} />}
      {renderCompletionModal()}
      {layoutMode === 'popup' || layoutMode === 'none' ? (
        <>
          {renderVideoSection()}
          {renderPdfSection()}
        </>
      ) : videoFirst ? (
        <>
          {renderVideoSection()}
          {renderDivider()}
          {renderPdfSection()}
        </>
      ) : (
        <>
          {renderPdfSection()}
          {renderDivider()}
          {renderVideoSection()}
        </>
      )}
    </div>
  );
}


