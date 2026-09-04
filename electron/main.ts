import { app, BrowserWindow, ipcMain, dialog, Notification, shell } from 'electron';
import path from 'path';
import fs from 'fs';

let mainWindow: BrowserWindow | null = null;

// ─── JSON File Database ──────────────────────────────────────────────────────

interface DBData {
  courses: DBCourse[];
  fileEntries: DBFileEntry[];
  reminders: DBReminder[];
  nextId: { course: number; file: number; reminder: number };
}

interface DBCourse {
  id: number;
  folder_path: string;
  custom_title: string | null;
  added_at: string;
  is_archived: number;
}

interface DBFileEntry {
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

interface DBReminder {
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

class JsonDB {
  private dbPath: string;
  private data: DBData;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    this.data = this.load();
  }

  private load(): DBData {
    try {
      if (fs.existsSync(this.dbPath)) {
        const raw = fs.readFileSync(this.dbPath, 'utf-8');
        return JSON.parse(raw);
      }
    } catch (err) {
      console.error('Failed to load DB:', err);
    }
    return {
      courses: [],
      fileEntries: [],
      reminders: [],
      nextId: { course: 1, file: 1, reminder: 1 },
    };
  }

  save() {
    try {
      const dir = path.dirname(this.dbPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.dbPath, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to save DB:', err);
    }
  }

  // Courses
  addCourse(folderPath: string, title: string): DBCourse {
    const course: DBCourse = {
      id: this.data.nextId.course++,
      folder_path: folderPath,
      custom_title: title,
      added_at: new Date().toISOString(),
      is_archived: 0,
    };
    this.data.courses.push(course);
    this.save();
    return course;
  }

  getCourses(): DBCourse[] {
    return this.data.courses.filter(c => c.is_archived === 0);
  }

  getCourse(id: number): DBCourse | undefined {
    return this.data.courses.find(c => c.id === id);
  }

  updateCourseTitle(id: number, title: string) {
    const course = this.data.courses.find(c => c.id === id);
    if (course) { course.custom_title = title; this.save(); }
  }

  deleteCourse(id: number) {
    this.data.courses = this.data.courses.filter(c => c.id !== id);
    this.data.fileEntries = this.data.fileEntries.filter(f => f.course_id !== id);
    this.save();
  }

  courseExists(folderPath: string): boolean {
    return this.data.courses.some(c => c.folder_path === folderPath && c.is_archived === 0);
  }

  // File entries
  addFileEntry(entry: Omit<DBFileEntry, 'id'>): DBFileEntry {
    // Check if already exists
    const existing = this.data.fileEntries.find(
      f => f.course_id === entry.course_id && f.file_path === entry.file_path
    );
    if (existing) return existing;

    const fileEntry: DBFileEntry = { ...entry, id: this.data.nextId.file++ };
    this.data.fileEntries.push(fileEntry);
    return fileEntry;
  }

  saveFileEntries() {
    this.save();
  }

  getFileEntries(courseId: number): DBFileEntry[] {
    return this.data.fileEntries
      .filter(f => f.course_id === courseId)
      .sort((a, b) => {
        if (a.parent_path === b.parent_path) return a.sort_order - b.sort_order;
        return (a.parent_path || '').localeCompare(b.parent_path || '');
      });
  }

  getFileEntry(id: number): DBFileEntry | undefined {
    return this.data.fileEntries.find(f => f.id === id);
  }

  updateFileTitle(id: number, title: string) {
    const entry = this.data.fileEntries.find(f => f.id === id);
    if (entry) { entry.custom_title = title; this.save(); }
  }

  updateVideoProgress(id: number, watchedSeconds: number, durationSeconds: number): boolean {
    const entry = this.data.fileEntries.find(f => f.id === id);
    if (!entry) return false;

    entry.watched_seconds = watchedSeconds;
    entry.duration_seconds = durationSeconds;
    const ratio = durationSeconds > 0 ? watchedSeconds / durationSeconds : 0;
    entry.is_completed = ratio >= 0.98 ? 1 : 0;
    this.save();
    return entry.is_completed === 1;
  }

  setVideoDuration(id: number, duration: number) {
    const entry = this.data.fileEntries.find(f => f.id === id);
    if (entry) { entry.duration_seconds = duration; this.save(); }
  }

  deleteFileEntries(courseId: number): Map<string, { custom_title: string | null; watched_seconds: number; is_completed: number; duration_seconds: number }> {
    const preserved = new Map();
    const entries = this.data.fileEntries.filter(f => f.course_id === courseId);
    for (const entry of entries) {
      preserved.set(entry.file_path, {
        custom_title: entry.custom_title,
        watched_seconds: entry.watched_seconds,
        is_completed: entry.is_completed,
        duration_seconds: entry.duration_seconds,
      });
    }
    this.data.fileEntries = this.data.fileEntries.filter(f => f.course_id !== courseId);
    return preserved;
  }

  restoreFileData(courseId: number, preserved: Map<string, any>) {
    for (const entry of this.data.fileEntries) {
      if (entry.course_id === courseId && preserved.has(entry.file_path)) {
        const data = preserved.get(entry.file_path);
        if (data.custom_title) entry.custom_title = data.custom_title;
        entry.watched_seconds = data.watched_seconds;
        entry.is_completed = data.is_completed;
        entry.duration_seconds = data.duration_seconds;
      }
    }
    this.save();
  }

  getCourseStats(courseId: number) {
    const entries = this.data.fileEntries.filter(f => f.course_id === courseId);
    return {
      totalFiles: entries.length,
      totalVideos: entries.filter(f => f.file_type === 'video').length,
      totalPdfs: entries.filter(f => f.file_type === 'pdf').length,
      totalDuration: entries.filter(f => f.file_type === 'video').reduce((s, f) => s + (f.duration_seconds || 0), 0),
      totalWatched: entries.filter(f => f.file_type === 'video').reduce((s, f) => s + (f.watched_seconds || 0), 0),
      completedVideos: entries.filter(f => f.file_type === 'video' && f.is_completed === 1).length,
    };
  }

  getDashboardStats() {
    const courses = this.getCourses();
    const allFiles = this.data.fileEntries;
    const videos = allFiles.filter(f => f.file_type === 'video');
    return {
      totalCourses: courses.length,
      totalVideos: videos.length,
      totalDuration: videos.reduce((s, f) => s + (f.duration_seconds || 0), 0),
      totalWatched: videos.reduce((s, f) => s + (f.watched_seconds || 0), 0),
      completedVideos: videos.filter(f => f.is_completed === 1).length,
      totalPdfs: allFiles.filter(f => f.file_type === 'pdf').length,
    };
  }

  getRecentActivity() {
    return this.data.fileEntries
      .filter(f => f.file_type === 'video' && f.watched_seconds > 0)
      .sort((a, b) => b.id - a.id)
      .slice(0, 10)
      .map(f => {
        const course = this.getCourse(f.course_id);
        return { ...f, course_title: course?.custom_title || 'Unknown' };
      });
  }

  getSiblingPdfs(fileId: number): DBFileEntry[] {
    const file = this.getFileEntry(fileId);
    if (!file) return [];
    const parentDir = path.dirname(file.file_path);
    return this.data.fileEntries.filter(
      f => f.course_id === file.course_id && f.file_type === 'pdf' && path.dirname(f.file_path) === parentDir
    );
  }

  // Reminders
  addReminder(reminder: Omit<DBReminder, 'id' | 'created_at'>): DBReminder {
    const r: DBReminder = {
      ...reminder,
      id: this.data.nextId.reminder++,
      created_at: new Date().toISOString(),
    };
    this.data.reminders.push(r);
    this.save();
    return r;
  }

  getReminders(): DBReminder[] {
    return this.data.reminders.filter(r => r.is_active === 1);
  }

  deleteReminder(id: number) {
    this.data.reminders = this.data.reminders.filter(r => r.id !== id);
    this.save();
  }

  updateReminder(id: number, data: Partial<DBReminder>) {
    const r = this.data.reminders.find(r => r.id === id);
    if (r) {
      Object.assign(r, data);
      this.save();
    }
  }

  getDueReminders(): DBReminder[] {
    const now = new Date().toISOString();
    return this.data.reminders.filter(r => r.is_active === 1 && r.remind_at <= now);
  }
}

let db: JsonDB;

// ─── File Scanner ────────────────────────────────────────────────────────────

interface FileNode {
  name: string;
  path: string;
  relativePath: string;
  type: 'folder' | 'video' | 'pdf';
  children?: FileNode[];
}

function scanDirectory(dirPath: string, basePath: string): FileNode[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
  const nodes: FileNode[] = [];

  const sorted = entries.sort((a, b) => {
    if (a.isDirectory() && !b.isDirectory()) return -1;
    if (!a.isDirectory() && b.isDirectory()) return 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });

  for (const entry of sorted) {
    const fullPath = path.join(dirPath, entry.name);
    const relativePath = path.relative(basePath, fullPath);

    if (entry.isDirectory()) {
      const children = scanDirectory(fullPath, basePath);
      if (children.length > 0) {
        nodes.push({ name: entry.name, path: fullPath, relativePath, type: 'folder', children });
      }
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (['.mp4', '.mkv', '.avi', '.webm', '.mov', '.wmv'].includes(ext)) {
        nodes.push({ name: entry.name, path: fullPath, relativePath, type: 'video' });
      } else if (ext === '.pdf') {
        nodes.push({ name: entry.name, path: fullPath, relativePath, type: 'pdf' });
      }
    }
  }
  return nodes;
}

function flattenNodes(nodes: FileNode[], courseId: number, parentPath: string | null = null): void {
  let order = 0;
  for (const node of nodes) {
    db.addFileEntry({
      course_id: courseId,
      file_path: node.path,
      relative_path: node.relativePath,
      file_type: node.type,
      custom_title: null,
      duration_seconds: 0,
      watched_seconds: 0,
      is_completed: 0,
      parent_path: parentPath,
      sort_order: order++,
    });
    if (node.children) {
      flattenNodes(node.children, courseId, node.relativePath);
    }
  }
  db.saveFileEntries();
}

// ─── IPC Handlers ────────────────────────────────────────────────────────────

function setupIPC() {
  ipcMain.handle('dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory'],
      title: 'Select Course Folder',
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle('course:add', async (_event, folderPath: string) => {
    try {
      if (db.courseExists(folderPath)) return { error: 'Course already exists' };
      const folderName = path.basename(folderPath);
      const course = db.addCourse(folderPath, folderName);
      const structure = scanDirectory(folderPath, folderPath);
      flattenNodes(structure, course.id);
      return { success: true, courseId: course.id, structure };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle('course:getAll', async () => db.getCourses());

  ipcMain.handle('course:getStructure', async (_event, courseId: number) => db.getFileEntries(courseId));

  ipcMain.handle('course:rescan', async (_event, courseId: number) => {
    const course = db.getCourse(courseId);
    if (!course) return { error: 'Course not found' };
    try {
      const preserved = db.deleteFileEntries(courseId);
      const structure = scanDirectory(course.folder_path, course.folder_path);
      flattenNodes(structure, courseId);
      db.restoreFileData(courseId, preserved);
      return { success: true };
    } catch (err: any) {
      return { error: err.message };
    }
  });

  ipcMain.handle('course:delete', async (_event, courseId: number) => {
    db.deleteCourse(courseId);
    return { success: true };
  });

  ipcMain.handle('course:updateTitle', async (_event, courseId: number, title: string) => {
    db.updateCourseTitle(courseId, title);
    return { success: true };
  });

  ipcMain.handle('file:updateTitle', async (_event, fileId: number, title: string) => {
    db.updateFileTitle(fileId, title);
    return { success: true };
  });

  ipcMain.handle('video:updateProgress', async (_event, fileId: number, watchedSeconds: number, durationSeconds: number) => {
    const isCompleted = db.updateVideoProgress(fileId, watchedSeconds, durationSeconds);
    return { success: true, isCompleted };
  });

  ipcMain.handle('video:setDuration', async (_event, fileId: number, durationSeconds: number) => {
    db.setVideoDuration(fileId, durationSeconds);
    return { success: true };
  });

  ipcMain.handle('course:getStats', async (_event, courseId: number) => db.getCourseStats(courseId));

  ipcMain.handle('dashboard:getStats', async () => db.getDashboardStats());

  ipcMain.handle('dashboard:getRecentActivity', async () => db.getRecentActivity());

  ipcMain.handle('file:getVideoUrl', async (_event, filePath: string) => {
    return `file:///${filePath.replace(/\\/g, '/')}`;
  });

  ipcMain.handle('file:getPdfUrl', async (_event, filePath: string) => {
    return `file:///${filePath.replace(/\\/g, '/')}`;
  });

  ipcMain.handle('file:getSiblingPdfs', async (_event, fileId: number) => db.getSiblingPdfs(fileId));

  // Reminders
  ipcMain.handle('reminder:add', async (_event, reminder: any) => {
    const r = db.addReminder({
      title: reminder.title,
      description: reminder.description || null,
      remind_at: reminder.remindAt,
      is_recurring: reminder.isRecurring ? 1 : 0,
      recurrence_interval: reminder.recurrenceInterval || null,
      is_active: 1,
      course_id: reminder.courseId || null,
    });
    return { success: true, id: r.id };
  });

  ipcMain.handle('reminder:getAll', async () => db.getReminders());

  ipcMain.handle('reminder:delete', async (_event, id: number) => {
    db.deleteReminder(id);
    return { success: true };
  });

  ipcMain.handle('reminder:update', async (_event, id: number, data: any) => {
    const updateData: Partial<DBReminder> = {};
    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.remindAt !== undefined) updateData.remind_at = data.remindAt;
    if (data.isActive !== undefined) updateData.is_active = data.isActive ? 1 : 0;
    db.updateReminder(id, updateData);
    return { success: true };
  });

  // Native notification
  ipcMain.handle('notification:show', async (_event, title: string, body: string) => {
    if (Notification.isSupported()) {
      const notification = new Notification({ title, body, silent: false });
      notification.show();
      notification.on('click', () => { mainWindow?.show(); mainWindow?.focus(); });
    }
    return { success: true };
  });

  // Window controls
  ipcMain.handle('window:toggleFullscreen', async () => {
    if (mainWindow) {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
      return mainWindow.isFullScreen();
    }
    return false;
  });

  ipcMain.handle('window:isFullscreen', async () => mainWindow?.isFullScreen() ?? false);

  ipcMain.handle('window:exitFullscreen', async () => {
    if (mainWindow) mainWindow.setFullScreen(false);
  });

  ipcMain.handle('file:openExternal', async (_event, filePath: string) => {
    shell.openPath(filePath);
  });
}

// ─── Reminder Checker ────────────────────────────────────────────────────────

function startReminderChecker() {
  setInterval(() => {
    try {
      const dueReminders = db.getDueReminders();
      for (const reminder of dueReminders) {
        if (Notification.isSupported()) {
          const notification = new Notification({
            title: `📚 ${reminder.title}`,
            body: reminder.description || 'Time to study!',
            silent: false,
          });
          notification.show();
          notification.on('click', () => { mainWindow?.show(); mainWindow?.focus(); });
        }

        if (reminder.is_recurring === 1 && reminder.recurrence_interval) {
          const currentTime = new Date(reminder.remind_at);
          let nextTime: Date;
          switch (reminder.recurrence_interval) {
            case 'hourly': nextTime = new Date(currentTime.getTime() + 3600000); break;
            case 'daily': nextTime = new Date(currentTime.getTime() + 86400000); break;
            case 'weekly': nextTime = new Date(currentTime.getTime() + 604800000); break;
            default: nextTime = new Date(currentTime.getTime() + 86400000);
          }
          db.updateReminder(reminder.id, { remind_at: nextTime.toISOString() });
        } else {
          db.updateReminder(reminder.id, { is_active: 0 });
        }
      }
    } catch (err) {
      console.error('Reminder check error:', err);
    }
  }, 30000);
}

// ─── Window Creation ─────────────────────────────────────────────────────────

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    backgroundColor: '#0f0f13',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0f0f13',
      symbolColor: '#e8e8f0',
      height: 36,
    },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
    },
    show: false,
  });

  mainWindow.once('ready-to-show', () => mainWindow?.show());

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => { mainWindow = null; });
}

// ─── App Lifecycle ────────────────────────────────────────────────────────────

app.whenReady().then(() => {
  const dbPath = path.join(app.getPath('userData'), 'study-planner-data.json');
  db = new JsonDB(dbPath);
  setupIPC();
  createWindow();
  startReminderChecker();
});

app.on('window-all-closed', () => app.quit());
app.on('activate', () => { if (mainWindow === null) createWindow(); });
