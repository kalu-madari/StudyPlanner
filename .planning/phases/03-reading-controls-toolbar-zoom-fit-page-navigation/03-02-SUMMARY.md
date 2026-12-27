---
phase: 03-reading-controls-toolbar-zoom-fit-page-navigation
plan: 02
subsystem: reading-controls-and-popup-bounds
tags: [zoom, fit-mode, escape-stack, popup-resize, clamping, electron]
requires:
  - 03-01
provides:
  - "Keyboard zoom acceleration (Ctrl+=/-/0, numpad) and bare zoom routing (+/=/-) across VideoPlayer and StandalonePdfViewer"
  - "Layer 1 cancelPageJump() and non-short-circuiting Layer 3 closeToolbarMenus() Escape priority"
  - "preferredFitMode passthrough and type='button' header hygiene in PdfViewer"
  - "Explicit bottom-right pointer corner popup resize handle with clampPopupSize/clampPopupPos and window resize/restore re-clamping"
  - "Confirmed Assumption A1: Electron 33.4.11 default menu zoom is suppressed by renderer preventDefault()"
affects:
  - phase-04-search-and-packaged-verification
key-files:
  modified:
    - src/components/PdfViewer.tsx
    - src/components/StandalonePdfViewer.tsx
    - src/components/VideoPlayer.tsx
completed: 2026-12-27
status: complete
---

# Phase 03 Plan 02: Host Zoom/Escape Wiring, Clamped Popup Resize & Packaged Verification

## Summary

Connected Wave 1's reading controls core to `PdfViewer.tsx`, `StandalonePdfViewer.tsx`, and `VideoPlayer.tsx`: routed `Ctrl+=`/`Ctrl++`/`Ctrl+-`/`Ctrl+0` (before `isEditableTarget`) and bare `+`/`=`/`-` (after `isEditableTarget` & `hasBlockingModifier`), enforced strict Layer 1 `cancelPageJump()` / non-short-circuiting Layer 3 `closeToolbarMenus()` `Escape` handling, added `type="button"` and `preferredFitMode` passthrough in `PdfViewer.tsx`, replaced the popup's CSS `resize: 'both'` with an explicit bottom-right pointer corner resize handle and `clampPopupSize`/`clampPopupPos` bounds (including `window` resize and minimize restore), rebuilt `release/win-unpacked/Study Planner.exe`, and passed all 6 packaged smoke-test checks including Assumption A1.

## Commits

- `0068aae` — `feat(03-02): wire zoom shortcuts, Escape layering, and PdfViewer fit mode` (`src/components/PdfViewer.tsx`, `src/components/StandalonePdfViewer.tsx`)
- `53471e6` — `feat(03-02): wire VideoPlayer zoom/Escape routing and clamped corner popup resize` (`src/components/VideoPlayer.tsx`)

## Verification Evidence

- **Scoped strict `tsc --noEmit` (all 7 Phase 3 files):** **PASS** (0 new errors; only pre-existing `loadSettings` `TS2322` at `src/stores/appStore.ts(316,24)`).
- **`git grep` gates:** **PASS** (`resize: 'both'` 0 matches in `VideoPlayer.tsx`; `routePdfZoomAccelKeyDown`, `cancelPageJump`, `closeToolbarMenus`, `preferredFitMode`, `clampPopupSize`, `clampPopupPos`, `display: isPopupMinimized ? 'none' : 'block'`, and `bg-white` verified present).
- **Builds:** `npx vite build` exited 0 (`dist/assets/pdf.worker.min-GB3t0DcA.mjs` preserved); `npx electron-builder --dir` exited 0 and updated `release/win-unpacked/Study Planner.exe` (`188,826,112` bytes, `27-12-2026 15:56:10`), bundling both Phase 3 and edge-to-edge white (`26f9f7a`).
- **Packaged Windows human smoke test (`Task 3`):** **approved** — all 6 checks passed:
  1. Zoom `-`/`+`/preset popover (`25%`–`400%`) stepping cleanly from effective scale.
  2. Keyboard zoom (`Ctrl+=`/`Ctrl++`/`Ctrl+-`/`Ctrl+0`, numpad, bare `+`/`=`/`-`) — **Assumption A1 PASSED:** user explicitly confirmed **`it only zooms pdf not whole app UI`** (no `electron/main.ts` menu override required).
  3. Fit Width / Fit Page defaults and `hasUserOverriddenZoom` override lock until `Ctrl+0`.
  4. Focal-point scroll preservation across zoom, Fit toggles, split drag, and popup/window resize.
  5. Midline page sync + select-on-focus jump input (`Enter` jump/clamp/blur, `Escape` revert/blur without closing PDF, `blur` revert).
  6. `300px × 200px` popup readability, zero header drag hijack, safe clamping, edge-to-edge white (`26f9f7a`), and minimized popup exact scroll-position restore (`f5580f0`).
- **Repo hygiene:** `package.json`, `package-lock.json`, `src/stores/appStore.ts`, and all 6 pre-existing uncommitted files (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`) remained untouched and unstaged.

## Carry-Forwards to Phase 4

- **Phase 4 (`SRCH-01..SRCH-05` + `PDFE-07`):** Append the `24px` Search button to `PdfToolbar.tsx`'s right group (verified room inside `288px` inner width), wire `PdfCanvasViewerHandle.openSearch()`/`closeSearch()`/`isSearchOpen()` stubs to the real docked `Ctrl+F` find bar (gated on `!showCompletionModal` in `VideoPlayer.tsx`), verify Layer 1–5 `Escape` stack end-to-end, verify `PDFE-07` text selection + `Ctrl+C` on a text-based PDF, and run the final packaged Windows offline verification & hardening gate.
