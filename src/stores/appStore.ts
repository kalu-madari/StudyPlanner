import { create } from 'zustand';
import type { Course, FileEntry, ViewType, VideoPlayerState, Reminder, CourseStats, DashboardStats } from '../types';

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
  openVideo: (fileEntry: FileEntry, courseId: number) => Promise<void>;
  closeVideo: () => void;

  // Reminders
  reminders: Reminder[];
  loadReminders: () => Promise<void>;
  addReminder: (reminder: any) => Promise<void>;
  deleteReminder: (id: number) => Promise<void>;

  // Dashboard
  dashboardStats: DashboardStats | null;
  recentActivity: (FileEntry & { course_title: string })[];
  loadDashboard: () => Promise<void>;

  // Previous view stack for back navigation
  viewHistory: ViewType[];
  goBack: () => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  // Navigation
  currentView: 'dashboard',
  setView: (view) => {
    const current = get().currentView;
    set((state) => ({
      currentView: view,
      viewHistory: [...state.viewHistory, current],
      sidebarVisible: view !== 'video-player',
    }));
  },

  // Sidebar
  sidebarVisible: true,
  setSidebarVisible: (visible) => set({ sidebarVisible: visible }),

  // Courses
  courses: [],
  selectedCourseId: null,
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
    }
  },

  selectCourse: (courseId) => {
    set({ selectedCourseId: courseId });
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
  },

  // Video player
  videoPlayer: null,

  openVideo: async (fileEntry, courseId) => {
    const siblingPdfs = await window.electronAPI.getSiblingPdfs(fileEntry.id);
    set({
      videoPlayer: { fileEntry, courseId, siblingPdfs },
      currentView: 'video-player',
      sidebarVisible: false,
    });
    await window.electronAPI.toggleFullscreen();
  },

  closeVideo: async () => {
    const isFs = await window.electronAPI.isFullscreen();
    if (isFs) {
      await window.electronAPI.exitFullscreen();
    }

    const { selectedCourseId } = get();
    set((state) => ({
      videoPlayer: null,
      currentView: state.selectedCourseId ? 'course-detail' : 'courses',
      sidebarVisible: true,
    }));

    // Refresh stats after video
    if (selectedCourseId) {
      get().loadCourseStats(selectedCourseId);
      get().loadCourseFiles(selectedCourseId);
    }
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

  // Dashboard
  dashboardStats: null,
  recentActivity: [],

  loadDashboard: async () => {
    const [stats, recent] = await Promise.all([
      window.electronAPI.getDashboardStats(),
      window.electronAPI.getRecentActivity()
    ]);
    set({ dashboardStats: stats, recentActivity: recent });
  },

  // History
  viewHistory: [],
  goBack: () => {
    const history = get().viewHistory;
    if (history.length > 0) {
      const previousView = history[history.length - 1];
      set({
        currentView: previousView,
        viewHistory: history.slice(0, -1),
        sidebarVisible: previousView !== 'video-player',
      });
    }
  },
}));
