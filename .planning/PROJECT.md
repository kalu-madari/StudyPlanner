# Study Planner

## What This Is

Study Planner is an offline-first Windows desktop application (Electron 33, React 18, TypeScript, Zustand, Tailwind CSS) for managing local study course folders containing lecture videos and companion PDFs. It lets a single user track video progress, view PDFs standalone or side-by-side/popup alongside lectures, schedule reminders with OS notifications, and organize daily study routines without any cloud backend.

This milestone replaces the native Chromium `<iframe src="file:///...">` PDF rendering in both the standalone PDF viewer and the video-companion split/popup PDF viewer with the already-installed `react-pdf` / `pdfjs-dist` engine so users can smoothly scroll PDF pages with Up/Down arrow keys without clicking inside the PDF first, while retaining essential reading controls (text selection, zoom/fit, page indicator/jump, and `Ctrl+F` search).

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

### Active

- [ ] Replace Chromium `<iframe>` PDF rendering in both `src/components/PdfViewer.tsx` (split/popup beside video) and `src/components/StandalonePdfViewer.tsx` with a shared `react-pdf` / `pdfjs-dist` renderer bundled fully offline (local worker asset, no CDN)
- [ ] Smooth continuous vertical scrolling on `ArrowUp`/`ArrowDown` whenever a PDF is open — regardless of whether the PDF pane, video pane, or toolbar holds focus
- [ ] Faster continuous scrolling while holding `ArrowUp`/`ArrowDown`, plus `PageUp`, `PageDown`, `Home`, and `End` navigation
- [ ] Keyboard conflict resolution in `VideoPlayer`: when a PDF is open, `ArrowUp`/`ArrowDown` scroll the PDF and `Shift+ArrowUp`/`Shift+ArrowDown` adjust video volume; when no PDF is open, plain `ArrowUp`/`ArrowDown` continue adjusting video volume
- [ ] Avoid swallowing arrow keys when the user is typing inside text inputs (e.g., page-jump input or search box)
- [ ] Text selection and copy support inside rendered PDF pages (text layer enabled)
- [ ] Zoom in/out controls and Fit Width / Fit Page modes (preserving/replacing current `#view=Fit` and `#view=FitH` behavior by layout direction)
- [ ] Current page indicator and editable jump-to-page input (e.g., `3 / 42`) synced with scroll position
- [ ] In-PDF text search (`Ctrl+F`) with match count, next/previous match navigation, and visual highlighting
- [ ] Preserve existing split/popup/standalone viewer workflows (layout switching, resizing, drag header, minimize/close, folder video/PDF selectors, fullscreen toggle, and `VideoPopup` mini-player)

### Out of Scope

- Uncommitted Factory Reset changes (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`) — unrelated working-tree changes explicitly left untouched
- Uncommitted Expo/EAS config stubs (`app.json`, `eas.json`) — unrelated mobile stubs with no mobile codebase
- PDF annotations, highlighting, drawing, or editing/exporting — not needed for smooth reading and study playback
- Remote/CDN `pdfjs-dist` worker or font loading — violates Study Planner's offline-first desktop requirement and breaks offline Windows installs
- Broad refactoring of unrelated modules (`RoutineManager`, `ReminderArea`, `JsonDB`, `Dashboard`) — keep scope focused on PDF rendering and associated keyboard interaction

## Context

- **Codebase map:** `.planning/codebase/` (7 documents mapped at baseline commit `86a6f96` on `2026-12-27`).
- **Existing unused dependencies:** `package.json` already declares `pdfjs-dist` `4.10.38` and `react-pdf` `9.2.1` (locked in `package-lock.json`), currently unused because both viewers embed `<iframe src="file:///...">`.
- **Why `<iframe>` failed:** Chromium's built-in PDF viewer runs inside an isolated plugin frame; parent React keydown handlers cannot smoothly scroll it, focus leaves the iframe when interacting with controls/video, and `src/components/VideoPlayer.tsx:356-360` intercepts `ArrowUp`/`ArrowDown` for video volume.
- **Standalone PDF viewer note:** `src/components/StandalonePdfViewer.tsx` currently lacks any arrow-key handling and loads PDFs via `window.electronAPI.getPdfUrl(fileEntry.file_path)` (`file:///` URL). Both viewers must handle local file loading cleanly under Vite dev server (`http://localhost:5173`) and packaged `dist/index.html` (`electron-builder` NSIS build on Windows x64), paying attention to `file:///` fetching, CORS, `webSecurity: false`, worker bundling, and `cMap`/standard font assets if needed.
- **Other relevant bugs noted during mapping:** `openVideo`/`openPdf` use `toggleFullscreen()` (risking unintended fullscreen exit when switching between `StandalonePdfViewer` and `VideoPlayer` split view), and `VideoPlayer.tsx`'s `handleKeyDown` has an incomplete dependency array (`useCallback` omits several callbacks/flags). Address only what directly affects the PDF viewer and keyboard scrolling workflow.
- **Testing gap:** No test runner currently exists in the repository; `npx tsc --noEmit` and `vite build` / `electron-builder` are the current verification commands.

## Constraints

- **Tech stack**: Use existing `react-pdf` (`9.2.1`) and `pdfjs-dist` (`4.10.38`) already declared in `package.json` — avoid unnecessary new PDF engines
- **Offline-first packaging**: `pdfjs-dist` worker (and any required CSS/assets) must be bundled locally by Vite into `dist/` and work inside the packaged Windows `electron-builder` app with zero internet/CDN dependency
- **Platform**: Windows x64 Electron `33.4.11` desktop app (Chromium + Node.js)
- **Performance**: Smooth scrolling and responsive playback on large study PDFs (e.g., slide decks/textbooks with 100+ pages) alongside concurrent HTML5 video decoding
- **Repo hygiene**: Do not overwrite, revert, or stage unrelated pre-existing uncommitted files (`eas.json`, `app.json`, and Factory Reset edits in `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`)

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Replace Chromium `<iframe>` PDF viewer with `react-pdf` / `pdfjs-dist` | Already installed in `package.json`; eliminates plugin iframe focus isolation and enables reliable focus-independent smooth scrolling, text layer, zoom/fit, page jump, and search | — Pending |
| Apply changes to both `PdfViewer.tsx` and `StandalonePdfViewer.tsx` via a shared core viewer component | Consistent reading experience and single source of truth for scroll, zoom, page jump, and search behavior across standalone, split, and popup views | — Pending |
| `ArrowUp`/`ArrowDown` always scroll PDF whenever a PDF is open; volume moves to `Shift+ArrowUp`/`Shift+ArrowDown` (plain `ArrowUp`/`ArrowDown` remain volume when no PDF is open) | Eliminates volume vs scroll conflicts in split/popup mode while keeping existing muscle memory in video-only mode | — Pending |
| Smooth continuous step on tap + accelerated continuous scroll on key hold + `PageUp`/`PageDown`/`Home`/`End` | Matches user reading preference for both fine line scrolling and rapid page navigation | — Pending |
| Include text selection, zoom/fit, page indicator/jump, and `Ctrl+F` search | Replaces the essential capabilities lost when moving off Chromium's built-in PDF toolbar | — Pending |
| Leave unrelated working-tree changes out of scope | Avoids mixing Factory Reset / Expo stub work with the PDF viewer milestone | — Pending |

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
*Last updated: 2026-12-27 after initialization*
