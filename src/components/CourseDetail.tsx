import { useEffect, useState, useCallback } from 'react';
import { useAppStore } from '../stores/appStore';
import { buildTree, getDisplayName, formatDuration, calcProgress, formatDurationHuman } from '../utils/helpers';
import EditableTitle from './EditableTitle';
import type { FileEntry, TreeNode } from '../types';
import {
  ArrowLeft, ChevronRight, ChevronDown, Video, FileText,
  FolderOpen, Folder, Play, CheckCircle2, Trash2, RefreshCw,
  MoreVertical
} from 'lucide-react';

export default function CourseDetail() {
  const {
    selectedCourseId, courses, courseFiles, courseStats,
    loadCourseFiles, loadCourseStats, loadCourses,
    openVideo, setView, deleteCourse
  } = useAppStore();

  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [showMenu, setShowMenu] = useState(false);

  const course = courses.find(c => c.id === selectedCourseId);
  const files = selectedCourseId ? courseFiles[selectedCourseId] || [] : [];
  const stats = selectedCourseId ? courseStats[selectedCourseId] : null;

  useEffect(() => {
    if (selectedCourseId) {
      loadCourseFiles(selectedCourseId);
      loadCourseStats(selectedCourseId);
    }
  }, [selectedCourseId]);

  // Auto-expand all folders on initial load
  useEffect(() => {
    if (files.length > 0) {
      const folders = files.filter(f => f.file_type === 'folder').map(f => f.relative_path);
      setExpandedFolders(new Set(folders));
    }
  }, [files]);

  const toggleFolder = useCallback((path: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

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

  const tree = buildTree(files);
  const progress = stats ? calcProgress(stats.totalWatched || 0, stats.totalDuration || 0) : 0;

  const renderNode = (node: TreeNode, depth: number = 0) => {
    const isFolder = node.type === 'folder';
    const isVideo = node.type === 'video';
    const isPdf = node.type === 'pdf';
    const isExpanded = expandedFolders.has(node.relativePath);
    const entry = node.entry;

    if (isFolder) {
      // Calculate folder-level stats
      const folderVideos = files.filter(
        f => f.file_type === 'video' && f.parent_path === node.relativePath
      );
      const folderDuration = folderVideos.reduce((sum, v) => sum + (v.duration_seconds || 0), 0);
      const folderWatched = folderVideos.reduce((sum, v) => sum + (v.watched_seconds || 0), 0);
      const folderProgress = calcProgress(folderWatched, folderDuration);

      return (
        <div key={node.relativePath}>
          <button
            onClick={() => toggleFolder(node.relativePath)}
            className="w-full flex items-center gap-2 px-3 py-2 hover:bg-sp-surface-2 rounded-lg transition-colors group"
            style={{ paddingLeft: `${12 + depth * 20}px` }}
          >
            {isExpanded ? (
              <ChevronDown size={16} className="text-sp-text-secondary shrink-0" />
            ) : (
              <ChevronRight size={16} className="text-sp-text-secondary shrink-0" />
            )}
            {isExpanded ? (
              <FolderOpen size={18} className="text-sp-warning shrink-0" />
            ) : (
              <Folder size={18} className="text-sp-warning shrink-0" />
            )}
            <span className="flex-1 text-left">
              {entry ? (
                <EditableTitle
                  value={node.displayName}
                  onSave={(v) => handleTitleUpdate(node.id, v)}
                  className="text-sm text-sp-text font-medium"
                />
              ) : (
                <span className="text-sm text-sp-text font-medium">{node.displayName}</span>
              )}
            </span>
            {folderDuration > 0 && (
              <span className="text-xs text-sp-text-secondary">
                {folderProgress}% · {formatDurationHuman(folderDuration)}
              </span>
            )}
          </button>
          {isExpanded && (
            <div>
              {node.children.map(child => renderNode(child, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    if (isVideo && entry) {
      const vidProgress = calcProgress(entry.watched_seconds, entry.duration_seconds);

      return (
        <button
          key={node.relativePath}
          onClick={() => openVideo(entry, selectedCourseId!)}
          className="w-full flex items-center gap-2 px-3 py-2 hover:bg-sp-surface-2 rounded-lg transition-colors group"
          style={{ paddingLeft: `${12 + depth * 20}px` }}
        >
          <div className={`shrink-0 w-6 h-6 rounded flex items-center justify-center ${
            entry.is_completed
              ? 'bg-sp-success/20 text-sp-success'
              : 'bg-sp-primary/20 text-sp-primary'
          }`}>
            {entry.is_completed ? <CheckCircle2 size={14} /> : <Play size={12} />}
          </div>
          <div className="flex-1 text-left min-w-0">
            <EditableTitle
              value={node.displayName}
              onSave={(v) => handleTitleUpdate(node.id, v)}
              className="text-sm text-sp-text truncate block"
            />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {entry.duration_seconds > 0 && (
              <>
                <div className="w-20 h-1.5 bg-sp-bg rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full progress-fill"
                    style={{
                      width: `${vidProgress}%`,
                      backgroundColor: entry.is_completed ? '#00b894' : '#6c5ce7',
                    }}
                  />
                </div>
                <span className="text-xs text-sp-text-secondary w-12 text-right">
                  {formatDuration(entry.duration_seconds)}
                </span>
              </>
            )}
          </div>
        </button>
      );
    }

    if (isPdf && entry) {
      return (
        <button
          key={node.relativePath}
          onClick={() => window.electronAPI.openExternal(entry.file_path)}
          className="w-full flex items-center gap-2 px-3 py-2 hover:bg-sp-surface-2 rounded-lg transition-colors group"
          style={{ paddingLeft: `${12 + depth * 20}px` }}
        >
          <div className="shrink-0 w-6 h-6 rounded bg-red-500/20 text-red-400 flex items-center justify-center">
            <FileText size={14} />
          </div>
          <div className="flex-1 text-left min-w-0">
            <EditableTitle
              value={node.displayName}
              onSave={(v) => handleTitleUpdate(node.id, v)}
              className="text-sm text-sp-text truncate block"
            />
          </div>
          <span className="text-xs text-sp-text-secondary">PDF</span>
        </button>
      );
    }

    return null;
  };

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
      <div className="flex items-center gap-4 mb-6">
        <button
          onClick={() => setView('courses')}
          className="p-2 rounded-lg hover:bg-sp-surface text-sp-text-secondary hover:text-sp-text transition-colors"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <EditableTitle
            value={course.custom_title || 'Untitled Course'}
            onSave={handleCourseTitleUpdate}
            className="text-2xl font-bold text-sp-text"
          />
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

      {/* Course Stats Bar */}
      {stats && (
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

      {/* File Tree */}
      <div className="bg-sp-surface rounded-xl border border-sp-border">
        <div className="px-5 py-3 border-b border-sp-border">
          <span className="text-sm font-semibold text-sp-text-secondary">Course Content</span>
        </div>
        <div className="py-2 px-2">
          {tree.length === 0 ? (
            <p className="text-center text-sp-text-secondary text-sm py-8">
              No video or PDF files found in this folder
            </p>
          ) : (
            tree.map(node => renderNode(node, 0))
          )}
        </div>
      </div>
    </div>
  );
}
