---
last_mapped_commit: 86a6f961401bc869fe8ce281291e494bb390f120
last_mapped_at: 2026-12-27
---
<!-- refreshed: 2026-12-27 -->
# Codebase Concerns

**Analysis Date:** 2026-12-27

## Tech Debt

**Monolithic Main Process & Video Player Modules:**
- Issue: Core application logic is concentrated in two oversized files: `electron/main.ts` (823 lines; database, filesystem scanner, 27 IPC handlers, routine scheduler, `ffprobe` queue, reminder timer, window lifecycle) and `src/components/VideoPlayer.tsx` (866 lines; playback controls, autosave, keyboard shortcuts, split/popup layout engine, drag/resize handlers, completion modal, reminder creation, dropdown selectors).
- Files: `electron/main.ts:1-823`, `src/components/VideoPlayer.tsx:1-866`
- Impact: Every change risks cross-cutting regressions (already visible in stale-closure autosave and keyboard bugs inside `VideoPlayer.tsx`), and makes unit testing main-process logic in isolation impossible.
- Fix approach: Split `electron/main.ts` into `electron/db.ts`, `electron/scanner.ts`, `electron/ffprobe.ts`, `electron/reminders.ts`, `electron/routines.ts`, and `electron/ipc.ts`; decompose `src/components/VideoPlayer.tsx` into playback hook, layout container, floating popup, controls bar, dropdown menus, and completion modal components.

**Duplicated Video Popup & PDF Embedding Logic:**
- Issue: `VideoPopup` inside `src/components/StandalonePdfViewer.tsx:7-148` duplicates video playback, progress bar, drag/resize, and keyboard shortcuts from `src/components/VideoPlayer.tsx`, while omitting progress persistence (`updateVideoProgress`). Similarly, PDF `<iframe>` rendering is duplicated in `src/components/PdfViewer.tsx:78-82` and `src/components/StandalonePdfViewer.tsx:346-350` with inconsistent `#view=` hash parameters (`PdfViewer.tsx:26` sets `#view=Fit`/`#view=FitH`; `StandalonePdfViewer.tsx:347` omits it).
- Files: `src/components/StandalonePdfViewer.tsx:7-148,346-350`, `src/components/PdfViewer.tsx:22-27,78-82`
- Impact: Watching a lecture in popup mode from the standalone PDF viewer silently loses all watch progress and never marks the video completed; bug fixes must be applied in two places.
- Fix approach: Extract a shared video-playback hook/progress-saver and a shared PDF frame component consumed by both views.

**Broken TypeScript Configuration & Suppressed Strictness:**
- Issue: Running `npx tsc --noEmit` fails immediately with `error TS6310: Referenced project 'C:/Users/Naveen Jajra/StudyPlanner/tsconfig.node.json' may not disable emit.` because `tsconfig.node.json:7,9` sets both `"composite": true` and `"noEmit": true`. In addition, `tsconfig.json:18-19` disables `noUnusedLocals` and `noUnusedParameters`, and `package.json:7` (`"build": "vite build && electron-builder"`) never runs `tsc`.
- Files: `tsconfig.json:18-19,27`, `tsconfig.node.json:7,9`, `package.json:7`
- Impact: Two strict TypeScript errors currently sit undetected in `src/` (see Known Bugs below), and type regressions ship silently into installers.
- Fix approach: Remove `"noEmit": true` (or remove `"composite": true` / drop the project reference) in `tsconfig.node.json`, fix the existing strict errors, add `"typecheck": "tsc --noEmit"` to `package.json`, and run it before `vite build`.

**Undefined Tailwind Utility Classes Silently Dropped:**
- Issue: Several class names do not exist in `tailwind.config.js:1-71` or `src/index.css:1-114` and produce zero rules in `dist/assets/index-CyIc52Kn.css` (verified: 0 matches):
  - `hover:bg-accent-main-hover` (should be `hover:bg-accent-hover`, defined at `tailwind.config.js:24`)
  - `text-sp-accent` / `hover:text-sp-accent` (`sp-accent` is absent from `tailwind.config.js:31-42`)
  - `hover:border-sp-border-hover` (absent from `tailwind.config.js`)
  - `animate-slide-in`, `animate-slide-up`, `animate-fade-in` (only `tailwindcss-animate`'s `animate-in`/`fade-in`/`slide-in-from-bottom-2` are available)
- Files: `src/App.tsx:78`, `src/components/CoursesArea.tsx:36,56,82`, `src/components/Dashboard.tsx:41`, `src/components/ReminderArea.tsx:83,93,179,221`, `src/components/RoutineManager.tsx:164,193,201,240,297`, `src/components/VideoPlayer.tsx:773,826`
- Impact: Hover states, accent icons/labels, and entrance animations silently fail to render.
- Fix approach: Replace with valid theme tokens (`hover:bg-accent-hover`, `text-accent-text`, `hover:border-accent-main/50`) and `tailwindcss-animate` classes (or define custom keyframes in `src/index.css`).

**Hardcoded Colors Bypassing Theme Tokens:**
- Issue: Multiple components hardcode hex colors instead of CSS custom properties from `src/index.css:76-114`, and `tailwind.config.js:30` still carries a leftover comment referencing "Kaku variables".
- Files: `src/components/CoursesArea.tsx:125`, `src/components/CourseDetail.tsx:214,264,307`, `src/components/Sidebar.tsx:107` (`#00b894`, `#6c5ce7`), `src/components/VideoPlayer.tsx:700-701` (`#2e2e44`), `src/components/PdfViewer.tsx:71` (`#323639`), `index.html:8` (`#0f0f13`), `electron/main.ts:783,786-790` (`#0f0f13`, `#e8e8f0`)
- Impact: Light theme and user-selected accent colors do not apply consistently to progress bars, borders, window chrome, or initial paint.
- Fix approach: Replace hardcoded hex values with `accent-main`, `status-success`, and `sp-border` tokens; update `mainWindow.setTitleBarOverlay(...)` via IPC when theme changes.

**Dead Code, Unused Exports, Unused Preload Methods & Debug Logs:**
- Issue: Several functions, types, imports, fields, and IPC endpoints are unused, and debug `console.log` statements remain in routine scheduling:
  - Unused helpers/types: `buildTree` (`src/utils/helpers.ts:63`), `getFileExt` (`src/utils/helpers.ts:130`), `TreeNode` (`src/types/index.ts:135-145`)
  - Unused IPC/preload endpoints: `reminder:update` / `updateReminder` (`electron/main.ts:526`, `electron/preload.ts:39`), `file:openExternal` / `openExternal` (`electron/main.ts:652`, `electron/preload.ts:56`)
  - Unused bindings/imports: `updateSettings` (`src/App.tsx:14`), `selectCourse` and `courses` (`src/components/Dashboard.tsx:7`), `courses` (`src/components/ReminderArea.tsx:12`), `Layout`/`Square`/`SlidersHorizontal` (`src/components/VideoPlayer.tsx:9`), `otherPdfs` (`src/components/VideoPlayer.tsx:86`), `isPlaying` state written but never read (`src/components/StandalonePdfViewer.tsx:11,127-128`), `is_archived` field never set to `1` (`electron/main.ts:35,111,119,138`)
  - Duplicate settings type: inline object type in `src/stores/appStore.ts:59-61` and `src/types/index.ts:22` duplicates `AppSettings` (`src/types/index.ts:157-161`)
  - Leftover debug logs: `electron/main.ts:596,598,606`
  - Unnecessary Vite plugin: `vite-plugin-electron-renderer` (`vite.config.ts:4,34`) is enabled despite `nodeIntegration: false` and `contextIsolation: true`.
- Files: Listed above; also `src/components/VideoPlayer.tsx:140-143` contains stale scratch comments.
- Impact: Expands preload attack surface, increases reader confusion, and produces noisy stdout in production logs.
- Fix approach: Remove dead exports/imports/debug logs, reuse `AppSettings`, and verify renderer builds cleanly without `vite-plugin-electron-renderer`.

**Blocking Native `confirm()` Dialogs & Missing Click-Outside Handlers:**
- Issue: Destructive actions use synchronous browser `confirm()` / `window.confirm()`, and dropdown menus in `VideoPlayer.tsx:50,55-58` and `CourseDetail.tsx:19` lack click-outside dismissal (unlike `StandalonePdfViewer.tsx:167-177` and `Select.tsx:35-43`).
- Files: `src/components/Settings.tsx:106`, `src/components/CoursesArea.tsx:21`, `src/components/CourseDetail.tsx:19,99`, `src/components/VideoPlayer.tsx:50,55-58`
- Impact: Native confirm dialogs look unstyled and block the renderer thread; open menus stay stuck over video/course content until toggled manually.
- Fix approach: Build a shared in-app confirmation modal and a `useClickOutside` hook for all popover menus.

**Duplicate DOM ID in Reusable `Select` Component:**
- Issue: `src/components/ui/Select.tsx:120,141` hardcodes `aria-controls="select-listbox"` and `id="select-listbox"` for every rendered instance.
- Files: `src/components/ui/Select.tsx:120,141`, rendered multiple times simultaneously in `src/components/RoutineManager.tsx:86-103,205-213`
- Impact: Invalid duplicate DOM IDs break screen-reader association when multiple dropdowns appear on the same page.
- Fix approach: Generate a unique ID per instance with React's `useId()`.

---

## Known Bugs

**Stale Closure in `VideoPlayer` 5-Second Autosave Corrupts Progress:**
- Symptoms: Switching to a second video via Next/Prev (`VideoPlayer.tsx:87-93`) or the top-bar Video dropdown (`VideoPlayer.tsx:480`) saves the *new* video's `currentTime`/`duration` under the *first* video's `fileEntry.id`, and re-triggers completion notifications every 5 seconds once >=98% watched.
- Files: `src/components/VideoPlayer.tsx:180-183,193-203`, `src/App.tsx:85`
- Trigger: Open Video A, then switch to Video B without leaving `video-player` view. Because `App.tsx:85` keys `<main>` on `currentView`, `VideoPlayer` never unmounts, while the `useEffect` at `VideoPlayer.tsx:180-183` has `[]` dependencies and holds a frozen reference to the initial `saveProgress` closure.
- Workaround: Exit back to Course Detail before opening the next video.

**Switching Videos Inside `VideoPlayer` Leaks Stale UI & PDF State:**
- Symptoms: `activePdf`, `isCompleted`, `showCompletionModal`, `selectedReminders`, `currentTime`, `duration`, and `playbackRate` are not reset when `fileEntry` changes (`VideoPlayer.tsx:96-123` only updates `videoUrl` and auto-picks a PDF when `!activePdf`).
- Files: `src/components/VideoPlayer.tsx:96-123,440-450`
- Trigger: Open Video A (with a PDF open or at `1.5x` speed or completed), then switch to Video B in another folder. The old PDF stays displayed, completion badge persists, and the UI displays `1.5x` even though the `<video>` element resets playbackRate to `1`.
- Workaround: Back out of `VideoPlayer` between videos (or key `<VideoPlayer key={videoPlayer?.fileEntry.id} />`).

**Blank Screen on Back Navigation After Switching Videos or PDFs:**
- Symptoms: Returning from `VideoPlayer` or `StandalonePdfViewer` shows a blank black screen with the sidebar hidden.
- Files: `src/stores/appStore.ts:69-77,193,205-210,232,237-247,330-342`, `src/components/VideoPlayer.tsx:378`, `src/components/StandalonePdfViewer.tsx:208`
- Trigger: Open Video A → switch to Video B (`openVideo` pushes `'video-player'` onto `viewHistory`) → click Back (`closeVideo` sets `videoPlayer: null` and `goBack()` pops `'video-player'`). Exact same sequence occurs when switching PDFs inside `StandalonePdfViewer.tsx:325`.
- Workaround: Restart the app (no sidebar is visible to navigate away).

**`openVideo` / `openPdf` Exit Fullscreen When Already Fullscreen:**
- Symptoms: Clicking Next/Prev video, launching Split View from `StandalonePdfViewer`, or picking another PDF while already fullscreen unexpectedly *exits* fullscreen.
- Files: `src/stores/appStore.ts:194,233`
- Trigger: Invoke `openVideo` or `openPdf` while `mainWindow.isFullScreen()` is `true`; both unconditionally call `window.electronAPI.toggleFullscreen()`.
- Workaround: Press `F` to re-enter fullscreen.

**Stale Closure & Missing Input-Focus Guard in Keyboard Shortcuts:**
- Symptoms: Typing `space`, `k`, `j`, `l`, `h`, `;`, `n`, `p`, `m`, or `f` into the Reminder Name input (`VideoPlayer.tsx:783-789`) triggers playback/seeking/navigation/mute/fullscreen shortcuts. Additionally, `handleKeyDown` (`VideoPlayer.tsx:340-372`) omits `hasNext`, `hasPrev`, `playNext`, `playPrev`, `handleBack`, `autoOpenPdfMode`, `handlePdfButtonClick`, `duration`, `fileEntry`, `activePdf`, and `siblingPdfs` from its dependency array, and `ArrowUp`/`ArrowDown` (`VideoPlayer.tsx:359-364`) does not clear `isMuted`.
- Files: `src/components/VideoPlayer.tsx:340-372,783-789`, `src/components/StandalonePdfViewer.tsx:88-99,192-206`
- Trigger: Finish a video, open the completion modal, and type a reminder title containing shortcut letters.
- Workaround: Avoid shortcut letters or copy-paste reminder titles.

**Packaged Window Icon Path Missing Inside `app.asar`:**
- Symptoms: At runtime in packaged builds, `BrowserWindow` requests an icon path that does not exist inside `app.asar` (verified: `release/win-unpacked/resources/build/icon.ico` does not exist; `release/builder-debug.yml` explicitly excludes `'!build{,/**/*}'`).
- Files: `electron/main.ts:784`, `package.json:19-22`
- Trigger: Launch the packaged `Study Planner.exe`. (EXE file icon still works via `build.win.icon` at `package.json:27`, but runtime `BrowserWindow` icon lookup fails.)
- Workaround: None; move icon into `public/` or include `build/icon.ico` in `build.files` / `extraResources`.

**Two Strict TypeScript Errors Masked by `TS6310`:**
- Symptoms: Running `tsc` directly on `src/main.tsx`, `electron/main.ts`, and `electron/preload.ts` with `--strict` fails with exit code 2:
  - `src/components/ReminderArea.tsx(155,25): error TS2322: Type 'string | undefined' is not assignable to type 'string'.` (`formData.recurrenceInterval`)
  - `src/stores/appStore.ts(310,24): error TS2322: Type '{ theme: string; accent: string; textAccent: string; }' is not assignable to type '{ theme: "light" | "dark" | "system"; accent: AccentColor; textAccent: AccentColor; }'.` (`ElectronAPI.loadSettings` in `src/types/index.ts:22` types fields as `string`)
- Files: `src/components/ReminderArea.tsx:155`, `src/stores/appStore.ts:310`, `src/types/index.ts:22`
- Trigger: Run strict typecheck bypassing `tsconfig.node.json`'s `TS6310` failure.
- Workaround: Default `formData.recurrenceInterval || 'daily'` and change `loadSettings` return type to `Promise<Partial<AppSettings> | null>`.

**`course:rescan` Can Permanently Wipe Course Progress on Transient Errors:**
- Symptoms: Rescanning a course on an unmounted external drive or renamed folder deletes all file entries and watched progress permanently.
- Files: `electron/main.ts:190-217,340-344,449-461`
- Trigger: `course:rescan` calls `db.deleteFileEntries(courseId)` *before* `scanDirectory()`. If `fs.readdirSync` throws, `scanDirectory` silently returns `[]`, and `restoreFileData()` saves an empty list over the JSON database. Even on success, rescan assigns brand-new numeric `fileEntry.id`s (`electron/main.ts:149`), breaking any routine's `assigned_file_ids` for the rest of the day.
- Workaround: Reconnect drive before rescanning.

**Unencoded `file:///` URLs Break Paths Containing `#`, `?`, or `%`:**
- Symptoms: Videos or PDFs whose folder or file name contains `#`, `?`, or `%` (e.g., `C# Basics`, `100% Guide.pdf`) fail to load or truncate at the special character.
- Files: `electron/main.ts:495-501`
- Trigger: Open any course file with URL-reserved characters; handler returns raw `` `file:///${filePath.replace(/\\/g, '/')}` `` instead of `url.pathToFileURL(filePath).href` or a custom protocol.
- Workaround: Rename files/folders to remove `#`, `?`, and `%`.

**Deleted Courses Leave Orphaned Routines & Reminders:**
- Symptoms: Deleting a course removes `courses` and `fileEntries` (`electron/main.ts:130-134`) but leaves `routines` and `reminders` with dangling `course_id` values. `RoutineManager.tsx:143,286` renders `"Course"` as fallback.
- Files: `electron/main.ts:130-134,571-640`, `src/components/RoutineManager.tsx:143,286`
- Trigger: Create a routine or reminder linked to a course, then delete the course.
- Workaround: Manually delete orphaned routines/reminders.

**Timezone Mismatch, Zero-Duration Flood & Boundary Bug in Routine Scheduling:**
- Symptoms:
  - Daily task rollover occurs at UTC midnight rather than local midnight (e.g., 05:30 AM in UTC+05:30), contradicting `RoutineManager.tsx:21` which reloads at local midnight.
  - When videos have `duration_seconds === 0` (e.g., `ffprobe` unavailable or failed), `accTime + 0 > watchTimeSec` is never true, dumping *every* unwatched video into today's routine target.
  - Equal `start_time` and `end_time` (e.g., `10:00–10:00`) is treated as 24 hours in `electron/main.ts:575-577` (`diffMins <= 0`) but not wrapped in `RoutineManager.tsx:125-128` (`endMins < startMins`).
- Files: `electron/main.ts:558-640`, `src/components/RoutineManager.tsx:18-27,118-137`
- Trigger: Run the app in a non-UTC timezone, without `ffprobe`, or with equal start/end times.
- Workaround: Ensure `ffprobe` is on `PATH` and start/end times differ.

**Dashboard "Recent Activity" & "Recent PDFs" Sort by Scan Order, Not Recency:**
- Symptoms: Opening an older PDF or rewatching an earlier video never moves it to the top of Dashboard lists, and Dashboard shows "No PDFs opened yet" (`src/components/Dashboard.tsx:123`) only when zero PDFs exist in any scanned course.
- Files: `electron/main.ts:38-50,249-269`, `src/components/Dashboard.tsx:86,118,123`
- Trigger: Both queries sort by `b.id - a.id` because `DBFileEntry` stores no `last_opened_at` / `last_watched_at` timestamp.
- Workaround: None.

**Sidebar Highlights Every Course Simultaneously:**
- Symptoms: Viewing any single course highlights *all* course items in the sidebar with `bg-sp-surface-2`.
- Files: `src/components/Sidebar.tsx:7,74`
- Trigger: Navigate to `course-detail`; line 74 checks `currentView === 'course-detail'` without checking `selectedCourseId === course.id`.
- Workaround: None (visual bug only).

**UTF-8 Mojibake Rendered in Completion Modal:**
- Symptoms: The "Video Completed!" modal renders `âœ“` instead of `✓`. A comment in `electron/main.ts:310` also contains `â”€â”€â”€`.
- Files: `src/components/VideoPlayer.tsx:775`, `electron/main.ts:310`
- Trigger: Back out of a video with >=98% progress.
- Workaround: None (re-save files as clean UTF-8).

**Completion Modal, Reminder Grouping & Recurrence Bugs:**
- Symptoms:
  - Backing out of an already-completed video reopens the completion modal every time (`src/components/VideoPlayer.tsx:266-277`).
  - Choosing "Last Day of Month" on the last day of the month after 06:00 AM schedules the reminder in the *past* (06:00 AM today, `VideoPlayer.tsx:750-751`), causing it to fire within 30 seconds; "Anytime Tomorrow" hardcodes 06:00 AM (`VideoPlayer.tsx:745`).
  - `startReminderChecker` (`electron/main.ts:740-772`) never pushes updates to the renderer after marking one-time reminders inactive or advancing recurring reminders, drifts across DST using fixed ms offsets (`3600000`/`86400000`/`604800000`), and fires repeatedly every 30s to catch up if the app was closed across multiple intervals.
  - `ReminderArea.tsx:46-65` merges unrelated reminders sharing identical titles, drops descriptions for all but `group[0]` (`ReminderArea.tsx:209`), hides descriptions/recurrence badges in Past Reminders (`ReminderArea.tsx:254-273`), and hardcodes `[color-scheme:dark]` on the `datetime-local` input (`ReminderArea.tsx:135`).
- Files: `src/components/VideoPlayer.tsx:266-277,745-764`, `electron/main.ts:740-772`, `src/components/ReminderArea.tsx:46-65,135,209,254-273`
- Trigger: Reopen completed videos, save reminders after 06:00 on month-end, leave app closed past recurring intervals, or switch to Light theme.
- Workaround: Delete duplicate/stale reminders manually.

**Settings Persistence Race, Startup Theme Flash & Missing System Listener:**
- Symptoms: Rapidly toggling settings can write out-of-order via `setTimeout(..., 0)` + non-atomic `fs.writeFileSync`; initial render flashes default dark+blue before async `loadSettings()` completes (commit `ca9ef6b` described `localStorage` bootstrapping, which is no longer present in `src/stores/appStore.ts`); `settings.theme === 'system'` checks `matchMedia` only once without listening for OS theme changes.
- Files: `src/stores/appStore.ts:306-327`, `src/App.tsx:25-44`, `electron/main.ts:407-420`
- Trigger: Rapid clicks in `Settings.tsx` or switching OS light/dark mode while running.
- Workaround: Restart app after OS theme changes.

**Minor Playback & Popup Bugs:**
- Symptoms:
  - `handleProgressClick` in `VideoPlayer.tsx:243-248` and `StandalonePdfViewer.tsx:79-85` does not guard `duration > 0` (`VideoPlayer.tsx` also lacks `[0, 1]` clamping), risking `NaN` seeks before metadata loads.
  - `handleEnded` (`VideoPlayer.tsx:217-225`) uses React state `duration` instead of `videoRef.current?.duration || duration`.
  - Popup window in `VideoPlayer.tsx:647,672-676` falls back to literal `'PDF Document'` when minimized (instead of `getDisplayName(activePdf)`), never clamps `popupPos` inside the viewport, and commits CSS `resize: 'both'` only when `mouseup` occurs inside the popup element.
  - `<video src={videoUrl}>` (`VideoPlayer.tsx:441`) initially mounts with `src=""` before IPC resolves.
- Files: `src/components/VideoPlayer.tsx:217-225,243-248,441,647,672-676`, `src/components/StandalonePdfViewer.tsx:79-85`
- Trigger: Interact with progress bar before metadata loads, drag popup near screen edge, or minimize PDF without custom title.
- Workaround: Wait for video metadata to load before seeking.

---

## Security Considerations

**`webSecurity: false` Disabled Globally (Critical):**
- Risk: Disabling Chromium's same-origin policy removes SOP/CORS boundaries across the entire renderer and embedded `<iframe src="file:///...">` frames. Any loaded script or malicious HTML/PDF navigation can cross origins and read local files.
- Files: `electron/main.ts:792-796`, `src/components/PdfViewer.tsx:78-82`, `src/components/StandalonePdfViewer.tsx:346-350`
- Current mitigation: `nodeIntegration: false` and `contextIsolation: true` are enabled (`electron/main.ts:793-794`).
- Recommendations: Remove `webSecurity: false` and register a custom privileged scheme via Electron's `protocol.handle(...)` that serves only files registered in `db.data.fileEntries` (with canonical `path.resolve` checks and proper HTTP range support for `<video>` seeking).

**Missing CSP, Sandbox, Navigation & Popup Guards (High):**
- Risk: `index.html:1-15` declares no `Content-Security-Policy` meta tag, and `electron/main.ts` attaches no `session.defaultSession.webRequest.onHeadersReceived` CSP header, no `sandbox: true` in `webPreferences`, no `will-navigate` handler, no `setWindowOpenHandler`, and no `setPermissionRequestHandler`. Links inside rendered PDFs or unexpected renderer navigations can open arbitrary URLs or child windows with the preload bridge/settings intact.
- Files: `index.html:1-15`, `electron/main.ts:777-809`
- Current mitigation: None.
- Recommendations: Add a strict CSP restricting `default-src`/`script-src` to `'self'` (and custom media protocol for `media-src`/`frame-src`), enable `sandbox: true`, deny unexpected `will-navigate` and `setWindowOpenHandler` targets, and restrict permission requests.

**Unvalidated IPC Handlers & Arbitrary Filesystem/Shell Access (High):**
- Risk: All `ipcMain.handle(...)` callbacks trust raw renderer arguments without schema validation or `event.senderFrame` origin checks:
  - `file:openExternal` (`electron/main.ts:652-654`) invokes `shell.openPath(filePath)` on any path string (including `.exe`/`.bat`/`.ps1` files), even though the renderer never calls it.
  - `file:getVideoUrl` / `file:getPdfUrl` (`electron/main.ts:495-501`) return `file:///` URLs for any path without verifying registration in `db.data.fileEntries` or allowed extensions.
  - `course:add` (`electron/main.ts:432-442`) accepts arbitrary directory paths instead of paths issued by `dialog:selectFolder`.
  - `settings:save` (`electron/main.ts:417-420`), `reminder:add` (`electron/main.ts:506-518`), and `routine:add` (`electron/main.ts:547-549`, which spreads raw `data` directly into `this.data.routines` at `electron/main.ts:316-320`) perform zero allowlist/type validation.
  - `app:reset` (`electron/main.ts:398-404`, currently uncommitted) unlinks `study-planner-data.json` and `settings.json` and restarts immediately with no main-process confirmation dialog.
  - `JsonDB.updateReminder` (`electron/main.ts:300`) uses `Object.assign(r, data)` (currently gated only by the IPC handler's field picking at `electron/main.ts:527-532`).
- Files: `electron/main.ts:300,316-320,398-461,495-549,652-654`, `electron/preload.ts:32,36,39,42,56`
- Current mitigation: `contextBridge` exposes named methods instead of raw `ipcRenderer` (`electron/preload.ts:3-57`).
- Recommendations: Validate every IPC payload (types, ranges, allowed enum values, registered `fileId` lookups instead of raw paths), remove unused `openExternal` and `updateReminder` exposures, confirm `app:reset` in main process via `dialog.showMessageBox`, and replace `Object.assign` with explicit field assignment.

**Unqualified `ffprobe` Binary Resolution & Missing Option Terminator (Medium):**
- Risk: `getVideoDurationFfprobe` (`electron/main.ts:722-734`) calls `execFile('ffprobe', [..., filePath], { timeout: 10000 })` — while `execFile` avoids shell injection, resolving bare `'ffprobe'` trusts whatever binary appears first on `PATH`, and omitting `'--'` before `filePath` allows filenames beginning with `-` to be parsed as CLI flags.
- Files: `electron/main.ts:722-734`
- Current mitigation: `execFile` (no shell) and 10s timeout.
- Recommendations: Bundle a verified `ffprobe.exe` in `extraResources` (or validate resolved path), verify `filePath` exists as a registered video entry, and pass `'--'` before `filePath` (or prefix with `file:`).

**Secrets Audit Note:**
- Risk: Low — no `.env` files, API keys, passwords, certificates, or tokens were detected in the repository. `app.json:5` contains an Expo EAS `projectId` UUID (public project identifier inside an unrelated leftover file).
- Files: `app.json:1-12`
- Current mitigation: N/A.
- Recommendations: Remove stray Expo files (`app.json`, `eas.json`) to avoid confusion.

---

## Performance Bottlenecks

**Synchronous Full-Database Pretty-Printed JSON Writes:**
- Problem: `JsonDB.save()` calls `fs.writeFileSync(this.dbPath, JSON.stringify(this.data, null, 2), 'utf-8')` on the Electron main thread for *every* mutation.
- Files: `electron/main.ts:76,94-101,185,675-679`, `src/components/VideoPlayer.tsx:180-183`
- Cause: During `course:scanDurations` (`electron/main.ts:675-679`), 4 concurrent `ffprobe` workers each call `db.setVideoDuration()`, triggering one full synchronous rewrite *per video* (e.g., 500 writes for a 500-video course). During playback, `VideoPlayer` calls `saveProgress()` every 5 seconds even when paused. Pretty-printing with 2-space indent further inflates file size and serialization cost.
- Improvement path: Batch `scanDurations` updates into a single write after probing completes (or throttle flushes), debounce/skip `saveProgress` when paused or unchanged, write compact JSON asynchronously via temp file + atomic `rename`, or migrate to SQLite (`better-sqlite3`).

**Synchronous Recursive Directory Scanning Blocks Main Process:**
- Problem: `scanDirectory()` runs `fs.readdirSync` recursively inside `course:add` and `course:rescan`.
- Files: `electron/main.ts:340-366,432-461`
- Cause: Synchronous filesystem traversal blocks IPC responsiveness and UI rendering for large directories or slow external/network drives.
- Improvement path: Switch to `fs.promises.readdir` with progress events pushed to the renderer.

**Redundant IPC Fetches & Sequential N+1 Stats Loading:**
- Problem: Opening Views triggers duplicate fetches and per-course sequential state updates:
  - `loadCourses()` (`src/stores/appStore.ts:92-114`) sequentially awaits `getCourseStats(course.id)` inside a `for` loop, calling `set(...)` per course (N round-trips, N re-renders).
  - `selectCourse()` (`src/stores/appStore.ts:116-121`) loads files and stats, and `CourseDetail.tsx:25-30` immediately calls both again on mount.
  - `CoursesArea.tsx:9-11` re-runs `loadCourses()` on every visit even though `App.tsx:18` already loaded them.
  - `CourseDetail.tsx:66-75` runs a full `files.filter(...)` linear scan per folder row on every render without memoization.
- Files: `src/stores/appStore.ts:92-121,157-180`, `src/components/CoursesArea.tsx:9-11`, `src/components/CourseDetail.tsx:25-30,66-75`
- Cause: Missing batched stats IPC endpoint and unmemoized per-row derived stats.
- Improvement path: Add `course:getAllStats` IPC handler (single snapshot `set`), memoize folder stats via `useMemo` keyed by `files`, and avoid redundant mount reloads when cache is fresh.

**Continuous Global Drag Listeners:**
- Problem: `VideoPlayer.tsx:126-162` registers `window` `mousemove` and `mouseup` listeners for the entire lifetime of the component even when not dragging the popup or split divider.
- Files: `src/components/VideoPlayer.tsx:126-162`
- Cause: Unconditional effect registration.
- Improvement path: Attach `mousemove`/`mouseup` listeners only while `isGlobalDragging` is `true`.

---

## Fragile Areas

**Non-Atomic, Unversioned `JsonDB` Persistence:**
- Files: `electron/main.ts:62-101,407-420`
- Why fragile: Direct `fs.writeFileSync` over the live file risks truncation on crash/power loss; `load()` silently catches `JSON.parse` errors and returns an empty DB, permanently wiping all data on the next `save()`. No schema version, backup file, or migration framework exists (only a single ad-hoc `if (!parsed.routines)` check at `electron/main.ts:78-79`). Also `mainWindow!` non-null assertion at `electron/main.ts:424` crashes if dialog opens without a window.
- Safe modification: Add atomic temp-write + `.bak` backup before overwriting, refuse to overwrite a corrupt file without backing it up, and introduce a `schemaVersion` field.
- Test coverage: None.

**Intertwined Navigation & Fullscreen State in Zustand:**
- Files: `src/stores/appStore.ts:69-77,185-247,330-342`
- Why fragile: `currentView`, `viewHistory`, `sidebarVisible`, `videoPlayer`, `pdfPlayer`, `selectedCourseId`, `currentFolderPath`, and native fullscreen are mutated across separate actions, already producing blank-screen and fullscreen-inversion bugs when transitioning `video-player → video-player` or `pdf-viewer → pdf-viewer`.
- Safe modification: Use explicit `setFullScreen(boolean)` IPC, deduplicate consecutive player entries in `viewHistory` (or store a dedicated `returnView` instead of an unbounded stack), and reset state atomically when closing players.
- Test coverage: None.

**Windows-Centric Path Handling:**
- Files: `src/components/CourseDetail.tsx:52-55,66-70`, `src/components/RoutineManager.tsx:59`, `src/utils/helpers.ts:80,87`, `electron/main.ts:276,495-501,784`
- Why fragile: `CourseDetail.tsx:52` hardcodes `'\\'` when building breadcrumb paths, while `RoutineManager.tsx:59` normalizes to `'/'` and `electron/main.ts:495-501` does string replacement instead of `pathToFileURL`. Packaging only targets Windows x64 NSIS (`package.json:23-38`).
- Safe modification: Standardize internal `relative_path` / `parent_path` values to POSIX `'/'` separators across scanner, DB, and UI.
- Test coverage: None.

**Silent Error Swallowing:**
- Files: `src/stores/appStore.ts:127-130,311,321`, `electron/main.ts:74-88,94-101,340-344,407-420,680`, `src/components/PdfViewer.tsx:28-30`
- Why fragile: Empty `catch {}` blocks and console-only handlers hide failures from users (corrupt DB, failed course add, failed settings write, failed `ffprobe` probe).
- Safe modification: Surface structured error states in the store and display inline toast/banner feedback.
- Test coverage: None.

---

## Scaling Limits

**Single In-Memory JSON File (`JsonDB`):**
- Current capacity: Suitable for small personal libraries (~100–500 entries, <1 MB JSON).
- Limit: Above ~5,000–10,000 `fileEntries`, pretty-printed full-file `JSON.stringify` + synchronous `writeFileSync` every 5s during video playback and once per video during `scanDurations` creates visible main-thread stalls.
- Scaling path: Migrate persistence to embedded SQLite (`better-sqlite3` with WAL mode and indexed `course_id`/`parent_path`/`last_opened_at` columns).

**Unindexed O(n) Scans & Unvirtualized Lists:**
- Current capacity: Smooth for dozens of items per folder/view.
- Limit: Hundreds of files in a single folder, hundreds of reminders, or thousands of course files degrade render performance (`CourseDetail.tsx:66-75,238`, `RoutineManager.tsx`, `ReminderArea.tsx`).
- Scaling path: Index entries by `course_id` and `parent_path` in the store/DB, memoize derived counts, and virtualize long lists if needed.

**No Skip-List or Progress UI for `ffprobe` Queue:**
- Current capacity: 4 concurrent probes (`MAX_CONCURRENT_PROBES = 4`), 10s timeout each (`electron/main.ts:690,728`).
- Limit: Large courses with missing/corrupt files or without `ffprobe` repeatedly re-probe every `duration_seconds === 0` entry on every app launch/folder view with no backoff, cancellation, or user status indicator.
- Scaling path: Record a `probe_failed` status per entry (reset on rescan), emit progress events, and support cancellation when deleting a course.

**Unbounded `viewHistory` & No Filesystem Watcher:**
- Current capacity: Negligible in short sessions.
- Limit: `viewHistory` (`src/stores/appStore.ts:74,331`) grows forever without a cap or reset on top-level tab switches; disk changes are invisible until manual rescan.
- Scaling path: Cap `viewHistory` (or reset on sidebar navigation); optionally add debounced folder watching.

---

## Dependencies at Risk

**Unused Heavy PDF Packages Inflating Installer by 70.8+ MB Unpacked:**
- Risk: `pdfjs-dist` (`^4.10.38`, `package.json:45`) and `react-pdf` (`^9.2.1`, `package.json:48`) are never imported anywhere in `src/` or `electron/` (PDFs use Chromium's `<iframe src="file:///...">`). However, `pdfjs-dist` pulls optional `@napi-rs/canvas` `0.1.100` (**36.01 MB** unpacked), and `react-pdf` bundles a nested `pdfjs-dist` `4.8.69` (`package-lock.json:7159`) that pulls `canvas` `3.2.3` (**34.81 MB** unpacked, including C++ headers/sources!).
- Impact: **70.83 MB** in `release/win-unpacked/resources/app.asar.unpacked` (plus JS inside the **98.74 MB** `app.asar`), driving `Study Planner Setup 1.0.0.exe` to **112.92 MB** even though the actual app bundle (`dist/` + `dist-electron/`) is only **~309 KB**.
- Migration plan: Remove both `pdfjs-dist` and `react-pdf` from `package.json` dependencies (unless switching away from native `<iframe>` PDF rendering, in which case drop only the duplicate and exclude unused native canvas binaries from Electron builds).

**Build-Time Package Misplaced in Runtime `dependencies`:**
- Risk: `tailwindcss-animate` (`^1.0.7`, `package.json:50`) is only consumed by `tailwind.config.js:70` at build time, yet lives in `dependencies` and gets packaged into `app.asar`.
- Impact: Unnecessary runtime package weight.
- Migration plan: Move `tailwindcss-animate` to `devDependencies`.

**Outdated Electron Major Version:**
- Risk: `electron` is pinned to `^33.4.11` (lockfile `33.4.11`, `package.json:58`), trailing newer supported Electron majors (and their Chromium/Node security fixes).
- Impact: Accumulated unpatched browser/runtime vulnerabilities (especially dangerous combined with `webSecurity: false` and missing CSP).
- Migration plan: Upgrade Electron incrementally after fixing `webSecurity: false`, CSP, and validating native build/IPC behavior.

**Undeclared External Runtime Dependency (`ffprobe`):**
- Risk: `electron/main.ts:722-734` relies on an external `ffprobe` binary on `PATH` (present on this dev machine at `c:\users\naveen jajra\.local\bin\ffprobe.exe`, but absent on typical end-user Windows PCs). It is not bundled in `extraResources` and not surfaced when missing.
- Impact: End users see `0:00` durations for all unscanned videos, broken progress percentages, and routine tasks dumping the entire unwatched course into a single day.
- Migration plan: Bundle `ffprobe.exe` via `extraResources` (with license compliance) or fall back to hidden `<video preload="metadata">` duration probing in the renderer.

**Missing Code Signing, Auto-Updater & Bundled Fonts:**
- Risk: `package.json:9-38` configures NSIS x64 without Windows code-signing or `electron-updater`; `tailwind.config.js:44-46` and `src/index.css:23` reference `Inter` and `Merriweather` with no `@fontsource` or local font assets; `@types/node` is missing from `devDependencies` (relies transitively on `electron`).
- Impact: Windows SmartScreen warnings on install, manual update distribution, inconsistent system fallback fonts, and fragile Node type resolution.
- Migration plan: Add `@types/node` explicitly to `devDependencies`; evaluate `@fontsource/inter`, signing, and `electron-updater` before public release.

---

## Missing Critical Features

**No Single-Instance Lock:**
- Problem: `electron/main.ts` does not call `app.requestSingleInstanceLock()`.
- Blocks: Safe concurrent usage — opening two app instances allows conflicting read/modify/write overwrites of `study-planner-data.json` and duplicate reminder notifications.

**No Background Tray / Autostart for Reminders:**
- Problem: `window-all-closed` calls `app.quit()` (`electron/main.ts:822`), so reminders only fire while the window stays open.
- Blocks: Reliable daily/weekly study reminders when the app is closed.

**No Error Boundary or Video Codec Failure Handling:**
- Problem: Neither `src/main.tsx` nor `src/App.tsx` wraps routes in a React `ErrorBoundary`, and `<video>` elements (`src/components/VideoPlayer.tsx:440-450`, `src/components/StandalonePdfViewer.tsx:120-128`) have no `onError` handler even though `scanDirectory` (`electron/main.ts:357`) admits `.mkv`, `.avi`, `.wmv`, and `.mov` files containing codecs Chromium often cannot decode.
- Blocks: Graceful recovery from render crashes or unsupported codecs (currently shows a blank black player with no explanation).

**No Data Export / Backup / Restore:**
- Problem: No export/import or backup copy exists for courses, progress, routines, or reminders, yet an uncommitted Factory Reset button (`src/components/Settings.tsx:97-116`) deletes everything irreversibly.
- Blocks: Safe upgrades, backups across machines, and recovery from corruption or accidental reset.

---

## Test Coverage Gaps

**Entire Repository Has Zero Automated Tests or Quality Gates:**
- What's not tested: There are no `*.test.*` / `*.spec.*` files, no `test`/`lint`/`typecheck` scripts in `package.json:4-9`, no test runner (Vitest/Jest/Playwright), no linter (ESLint/Biome), no formatter (Prettier), and no CI pipeline (`.github/` absent).
- Files: `package.json:1-67`, all of `src/` and `electron/`
- Risk: Regressions such as `VideoPlayer` stale-closure progress corruption, blank-screen Back navigation, `course:rescan` data loss, and strict TS errors ship straight into packaged installers.
- Priority: High

**High-Risk Untested Areas:**
- What's not tested:
  1. `JsonDB` persistence, atomic writes, corruption handling, cascade delete, and `course:rescan` preservation (`electron/main.ts:62-326,449-461`) — **High**
  2. `routine:getTodayTasks` timezone rollover, zero-duration capping, midnight wrap, and `target_path` matching (`electron/main.ts:558-640`, `src/components/RoutineManager.tsx:118-137`) — **High**
  3. `VideoPlayer` autosave across video switches, state reset, completion modal triggers, and keyboard shortcut focus guards (`src/components/VideoPlayer.tsx:96-123,180-203,266-277,340-372`) — **High**
  4. Navigation/history stack and fullscreen transitions (`src/stores/appStore.ts:69-77,185-247,330-342`) — **High**
  5. IPC payload validation, URL encoding for `#`/`?`/`%`, and `file://` restriction (`electron/main.ts:397-690`) — **High**
  6. Reminder recurrence advancement and catch-up throttling (`electron/main.ts:740-772`) — **Medium**
  7. Formatting, display-name cleanup, and date phrasing (`src/utils/helpers.ts:1-132`) — **Low**
- Risk: Silent data loss, corrupted watch history, and broken UX on edge-case paths/timezones.
- Priority: High

---

## Working-Tree & Repository Hygiene

**Uncommitted Factory Reset Feature Already Compiled Into Shipped Artifacts:**
- Issue: Working tree has uncommitted modifications implementing `app:reset` / `resetApp` / "Danger Zone → Factory Reset" across four source files (`electron/main.ts:398-404`, `electron/preload.ts:33`, `src/components/Settings.tsx:4,97-116`, `src/types/index.ts:24`). Verified that `dist-electron/main.js`, `dist-electron/preload.js`, and `dist/assets/index-BWufmS4f.js` (and `release/Study Planner Setup 1.0.0.exe`, built `2026-09-09 21:59` after `Settings.tsx` edit at `21:52`) already contain `app:reset`, `resetApp`, and `Factory Reset`.
- Files: `electron/main.ts:398-404`, `electron/preload.ts:33`, `src/components/Settings.tsx:4,97-116`, `src/types/index.ts:24`
- Impact: Built artifacts on disk diverge from `HEAD` (`86a6f96`), making builds non-reproducible from git history.
- Fix approach: Review and add main-process confirmation/backup safeguards to `app:reset`, then commit cleanly before rebuilding installers.

**Stray Unrelated Expo / EAS Mobile Config Files:**
- Issue: `eas.json:1-21` is intent-to-add in the git index (`git ls-files --stage eas.json` shows empty blob `e69de29bb2d1d6434b8b29ae775ad8c2e48c5391`), and `app.json:1-12` is untracked. Both configure an Expo/EAS Android project (`com.study.planner`, distinct from Electron `appId` `com.studyplanner.app` at `package.json:10`) with no React Native or Expo code/dependencies anywhere in the repo.
- Files: `eas.json:1-21`, `app.json:1-12`
- Impact: Confuses contributors and tooling about target platform; `git add -A` would accidentally commit unrelated mobile scaffolding.
- Fix approach: Confirm whether mobile config belongs elsewhere, then remove `app.json` and `git rm --cached eas.json` + delete `eas.json`.

**Line-Ending Drift (CRLF/LF), Large Ignored Build Outputs & Unused Asset:**
- Issue:
  - `git diff` warns `LF will be replaced by CRLF` on `eas.json`, `electron/preload.ts`, `src/components/Settings.tsx`, and `src/types/index.ts` (no `.gitattributes` or `.editorconfig`).
  - Ignored `release/` directory consumes **550.69 MB** on disk (`Study Planner Setup 1.0.0.exe`: 112.92 MB, `win-unpacked/resources/app.asar`: 98.74 MB, `app.asar.unpacked`: 70.83 MB).
  - `build/icon.png` (219,814 bytes) is committed in git but never referenced (`package.json:27,36-37` and `electron/main.ts:784` reference only `build/icon.ico`).
  - Repository lacks `README.md`, `LICENSE`, `.editorconfig`, `.gitattributes`, linter/formatter configs, and CI workflow files.
- Files: `.gitignore:1-29`, `build/icon.png`, `release/` (ignored)
- Impact: Noisy diffs across commits, heavy local disk usage, and missing onboarding/build documentation (especially `ffprobe` prerequisite).
- Fix approach: Add `.gitattributes` (`* text=auto eol=lf` or project standard) and `.editorconfig`, prune stale `release/` outputs when not needed, remove or document `build/icon.png`, and add a minimal `README.md`.

---

*Concerns audit: 2026-12-27*
