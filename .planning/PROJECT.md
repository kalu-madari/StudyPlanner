# Study Planner

## What This Is

Study Planner is an offline-first Windows desktop application (Electron 33, React 18, TypeScript, Zustand, Tailwind CSS) for managing local study course folders containing lecture videos and companion PDFs. It lets a single user track video progress, view PDFs standalone or side-by-side/popup alongside lectures, schedule reminders with OS notifications, and organize daily study routines without any cloud backend.

With **v1.1 (Offline Embedded PDF Viewer)** shipped, all PDF viewing across Standalone, Split-Screen, and Floating Popup modes runs through a single fully offline, virtualized `react-pdf` / `pdfjs-dist@4.8.69` engine with edge-to-edge white rendering, focus-independent smooth `ArrowUp`/`ArrowDown` scrolling, compact reading controls (zoom, fit, page jump), and native Chromium 130 `CSS.highlights` `Ctrl+F` search.

## Core Value

Pressing Up/Down arrow keys reliably and smoothly scrolls the active PDF anywhere a PDF is open (standalone, split, or popup) without requiring focus inside the PDF pane or accidentally hijacking video volume.

## Requirements

### Validated

- ✓ Local course folder import, recursive video/PDF indexing, rescanning with preserved progress/custom titles, and deletion — existing
- ✓ Background `ffprobe` video duration scanning (concurrency limit 4) with graceful fallback to video metadata on playback — existing
- ✓ Custom HTML5 `<video>` player with 5-second progress autosave, completion detection (≥ 98%), playlist next/prev navigation, and keyboard shortcuts — existing
- ✓ Companion PDF split-screen (`custom` horizontal/vertical) and popup views inside `VideoPlayer`, plus standalone PDF viewer with draggable/resizable floating `VideoPopup` — existing
- ✓ One-time and recurring reminders (`hourly`/`daily`/`weekly`) with 30-second main-process polling and native OS notifications — existing
- ✓ Daily study routine manager with cascading folder target selection, watch/notes time split, and ongoing/upcoming/overdue buckets — existing
- ✓ Dashboard statistics, recent watched videos (resume playback), and recent PDFs — existing
- ✓ Light/dark/system theme and 8 background + 8 text accent themes persisted in `userData/settings.json` — existing
- ✓ Windows x64 NSIS packaging via `electron-builder` — existing
- ✓ Shared offline `react-pdf` / `pdfjs-dist@4.8.69` PDF engine replacing Chromium `<iframe>` across Standalone, Split, and Popup (zero CDN, real Web Worker, `cmaps/` + `standard_fonts/`, safe `file:///` encoding, error boundary) — v1.1 (`PDFE-01..06`)
- ✓ Virtualized large-PDF rendering with edge-to-edge white pages (`PAGE_GAP=0`, `HORIZONTAL_PADDING=0`, `Math.floor`, `dpr <= 2`) and text selection + `Ctrl+C` copy in all 3 modes — v1.1 (`PDFE-05`, `PDFE-07`)
- ✓ Focus-independent smooth continuous `ArrowUp`/`ArrowDown` scrolling (tap + hold + decay), `PageUp`/`PageDown`/`Home`/`End`, and full stop/takeover conditions — v1.1 (`KNAV-01..03`)
- ✓ Conflict-free `Shift+Arrow` video volume + unmute sync when visible PDF is open, `[` / `]` `±0.25x` playback speed shortcuts, input/modifier guards, `Ctrl+F` fullscreen fix, bare `Space` unbound without `VideoPopup`, video-switch save/reset fixes, minimized popup scroll persistence, fullscreen preservation, and blank-screen-free Back navigation — v1.1 (`KNAV-04..07`)
- ✓ Compact `36px` / `300px`-ready `PdfToolbar` with zoom (`25%–400%`, presets, PDF-only `Ctrl+=`/`-`/`0`), Fit Width / Fit Page defaults + override lock, `useLayoutEffect` focal scroll anchoring, midline page sync + select-on-focus jump input, `100ms` debounced `ResizeObserver`, `scrollbarGutter: 'stable'`, and clamped explicit corner popup resize handle — v1.1 (`VIEW-01..05`)
- ✓ Native Chromium 130 `CSS.highlights` in-PDF `Ctrl+F` text search (`pdfSearch.ts`, `PdfSearchBar.tsx`, `24px` toolbar button): literal batched cancellable `indexOf`, wrap-around navigation, two-phase unmounted-page auto-scroll, zero ghost text, selection preservation, and 5-layer `Escape` stack — v1.1 (`SRCH-01..05`)

### Active

*(None currently — start the next milestone with `/gsd-new-milestone`.)*

### Next Milestone Goals (Candidate v2 Backlog)

Tracked in `.planning/milestones/v1.1-phases/04-in-pdf-text-search-packaged-windows-offline-verification/04-V2-HANDOFF.md` and `.planning/milestones/v1.1-REQUIREMENTS.md`:
- `SEC-01`: Custom privileged `sp-media://` protocol with HTTP `206` range streaming and restoring `webSecurity: true` (after committing pre-existing Factory Reset edits)
- `SEC-02`: `will-navigate` / `setWindowOpenHandler` guards enabling clickable `AnnotationLayer` links and Document Outline / TOC drawer
- `SEC-03`: Explicit `window:setFullscreen(enabled)` IPC, `tsconfig.node.json` `TS6310` fix, and excluding unused native `canvas` binaries from installer output
- `POL-01..05`: Per-PDF reading state persistence, `Ctrl+Wheel` zoom, `VideoPopup` `Shift+Arrow` volume parity, soft-hyphen (`\u00AD`) normalization, and match-case / whole-word search toggles

### Out of Scope

- Uncommitted Factory Reset changes (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`) — unrelated working-tree changes explicitly kept untouched in v1.1
- Uncommitted Expo/EAS config stubs (`app.json`, `eas.json`) — unrelated mobile stubs with no mobile codebase
- PDF annotations, highlighting, drawing, or editing/exporting — not needed for reading/study playback
- Remote/CDN `pdfjs-dist` worker or font loading — violates Study Planner's offline-first desktop requirement
- Broad refactoring of unrelated modules (`RoutineManager`, `ReminderArea`, `JsonDB`, `Dashboard`) — outside PDF viewer scope

## Context

- **Current state:** Shipped **v1.1 Offline Embedded PDF Viewer** (`2026-12-27`), `6,947` LOC in `src/` (`.ts`/`.tsx`/`.css`), verified offline in packaged `release/win-unpacked/Study Planner.exe` (Airplane Mode).
- **Codebase map:** `.planning/codebase/` (baseline commit `86a6f96`).
- **Pre-existing working-tree files left untouched:** `eas.json` (` A`), `electron/main.ts`, `electron/preload.ts`, `src/components/Settings.tsx`, `src/types/index.ts`, `app.json` (`??`).
- **Known tooling notes:** No automated test runner is installed; `tsconfig.node.json` has pre-existing `TS6310` (`composite: true` + `noEmit: true`), `src/components/ReminderArea.tsx:155` and `src/stores/appStore.ts` `loadSettings` carry pre-existing `TS2322` errors; direct `npm install` on Node 26 / npm 11 hung extracting `pdfjs-dist@4.8.69` (use `npm pack` + `tar -xzf` + `npm install --package-lock-only` if reinstalling).

## Constraints

- **Tech stack**: Electron `33.4.11` (Chromium `130.0.6723.191`), React `18.3.1`, TypeScript `5.9.3`, Zustand `5.0.15`, Tailwind `3.4.19`, `react-pdf` `9.2.1`, pinned `pdfjs-dist` `4.8.69`
- **Offline-first packaging**: Zero CDN URLs; worker, `cmaps/`, and `standard_fonts/` bundled locally in `dist/` and packaged into `release/`
- **Platform**: Windows x64 desktop app
- **Repo hygiene**: Never overwrite, revert, or stage unrelated pre-existing uncommitted files (`eas.json`, `app.json`, and Factory Reset edits)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Pin `pdfjs-dist` exact `4.8.69` matching `react-pdf@9.2.1` | Eliminates dual-version worker mismatch crash | ✓ Good (v1.1) |
| Bundle worker + `cmaps/` (169) + `standard_fonts/` (16) via Vite `base: './'` + zero-dep `copyPdfjsAssetsPlugin` | Fully offline inside `app.asar` under `file://` | ✓ Good (v1.1) |
| Shared `PdfCanvasViewer` with zero-dep `pdfVirtualizer.ts` (`Math.floor`, `dpr <= 2`, `±2` overscan) | Single source of truth across Standalone, Split, and Popup without extra deps | ✓ Good (v1.1) |
| Edge-to-edge white rendering (`PAGE_GAP=0`, `HORIZONTAL_PADDING=0`, `bg-white`, `scrollbarGutter: 'stable'`) | Matches user reading preference with zero grey page borders or scrollbar wobble | ✓ Good (v1.1) |
| Centralized `useLatestRef` `document` routers (`ArrowUp`/`ArrowDown` scroll PDF, `Shift+Arrow` volume + unmute, `[`/`]` `±0.25x` speed) | Eliminates focus traps, stale closures, and volume conflicts | ✓ Good (v1.1) |
| Keep minimized popup `<PdfViewer />` mounted with `display: none` + `wasHiddenRef` / `lastScrollTopRef` restore | Instant restore onto exact scroll position with zero PDF reload | ✓ Good (v1.1) |
| Suppress Electron `33.4.11` zoom accelerators in renderer `keydown` (`e.preventDefault()`) | Assumption A1 confirmed PDF-only zoom with zero `electron/main.ts` changes | ✓ Good (v1.1) |
| Use Chromium 130 `CSS.highlights` API (`::highlight()` omitting `color`, `Symbol`-keyed registry) instead of `customTextRenderer` | Zero `innerHTML`/XSS, zero text-layer teardown, full selection preservation, native cross-span & `Range.getBoundingClientRect()` centering | ✓ Good (v1.1) |
| Leave unrelated working-tree changes out of scope | Avoids mixing Factory Reset / Expo stub work with the PDF viewer milestone | ✓ Good (v1.1) |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-27 after v1.1 milestone*
