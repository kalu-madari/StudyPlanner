---
phase: 04-in-pdf-text-search-packaged-windows-offline-verification
plan: 01
subsystem: ui
tags: [react-pdf, pdfjs-dist, css-highlights, search, keyboard, electron]

requires:
  - phase: 03-zoom-fit-modes-page-navigation-popup-ergonomics
    provides: PdfToolbar, PdfCanvasViewer zoom/fit/anchor invariants (26f9f7a, f5580f0), and VideoPlayer/StandalonePdfViewer Ctrl+F + 5-layer Escape delegation stubs
provides:
  - Offline CSS.highlights-backed PDF search engine with Symbol-keyed multi-viewer registry (pdfSearch.ts)
  - Background-color-only ::highlight(pdf-search-match) and ::highlight(pdf-search-active) rules omitting color (src/index.css)
  - Compact 300px-popup-safe floating PdfSearchBar with IME guard, status badge, wrap nav, and React 18 safe stopPropagation
  - 24px PdfToolbar Search toggle button with trimmed min-w-[44px] zoom trigger for 4-digit 300px popup headroom
  - PdfCanvasViewer integration with lazy batched search, stable per-page onRenderTextLayerSuccess callbacks, and two-phase unmounted-page auto-scroll
affects:
  - 04-02-PLAN.md (packaged Windows offline verification & smoke test of SRCH-01..05 and PDFE-07)

tech-stack:
  added: []
  patterns:
    - Chromium 130 CSS Custom Highlight API (Highlight + Range + ::highlight) with Symbol-keyed module registry
    - Lazy batched getTextContent() search (SEARCH_BATCH_SIZE = 8, setTimeout(0) yield, MAX_SEARCH_MATCHES = 5000) using literal indexOf
    - Code-point lowercase and hasEOL synthetic space mapping for exact UTF-16 DOM TreeWalker Range construction
    - Two-phase virtualized auto-scroll (topOffsets mount + stable per-page onRenderTextLayerSuccess rect centering)

key-files:
  created:
    - src/components/pdf/pdfSearch.ts
    - src/components/pdf/PdfSearchBar.tsx
  modified:
    - src/index.css
    - src/components/pdf/PdfToolbar.tsx
    - src/components/pdf/PdfCanvasViewer.tsx

key-decisions:
  - "Used native CSS.highlights API (priority 0 matches, priority 1 active) populated via .add(range) loop instead of spread or customTextRenderer, preserving color: transparent text layers and active user text selection"
  - "Kept PdfSearchBar floating (position: absolute top-1.5 right-2) inside the relative flex-1 min-h-0 wrapper below PdfToolbar so opening/closing search never resizes scrollContainerRef or triggers Fit-Page ResizeObserver churn"
  - "Forwarded (matches, activeIdx) synchronously into syncHighlightsNow and jumpToMatch alongside mutable useLatestRef updates to eliminate stale-ref races on completion and match stepping"
  - "Confirmed VideoPlayer.tsx and StandalonePdfViewer.tsx already delegate Ctrl+F, Ctrl+=/-/0, and 5-layer Escape to PdfCanvasViewerHandle without requiring edits"

patterns-established:
  - "Stable per-page callback map (textLayerCallbacksRef) dispatching through useLatestRef prevents react-pdf TextLayer teardown across React re-renders"
  - "Strict CJK IME guard (e.nativeEvent.isComposing) plus e.nativeEvent.stopPropagation() on Enter/Shift+Enter/Escape isolates find bar keys from native document listeners"

requirements-completed:
  - SRCH-01
  - SRCH-02
  - SRCH-03
  - SRCH-04
  - SRCH-05

duration: ~4m
completed: 2026-12-27
status: complete

actuals:
  tokens: 11861
  tasks: 2
  commits: 2
  plan_head_before: 68733053f4e7ef1b4d0685beb663102b813ad02c
  plan_head_after: 165c776311ba90ac0baaa7854c5f319b8834692c
---

# Phase 4 Plan 01: In-PDF Text Search Summary

**Offline Chromium `CSS.highlights` in-PDF text search engine, floating `300px`-popup-safe `PdfSearchBar`, `24px` `PdfToolbar` Search toggle, and two-phase virtualized auto-scroll wired into `PdfCanvasViewer` with zero new dependencies.**

## Performance

- **Duration:** ~4m
- **Completed:** 2026-12-27
- **Tasks:** 2 / 2
- **Files created:** 2 (`src/components/pdf/pdfSearch.ts`, `src/components/pdf/PdfSearchBar.tsx`)
- **Files modified:** 3 (`src/index.css`, `src/components/pdf/PdfToolbar.tsx`, `src/components/pdf/PdfCanvasViewer.tsx`)

## Accomplishments

- **Task 1 (`daf3e95`) — Tracer slice (`pdfSearch.ts`, `src/index.css`, `PdfSearchBar.tsx`):**
  - Built `src/components/pdf/pdfSearch.ts` with `SEARCH_BATCH_SIZE = 8`, `MAX_SEARCH_MATCHES = 5000`, `isCssHighlightSupported()` runtime guard, and a `Symbol`-keyed `ownerBuckets` registry driving `CSS.highlights` (`pdf-search-match` priority `0`, `pdf-search-active` priority `1`) via `.add(range)` loops (zero spread).
  - Implemented `extractPageText` using default `page.getTextContent()` (`disableNormalization: false`), `hasEOL` synthetic space tracking, and code-point lowercasing with `hasCaseExpansion` tracking; `mapSearchSpanToRaw` fast-path + general code-point mapper; cancellable literal `indexOf` `searchDocumentLazy` yielding via `setTimeout(0)` between batches; two-pointer `TreeWalker(SHOW_TEXT)` `buildRangesForPage`; and `startMatchIndexNearPage`.
  - Appended `::highlight(pdf-search-match)` (`rgba(250, 204, 21, 0.38)`) and `::highlight(pdf-search-active)` (`rgba(249, 115, 22, 0.58)`) to `src/index.css`, intentionally omitting `color` so `.textLayer` remains `color: transparent`.
  - Built `src/components/pdf/PdfSearchBar.tsx` (`data-pdf-search-bar="true"`, `w-[280px] max-w-[calc(100%-16px)]`, `h-[34px]`, `onMouseDown` `stopPropagation()`, `focusTick` focus+select, CJK `e.nativeEvent.isComposing` guard, `e.nativeEvent.stopPropagation()` on `Enter`/`Shift+Enter`/`Escape`, `Searching…` / `0 of 0` / `X of Y(+)` status badge, and wrap prev/next/close icon buttons).
- **Task 2 (`165c776`) — Toolbar & viewer integration (`PdfToolbar.tsx`, `PdfCanvasViewer.tsx`):**
  - Added `Search` (`24px`) toggle button to `PdfToolbar.tsx` right group and trimmed the zoom preset button to `h-[24px] px-1 min-w-[44px]` for `300px` popup 4-digit page headroom.
  - Integrated `pdfProxyRef`, `pageTextCacheRef`, `renderedTextLayersRef`, `pageSlotRefs`, stable per-page `textLayerCallbacksRef`, `pendingMatchJumpRef`, debounced `120ms` query execution (immediate flush on `Enter`/step when query differs from `appliedQueryRef`), synchronous `(matches, activeIdx)` forwarding into `syncHighlightsNow` / `jumpToMatch`, two-phase unmounted-page auto-scroll, manual cancelation on `wheel`/vertical-scrollbar `pointerdown`/nav keys/zoom/fit/doc-switch/unmount, and live `openSearch`/`closeSearch`/`isSearchOpen` imperative handles.
  - Wrapped `scrollContainerRef` inside `<div className="relative flex-1 min-h-0 w-full">` with `PdfSearchBar` docked above it (`h-full w-full` on scroll container) while preserving `26f9f7a` (`PAGE_GAP = 0`, `HORIZONTAL_PADDING = 0`, `bg-white`, `Math.floor`, `scrollbarGutter: 'stable'`) and `f5580f0` (`wasHiddenRef`, `lastScrollTopRef.current`, `restoreFrameRef` cancel).
  - Verified host delegation in `src/components/VideoPlayer.tsx` and `src/components/StandalonePdfViewer.tsx` (zero edits required).

## Task Commits

1. **Task 1:** `daf3e95` — `feat(04-01): add pdfSearch engine, highlight CSS, and PdfSearchBar`
2. **Task 2:** `165c776` — `feat(04-01): wire Search button, lazy search engine, and two-phase scroll into PdfCanvasViewer`

## Verification Results

- **Task 1 strict `tsc --noEmit`:** Passed (exit `0`) on `pdfSearch.ts` and `PdfSearchBar.tsx`.
- **Task 1 CSS & negative grep gates:** Passed — `isCssHighlightSupported`, `::highlight(pdf-search-match)`, and `::highlight(pdf-search-active)` present; no `color:` property inside highlight rules; zero forbidden strings (`innerHTML`, `customTextRenderer`, `RegExp(`, `http://`, `https://`, `cdn`) in Task 1 files.
- **Task 2 scoped strict `tsc --noEmit`:** Passed across `keyboard.ts`, `pdfVirtualizer.ts`, `pdfSearch.ts`, `PdfToolbar.tsx`, `PdfSearchBar.tsx`, `PdfCanvasViewer.tsx`, `PdfViewer.tsx`, `StandalonePdfViewer.tsx`, and `VideoPlayer.tsx` (zero errors outside filtered pre-existing `appStore.ts` `TS2322`).
- **Task 2 grep gates:** Passed — `min-w-[44px]` in `PdfToolbar.tsx`, `onRenderTextLayerSuccess` and `PdfSearchBar` in `PdfCanvasViewer.tsx`, `PAGE_GAP = 0`, `scrollbarGutter: 'stable'`, `wasHiddenRef` intact, and zero forbidden strings (`innerHTML`, `customTextRenderer`, `RegExp(`, `http://`, `https://`, `cdn`, case-insensitive) anywhere in `src/components/pdf/`.
- **`npx vite build`:** Passed (exit `0`) — built `dist/assets/pdf.worker.min-GB3t0DcA.mjs` (`1,369.81 kB`), `dist/assets/index-tX6K-GaJ.css` (`32.19 kB`), `dist/assets/index-fQh_pX8n.js` (`699.63 kB`), `dist-electron/main.js`, and `dist-electron/preload.js`.
- **Repo hygiene (`git status --short`):** Unrelated working-tree files (`eas.json`, `electron/main.ts`, `electron/preload.ts`, `src/components/Settings.tsx`, `src/types/index.ts`, `app.json`) and `package.json` / `package-lock.json` / `src/stores/appStore.ts` remain untouched and unstaged.

## Deviations from Plan

None — plan executed as written. Minor defensive guards included inline within planned logic:
- Reset `activeMatchIndex` to `-1` at the start of a new `executeSearch` run so prior match index does not highlight an unrelated match during incremental progress batches.
- Verified `pending.matchIndex === activeMatchIndexRef.current` before executing Phase B scroll in `handleTextLayerRendered`.
- Reset `isSearchOpen` to `false` on `[pdfUrl, retryKey]` change alongside `resetSearchState()`, matching `PdfToolbar`'s transient-state reset on `documentKey` change.

## Threat Mitigations Verified

- **T-04-01 (Tampering / XSS):** Zero `innerHTML` or `customTextRenderer` anywhere in `src/components/pdf/`; native `CSS.highlights` + `Range` and controlled React `<input value={query}>` used exclusively.
- **T-04-02 (DoS / ReDoS):** Zero `RegExp(` usage; literal lowercase `indexOf`, `SEARCH_BATCH_SIZE = 8` with `setTimeout(0)` yield and cancel checks after every `await`, `MAX_SEARCH_MATCHES = 5000` cap, and `.add(range)` loop population.
- **T-04-03 (Spoofing / Isolation):** `Symbol`-keyed `ownerBuckets` cleared on close/doc-change/unmount; `onMouseDown` `stopPropagation()` blocks popup dragging; `e.nativeEvent.stopPropagation()` isolates `Enter`/`Shift+Enter`/`Escape`.
- **T-04-SC (Supply chain):** Zero package installs; `package.json` and `package-lock.json` untouched.

## Known Stubs

None.

## Next Step

Proceed to Wave 2 (`04-02-PLAN.md`) for packaged Windows offline build (`npx electron-builder --dir`) and full manual verification matrix (`SRCH-01..05` + `PDFE-07` carry-forward).

## Self-Check: PASSED

- `src/components/pdf/pdfSearch.ts` — exists, committed in `daf3e95`
- `src/index.css` — updated, committed in `daf3e95`
- `src/components/pdf/PdfSearchBar.tsx` — exists, committed in `daf3e95`
- `src/components/pdf/PdfToolbar.tsx` — updated, committed in `165c776`
- `src/components/pdf/PdfCanvasViewer.tsx` — updated, committed in `165c776`
- `commits: 2` verified (`6873305..165c776`)
