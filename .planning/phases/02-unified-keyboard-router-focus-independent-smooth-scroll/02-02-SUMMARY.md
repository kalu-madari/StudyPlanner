---
phase: 02-unified-keyboard-router-focus-independent-smooth-scroll
plan: 02
subsystem: keyboard-router-and-navigation
tags: [keyboard, smooth-scroll, video-player, pdf-viewer, fullscreen, history]
requires:
  - 02-01
provides:
  - "Centralized useLatestRef document keydown/keyup routers in VideoPlayer and StandalonePdfViewer"
  - "Conflict-free Shift+Arrow volume + unmute sync when visible PDF is active"
  - "[ / ] playback speed shortcuts (±0.25x, clamped [0.5, 2.0]) synced across video switches"
  - "saveIntervalRef + switchToVideo flush + per-video reset preserving user playback preferences"
  - "Minimized popup PDF scroll-position preservation without unmounting"
  - "ensureFullscreen() preservation and null-safe viewHistory/goBack() navigation"
affects:
  - phase-03-reading-controls-toolbar
  - phase-04-search-and-packaged-verification
key-files:
  modified:
    - src/components/VideoPlayer.tsx
    - src/components/StandalonePdfViewer.tsx
    - src/components/pdf/PdfCanvasViewer.tsx
    - src/stores/appStore.ts
completed: 2026-12-27
status: complete
---

# Phase 02 Plan 02: Centralized Keyboard Routers, Playback Shortcuts & Navigation Safety

## Summary

Replaced fragmented/stale keyboard listeners across `VideoPlayer.tsx` and `StandalonePdfViewer.tsx` with centralized `useLatestRef`-backed `document` `keydown`/`keyup` routers connected to Wave 1's imperative handles, added conflict-free `Shift+Arrow` volume + unmute sync and `[` / `]` `±0.25x` playback speed shortcuts, fixed auto-save and video-switch state leakage, preserved minimized popup PDF scroll position across restore, hardened fullscreen preservation and `viewHistory`/`goBack()` safety in `appStore.ts`, rebuilt `release/win-unpacked/Study Planner.exe`, and passed the user's 8-point packaged smoke test.

## Commits

- `e3588fb` — `feat(02-02): centralize VideoPlayer keyboard router, speed shortcuts, and video-switch fixes` (`src/components/VideoPlayer.tsx`)
- `7ef1710` — `feat(02-02): centralize StandalonePdfViewer keyboard router and harden appStore navigation` (`src/components/StandalonePdfViewer.tsx`, `src/stores/appStore.ts`)
- `f5580f0` — `fix(02-02): preserve minimized popup PDF scroll position across restore` (`src/components/pdf/PdfCanvasViewer.tsx`, `src/components/VideoPlayer.tsx`)

## Verification Evidence

- **Scoped strict `tsc --noEmit` (all 9 Phase 2 files):** **PASS** (0 new errors; only pre-existing `loadSettings` `TS2322` shifted to `src/stores/appStore.ts(316,24)`).
- **Legacy removal `git grep -F` checks:** **PASS** (0 matches for `closest('.pdf-viewer-container')` in `VideoPlayer.tsx`, `window.addEventListener('keydown'` in `StandalonePdfViewer.tsx`, and `const getBaseName` in both files).
- **Builds:** `npx vite build` exited 0 (`dist/assets/pdf.worker.min-GB3t0DcA.mjs` preserved); `npx electron-builder --dir` exited 0 and updated `release/win-unpacked/Study Planner.exe` (`188,826,112` bytes, `27-12-2026 15:19:09`).
- **Packaged Windows human smoke test (`Task 3`):** **approved** — all 8 checks passed (focus-independent smooth scroll/hold/decay/`Alt+Tab`/wheel/scrollbar/`PageUp`/`PageDown`/`Home`/`End`, `Shift+Arrow` volume + unmute, minimized popup filename + exact scroll-position restore, `[` / `]` `±0.25x` speed clamped `[0.5, 2.0]`, `Ctrl+F` fullscreen fix, `VideoPopup` input guards & bare `Space` unbound without `VideoPopup`, fullscreen preservation & icon sync, video-switch save/reset, and blank-screen-free Back navigation).
- **Repo hygiene:** `package.json` / `package-lock.json` untouched; pre-existing uncommitted files (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`) untouched and unstaged.

## Carry-Forwards to Next Phases

- **Phase 3 (`VIEW-01..VIEW-05`):** Compact reading controls toolbar (zoom, fit width/page, page indicator + jump input), focal scroll anchoring, and visual polish to remove/reduce the dark `#323639` margin around white PDF pages.
- **Phase 4 (`SRCH-01..SRCH-05` + `PDFE-07`):** Wire `PdfCanvasViewerHandle.openSearch()`/`closeSearch()`/`isSearchOpen()` stubs to the real `Ctrl+F` find bar (gated on `!showCompletionModal`), and verify text selection + `Ctrl+C` on a text-based PDF.
