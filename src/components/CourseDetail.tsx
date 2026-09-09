import { useEffect, useState, useMemo } from 'react';
import { useAppStore } from '../stores/appStore';
import { getDisplayName, formatDuration, calcProgress, formatDurationHuman } from '../utils/helpers';
import EditableTitle from './EditableTitle';
import type { FileEntry } from '../types';
import {
  ArrowLeft, Video, FileText, FolderOpen, Play,
  CheckCircle2, Trash2, RefreshCw, MoreVertical, ChevronRight
} from 'lucide-react';

export default function CourseDetail() {
  const {
    selectedCourseId, courses, courseFiles, courseStats,
    loadCourseFiles, loadCourseStats, loadCourses,
    openVideo, setView, deleteCourse
  } = useAppStore();

  // Current folder path for drill-in navigation. null = root
  const [currentFolderPath, setCurrentFolderPath] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);

  const course = courses.find(c => c.id === selectedCourseId);
  const files = selectedCourseId ? courseFiles[selectedCourseId] || [] : [];
  const stats = selectedCourseId ? courseStats[selectedCourseId] : null;

  useEffect(() => {
    if (selectedCourseId) {
      loadCourseFiles(selectedCourseId);
      loadCourseStats(selectedCourseId);
    }
    // Reset to root when switching courses
    setCurrentFolderPath(null);
  }, [selectedCourseId]);

  // Get items for the current folder level only
  const currentItems = useMemo(() => {
    return files
      .filter(f => (f.parent_path || null) === currentFolderPath)
      .sort((a, b) => {
        // Folders first, then files
        if (a.file_type === 'folder' && b.file_type !== 'folder') return -1;
        if (a.file_type !== 'folder' && b.file_type === 'folder') return 1;
        return a.sort_order - b.sort_order;
      });
  }, [files, currentFolderPath]);

  // Build breadcrumb trail
  const breadcrumbs = useMemo(() => {
    const crumbs: { label: string; path: string | null }[] = [
      { label: course?.custom_title || 'Course', path: null }
    ];

    if (currentFolderPath) {
      // Walk up from currentFolderPath to build breadcrumbs
      const parts = currentFolderPath.split(/[/\\]/);
      let accumulated = '';
      for (let i = 0; i < parts.length; i++) {
        accumulated = i === 0 ? parts[i] : accumulated + '\\' + parts[i];
        const entry = files.find(f => f.relative_path === accumulated || f.relative_path === accumulated.replace(/\\/g, '/'));
        crumbs.push({
          label: entry ? getDisplayName(entry) : parts[i],
          path: entry?.relative_path || accumulated,
        });
      }
    }
    return crumbs;
  }, [currentFolderPath, files, course]);

  // Calculate stats for a folder
  const getFolderStats = (folderPath: string) => {
    const descendants = files.filter(
      f => f.file_type === 'video' && f.parent_path !== null &&
        (f.parent_path === folderPath || f.parent_path.startsWith(folderPath + '/') || f.parent_path.startsWith(folderPath + '\\'))
    );
    const totalDuration = descendants.reduce((s, f) => s + (f.duration_seconds || 0), 0);
    const totalWatched = descendants.reduce((s, f) => s + (f.watched_seconds || 0), 0);
    const totalVideos = descendants.length;
    const completedVideos = descendants.filter(f => f.is_completed === 1).length;
    return { totalDuration, totalWatched, totalVideos, completedVideos };
  };

  const handleTitleUpdate = async (fileId: number, newTitle: string) => {
    await window.electronAPI.updateFileTitle(fileId, newTitle);
    if (selectedCourseId) loadCourseFiles(selectedCourseId);
  };

  const handleCourseTitleUpdate = async (newTitle: string) => {
    if (!selectedCourseId) return;
    await window.electronAPI.updateCourseTitle(selectedCourseId, newTitle);
    loadCourses();
  };

  const handleRescan = async () => {
    if (!selectedCourseId) return;
    await window.electronAPI.rescanCourse(selectedCourseId);
    loadCourseFiles(selectedCourseId);
    loadCourseStats(selectedCourseId);
    loadCourses();
    setShowMenu(false);
  };

  const handleDeleteCourse = async () => {
    if (!selectedCourseId) return;
    if (confirm('Remove this course? (Files won\'t be deleted from disk)')) {
      await deleteCourse(selectedCourseId);
      setView('courses');
    }
    setShowMenu(false);
  };

  const navigateToFolder = (folderPath: string) => {
    setCurrentFolderPath(folderPath);
  };

  const navigateBack = () => {
    if (currentFolderPath === null) {
      // At root, go back to courses list
      setView('courses');
      return;
    }
    // Go up one level
    const parentEntry = files.find(f => f.relative_path === currentFolderPath);
    setCurrentFolderPath(parentEntry?.parent_path || null);
  };

  const progress = stats ? calcProgress(stats.totalWatched || 0, stats.totalDuration || 0) : 0;

  if (!course) {
    return (
      <div className="h-full flex items-center justify-center">
        <p className="text-sp-text-secondary">Course not found</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto pt-[52px] px-8 pb-8">
      {/* Back + Header */}
      <div className="flex items-center gap-4 mb-4">
        <button
          onClick={navigateBack}
          className="p-2 rounded-lg hover:bg-sp-surface text-sp-text-secondary hover:text-sp-text transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          {currentFolderPath === null ? (
            <EditableTitle
              value={course.custom_title || 'Untitled Course'}
              onSave={handleCourseTitleUpdate}
              className="text-2xl font-bold text-sp-text"
            />
          ) : (
            <span className="text-2xl font-bold text-sp-text">
              {getDisplayName(files.find(f => f.relative_path === currentFolderPath) || { custom_title: null, relative_path: currentFolderPath } as FileEntry)}
            </span>
          )}
        </div>
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="p-2 rounded-lg hover:bg-sp-surface text-sp-text-secondary hover:text-sp-text transition-colors"
          >
            <MoreVertical size={20} />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-full mt-1 bg-sp-surface border border-sp-border rounded-lg shadow-xl py-1 z-50 min-w-[160px]">
              <button
                onClick={handleRescan}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-sp-text hover:bg-sp-surface-2 transition-colors"
              >
                <RefreshCw size={14} />
                Rescan Folder
              </button>
              <button
                onClick={handleDeleteCourse}
                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-sp-danger hover:bg-sp-surface-2 transition-colors"
              >
                <Trash2 size={14} />
                Remove Course
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Breadcrumbs */}
      <div className="flex items-center gap-1 mb-6 text-sm flex-wrap">
        {breadcrumbs.map((crumb, idx) => (
          <div key={idx} className="flex items-center gap-1">
            {idx > 0 && <ChevronRight size={14} className="text-sp-text-secondary" />}
            <button
              onClick={() => setCurrentFolderPath(crumb.path)}
              className={`px-2 py-0.5 rounded transition-colors ${
                idx === breadcrumbs.length - 1
                  ? 'text-accent-main font-medium'
                  : 'text-sp-text-secondary hover:text-sp-text hover:bg-sp-surface'
              }`}
            >
              {crumb.label}
            </button>
          </div>
        ))}
      </div>

      {/* Course Stats Bar (only at root) */}
      {currentFolderPath === null && stats && (
        <div className="bg-sp-surface rounded-xl border border-sp-border p-5 mb-6">
          <div className="flex items-center gap-6 mb-3">
            <span className="flex items-center gap-1.5 text-sm text-sp-text-secondary">
              <Video size={15} />
              {stats.completedVideos}/{stats.totalVideos} videos
            </span>
            <span className="flex items-center gap-1.5 text-sm text-sp-text-secondary">
              <FileText size={15} />
              {stats.totalPdfs} PDFs
            </span>
            <span className="flex items-center gap-1.5 text-sm text-sp-text-secondary">
              <Play size={15} />
              {formatDurationHuman(stats.totalWatched || 0)} / {formatDurationHuman(stats.totalDuration || 0)}
            </span>
            <span className="ml-auto text-sm font-medium text-sp-text">{progress}%</span>
          </div>
          <div className="h-2.5 bg-sp-bg rounded-full overflow-hidden">
            <div
              className="h-full rounded-full progress-fill"
              style={{
                width: `${progress}%`,
                backgroundColor: progress === 100 ? '#00b894' : '#6c5ce7',
              }}
            />
          </div>
        </div>
      )}

      {/* Items Grid */}
      <div className="space-y-1">
        {currentItems.length === 0 ? (
          <div className="text-center py-12">
            <FolderOpen size={40} className="mx-auto text-sp-text-secondary mb-3 opacity-40" />
            <p className="text-sp-text-secondary text-sm">No video or PDF files found here</p>
          </div>
        ) : (
          currentItems.map((entry) => {
            if (entry.file_type === 'folder') {
              const folderStats = getFolderStats(entry.relative_path);
              const folderProgress = calcProgress(folderStats.totalWatched, folderStats.totalDuration);

              return (
                <div
                  key={entry.id}
                  onClick={() => navigateToFolder(entry.relative_path)}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl bg-sp-surface border border-sp-border hover:border-accent-main/40 cursor-pointer transition-all group"
                >
                  <div className="w-10 h-10 rounded-lg bg-accent-main/15 text-accent-main flex items-center justify-center shrink-0 group-hover:bg-accent-main group-hover:text-accent-foreground transition-colors">
                    <FolderOpen size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <EditableTitle
                      value={getDisplayName(entry)}
                      onSave={(v) => handleTitleUpdate(entry.id, v)}
                      className="text-sm font-medium text-sp-text"
                    />
                    <div className="flex items-center gap-3 mt-1 text-xs text-sp-text-secondary">
                      {folderStats.totalVideos > 0 && (
                        <span>{folderStats.completedVideos}/{folderStats.totalVideos} videos</span>
                      )}
                      {folderStats.totalDuration > 0 && (
                        <span>{formatDurationHuman(folderStats.totalDuration)}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {folderStats.totalDuration > 0 && (
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-1.5 bg-sp-bg rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full progress-fill"
                            style={{
                              width: `${folderProgress}%`,
                              backgroundColor: folderProgress === 100 ? '#00b894' : '#6c5ce7',
                            }}
                          />
                        </div>
                        <span className="text-xs text-sp-text-secondary w-8 text-right">{folderProgress}%</span>
                      </div>
                    )}
                    <ChevronRight size={16} className="text-sp-text-secondary opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                </div>
              );
            }

            if (entry.file_type === 'video') {
              const vidProgress = calcProgress(entry.watched_seconds, entry.duration_seconds);

              return (
                <div
                  key={entry.id}
                  onClick={() => openVideo(entry, selectedCourseId!)}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl bg-sp-surface border border-sp-border hover:border-accent-main/40 cursor-pointer transition-all group"
                >
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    entry.is_completed
                      ? 'bg-sp-success/15 text-sp-success'
                      : 'bg-accent-main/15 text-accent-main'
                  }`}>
                    {entry.is_completed ? <CheckCircle2 size={20} /> : <Play size={18} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <EditableTitle
                      value={getDisplayName(entry)}
                      onSave={(v) => handleTitleUpdate(entry.id, v)}
                      className="text-sm font-medium text-sp-text"
                    />
                    {entry.duration_seconds > 0 && (
                      <div className="text-xs text-sp-text-secondary mt-1">
                        {formatDuration(entry.watched_seconds)} / {formatDuration(entry.duration_seconds)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {entry.duration_seconds > 0 && (
                      <div className="flex items-center gap-2">
                        <div className="w-24 h-1.5 bg-sp-bg rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full progress-fill"
                            style={{
                              width: `${vidProgress}%`,
                              backgroundColor: entry.is_completed ? '#00b894' : '#6c5ce7',
                            }}
                          />
                        </div>
                        <span className="text-xs text-sp-text-secondary w-14 text-right">
                          {formatDuration(entry.duration_seconds)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            }

            if (entry.file_type === 'pdf') {
              return (
                <div
                  key={entry.id}
                  onClick={() => window.electronAPI.openExternal(entry.file_path)}
                  className="flex items-center gap-3 px-4 py-3 rounded-xl bg-sp-surface border border-sp-border hover:border-red-500/30 cursor-pointer transition-all group"
                >
                  <div className="w-10 h-10 rounded-lg bg-red-500/15 text-red-400 flex items-center justify-center shrink-0">
                    <FileText size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <EditableTitle
                      value={getDisplayName(entry)}
                      onSave={(v) => handleTitleUpdate(entry.id, v)}
                      className="text-sm font-medium text-sp-text"
                    />
                  </div>
                  <span className="text-xs text-sp-text-secondary">PDF</span>
                </div>
              );
            }

            return null;
          })
        )}
      </div>
    </div>
  );
}
