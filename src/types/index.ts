// ─── Electron API Types ──────────────────────────────────────────────────────

export interface ElectronAPI {
  selectFolder: () => Promise<string | null>;
  addCourse: (folderPath: string) => Promise<{ success?: boolean; courseId?: number; structure?: any; error?: string }>;
  getAllCourses: () => Promise<Course[]>;
  getCourseStructure: (courseId: number) => Promise<FileEntry[]>;
  rescanCourse: (courseId: number) => Promise<{ success?: boolean; error?: string }>;
  deleteCourse: (courseId: number) => Promise<{ success: boolean }>;
  updateCourseTitle: (courseId: number, title: string) => Promise<{ success: boolean }>;
  updateFileTitle: (fileId: number, title: string) => Promise<{ success: boolean }>;
  getCourseStats: (courseId: number) => Promise<CourseStats>;
  updateVideoProgress: (fileId: number, watchedSeconds: number, durationSeconds: number) => Promise<{ success: boolean; isCompleted: boolean }>;
  setVideoDuration: (fileId: number, durationSeconds: number) => Promise<{ success: boolean }>;
  getVideoUrl: (filePath: string) => Promise<string>;
  getPdfUrl: (filePath: string) => Promise<string>;
  getSiblingPdfs: (fileId: number) => Promise<FileEntry[]>;
  getDashboardStats: () => Promise<DashboardStats>;
  getRecentActivity: () => Promise<(FileEntry & { course_title: string })[]>;
  addReminder: (reminder: ReminderInput) => Promise<{ success: boolean; id: number }>;
  getAllReminders: () => Promise<Reminder[]>;
  deleteReminder: (id: number) => Promise<{ success: boolean }>;
  updateReminder: (id: number, data: Partial<ReminderInput>) => Promise<{ success: boolean }>;
  showNotification: (title: string, body: string) => Promise<{ success: boolean }>;
  toggleFullscreen: () => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  exitFullscreen: () => Promise<void>;
  openExternal: (filePath: string) => Promise<void>;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

// ─── Data Models ─────────────────────────────────────────────────────────────

export interface Course {
  id: number;
  folder_path: string;
  custom_title: string | null;
  added_at: string;
  is_archived: number;
}

export interface FileEntry {
  id: number;
  course_id: number;
  file_path: string;
  relative_path: string;
  file_type: 'video' | 'pdf' | 'folder';
  custom_title: string | null;
  duration_seconds: number;
  watched_seconds: number;
  is_completed: number;
  parent_path: string | null;
  sort_order: number;
}

export interface CourseStats {
  totalFiles: number;
  totalVideos: number;
  totalPdfs: number;
  totalDuration: number;
  totalWatched: number;
  completedVideos: number;
}

export interface DashboardStats {
  totalCourses: number;
  totalVideos: number;
  totalDuration: number;
  totalWatched: number;
  completedVideos: number;
  totalPdfs: number;
}

export interface Reminder {
  id: number;
  title: string;
  description: string | null;
  remind_at: string;
  is_recurring: number;
  recurrence_interval: string | null;
  is_active: number;
  course_id: number | null;
  created_at: string;
}

export interface ReminderInput {
  title: string;
  description?: string;
  remindAt: string;
  isRecurring?: boolean;
  recurrenceInterval?: string;
  courseId?: number;
}

// ─── UI Types ────────────────────────────────────────────────────────────────

export type ViewType = 'dashboard' | 'courses' | 'reminders' | 'course-detail' | 'video-player';

export interface TreeNode {
  id: number;
  name: string;
  displayName: string;
  path: string;
  relativePath: string;
  type: 'folder' | 'video' | 'pdf';
  children: TreeNode[];
  entry?: FileEntry;
  isExpanded?: boolean;
}

export interface VideoPlayerState {
  fileEntry: FileEntry;
  courseId: number;
  siblingPdfs: FileEntry[];
}
