---
last_mapped_commit: 86a6f961401bc869fe8ce281291e494bb390f120
last_mapped_at: 2026-12-27
---
<!-- refreshed: 2026-12-27 -->
# External Integrations

**Analysis Date:** 2026-12-27

## APIs & External Services

**Network APIs & Cloud SDKs:**
- None detected — no `fetch()`, `XMLHttpRequest`, `WebSocket`, HTTP client libraries, cloud SDKs (Stripe, Supabase, Firebase, AWS, etc.), or external `http://`/`https://` URLs exist anywhere in `src/`, `electron/`, or `index.html`. The app operates fully offline.

**Local OS / External CLI Integration:**
- `ffprobe` (FFmpeg suite) - Background video duration extraction without opening videos in Chromium
  - Invocation: `child_process.execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath], { timeout: 10000 })` in `electron/main.ts`
  - Concurrency control: global FIFO queue capped at `MAX_CONCURRENT_PROBES = 4`, with per-course deduplication via `scanningCourses` `Set<number>`
  - Auth: None (local subprocess)
  - Packaging note: `ffprobe` is NOT bundled in `package.json` or `release/`; it must exist on the user's `PATH`. Errors are silently ignored (`.catch(() => {})`)
  - Host status: `ffprobe version 9.1-essentials_build-www.gyan.dev` is present on the development host `PATH`

**Electron Native OS APIs (`electron/main.ts`):**
- `dialog.showOpenDialog` - Native OS folder picker (`properties: ['openDirectory']`) for adding local course directories
- `Notification` - Native Windows toast notifications (guarded by `Notification.isSupported()`), triggered manually (`notification:show`), on video completion (`src/components/VideoPlayer.tsx`), and by the 30-second background reminder poller (`startReminderChecker()` in `electron/main.ts`). Clicking a notification shows and focuses `mainWindow`
- `shell.openPath` - Registered under `file:openExternal` to open a file path with the OS default application (currently exposed via preload but not invoked from `src/`)
- `app.relaunch()` / `app.exit(0)` - Used by uncommitted `app:reset` handler in `electron/main.ts` to wipe data files and restart the application
- `BrowserWindow` window controls - Hidden native title bar with `titleBarOverlay` (`#0f0f13` / `#e8e8f0`, height `36px`) and fullscreen toggling

## IPC & Electron Main-Process APIs

The renderer communicates exclusively with the main process via `contextBridge.exposeInMainWorld('electronAPI', ...)` in `electron/preload.ts`, typed by `ElectronAPI` in `src/types/index.ts`. Total: **34** `ipcMain.handle` / `ipcRenderer.invoke` request-response channels (no one-way `ipcRenderer.send` or main-to-renderer push events).

**Security posture (`electron/main.ts` `createWindow()`):**
- `nodeIntegration: false`
- `contextIsolation: true`
- `webSecurity: false` (intentionally disabled so renderer can play local `file:///` video and PDF files directly)
- `window.confirm(...)` is used in `src/components/Settings.tsx` (uncommitted working-tree edit) for factory-reset confirmation

**Complete IPC Channel Inventory:**

| IPC Channel | `window.electronAPI` Method | Main Handler Purpose | Renderer Callers |
|---|---|---|---|
| `app:reset` | `resetApp()` | Delete `study-planner-data.json` & `settings.json`, relaunch & exit *(uncommitted working-tree edit)* | `src/components/Settings.tsx` |
| `settings:load` | `loadSettings()` | Read `settings.json` | `src/stores/appStore.ts` |
| `settings:save` | `saveSettings(settings)` | Write `settings.json` | `src/stores/appStore.ts` |
| `dialog:selectFolder` | `selectFolder()` | Open native directory picker | `src/stores/appStore.ts` |
| `course:add` | `addCourse(folderPath)` | Add course & recursively scan media files | `src/stores/appStore.ts` |
| `course:getAll` | `getAllCourses()` | List non-archived courses | `src/stores/appStore.ts` |
| `course:getStructure` | `getCourseStructure(courseId)` | List sorted `FileEntry` records | `src/stores/appStore.ts` |
| `course:rescan` | `rescanCourse(courseId)` | Re-scan folder while preserving custom titles, watched seconds, durations, completion | `src/components/CourseDetail.tsx`, `src/components/CoursesArea.tsx` |
| `course:delete` | `deleteCourse(courseId)` | Delete course and its `fileEntries` | `src/stores/appStore.ts` |
| `course:updateTitle` | `updateCourseTitle(courseId, title)` | Rename course | `src/components/CourseDetail.tsx` |
| `course:getStats` | `getCourseStats(courseId)` | Aggregate video/PDF/duration/progress stats | `src/stores/appStore.ts` |
| `course:scanDurations` | `scanDurations(courseId)` | Run `ffprobe` queue on videos with `duration_seconds === 0` | `src/stores/appStore.ts` |
| `file:updateTitle` | `updateFileTitle(fileId, title)` | Rename file/folder entry | `src/components/CourseDetail.tsx` |
| `file:getVideoUrl` | `getVideoUrl(filePath)` | Convert Windows/POSIX path to `file:///` URL | `src/components/VideoPlayer.tsx`, `src/components/StandalonePdfViewer.tsx` |
| `file:getPdfUrl` | `getPdfUrl(filePath)` | Convert Windows/POSIX path to `file:///` URL | `src/components/PdfViewer.tsx`, `src/components/StandalonePdfViewer.tsx` |
| `file:getSiblingPdfs` | `getSiblingPdfs(fileId)` | Return PDFs in the same directory as a video | `src/stores/appStore.ts` |
| `file:openExternal` | `openExternal(filePath)` | Call `shell.openPath(filePath)` | *Exposed, unused in `src/`* |
| `video:updateProgress` | `updateVideoProgress(fileId, watched, duration)` | Persist watch position; mark completed at `>= 0.98` ratio | `src/components/VideoPlayer.tsx` |
| `video:setDuration` | `setVideoDuration(fileId, duration)` | Persist HTML5 video duration | `src/components/VideoPlayer.tsx` |
| `dashboard:getStats` | `getDashboardStats()` | Global course/video/PDF/duration totals | `src/stores/appStore.ts` |
| `dashboard:getRecentActivity` | `getRecentActivity()` | Latest 10 watched videos by `id` | `src/stores/appStore.ts` |
| `dashboard:getRecentPdfs` | `getRecentPdfs()` | Latest 10 PDFs by `id` | `src/stores/appStore.ts` |
| `reminder:add` | `addReminder(reminder)` | Create reminder record | `src/stores/appStore.ts`, `src/components/VideoPlayer.tsx` |
| `reminder:getAll` | `getAllReminders()` | List active reminders | `src/stores/appStore.ts` |
| `reminder:delete` | `deleteReminder(id)` | Remove reminder record | `src/stores/appStore.ts` |
| `reminder:update` | `updateReminder(id, data)` | Partial update (`title`, `description`, `remindAt`, `isActive`) | *Exposed, unused in `src/`* (note: `ReminderInput` in `src/types/index.ts` omits `isActive`) |
| `routine:add` | `addRoutine(data)` | Create daily study routine | `src/stores/appStore.ts` |
| `routine:getAll` | `getAllRoutines()` | List routines | `src/stores/appStore.ts` |
| `routine:delete` | `deleteRoutine(id)` | Remove routine | `src/stores/appStore.ts` |
| `routine:getTodayTasks` | `getTodayTasks()` | Assign/return daily unwatched videos (skips Sundays and last day of month) | `src/stores/appStore.ts` |
| `notification:show` | `showNotification(title, body)` | Trigger native OS notification | `src/components/ReminderArea.tsx`, `src/components/VideoPlayer.tsx` |
| `window:toggleFullscreen` | `toggleFullscreen()` | Toggle `BrowserWindow` fullscreen | `src/stores/appStore.ts`, `src/components/VideoPlayer.tsx`, `src/components/StandalonePdfViewer.tsx` |
| `window:isFullscreen` | `isFullscreen()` | Query fullscreen state | `src/stores/appStore.ts`, `src/components/VideoPlayer.tsx` |
| `window:exitFullscreen` | `exitFullscreen()` | Force exit fullscreen | `src/stores/appStore.ts` |

## Data Storage

**Databases:**
- Custom synchronous JSON-file store (`JsonDB` class in `electron/main.ts`) — no SQLite, ORM, or remote database
  - Location: `path.join(app.getPath('userData'), 'study-planner-data.json')` (on Windows, Electron resolves `userData` under `%APPDATA%\` using the app name from `package.json` `"name"` / `"productName"`)
  - Client: Node.js `fs.readFileSync` / `fs.writeFileSync` (pretty-printed UTF-8 JSON, `JSON.stringify(this.data, null, 2)`)
  - Collections: `courses`, `fileEntries`, `reminders`, `routines`, and monotonic counter map `nextId` (`course`, `file`, `reminder`, `routine`)
- Settings file:
  - Location: `path.join(app.getPath('userData'), 'settings.json')`
  - Schema: `{ theme: 'light' | 'dark' | 'system', accent: AccentColor, textAccent: AccentColor }`
  - Read/written via `settings:load` and `settings:save` IPC handlers in `electron/main.ts`
  - Default in renderer before load: `{ theme: 'dark', accent: 'blue', textAccent: 'blue' }` (`src/stores/appStore.ts`)
- Browser Web Storage (`localStorage`, `sessionStorage`, `indexedDB`): None used in current source code

**File Storage:**
- Local filesystem only — course media files are referenced in place by absolute path (`folder_path`, `file_path`) and never copied into app storage
- Supported extensions in `scanDirectory()` (`electron/main.ts`):
  - Videos: `.mp4`, `.mkv`, `.avi`, `.webm`, `.mov`, `.wmv`
  - Documents: `.pdf`
- Rendered directly in Chromium via `file:///` URLs (with `\` normalized to `/` by `file:getVideoUrl` and `file:getPdfUrl`, plus `#view=Fit` / `#view=FitH` fragments in `src/components/PdfViewer.tsx`)

**Caching:**
- In-memory Zustand store (`src/stores/appStore.ts`) caches `courses`, `courseFiles`, `courseStats`, `reminders`, `routines`, `todayTasks`, `dashboardStats`, `recentActivity`, `recentPdfs`, and `settings`
- Routine daily task assignment is persisted inside `study-planner-data.json` via `last_assigned_date` and `assigned_file_ids` fields on each `DBRoutine` (`electron/main.ts`)

## Authentication & Identity

**Auth Provider:**
- None — single-user local desktop application with no accounts, login flow, OAuth, JWTs, or user permissions model.

## Monitoring & Observability

**Error Tracking:**
- None — no Sentry, crash reporter, or telemetry SDK installed.

**Logs:**
- Standard console output only: `console.error` for DB/settings/reminder/IPC failures (`electron/main.ts`, `src/stores/appStore.ts`, `src/components/PdfViewer.tsx`) and `console.log` debug statements inside `routine:getTodayTasks` (`electron/main.ts`)
- No file logger or structured log aggregation

## CI/CD & Deployment

**Hosting / Desktop Distribution:**
- Local Windows packaging via `electron-builder` `25.1.8` configured inline in `package.json` (`build` key)
  - Artifact: NSIS x64 installer written to `release/Study Planner Setup 1.0.0.exe` (with `.blockmap` and unpacked directory `release/win-unpacked/`)
  - Code signing: Not configured (no signing cert/CSC env vars in `package.json`)
  - Auto-updater: Not configured (`electron-updater` is not installed; no `publish` block in `package.json`)
  - Build icons: `build/icon.ico` and `build/icon.png`

**Mobile / EAS Packaging (Uncommitted Working-Tree Stubs Only):**
- `eas.json` (` A` intent-to-add in `git status`) - Declares Expo EAS CLI `>= 24.0.0`, `appVersionSource: "remote"`, profiles `development` (`developmentClient: true`, `distribution: "internal"`), `preview` (`distribution: "internal"`), `production` (`autoIncrement: true`), and empty `submit.production`
- `app.json` (`??` untracked in `git status`) - Declares `expo.extra.eas.projectId` (UUID configured in `app.json`) and `expo.android.package: "com.study.planner"`
- Status: No Expo/React Native code, dependencies (`expo`, `react-native`, `eas-cli`), or scripts exist in this repository; these files are inactive config stubs unless a separate mobile app or migration is intended

**CI Pipeline:**
- None detected — no `.github/`, workflow YAML, or CI configuration files exist

## Environment Configuration

**Required env vars:**
- Production: None required
- Development (injected automatically by `vite-plugin-electron`):
  - `VITE_DEV_SERVER_URL` — consumed in `electron/main.ts` (`createWindow()`) to load `http://localhost:5173` during development instead of `dist/index.html`

**Secrets location:**
- No secrets, API keys, tokens, `.env` files, or credential files exist in the repository

## Webhooks & Callbacks

**Incoming:**
- None

**Outgoing:**
- None

**Local Event Loops & Callbacks:**
- Reminder scheduler (`startReminderChecker()` in `electron/main.ts`) - Polls `db.getDueReminders()` every `30000` ms (30 seconds), fires native Electron `Notification`, advances recurring reminders (`hourly`, `daily`, `weekly`), or sets `is_active = 0` for one-off reminders
- Video progress auto-save (`src/components/VideoPlayer.tsx`) - Saves progress every `5000` ms (5 seconds) via `video:updateProgress` and triggers completion notification when `watched_seconds / duration_seconds >= 0.98` or on video `ended`
- Notification click callback (`electron/main.ts`) - Calls `mainWindow?.show()` and `mainWindow?.focus()`

---

*Integration audit: 2026-12-27*
