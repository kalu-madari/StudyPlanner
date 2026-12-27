import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  // Dialog
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  selectPdf: () => ipcRenderer.invoke('dialog:selectPdf'),

  // Courses
  addCourse: (folderPath: string) => ipcRenderer.invoke('course:add', folderPath),
  getAllCourses: () => ipcRenderer.invoke('course:getAll'),
  getCourseStructure: (courseId: number) => ipcRenderer.invoke('course:getStructure', courseId),
  rescanCourse: (courseId: number) => ipcRenderer.invoke('course:rescan', courseId),
  deleteCourse: (courseId: number) => ipcRenderer.invoke('course:delete', courseId),
  updateCourseTitle: (courseId: number, title: string) => ipcRenderer.invoke('course:updateTitle', courseId, title),
  updateFileTitle: (fileId: number, title: string) => ipcRenderer.invoke('file:updateTitle', fileId, title),
  getCourseStats: (courseId: number) => ipcRenderer.invoke('course:getStats', courseId),
  scanDurations: (courseId: number) => ipcRenderer.invoke('course:scanDurations', courseId),

  // Video
  updateVideoProgress: (fileId: number, watchedSeconds: number, durationSeconds: number) =>
    ipcRenderer.invoke('video:updateProgress', fileId, watchedSeconds, durationSeconds),
  setVideoDuration: (fileId: number, durationSeconds: number) =>
    ipcRenderer.invoke('video:setDuration', fileId, durationSeconds),
  getVideoUrl: (filePath: string) => ipcRenderer.invoke('file:getVideoUrl', filePath),
  getPdfUrl: (filePath: string) => ipcRenderer.invoke('file:getPdfUrl', filePath),
  getSiblingPdfs: (fileId: number) => ipcRenderer.invoke('file:getSiblingPdfs', fileId),

  // Dashboard
  getDashboardStats: () => ipcRenderer.invoke('dashboard:getStats'),
  getRecentActivity: () => ipcRenderer.invoke('dashboard:getRecentActivity'),
  getRecentPdfs: () => ipcRenderer.invoke('dashboard:getRecentPdfs'),
  loadSettings: () => ipcRenderer.invoke('settings:load'),
  saveSettings: (settings: object) => ipcRenderer.invoke('settings:save', settings),
  resetApp: () => ipcRenderer.invoke('app:reset'),

  // Reminders
  addReminder: (reminder: any) => ipcRenderer.invoke('reminder:add', reminder),
  getAllReminders: () => ipcRenderer.invoke('reminder:getAll'),
  deleteReminder: (id: number) => ipcRenderer.invoke('reminder:delete', id),
  updateReminder: (id: number, data: any) => ipcRenderer.invoke('reminder:update', id, data),

  // Routines
  addRoutine: (data: any) => ipcRenderer.invoke('routine:add', data),
  getAllRoutines: () => ipcRenderer.invoke('routine:getAll'),
  deleteRoutine: (id: number) => ipcRenderer.invoke('routine:delete', id),
  getTodayTasks: () => ipcRenderer.invoke('routine:getTodayTasks'),

  // Notifications
  showNotification: (title: string, body: string) => ipcRenderer.invoke('notification:show', title, body),

  // Window
  toggleFullscreen: () => ipcRenderer.invoke('window:toggleFullscreen'),
  isFullscreen: () => ipcRenderer.invoke('window:isFullscreen'),
  exitFullscreen: () => ipcRenderer.invoke('window:exitFullscreen'),

  // File
  openExternal: (filePath: string) => ipcRenderer.invoke('file:openExternal', filePath),
});


