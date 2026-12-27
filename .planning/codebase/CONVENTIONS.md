---
last_mapped_commit: 86a6f961401bc869fe8ce281291e494bb390f120
last_mapped_at: 2026-12-27
---
# Coding Conventions

**Analysis Date:** 2026-12-27

## Naming Patterns

**Files:**
- React feature/view components: PascalCase `.tsx` in `src/components/` (`CourseDetail.tsx`, `CoursesArea.tsx`, `Dashboard.tsx`, `EditableTitle.tsx`, `PdfViewer.tsx`, `ReminderArea.tsx`, `RoutineManager.tsx`, `Settings.tsx`, `Sidebar.tsx`, `StandalonePdfViewer.tsx`, `VideoPlayer.tsx`).
- Reusable UI primitives: PascalCase `.tsx` in `src/components/ui/` (`Select.tsx`).
- State stores and utilities: camelCase `.ts` (`src/stores/appStore.ts`, `src/utils/helpers.ts`, `src/utils/tw.ts`).
- Shared TypeScript definitions: `src/types/index.ts`.
- Electron process entrypoints: lowercase `.ts` (`electron/main.ts`, `electron/preload.ts`).
- Root app entrypoints: `src/App.tsx` (PascalCase component), `src/main.tsx` (lowercase bootstrap), `src/index.css`.

**Functions:**
- Use `camelCase` for all functions, store actions, and helpers (`formatDuration`, `calcProgress`, `getDisplayName`, `scanDirectory`, `flattenNodes`, `queueFfprobe`).
- Prefix DOM/UI event handlers with `handle*` (`handleSubmit`, `handleRescan`, `handleDelete`, `handleKeyDown`, `handleBack`, `handleToggleFullscreen`, `handleProgressClick`, `handleMouseMove`).
- Prefix async data loaders with `load*` (`loadCourses`, `loadCourseFiles`, `loadCourseStats`, `loadReminders`, `loadRoutines`, `loadDashboard`, `loadSettings`).
- Prefix inline JSX sub-renderers with `render*` (`renderView`, `renderTask`, `renderDropdowns`, `renderVideoSection`, `renderPdfSection`, `renderDivider`, `renderCompletionModal`).
- Prefix Electron IPC channels with `<domain>:<camelCaseAction>` (`course:add`, `course:getStats`, `video:updateProgress`, `file:getSiblingPdfs`, `routine:getTodayTasks`, `window:toggleFullscreen`).

**Variables:**
- Use `camelCase` for local variables, props, and state values.
- Prefix boolean flags with `is*`, `has*`, or `show*` (`isPlaying`, `isCompleted`, `isFullscreen`, `isOpen`, `hasNext`, `hasPrev`, `showLayoutMenu`, `showCompletionModal`, `showAddForm`).
- Suffix DOM/timer refs with `Ref` (`videoRef`, `progressRef`, `inputRef`, `containerRef`, `listboxRef`, `menuRef`, `controlsTimeoutRef`, `saveIntervalRef`). Mutable drag flags in `src/components/VideoPlayer.tsx` and `src/components/StandalonePdfViewer.tsx` omit the suffix (`isDragging`, `isPopupDragging`, `isDividerDragging`, `dragOffset`, `resizeStart`).
- Use `UPPER_SNAKE_CASE` for module-level constants (`LAYOUT_PRESETS` in `src/components/VideoPlayer.tsx:25`, `MAX_CONCURRENT_PROBES` in `electron/main.ts:692`).

**Types & Interfaces:**
- Use `PascalCase` for interfaces and type aliases (`Course`, `FileEntry`, `CourseStats`, `DashboardStats`, `Reminder`, `ReminderInput`, `Routine`, `RoutineTask`, `ViewType`, `LayoutMode`, `ThemeType`, `AccentColor`, `AppSettings`, `ElectronAPI`).
- Suffix component prop interfaces with `Props` (`SelectProps` in `src/components/ui/Select.tsx:10`, `EditableTitleProps` in `src/components/EditableTitle.tsx:3`, `PdfViewerProps` in `src/components/PdfViewer.tsx:6`).
- Prefix main-process persistence interfaces with `DB` (`DBData`, `DBCourse`, `DBFileEntry`, `DBReminder`, `DBRoutine` in `electron/main.ts:10-61`).
- Use `snake_case` for persisted JSON DB model fields (`folder_path`, `custom_title`, `file_path`, `relative_path`, `file_type`, `duration_seconds`, `watched_seconds`, `is_completed`, `parent_path`, `sort_order`, `course_id`, `remind_at`, `is_recurring`, `watch_percent`, `notes_percent`).
- Represent DB booleans as numeric `0 | 1` (`is_archived`, `is_completed`, `is_recurring`, `is_active`).
- Use `camelCase` for IPC input DTOs (`ReminderInput` in `src/types/index.ts:101-108`: `remindAt`, `isRecurring`, `recurrenceInterval`, `courseId`) and React/Zustand UI state (`sidebarVisible`, `selectedCourseId`, `currentFolderPath`, `videoPlayer`, `pdfPlayer`).

## Code Style

**Formatting:**
- No formatter config exists (no `.prettierrc*`, `.editorconfig`, or `biome.json`). Neither Prettier nor Biome is installed in `package.json`.
- Observed conventions: 2-space indentation, single quotes in TypeScript code, double quotes in JSX attributes, and semicolons in `src/` and `electron/` (semicolons omitted in `vite.config.ts` and `src/main.tsx`).
- Mixed quote drift exists in `src/components/ui/Select.tsx` (double quotes in `cn(...)` calls), `src/components/Settings.tsx` (`lucide-react` double quotes), and `tailwind.config.js`.
- **Line endings & encoding drift:** Source files currently mix line endings — `LF` (11 files), `CRLF` (`src/components/VideoPlayer.tsx`, `src/stores/appStore.ts`, `electron/main.ts`), and `MIXED` (`src/components/Dashboard.tsx`, `src/components/PdfViewer.tsx`, `src/components/ReminderArea.tsx`, `src/components/StandalonePdfViewer.tsx`, `src/types/index.ts`, `electron/preload.ts`). Always save new/edited files as UTF-8. Two existing files contain mojibake from Windows-1252 re-encoding: `electron/main.ts:310` (`// â”€â”€â”€ Routines â”€â”€â”€`) and `src/components/VideoPlayer.tsx:775` (`âœ“`).

**Linting:**
- No linter config exists (no `.eslintrc*`, `eslint.config.*`, or `biome.json`), and `package.json` has no `lint` script.

**TypeScript Settings (`tsconfig.json` & `tsconfig.node.json`):**
- Key compiler options in `tsconfig.json`:
  ```json
  "target": "ES2020",
  "lib": ["ES2020", "DOM", "DOM.Iterable"],
  "module": "ESNext",
  "moduleResolution": "bundler",
  "allowImportingTsExtensions": true,
  "isolatedModules": true,
  "noEmit": true,
  "jsx": "react-jsx",
  "strict": true,
  "noUnusedLocals": false,
  "noUnusedParameters": false,
  "noFallthroughCasesInSwitch": true,
  "forceConsistentCasingInFileNames": true,
  "resolveJsonModule": true,
  "esModuleInterop": true,
  "baseUrl": ".",
  "paths": { "@/*": ["src/*"] }
  ```
- `tsconfig.json` includes both `src` and `electron` and references `tsconfig.node.json`.
- **Config defect:** `tsconfig.node.json` sets both `"composite": true` and `"noEmit": true`, causing `npx tsc --noEmit` to fail with `TS6310`.
- **Strict-mode type drift:** `any` is used in 22 places across `src/stores/appStore.ts`, `src/types/index.ts`, `src/components/RoutineManager.tsx`, `src/components/Settings.tsx`, `src/components/VideoPlayer.tsx`, `electron/main.ts`, and `electron/preload.ts`. Type existing and new code explicitly instead of using `any`.
- Two current files fail strict typechecking directly: `src/components/ReminderArea.tsx:155` (`formData.recurrenceInterval` is `string | undefined`, passed to `<Select value={string} />`) and `src/stores/appStore.ts:310` (`window.electronAPI.loadSettings()` is typed as `{ theme: string; accent: string; textAccent: string } | null` in `src/types/index.ts:22` rather than `AppSettings | null`).
- Unused imports/bindings are tolerated because `noUnusedLocals` and `noUnusedParameters` are `false` (examples: `updateSettings` in `src/App.tsx:14`, `selectCourse` and `courses` in `src/components/Dashboard.tsx:7`, `courses` in `src/components/ReminderArea.tsx:12`, `Layout`, `Square`, and `SlidersHorizontal` in `src/components/VideoPlayer.tsx:9`). Avoid introducing new unused bindings.

## Import Organization

**Order (observed across `src/components/`):**
1. React hooks and runtime (`react`)
2. Zustand store (`../stores/appStore`)
3. Local utility helpers (`../utils/helpers`, `../../utils/tw`)
4. Local components (`./EditableTitle`, `./PdfViewer`, `./ui/Select`)
5. Type-only imports (`import type { ... } from '../types'`)
6. Third-party icons (`lucide-react`)

Example from `src/components/CourseDetail.tsx`:
```tsx
import { useEffect, useState, useMemo } from 'react';
import { useAppStore } from '../stores/appStore';
import { getDisplayName, formatDuration, calcProgress, formatDurationHuman } from '../utils/helpers';
import EditableTitle from './EditableTitle';
import type { FileEntry } from '../types';
import {
  ArrowLeft, Video, FileText, FolderOpen, Play,
  CheckCircle2, Trash2, RefreshCw, MoreVertical, ChevronRight
} from 'lucide-react';
```

Minor order drift exists in `src/components/RoutineManager.tsx`, `src/components/Sidebar.tsx`, `src/components/StandalonePdfViewer.tsx` (placing `lucide-react` before helpers/types), and `src/components/PdfViewer.tsx` / `src/components/Settings.tsx` (placing `import type` before components/helpers). Follow the order above for new files.

**Type-Only Imports:**
- Always use `import type { ... }` for types and interfaces so `isolatedModules: true` stays clean (`src/stores/appStore.ts:2`, `src/utils/helpers.ts:1`, `src/components/CourseDetail.tsx:5`).

**Path Aliases:**
- `@/*` -> `src/*` is configured in both `tsconfig.json:21-23` and `vite.config.ts:39-43`, but **unused across the codebase** — every file uses relative paths (`../stores/appStore`, `../utils/helpers`, `../types`, `../../utils/tw`).
- Follow relative imports inside small modules to match existing files, or migrate deliberately across a file rather than mixing `@/` and relative imports in the same file.

## React & Component Patterns

- Write functional components only. Use **default exports** for feature/view components (`src/components/*.tsx`, `src/App.tsx`) and **named exports** for shared primitives in `src/components/ui/` (`export function Select` in `src/components/ui/Select.tsx:20`).
- Route views via `switch (currentView)` inside `src/App.tsx:46-66` (no router library). Wrapping the active view in `<div className="h-full view-transition" key={currentView}>` resets scroll/animation per view change.
- Respect Electron's frameless title bar (`titleBarStyle: 'hidden'`, height `36px` in `electron/main.ts:785-790`):
  - Apply `pt-[52px] px-8 pb-8` to top-level scrollable views (`Dashboard.tsx`, `CoursesArea.tsx`, `CourseDetail.tsx`, `ReminderArea.tsx`, `RoutineManager.tsx`, `Settings.tsx`).
  - Add `titlebar-no-drag` to every interactive control inside the top bar region (`src/components/Sidebar.tsx:20,33,49,61`, `src/components/StandalonePdfViewer.tsx:238,249`).
- Use `useRef` + `document.addEventListener('mousedown', ...)` to close custom dropdown menus on outside click (`src/components/ui/Select.tsx:35-43`, `src/components/StandalonePdfViewer.tsx:167-177`).
- Place a fixed transparent overlay (`<div className="fixed inset-0 z-[9999]" ... />`) during pointer drag/resize operations over embedded PDF `<iframe>` elements so the iframe cannot swallow `mouseup` events (`src/components/VideoPlayer.tsx:842`, `src/components/StandalonePdfViewer.tsx:140`).
- Use `useCallback` for `keydown` handlers registered on `document` or `window`, and always return a cleanup function from `useEffect` (`src/components/VideoPlayer.tsx:340-377`, `src/components/StandalonePdfViewer.tsx:192-206`). Note that `handleKeyDown` in `src/components/VideoPlayer.tsx:372` omits `hasNext`, `hasPrev`, `playNext`, `playPrev`, and `handleBack` from its dependency array — include all captured callbacks/values in new handlers.
- Extract repeated inline helpers instead of copying them (`getBaseName` is currently duplicated 4 times in `src/components/VideoPlayer.tsx:105,295,328` and `src/components/StandalonePdfViewer.tsx:214`).
- Avoid hardcoded DOM IDs in reusable components: `src/components/ui/Select.tsx:122,141` hardcodes `id="select-listbox"`, which creates duplicate IDs when multiple `<Select>` inputs render (such as cascading folder dropdowns in `src/components/RoutineManager.tsx:72-114`). Use React `useId()` instead.
- Check sibling `<button>`/`<div>` click handlers with `e.stopPropagation()` whenever actions sit inside clickable cards or rows (`src/components/CoursesArea.tsx:14,20`, `src/components/EditableTitle.tsx:37,47,61,62`).

## Zustand & State Patterns

- Maintain a single global Zustand v5 store in `src/stores/appStore.ts` (`create<AppState>((set, get) => ({ ... }))`) with no slices or persist middleware.
- Call `window.electronAPI.*` directly inside async store actions and update state via `set(...)`. Use functional updaters when mutating keyed `Record<number, ...>` maps or filtering arrays:
  ```ts
  set((state) => ({
    courseStats: { ...state.courseStats, [courseId]: stats }
  }));
  ```
- Load independent collections in parallel using `Promise.all` (`loadRoutines` at `src/stores/appStore.ts:273-279`, `loadDashboard` at `src/stores/appStore.ts:296-303`).
- Run expensive duration probing asynchronously without blocking UI rendering: `loadCourses` and `loadCourseFiles` call `window.electronAPI.scanDurations(courseId).then(...)` and refresh state only when `result.scanned > 0` (`src/stores/appStore.ts:104-112,166-179`).
- Manage view navigation history (`viewHistory` + `goBack`) and `sidebarVisible` inside `setView`/`goBack`, automatically hiding the sidebar in `video-player` and `pdf-viewer` modes (`src/stores/appStore.ts:71-78,332-342`).
- Persist settings to disk through Electron IPC (`loadSettings` / `saveSettings` -> `settings.json` in `userData`). Do **not** use `localStorage` (despite older commit message `ca9ef6b`, no `localStorage` calls exist in the codebase). `updateSettings` defers `saveSettings` via `setTimeout(..., 0)` so disk IPC does not block synchronous `set()` (`src/stores/appStore.ts:315-327`).
- Reuse types from `src/types/index.ts` instead of duplicating inline types in `src/stores/appStore.ts` (currently `routines`, `todayTasks`, `addReminder`, `addRoutine`, and `settings` duplicate or erase types via `any`).
- Prefer atomic selectors in new components (`useAppStore((s) => s.currentView)`) rather than destructuring the whole store (`const { ... } = useAppStore();`), which is the current pattern across `src/App.tsx` and `src/components/*.tsx` and causes broad re-renders.

## Tailwind & CSS Patterns

- `darkMode: 'class'` is set in `tailwind.config.js:3`. `src/App.tsx:25-44` toggles `dark`, `theme-<accent>`, and `text-theme-<accent>` classes on `document.documentElement`.
- Define theme tokens as CSS custom properties in `src/index.css:74-114` and map them in `tailwind.config.js:9-46`. Two parallel token sets coexist:
  - Kaku-style tokens (used in `src/App.tsx`, `src/components/Settings.tsx`): `bg-background-primary`, `bg-background-secondary`, `bg-background-tertiary`, `text-text-primary`, `text-text-secondary`, `text-text-tertiary`, `bg-accent-main`, `hover:bg-accent-hover`, `text-accent-text`, `text-accent-foreground`.
  - StudyPlanner alias tokens (used in most other components): `bg-sp-bg`, `bg-sp-surface`, `bg-sp-surface-2`, `text-sp-text`, `text-sp-text-secondary`, `border-sp-border`, `text-sp-danger`, `text-sp-success`, `text-sp-warning`.
- Merge conditional class lists with `cn()` from `src/utils/tw.ts` (`clsx` + `tailwind-merge`), matching `src/components/ui/Select.tsx`:
  ```tsx
  className={cn(
    "flex items-center justify-between w-full px-3 py-2 text-sm bg-sp-bg border rounded-lg",
    error ? "border-red-500" : "border-sp-border",
    disabled ? "opacity-50 cursor-not-allowed bg-sp-surface" : ""
  )}
  ```
  Other components currently concatenate classes via template literals.
- **Avoid undefined utility classes present in legacy JSX** (they silently generate no CSS):
  - `hover:bg-accent-main-hover` (`CoursesArea.tsx`, `ReminderArea.tsx`, `RoutineManager.tsx`, `VideoPlayer.tsx`) — use `hover:bg-accent-hover`.
  - `text-sp-accent` (`CoursesArea.tsx`, `Dashboard.tsx`, `ReminderArea.tsx`) — use `text-accent-text` or `text-accent-main`.
  - `hover:border-sp-border-hover` (`RoutineManager.tsx:292`) — no border-hover token exists.
  - `animate-slide-in` (`App.tsx:78`), `animate-slide-up` (`ReminderArea.tsx:93`), `animate-fade-in` (`RoutineManager.tsx:201`, `VideoPlayer.tsx:773`) — not defined in `src/index.css` or `tailwind.config.js`. Use `tailwindcss-animate` utilities (`animate-in fade-in slide-in-from-bottom-2 duration-300`, as in `src/components/Settings.tsx:26`) or `.view-transition` / `.progress-fill` from `src/index.css`.
- Replace hardcoded progress colors (`#00b894` / `#6c5ce7` in `Sidebar.tsx:106`, `CoursesArea.tsx:128`, `CourseDetail.tsx:226,278,327`) with CSS variables or Tailwind theme classes (`bg-sp-success` / `bg-accent-main`).
- Keep global resets, custom scrollbar styles, `.titlebar-drag`/`.titlebar-no-drag`, `video::-webkit-media-controls` suppression, and theme root classes in `src/index.css`.

## Electron IPC Patterns

- Window security settings in `electron/main.ts:791-796`: `preload: path.join(__dirname, 'preload.js')`, `nodeIntegration: false`, `contextIsolation: true`, and `webSecurity: false` (used so `<video>` and `<iframe>` can load local `file:///` paths).
- Use request/response `ipcRenderer.invoke` ↔ `ipcMain.handle` exclusively (no `send`/`on` push events exist).
- Always keep three files in sync whenever adding or modifying an IPC endpoint:
  1. Register handler in `setupIPC()` inside `electron/main.ts`.
  2. Expose method via `contextBridge.exposeInMainWorld('electronAPI', { ... })` in `electron/preload.ts`.
  3. Declare the typed signature on `ElectronAPI` in `src/types/index.ts`.
- Follow the `(_event, ...args)` unused-parameter prefix convention in `ipcMain.handle` callbacks (`electron/main.ts:417,432,449`).
- Guard long-running background tasks in the main process with deduplication sets and bounded concurrency (`scanningCourses = new Set<number>()` + `MAX_CONCURRENT_PROBES = 4` queue calling `execFile('ffprobe', ...)` with `{ timeout: 10000 }` in `electron/main.ts:663-736`).
- Normalize Windows/POSIX path separators (`replace(/\\/g, '/')`) when comparing `relative_path` or building `file:///` URLs (`electron/main.ts:495-500,587-591`, `src/components/RoutineManager.tsx:62`).
- Note: `electron/main.ts` uses synchronous `fs.existsSync`, `fs.readFileSync`, `fs.writeFileSync`, and `fs.readdirSync` for JSON DB and directory scanning. Keep `DB*` interfaces in `electron/main.ts` aligned with `src/types/index.ts` (currently duplicated, with `DBRoutine` carrying extra persisted fields `last_assigned_date?` and `assigned_file_ids?`).

## Error Handling

**Main process (`electron/main.ts`):**
- Wrap disk I/O (`JsonDB.load`, `JsonDB.save`, `settings:load`, `settings:save`), mutation IPC handlers (`course:add`, `course:rescan`), and the `setInterval` reminder loop in `try/catch`.
- Return structured result objects `{ success: true, ... }` or `{ error: err.message }` from fallible IPC handlers instead of throwing across IPC boundaries (`electron/main.ts:432-442,449-460`).
- Fail soft on read/scan errors: `JsonDB.load()` returns an empty schema, `settings:load` returns `null`, `scanDirectory()` returns `[]`, and `course:scanDurations` silently skips failed probes via `.catch(() => { /* skip files that can't be probed */ })` (`electron/main.ts:681`).

**Renderer (`src/`):**
- Most `window.electronAPI.*` calls omit `try/catch` and rely on IPC handlers resolving gracefully; no React Error Boundary exists.
- Existing catch patterns log to `console.error` (`src/stores/appStore.ts:129,321,323`, `src/components/PdfViewer.tsx:30`), or swallow silently (`src/stores/appStore.ts:311` has an empty `catch(e) {}`).
- Confirm destructive actions via native `confirm()` / `window.confirm()` (`src/components/CoursesArea.tsx:21`, `src/components/CourseDetail.tsx:101`, `src/components/Settings.tsx:106`).
- For new code, check returned `{ error }` fields and surface failures in UI state instead of silently swallowing errors.

## Logging

**Framework:** Built-in `console` only (no logging library installed).

**Patterns:**
- Use `console.error('<Context>:', err)` for operational failures (8 existing calls: `electron/main.ts:83,100,413,420,770`, `src/stores/appStore.ts:129,321,323`, `src/components/PdfViewer.tsx:30`).
- Do **not** leave `console.log` debug traces in committed code (3 leftover `console.log` calls remain inside `routine:getTodayTasks` at `electron/main.ts:596,598,606`).

## Comments

**When to Comment:**
- Use Unicode box-drawing section banners to separate logical sections in large files (`electron/main.ts`, `src/types/index.ts`):
  ```ts
  // ─── File Scanner ────────────────────────────────────────────────────────────
  ```
- Write concise inline comments explaining *why*, not *what* (e.g., PDF iframe fit mode in `src/components/PdfViewer.tsx:24-25`, non-blocking `setTimeout` rationale in `src/stores/appStore.ts:317-318`, ffprobe scanning purpose in `electron/main.ts:659-661`).
- No `TODO`, `FIXME`, `HACK`, or `XXX` markers exist anywhere in `src/` or `electron/`.

**JSDoc/TSDoc:**
- Used only in `src/utils/helpers.ts` as brief single-line block descriptions (`/** Format seconds to HH:MM:SS or MM:SS */`) without `@param` or `@returns` tags. Not used in components, store actions, or Electron code.

## Function & Module Design

- **File sizes:** Keep new components focused; several existing files are oversized (`src/components/VideoPlayer.tsx`: 866 lines; `electron/main.ts`: 823 lines combining DB, scanner, IPC, ffprobe queue, scheduler, and window creation).
- **Exports:** Prefer single default export per view component; named exports for multi-helper utility modules (`src/utils/helpers.ts`, `src/utils/tw.ts`) and UI primitives (`src/components/ui/Select.tsx`).
- **Barrel files:** Not used. `src/types/index.ts` defines types directly rather than re-exporting sub-modules.
- **Unused utilities:** `buildTree` (`src/utils/helpers.ts:63`) and `getFileExt` (`src/utils/helpers.ts:130`) are currently unused anywhere in `src/`.
- **Unused dependencies/files:** `react-pdf` and `pdfjs-dist` remain in `package.json` despite native `<iframe>` PDF rendering; `app.json` and `eas.json` at the repo root are unused Expo config files.

## Commit Message Conventions

Based on all 39 commits in `git log`, follow **Conventional Commits** without scopes or trailing periods:

```text
<type>: <concise imperative summary>
```

**Observed types (39 commits total):**
- `fix:` — 20 commits (e.g., `fix: pass settingsPath to setupIPC - settings.json now created correctly`, `fix: persist settings to disk via IPC so accent/theme survive app restarts`)
- `feat:` — 13 commits (e.g., `feat: group reminders by video/title to avoid duplicate entries`, `feat: swap positions button in VideoPlayer slider, layout options in video dropdown`)
- `style:` — 5 commits (e.g., `style: change swap positions icon to ArrowLeftRight`, `style: replace native select elements with rounded custom Select component for a modern UI`)
- `build:` — 1 commit (`build: add electron-builder config, ICO icon, and window icon`)

---

*Convention analysis: 2026-12-27*
