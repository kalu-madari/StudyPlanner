---
phase: 02-unified-keyboard-router-focus-independent-smooth-scroll
plan: 01
subsystem: keyboard-scroll-engine
tags: [react, raf, smooth-scroll, forwardRef, keyboard, typescript]
requires:
  - "01-02 (shared PdfCanvasViewer integrated into PdfViewer and StandalonePdfViewer)"
provides:
  - "usePdfScrollController hook (dt-normalized rAF smooth scroll, ~88% PageUp/PageDown tween, instant Home/End, stop/takeover guards)"
  - "PdfCanvasViewerHandle forwarded through PdfCanvasViewer and PdfViewer (with Phase 4 search stubs)"
  - "useLatestRef hook for closure-safe single-listener event routing"
  - "Shared keyboard target/modifier guards and PDF navigation routing helpers in src/utils/keyboard.ts"
  - "Shared getBaseName helper in src/utils/helpers.ts"
affects:
  - "02-02 (centralized document keydown/keyup routers in VideoPlayer.tsx and StandalonePdfViewer.tsx)"
  - "04 (wiring PdfCanvasViewerHandle openSearch/closeSearch/isSearchOpen stubs to PdfSearchBar)"
tech-stack:
  added: []
  patterns:
    - "Zero-dependency dt-normalized rAF scroll loop with floating-point virtualScrollTopRef accumulator"
    - "forwardRef + useImperativeHandle imperative scroll/search contract with stable callback refs"
    - "useLatestRef pattern preventing stale closures and listener churn"
key-files:
  created:
    - src/hooks/usePdfScrollController.ts
    - src/hooks/useLatestRef.ts
    - src/utils/keyboard.ts
  modified:
    - src/components/pdf/PdfCanvasViewer.tsx
    - src/components/PdfViewer.tsx
    - src/utils/helpers.ts
key-decisions:
  - "Stored onScrollSync in an internal ref inside usePdfScrollController so returned imperative methods remain referentially stable across resizes and dimension batches"
  - "Kept Phase 4 search stubs (openSearch, closeSearch, isSearchOpen) on PdfCanvasViewerHandle so Wave 2 keyboard routers bind Ctrl+F and Escape cleanly without future contract churn"
  - "Passed passive: true to both wheel and pointerdown listeners in usePdfScrollController since neither calls preventDefault()"
  - "Included defensive clamping (non-negative elapsedMs/tween progress, clientLeft in vertical scrollbar check, lowercase ARIA role check) without altering specified physics constants"
metrics:
  tasks: 2
  completed_date: "2026-12-27"
status: complete
actuals:
  tokens: 5713
  tasks: 2
  commits: 2
  plan_head_before: de48b248c98e7f1021787d16fbb4a6eee6d4a050
  plan_head_after: e81fbd7ca5845ec35b4a7f7a0e6448ca087ee8b3
---

# Phase 2 Plan 1: Smooth Scroll Engine, Imperative Handles & Keyboard Utilities Summary

Built the zero-dependency delta-time normalized `requestAnimationFrame` PDF smooth-scroll controller, forwarded `PdfCanvasViewerHandle` (with Phase 4 search stubs) through `PdfCanvasViewer` and `PdfViewer`, created `useLatestRef` and shared keyboard routing/guard helpers (`src/utils/keyboard.ts`), and extracted `getBaseName` into `src/utils/helpers.ts` for Wave 2 reuse.

## Tasks Completed

| Task | Name | Commit | Key Files |
| ---- | ---- | ------ | --------- |
| 1 | Create usePdfScrollController and wire forwardRef PdfCanvasViewerHandle through PdfCanvasViewer and PdfViewer | `1387416` | `src/hooks/usePdfScrollController.ts`, `src/components/pdf/PdfCanvasViewer.tsx`, `src/components/PdfViewer.tsx` |
| 2 | Create useLatestRef, shared keyboard routing utilities, and extract getBaseName helper | `e81fbd7` | `src/hooks/useLatestRef.ts`, `src/utils/keyboard.ts`, `src/utils/helpers.ts` |

## Verification Results

- Task 1 scoped strict `npx tsc --noEmit` (`src/hooks/usePdfScrollController.ts`, `src/components/pdf/PdfCanvasViewer.tsx`, `src/components/PdfViewer.tsx`): **PASSED** (exit code `0`, zero errors).
- Task 2 scoped strict `npx tsc --noEmit` (all 6 Wave 1 files): **PASSED** (exit code `0`, zero errors).
- `npx vite build`: **PASSED** (exit code `0`):
  - Renderer built in `5.81s` (`dist/index.html`, `dist/assets/pdf.worker.min-GB3t0DcA.mjs` `1,369.81 kB`, `dist/assets/index-Do28bRRP.js` `664.32 kB`, `dist/assets/index-CImQU2TS.css` `30.49 kB`).
  - Main process built in `54ms` (`dist-electron/main.js` `14.24 kB`).
  - Preload script built in `19ms` (`dist-electron/preload.js` `2.19 kB`).
  - Pre-existing non-blocking warnings only: `MODULE_TYPELESS_PACKAGE_JSON` for `postcss.config.js` and Vite chunk > 500 kB notice.
- `package.json` / `package-lock.json`: **Unchanged** (zero installs).
- Repo hygiene (`git status --short`): All 6 unrelated pre-existing files (`eas.json`, `electron/main.ts`, `electron/preload.ts`, `src/components/Settings.tsx`, `src/types/index.ts`, `app.json`) remain untouched.

## Known Stubs

Intentional Phase 4 handoff stubs specified by `02-01-PLAN.md` (to be replaced with `PdfSearchBar` wiring in Phase 4 `SRCH-01..05`):

| File | Method / Line | Reason |
| ---- | ------------- | ------ |
| `src/components/pdf/PdfCanvasViewer.tsx` | `openSearch: () => {}` | Phase 2 handoff stub; wired in Phase 4 (`SRCH-01`). |
| `src/components/pdf/PdfCanvasViewer.tsx` | `closeSearch: () => false` | Phase 2 handoff stub; wired in Phase 4 (`SRCH-05`). |
| `src/components/pdf/PdfCanvasViewer.tsx` | `isSearchOpen: () => false` | Phase 2 handoff stub; wired in Phase 4 (`SRCH-05`). |

## Deviations from Plan

None — plan executed as written. Minor defensive refinements added inline (non-blocking):
- Clamped `elapsedMs` and tween progress `t` to `>= 0` in `usePdfScrollController.ts` against monotonic timestamp jitter between `performance.now()` and `rAF`'s `now`.
- Used `rect.left + el.clientLeft + el.clientWidth` for vertical scrollbar gutter detection and cleared `tapRemainingRef.current = 0` when decaying below threshold.
- Marked `pointerdown` listener `{ passive: true }` alongside `wheel`.
- Normalized ARIA `role` to lowercase before lookup in `isEditableTarget`.

Note: `STATE.md`, `ROADMAP.md`, and `REQUIREMENTS.md` were intentionally left untouched in Wave 1 because Wave 2 (`02-02-PLAN.md`) shares `KNAV-01..06` and finishes Phase 2.

## Self-Check: PASSED

- All 6 Wave 1 files verified present on disk (`FOUND`).
- Exact changed file set (`git diff --name-only de48b24..HEAD`) matches the 6 Wave 1 files.
- Commits `1387416` and `e81fbd7` verified ancestors of `HEAD`.
- Zero file deletions introduced.
