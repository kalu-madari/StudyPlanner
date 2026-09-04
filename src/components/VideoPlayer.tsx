import { useState, useRef, useEffect, useCallback } from 'react';
import { useAppStore } from '../stores/appStore';
import { formatDuration, calcProgress, getDisplayName } from '../utils/helpers';
import type { FileEntry } from '../types';
import {
  ArrowLeft, Play, Pause, Volume2, VolumeX, Maximize,
  Minimize, SkipBack, SkipForward, FileText, X, ChevronDown
} from 'lucide-react';

export default function VideoPlayer() {
  const { videoPlayer, closeVideo, loadCourseStats, loadCourseFiles, selectedCourseId } = useAppStore();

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
  const [showPdfPopup, setShowPdfPopup] = useState(false);
  const [selectedPdf, setSelectedPdf] = useState<FileEntry | null>(null);
  const [showPdfSelector, setShowPdfSelector] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);

  const fileEntry = videoPlayer?.fileEntry;
  const siblingPdfs = videoPlayer?.siblingPdfs || [];

  // Load video URL
  useEffect(() => {
    if (fileEntry) {
      window.electronAPI.getVideoUrl(fileEntry.file_path).then(url => {
        setVideoUrl(url);
      });

      // Auto-select PDF if only one
      if (siblingPdfs.length === 1) {
        setSelectedPdf(siblingPdfs[0]);
      }
    }

    return () => {
      if (saveIntervalRef.current) clearInterval(saveIntervalRef.current);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [fileEntry]);

  // Save progress periodically (every 5 seconds)
  useEffect(() => {
    saveIntervalRef.current = setInterval(() => {
      saveProgress();
    }, 5000);

    return () => {
      if (saveIntervalRef.current) clearInterval(saveIntervalRef.current);
    };
  }, []);

  // Check fullscreen state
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
      const result = await window.electronAPI.updateVideoProgress(
        fileEntry.id,
        video.currentTime,
        video.duration
      );
      if (result.isCompleted && !isCompleted) {
        setIsCompleted(true);
        window.electronAPI.showNotification(
          '✅ Video Completed!',
          `You finished watching "${getDisplayName(fileEntry)}"`
        );
      }
    }
  }, [fileEntry, isCompleted]);

  // Video event handlers
  const handleLoadedMetadata = () => {
    if (!videoRef.current || !fileEntry) return;
    const video = videoRef.current;

    setDuration(video.duration);

    // Save duration to DB
    window.electronAPI.setVideoDuration(fileEntry.id, video.duration);

    // Resume from last position
    if (fileEntry.watched_seconds > 0 && fileEntry.watched_seconds < video.duration * 0.98) {
      video.currentTime = fileEntry.watched_seconds;
    }
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    setCurrentTime(videoRef.current.currentTime);
  };

  const handleEnded = async () => {
    setIsPlaying(false);
    if (fileEntry) {
      await window.electronAPI.updateVideoProgress(fileEntry.id, duration, duration);
      setIsCompleted(true);
      window.electronAPI.showNotification(
        '✅ Video Completed!',
        `You finished watching "${getDisplayName(fileEntry)}"`
      );
    }
  };

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vol = parseFloat(e.target.value);
    if (videoRef.current) {
      videoRef.current.volume = vol;
      setVolume(vol);
      setIsMuted(vol === 0);
    }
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
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying) setShowControls(false);
    }, 3000);
  };

  const handleBack = async () => {
    await saveProgress();
    closeVideo();
  };

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    switch (e.key) {
      case ' ':
      case 'k':
        e.preventDefault();
        togglePlay();
        break;
      case 'ArrowLeft':
        skip(-10);
        break;
      case 'ArrowRight':
        skip(10);
        break;
      case 'ArrowUp':
        if (videoRef.current) {
          const newVol = Math.min(1, volume + 0.1);
          videoRef.current.volume = newVol;
          setVolume(newVol);
        }
        break;
      case 'ArrowDown':
        if (videoRef.current) {
          const newVol = Math.max(0, volume - 0.1);
          videoRef.current.volume = newVol;
          setVolume(newVol);
        }
        break;
      case 'm':
        toggleMute();
        break;
      case 'f':
        handleToggleFullscreen();
        break;
      case 'Escape':
        handleBack();
        break;
    }
  }, [isPlaying, volume, isMuted]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  const handleSetPlaybackRate = (rate: number) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = rate;
      setPlaybackRate(rate);
    }
    setShowSpeedMenu(false);
  };

  const handleOpenPdf = (pdf: FileEntry) => {
    window.electronAPI.openExternal(pdf.file_path);
    setShowPdfSelector(false);
  };

  if (!fileEntry) return null;

  const progress = calcProgress(currentTime, duration);
  const showPdfButton = siblingPdfs.length > 0;

  return (
    <div
      className="h-full w-full bg-black relative select-none"
      onMouseMove={handleMouseMove}
      onClick={(e) => {
        if (e.target === e.currentTarget) togglePlay();
      }}
    >
      {/* Video */}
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

      {/* Top Bar - Back & PDF button */}
      <div
        className={`absolute top-0 left-0 right-0 flex items-center justify-between p-4 bg-gradient-to-b from-black/70 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          onClick={handleBack}
          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/40 hover:bg-black/60 text-white transition-colors"
        >
          <ArrowLeft size={20} />
          <span className="text-sm font-medium">Back</span>
        </button>

        <div className="flex items-center gap-3">
          {/* Video title */}
          <span className="text-white text-sm font-medium max-w-md truncate">
            {getDisplayName(fileEntry)}
          </span>

          {isCompleted && (
            <span className="text-xs bg-sp-success/20 text-sp-success px-2 py-1 rounded-full">
              ✓ Completed
            </span>
          )}
        </div>

        {/* PDF Button */}
        <div className="relative">
          {showPdfButton && (
            <>
              {siblingPdfs.length === 1 ? (
                <button
                  onClick={() => handleOpenPdf(siblingPdfs[0])}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/40 hover:bg-black/60 text-white transition-colors"
                >
                  <FileText size={18} />
                  <span className="text-sm">Open PDF</span>
                </button>
              ) : (
                <button
                  onClick={() => setShowPdfSelector(!showPdfSelector)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-black/40 hover:bg-black/60 text-white transition-colors"
                >
                  <FileText size={18} />
                  <span className="text-sm">PDFs ({siblingPdfs.length})</span>
                  <ChevronDown size={14} />
                </button>
              )}

              {/* PDF Selector Dropdown */}
              {showPdfSelector && siblingPdfs.length > 1 && (
                <div className="absolute right-0 top-full mt-2 bg-sp-surface border border-sp-border rounded-lg shadow-2xl py-1 min-w-[250px] z-50">
                  <div className="px-3 py-2 border-b border-sp-border text-xs text-sp-text-secondary font-medium">
                    Select PDF to open
                  </div>
                  {siblingPdfs.map((pdf) => (
                    <button
                      key={pdf.id}
                      onClick={() => handleOpenPdf(pdf)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors text-left"
                    >
                      <FileText size={14} className="text-red-400 shrink-0" />
                      <span className="truncate">{getDisplayName(pdf)}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Bottom Controls */}
      <div
        className={`absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Progress Bar */}
        <div
          ref={progressRef}
          onClick={handleProgressClick}
          className="w-full h-1.5 bg-white/20 rounded-full cursor-pointer mb-4 group hover:h-2.5 transition-all"
        >
          <div
            className="h-full bg-sp-primary rounded-full relative progress-fill"
            style={{ width: `${progress}%` }}
          >
            <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity shadow-lg" />
          </div>
        </div>

        {/* Controls Row */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* Skip Back */}
            <button
              onClick={() => skip(-10)}
              className="p-2 rounded-full hover:bg-white/10 text-white transition-colors"
              title="Back 10s"
            >
              <SkipBack size={20} />
            </button>

            {/* Play/Pause */}
            <button
              onClick={togglePlay}
              className="p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              {isPlaying ? <Pause size={22} /> : <Play size={22} />}
            </button>

            {/* Skip Forward */}
            <button
              onClick={() => skip(10)}
              className="p-2 rounded-full hover:bg-white/10 text-white transition-colors"
              title="Forward 10s"
            >
              <SkipForward size={20} />
            </button>

            {/* Time */}
            <span className="text-white text-sm ml-2">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Playback Speed */}
            <div className="relative">
              <button
                onClick={() => setShowSpeedMenu(!showSpeedMenu)}
                className="px-2 py-1 rounded text-white text-sm hover:bg-white/10 transition-colors"
              >
                {playbackRate}x
              </button>
              {showSpeedMenu && (
                <div className="absolute bottom-full right-0 mb-2 bg-sp-surface border border-sp-border rounded-lg shadow-xl py-1 min-w-[80px]">
                  {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(rate => (
                    <button
                      key={rate}
                      onClick={() => handleSetPlaybackRate(rate)}
                      className={`w-full px-3 py-1.5 text-sm text-left hover:bg-sp-surface-2 transition-colors ${
                        playbackRate === rate ? 'text-sp-primary' : 'text-sp-text'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Volume */}
            <div className="flex items-center gap-2 group/vol">
              <button
                onClick={toggleMute}
                className="p-2 rounded-full hover:bg-white/10 text-white transition-colors"
              >
                {isMuted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={20} />}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                className="w-0 group-hover/vol:w-20 transition-all duration-200 accent-sp-primary"
              />
            </div>

            {/* Fullscreen */}
            <button
              onClick={handleToggleFullscreen}
              className="p-2 rounded-full hover:bg-white/10 text-white transition-colors"
            >
              {isFullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
