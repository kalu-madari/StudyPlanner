---
phase: 03-reading-controls-toolbar-zoom-fit-page-navigation
plan: 01
subsystem: ui
tags: [react-pdf, pdfjs-dist, zoom, fit-mode, scroll-anchor, toolbar, keyboard, typescript]

# Dependency graph
requires:
  - phase: 02-focus-independent-keyboard-navigation-and-smooth-scrolling
    provides: PdfCanvasViewer, usePdfScrollController, useLatestRef, centralized keyboard helpers, edge-to-edge white rendering (26f9f7a), and minimized popup persistence (f5580f0)
provides:
  - Pure zoom clamp/preset/step helpers, ScrollAnchor type, getPageAtOffset, getCurrentPageNumber, captureScrollAnchor, and restoreAnchorScrollTop in src/components/pdf/pdfVirtualizer.ts
  - Compact 36px, 300px-ready PdfToolbar component with custom useId() zoom preset popover, select-on-focus editable jump input, and PdfToolbarHandle (cancelPageJump, closeZoomMenu)
  - Integrated PdfCanvasViewer with Fit Width / Fit Page / manual zoom state model, hasUserOverriddenZoom tracking, useLayoutEffect focal scroll anchoring, 100ms debounced ResizeObserver preserving f5580f0 instant restore, scrollbarGutter 'stable', and extended PdfCanvasViewerHandle
  - Keyboard zoom routing helpers routePdfZoomAccelKeyDown and routePdfBareZoomKeyDown in src/utils/keyboard.ts
affects:
  - 03-02-PLAN (host wiring in PdfViewer.tsx, VideoPlayer.tsx, StandalonePdfViewer.tsx)
  - 04-search (appends 24px search icon to PdfToolbar right group and replaces openSearch/closeSearch/isSearchOpen stubs)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Preset-ladder zoom stepping (ZOOM_PRESETS with 0.005 epsilon) from live effectiveScale
    - Midline O(log N) page sync and focal ScrollAnchor restoration in useLayoutEffect before paint
    - 4-case ResizeObserver debounce (0ms initial & hidden->visible restore, 100ms live resize, sub-2px noise suppression)
    - Custom useId()-backed zoom popover with root mousedown stopPropagation and sibling-click dismissal
    - Select-on-focus jump input using justFocusedRef, e.nativeEvent.stopPropagation(), and onBlur edit guard

key-files:
  created:
    - src/components/pdf/PdfToolbar.tsx
  modified:
    - src/components/pdf/pdfVirtualizer.ts
    - src/components/pdf/PdfCanvasViewer.tsx
    - src/utils/keyboard.ts

key-decisions:
  - "Preset-ladder zoom stepping (ZOOM_PRESETS + 0.005 epsilon) from effectiveScaleRef.current instead of fixed +/-0.25 steps"
  - "Explicit Fit Width / Fit Page clicks set hasUserOverriddenZoomRef = true so user choices persist across row<->col flips until Ctrl+0 or document switch"
  - "Midline ScrollAnchor restoration runs inside useLayoutEffect and cancels any pending restoreFrameRef so resize-while-minimized restores never get overwritten"
  - "Reserved scrollbarGutter: 'stable' on bg-white scroll container (transparent scrollbar track keeps pure white 26f9f7a edge-to-edge layout)"

patterns-established:
  - "PdfToolbar Handle Layering: expose cancelPageJump() and closeZoomMenu() on PdfCanvasViewerHandle so Wave 2 Escape handlers cleanly unwind transient UI before closing search or PDF"
  - "Scale-change guard in useLayoutEffect: compare committedScaleRef and pendingAnchorRef separately from background pageSizes metadata batches so active ArrowDown scrolling is never interrupted during load"

requirements-completed:
  - VIEW-01
  - VIEW-02
  - VIEW-03
  - VIEW-04
  - VIEW-05

status: complete
actuals:
  tokens: 11201
  tasks: 2
  commits: 2
plan_head_before: 91bec25fc9512dfddfeb71cf166c62016e088344
plan_head_after: 58369ba40a7cb695b4b0650cddb4cbddef04a925
commits: 2

# Metrics
duration: 4min
completed: 2026-12-27
---

# Phase 03 Plan 01: Reading Controls Core (Math, Toolbar, Anchoring & Zoom Helpers) Summary

**Shared reading controls core built once inside `PdfCanvasViewer`: preset-ladder zoom (`25%–400%`), Fit Width/Fit Page with user-override tracking, `36px`/`300px`-ready `PdfToolbar` with select-on-focus page jump and `useId()` preset popover, flicker-free `useLayoutEffect` focal anchoring, `100ms` debounced `ResizeObserver` preserving `f5580f0` popup restore, and keyboard zoom routing helpers.**

## Performance

- **Duration:** ~4 min
- **Completed:** 2026-12-27
- **Tasks:** 2
- **Files modified:** 4 (1 created, 3 modified)

## Accomplishments

- Extended `src/components/pdf/pdfVirtualizer.ts` with pure zoom constants/helpers (`MIN_ZOOM`, `MAX_ZOOM`, `ZOOM_PRESETS`, `clampZoom`, `stepZoomIn`, `stepZoomOut`), `ScrollAnchor`, O(log N) `getPageAtOffset`, boundary-pinned `getCurrentPageNumber`, `captureScrollAnchor`, and `restoreAnchorScrollTop`.
- Created `src/components/pdf/PdfToolbar.tsx` (`36px` tall, `flex-nowrap`, fits `288px` inner width of `300px` popup leaving horizontal room for Phase 4's `24px` search button) with custom `useId()` preset popover (no `ui/Select` import), `type="button"` on all buttons, `onMouseDown` `stopPropagation` + sibling popover dismissal, `justFocusedRef` select-on-focus numeric jump input with `e.nativeEvent.stopPropagation()`, and `PdfToolbarHandle` (`cancelPageJump`, `closeZoomMenu`).
- Upgraded `src/components/pdf/PdfCanvasViewer.tsx` to render `PdfToolbar` above the pure `bg-white` scroll container (preserving `26f9f7a`: `PAGE_GAP = 0`, `HORIZONTAL_PADDING = 0`, `Math.floor` height/width alignment), fixed the Fit Page `availableHeight`/`availableWidth` `200px` floor to `Math.max(1, ...)` and `maxScaledPageWidth` `Math.round` to `Math.floor`, added `fitMode`/`manualScale`/`hasUserOverriddenZoomRef` with `preferredFitMode` (keeping `initialFitMode` fallback compatibility), implemented `useLayoutEffect` focal scroll anchoring with anti-feedback-loop guards, replaced synchronous `ResizeObserver` with the 4-case `100ms` debounced observer preserving `f5580f0` instant hidden→visible restore (reading live `lastScrollTopRef.current` and canceling `restoreFrameRef` on re-anchor), added `scrollbarGutter: 'stable'`, and extended `PdfCanvasViewerHandle` while leaving Phase 4 search stubs untouched.
- Added `routePdfZoomAccelKeyDown` (`Ctrl/Cmd` + `=`, `+`, `-`, `0`, numpad variants, calling `e.preventDefault()` before `isEditableTarget`) and `routePdfBareZoomKeyDown` (bare `+`, `=`, `-`, numpad variants, allowing `e.shiftKey` for US-layout `+`) to `src/utils/keyboard.ts`.

## Task Commits

Each task was committed atomically with explicit file paths:

1. **Task 1 (tracer): Wire zoom/page/anchor math, compact PdfToolbar, and PdfCanvasViewer zoom/fit/page-jump slice** — `9986917` (`feat(03-01): wire zoom/page/anchor math, PdfToolbar, and viewer controls`)
2. **Task 2: Add useLayoutEffect focal scroll anchoring, 100ms debounced ResizeObserver, scrollbarGutter, and keyboard zoom helpers** — `58369ba` (`feat(03-01): add focal scroll anchoring, debounced resize, and keyboard zoom helpers`)

## Files Created/Modified

- `src/components/pdf/pdfVirtualizer.ts` — Pure zoom, anchor, and midline page-sync helpers
- `src/components/pdf/PdfToolbar.tsx` — New compact `36px`/`300px`-ready toolbar with custom `useId()` popover and select-on-focus jump input
- `src/components/pdf/PdfCanvasViewer.tsx` — Integrated toolbar, zoom/fit state, `useLayoutEffect` anchor restoration, `100ms` debounced `ResizeObserver`, `scrollbarGutter: 'stable'`, extended `PdfCanvasViewerHandle`
- `src/utils/keyboard.ts` — Added `routePdfZoomAccelKeyDown` and `routePdfBareZoomKeyDown`

## Verification Results

- Scoped strict `npx tsc --noEmit` across all 4 Wave 1 files: **exited 0** (zero errors)
- Negative `git grep` gates:
  - `Math.max(200, containerSize.width`: **0 matches**
  - `Math.max(200, containerSize.height`: **0 matches**
  - `Math.round(maxWidth * effectiveScale)`: **0 matches**
  - `from ['"].*ui/Select['"]` in `src/components/pdf/`: **0 matches**
- Positive `git grep` gate:
  - `scrollbarGutter: 'stable'` in `src/components/pdf/PdfCanvasViewer.tsx`: **line 720**
- Stub/TODO scan across all 4 files: **0 matches**
- Edge-to-edge white invariants (`PAGE_GAP = 0`, `HORIZONTAL_PADDING = 0`, `bg-white`, `Math.floor`): **verified intact**
- `npx vite build`: **exited 0** (`dist/assets/pdf.worker.min-GB3t0DcA.mjs` bundled offline, `dist/assets/index-nA9RIFCX.js`, `dist-electron/main.js`, `dist-electron/preload.js`)
- Repo hygiene (`git status --short`): `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`, `package.json`, and `package-lock.json` remain untouched.

## Deviations from Plan

### Auto-fixed Edge-Case Hardening

1. **Guarded `onBlur` against racing with `Enter` commit** — In `PdfToolbar.tsx`, pressing `Enter` blurs the input synchronously before React commits the new `currentPage`; added `if (!isEditingRef.current) return;` inside `handleInputBlur` so the draft does not briefly revert to the old page number.
2. **Closed open zoom popover on page-jump input focus** — Calling `closeMenu()` inside `handleInputFocus` ensures Tab-focusing the jump input closes any open zoom preset menu cleanly.
3. **Avoided stale `pendingAnchorRef` on no-op zoom/fit or drag-back resizes** — Added `Math.abs(nextScale - effectiveScaleRef.current) < 1e-6` guards in `zoomIn`/`zoomOut`/`setZoom`, cleared `pendingAnchorRef.current` in the `ResizeObserver` timeout if the container returned to its committed size within `100ms`, and canceled `restoreFrameRef.current` in `scrollToPage` and document reset as well as `useLayoutEffect`.
4. **Reset `draft` without tearing down effect on every page change** — Used `currentPageRef` inside the `[documentKey, hasPages]` reset `useEffect` in `PdfToolbar.tsx`, and `resolvedPreferredFitRef` inside the `[pdfUrl, retryKey]` reset `useEffect` in `PdfCanvasViewer.tsx` so `row <-> col` layout flips never reload the PDF document.
5. **PowerShell 5.1 quote syntax for `ui/Select` grep gate** — Escaped single quotes as `''` inside the PowerShell single-quoted regex argument (`'from [''"].*ui/Select[''"]'`) so the `<verify>` check ran cleanly without a PowerShell parser error.

## Known Stubs

| File | Lines | Stub | Intentional Reason |
|------|-------|------|--------------------|
| `src/components/pdf/PdfCanvasViewer.tsx` | 627–629 | `openSearch: () => {}`, `closeSearch: () => false`, `isSearchOpen: () => false` | Pre-existing Phase 2 stubs deliberately preserved intact for Phase 4 (`Ctrl+F` search) |

## Next Steps (Wave 2 — `03-02-PLAN.md`)

- Wire `preferredFitMode`, keyboard zoom routers (`routePdfZoomAccelKeyDown`, `routePdfBareZoomKeyDown`), `cancelPageJump`/`closeToolbarMenus` Escape layering, popup drag/resize clamping, and explicit corner resize handle in `PdfViewer.tsx`, `VideoPlayer.tsx`, and `StandalonePdfViewer.tsx`.
- Smoke-test `Ctrl+=` / `Ctrl++` / `Ctrl+-` / `Ctrl+0` in packaged Electron `33.4.11` to verify whether Electron's default application menu intercepts zoom accelerators before renderer `e.preventDefault()`.

## Self-Check: PASSED

- `FOUND: src/components/pdf/pdfVirtualizer.ts`
- `FOUND: src/components/pdf/PdfToolbar.tsx`
- `FOUND: src/components/pdf/PdfCanvasViewer.tsx`
- `FOUND: src/utils/keyboard.ts`
- `FOUND: 9986917` (ancestor of HEAD)
- `FOUND: 58369ba` (ancestor of HEAD)
- `commits: 2` matches `git rev-list --count 91bec25fc9512dfddfeb71cf166c62016e088344..HEAD` (`2`)
