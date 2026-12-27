import { useState, useRef, useEffect, useCallback } from 'react';
import { useAppStore } from '../stores/appStore';
import { useLatestRef } from '../hooks/useLatestRef';
import { formatDuration, calcProgress, getDisplayName, getBaseName, createExternalPdfEntry } from '../utils/helpers';
import {
  isEditableTarget,
  hasBlockingModifier,
  isPrimaryAccel,
  isPrimaryOpenSearchShortcut,
  routePdfNavigationKeyDown,
  routePdfNavigationKeyUp,
  routePdfZoomAccelKeyDown,
  routePdfBareZoomKeyDown,
} from '../utils/keyboard';
import PdfViewer, { type PdfCanvasViewerHandle } from './PdfViewer';
import type { FileEntry, LayoutMode } from '../types';
import {
  ArrowLeft, ArrowLeftRight, Play, Pause, Volume2, VolumeX, Maximize,
  Minimize, SkipBack, SkipForward, StepBack, StepForward, FileText, ChevronDown,
  Layout, Columns, Rows, Square, SlidersHorizontal, X, FolderOpen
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

const POPUP_MIN_W = 300;
const POPUP_MIN_H = 200;
const POPUP_HEADER_H = 40;
const POPUP_MINIMIZED_W = 280;

function clampPopupSize(
  size: { w: number; h: number },
  viewportW: number,
  viewportH: number,
): { w: number; h: number } {
  const maxW = Math.max(POPUP_MIN_W, Math.floor(viewportW * 0.9));
  const maxH = Math.max(POPUP_MIN_H, Math.floor(viewportH * 0.9));
  const rawW = Number.isFinite(size.w) ? size.w : POPUP_MIN_W;
  const rawH = Number.isFinite(size.h) ? size.h : POPUP_MIN_H;
  return {
    w: Math.round(Math.max(POPUP_MIN_W, Math.min(maxW, rawW))),
    h: Math.round(Math.max(POPUP_MIN_H, Math.min(maxH, rawH))),
  };
}

function clampPopupPos(
  pos: { x: number; y: number },
  size: { w: number; h: number },
  viewportW: number,
  viewportH: number,
  isMinimized = false,
): { x: number; y: number } {
  const effectiveW = isMinimized
    ? Math.min(POPUP_MINIMIZED_W, viewportW)
    : Math.min(size.w, viewportW);
  const maxX = Math.max(0, viewportW - effectiveW);
  const maxY = Math.max(0, viewportH - POPUP_HEADER_H);
  const rawX = Number.isFinite(pos.x) ? pos.x : 0;
  const rawY = Number.isFinite(pos.y) ? pos.y : 0;
  return {
    x: Math.round(Math.max(0, Math.min(maxX, rawX))),
    y: Math.round(Math.max(0, Math.min(maxY, rawY))),
  };
}


export default function VideoPlayer() {
  const { videoPlayer, closeVideo, courseFiles, openVideo } = useAppStore();

  const videoRef = useRef<HTMLVideoElement>(null);
  const pdfViewerRef = useRef<PdfCanvasViewerHandle | null>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const saveIntervalRef = useRef<ReturnType<typeof setInterval>>();
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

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
  const [popupSize, setPopupSize] = useState(() =>
    clampPopupSize(
      { w: 400, h: Math.min(600, window.innerHeight - 160) },
      window.innerWidth,
      window.innerHeight,
    ),
  );
  const [popupPos, setPopupPos] = useState(() => {
    const initialSize = clampPopupSize(
      { w: 400, h: Math.min(600, window.innerHeight - 160) },
      window.innerWidth,
      window.innerHeight,
    );
    return clampPopupPos(
      { x: window.innerWidth - 420, y: 80 },
      initialSize,
      window.innerWidth,
      window.innerHeight,
      false,
    );
  });
  const [isPopupMinimized, setIsPopupMinimized] = useState(false);
  const popupSizeRef = useLatestRef(popupSize);
  const isPopupMinimizedRef = useLatestRef(isPopupMinimized);
  const isPopupDragging = useRef(false);
  const popupDragOffset = useRef({ x: 0, y: 0 });
  const isPopupResizing = useRef(false);
  const popupResizeStart = useRef({ w: 0, h: 0, x: 0, y: 0 });

  // Custom Divider Drag State
  const isDividerDragging = useRef(false);
  const [isGlobalDragging, setIsGlobalDragging] = useState(false);
  const [dragCursor, setDragCursor] = useState('');

  const restorePopup = useCallback(() => {
    const nextSize = clampPopupSize(popupSizeRef.current, window.innerWidth, window.innerHeight);
    setPopupSize((prev) => (prev.w === nextSize.w && prev.h === nextSize.h ? prev : nextSize));
    setPopupPos((prev) => {
      const next = clampPopupPos(prev, nextSize, window.innerWidth, window.innerHeight, false);
      return prev.x === next.x && prev.y === next.y ? prev : next;
    });
    setIsPopupMinimized(false);
  }, [popupSizeRef]);

  const fileEntry = videoPlayer?.fileEntry;
  const fileEntryId = fileEntry?.id;
  const siblingPdfs = videoPlayer?.siblingPdfs || [];
  const videoPlayerRef = useLatestRef(videoPlayer);
  const isCompletedRef = useLatestRef(isCompleted);

  // Playlist Navigation
  const courseId = videoPlayer?.courseId;
  const playlist = courseId ? (courseFiles[courseId] || []).filter(f => f.file_type === 'video') : [];
  const currentIndex = playlist.findIndex(v => v.id === fileEntry?.id);
  const hasNext = currentIndex >= 0 && currentIndex < playlist.length - 1;
  const hasPrev = currentIndex > 0;
  
  const folderVideos = playlist.filter(v => v.parent_path === fileEntry?.parent_path && v.id !== fileEntry?.id);
  const otherPdfs = siblingPdfs.filter(p => p.id !== activePdf?.id);

  // Load video URL and reset per-video state strictly on video switch
  useEffect(() => {
    const vp = videoPlayerRef.current;
    const entry = vp?.fileEntry;
    if (!entry) return;

    let cancelled = false;
    setVideoUrl('');
    pdfViewerRef.current?.stopAllScrolling();

    window.electronAPI.getVideoUrl(entry.file_path).then((url) => {
      if (!cancelled) setVideoUrl(url);
    }).catch((err) => {
      if (!cancelled) console.error('Failed to load video URL:', err);
    });

    const siblings = vp.siblingPdfs ?? [];
    const videoBaseName = getBaseName(entry.file_path);
    const primaryPdf = siblings.find((pdf) => getBaseName(pdf.file_path) === videoBaseName);
    const nextActivePdf = vp.initialPdf ?? primaryPdf ?? (siblings.length === 1 ? siblings[0] : null);

    const nextLayout = vp.initialLayout ?? 'none';
    setActivePdf(nextActivePdf);
    setLayoutMode(nextLayout);
    if (nextLayout === 'popup') {
      restorePopup();
    } else {
      setIsPopupMinimized(false);
    }
    setIsCompleted(entry.is_completed === 1);
    setShowCompletionModal(false);
    setReminderTitle('');
    setSelectedReminders(new Set());
    setCurrentTime(0);
    setDuration(0);
    setShowLayoutMenu(false);
    setShowPdfSelector(false);
    setShowVideoSelector(false);
    setShowSpeedMenu(false);
    if (vp.initialVideoFirst !== undefined) {
      setIsVideoFirst(vp.initialVideoFirst);
    }

    return () => {
      cancelled = true;
    };
  }, [fileEntryId]);

  // Global drag/resize listeners for Popup and Custom Divider
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isPopupDragging.current) {
        const nextPos = clampPopupPos(
          {
            x: e.clientX - popupDragOffset.current.x,
            y: e.clientY - popupDragOffset.current.y,
          },
          popupSizeRef.current,
          window.innerWidth,
          window.innerHeight,
          isPopupMinimizedRef.current,
        );
        setPopupPos((prev) => (prev.x === nextPos.x && prev.y === nextPos.y ? prev : nextPos));
      } else if (isPopupResizing.current) {
        const nextSize = clampPopupSize(
          {
            w: popupResizeStart.current.w + (e.clientX - popupResizeStart.current.x),
            h: popupResizeStart.current.h + (e.clientY - popupResizeStart.current.y),
          },
          window.innerWidth,
          window.innerHeight,
        );
        setPopupSize((prev) => (prev.w === nextSize.w && prev.h === nextSize.h ? prev : nextSize));
        setPopupPos((prev) => {
          const nextPos = clampPopupPos(prev, nextSize, window.innerWidth, window.innerHeight, false);
          return prev.x === nextPos.x && prev.y === nextPos.y ? prev : nextPos;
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

    const handlePointerEnd = () => {
      if (!isPopupDragging.current && !isPopupResizing.current && !isDividerDragging.current) {
        return;
      }
      isPopupDragging.current = false;
      isPopupResizing.current = false;
      isDividerDragging.current = false;
      setIsGlobalDragging(false);
      setDragCursor('');
      document.body.style.cursor = '';
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handlePointerEnd);
    window.addEventListener('blur', handlePointerEnd);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handlePointerEnd);
      window.removeEventListener('blur', handlePointerEnd);
      document.body.style.cursor = '';
    };
  }, [customDirection, popupSizeRef, isPopupMinimizedRef]);

  // Re-clamp popup dimensions and coordinates whenever the Electron window resizes
  useEffect(() => {
    const handleWindowResize = () => {
      const nextSize = clampPopupSize(
        popupSizeRef.current,
        window.innerWidth,
        window.innerHeight,
      );
      setPopupSize((prev) => (prev.w === nextSize.w && prev.h === nextSize.h ? prev : nextSize));
      setPopupPos((prev) => {
        const nextPos = clampPopupPos(
          prev,
          nextSize,
          window.innerWidth,
          window.innerHeight,
          isPopupMinimizedRef.current,
        );
        return prev.x === nextPos.x && prev.y === nextPos.y ? prev : nextPos;
      });
    };

    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, [popupSizeRef, isPopupMinimizedRef]);

  const handlePopupDragStart = (e: React.MouseEvent) => {
    isPopupDragging.current = true;
    setIsGlobalDragging(true);
    setDragCursor('grabbing');
    document.body.style.cursor = 'grabbing';
    popupDragOffset.current = {
      x: e.clientX - popupPos.x,
      y: e.clientY - popupPos.y
    };
  };

  const handlePopupResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isPopupResizing.current = true;
    popupResizeStart.current = {
      w: popupSizeRef.current.w,
      h: popupSizeRef.current.h,
      x: e.clientX,
      y: e.clientY,
    };
    setIsGlobalDragging(true);
    setDragCursor('nwse-resize');
    document.body.style.cursor = 'nwse-resize';
  };

  const handleDividerDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    isDividerDragging.current = true;
    setIsGlobalDragging(true);
    const cursor = customDirection === 'horizontal' ? 'col-resize' : 'row-resize';
    setDragCursor(cursor);
    document.body.style.cursor = cursor;
  };

  const saveProgress = useCallback(async () => {
    const currentEntry = videoPlayerRef.current?.fileEntry;
    const video = videoRef.current;
    if (!currentEntry || !video) return;
    const savedFileId = currentEntry.id;
    if (video.currentTime > 0 && Number.isFinite(video.duration) && video.duration > 0) {
      const result = await window.electronAPI.updateVideoProgress(savedFileId, video.currentTime, video.duration);
      if (result.isCompleted && videoPlayerRef.current?.fileEntry?.id === savedFileId && !isCompletedRef.current) {
        setIsCompleted(true);
        window.electronAPI.showNotification('✅ Video Completed!', `You finished watching "${getDisplayName(currentEntry)}"`);
      }
    }
  }, [videoPlayerRef, isCompletedRef]);

  const saveProgressRef = useLatestRef(saveProgress);

  const switchToVideo = useCallback(async (nextVideo: FileEntry) => {
    pdfViewerRef.current?.stopAllScrolling();
    await saveProgress();
    if (courseId) await openVideo(nextVideo, courseId);
  }, [courseId, openVideo, saveProgress]);

  const playNext = useCallback(() => {
    if (hasNext) void switchToVideo(playlist[currentIndex + 1]);
  }, [hasNext, playlist, currentIndex, switchToVideo]);

  const playPrev = useCallback(() => {
    if (hasPrev) void switchToVideo(playlist[currentIndex - 1]);
  }, [hasPrev, playlist, currentIndex, switchToVideo]);

  // Save progress every 5s (keep alive across video switches; clear only on unmount)
  useEffect(() => {
    saveIntervalRef.current = setInterval(() => {
      void saveProgressRef.current();
    }, 5000);
    return () => {
      if (saveIntervalRef.current) clearInterval(saveIntervalRef.current);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, []);

  // Re-apply playbackRate onto <video> across rate updates and src swaps
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
      videoRef.current.defaultPlaybackRate = playbackRate;
    }
  }, [playbackRate, videoUrl]);

  useEffect(() => {
    const checkFs = async () => {
      const fs = await window.electronAPI.isFullscreen();
      setIsFullscreen(fs);
    };
    checkFs();
  }, []);

  const handleLoadedMetadata = () => {
    if (!videoRef.current || !fileEntry) return;
    const video = videoRef.current;
    setDuration(video.duration);
    window.electronAPI.setVideoDuration(fileEntry.id, video.duration);
    video.playbackRate = playbackRate;
    video.defaultPlaybackRate = playbackRate;
    video.volume = volume;
    video.muted = isMuted;
    if (fileEntry.watched_seconds > 0 && fileEntry.watched_seconds < video.duration * 0.98) {
      video.currentTime = fileEntry.watched_seconds;
    }
  };

  const handleTimeUpdate = () => { if (videoRef.current) setCurrentTime(videoRef.current.currentTime); };

  const handleEnded = async () => {
    setIsPlaying(false);
    if (fileEntry) {
      const video = videoRef.current;
      const dur = video && Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;
      if (dur > 0) {
        await window.electronAPI.updateVideoProgress(fileEntry.id, dur, dur);
      }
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

  const adjustVolume = (delta: number) => {
    const video = videoRef.current;
    const next = Math.round(Math.max(0, Math.min(1, volume + delta)) * 100) / 100;
    if (video) {
      video.volume = next;
      if (delta > 0 && next > 0 && (isMuted || video.muted)) {
        video.muted = false;
        setIsMuted(false);
      } else if (next === 0 && !video.muted) {
        video.muted = true;
        setIsMuted(true);
      }
    } else {
      if (delta > 0 && next > 0 && isMuted) setIsMuted(false);
      else if (next === 0 && !isMuted) setIsMuted(true);
    }
    setVolume(next);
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
    const video = videoRef.current;
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;
    const target = video.currentTime + seconds;
    video.currentTime = dur > 0 ? Math.max(0, Math.min(dur, target)) : Math.max(0, target);
  };

  const handleToggleFullscreen = async () => {
    const result = await window.electronAPI.toggleFullscreen();
    setIsFullscreen(result);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const last = lastPointerRef.current;
    if (last && last.x === e.clientX && last.y === e.clientY) return;
    lastPointerRef.current = { x: e.clientX, y: e.clientY };

    setShowControls(true);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    controlsTimeoutRef.current = setTimeout(() => { if (isPlaying) setShowControls(false); }, 3000);
  };

  const handleVideoClick = (e: React.MouseEvent<HTMLVideoElement>) => {
    lastPointerRef.current = { x: e.clientX, y: e.clientY };
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    const next = !showControls;
    setShowControls(next);
    if (next && isPlaying) {
      controlsTimeoutRef.current = setTimeout(() => { setShowControls(false); }, 3000);
    }
  };

  const handleBack = async () => {
    pdfViewerRef.current?.stopAllScrolling();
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
    const next = Math.round(Math.max(0.5, Math.min(2, rate)) * 100) / 100;
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
      videoRef.current.defaultPlaybackRate = next;
    }
    setPlaybackRate(next);
    setShowSpeedMenu(false);
  };

  const adjustPlaybackRate = (delta: number) => {
    handleSetPlaybackRate(playbackRate + delta);
  };

  const openPdfInLayout = (pdf: FileEntry, mode: LayoutMode) => {
    setActivePdf(pdf);
    setLayoutMode(mode);
    if (mode === 'popup') {
      restorePopup();
    } else {
      setIsPopupMinimized(false);
    }
    setShowPdfSelector(false);
    setShowLayoutMenu(false);
  };

  const handleBrowsePdf = async () => {
    setShowPdfSelector(false);
    setShowLayoutMenu(false);
    try {
      const pickedPath = await window.electronAPI.selectPdf();
      if (!pickedPath) return;
      const entry = createExternalPdfEntry(pickedPath, courseId ?? 0);
      setActivePdf(entry);
      if (layoutMode === 'none') {
        setShowLayoutMenu(true);
      }
    } catch (err) {
      console.error('Failed to browse PDF:', err);
    }
  };

  const handlePdfButtonClick = () => {
    if (siblingPdfs.length === 0 && !activePdf) {
      void handleBrowsePdf();
      return;
    }
    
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
    
    if (!activePdf) {
      const videoBaseName = fileEntry?.file_path ? getBaseName(fileEntry.file_path) : '';
      const primaryPdf = siblingPdfs.find(pdf => getBaseName(pdf.file_path) === videoBaseName);
      setActivePdf(primaryPdf || siblingPdfs[0]);
    }
    
    setLayoutMode(mode);
    if (mode === 'popup') {
      restorePopup();
    } else {
      setIsPopupMinimized(false);
    }
  };

  // Centralized document keyboard router (useLatestRef prevents stale closures & churn)
  const handleDocumentKeyDown = (e: KeyboardEvent) => {
    if (!fileEntry) return;
    const isPdfActive = layoutMode !== 'none' && !!activePdf && !isPopupMinimized;
    const key = e.key.toLowerCase();

    // 1. Ctrl+F / Cmd+F opens PDF search stub (even from editable inputs)
    if (!showCompletionModal && isPdfActive && isPrimaryOpenSearchShortcut(e)) {
      e.preventDefault();
      pdfViewerRef.current?.openSearch();
      return;
    }

    // 2. Ctrl/Cmd + =, +, -, 0 (and numpad variants) zoom/reset PDF even from inputs
    if (!showCompletionModal && isPdfActive && routePdfZoomAccelKeyDown(e, pdfViewerRef.current)) {
      return;
    }

    // 2b. Ctrl/Cmd + D toggles bookmark on current PDF page
    if (!showCompletionModal && isPdfActive && isPrimaryAccel(e) && !e.shiftKey && key === 'd') {
      e.preventDefault();
      pdfViewerRef.current?.toggleCurrentPageBookmark();
      return;
    }

    // 3. Escape hierarchy (runs even from completion-modal input)
    if (e.key === 'Escape') {
      e.preventDefault();
      if (showCompletionModal) {
        setShowCompletionModal(false);
      } else if (isPdfActive && pdfViewerRef.current?.cancelPageJump()) {
        // Layer 1: Jump-to-page edit cancelled
      } else if (isPdfActive && pdfViewerRef.current?.closeSearch()) {
        // Layer 2: Search bar closed
      } else {
        const hadHostMenu = showLayoutMenu || showPdfSelector || showVideoSelector || showSpeedMenu;
        const closedToolbarMenu = isPdfActive ? (pdfViewerRef.current?.closeToolbarMenus() ?? false) : false;
        if (hadHostMenu || closedToolbarMenu) {
          // Layer 3: Dismiss host dropdowns and toolbar zoom popover together
          setShowLayoutMenu(false);
          setShowPdfSelector(false);
          setShowVideoSelector(false);
          setShowSpeedMenu(false);
        } else if (layoutMode !== 'none') {
          // Layer 4: Close PDF overlay/split
          pdfViewerRef.current?.stopAllScrolling();
          setLayoutMode('none');
          setIsPopupMinimized(false);
        } else {
          // Layer 5: Navigate back
          void handleBack();
        }
      }
      return;
    }

    // 4. Block single-key shortcuts inside completion modal or editable targets
    if (showCompletionModal || isEditableTarget(e.target)) return;

    // 5. Modifier chords (never fall through to single-key shortcuts)
    if (hasBlockingModifier(e)) {
      if (isPrimaryAccel(e) && e.shiftKey && key === 'p') {
        e.preventDefault();
        autoOpenPdfMode('popup');
      } else if (isPrimaryAccel(e) && !e.shiftKey && key === 'p') {
        e.preventDefault();
        handlePdfButtonClick();
      } else if (isPrimaryAccel(e) && e.shiftKey && key === 'c') {
        e.preventDefault();
        autoOpenPdfMode('custom');
      }
      return;
    }

    // 6. Bare PDF zoom keys (+, =, - and numpad variants)
    if (isPdfActive && routePdfBareZoomKeyDown(e, pdfViewerRef.current)) {
      return;
    }

    // 7. PDF navigation keys (ArrowUp/ArrowDown/PageUp/PageDown/Home/End)
    if (isPdfActive && routePdfNavigationKeyDown(e, pdfViewerRef.current)) {
      return;
    }

    // 8. Volume keys (Shift+Arrow when PDF visible; plain Arrow otherwise)
    if (isPdfActive) {
      if (e.shiftKey && e.key === 'ArrowUp') {
        e.preventDefault();
        adjustVolume(0.1);
        return;
      }
      if (e.shiftKey && e.key === 'ArrowDown') {
        e.preventDefault();
        adjustVolume(-0.1);
        return;
      }
    } else {
      if (!e.shiftKey && e.key === 'ArrowUp') {
        e.preventDefault();
        adjustVolume(0.1);
        return;
      }
      if (!e.shiftKey && e.key === 'ArrowDown') {
        e.preventDefault();
        adjustVolume(-0.1);
        return;
      }
    }

    // 9. Speed keys ([ / ])
    if (!e.shiftKey && e.key === '[') {
      e.preventDefault();
      adjustPlaybackRate(-0.25);
      return;
    }
    if (!e.shiftKey && e.key === ']') {
      e.preventDefault();
      adjustPlaybackRate(0.25);
      return;
    }

    // 10. Bare single-key video shortcuts (guard !e.shiftKey; preserve CapsLock folding)
    if (e.shiftKey) return;
    switch (key) {
      case ' ':
      case 'k':
        e.preventDefault();
        togglePlay();
        break;
      case 'arrowleft':
      case 'j':
        skip(-10);
        break;
      case 'arrowright':
      case 'l':
        skip(10);
        break;
      case 'h':
        skip(-30);
        break;
      case ';':
        skip(30);
        break;
      case 'n':
        if (hasNext) void switchToVideo(playlist[currentIndex + 1]);
        break;
      case 'p':
        if (hasPrev) void switchToVideo(playlist[currentIndex - 1]);
        break;
      case 'm':
        toggleMute();
        break;
      case 'f':
        void handleToggleFullscreen();
        break;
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
        src={videoUrl || undefined}
        className="w-full h-full object-contain"
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onClick={handleVideoClick}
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
                      <button key={video.id} onClick={() => { void switchToVideo(video); setShowVideoSelector(false); }}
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
            <button onClick={() => { pdfViewerRef.current?.stopAllScrolling(); setLayoutMode('none'); setIsPopupMinimized(false); }} className="flex items-center gap-1 px-2 py-1.5 rounded-lg bg-red-500/30 hover:bg-red-500/50 text-white transition-colors text-sm">
              <X size={14} />
              Close PDF
            </button>
          )}
          <button onClick={handlePdfButtonClick} className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black/40 hover:bg-black/60 text-white transition-colors text-sm">
            {siblingPdfs.length === 0 && !activePdf ? (
              <>
                <FolderOpen size={16} />
                Browse PDF
              </>
            ) : (
              <>
                <FileText size={16} />
                {isPdfVisible ? 'Layout' : 'PDF'}
                {siblingPdfs.length > 1 && !isPdfVisible && <span className="ml-1 text-xs opacity-70">({siblingPdfs.length})</span>}
              </>
            )}
          </button>

          {/* PDF Selector Dropdown */}
          {showPdfSelector && (
            <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-1 min-w-[250px] z-50">
              <div className="px-3 py-2 border-b border-sp-border text-xs text-sp-text-secondary font-medium">Select PDF</div>
              <div className="max-h-[300px] overflow-y-auto">
                {siblingPdfs.map((pdf) => (
                  <button key={pdf.id} onClick={() => handleSelectPdfThenLayout(pdf)}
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
              <div className="border-t border-sp-border mt-2 pt-1">
                {siblingPdfs.length > 1 && (
                  <button onClick={() => { setShowLayoutMenu(false); setShowPdfSelector(true); }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-sp-surface-2 transition-colors text-left text-sp-text-secondary hover:text-sp-text">
                    <FileText size={14} className="shrink-0" />
                    <span>Other PDFs ({siblingPdfs.length - 1})</span>
                  </button>
                )}
                <button onClick={() => void handleBrowsePdf()}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm hover:bg-sp-surface-2 transition-colors text-left text-accent-main">
                  <FolderOpen size={14} className="shrink-0" />
                  <span>Browse other PDF...</span>
                </button>
              </div>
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
              <button onClick={() => setShowSpeedMenu(!showSpeedMenu)} className="px-2 py-1 rounded text-white text-xs hover:bg-white/10" title="Playback Speed ([ / ])">{playbackRate}x</button>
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
      return (
        <>
          <div
            className="absolute z-40 rounded-xl overflow-hidden shadow-2xl border border-sp-border bg-sp-bg pdf-viewer-container"
            aria-hidden={isPopupMinimized || undefined}
            style={{
              display: isPopupMinimized ? 'none' : 'block',
              left: popupPos.x,
              top: popupPos.y,
              width: popupSize.w,
              height: popupSize.h,
              minWidth: POPUP_MIN_W,
              minHeight: POPUP_MIN_H,
              maxWidth: '90vw',
              maxHeight: '90vh'
            }}
          >
            <PdfViewer
              ref={pdfViewerRef}
              pdfEntry={activePdf}
              onClose={() => { pdfViewerRef.current?.stopAllScrolling(); setLayoutMode('none'); setIsPopupMinimized(false); }}
              onMinimize={() => { pdfViewerRef.current?.stopAllScrolling(); setIsPopupMinimized(true); }}
              onDragStart={handlePopupDragStart}
            />
            {!isPopupMinimized && (
              <div
                role="separator"
                aria-label="Resize PDF popup"
                title="Resize PDF Popup"
                onMouseDown={handlePopupResizeStart}
                className="absolute bottom-0 right-0 z-50 flex h-4 w-4 cursor-nwse-resize items-end justify-end p-0.5 text-zinc-400/80 hover:text-zinc-700"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className="pointer-events-none">
                  <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
                </svg>
              </div>
            )}
          </div>

          {isPopupMinimized && (
            <div
              className="absolute z-50 flex items-center gap-2 bg-sp-surface border border-sp-border shadow-xl rounded-lg px-4 py-2 cursor-move hover:bg-sp-surface-2 transition-colors"
              style={{ left: popupPos.x, top: popupPos.y }}
              onMouseDown={handlePopupDragStart}
              onDoubleClick={restorePopup}
            >
              <FileText size={16} className="text-accent-main" />
              <span className="text-sm font-medium select-none truncate max-w-[150px]">{getDisplayName(activePdf)}</span>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); restorePopup(); }}
                className="p-1 ml-2 rounded hover:bg-sp-bg cursor-pointer"
                title="Restore PDF"
              >
                <Maximize size={14} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => { e.stopPropagation(); pdfViewerRef.current?.stopAllScrolling(); setLayoutMode('none'); setIsPopupMinimized(false); }}
                className="p-1 rounded hover:bg-sp-bg text-sp-danger cursor-pointer"
                title="Close PDF"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </>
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
        <PdfViewer ref={pdfViewerRef} pdfEntry={activePdf} onClose={() => { pdfViewerRef.current?.stopAllScrolling(); setLayoutMode('none'); }} layoutDir={layout.dir} />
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
      {isGlobalDragging && <div className="fixed inset-0 z-[9999]" style={{ cursor: dragCursor || document.body.style.cursor }} />}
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


