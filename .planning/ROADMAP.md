# Roadmap: Study Planner

## Overview

Replace Chromium's isolated `<iframe src="file:///...">` PDF viewer across standalone, split-screen, and floating popup views with a single offline-first `react-pdf` / `pdfjs-dist` viewer so Up/Down arrow keys smoothly scroll PDFs regardless of focus, without hijacking video volume. Delivered as 4 coarse vertical MVP phases (1–3 plans each) honoring `granularity: "coarse"` and `PROJECT_MODE: mvp`, with an immediate packaged Windows worker smoke gate in Phase 1 and a final packaged offline verification & hardening gate folded into Phase 4.

## Milestone Scope

🚧 **Offline Embedded PDF Viewer** — 24 v1 requirements (`PDFE-01`..`PDFE-07`, `KNAV-01`..`KNAV-07`, `VIEW-01`..`VIEW-05`, `SRCH-01`..`SRCH-05`).

**Repo Hygiene Constraint:** Leave pre-existing uncommitted working-tree files untouched across all phases:
- `electron/main.ts`
- `electron/preload.ts`
- `src/types/index.ts`
- `src/components/Settings.tsx`
- `app.json`
- `eas.json`

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3, 4): Planned MVP milestone work.
- Decimal phases (e.g., 2.1, 2.2): Urgent insertions created via `/gsd-phase --insert` if needed.

- [x] **Phase 1: Offline PDF Engine & Virtualized Core** - Pin `pdfjs-dist@4.8.69`, bundle offline worker/CMaps/fonts, replace `<iframe>` across standalone/split/popup via one virtualized `react-pdf` core with text selection and loading/error states, and prove real Web Worker execution inside packaged Windows `Study Planner.exe`.
- [x] **Phase 2: Unified Keyboard Router & Focus-Independent Smooth Scroll** - Deliver focus-independent smooth `ArrowUp`/`ArrowDown` scrolling (tap + hold acceleration), `PageUp`/`PageDown`/`Home`/`End`, split/popup volume conflict resolution (`Shift+Arrow`), input/modifier guards, `Ctrl+F` fullscreen fix, stale-closure/video-switch fixes, and fullscreen/Back-navigation safety.
- [x] **Phase 3: Reading Controls Toolbar (Zoom, Fit & Page Navigation)** - Add compact `300px`-ready reading controls for zoom (`25%–400%`, presets, keyboard zoom preventing Electron window zoom), Fit Width / Fit Page modes, focal-point scroll preservation, synced page indicator + jump-to-page input, resize debouncing, and safe popup drag/resize bounds.
- [x] **Phase 4: In-PDF Text Search & Packaged Windows Offline Verification** - Add docked `Ctrl+F` find bar with lazy cancellable literal search, match navigation/auto-scroll to unmounted pages, safe highlighting (`CSS.highlights` vs query-memoized escaped `<mark>` spike), strict 5-layer `Escape` stack, and the final packaged Windows offline verification & edge-case hardening gate.

## Phase Details

### Phase 1: Offline PDF Engine & Virtualized Core
**Goal:** Replace Chromium `<iframe>` PDF rendering across standalone, split-screen, and floating popup modes with a shared, fully offline, virtualized `react-pdf` / `pdfjs-dist@4.8.69` engine that supports text selection, safe local file loading, clear loading/error states, and verified real Web Worker execution in packaged Windows `Study Planner.exe`.
**Mode:** mvp
**Depends on:** Nothing (first phase)
**Requirements:** PDFE-01, PDFE-02, PDFE-03, PDFE-04, PDFE-05, PDFE-06, PDFE-07
**Success Criteria** (what must be TRUE):
  1. Both Vite dev (`http://localhost:5173`) and packaged `release/win-unpacked/Study Planner.exe` (offline / network disconnected) run with `pdfjs-dist` pinned to exact `4.8.69` matching `react-pdf@9.2.1` (single deduplicated copy in `node_modules`), zero CDN requests, and a real Web Worker confirmed (no `"Setting up fake worker"` console warning; `pdf.mjs:12037` `_isSameOrigin()` verified).
  2. User opens local PDFs — including paths with spaces, `#`, `?`, `%`, non-ASCII characters, and CJK/standard fonts — through one shared `react-pdf` viewer across standalone, split-screen, and floating popup modes with no Chromium `<iframe>` remaining.
  3. User smoothly scrolls large PDFs (100–500 pages) alongside concurrent HTML5 video playback without blank-pane stalls or runaway canvas memory (virtualized `<Page>` window using cached intrinsic dimensions, `±2` overscan, and `devicePixelRatio` capped at `2`).
  4. User sees clear loading, error, and empty/scanned-PDF states (wrapped in an error boundary) instead of a blank pane when a PDF is loading, missing, corrupted, or password-protected.
  5. User can select and copy text via `Ctrl+C` from rendered PDF pages in standalone, split, and popup modes (`TextLayer.css` imported, `VideoPlayer` root `select-none` overridden, `renderAnnotationLayer={false}`).
**Plans:** 2/2 complete (`01-01-PLAN.md`, `01-02-PLAN.md`)
**UI hint**: yes

*Research & Gate Notes (target: 2–3 plans):*
- **Research/spike flag:** Directly inspect `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs:12033-12186` to resolve the `_isSameOrigin()` contradiction (`STACK.md` vs `PITFALLS.md`) under `file://`.
- **Mandatory packaged `.exe` worker smoke gate (inside Phase 1):** Run `release/win-unpacked/Study Planner.exe` offline to prove `app.asar` `.mjs` module-worker, `cmaps/`, and `standard_fonts/` loading via `new URL(..., window.location.href)` / `import.meta.url` (never `window.location.origin`), keeping `.js` / `asarUnpack` / `workerPort` fallback documented if Windows rejects `.mjs` inside `app.asar`.
- **Suggested plan slices:** (1) Pin `pdfjs-dist@4.8.69`, `vite.config.ts` `base: './'` + offline `cmaps/`/`standard_fonts/` static plugin, `pdfWorker.ts`, `pdfFileUrl.ts`, `pdfVirtualizer.ts`; (2) Shared `PdfCanvasViewer.tsx`, `usePdfSource.ts`, `ErrorBoundary`, and thin `<iframe>`-free `PdfViewer.tsx` / `StandalonePdfViewer.tsx` shells; (3) Packaged `Study Planner.exe` offline worker smoke verification and `npx tsc --noEmit` check on `src`.
- **Do not touch:** `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.

### Phase 2: Unified Keyboard Router & Focus-Independent Smooth Scroll
**Goal:** Deliver focus-independent smooth continuous arrow-key PDF scrolling (tap + hold acceleration) across standalone, split, and non-minimized popup views via centralized view-level keyboard routing with conflict-free video volume controls, input/modifier guards, stale-closure fixes, and fullscreen/Back-navigation safety.
**Mode:** mvp
**Depends on:** Phase 1
**Requirements:** KNAV-01, KNAV-02, KNAV-03, KNAV-04, KNAV-05, KNAV-06, KNAV-07
**Success Criteria** (what must be TRUE):
  1. Pressing `ArrowUp`/`ArrowDown` smoothly scrolls the active PDF regardless of whether focus sits on the PDF pane, video pane, or toolbar controls — never requiring a click inside the PDF first.
  2. Holding `ArrowUp`/`ArrowDown` accelerates smooth continuous scrolling via a delta-time normalized `requestAnimationFrame` loop with short release decay (`scroll-behavior: auto`), halting cleanly on key release, `blur`/`Alt+Tab`, `visibilitychange`, unmount, mouse-wheel takeover, or scroll bounds; `PageUp`/`PageDown` scroll ~88% of viewport height and `Home`/`End` jump to page 1 top / last page bottom.
  3. When a visible PDF is open (split or non-minimized popup), plain `ArrowUp`/`ArrowDown` scroll the PDF while `Shift+ArrowUp`/`Shift+ArrowDown` adjust video volume (unmuting when raising above `0`); when no PDF is open or the popup PDF is minimized, plain `ArrowUp`/`ArrowDown` adjust video volume (and minimized popup shows the real PDF title instead of `'PDF Document'`).
  4. Typing in editable inputs (`<input>`, `<textarea>`, `<select>`, `[contenteditable]`, range sliders) never triggers single-key video or PDF shortcuts (fixing `VideoPopup`'s unguarded `window` listener), bare `Space` remains unbound in standalone PDF with no `VideoPopup`, `Ctrl+F` stops toggling fullscreen (invoking the search trigger stub wired in Phase 4), and single-key shortcuts always execute against fresh state without stale closures or `.pdf-viewer-container` focus traps.
  5. Switching between `StandalonePdfViewer` and `VideoPlayer` split view preserves fullscreen state instead of exiting fullscreen, switching videos cleanly resets companion PDF state while preserving `saveProgress` integrity, and Back navigation never lands on a blank player screen.
**Plans:** 2/2 complete (`02-01-PLAN.md`, `02-02-PLAN.md`)
Plans:
- [x] `02-01-PLAN.md` — Wave 1: `usePdfScrollController`, `useLatestRef`, `src/utils/keyboard.ts`, `getBaseName`, and `forwardRef<PdfCanvasViewerHandle>` through `PdfCanvasViewer` and `PdfViewer`
- [x] `02-02-PLAN.md` — Wave 2: Centralized `document` `keydown`/`keyup` routers in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx`, `[` / `]` speed shortcuts, video-switch/save fixes, `appStore.ts` fullscreen/history safety, minimized popup restore fix, packaged rebuild, and human smoke test
**UI hint**: yes

*Implementation Notes (target: 2–3 plans):*
- **Suggested plan slices:** (1) `src/utils/keyboard.ts`, `useLatestRef.ts`, `usePdfScrollController.ts`, `forwardRef<PdfCanvasViewerHandle>` & `VideoPopupHandle`; (2) Centralized `document` `keydown`/`keyup` routers in `VideoPlayer.tsx` & `StandalonePdfViewer.tsx` (fixing `Ctrl+F` bare-`f` bug, `VideoPopup` unguarded listener, stale `useCallback` deps, `.pdf-viewer-container` focus trap, video-switch reset, minimized popup title) plus `appStore.ts` `isFullscreen()` guard and `viewHistory` deduplication.
- **Note on `Ctrl+F` handoff:** Phase 2 eliminates the `Ctrl+F` → fullscreen bug and routes `Ctrl+F` to a `PdfCanvasViewerHandle.openSearch()` hook; Phase 4 delivers the visible find bar (`SRCH-01`).
- **Do not touch:** `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.

### Phase 3: Reading Controls Toolbar (Zoom, Fit & Page Navigation)
**Goal:** Equip the shared PDF viewer with compact, resize-safe reading controls — zoom (`25%–400%` + presets + keyboard zoom), Fit Width / Fit Page modes, focal scroll anchoring, synced page indicator with editable jump-to-page input, and `300px`-ready popup header/resize ergonomics.
**Mode:** mvp
**Depends on:** Phase 2
**Requirements:** VIEW-01, VIEW-02, VIEW-03, VIEW-04, VIEW-05
**Success Criteria** (what must be TRUE):
  1. User can zoom in/out via toolbar `-`/`+` buttons, zoom preset selector, `Ctrl+=`/`Ctrl++`/`Ctrl+-`, and bare `+`/`=`/`-` (outside editable inputs), clamping cleanly to `25%–400%`, stepping from the current effective scale, and preventing Electron full-window Chromium zoom.
  2. User can toggle between **Fit Width** (default for `row` split, popup, and standalone) and **Fit Page** (default for `col` top/bottom split), press `Ctrl+0` to reset to fit mode, and see pages recalculate smoothly on pane/window resize without blank canvas flashes or scrollbar width oscillation (`ResizeObserver` drag debounce, `scrollbar-gutter: stable`).
  3. User retains their reading focal point (same page and relative vertical position) across zoom changes, Fit Width/Fit Page toggles, and split/popup/window resizes.
  4. User sees the current page number synced with scroll position (clamped to `1` at top and `numPages` at bottom) and can click/type into a select-on-focus editable jump-to-page input (`3 / 42`) that jumps on `Enter` (clamped to `[1, numPages]`) and reverts on `Escape`/`blur`.
  5. Reading controls stay compact and usable down to the `300px` popup minimum width, and interacting with header buttons never triggers popup dragging (`stopPropagation()` on controls, safe viewport drag/resize bounds).
**Plans:** 2/2 complete (`03-01-PLAN.md`, `03-02-PLAN.md`)
Plans:
- [x] `03-01-PLAN.md` — Wave 1: Pure zoom/anchor/page-sync math, `PdfToolbar.tsx`, `PdfCanvasViewer.tsx` core (zoom, fit, focal anchoring, `100ms` debounced `ResizeObserver`, `scrollbarGutter: 'stable'`), and keyboard zoom helpers in `src/utils/keyboard.ts`
- [x] `03-02-PLAN.md` — Wave 2: Wire keyboard zoom & Layer 1/3 `Escape` in `VideoPlayer.tsx` / `StandalonePdfViewer.tsx`, `PdfViewer.tsx` hygiene, clamped corner popup resize handle, packaged rebuild, and blocking human smoke test (Assumption A1 PASSED: PDF-only zoom)
**UI hint**: yes

*Implementation Notes (target: 2 plans):*
- **Suggested plan slices:** (1) `src/components/pdf/PdfToolbar.tsx`, midline O(log N) page sync + select-on-focus draft jump input, zoom presets/`Ctrl+=`/`-`/`0`/bare keys, Fit Width / Fit Page defaults by `layoutDir` (`hasUserOverriddenZoom` flag), and focal scroll anchoring; (2) `ResizeObserver` debounce/preview during `isResizing`, `scrollbar-gutter: stable`, `300px` popup layout polish, `stopPropagation()` on all `PdfViewer` header buttons, and safe popup drag/resize bounds.
- **Do not touch:** `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.

### Phase 4: In-PDF Text Search & Packaged Windows Offline Verification
**Goal:** Deliver a compact `Ctrl+F` in-PDF find bar with lazy cancellable literal search, safe match highlighting, auto-scroll to unmounted virtualized pages, and strict 5-layer `Escape` handling — and close the milestone with a dedicated packaged Windows offline verification & edge-case hardening gate on `release/win-unpacked/Study Planner.exe`.
**Mode:** mvp
**Depends on:** Phase 3
**Requirements:** SRCH-01, SRCH-02, SRCH-03, SRCH-04, SRCH-05
**Success Criteria** (what must be TRUE):
  1. Pressing `Ctrl+F` (or clicking the toolbar search icon) opens a compact floating find bar docked cleanly below the viewer header (clearing Electron's 36 px `titleBarOverlay` without overlapping video controls), showing `Searching…`, `X of Y`, or `0 of 0` for zero-text/scanned PDFs, and safely matching literal substrings including regex metacharacters (`C++`, `f(x)`, `a & b`) without errors.
  2. User navigates matches with wrap-around via buttons or `Enter`/`Shift+Enter`, starting near the current page, and the viewer automatically scrolls the active match into comfortable viewport view even when the target page was previously virtualized/unmounted.
  3. All visible matches are softly highlighted and the active match is distinctly highlighted with zero HTML injection/mangling, no broken text layout, and no loss of active user text selection when stepping between matches (using the spike-chosen `CSS.highlights` API or query-memoized HTML-escaped `<mark>` renderer).
  4. Pressing `Escape` executes one strict layered dismissal at a time: (1) cancel page-jump edit → (2) close search bar & clear highlights → (3) close open dropdown/modal → (4) close PDF pane in `VideoPlayer` → (5) exit/back.
  5. Packaged Windows offline verification gate passes on `release/win-unpacked/Study Planner.exe` with network disconnected (airplane mode): real Web Worker confirmed, 200+ page textbook + concurrent 1080p video stress test smooth, Windows 125%–200% DPI scaling clean, special-char (`C# & 100%?.pdf`) + non-ASCII/CJK + scanned PDFs verified, full keyboard/Alt-Tab/`Escape`/fullscreen/Back-nav matrix green, and `npx tsc --noEmit` on `src` clean — with deferred `electron/main.ts` / packaging hardening logged for follow-up.
**Plans:** 2/2 complete (`04-01-PLAN.md`, `04-02-PLAN.md`)
Plans:
- [x] `04-01-PLAN.md` — Wave 1: `pdfSearch.ts` (`CSS.highlights` + literal batched search), `::highlight()` rules in `src/index.css`, floating `PdfSearchBar.tsx`, `PdfToolbar.tsx` Search icon, and `PdfCanvasViewer.tsx` integration with two-phase auto-scroll
- [x] `04-02-PLAN.md` — Wave 2: Full static/offline asset gates, `04-V2-HANDOFF.md`, `electron-builder --dir` rebuild, and blocking packaged Windows offline verification matrix (`SRCH-01..05` & `PDFE-07`) — approved
**UI hint**: yes

*Research & Verification Gate Notes (target: 3 plans):*
- **Research/spike flag:** Short upfront spike comparing Chromium 130 `CSS.highlights` (`Highlight`/`Range`) vs query-memoized HTML-escaped `customTextRenderer` `<mark>` (verifying cross-span textbook phrases, virtualized page mount/unmount timing, selection preservation, and scroll-to-match centering).
- **Suggested plan slices:** (1) Highlighting spike + `src/components/pdf/pdfSearch.ts` (lazy cancellable batched `getTextContent()`, literal `indexOf`, safe highlighting); (2) `src/components/pdf/PdfSearchBar.tsx` (header + `titleBarOverlay` clearance, wrap navigation, unmounted-page auto-scroll, full 5-layer `Escape` stack); (3) **Dedicated Packaged Windows Offline Verification & Edge-Case Hardening Gate** on `release/win-unpacked/Study Planner.exe` (offline airplane-mode checks, 200+ page + 1080p video, DPI 125%–200%, special-char/CJK/scanned PDFs, keyboard/Alt-Tab/`Escape`/fullscreen/Back matrix, `tsc --noEmit` on `src`, targeted fixes, and v2 `electron/main.ts` handoff note).
- **Deferred post-commit handoff (out of scope for v1):** `sp-media://` HTTP `206` protocol (`webSecurity: true`), `will-navigate` / `setWindowOpenHandler`, `window:setFullscreen` IPC, `tsconfig.node.json` `TS6310` fix, and excluding unused native `canvas` binaries from installer output (after Factory Reset edits are committed).
- **Do not touch:** `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Offline PDF Engine & Virtualized Core | 2/2 | Complete | 2026-12-27 |
| 2. Unified Keyboard Router & Focus-Independent Smooth Scroll | 2/2 | Complete | 2026-12-27 |
| 3. Reading Controls Toolbar (Zoom, Fit & Page Navigation) | 2/2 | Complete | 2026-12-27 |
| 4. In-PDF Text Search & Packaged Windows Offline Verification | 2/2 | Complete | 2026-12-27 |

## Coverage Summary

- **Total v1 requirements:** 24
- **Mapped:** 24/24 (100%)
- **Unmapped:** 0
- **Duplicates:** 0

| Phase | Requirements | Count |
|-------|--------------|-------|
| Phase 1 | `PDFE-01`, `PDFE-02`, `PDFE-03`, `PDFE-04`, `PDFE-05`, `PDFE-06`, `PDFE-07` | 7 |
| Phase 2 | `KNAV-01`, `KNAV-02`, `KNAV-03`, `KNAV-04`, `KNAV-05`, `KNAV-06`, `KNAV-07` | 7 |
| Phase 3 | `VIEW-01`, `VIEW-02`, `VIEW-03`, `VIEW-04`, `VIEW-05` | 5 |
| Phase 4 | `SRCH-01`, `SRCH-02`, `SRCH-03`, `SRCH-04`, `SRCH-05` | 5 |

---
*Roadmap created: 2026-12-27*
*Last updated: 2026-12-27*
