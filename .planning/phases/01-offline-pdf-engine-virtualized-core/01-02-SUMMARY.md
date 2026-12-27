---
phase: 01-offline-pdf-engine-virtualized-core
plan: 02
subsystem: pdf-viewer
tags: [react-pdf, pdfjs-dist, electron, offline, virtualization]
requires:
  - 01-01
provides:
  - "iframe-free split/popup PdfViewer and StandalonePdfViewer shells"
  - "Verified offline Web Worker execution in release/win-unpacked/Study Planner.exe"
  - "Minimized popup restore/close fix and hidden collapsed volume slider thumb"
affects:
  - phase-02-unified-keyboard-router
  - phase-03-reading-controls-toolbar
  - phase-04-search-and-packaged-verification
key-files:
  modified:
    - src/components/PdfViewer.tsx
    - src/components/StandalonePdfViewer.tsx
    - src/components/pdf/PdfCanvasViewer.tsx
    - src/components/VideoPlayer.tsx
completed: 2026-12-27
status: complete
---

# Phase 01 Plan 02: Wire Shared PdfCanvasViewer & Verify Offline Packaged Worker

## Summary

Replaced all Chromium `<iframe src="file:///...">` PDF embeds with the shared virtualized `PdfCanvasViewer` across standalone, split-screen, and floating popup views, rebuilt the packaged Windows app, verified offline Web Worker execution with zero CDN requests, and fixed two UI bugs discovered during the user smoke test.

## Commits

- `eeb2da8` — `feat(01-02): replace PDF iframes with shared PdfCanvasViewer`
  - `src/components/PdfViewer.tsx`: removed `#view=Fit`/`#view=FitH` hash logic, replaced `<iframe>` with `<PdfCanvasViewer>`, added stale-URL reset and error fallback with Retry, added `min-h-0` scroll containment.
  - `src/components/StandalonePdfViewer.tsx`: replaced `if (!fileEntry || !pdfUrl) return null;` with top bar + loading/error state, replaced `<iframe>` with `<PdfCanvasViewer>`, added cancellation flag and Retry fallback.
- `08118f4` — `fix(01-02): remove PDF black page boundary, volume slider dot, and minimized popup drag bug`
  - `src/components/pdf/PdfCanvasViewer.tsx`, `src/components/PdfViewer.tsx`, `src/components/StandalonePdfViewer.tsx`: switched backdrop from `#1a1a1d` to neutral `#323639`, dropped `shadow-lg`, reduced gap/padding from `16`/`24` to `8`/`8`, added `leading-none`.
  - `src/components/VideoPlayer.tsx`: hid collapsed `<input type="range">` thumb with `opacity-0 pointer-events-none` until hovered (`group-hover/vol:*`); added `onMouseDown={(e) => e.stopPropagation()}` on Restore and Close buttons inside the minimized popup bar, reset `isPopupMinimized` on open/switch/close, and switched label to `getDisplayName(activePdf)`.

## Verification Evidence

- **No `<iframe>` remaining:** `git grep -n "<iframe" src/components/PdfViewer.tsx src/components/StandalonePdfViewer.tsx` returned 0 matches.
- **Offline `dist/` assets:**
  - `dist/cmaps/`: 169 files
  - `dist/standard_fonts/`: 16 files
  - `dist/assets/pdf.worker.min-GB3t0DcA.mjs`: 1,369,805 bytes
  - `dist/index.html`: relative `./assets/` paths only
- **Packaged build:** `npm run build` exited 0 (`release/win-unpacked/Study Planner.exe`, `release/Study Planner Setup 1.0.0.exe`). Rebuilt unpacked app cleanly after `08118f4` (`npx vite build` + `npx electron-builder --dir`, exit 0, 56s).
- **TypeScript check:** 0 errors across `src/components/pdf/*`, `src/components/PdfViewer.tsx`, `src/components/StandalonePdfViewer.tsx`, and `src/components/VideoPlayer.tsx` (pre-existing errors remain only in `tsconfig.node.json` `TS6310`, `src/components/ReminderArea.tsx:155`, and `src/stores/appStore.ts:310`).
- **Human smoke test (`release/win-unpacked/Study Planner.exe`, offline):**
  - DevTools Console & Network: **PASS** — user confirmed no issues (no `"Setting up fake worker."` warning, no version mismatch, no external CDN requests).
  - Volume slider stray blue dot: **PASS** (confirmed gone).
  - Minimized popup Restore/Close buttons: **PASS** (confirmed working).
  - Text selection / `Ctrl+C` (`PDFE-07`): **Code wired (`renderTextLayer={true}`, `select-text`), pending manual check on a text-based PDF** — user's test PDF was scanned/image-only. Carry forward to Phase 4 verification.

## Notes & Carry-Forwards

- **Visual polish carry-forward (Phase 3):** User noted the dark gray `#323639` margin surrounding white PDF pages (top/bottom/left/right) still reads as a dark boundary — plan to make pages fit edge-to-edge or use a lighter/theme-aware backdrop with thin hairline separators in Phase 3 reading view polish.
- **Feature expectations clarified:**
  - Focus-independent arrow scrolling + `Shift+Arrow` volume remap → **Phase 2** (`KNAV-01..07`). Also consider adding `±0.25x` playback speed shortcuts (`[` / `]`) per user question.
  - Current page, zoom, fit width/height toolbar buttons → **Phase 3** (`VIEW-01..05`).
- **Repo hygiene:** Pre-existing uncommitted files (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`) were never modified or staged.
