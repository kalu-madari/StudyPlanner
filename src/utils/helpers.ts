import type { FileEntry, TreeNode } from '../types';

/**
 * Format seconds to HH:MM:SS or MM:SS
 */
export function formatDuration(seconds: number): string {
  if (!seconds || seconds <= 0) return '0:00';

  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Format duration in a human-readable way (e.g., "2h 30m")
 */
export function formatDurationHuman(seconds: number): string {
  if (!seconds || seconds <= 0) return '0m';

  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);

  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

/**
 * Calculate progress percentage
 */
export function calcProgress(watched: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.round((watched / total) * 100));
}

/**
 * Get a display name for a file/folder: custom_title or cleaned-up filename
 */
export function getDisplayName(entry: FileEntry): string {
  if (entry.custom_title) return entry.custom_title;

  const name = entry.relative_path.split(/[/\\]/).pop() || entry.relative_path;

  // Remove file extension
  const withoutExt = name.replace(/\.(mp4|mkv|avi|webm|mov|wmv|pdf)$/i, '');

  // Clean up numbering patterns like "01 - ", "1. ", etc. but keep them
  return withoutExt
    .replace(/_/g, ' ')
    .replace(/-/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Build tree structure from flat file entries
 */
export function buildTree(files: FileEntry[]): TreeNode[] {
  const nodeMap = new Map<string, TreeNode>();
  const roots: TreeNode[] = [];

  // Create nodes for all entries
  for (const file of files) {
    const node: TreeNode = {
      id: file.id,
      name: file.relative_path.split(/[/\\]/).pop() || file.relative_path,
      displayName: getDisplayName(file),
      path: file.file_path,
      relativePath: file.relative_path,
      type: file.file_type,
      children: [],
      entry: file,
    };
    nodeMap.set(file.relative_path, node);
  }

  // Build hierarchy
  for (const file of files) {
    const node = nodeMap.get(file.relative_path)!;
    if (file.parent_path) {
      const parent = nodeMap.get(file.parent_path);
      if (parent) {
        parent.children.push(node);
      } else {
        roots.push(node);
      }
    } else {
      roots.push(node);
    }
  }

  return roots;
}

/**
 * Format a date string for display
 */
export function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = date.getTime() - now.getTime();
  const diffMins = Math.round(diffMs / 60000);
  const diffHrs = Math.round(diffMs / 3600000);
  const diffDays = Math.round(diffMs / 86400000);

  if (Math.abs(diffMins) < 60) {
    if (diffMins < 0) return `${Math.abs(diffMins)}m ago`;
    return `in ${diffMins}m`;
  }
  if (Math.abs(diffHrs) < 24) {
    if (diffHrs < 0) return `${Math.abs(diffHrs)}h ago`;
    return `in ${diffHrs}h`;
  }
  if (Math.abs(diffDays) < 7) {
    if (diffDays < 0) return `${Math.abs(diffDays)}d ago`;
    return `in ${diffDays}d`;
  }

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Get file extension from path
 */
export function getFileExt(filePath: string): string {
  return filePath.split('.').pop()?.toLowerCase() || '';
}

/**
 * Get filename without directory path or final extension
 */
export function getBaseName(filePath: string): string {
  const fileName = filePath.split(/[\\/]/).pop() || '';
  return fileName.replace(/\.[^/.]+$/, '');
}

/**
 * Create a transient FileEntry for a PDF browsed outside the course folder
 */
export function createExternalPdfEntry(filePath: string, courseId = 0): FileEntry {
  const fileName = filePath.split(/[\\/]/).pop() || filePath;
  return {
    id: -Date.now(),
    course_id: courseId,
    file_path: filePath,
    relative_path: fileName,
    file_type: 'pdf',
    custom_title: null,
    duration_seconds: 0,
    watched_seconds: 0,
    is_completed: 0,
    parent_path: '',
    sort_order: 0,
  };
}
