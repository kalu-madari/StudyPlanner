import { create } from 'zustand';
import type { Course, FileEntry, ViewType, VideoPlayerState, Reminder, CourseStats, DashboardStats, AccentColor } from '../types';

interface AppState {
  // Navigation
  currentView: ViewType;
  setView: (view: ViewType) => void;

  // Sidebar
  sidebarVisible: boolean;
  setSidebarVisible: (visible: boolean) => void;

  // Courses
  courses: Course[];
  selectedCourseId: number | null;
  currentFolderPath: string | null;
  setCurrentFolderPath: (path: string | null) => void;
  courseStats: Record<number, CourseStats>;
  loadCourses: () => Promise<void>;
  selectCourse: (courseId: number) => void;
  addCourse: () => Promise<void>;
  deleteCourse: (courseId: number) => Promise<void>;
  loadCourseStats: (courseId: number) => Promise<void>;

  // Course structure
  courseFiles: Record<number, FileEntry[]>;
  loadCourseFiles: (courseId: number) => Promise<void>;

  // Video player
  videoPlayer: VideoPlayerState | null;
  openVideo: (fileEntry: FileEntry, courseId: number, initialPdf?: FileEntry, initialLayout?: 'none' | 'popup' | 'custom', initialVideoFirst?: boolean) => Promise<void>;
  closeVideo: () => void;

  // Standalone PDF player
  pdfPlayer: { fileEntry: FileEntry, courseId: number } | null;
  openPdf: (fileEntry: FileEntry, courseId: number) => Promise<void>;
  closePdf: () => void;

  // Reminders
  reminders: Reminder[];
  loadReminders: () => Promise<void>;
  addReminder: (reminder: any) => Promise<void>;
  deleteReminder: (id: number) => Promise<void>;

  // Routines
  routines: any[];
  todayTasks: any[];
  loadRoutines: () => Promise<void>;
  addRoutine: (routine: any) => Promise<void>;
  deleteRoutine: (id: number) => Promise<void>;

  // Dashboard
  dashboardStats: DashboardStats | null;
  recentActivity: (FileEntry & { course_title: string })[];
  recentPdfs: (FileEntry & { course_title: string })[];
  loadDashboard: () => Promise<void>;

  // Settings
  settings: { theme: 'light' | 'dark' | 'system', accent: AccentColor, textAccent: AccentColor };
  loadSettings: () => Promise<void>;
  updateSettings: (newSettings: Partial<{ theme: 'light' | 'dark' | 'system', accent: AccentColor, textAccent: AccentColor }>) => void;

  // Previous view stack for back navigation
  viewHistory: ViewType[];
  goBack: () => void;
}

async function ensureFullscreen(): Promise<void> {
  if (!(await window.electronAPI.isFullscreen())) {
    await window.electronAPI.toggleFullscreen();
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  // Navigation
  currentView: 'dashboard',
  setView: (view) => {
    const current = get().currentView;
    set((state) => ({
      currentView: view,
      viewHistory: current === view ? state.viewHistory : [...state.viewHistory, current],
      sidebarVisible: view !== 'video-player' && view !== 'pdf-viewer',
    }));
  },

  // Sidebar
  sidebarVisible: true,
  setSidebarVisible: (visible) => set({ sidebarVisible: visible }),

  // Courses
  courses: [],
  selectedCourseId: null,
  currentFolderPath: null,
  setCurrentFolderPath: (path) => set({ currentFolderPath: path }),
  courseStats: {},

  loadCourses: async () => {
    const courses = await window.electronAPI.getAllCourses();
    set({ courses });

    // Load stats for each course
    for (const course of courses) {
      const stats = await window.electronAPI.getCourseStats(course.id);
      set((state) => ({
        courseStats: { ...state.courseStats, [course.id]: stats }
      }));

      // Background: scan durations for any unscanned videos
      if (stats.unscannedVideos > 0) {
        window.electronAPI.scanDurations(course.id).then(async (result) => {
          if (result.scanned > 0) {
            const newStats = await window.electronAPI.getCourseStats(course.id);
            set((state) => ({
              courseStats: { ...state.courseStats, [course.id]: newStats }
            }));
          }
        });
      }
    }
  },

  selectCourse: (courseId) => {
    set({ selectedCourseId: courseId, currentFolderPath: null });
    get().setView('course-detail');
    get().loadCourseFiles(courseId);
    get().loadCourseStats(courseId);
  },

  addCourse: async () => {
    const folderPath = await window.electronAPI.selectFolder();
    if (!folderPath) return;

    const result = await window.electronAPI.addCourse(folderPath);
    if (result.error) {
      console.error('Failed to add course:', result.error);
      return;
    }

    await get().loadCourses();
  },

  deleteCourse: async (courseId) => {
    await window.electronAPI.deleteCourse(courseId);
    set((state) => ({
      courses: state.courses.filter(c => c.id !== courseId),
      selectedCourseId: state.selectedCourseId === courseId ? null : state.selectedCourseId,
    }));
    if (get().currentView === 'course-detail' && get().selectedCourseId === null) {
      get().setView('courses');
    }
  },

  loadCourseStats: async (courseId) => {
    const stats = await window.electronAPI.getCourseStats(courseId);
    set((state) => ({
      courseStats: { ...state.courseStats, [courseId]: stats }
    }));
  },

  // Course structure
  courseFiles: {},

  loadCourseFiles: async (courseId) => {
    const files = await window.electronAPI.getCourseStructure(courseId);
    set((state) => ({
      courseFiles: { ...state.courseFiles, [courseId]: files }
    }));

    // Background: scan durations for videos that haven't been probed yet
    const hasUnscanned = files.some(f => f.file_type === 'video' && f.duration_seconds === 0);
    if (hasUnscanned) {
      window.electronAPI.scanDurations(courseId).then(async (result) => {
        if (result.scanned > 0) {
          // Refresh files and stats with the newly discovered durations
          const updatedFiles = await window.electronAPI.getCourseStructure(courseId);
          set((state) => ({
            courseFiles: { ...state.courseFiles, [courseId]: updatedFiles }
          }));
          const stats = await window.electronAPI.getCourseStats(courseId);
          set((state) => ({
            courseStats: { ...state.courseStats, [courseId]: stats }
          }));
        }
      });
    }
  },

  // Video player
  videoPlayer: null,

  openVideo: async (fileEntry, courseId, initialPdf, initialLayout, initialVideoFirst) => {
    if (!get().courseFiles[courseId]) {
      await get().loadCourseFiles(courseId);
    }
    const siblingPdfs = await window.electronAPI.getSiblingPdfs(fileEntry.id);
    set({
      videoPlayer: { fileEntry, courseId, siblingPdfs, initialPdf, initialLayout, initialVideoFirst },
    });
    await ensureFullscreen();
    get().setView('video-player');
  },

  closeVideo: async () => {
    const isFs = await window.electronAPI.isFullscreen();
    if (isFs) {
      await window.electronAPI.exitFullscreen();
    }

    const { selectedCourseId } = get();
    
    set({
      videoPlayer: null,
      sidebarVisible: true,
    });
    
    get().goBack();

    // Refresh stats after video
    if (selectedCourseId) {
      get().loadCourseStats(selectedCourseId);
      get().loadCourseFiles(selectedCourseId);
    }
    
    // Always refresh global stats
    get().loadDashboard();
    get().loadRoutines();
  },

  pdfPlayer: null,

  openPdf: async (fileEntry, courseId) => {
    if (!get().courseFiles[courseId]) {
      await get().loadCourseFiles(courseId);
    }
    set({
      pdfPlayer: { fileEntry, courseId },
      sidebarVisible: false,
    });
    await ensureFullscreen();
    get().setView('pdf-viewer');
  },

  closePdf: async () => {
    const isFs = await window.electronAPI.isFullscreen();
    if (isFs) {
      await window.electronAPI.exitFullscreen();
    }
    set({
      pdfPlayer: null,
      sidebarVisible: true,
    });
    get().goBack();
  },

  // Reminders
  reminders: [],

  loadReminders: async () => {
    const reminders = await window.electronAPI.getAllReminders();
    set({ reminders });
  },

  addReminder: async (reminder) => {
    await window.electronAPI.addReminder(reminder);
    await get().loadReminders();
  },

  deleteReminder: async (id) => {
    await window.electronAPI.deleteReminder(id);
    set((state) => ({
      reminders: state.reminders.filter(r => r.id !== id)
    }));
  },

  // Routines
  routines: [],
  todayTasks: [],

  loadRoutines: async () => {
    const [routines, todayTasks] = await Promise.all([
      window.electronAPI.getAllRoutines(),
      window.electronAPI.getTodayTasks()
    ]);
    set({ routines, todayTasks });
  },

  addRoutine: async (routine) => {
    await window.electronAPI.addRoutine(routine);
    await get().loadRoutines();
  },

  deleteRoutine: async (id) => {
    await window.electronAPI.deleteRoutine(id);
    await get().loadRoutines();
  },

  // Dashboard
  dashboardStats: null,
  recentActivity: [],
  recentPdfs: [],

  loadDashboard: async () => {
    const [stats, recent, pdfs] = await Promise.all([
      window.electronAPI.getDashboardStats(),
      window.electronAPI.getRecentActivity(),
      window.electronAPI.getRecentPdfs()
    ]);
    set({ dashboardStats: stats, recentActivity: recent, recentPdfs: pdfs });
  },

  // Settings
  settings: { theme: 'dark', accent: 'blue', textAccent: 'blue' },
  loadSettings: async () => {
    try {
      const saved = await window.electronAPI.loadSettings();
      if (saved) set({ settings: { ...get().settings, ...saved } });
    } catch(e) {}
  },

  updateSettings: (newSettings) => {
    set((state) => {
      const next = { ...state.settings, ...newSettings };
      // Save to disk — must use setTimeout to ensure window.electronAPI is ready
      // and to not block the synchronous set() call
      setTimeout(() => {
        try {
          window.electronAPI.saveSettings(next).catch((e: any) => console.error('saveSettings failed:', e));
        } catch(e) {
          console.error('saveSettings error:', e);
        }
      }, 0);
      return { settings: next };
    });
  },

  // History
  viewHistory: [],
  goBack: () => {
    const state = get();
    const history = [...state.viewHistory];
    while (history.length > 0) {
      const candidate = history.pop()!;
      if (candidate === 'video-player' && !state.videoPlayer) continue;
      if (candidate === 'pdf-viewer' && !state.pdfPlayer) continue;
      set({
        currentView: candidate,
        viewHistory: history,
        sidebarVisible: candidate !== 'video-player' && candidate !== 'pdf-viewer',
      });
      return;
    }
    set({
      currentView: state.selectedCourseId ? 'course-detail' : 'dashboard',
      viewHistory: [],
      sidebarVisible: true,
    });
  },
}));


