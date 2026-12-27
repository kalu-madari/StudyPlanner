---
last_mapped_commit: 86a6f961401bc869fe8ce281291e494bb390f120
last_mapped_at: 2026-12-27
---
# Codebase Structure

**Analysis Date:** 2026-12-27

## Directory Layout

```text
StudyPlanner/
├── .git/                        # Git metadata (not traversed)
├── .planning/
│   └── codebase/                # Generated GSD codebase analysis docs (ARCHITECTURE.md, STRUCTURE.md, ...)
├── build/                       # Packaging assets referenced by electron-builder
│   ├── icon.ico                 # Windows app/installer/uninstaller icon
│   └── icon.png                 # PNG app icon asset
├── dist/                        # [Generated, gitignored] Vite renderer build output (`index.html`, `assets/`)
├── dist-electron/               # [Generated, gitignored] Compiled Electron outputs (`main.js`, `preload.js`)
├── electron/                    # Electron main-process and preload TypeScript sources
│   ├── main.ts                  # [Modified, uncommitted] Main process, JsonDB, scanner, ffprobe queue, 34 IPC handlers
│   └── preload.ts               # [Modified, uncommitted] contextBridge exposing `window.electronAPI`
├── node_modules/                # [Installed, gitignored] npm dependencies
├── release/                     # [Generated, gitignored] electron-builder NSIS output (`win-unpacked/`, setup `.exe`, `.blockmap`, `builder-debug.yml`)
├── src/                         # React + TypeScript renderer source code
│   ├── assets/                  # Empty directory (reserved for static renderer assets)
│   ├── components/              # Feature views, media viewers, and shared components
│   │   ├── ui/                  # Low-level reusable UI primitives
│   │   │   └── Select.tsx       # Custom accessible combobox/listbox dropdown
│   │   ├── CourseDetail.tsx     # Folder-level course browser with breadcrumbs & inline renaming
│   │   ├── CoursesArea.tsx      # Course library grid (add/rescan/delete)
│   │   ├── Dashboard.tsx        # Stats cards, overall progress bar, recent videos & PDFs
│   │   ├── EditableTitle.tsx    # Double-click inline text editor
│   │   ├── PdfViewer.tsx        # Embedded iframe PDF viewer pane (used by VideoPlayer)
│   │   ├── ReminderArea.tsx     # Reminder CRUD form, test notification, grouped lists
│   │   ├── RoutineManager.tsx   # Daily study routines CRUD & time-bucketed target list
│   │   ├── Settings.tsx         # [Modified, uncommitted] Theme/accent settings + Danger Zone factory reset
│   │   ├── Sidebar.tsx          # 280px navigation rail & course quick-list
│   │   ├── StandalonePdfViewer.tsx # Fullscreen PDF viewer with floating VideoPopup mini-player
│   │   └── VideoPlayer.tsx      # Custom HTML5 video player with split/popup PDF & completion modal
│   ├── hooks/                   # Empty directory (reserved for custom React hooks)
│   ├── stores/
│   │   └── appStore.ts          # Global Zustand store (`useAppStore`)
│   ├── types/
│   │   └── index.ts             # [Modified, uncommitted] `ElectronAPI`, domain models, UI types
│   ├── utils/
│   │   ├── helpers.ts           # Duration/date formatting, display names, `buildTree`, `getFileExt`
│   │   └── tw.ts                # `cn()` Tailwind class merge helper
│   ├── App.tsx                  # Root shell, startup store loads, theme class sync, view switch
│   ├── index.css                # Tailwind directives, scrollbars, drag-region utils, CSS theme tokens
│   └── main.tsx                 # React 18 `createRoot` entry mounting `<App />`
├── .gitignore                   # Ignores `node_modules`, `dist`, `dist-electron`, `release/`, `out/`, logs, IDE files
├── app.json                     # [Untracked] Expo/Android project metadata (`com.study.planner`); no mobile source in repo
├── eas.json                     # [Staged add, uncommitted] Expo EAS build/submit profiles; no mobile source in repo
├── index.html                   # Vite HTML shell (`#root` mount + `/src/main.tsx` script)
├── package.json                 # Scripts, dependencies, Electron main entry, electron-builder NSIS config
├── package-lock.json            # npm lockfile
├── postcss.config.js            # PostCSS pipeline (`tailwindcss`, `autoprefixer`)
├── tailwind.config.js           # Class-based dark mode, CSS variable color tokens (`sp.*` + semantic), animations plugin
├── tsconfig.json                # TypeScript config covering `src` and `electron` with `@/*` path alias
├── tsconfig.node.json           # TypeScript composite config for `vite.config.ts`
└── vite.config.ts               # Vite + React + `vite-plugin-electron` + `vite-plugin-electron-renderer` config
```

## Directory Purposes

**`electron/`:**
- Purpose: Node.js/Electron backend code compiled separately to `dist-electron/` by `vite-plugin-electron`.
- Contains: Main-process entry (`electron/main.ts`) and isolated preload script (`electron/preload.ts`).
- Key files: `electron/main.ts`, `electron/preload.ts`.

**`src/`:**
- Purpose: Browser/renderer React SPA bundled to `dist/` by Vite.
- Contains: Root files (`src/main.tsx`, `src/App.tsx`, `src/index.css`) and feature/support subdirectories (`components/`, `stores/`, `types/`, `utils/`, plus empty `assets/` and `hooks/`).
- Key files: `src/App.tsx`, `src/stores/appStore.ts`, `src/types/index.ts`.

**`src/components/`:**
- Purpose: Houses both top-level views and embedded/shared components in a flat folder.
- Contains: 8 view components (`Dashboard.tsx`, `CoursesArea.tsx`, `CourseDetail.tsx`, `VideoPlayer.tsx`, `StandalonePdfViewer.tsx`, `ReminderArea.tsx`, `RoutineManager.tsx`, `Settings.tsx`), shell navigation (`Sidebar.tsx`), embedded pane (`PdfViewer.tsx`), and inline editor (`EditableTitle.tsx`).
- Key files: `src/components/VideoPlayer.tsx` (866 lines), `src/components/CourseDetail.tsx` (369 lines), `src/components/StandalonePdfViewer.tsx` (360 lines), `src/components/RoutineManager.tsx` (317 lines), `src/components/ReminderArea.tsx` (290 lines).

**`src/components/ui/`:**
- Purpose: Generic, domain-agnostic UI primitives styled with `cn()`.
- Contains: Custom accessible dropdown component.
- Key files: `src/components/ui/Select.tsx`.

**`src/stores/`:**
- Purpose: Client-side state management via Zustand.
- Contains: Single store module wrapping IPC calls, caches, navigation history, and player state.
- Key files: `src/stores/appStore.ts`.

**`src/types/`:**
- Purpose: Shared TypeScript types and global `Window.electronAPI` augmentation.
- Contains: IPC contract interfaces, persisted data shapes, and view/layout/theme union types.
- Key files: `src/types/index.ts`.

**`src/utils/`:**
- Purpose: Pure utility functions shared across components.
- Contains: Duration/date/progress/display-name helpers and Tailwind class merging.
- Key files: `src/utils/helpers.ts`, `src/utils/tw.ts`.

**`build/`:**
- Purpose: Static packaging icons consumed by `electron-builder` and runtime `BrowserWindow` icon config (`electron/main.ts:784`).
- Contains: Windows `.ico` and `.png` app icons.
- Key files: `build/icon.ico`, `build/icon.png`.

**`.planning/codebase/`:**
- Purpose: GSD codebase mapping documentation generated for planning/execution context.
- Contains: Markdown reference docs (`ARCHITECTURE.md`, `STRUCTURE.md`, plus sibling focus docs if generated).

## Key File Locations

**Entry Points:**
- `electron/main.ts`: Electron main-process entry (compiled to `dist-electron/main.js`, referenced by `package.json:5`).
- `electron/preload.ts`: Isolated preload bridge (compiled to `dist-electron/preload.js`, referenced by `electron/main.ts:792`).
- `index.html`: Renderer HTML document loaded by Vite dev server or `dist/index.html`.
- `src/main.tsx`: React DOM root mount and global CSS import.
- `src/App.tsx`: Top-level layout shell, theme synchronization, startup data loads, and `ViewType` switch router.

**Configuration:**
- `package.json`: Project metadata, npm scripts (`dev`, `build`, `preview`, `start`), dependencies, and `electron-builder` Windows NSIS configuration (`directories.output: "release"`).
- `vite.config.ts`: Configures React plugin, dual `vite-plugin-electron` entries (`electron/main.ts`, `electron/preload.ts` outputting to `dist-electron`), `vite-plugin-electron-renderer`, and `@` → `./src` alias.
- `tsconfig.json`: Strict TypeScript configuration (`noEmit: true`, `noUnusedLocals: false`, `noUnusedParameters: false`) covering `src` and `electron`.
- `tsconfig.node.json`: Composite TS config scoped to `vite.config.ts`.
- `tailwind.config.js`: Dark mode (`'class'`), semantic and `sp.*` color variable mappings, font families, spacing scale, and `tailwindcss-animate`.
- `postcss.config.js`: Tailwind CSS + Autoprefixer plugin setup.
- `.gitignore`: Git ignore patterns covering generated builds, `node_modules`, logs, and IDE files.
- `app.json` *(untracked)* / `eas.json` *(staged add)*: Expo/EAS Android configuration stubs with no corresponding React Native source directory in the repo.

**Core Logic:**
- `electron/main.ts`: `JsonDB` persistence engine, `scanDirectory` / `flattenNodes`, `setupIPC` (34 handlers), `queueFfprobe` duration scanner, `startReminderChecker` scheduler.
- `src/stores/appStore.ts`: `useAppStore` Zustand state, IPC orchestration, `viewHistory` navigation, player lifecycle.
- `src/types/index.ts`: `ElectronAPI` interface and all data/UI TypeScript models.
- `src/utils/helpers.ts`: `formatDuration`, `formatDurationHuman`, `calcProgress`, `getDisplayName`, `formatDate`, plus unused `buildTree` and `getFileExt`.
- `src/components/VideoPlayer.tsx`: Full custom HTML5 video playback, shortcut handling, autosave loop, completion modal, and PDF split/popup layout engine.
- `src/components/StandalonePdfViewer.tsx`: Standalone PDF reader with companion video dropdowns and draggable `VideoPopup`.
- `src/components/CourseDetail.tsx`: Hierarchical folder browser with breadcrumbs and inline renaming.
- `src/components/RoutineManager.tsx`: Routine creation wizard and live schedule status buckets.

**Build Artifacts:**
- `dist/index.html` and `dist/assets/`: Compiled renderer bundle generated by `vite build` (gitignored, packaged into app by `package.json` `build.files`).
- `dist-electron/main.js` and `dist-electron/preload.js`: Compiled Electron main/preload bundles generated by `vite-plugin-electron` (gitignored, packaged into app by `package.json` `build.files`).
- `release/Study Planner Setup 1.0.0.exe`, `release/Study Planner Setup 1.0.0.exe.blockmap`, `release/win-unpacked/`, `release/builder-debug.yml`: Windows x64 NSIS installer artifacts generated by `electron-builder` (gitignored).

**Uncommitted Working-Tree Changes (at analysis time):**
- Modified: `electron/main.ts` (adds `app:reset` IPC handler), `electron/preload.ts` (exposes `resetApp`), `src/types/index.ts` (declares `ElectronAPI.resetApp`), `src/components/Settings.tsx` (adds Danger Zone factory reset button).
- Staged add: `eas.json` (Expo EAS config).
- Untracked: `app.json` (Expo Android app metadata).

**Testing:**
- Not detected — no test runner config, no `*.test.*` / `*.spec.*` files, and no test script in `package.json`.

## Naming Conventions

**Files:**
- React components / views: PascalCase `.tsx` — e.g., `src/components/CourseDetail.tsx`, `src/components/StandalonePdfViewer.tsx`, `src/components/ui/Select.tsx`.
- Stores, types, utilities, Electron entry files: camelCase `.ts` — e.g., `src/stores/appStore.ts`, `src/utils/helpers.ts`, `src/utils/tw.ts`, `electron/main.ts`, `electron/preload.ts`.
- Config files: lowercase kebab/dot-delimited `.js`/`.ts`/`.json` — e.g., `vite.config.ts`, `tailwind.config.js`, `tsconfig.node.json`.
- Generated GSD docs: UPPERCASE `.md` — e.g., `.planning/codebase/ARCHITECTURE.md`, `.planning/codebase/STRUCTURE.md`.

**Directories:**
- Lowercase single words across source and tooling — `electron/`, `src/components/`, `src/components/ui/`, `src/stores/`, `src/types/`, `src/utils/`, `build/`, `release/`.

**IPC Channels & Methods:**
- Main-process channels use `domain:camelCaseAction` — e.g., `course:getAll`, `course:scanDurations`, `video:updateProgress`, `routine:getTodayTasks`, `window:toggleFullscreen`, `app:reset`.
- Preload bridge and `ElectronAPI` methods use verb-first camelCase — e.g., `getAllCourses`, `scanDurations`, `updateVideoProgress`, `getTodayTasks`, `toggleFullscreen`, `resetApp`.

**Database & Model Fields:**
- Persisted JSON records and `src/types/index.ts` models use `snake_case` (e.g., `folder_path`, `custom_title`, `duration_seconds`, `is_completed`, `remind_at`, `watch_percent`), while IPC input arguments, UI props, and computed stats (`CourseStats`, `DashboardStats`) use `camelCase` (e.g., `totalDuration`, `unscannedVideos`, `remindAt`).

**CSS & Theme Classes:**
- Semantic Tailwind tokens (`bg-background-primary`, `text-text-primary`, `bg-accent-main`) coexist with legacy Study Planner aliases (`bg-sp-surface`, `border-sp-border`, `text-sp-text-secondary`, `bg-sp-success`).
- Theme root classes follow `.dark`, `.theme-{accent}`, and `.text-theme-{accent}` in `src/index.css`.

## Where to Add New Code

**New Feature / Top-Level View:**
- View component: `src/components/<FeatureName>.tsx` (export default function).
- Route union: Add the view string to `ViewType` in `src/types/index.ts:129`.
- Navigation & shell wiring: Add a `case` in `renderView()` in `src/App.tsx:46-67`, and add a sidebar item in `navItems` inside `src/components/Sidebar.tsx:9-15` (if top-level).
- Sidebar/titlebar visibility: If full-viewport (like media players), update `sidebarVisible` checks in `src/stores/appStore.ts:76,339` and titlebar drag-region exclusion in `src/App.tsx:72`.

**New Reusable Component or UI Primitive:**
- Generic domain-free primitive (buttons, dialogs, inputs, selects): `src/components/ui/<ComponentName>.tsx` (use `cn()` from `src/utils/tw.ts`).
- Study-Planner-specific shared widget: `src/components/<ComponentName>.tsx` (following `EditableTitle.tsx` and `PdfViewer.tsx`).

**New IPC Handler (End-to-End):**
1. Add persistence method (if stateful) to `JsonDB` in `electron/main.ts` and register `ipcMain.handle('<domain>:<action>', ...)` inside `setupIPC()` (`electron/main.ts:397-690`).
2. Expose the matching method on `contextBridge.exposeInMainWorld('electronAPI', { ... })` in `electron/preload.ts`.
3. Add the method signature and any new request/response interfaces to `ElectronAPI` and model sections in `src/types/index.ts`.
4. Wrap the IPC call inside an action in `src/stores/appStore.ts` rather than calling `window.electronAPI` directly from UI components.

**New Client State / Store Slice:**
- Extend `AppState` and `useAppStore` in `src/stores/appStore.ts` (note: keep types imported from `src/types/index.ts` instead of `any`).
- If persisted across restarts, store either in `study-planner-data.json` (add collection + `nextId` migration guard in `JsonDB.load()` at `electron/main.ts:78-79`) or `settings.json` (extend `AppSettings` in `src/types/index.ts:157-161` and `settings` defaults in `src/stores/appStore.ts:306`).

**New Shared Utility or Custom Hook:**
- Pure formatting/calculation/path helpers: `src/utils/helpers.ts` (or a new file in `src/utils/`).
- Reusable React hooks (e.g., extracted keyboard shortcuts, drag/resize handlers from `VideoPlayer.tsx` and `StandalonePdfViewer.tsx`): `src/hooks/use<Name>.ts` (directory already exists, currently empty).

**Tests (when added):**
- Co-locate unit tests alongside source (`src/utils/helpers.test.ts`, `src/stores/appStore.test.ts`) or create a `tests/` directory, and add a `test` script in `package.json`.

**Static Assets:**
- Packaged app icons: `build/` (`icon.ico`, `icon.png`).
- Renderer-bundled images/fonts: `src/assets/` (directory already exists, currently empty).

## Special Directories

**`build/`:**
- Purpose: Windows installer and `BrowserWindow` icon assets.
- Generated: No
- Committed: Yes

**`dist/`:**
- Purpose: Vite-built renderer output (`index.html`, `assets/`), packaged into the Electron app via `package.json` `build.files`.
- Generated: Yes (`npm run build` / `vite build`)
- Committed: No (listed in `.gitignore`)

**`dist-electron/`:**
- Purpose: Compiled Electron `main.js` and `preload.js` produced by `vite-plugin-electron`, referenced as app entry in `package.json:5`.
- Generated: Yes (`vite` dev and `vite build`)
- Committed: No (listed in `.gitignore`)

**`release/`:**
- Purpose: Windows x64 NSIS installer, blockmap, unpacked app bundle (`win-unpacked/`), and `builder-debug.yml`.
- Generated: Yes (`electron-builder` via `npm run build`)
- Committed: No (listed in `.gitignore`)

**`.planning/codebase/`:**
- Purpose: GSD codebase analysis reference documents consumed by planning/execution workflows.
- Generated: Yes (by codebase mapper agents)
- Committed: Managed by orchestrator

**`src/assets/` and `src/hooks/`:**
- Purpose: Placeholder directories reserved for renderer static assets and custom React hooks (both currently empty).
- Generated: No
- Committed: Empty directories (not tracked by git unless populated)

---

*Structure analysis: 2026-12-27*
