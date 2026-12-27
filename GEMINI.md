<!-- GSD:project-start source:PROJECT.md -->

## Project

**Study Planner**

Study Planner is an offline-first Windows desktop application (Electron 33, React 18, TypeScript, Zustand, Tailwind CSS) for managing local study course folders containing lecture videos and companion PDFs. It lets a single user track video progress, view PDFs standalone or side-by-side/popup alongside lectures, schedule reminders with OS notifications, and organize daily study routines without any cloud backend.

This milestone replaces the native Chromium `<iframe src="file:///...">` PDF rendering in both the standalone PDF viewer and the video-companion split/popup PDF viewer with the already-installed `react-pdf` / `pdfjs-dist` engine so users can smoothly scroll PDF pages with Up/Down arrow keys without clicking inside the PDF first, while retaining essential reading controls (text selection, zoom/fit, page indicator/jump, and `Ctrl+F` search).

**Core Value:** Pressing Up/Down arrow keys reliably and smoothly scrolls the active PDF anywhere a PDF is open (standalone, split, or popup) without requiring focus inside the PDF pane or accidentally hijacking video volume.

### Constraints

- **Tech stack**: Use existing `react-pdf` (`9.2.1`) and `pdfjs-dist` (`4.10.38`) already declared in `package.json` — avoid unnecessary new PDF engines
- **Offline-first packaging**: `pdfjs-dist` worker (and any required CSS/assets) must be bundled locally by Vite into `dist/` and work inside the packaged Windows `electron-builder` app with zero internet/CDN dependency
- **Platform**: Windows x64 Electron `33.4.11` desktop app (Chromium + Node.js)
- **Performance**: Smooth scrolling and responsive playback on large study PDFs (e.g., slide decks/textbooks with 100+ pages) alongside concurrent HTML5 video decoding
- **Repo hygiene**: Do not overwrite, revert, or stage unrelated pre-existing uncommitted files (`eas.json`, `app.json`, and Factory Reset edits in `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`)

<!-- GSD:project-end -->

<!-- GSD:stack-start source:codebase/STACK.md -->

## Technology Stack

## Languages

- TypeScript `5.9.3` (range `^5.7.3` in `package.json`) - Renderer UI (`src/**/*.ts`, `src/**/*.tsx`), Zustand state (`src/stores/appStore.ts`), shared types (`src/types/index.ts`), Electron main process (`electron/main.ts`), preload bridge (`electron/preload.ts`), and Vite config (`vite.config.ts`)
- CSS (Tailwind CSS v3 directives + CSS custom properties) - Global styling, theme tokens, scrollbar rules, and animations in `src/index.css`
- HTML5 - Single-page renderer shell in `index.html`
- JavaScript (ES module syntax in config files) - PostCSS (`postcss.config.js`) and Tailwind (`tailwind.config.js`) configuration
- JSON - Package manifest (`package.json`), lockfile (`package-lock.json`), TypeScript configs (`tsconfig.json`, `tsconfig.node.json`), and working-tree Expo/EAS configs (`app.json`, `eas.json`)

## Runtime

- Electron `33.4.11` (Chromium + Node.js desktop runtime; `package.json` `"main": "dist-electron/main.js"`)
- Node.js `v26.13.1` (verified on development host; Electron `33.4.11` package declares `"engines": { "node": ">= 12.20.55" }`)
- Operating System target: Windows x64 (`package.json` `build.win`)
- External CLI runtime: `ffprobe` (FFmpeg `9.1-essentials_build-www.gyan.dev` present on development host `PATH`; invoked via `child_process.execFile` in `electron/main.ts` — not bundled inside the app package)
- npm `11.20.0` (verified on development host)
- Lockfile: `package-lock.json` present (`lockfileVersion: 3`, 659 locked packages)
- Module format note: `package.json` omits `"type": "module"` (CommonJS default for Node), while `tsconfig.json` uses `"module": "ESNext"` with `"moduleResolution": "bundler"`, and `postcss.config.js` / `tailwind.config.js` use `export default` (with `require("tailwindcss-animate")` inside `tailwind.config.js`)

## Frameworks

- Electron `33.4.11` - Desktop shell, window lifecycle, native dialogs, native OS notifications, shell integration, and IPC (`electron/main.ts`, `electron/preload.ts`)
- React `18.3.1` & React DOM `18.3.1` - Renderer UI mounted at `#root` in `src/main.tsx`
- Zustand `5.0.15` (range `^5.0.3`) - Single global renderer store in `src/stores/appStore.ts`
- Tailwind CSS `3.4.19` (range `^3.4.17`) - Utility-first styling with CSS variable color tokens and `darkMode: 'class'` (`tailwind.config.js`, `src/index.css`)
- Not detected — no test runner (`vitest.config.*`, `jest.config.*`), test scripts, or `*.test.*`/`*.spec.*` files exist in the repository
- Vite `6.4.3` (range `^6.0.7`) - Renderer bundler and dev server (transitively using `esbuild` `0.25.12` and `rollup` `4.63.1`)
- `@vitejs/plugin-react` `4.7.0` (range `^4.3.4`) - React JSX transform and Fast Refresh in `vite.config.ts`
- `vite-plugin-electron` `0.28.8` - Compiles `electron/main.ts` and `electron/preload.ts` into `dist-electron/main.js` and `dist-electron/preload.js`
- `vite-plugin-electron-renderer` `0.14.7` (range `^0.14.6`) - Electron renderer integration plugin in `vite.config.ts`
- `electron-builder` `25.1.8` (with `app-builder-lib` `25.1.8`) - Packages `dist/**/*` and `dist-electron/**/*` into Windows NSIS installer under `release/`
- PostCSS `8.5.28` (range `^8.4.49`) + Autoprefixer `10.5.4` (range `^10.4.20`) - CSS pipeline (`postcss.config.js`)
- `concurrently` `9.2.4` (range `^9.1.2`) - Runs Vite dev server and Electron side-by-side in `npm start`
- `wait-on` `8.0.5` (range `^8.0.3`) - Waits for `http://localhost:5173` before launching Electron in `npm start`
- Linting/Formatting: Not detected — no `.eslintrc*`, `eslint.config.*`, `.prettierrc*`, or `biome.json` present

## Key Dependencies

- `react` `18.3.1` (`^18.3.1`) - Component model and hooks across `src/App.tsx` and `src/components/*.tsx`
- `react-dom` `18.3.1` (`^18.3.1`) - DOM mounting in `src/main.tsx`
- `zustand` `5.0.15` (`^5.0.3`) - Centralized app state, navigation history, course/routine/reminder/settings actions in `src/stores/appStore.ts`
- `lucide-react` `0.468.0` (`^0.468.0`) - Icon library used across `src/components/*.tsx`
- `clsx` `2.1.1` (`^2.1.1`) - Conditional class-name helper wrapped by `cn()` in `src/utils/tw.ts`
- `tailwind-merge` `3.6.0` (`^3.6.0`) - Tailwind class conflict resolution wrapped by `cn()` in `src/utils/tw.ts` (consumed by `src/components/ui/Select.tsx`)
- `tailwindcss-animate` `1.0.7` (`^1.0.7`) - Loaded as Tailwind plugin in `tailwind.config.js` (provides utility classes such as `animate-in`, `fade-in`, `slide-in-from-bottom-2` used in `src/components/Settings.tsx`)
- `pdfjs-dist` `4.10.38` (`^4.10.38`) - Declared in `package.json`, locked in `package-lock.json`, NOT imported anywhere in `src/` or `electron/`
- `react-pdf` `9.2.1` (`^9.2.1`) - Declared in `package.json`, locked in `package-lock.json`, NOT imported anywhere in `src/` or `electron/`
- `electron` `33.4.11` (`^33.4.11`) - Desktop application runtime
- `electron-builder` `25.1.8` (`^25.1.8`) - Windows NSIS packaging
- `typescript` `5.9.3` (`^5.7.3`) - Type checking and language tooling (note: no `tsc` script is wired into `package.json`)
- `@types/react` `18.3.31` (`^18.3.12`) - React type definitions
- `@types/react-dom` `18.3.7` (`^18.3.1`) - React DOM type definitions
- `vite` `6.4.3` (`^6.0.7`) - Dev server and production bundler
- `@vitejs/plugin-react` `4.7.0` (`^4.3.4`) - React plugin for Vite
- `vite-plugin-electron` `0.28.8` (`^0.28.8`) - Main and preload bundle builds
- `vite-plugin-electron-renderer` `0.14.7` (`^0.14.6`) - Renderer compatibility for Electron builds
- `tailwindcss` `3.4.19` (`^3.4.17`) - CSS utility compiler
- `postcss` `8.5.28` (`^8.4.49`) - PostCSS transform runner
- `autoprefixer` `10.5.4` (`^10.4.20`) - Vendor prefix generation
- `concurrently` `9.2.4` (`^9.1.2`) - Multi-process dev launcher
- `wait-on` `8.0.5` (`^8.0.3`) - Dev server readiness gate

## Build & Dev Scripts

- `dist/` - Built renderer bundle (`dist/index.html`, `dist/assets/index-BWufmS4f.js`, `dist/assets/index-CyIc52Kn.css`)
- `dist-electron/` - Built Electron bundles (`dist-electron/main.js`, `dist-electron/preload.js`)
- `release/` - Packaged Windows output (`release/Study Planner Setup 1.0.0.exe`, `release/Study Planner Setup 1.0.0.exe.blockmap`, `release/builder-debug.yml`, `release/win-unpacked/`)

## Configuration

- No `.env`, `.env.*`, or secret config files exist in the repository
- Runtime environment switch: `electron/main.ts` checks `process.env.VITE_DEV_SERVER_URL` to load the Vite dev server URL instead of `dist/index.html`
- `vite.config.ts` - Configures `@vitejs/plugin-react`, `vite-plugin-electron` (two entries: `electron/main.ts` and `electron/preload.ts` outputting to `dist-electron` with `rollupOptions.external: ['electron']` and `args.reload()` on preload change), `vite-plugin-electron-renderer`, and path alias `@` → `./src`
- `package.json` (`build` section) - Inline `electron-builder` configuration (no separate `electron-builder.yml`):
- Build icons present in `build/`: `build/icon.ico` (79,082 bytes) and `build/icon.png` (219,814 bytes)
- `tsconfig.json` - Covers `["src", "electron"]`, `"target": "ES2020"`, `"lib": ["ES2020", "DOM", "DOM.Iterable"]`, `"module": "ESNext"`, `"moduleResolution": "bundler"`, `"jsx": "react-jsx"`, `"strict": true`, `"noUnusedLocals": false`, `"noUnusedParameters": false`, `"noFallthroughCasesInSwitch": true`, `"noEmit": true`, `"allowImportingTsExtensions": true`, `"isolatedModules": true`, `"paths": { "@/*": ["src/*"] }`, references `tsconfig.node.json`
- `tsconfig.node.json` - Composite config covering `["vite.config.ts"]` with `"target": "ES2020"`, `"module": "ESNext"`, `"moduleResolution": "bundler"`, `"noEmit": true`
- `tailwind.config.js` - `darkMode: 'class'`, content `["./index.html", "./src/**/*.{js,ts,jsx,tsx}"]`, maps semantic `background.*`, `text.*`, `accent.*`, and `sp.*` color tokens to CSS custom properties in `src/index.css`; declares font families `ui: ['Inter', 'system-ui', 'sans-serif']`, `editor: ['Merriweather', 'serif']`, `editorSans: ['Inter', 'sans-serif']` (no external webfonts loaded — relies on OS-installed fonts or fallbacks)
- `postcss.config.js` - Enables `tailwindcss` and `autoprefixer`
- `src/index.css` - Light/dark CSS variable sets (`:root`, `:root.dark`), 8 background accents (`theme-*`), and 8 text accents (`text-theme-*`) toggled on `document.documentElement` by `src/App.tsx`
- `eas.json` (` A` intent-to-add in `git status`) - Expo EAS Build/Submit config (`cli.version: ">= 24.0.0"`, `appVersionSource: "remote"`, build profiles `development`, `preview`, `production`, empty `submit.production`). Neither `expo`, `react-native`, nor `eas-cli` is installed in `package.json` or `package-lock.json`, and `eas` is not on host `PATH`.
- `app.json` (`??` untracked in `git status`) - Expo Android metadata stub (`expo.extra.eas.projectId`, `expo.android.package: "com.study.planner"`). Not referenced by Electron, Vite, or `src/`.
- Also modified in working tree (uncommitted): `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx` (adds `app:reset` / `resetApp` Factory Reset feature).

## Platform Requirements

- Windows (PowerShell 5.1+ / CMD) with Node.js and npm (`v26.13.1` / `11.20.0` on current host)
- `ffprobe` available in system `PATH` for automatic background video duration scanning (`electron/main.ts`)
- No database server, Docker, or cloud credentials required
- Run `npx tsc --noEmit` manually to type-check (no npm script defined in `package.json`)
- Target: Windows x64 desktop (NSIS installer `release/Study Planner Setup 1.0.0.exe`, `requestedExecutionLevel: "asInvoker"`)
- Optional host prerequisite: `ffprobe` in Windows `PATH` for pre-playback duration discovery; without it, `course:scanDurations` silently skips unprobeable files and durations populate only when videos play (`onLoadedMetadata` in `src/components/VideoPlayer.tsx`)
- Relies on Chromium's built-in HTML5 `<video>` codecs (`.mp4`, `.mkv`, `.avi`, `.webm`, `.mov`, `.wmv` scanned; actual playback depends on Chromium codec support) and Chromium's built-in PDF viewer inside `<iframe>`
- No mobile/Android build pipeline is wired into `package.json` despite untracked `app.json` and intent-to-add `eas.json`

<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->

## Conventions

## Naming Patterns

- React feature/view components: PascalCase `.tsx` in `src/components/` (`CourseDetail.tsx`, `CoursesArea.tsx`, `Dashboard.tsx`, `EditableTitle.tsx`, `PdfViewer.tsx`, `ReminderArea.tsx`, `RoutineManager.tsx`, `Settings.tsx`, `Sidebar.tsx`, `StandalonePdfViewer.tsx`, `VideoPlayer.tsx`).
- Reusable UI primitives: PascalCase `.tsx` in `src/components/ui/` (`Select.tsx`).
- State stores and utilities: camelCase `.ts` (`src/stores/appStore.ts`, `src/utils/helpers.ts`, `src/utils/tw.ts`).
- Shared TypeScript definitions: `src/types/index.ts`.
- Electron process entrypoints: lowercase `.ts` (`electron/main.ts`, `electron/preload.ts`).
- Root app entrypoints: `src/App.tsx` (PascalCase component), `src/main.tsx` (lowercase bootstrap), `src/index.css`.
- Use `camelCase` for all functions, store actions, and helpers (`formatDuration`, `calcProgress`, `getDisplayName`, `scanDirectory`, `flattenNodes`, `queueFfprobe`).
- Prefix DOM/UI event handlers with `handle*` (`handleSubmit`, `handleRescan`, `handleDelete`, `handleKeyDown`, `handleBack`, `handleToggleFullscreen`, `handleProgressClick`, `handleMouseMove`).
- Prefix async data loaders with `load*` (`loadCourses`, `loadCourseFiles`, `loadCourseStats`, `loadReminders`, `loadRoutines`, `loadDashboard`, `loadSettings`).
- Prefix inline JSX sub-renderers with `render*` (`renderView`, `renderTask`, `renderDropdowns`, `renderVideoSection`, `renderPdfSection`, `renderDivider`, `renderCompletionModal`).
- Prefix Electron IPC channels with `<domain>:<camelCaseAction>` (`course:add`, `course:getStats`, `video:updateProgress`, `file:getSiblingPdfs`, `routine:getTodayTasks`, `window:toggleFullscreen`).
- Use `camelCase` for local variables, props, and state values.
- Prefix boolean flags with `is*`, `has*`, or `show*` (`isPlaying`, `isCompleted`, `isFullscreen`, `isOpen`, `hasNext`, `hasPrev`, `showLayoutMenu`, `showCompletionModal`, `showAddForm`).
- Suffix DOM/timer refs with `Ref` (`videoRef`, `progressRef`, `inputRef`, `containerRef`, `listboxRef`, `menuRef`, `controlsTimeoutRef`, `saveIntervalRef`). Mutable drag flags in `src/components/VideoPlayer.tsx` and `src/components/StandalonePdfViewer.tsx` omit the suffix (`isDragging`, `isPopupDragging`, `isDividerDragging`, `dragOffset`, `resizeStart`).
- Use `UPPER_SNAKE_CASE` for module-level constants (`LAYOUT_PRESETS` in `src/components/VideoPlayer.tsx:25`, `MAX_CONCURRENT_PROBES` in `electron/main.ts:692`).
- Use `PascalCase` for interfaces and type aliases (`Course`, `FileEntry`, `CourseStats`, `DashboardStats`, `Reminder`, `ReminderInput`, `Routine`, `RoutineTask`, `ViewType`, `LayoutMode`, `ThemeType`, `AccentColor`, `AppSettings`, `ElectronAPI`).
- Suffix component prop interfaces with `Props` (`SelectProps` in `src/components/ui/Select.tsx:10`, `EditableTitleProps` in `src/components/EditableTitle.tsx:3`, `PdfViewerProps` in `src/components/PdfViewer.tsx:6`).
- Prefix main-process persistence interfaces with `DB` (`DBData`, `DBCourse`, `DBFileEntry`, `DBReminder`, `DBRoutine` in `electron/main.ts:10-61`).
- Use `snake_case` for persisted JSON DB model fields (`folder_path`, `custom_title`, `file_path`, `relative_path`, `file_type`, `duration_seconds`, `watched_seconds`, `is_completed`, `parent_path`, `sort_order`, `course_id`, `remind_at`, `is_recurring`, `watch_percent`, `notes_percent`).
- Represent DB booleans as numeric `0 | 1` (`is_archived`, `is_completed`, `is_recurring`, `is_active`).
- Use `camelCase` for IPC input DTOs (`ReminderInput` in `src/types/index.ts:101-108`: `remindAt`, `isRecurring`, `recurrenceInterval`, `courseId`) and React/Zustand UI state (`sidebarVisible`, `selectedCourseId`, `currentFolderPath`, `videoPlayer`, `pdfPlayer`).

## Code Style

- No formatter config exists (no `.prettierrc*`, `.editorconfig`, or `biome.json`). Neither Prettier nor Biome is installed in `package.json`.
- Observed conventions: 2-space indentation, single quotes in TypeScript code, double quotes in JSX attributes, and semicolons in `src/` and `electron/` (semicolons omitted in `vite.config.ts` and `src/main.tsx`).
- Mixed quote drift exists in `src/components/ui/Select.tsx` (double quotes in `cn(...)` calls), `src/components/Settings.tsx` (`lucide-react` double quotes), and `tailwind.config.js`.
- **Line endings & encoding drift:** Source files currently mix line endings — `LF` (11 files), `CRLF` (`src/components/VideoPlayer.tsx`, `src/stores/appStore.ts`, `electron/main.ts`), and `MIXED` (`src/components/Dashboard.tsx`, `src/components/PdfViewer.tsx`, `src/components/ReminderArea.tsx`, `src/components/StandalonePdfViewer.tsx`, `src/types/index.ts`, `electron/preload.ts`). Always save new/edited files as UTF-8. Two existing files contain mojibake from Windows-1252 re-encoding: `electron/main.ts:310` (`// â”€â”€â”€ Routines â”€â”€â”€`) and `src/components/VideoPlayer.tsx:775` (`âœ“`).
- No linter config exists (no `.eslintrc*`, `eslint.config.*`, or `biome.json`), and `package.json` has no `lint` script.
- Key compiler options in `tsconfig.json`:
- `tsconfig.json` includes both `src` and `electron` and references `tsconfig.node.json`.
- **Config defect:** `tsconfig.node.json` sets both `"composite": true` and `"noEmit": true`, causing `npx tsc --noEmit` to fail with `TS6310`.
- **Strict-mode type drift:** `any` is used in 22 places across `src/stores/appStore.ts`, `src/types/index.ts`, `src/components/RoutineManager.tsx`, `src/components/Settings.tsx`, `src/components/VideoPlayer.tsx`, `electron/main.ts`, and `electron/preload.ts`. Type existing and new code explicitly instead of using `any`.
- Two current files fail strict typechecking directly: `src/components/ReminderArea.tsx:155` (`formData.recurrenceInterval` is `string | undefined`, passed to `<Select value={string} />`) and `src/stores/appStore.ts:310` (`window.electronAPI.loadSettings()` is typed as `{ theme: string; accent: string; textAccent: string } | null` in `src/types/index.ts:22` rather than `AppSettings | null`).
- Unused imports/bindings are tolerated because `noUnusedLocals` and `noUnusedParameters` are `false` (examples: `updateSettings` in `src/App.tsx:14`, `selectCourse` and `courses` in `src/components/Dashboard.tsx:7`, `courses` in `src/components/ReminderArea.tsx:12`, `Layout`, `Square`, and `SlidersHorizontal` in `src/components/VideoPlayer.tsx:9`). Avoid introducing new unused bindings.

## Import Organization

- Always use `import type { ... }` for types and interfaces so `isolatedModules: true` stays clean (`src/stores/appStore.ts:2`, `src/utils/helpers.ts:1`, `src/components/CourseDetail.tsx:5`).
- `@/*` -> `src/*` is configured in both `tsconfig.json:21-23` and `vite.config.ts:39-43`, but **unused across the codebase** — every file uses relative paths (`../stores/appStore`, `../utils/helpers`, `../types`, `../../utils/tw`).
- Follow relative imports inside small modules to match existing files, or migrate deliberately across a file rather than mixing `@/` and relative imports in the same file.

## React & Component Patterns

- Write functional components only. Use **default exports** for feature/view components (`src/components/*.tsx`, `src/App.tsx`) and **named exports** for shared primitives in `src/components/ui/` (`export function Select` in `src/components/ui/Select.tsx:20`).
- Route views via `switch (currentView)` inside `src/App.tsx:46-66` (no router library). Wrapping the active view in `<div className="h-full view-transition" key={currentView}>` resets scroll/animation per view change.
- Respect Electron's frameless title bar (`titleBarStyle: 'hidden'`, height `36px` in `electron/main.ts:785-790`):
- Use `useRef` + `document.addEventListener('mousedown', ...)` to close custom dropdown menus on outside click (`src/components/ui/Select.tsx:35-43`, `src/components/StandalonePdfViewer.tsx:167-177`).
- Place a fixed transparent overlay (`<div className="fixed inset-0 z-[9999]" ... />`) during pointer drag/resize operations over embedded PDF `<iframe>` elements so the iframe cannot swallow `mouseup` events (`src/components/VideoPlayer.tsx:842`, `src/components/StandalonePdfViewer.tsx:140`).
- Use `useCallback` for `keydown` handlers registered on `document` or `window`, and always return a cleanup function from `useEffect` (`src/components/VideoPlayer.tsx:340-377`, `src/components/StandalonePdfViewer.tsx:192-206`). Note that `handleKeyDown` in `src/components/VideoPlayer.tsx:372` omits `hasNext`, `hasPrev`, `playNext`, `playPrev`, and `handleBack` from its dependency array — include all captured callbacks/values in new handlers.
- Extract repeated inline helpers instead of copying them (`getBaseName` is currently duplicated 4 times in `src/components/VideoPlayer.tsx:105,295,328` and `src/components/StandalonePdfViewer.tsx:214`).
- Avoid hardcoded DOM IDs in reusable components: `src/components/ui/Select.tsx:122,141` hardcodes `id="select-listbox"`, which creates duplicate IDs when multiple `<Select>` inputs render (such as cascading folder dropdowns in `src/components/RoutineManager.tsx:72-114`). Use React `useId()` instead.
- Check sibling `<button>`/`<div>` click handlers with `e.stopPropagation()` whenever actions sit inside clickable cards or rows (`src/components/CoursesArea.tsx:14,20`, `src/components/EditableTitle.tsx:37,47,61,62`).

## Zustand & State Patterns

- Maintain a single global Zustand v5 store in `src/stores/appStore.ts` (`create<AppState>((set, get) => ({ ... }))`) with no slices or persist middleware.
- Call `window.electronAPI.*` directly inside async store actions and update state via `set(...)`. Use functional updaters when mutating keyed `Record<number, ...>` maps or filtering arrays:
- Load independent collections in parallel using `Promise.all` (`loadRoutines` at `src/stores/appStore.ts:273-279`, `loadDashboard` at `src/stores/appStore.ts:296-303`).
- Run expensive duration probing asynchronously without blocking UI rendering: `loadCourses` and `loadCourseFiles` call `window.electronAPI.scanDurations(courseId).then(...)` and refresh state only when `result.scanned > 0` (`src/stores/appStore.ts:104-112,166-179`).
- Manage view navigation history (`viewHistory` + `goBack`) and `sidebarVisible` inside `setView`/`goBack`, automatically hiding the sidebar in `video-player` and `pdf-viewer` modes (`src/stores/appStore.ts:71-78,332-342`).
- Persist settings to disk through Electron IPC (`loadSettings` / `saveSettings` -> `settings.json` in `userData`). Do **not** use `localStorage` (despite older commit message `ca9ef6b`, no `localStorage` calls exist in the codebase). `updateSettings` defers `saveSettings` via `setTimeout(..., 0)` so disk IPC does not block synchronous `set()` (`src/stores/appStore.ts:315-327`).
- Reuse types from `src/types/index.ts` instead of duplicating inline types in `src/stores/appStore.ts` (currently `routines`, `todayTasks`, `addReminder`, `addRoutine`, and `settings` duplicate or erase types via `any`).
- Prefer atomic selectors in new components (`useAppStore((s) => s.currentView)`) rather than destructuring the whole store (`const { ... } = useAppStore();`), which is the current pattern across `src/App.tsx` and `src/components/*.tsx` and causes broad re-renders.

## Tailwind & CSS Patterns

- `darkMode: 'class'` is set in `tailwind.config.js:3`. `src/App.tsx:25-44` toggles `dark`, `theme-<accent>`, and `text-theme-<accent>` classes on `document.documentElement`.
- Define theme tokens as CSS custom properties in `src/index.css:74-114` and map them in `tailwind.config.js:9-46`. Two parallel token sets coexist:
- Merge conditional class lists with `cn()` from `src/utils/tw.ts` (`clsx` + `tailwind-merge`), matching `src/components/ui/Select.tsx`:
- **Avoid undefined utility classes present in legacy JSX** (they silently generate no CSS):
- Replace hardcoded progress colors (`#00b894` / `#6c5ce7` in `Sidebar.tsx:106`, `CoursesArea.tsx:128`, `CourseDetail.tsx:226,278,327`) with CSS variables or Tailwind theme classes (`bg-sp-success` / `bg-accent-main`).
- Keep global resets, custom scrollbar styles, `.titlebar-drag`/`.titlebar-no-drag`, `video::-webkit-media-controls` suppression, and theme root classes in `src/index.css`.

## Electron IPC Patterns

- Window security settings in `electron/main.ts:791-796`: `preload: path.join(__dirname, 'preload.js')`, `nodeIntegration: false`, `contextIsolation: true`, and `webSecurity: false` (used so `<video>` and `<iframe>` can load local `file:///` paths).
- Use request/response `ipcRenderer.invoke` ↔ `ipcMain.handle` exclusively (no `send`/`on` push events exist).
- Always keep three files in sync whenever adding or modifying an IPC endpoint:
- Follow the `(_event, ...args)` unused-parameter prefix convention in `ipcMain.handle` callbacks (`electron/main.ts:417,432,449`).
- Guard long-running background tasks in the main process with deduplication sets and bounded concurrency (`scanningCourses = new Set<number>()` + `MAX_CONCURRENT_PROBES = 4` queue calling `execFile('ffprobe', ...)` with `{ timeout: 10000 }` in `electron/main.ts:663-736`).
- Normalize Windows/POSIX path separators (`replace(/\\/g, '/')`) when comparing `relative_path` or building `file:///` URLs (`electron/main.ts:495-500,587-591`, `src/components/RoutineManager.tsx:62`).
- Note: `electron/main.ts` uses synchronous `fs.existsSync`, `fs.readFileSync`, `fs.writeFileSync`, and `fs.readdirSync` for JSON DB and directory scanning. Keep `DB*` interfaces in `electron/main.ts` aligned with `src/types/index.ts` (currently duplicated, with `DBRoutine` carrying extra persisted fields `last_assigned_date?` and `assigned_file_ids?`).

## Error Handling

- Wrap disk I/O (`JsonDB.load`, `JsonDB.save`, `settings:load`, `settings:save`), mutation IPC handlers (`course:add`, `course:rescan`), and the `setInterval` reminder loop in `try/catch`.
- Return structured result objects `{ success: true, ... }` or `{ error: err.message }` from fallible IPC handlers instead of throwing across IPC boundaries (`electron/main.ts:432-442,449-460`).
- Fail soft on read/scan errors: `JsonDB.load()` returns an empty schema, `settings:load` returns `null`, `scanDirectory()` returns `[]`, and `course:scanDurations` silently skips failed probes via `.catch(() => { /* skip files that can't be probed */ })` (`electron/main.ts:681`).
- Most `window.electronAPI.*` calls omit `try/catch` and rely on IPC handlers resolving gracefully; no React Error Boundary exists.
- Existing catch patterns log to `console.error` (`src/stores/appStore.ts:129,321,323`, `src/components/PdfViewer.tsx:30`), or swallow silently (`src/stores/appStore.ts:311` has an empty `catch(e) {}`).
- Confirm destructive actions via native `confirm()` / `window.confirm()` (`src/components/CoursesArea.tsx:21`, `src/components/CourseDetail.tsx:101`, `src/components/Settings.tsx:106`).
- For new code, check returned `{ error }` fields and surface failures in UI state instead of silently swallowing errors.

## Logging

- Use `console.error('<Context>:', err)` for operational failures (8 existing calls: `electron/main.ts:83,100,413,420,770`, `src/stores/appStore.ts:129,321,323`, `src/components/PdfViewer.tsx:30`).
- Do **not** leave `console.log` debug traces in committed code (3 leftover `console.log` calls remain inside `routine:getTodayTasks` at `electron/main.ts:596,598,606`).

## Comments

- Use Unicode box-drawing section banners to separate logical sections in large files (`electron/main.ts`, `src/types/index.ts`):
- Write concise inline comments explaining *why*, not *what* (e.g., PDF iframe fit mode in `src/components/PdfViewer.tsx:24-25`, non-blocking `setTimeout` rationale in `src/stores/appStore.ts:317-318`, ffprobe scanning purpose in `electron/main.ts:659-661`).
- No `TODO`, `FIXME`, `HACK`, or `XXX` markers exist anywhere in `src/` or `electron/`.
- Used only in `src/utils/helpers.ts` as brief single-line block descriptions (`/** Format seconds to HH:MM:SS or MM:SS */`) without `@param` or `@returns` tags. Not used in components, store actions, or Electron code.

## Function & Module Design

- **File sizes:** Keep new components focused; several existing files are oversized (`src/components/VideoPlayer.tsx`: 866 lines; `electron/main.ts`: 823 lines combining DB, scanner, IPC, ffprobe queue, scheduler, and window creation).
- **Exports:** Prefer single default export per view component; named exports for multi-helper utility modules (`src/utils/helpers.ts`, `src/utils/tw.ts`) and UI primitives (`src/components/ui/Select.tsx`).
- **Barrel files:** Not used. `src/types/index.ts` defines types directly rather than re-exporting sub-modules.
- **Unused utilities:** `buildTree` (`src/utils/helpers.ts:63`) and `getFileExt` (`src/utils/helpers.ts:130`) are currently unused anywhere in `src/`.
- **Unused dependencies/files:** `react-pdf` and `pdfjs-dist` remain in `package.json` despite native `<iframe>` PDF rendering; `app.json` and `eas.json` at the repo root are unused Expo config files.

## Commit Message Conventions

- `fix:` — 20 commits (e.g., `fix: pass settingsPath to setupIPC - settings.json now created correctly`, `fix: persist settings to disk via IPC so accent/theme survive app restarts`)
- `feat:` — 13 commits (e.g., `feat: group reminders by video/title to avoid duplicate entries`, `feat: swap positions button in VideoPlayer slider, layout options in video dropdown`)
- `style:` — 5 commits (e.g., `style: change swap positions icon to ArrowLeftRight`, `style: replace native select elements with rounded custom Select component for a modern UI`)
- `build:` — 1 commit (`build: add electron-builder config, ICO icon, and window icon`)

<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->

## Architecture

## System Overview

```text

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

- **Request/response IPC only:** Every main-process capability is registered via `ipcMain.handle` in `electron/main.ts` and invoked via `ipcRenderer.invoke` in `electron/preload.ts`. There are no main-to-renderer push channels (`webContents.send`).
- **Local-first reference model:** Course media files are indexed by path (`folder_path`, `file_path`, `relative_path`, `parent_path`) without copying or modifying user files on disk.
- **View-state navigation:** Routing is a discriminated union (`ViewType`) and history array (`viewHistory`) inside `src/stores/appStore.ts`, rendered by a `switch (currentView)` in `src/App.tsx` rather than `react-router` or browser hash URLs.
- **Single-file main process:** Database layer, filesystem scanner, `ffprobe` queue, reminder scheduler, IPC wiring, and `BrowserWindow` lifecycle all reside in `electron/main.ts`.
- **Hybrid data access:** Most list/CRUD state flows through `useAppStore`, but several feature components invoke `window.electronAPI` directly for one-off actions, media URL resolution, and window controls.
- **Uncommitted working-tree addition:** A factory-reset flow (`app:reset` IPC handler in `electron/main.ts`, `resetApp` bridge in `electron/preload.ts`, `ElectronAPI.resetApp` in `src/types/index.ts`, and Danger Zone UI in `src/components/Settings.tsx`) is currently modified and uncommitted in git. Separate uncommitted Expo/EAS config files (`app.json` untracked, `eas.json` staged) exist at the repo root with no mobile source code.

## Layers

- Purpose: Owns OS integration, persistence, filesystem traversal, subprocess duration probing, scheduled notifications, and Electron window management.
- Location: `electron/main.ts`
- Contains: `JsonDB`, `scanDirectory`, `flattenNodes`, `setupIPC` (34 `ipcMain.handle` handlers), `queueFfprobe` / `getVideoDurationFfprobe`, `startReminderChecker`, `createWindow`, and `app` lifecycle hooks.
- Depends on: Node built-ins (`path`, `fs`, `child_process`), Electron APIs (`app`, `BrowserWindow`, `ipcMain`, `dialog`, `Notification`, `shell`), and system `ffprobe` binary.
- Used by: `electron/preload.ts` over IPC channels.
- Purpose: Isolates renderer from Node/Electron globals while exposing a narrow `window.electronAPI` contract.
- Location: `electron/preload.ts`
- Contains: `contextBridge.exposeInMainWorld('electronAPI', { ... })` mapping 34 camelCase JS methods to `domain:action` IPC channels.
- Depends on: Electron `contextBridge` and `ipcRenderer`.
- Used by: `src/stores/appStore.ts` and multiple components in `src/components/`.
- Purpose: Provides compile-time contracts (`window.electronAPI` global augmentation and domain interfaces) and pure formatting/class helpers.
- Location: `src/types/index.ts`, `src/utils/helpers.ts`, `src/utils/tw.ts`
- Contains: `ElectronAPI`, domain models, `formatDuration`, `formatDurationHuman`, `calcProgress`, `getDisplayName`, `buildTree` (unused), `formatDate`, `getFileExt` (unused), `cn`.
- Depends on: `clsx`, `tailwind-merge` (for `tw.ts` only).
- Used by: Store and all React components.
- Purpose: Holds client-side cache of DB data, active media player payloads, navigation state, and theme settings; coordinates multi-step IPC sequences and background duration refreshes.
- Location: `src/stores/appStore.ts`
- Contains: Single Zustand hook `useAppStore` (`AppState` interface with navigation, sidebar, courses, `courseFiles`, `videoPlayer`, `pdfPlayer`, `reminders`, `routines`, `todayTasks`, `dashboardStats`, `recentActivity`, `recentPdfs`, `settings`, `viewHistory`).
- Depends on: `zustand`, `window.electronAPI`, `src/types/index.ts`.
- Used by: `src/App.tsx` and feature components.
- Purpose: Renders frameless desktop shell, dashboard/management views, custom video player, PDF viewers, and shared controls.
- Location: `src/App.tsx`, `src/components/*.tsx`, `src/components/ui/Select.tsx`, `src/index.css`
- Contains: View components (switched by `currentView`), embedded viewers, reusable inputs, CSS custom property theme definitions.
- Depends on: `useAppStore`, `window.electronAPI` (direct calls in 7 components), `lucide-react`, `src/utils/*`, `src/types/index.ts`.
- Used by: `src/main.tsx` mounted into `#root` of `index.html`.

## Data Flow

### Primary Request Path (IPC Mutation + Store Refresh)

### Course Import & Background Duration Scanning Flow

### Video Playback, Progress Persistence & Split PDF Flow

### Standalone PDF Viewer & Popup Video Flow

### Daily Routine Scheduling Flow

### Reminder Polling & Native Notification Flow

### Settings & Theme Persistence Flow

### Factory Reset Flow (Uncommitted Working-Tree Feature)

### State Management & Routing Summary

- **Single global store:** `useAppStore` (`src/stores/appStore.ts`) is the only global state container; no Context providers or external query libraries are used.
- **Navigation model:** `currentView: ViewType` supports 8 views: `'dashboard'`, `'courses'`, `'reminders'`, `'routines'`, `'course-detail'`, `'video-player'`, `'pdf-viewer'`, `'settings'`.
- **History stack:** `setView()` appends the prior view to `viewHistory` and sets `sidebarVisible = view !== 'video-player' && view !== 'pdf-viewer'`. `goBack()` pops the last entry. `src/App.tsx:86` passes `key={currentView}` to trigger the CSS `.view-transition` fade animation on view changes.
- **Persistence files:**

## Key Abstractions

- Purpose: Lightweight embedded persistence layer mirroring relational tables (`courses`, `fileEntries`, `reminders`, `routines`) with integer auto-increment counters in `nextId`.
- Pattern: Repository/active-store singleton instantiated once inside `app.whenReady()`. Every mutating method except `addFileEntry`/`deleteFileEntries` immediately calls `this.save()`. `deleteFileEntries` + `restoreFileData` preserve `custom_title`, `watched_seconds`, `is_completed`, and `duration_seconds` keyed by `file_path` across course rescans.
- Purpose: Unified renderer state + async IPC façade.
- Pattern: Zustand `create<AppState>((set, get) => ...)` combining synchronous UI setters, async IPC loaders, and side-effectful view transitions (`openVideo`, `closeVideo`, `openPdf`, `closePdf`).
- Purpose: Typed boundary contract between renderer and main process.
- Pattern: Manual mirror — every channel requires updates in `electron/main.ts`, `electron/preload.ts`, and `src/types/index.ts`. (Note: `electron/preload.ts` does not import `ElectronAPI` to enforce parity at compile time.)
- Purpose: Flat array representation of nested directories, videos, and PDFs stored per course with `relative_path`, `parent_path`, and `sort_order`.
- Examples: Built by `scanDirectory()` / `flattenNodes()` (`electron/main.ts:336-393`); queried flat in `CourseDetail.tsx:33-42` and prefix-filtered in `RoutineManager.tsx:52-69`.
- Purpose: Reusable inline rename control (double-click to edit, Enter/blur saves, Escape cancels) and custom keyboard-accessible combobox replacing native `<select>` elements across `Settings`, `ReminderArea`, and `RoutineManager`.

## Entry Points

- Location: `electron/main.ts` (compiled to `dist-electron/main.js`, declared as `"main": "dist-electron/main.js"` in `package.json:5`).
- Triggers: `electron .` during dev (`npm start`), or NSIS-installed executable in production.
- Responsibilities: Initializes `JsonDB`, registers 34 IPC handlers, creates `BrowserWindow` loading `process.env.VITE_DEV_SERVER_URL` in dev or `dist/index.html` in production, and starts the 30s reminder checker.
- Location: `electron/preload.ts` (compiled to `dist-electron/preload.js`, referenced by `BrowserWindow` `webPreferences.preload` at `electron/main.ts:792`).
- Triggers: Executed automatically before renderer scripts load in the isolated preload world.
- Responsibilities: Exposes `window.electronAPI`.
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

### Unsynchronized Preload / Type Contract & `any` Store Slices

### Hardcoded Path Separator & Unnormalized Tree Queries

### Fullscreen Toggle Races & Stale React Closures in Media Viewers

### Orphaned Child Records on Course Deletion & Unused Media Dependencies

## Error Handling

- **Main process DB & settings I/O:** `JsonDB.load()` / `JsonDB.save()` (`electron/main.ts:72-102`) and `settings:load` / `settings:save` (`electron/main.ts:407-422`) catch errors, call `console.error(...)`, and fall back to empty DB / `null` settings.
- **Main process IPC result envelopes:** Only `course:add` (`electron/main.ts:432-443`) and `course:rescan` (`electron/main.ts:449-461`) wrap logic in `try/catch` and return `{ error: err.message }`. Other handlers (`app:reset`, `course:delete`, `video:updateProgress`, `routine:*`, `reminder:*`) do not catch exceptions; errors reject the renderer's `ipcRenderer.invoke` promise.
- **Background jobs:** `scanDirectory` returns `[]` on unreadable folders (`electron/main.ts:340-342`); `course:scanDurations` swallows per-file `ffprobe` errors via `.catch(() => {})` (`electron/main.ts:681`) and cleans up `scanningCourses` in `finally`; `startReminderChecker` wraps its loop body in `try/catch` (`electron/main.ts:742-771`).
- **Renderer boundaries:** No React `ErrorBoundary` wraps `src/App.tsx` or `src/main.tsx`. `addCourse` (`src/stores/appStore.ts:128-131`) logs `result.error` to console without notifying the user; `loadSettings` (`src/stores/appStore.ts:311`) silently ignores errors with an empty `catch(e) {}`; `saveSettings` (`src/stores/appStore.ts:321-324`) logs failures to `console.error`. Destructive actions rely on synchronous `window.confirm()`.

## Cross-Cutting Concerns

<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->

## Project Skills

No project skills found. Add skills to any of: `.agents/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->

## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-fast` for a trivial task inline, with no subagents and no PLAN.md
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->

<!-- GSD:profile-start -->

## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
