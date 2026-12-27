---
last_mapped_commit: 86a6f961401bc869fe8ce281291e494bb390f120
last_mapped_at: 2026-12-27
---
<!-- refreshed: 2026-12-27 -->
# Technology Stack

**Analysis Date:** 2026-12-27

## Languages

**Primary:**
- TypeScript `5.9.3` (range `^5.7.3` in `package.json`) - Renderer UI (`src/**/*.ts`, `src/**/*.tsx`), Zustand state (`src/stores/appStore.ts`), shared types (`src/types/index.ts`), Electron main process (`electron/main.ts`), preload bridge (`electron/preload.ts`), and Vite config (`vite.config.ts`)

**Secondary:**
- CSS (Tailwind CSS v3 directives + CSS custom properties) - Global styling, theme tokens, scrollbar rules, and animations in `src/index.css`
- HTML5 - Single-page renderer shell in `index.html`
- JavaScript (ES module syntax in config files) - PostCSS (`postcss.config.js`) and Tailwind (`tailwind.config.js`) configuration
- JSON - Package manifest (`package.json`), lockfile (`package-lock.json`), TypeScript configs (`tsconfig.json`, `tsconfig.node.json`), and working-tree Expo/EAS configs (`app.json`, `eas.json`)

## Runtime

**Environment:**
- Electron `33.4.11` (Chromium + Node.js desktop runtime; `package.json` `"main": "dist-electron/main.js"`)
- Node.js `v26.13.1` (verified on development host; Electron `33.4.11` package declares `"engines": { "node": ">= 12.20.55" }`)
- Operating System target: Windows x64 (`package.json` `build.win`)
- External CLI runtime: `ffprobe` (FFmpeg `9.1-essentials_build-www.gyan.dev` present on development host `PATH`; invoked via `child_process.execFile` in `electron/main.ts` — not bundled inside the app package)

**Package Manager:**
- npm `11.20.0` (verified on development host)
- Lockfile: `package-lock.json` present (`lockfileVersion: 3`, 659 locked packages)
- Module format note: `package.json` omits `"type": "module"` (CommonJS default for Node), while `tsconfig.json` uses `"module": "ESNext"` with `"moduleResolution": "bundler"`, and `postcss.config.js` / `tailwind.config.js` use `export default` (with `require("tailwindcss-animate")` inside `tailwind.config.js`)

## Frameworks

**Core:**
- Electron `33.4.11` - Desktop shell, window lifecycle, native dialogs, native OS notifications, shell integration, and IPC (`electron/main.ts`, `electron/preload.ts`)
- React `18.3.1` & React DOM `18.3.1` - Renderer UI mounted at `#root` in `src/main.tsx`
- Zustand `5.0.15` (range `^5.0.3`) - Single global renderer store in `src/stores/appStore.ts`
- Tailwind CSS `3.4.19` (range `^3.4.17`) - Utility-first styling with CSS variable color tokens and `darkMode: 'class'` (`tailwind.config.js`, `src/index.css`)

**Testing:**
- Not detected — no test runner (`vitest.config.*`, `jest.config.*`), test scripts, or `*.test.*`/`*.spec.*` files exist in the repository

**Build/Dev:**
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

**Critical (Runtime — declared in `package.json` `dependencies`):**
- `react` `18.3.1` (`^18.3.1`) - Component model and hooks across `src/App.tsx` and `src/components/*.tsx`
- `react-dom` `18.3.1` (`^18.3.1`) - DOM mounting in `src/main.tsx`
- `zustand` `5.0.15` (`^5.0.3`) - Centralized app state, navigation history, course/routine/reminder/settings actions in `src/stores/appStore.ts`
- `lucide-react` `0.468.0` (`^0.468.0`) - Icon library used across `src/components/*.tsx`
- `clsx` `2.1.1` (`^2.1.1`) - Conditional class-name helper wrapped by `cn()` in `src/utils/tw.ts`
- `tailwind-merge` `3.6.0` (`^3.6.0`) - Tailwind class conflict resolution wrapped by `cn()` in `src/utils/tw.ts` (consumed by `src/components/ui/Select.tsx`)
- `tailwindcss-animate` `1.0.7` (`^1.0.7`) - Loaded as Tailwind plugin in `tailwind.config.js` (provides utility classes such as `animate-in`, `fade-in`, `slide-in-from-bottom-2` used in `src/components/Settings.tsx`)

**Unused Declared Runtime Dependencies:**
- `pdfjs-dist` `4.10.38` (`^4.10.38`) - Declared in `package.json`, locked in `package-lock.json`, NOT imported anywhere in `src/` or `electron/`
- `react-pdf` `9.2.1` (`^9.2.1`) - Declared in `package.json`, locked in `package-lock.json`, NOT imported anywhere in `src/` or `electron/`
  - Both `src/components/PdfViewer.tsx` and `src/components/StandalonePdfViewer.tsx` render PDFs via native Chromium `<iframe src="file:///...">` rather than `react-pdf`/`pdfjs-dist`

**Infrastructure (Dev/Build — declared in `package.json` `devDependencies`):**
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

Defined in `package.json`:
```bash
npm run dev      # vite — starts Vite dev server on http://localhost:5173 and triggers vite-plugin-electron builds
npm run start    # concurrently "vite" "wait-on http://localhost:5173 && electron ." — dev server + Electron window
npm run build    # vite build && electron-builder — outputs dist/, dist-electron/, and release/Study Planner Setup 1.0.0.exe
npm run preview  # vite preview — previews built renderer dist/ without Electron IPC
```

**Observed Build Outputs (gitignored via `.gitignore`):**
- `dist/` - Built renderer bundle (`dist/index.html`, `dist/assets/index-BWufmS4f.js`, `dist/assets/index-CyIc52Kn.css`)
- `dist-electron/` - Built Electron bundles (`dist-electron/main.js`, `dist-electron/preload.js`)
- `release/` - Packaged Windows output (`release/Study Planner Setup 1.0.0.exe`, `release/Study Planner Setup 1.0.0.exe.blockmap`, `release/builder-debug.yml`, `release/win-unpacked/`)

## Configuration

**Environment:**
- No `.env`, `.env.*`, or secret config files exist in the repository
- Runtime environment switch: `electron/main.ts` checks `process.env.VITE_DEV_SERVER_URL` to load the Vite dev server URL instead of `dist/index.html`

**Build & Bundler Configuration:**
- `vite.config.ts` - Configures `@vitejs/plugin-react`, `vite-plugin-electron` (two entries: `electron/main.ts` and `electron/preload.ts` outputting to `dist-electron` with `rollupOptions.external: ['electron']` and `args.reload()` on preload change), `vite-plugin-electron-renderer`, and path alias `@` → `./src`
- `package.json` (`build` section) - Inline `electron-builder` configuration (no separate `electron-builder.yml`):
  - `appId`: `"com.studyplanner.app"`
  - `productName`: `"Study Planner"`
  - `directories.output`: `"release"`
  - `files`: `["dist/**/*", "dist-electron/**/*"]`
  - `win`: NSIS installer (`x64`), `icon: "build/icon.ico"`, `requestedExecutionLevel: "asInvoker"`
  - `nsis`: interactive (`oneClick: false`), `allowToChangeInstallationDirectory: true`, desktop & Start Menu shortcuts named `"Study Planner"`, installer/uninstaller icons at `build/icon.ico`
- Build icons present in `build/`: `build/icon.ico` (79,082 bytes) and `build/icon.png` (219,814 bytes)

**TypeScript Configuration:**
- `tsconfig.json` - Covers `["src", "electron"]`, `"target": "ES2020"`, `"lib": ["ES2020", "DOM", "DOM.Iterable"]`, `"module": "ESNext"`, `"moduleResolution": "bundler"`, `"jsx": "react-jsx"`, `"strict": true`, `"noUnusedLocals": false`, `"noUnusedParameters": false`, `"noFallthroughCasesInSwitch": true`, `"noEmit": true`, `"allowImportingTsExtensions": true`, `"isolatedModules": true`, `"paths": { "@/*": ["src/*"] }`, references `tsconfig.node.json`
- `tsconfig.node.json` - Composite config covering `["vite.config.ts"]` with `"target": "ES2020"`, `"module": "ESNext"`, `"moduleResolution": "bundler"`, `"noEmit": true`

**Styling Configuration:**
- `tailwind.config.js` - `darkMode: 'class'`, content `["./index.html", "./src/**/*.{js,ts,jsx,tsx}"]`, maps semantic `background.*`, `text.*`, `accent.*`, and `sp.*` color tokens to CSS custom properties in `src/index.css`; declares font families `ui: ['Inter', 'system-ui', 'sans-serif']`, `editor: ['Merriweather', 'serif']`, `editorSans: ['Inter', 'sans-serif']` (no external webfonts loaded — relies on OS-installed fonts or fallbacks)
- `postcss.config.js` - Enables `tailwindcss` and `autoprefixer`
- `src/index.css` - Light/dark CSS variable sets (`:root`, `:root.dark`), 8 background accents (`theme-*`), and 8 text accents (`text-theme-*`) toggled on `document.documentElement` by `src/App.tsx`

**Working-Tree Config Files (Uncommitted — verify before assuming mobile/EAS support):**
- `eas.json` (` A` intent-to-add in `git status`) - Expo EAS Build/Submit config (`cli.version: ">= 24.0.0"`, `appVersionSource: "remote"`, build profiles `development`, `preview`, `production`, empty `submit.production`). Neither `expo`, `react-native`, nor `eas-cli` is installed in `package.json` or `package-lock.json`, and `eas` is not on host `PATH`.
- `app.json` (`??` untracked in `git status`) - Expo Android metadata stub (`expo.extra.eas.projectId`, `expo.android.package: "com.study.planner"`). Not referenced by Electron, Vite, or `src/`.
- Also modified in working tree (uncommitted): `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx` (adds `app:reset` / `resetApp` Factory Reset feature).

## Platform Requirements

**Development:**
- Windows (PowerShell 5.1+ / CMD) with Node.js and npm (`v26.13.1` / `11.20.0` on current host)
- `ffprobe` available in system `PATH` for automatic background video duration scanning (`electron/main.ts`)
- No database server, Docker, or cloud credentials required
- Run `npx tsc --noEmit` manually to type-check (no npm script defined in `package.json`)

**Production:**
- Target: Windows x64 desktop (NSIS installer `release/Study Planner Setup 1.0.0.exe`, `requestedExecutionLevel: "asInvoker"`)
- Optional host prerequisite: `ffprobe` in Windows `PATH` for pre-playback duration discovery; without it, `course:scanDurations` silently skips unprobeable files and durations populate only when videos play (`onLoadedMetadata` in `src/components/VideoPlayer.tsx`)
- Relies on Chromium's built-in HTML5 `<video>` codecs (`.mp4`, `.mkv`, `.avi`, `.webm`, `.mov`, `.wmv` scanned; actual playback depends on Chromium codec support) and Chromium's built-in PDF viewer inside `<iframe>`
- No mobile/Android build pipeline is wired into `package.json` despite untracked `app.json` and intent-to-add `eas.json`

---

*Stack analysis: 2026-12-27*
