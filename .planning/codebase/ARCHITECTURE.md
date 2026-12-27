---
last_mapped_commit: 86a6f961401bc869fe8ce281291e494bb390f120
last_mapped_at: 2026-12-27
---
<!-- refreshed: 2026-12-27 -->
# Architecture

**Analysis Date:** 2026-12-27

## System Overview

Study Planner is a local-first, single-window Electron desktop application built with React 18, TypeScript, Vite, Tailwind CSS, and Zustand. All application data is stored locally in JSON files under Electron's `userData` directory, while course videos and PDFs remain in place on the user's filesystem and are streamed into the renderer via `file:///` URLs.

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       Renderer Process (Chromium)                       │
│   `index.html` → `src/main.tsx` → `src/App.tsx`                         │
├────────────────────┬────────────────────┬───────────────────────────────┤
│   Navigation/Shell │   Feature Views    │   Media & Reusable UI         │
│  `Sidebar.tsx`     │  `Dashboard.tsx`   │  `VideoPlayer.tsx`            │
│  (titlebar drag)   │  `CoursesArea.tsx` │  `PdfViewer.tsx`              │
│                    │  `CourseDetail.tsx`│  `StandalonePdfViewer.tsx`    │
│                    │  `ReminderArea.tsx`│  `EditableTitle.tsx`          │
│                    │  `RoutineManager.` │  `ui/Select.tsx`              │
│                    │  `Settings.tsx`    │                               │
└─────────┬──────────┴─────────┬──────────┴───────────────┬───────────────┘
          │                    │                          │
          │          ┌─────────▼──────────┐               │ (direct IPC
          └─────────►│  Zustand Store     │               │  in several
                     │ `src/stores/       │               │  components)
                     │   appStore.ts`     │               │
                     └─────────┬──────────┘               │
                               │ window.electronAPI       │
                               ▼                          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Preload Bridge (Context Isolation)                   │
│                         `electron/preload.ts`                           │
│           `contextBridge.exposeInMainWorld('electronAPI', ...)`         │
└──────────────────────────────┬──────────────────────────────────────────┘
                               │ ipcRenderer.invoke(channel, ...args)
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Electron Main Process (Node.js)                      │
│                         `electron/main.ts`                              │
├────────────────────┬────────────────────┬───────────────────────────────┤
│  `setupIPC()`      │  `JsonDB` class    │  Side Effects & Subprocesses  │
│  34 IPC handlers   │  In-memory cache   │  `scanDirectory()` (fs)       │
│  (incl. uncomm.    │  + sync JSON write │  `queueFfprobe()` (max 4      │
│  `app:reset`)      │                    │   concurrent `ffprobe` calls) │
│                    │                    │  `startReminderChecker()`     │
│                    │                    │   (30s `setInterval` + OS     │
│                    │                    │    `Notification`)            │
│                    │                    │  `BrowserWindow` / `dialog` / │
│                    │                    │   `shell.openPath()`          │
└─────────┬──────────┴─────────┬──────────┴───────────────┬───────────────┘
          │                    │                          │
          ▼                    ▼                          ▼
┌───────────────────┐ ┌────────────────────┐ ┌───────────────────────────┐
│ User Media Files  │ │ `userData` JSON    │ │ OS Services               │
│ local video/PDF   │ │ `study-planner-    │ │ `ffprobe` binary (PATH)   │
│ course folders    │ │  data.json` &      │ │ Native Windows            │
│ (`file:///` URLs) │ │ `settings.json`    │ │ notifications / dialogs   │
└───────────────────┘ └────────────────────┘ └───────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Electron Main & Lifecycle | Window creation (`1400x900`, frameless `titleBarStyle: 'hidden'`), `userData` DB/settings bootstrapping, reminder polling, app relaunch/quit | `electron/main.ts` |
| `JsonDB` | In-memory JSON document store with synchronous `fs.writeFileSync` persistence for courses, file entries, reminders, and routines | `electron/main.ts` |
| File Scanner & Probe Queue | Recursive folder scanning (videos & PDFs only), flat entry indexing, and concurrency-limited (`4`) `ffprobe` duration probing | `electron/main.ts` |
| Preload Bridge | Exposes typed-by-convention `window.electronAPI` surface via `contextBridge` with `ipcRenderer.invoke` wrappers (34 channels) | `electron/preload.ts` |
| Shared Contracts | TypeScript interfaces for `ElectronAPI`, domain models (`Course`, `FileEntry`, `Reminder`, `Routine`, `RoutineTask`), and UI types (`ViewType`, `LayoutMode`, `AppSettings`) | `src/types/index.ts` |
| Renderer State Store | Central Zustand store (`useAppStore`) managing view routing, history stack, sidebar visibility, course/file/stats caches, players, reminders, routines, dashboard aggregates, and settings | `src/stores/appStore.ts` |
| App Shell & View Router | Bootstraps initial store loads on mount, applies dark/light and accent CSS classes to `document.documentElement`, renders titlebar drag strip, conditional `Sidebar`, and view switch | `src/App.tsx` |
| Sidebar | Left `280px` navigation rail (primary views + course list with inline progress bars and quick-add course button) | `src/components/Sidebar.tsx` |
| Dashboard | Aggregated study stats grid, overall progress bar, recent watched videos (resume on click), and recent PDFs | `src/components/Dashboard.tsx` |
| Courses Area | Course grid with add, rescan, and delete controls and per-course completion progress | `src/components/CoursesArea.tsx` |
| Course Detail | Folder-level browser with breadcrumb trail, inline double-click renaming (`EditableTitle`), context menu (rescan/delete), and click-to-open video/PDF launchers | `src/components/CourseDetail.tsx` |
| Video Player | Custom HTML5 `<video>` player with keyboard shortcuts, playlist navigation, 5s progress autosave, completion reminder modal, and split/popup PDF viewer integration | `src/components/VideoPlayer.tsx` |
| Embedded PDF Viewer | Reusable header + Chromium `<iframe src="file:///...">` PDF pane used inside `VideoPlayer` split and popup modes | `src/components/PdfViewer.tsx` |
| Standalone PDF Viewer | Full-viewport PDF viewer with dropdowns for same-folder videos/PDFs, switch-to-split-view action, and a draggable/resizable floating `VideoPopup` mini-player | `src/components/StandalonePdfViewer.tsx` |
| Reminder Area | Reminder creation form (one-time or hourly/daily/weekly recurring), test notification trigger, and upcoming/past lists grouped by `title` | `src/components/ReminderArea.tsx` |
| Routine Manager | Daily study routine CRUD with cascading folder picker, time-split slider (`watch_percent`/`notes_percent`), and live Ongoing/Upcoming/Overdue target buckets | `src/components/RoutineManager.tsx` |
| Settings | Theme mode (`light`/`dark`/`system`), background accent and text accent pickers, plus uncommitted Danger Zone factory reset button calling `window.electronAPI.resetApp()` | `src/components/Settings.tsx` |
| Shared UI & Helpers | Custom accessible dropdown (`Select`), inline rename input (`EditableTitle`), formatting/display helpers (`helpers.ts`), and Tailwind class merger (`cn` in `tw.ts`) | `src/components/ui/Select.tsx`, `src/components/EditableTitle.tsx`, `src/utils/helpers.ts`, `src/utils/tw.ts` |

## Pattern Overview

**Overall:** Two-process Electron IPC architecture with a client-side Zustand store and flat JSON file persistence (no HTTP server, no SQL database, no URL router).

**Key Characteristics:**
- **Request/response IPC only:** Every main-process capability is registered via `ipcMain.handle` in `electron/main.ts` and invoked via `ipcRenderer.invoke` in `electron/preload.ts`. There are no main-to-renderer push channels (`webContents.send`).
- **Local-first reference model:** Course media files are indexed by path (`folder_path`, `file_path`, `relative_path`, `parent_path`) without copying or modifying user files on disk.
- **View-state navigation:** Routing is a discriminated union (`ViewType`) and history array (`viewHistory`) inside `src/stores/appStore.ts`, rendered by a `switch (currentView)` in `src/App.tsx` rather than `react-router` or browser hash URLs.
- **Single-file main process:** Database layer, filesystem scanner, `ffprobe` queue, reminder scheduler, IPC wiring, and `BrowserWindow` lifecycle all reside in `electron/main.ts`.
- **Hybrid data access:** Most list/CRUD state flows through `useAppStore`, but several feature components invoke `window.electronAPI` directly for one-off actions, media URL resolution, and window controls.
- **Uncommitted working-tree addition:** A factory-reset flow (`app:reset` IPC handler in `electron/main.ts`, `resetApp` bridge in `electron/preload.ts`, `ElectronAPI.resetApp` in `src/types/index.ts`, and Danger Zone UI in `src/components/Settings.tsx`) is currently modified and uncommitted in git. Separate uncommitted Expo/EAS config files (`app.json` untracked, `eas.json` staged) exist at the repo root with no mobile source code.

## Layers

**Electron Main Layer:**
- Purpose: Owns OS integration, persistence, filesystem traversal, subprocess duration probing, scheduled notifications, and Electron window management.
- Location: `electron/main.ts`
- Contains: `JsonDB`, `scanDirectory`, `flattenNodes`, `setupIPC` (34 `ipcMain.handle` handlers), `queueFfprobe` / `getVideoDurationFfprobe`, `startReminderChecker`, `createWindow`, and `app` lifecycle hooks.
- Depends on: Node built-ins (`path`, `fs`, `child_process`), Electron APIs (`app`, `BrowserWindow`, `ipcMain`, `dialog`, `Notification`, `shell`), and system `ffprobe` binary.
- Used by: `electron/preload.ts` over IPC channels.

**Preload Bridge Layer:**
- Purpose: Isolates renderer from Node/Electron globals while exposing a narrow `window.electronAPI` contract.
- Location: `electron/preload.ts`
- Contains: `contextBridge.exposeInMainWorld('electronAPI', { ... })` mapping 34 camelCase JS methods to `domain:action` IPC channels.
- Depends on: Electron `contextBridge` and `ipcRenderer`.
- Used by: `src/stores/appStore.ts` and multiple components in `src/components/`.

**Shared Types & Utilities Layer:**
- Purpose: Provides compile-time contracts (`window.electronAPI` global augmentation and domain interfaces) and pure formatting/class helpers.
- Location: `src/types/index.ts`, `src/utils/helpers.ts`, `src/utils/tw.ts`
- Contains: `ElectronAPI`, domain models, `formatDuration`, `formatDurationHuman`, `calcProgress`, `getDisplayName`, `buildTree` (unused), `formatDate`, `getFileExt` (unused), `cn`.
- Depends on: `clsx`, `tailwind-merge` (for `tw.ts` only).
- Used by: Store and all React components.

**Renderer State Layer:**
- Purpose: Holds client-side cache of DB data, active media player payloads, navigation state, and theme settings; coordinates multi-step IPC sequences and background duration refreshes.
- Location: `src/stores/appStore.ts`
- Contains: Single Zustand hook `useAppStore` (`AppState` interface with navigation, sidebar, courses, `courseFiles`, `videoPlayer`, `pdfPlayer`, `reminders`, `routines`, `todayTasks`, `dashboardStats`, `recentActivity`, `recentPdfs`, `settings`, `viewHistory`).
- Depends on: `zustand`, `window.electronAPI`, `src/types/index.ts`.
- Used by: `src/App.tsx` and feature components.

**Renderer UI Layer:**
- Purpose: Renders frameless desktop shell, dashboard/management views, custom video player, PDF viewers, and shared controls.
- Location: `src/App.tsx`, `src/components/*.tsx`, `src/components/ui/Select.tsx`, `src/index.css`
- Contains: View components (switched by `currentView`), embedded viewers, reusable inputs, CSS custom property theme definitions.
- Depends on: `useAppStore`, `window.electronAPI` (direct calls in 7 components), `lucide-react`, `src/utils/*`, `src/types/index.ts`.
- Used by: `src/main.tsx` mounted into `#root` of `index.html`.

## Data Flow

### Primary Request Path (IPC Mutation + Store Refresh)

1. User triggers an action in a view component (e.g., clicking **Add Course Folder** in `src/components/CoursesArea.tsx:35` or `src/components/Sidebar.tsx:52`).
2. Component invokes a store action (`useAppStore().addCourse()` at `src/stores/appStore.ts:123`).
3. Store calls `window.electronAPI.selectFolder()` and then `window.electronAPI.addCourse(folderPath)` (`src/stores/appStore.ts:124-127`).
4. `electron/preload.ts:5,8` forwards both calls via `ipcRenderer.invoke('dialog:selectFolder')` and `ipcRenderer.invoke('course:add', folderPath)`.
5. `electron/main.ts:424-443` opens the native directory dialog, checks duplicates (`db.courseExists`), inserts the `DBCourse`, recursively scans `.mp4`/`.mkv`/`.avi`/`.webm`/`.mov`/`.wmv`/`.pdf` via `scanDirectory()`, flattens nodes via `flattenNodes()` into `db.data.fileEntries`, and persists synchronously via `db.save()`.
6. Store calls `get().loadCourses()` (`src/stores/appStore.ts:133`), which fetches courses and per-course stats and triggers background `window.electronAPI.scanDurations(course.id)` for any course where `stats.unscannedVideos > 0`.
7. React re-renders subscribed components (`Sidebar`, `CoursesArea`, `Dashboard`).

### Course Import & Background Duration Scanning Flow

1. `loadCourses()` (`src/stores/appStore.ts:91-114`) or `loadCourseFiles(courseId)` (`src/stores/appStore.ts:157-180`) checks for unscanned videos (`unscannedVideos > 0` or `duration_seconds === 0`).
2. Store fires non-awaited `window.electronAPI.scanDurations(courseId)` IPC call.
3. `electron/main.ts:663-690` guards against duplicate scans per course using `scanningCourses` (`Set<number>`), then submits every unscanned video to `queueFfprobe()`.
4. `processProbeQueue()` (`electron/main.ts:696-704`) runs up to `MAX_CONCURRENT_PROBES = 4` `execFile('ffprobe', ...)` calls concurrently (10s timeout each), writing each discovered duration immediately with `db.setVideoDuration()` (which writes the entire JSON file per video).
5. When `Promise.all` resolves, the renderer refreshes `courseFiles` and/or `courseStats` if `result.scanned > 0`.

### Video Playback, Progress Persistence & Split PDF Flow

1. Clicking a video calls `openVideo(fileEntry, courseId, initialPdf?, initialLayout?, initialVideoFirst?)` (`src/stores/appStore.ts:185-196`), ensuring `courseFiles[courseId]` is loaded, fetching `getSiblingPdfs(fileEntry.id)` (PDFs sharing `path.dirname(file.file_path)`), storing `videoPlayer`, switching `currentView` to `'video-player'` (which hides `Sidebar`), and calling `window.electronAPI.toggleFullscreen()`.
2. `src/components/VideoPlayer.tsx:99` resolves a `file:///` URL via `window.electronAPI.getVideoUrl()`, binds `<video>` directly to it, auto-selects a matching-basename or sole sibling PDF (`VideoPlayer.tsx:104-117`), and resumes at `fileEntry.watched_seconds` if `< 98%` watched (`VideoPlayer.tsx:210-212`).
3. Every 5 seconds (`VideoPlayer.tsx:181`), on `onEnded` (`VideoPlayer.tsx:217`), and on `handleBack` (`VideoPlayer.tsx:266`), the player persists progress via `window.electronAPI.updateVideoProgress(id, watched, duration)`. `JsonDB.updateVideoProgress` (`electron/main.ts:173-183`) marks `is_completed = 1` when `watched / duration >= 0.98` and writes `study-planner-data.json`.
4. When `layoutMode` is `'popup'` or `'custom'`, `VideoPlayer` mounts `src/components/PdfViewer.tsx`, which fetches `getPdfUrl()` and appends `#view=Fit` (vertical split) or `#view=FitH` (horizontal split/popup) inside a Chromium `<iframe>`.
5. Returning via `handleBack()` opens a completion reminder modal if progress `>= 98%`; saving selected presets calls `window.electronAPI.addReminder()` directly (bypassing Zustand) and then calls `closeVideo()`, which exits fullscreen, pops `viewHistory`, and refreshes stats, files, dashboard, and routines.

### Standalone PDF Viewer & Popup Video Flow

1. Clicking a PDF calls `openPdf(fileEntry, courseId)` (`src/stores/appStore.ts:226-236`), loading `courseFiles[courseId]` if missing, setting `pdfPlayer`, hiding `Sidebar`, navigating to `'pdf-viewer'`, and toggling fullscreen.
2. `src/components/StandalonePdfViewer.tsx` renders the PDF inside an `<iframe>` and lists same-folder videos/PDFs from `courseFiles[courseId]`.
3. From the PDF viewer, a video can open either as an in-page floating `VideoPopup` (local component state, no progress tracking/autosave) or by calling `openVideo(video, courseId, fileEntry, 'custom', false)` to switch into `VideoPlayer` split mode.

### Daily Routine Scheduling Flow

1. `loadRoutines()` (`src/stores/appStore.ts:273-279`) fetches `routine:getAll` and `routine:getTodayTasks` in parallel.
2. `electron/main.ts:558-636` returns `[]` on Sundays (`today.getDay() === 0`) and on the last day of the month. Otherwise, for each routine:
   - Computes `watchTimeSec` from `start_time`, `end_time` (wrapping past midnight), and `watch_percent`.
   - If `routine.last_assigned_date !== todayStr` (UTC `YYYY-MM-DD`), selects unwatched videos ordered by `sort_order >= minSortOrder` (where `minSortOrder` is the first file under `target_path` if specified), accumulates videos until `watchTimeSec` would be exceeded (always including at least one video), and saves `last_assigned_date` + `assigned_file_ids` onto the routine record.
   - Returns only assigned videos that are still `is_completed === 0`.
3. `src/components/RoutineManager.tsx:116-135` buckets `todayTasks` client-side against `currentTime` into `ongoingTasks`, `upcomingTasks`, and `overdueTasks`, checking every 60 seconds and reloading at midnight.

### Reminder Polling & Native Notification Flow

1. `startReminderChecker()` (`electron/main.ts:740-773`) runs `setInterval(..., 30000)` inside the main process.
2. Every 30 seconds it calls `db.getDueReminders()` (`is_active === 1 && remind_at <= new Date().toISOString()`).
3. For each due reminder it shows an OS `Notification` (clicking focuses `mainWindow`). Recurring reminders (`hourly`/`daily`/`weekly`) advance `remind_at` by `3600000`/`86400000`/`604800000` ms; one-time reminders set `is_active = 0`. Both update `study-planner-data.json`.

### Settings & Theme Persistence Flow

1. `src/App.tsx:16-22` calls `loadSettings()` on mount, merging saved JSON from `userData/settings.json` over defaults `{ theme: 'dark', accent: 'blue', textAccent: 'blue' }`.
2. An effect in `src/App.tsx:25-44` toggles `.dark`, `.theme-{accent}`, and `.text-theme-{textAccent}` classes on `document.documentElement`, updating CSS custom properties in `src/index.css:74-114`.
3. Changing a setting in `src/components/Settings.tsx` calls `updateSettings()`, which updates Zustand synchronously and defers `window.electronAPI.saveSettings(next)` inside `setTimeout(..., 0)` (`src/stores/appStore.ts:314-328`).

### Factory Reset Flow (Uncommitted Working-Tree Feature)

1. User clicks **Reset Data** in `src/components/Settings.tsx:104-114` and confirms `window.confirm(...)`.
2. Component calls `window.electronAPI.resetApp()` (`electron/preload.ts:33`), invoking `app:reset` (`electron/main.ts:398-404`).
3. Main process deletes `userData/study-planner-data.json` and `userData/settings.json` if present, then calls `app.relaunch()` and `app.exit(0)`.

### State Management & Routing Summary

- **Single global store:** `useAppStore` (`src/stores/appStore.ts`) is the only global state container; no Context providers or external query libraries are used.
- **Navigation model:** `currentView: ViewType` supports 8 views: `'dashboard'`, `'courses'`, `'reminders'`, `'routines'`, `'course-detail'`, `'video-player'`, `'pdf-viewer'`, `'settings'`.
- **History stack:** `setView()` appends the prior view to `viewHistory` and sets `sidebarVisible = view !== 'video-player' && view !== 'pdf-viewer'`. `goBack()` pops the last entry. `src/App.tsx:86` passes `key={currentView}` to trigger the CSS `.view-transition` fade animation on view changes.
- **Persistence files:**
  - `path.join(app.getPath('userData'), 'study-planner-data.json')` — `{ courses, fileEntries, reminders, routines, nextId }` (`electron/main.ts:814`).
  - `path.join(app.getPath('userData'), 'settings.json')` — `{ theme, accent, textAccent }` (`electron/main.ts:815`).
  - On Windows, `app.getPath('userData')` resolves under `%APPDATA%/study-planner` (derived from `package.json` `name`).

## Key Abstractions

**`JsonDB` (`electron/main.ts:64-322`):**
- Purpose: Lightweight embedded persistence layer mirroring relational tables (`courses`, `fileEntries`, `reminders`, `routines`) with integer auto-increment counters in `nextId`.
- Pattern: Repository/active-store singleton instantiated once inside `app.whenReady()`. Every mutating method except `addFileEntry`/`deleteFileEntries` immediately calls `this.save()`. `deleteFileEntries` + `restoreFileData` preserve `custom_title`, `watched_seconds`, `is_completed`, and `duration_seconds` keyed by `file_path` across course rescans.

**`useAppStore` (`src/stores/appStore.ts:68-345`):**
- Purpose: Unified renderer state + async IPC façade.
- Pattern: Zustand `create<AppState>((set, get) => ...)` combining synchronous UI setters, async IPC loaders, and side-effectful view transitions (`openVideo`, `closeVideo`, `openPdf`, `closePdf`).

**`ElectronAPI` (`src/types/index.ts:3-38` & `electron/preload.ts:3-57`):**
- Purpose: Typed boundary contract between renderer and main process.
- Pattern: Manual mirror — every channel requires updates in `electron/main.ts`, `electron/preload.ts`, and `src/types/index.ts`. (Note: `electron/preload.ts` does not import `ElectronAPI` to enforce parity at compile time.)

**`FileEntry` / Folder Hierarchy (`src/types/index.ts:56-68`):**
- Purpose: Flat array representation of nested directories, videos, and PDFs stored per course with `relative_path`, `parent_path`, and `sort_order`.
- Examples: Built by `scanDirectory()` / `flattenNodes()` (`electron/main.ts:336-393`); queried flat in `CourseDetail.tsx:33-42` and prefix-filtered in `RoutineManager.tsx:52-69`.

**`EditableTitle` (`src/components/EditableTitle.tsx`) & `Select` (`src/components/ui/Select.tsx`):**
- Purpose: Reusable inline rename control (double-click to edit, Enter/blur saves, Escape cancels) and custom keyboard-accessible combobox replacing native `<select>` elements across `Settings`, `ReminderArea`, and `RoutineManager`.

## Entry Points

**Electron Main Entry:**
- Location: `electron/main.ts` (compiled to `dist-electron/main.js`, declared as `"main": "dist-electron/main.js"` in `package.json:5`).
- Triggers: `electron .` during dev (`npm start`), or NSIS-installed executable in production.
- Responsibilities: Initializes `JsonDB`, registers 34 IPC handlers, creates `BrowserWindow` loading `process.env.VITE_DEV_SERVER_URL` in dev or `dist/index.html` in production, and starts the 30s reminder checker.

**Electron Preload Entry:**
- Location: `electron/preload.ts` (compiled to `dist-electron/preload.js`, referenced by `BrowserWindow` `webPreferences.preload` at `electron/main.ts:792`).
- Triggers: Executed automatically before renderer scripts load in the isolated preload world.
- Responsibilities: Exposes `window.electronAPI`.

**Renderer Entry:**
- Location: `index.html` → `src/main.tsx` → `src/App.tsx`.
- Triggers: Loaded by `mainWindow.loadURL()` (Vite dev server `http://localhost:5173`) or `mainWindow.loadFile('../dist/index.html')`.
- Responsibilities: Mounts React 18 `StrictMode` root, imports `src/index.css`, and kicks off initial `loadSettings`, `loadCourses`, `loadReminders`, `loadDashboard`, `loadRoutines`.

## Architectural Constraints

- **Threading:** Electron main process runs a single Node.js event loop; `JsonDB.save()` uses synchronous `fs.writeFileSync` and `scanDirectory()` uses synchronous `fs.readdirSync`, which can block IPC/UI responsiveness on very large course libraries or frequent `ffprobe` completions. `ffprobe` subprocesses are capped at `MAX_CONCURRENT_PROBES = 4` (`electron/main.ts:692`).
- **Global state:** Module-level mutable singletons exist in `electron/main.ts` (`mainWindow`, `db`, `activeProbes`, `probeQueue`) plus a closure-scoped `scanningCourses: Set<number>` in `setupIPC` (`electron/main.ts:661`). Renderer holds a single global Zustand singleton (`useAppStore` in `src/stores/appStore.ts`).
- **Circular imports:** None detected. Dependency flow is strictly `types` ← `utils` ← `stores` ← `components` ← `App` ← `main`.
- **Electron security & local file loading:** `nodeIntegration: false` and `contextIsolation: true` are enabled, but `webSecurity: false` is set in `electron/main.ts:795` so `<video>` and `<iframe>` elements can load local `file:///` paths directly from disk.
- **External binary dependency:** Background video duration scanning requires `ffprobe` to be installed and discoverable on the system `PATH` (`electron/main.ts:724`); if absent, probes fail silently and durations stay `0` until a video is played in `<video>`.
- **Platform assumptions:** `package.json` targets Windows x64 NSIS only; `titleBarOverlay` is configured for Windows (`electron/main.ts:786-790`), and `CourseDetail.tsx:55` joins breadcrumb segments with hardcoded `'\\'`.
- **Time zone split in routines:** `routine:getTodayTasks` (`electron/main.ts:559-569`) checks Sunday/month-end using local time (`getDay()`, `getDate()`), while `todayStr` uses UTC (`new Date().toISOString().split('T')[0]`), which can mismatch around midnight in non-UTC time zones.

## Anti-Patterns

### Direct `window.electronAPI` Calls Bypassing Zustand Store

**What happens:** Seven components call `window.electronAPI` directly instead of going through `src/stores/appStore.ts` — including `VideoPlayer.tsx:758` (`addReminder`), `CourseDetail.tsx:80,86,92` (`updateFileTitle`, `updateCourseTitle`, `rescanCourse`), `CoursesArea.tsx:15` (`rescanCourse`), `ReminderArea.tsx:39` (`showNotification`), `Settings.tsx:107` (`resetApp`), `PdfViewer.tsx:22`, `StandalonePdfViewer.tsx:20,181,188`, and multiple video controls in `VideoPlayer.tsx`.
**Why it's wrong:** Mutating backend state without going through store actions leaves caches stale (e.g., `VideoPlayer.tsx:758` adds completion reminders without updating `useAppStore().reminders`) and scatters IPC error handling and fullscreen coordination across UI components.
**Do this instead:** Route state-mutating IPC calls (`addReminder`, `rescanCourse`, `updateCourseTitle`, `updateFileTitle`, `resetApp`) through actions in `src/stores/appStore.ts`, matching `addCourse`/`deleteCourse`/`addRoutine`.

### Unsynchronized Preload / Type Contract & `any` Store Slices

**What happens:** `electron/preload.ts` has no shared type annotation enforcing parity with `ElectronAPI` in `src/types/index.ts`, and `src/stores/appStore.ts:42-50` types `routines: any[]`, `todayTasks: any[]`, `addReminder: (reminder: any)`, and `addRoutine: (routine: any)` despite `Routine`, `RoutineTask`, and `ReminderInput` already existing in `src/types/index.ts`.
**Why it's wrong:** IPC signature drift fails silently at runtime, and `any` disables compile-time checks across `RoutineManager.tsx` and `ReminderArea.tsx`.
**Do this instead:** Import `Routine`, `RoutineTask`, and `ReminderInput` in `src/stores/appStore.ts`, and type `electron/preload.ts` against a shared IPC contract interface.

### Hardcoded Path Separator & Unnormalized Tree Queries

**What happens:** `electron/main.ts` persists OS-native `path.relative()` strings (using `\` on Windows), `RoutineManager.tsx:41` joins `target_path` with `/`, and `CourseDetail.tsx:55` rebuilds breadcrumbs with `accumulated + '\\' + parts[i]`.
**Why it's wrong:** Cross-component path comparisons require ad hoc `.replace(/\\/g, '/')` normalization and can break if course data moves across platforms or uses forward slashes.
**Do this instead:** Normalize `relative_path`, `parent_path`, and `target_path` to POSIX `/` on write inside `scanDirectory()` / `flattenNodes()` (`electron/main.ts:336-393`).

### Fullscreen Toggle Races & Stale React Closures in Media Viewers

**What happens:** Both `openVideo` (`src/stores/appStore.ts:194`) and `openPdf` (`src/stores/appStore.ts:234`) blindly call `window.electronAPI.toggleFullscreen()`. Switching from `StandalonePdfViewer` to `VideoPlayer` split view invokes `toggleFullscreen()` while already fullscreen, exiting fullscreen unexpectedly. In `VideoPlayer.tsx:180-183`, the 5s autosave `setInterval` registers inside `useEffect(..., [])` with a stale `saveProgress` closure, and `handleKeyDown` (`VideoPlayer.tsx:340-372`) omits several callbacks/flags from its dependency array. Also `Sidebar.tsx:76` checks `currentView === 'course-detail'` instead of also checking `selectedCourseId === course.id`, highlighting every course row simultaneously.
**Why it's wrong:** Causes inconsistent fullscreen state, stale completion-notification guards (`isCompleted`), potential missed shortcut transitions (Next/Prev video), and incorrect active row styling.
**Do this instead:** Expose an explicit `window:setFullscreen(enabled: boolean)` IPC handler, keep `saveProgress` in a ref (or include it in the interval effect's deps), complete hook dependency arrays, and gate sidebar active state on `currentView === 'course-detail' && selectedCourseId === course.id`.

### Orphaned Child Records on Course Deletion & Unused Media Dependencies

**What happens:** `JsonDB.deleteCourse()` (`electron/main.ts:131-135`) removes `courses` and `fileEntries` rows, leaving `routines` and `reminders` with dangling `course_id` values. Separately, `pdfjs-dist` and `react-pdf` are listed in `package.json:43,46` even though PDF rendering exclusively uses native Chromium `<iframe>` elements (`src/components/PdfViewer.tsx:78`, `src/components/StandalonePdfViewer.tsx:346`).
**Why it's wrong:** Dangling routines cause `routine:getTodayTasks` to iterate deleted courses with `course: undefined`, and unused PDF libraries inflate `node_modules` / bundle metadata.
**Do this instead:** Cascade-delete (or null out `course_id` on) related `routines` and `reminders` inside `JsonDB.deleteCourse()`, and either wire `react-pdf` or remove unused packages.

## Error Handling

**Strategy:** Best-effort `try/catch` around I/O boundaries in the main process returning `{ error: string }` or `null`, paired with minimal console logging and no React error boundary in the renderer.

**Patterns:**
- **Main process DB & settings I/O:** `JsonDB.load()` / `JsonDB.save()` (`electron/main.ts:72-102`) and `settings:load` / `settings:save` (`electron/main.ts:407-422`) catch errors, call `console.error(...)`, and fall back to empty DB / `null` settings.
- **Main process IPC result envelopes:** Only `course:add` (`electron/main.ts:432-443`) and `course:rescan` (`electron/main.ts:449-461`) wrap logic in `try/catch` and return `{ error: err.message }`. Other handlers (`app:reset`, `course:delete`, `video:updateProgress`, `routine:*`, `reminder:*`) do not catch exceptions; errors reject the renderer's `ipcRenderer.invoke` promise.
- **Background jobs:** `scanDirectory` returns `[]` on unreadable folders (`electron/main.ts:340-342`); `course:scanDurations` swallows per-file `ffprobe` errors via `.catch(() => {})` (`electron/main.ts:681`) and cleans up `scanningCourses` in `finally`; `startReminderChecker` wraps its loop body in `try/catch` (`electron/main.ts:742-771`).
- **Renderer boundaries:** No React `ErrorBoundary` wraps `src/App.tsx` or `src/main.tsx`. `addCourse` (`src/stores/appStore.ts:128-131`) logs `result.error` to console without notifying the user; `loadSettings` (`src/stores/appStore.ts:311`) silently ignores errors with an empty `catch(e) {}`; `saveSettings` (`src/stores/appStore.ts:321-324`) logs failures to `console.error`. Destructive actions rely on synchronous `window.confirm()`.

## Cross-Cutting Concerns

**Logging:** `console.error` for error paths in both processes plus diagnostic `console.log` statements inside `routine:getTodayTasks` (`electron/main.ts:593,595,603`). No structured logger, log levels, or log file rotation.
**Validation:** Minimal. HTML5 `required` attributes guard the reminder form (`src/components/ReminderArea.tsx:113,136`); `RoutineManager` disables Save when `selectedCourse === ''`; `course:add` checks duplicate `folder_path`. Main-process IPC handlers trust incoming argument types/shapes with no schema validator (e.g., Zod) and no path sanitization before `shell.openPath` or `file:///` construction.
**Authentication:** Not applicable (single-user offline desktop app with no accounts, tokens, or network backend).
**Theming & Styling:** Tailwind utility classes backed by semantic CSS variables (`--color-bg-*`, `--color-text-*`, `--color-accent-*`) in `src/index.css:74-114` and mapped under both `background`/`text`/`accent` and legacy `sp.*` aliases in `tailwind.config.js:9-44`. Several hardcoded hex colors persist in progress bars (`#00b894`, `#6c5ce7` in `Sidebar.tsx`, `CoursesArea.tsx`, `CourseDetail.tsx`), initial window background (`#0f0f13` in `index.html:8` and `electron/main.ts:783`), and split border (`#2e2e44` in `VideoPlayer.tsx:700-701`).
**Windowing & Fullscreen:** Frameless window with Windows `titleBarOverlay` (`height: 36px`). `src/App.tsx:72-74` renders a fixed `36px` `.titlebar-drag` strip except during `'video-player'` and `'pdf-viewer'`; interactive elements in `Sidebar.tsx` and `StandalonePdfViewer.tsx` opt out with `.titlebar-no-drag` (`-webkit-app-region: no-drag`).

---

*Architecture analysis: 2026-12-27*
