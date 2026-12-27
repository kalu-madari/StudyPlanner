# Requirements: Study Planner — Offline Embedded PDF Viewer

**Defined:** 2026-12-27
**Core Value:** Pressing Up/Down arrow keys reliably and smoothly scrolls the active PDF anywhere a PDF is open (standalone, split, or popup) without requiring focus inside the PDF pane or accidentally hijacking video volume.

## v1 Requirements

Requirements for this milestone. Each maps to exactly one roadmap phase.

### PDF Engine & Rendering

- [x] **PDFE-01**: App pins `pdfjs-dist` to exact `4.8.69` matching `react-pdf` `9.2.1` (single deduplicated copy in `node_modules`) so the API and worker versions match with no startup mismatch error.
- [x] **PDFE-02**: App renders PDFs completely offline via locally bundled `pdf.worker.min.mjs`, `cmaps/`, and `standard_fonts/` (zero CDN requests) inside both Vite dev (`http://localhost:5173`) and packaged Windows `electron-builder` builds (`release/win-unpacked/Study Planner.exe`), verified to use a real Web Worker (not main-thread fake worker fallback).
- [x] **PDFE-03**: User views local PDFs through one shared `react-pdf` viewer component across standalone (`src/components/StandalonePdfViewer.tsx`), split-screen (`src/components/PdfViewer.tsx`), and floating popup (`src/components/PdfViewer.tsx`) modes with no Chromium `<iframe>` remaining.
- [x] **PDFE-04**: User can open local PDFs whose paths contain spaces, `#`, `?`, `%`, or non-ASCII characters without load failures (safe renderer-side `file:///` encoding without modifying `electron/main.ts`).
- [x] **PDFE-05**: User can smoothly scroll large PDFs (100–500 pages) alongside concurrent HTML5 video playback via virtualized/windowed `<Page>` rendering (cached intrinsic page dimensions, `±2` overscan, `devicePixelRatio` capped at `2`).
- [x] **PDFE-06**: User sees clear loading, error, and empty/scanned-PDF states (wrapped in an error boundary) instead of a blank pane when a PDF is loading, missing, corrupted, or password-protected.
- [x] **PDFE-07**: User can select and copy text from rendered PDF pages in standalone, split, and popup modes (`TextLayer.css` imported, overriding `VideoPlayer` root `select-none`, plain `Ctrl+C` preserved, `renderAnnotationLayer={false}` in v1).

### Scrolling & Keyboard Navigation

- [x] **KNAV-01**: Pressing `ArrowUp`/`ArrowDown` smoothly scrolls the active PDF continuously regardless of whether focus is on the PDF pane, video pane, or toolbar controls (never requiring a click inside the PDF first).
- [x] **KNAV-02**: Holding `ArrowUp`/`ArrowDown` accelerates smooth continuous scrolling via a delta-time normalized `requestAnimationFrame` loop with short release decay, clearing cleanly on key release, `blur`, `visibilitychange`, unmount, mouse-wheel takeover, or scroll bounds (`scroll-behavior: auto` on scroll container).
- [x] **KNAV-03**: Pressing `PageUp`/`PageDown` scrolls by ~88% of viewport height (keeping reading overlap), and pressing `Home`/`End` jumps to page 1 top / last page bottom when no editable input is focused.
- [x] **KNAV-04**: When a visible PDF is open (split or non-minimized popup), plain `ArrowUp`/`ArrowDown` scroll the PDF and `Shift+ArrowUp`/`Shift+ArrowDown` adjust video volume (unmuting when raising above 0); when no PDF is open or the popup PDF is minimized, plain `ArrowUp`/`ArrowDown` continue adjusting video volume.
- [x] **KNAV-05**: Typing in editable inputs (`<input>`, `<textarea>`, `<select>`, `[contenteditable]`, range sliders) never triggers single-key video or PDF shortcuts (fixing `VideoPopup`'s unguarded `window` listener while keeping `Ctrl+F` and `Escape` handled properly); bare `Space` remains unbound in standalone PDF when no `VideoPopup` is open.
- [x] **KNAV-06**: Pressing `Ctrl+F` opens/focuses PDF search instead of toggling fullscreen (fixing bare `f` modifier checks in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx`), and single-key shortcuts operate on fresh state via centralized view-level listeners (fixing `VideoPlayer.tsx` stale `useCallback` deps, `.pdf-viewer-container` focus trap, video-switch reset, and minimized popup label).
- [x] **KNAV-07**: Switching between `StandalonePdfViewer` and `VideoPlayer` split view preserves fullscreen state instead of unexpectedly exiting fullscreen, and Back navigation never lands on a blank player screen (`isFullscreen()` guard and `viewHistory` deduplication in `src/stores/appStore.ts`).

### Zoom, Fit & Page Navigation

- [x] **VIEW-01**: User can zoom in/out via toolbar `-`/`+` buttons, zoom preset selector, `Ctrl+=`/`Ctrl++`/`Ctrl+-`, and bare `+`/`=`/`-` (outside editable inputs), clamping to `25%–400%`, stepping from the current effective scale, and preventing Electron full-window Chromium zoom.
- [x] **VIEW-02**: User can switch between **Fit Width** (default for `row` split, popup, and standalone) and **Fit Page** (default for `col` top/bottom split), with `Ctrl+0` resetting to fit mode and responsive recalculation on pane/window resize (`ResizeObserver` debounced during drags, `scrollbar-gutter: stable`).
- [x] **VIEW-03**: User retains their reading focal point (same page and relative vertical position) across zoom, fit-mode toggle, and pane resize changes.
- [x] **VIEW-04**: User sees the current page number synced with scroll position (top clamped to `1`, bottom clamped to `numPages`) and can click/type into a select-on-focus editable jump-to-page input (`3 / 42`) that jumps on `Enter` (clamped to `[1, numPages]`) and reverts on `Escape`/`blur`.
- [x] **VIEW-05**: Reading controls stay compact and usable down to the `300px` popup minimum width, and header buttons never trigger popup dragging (`stopPropagation()` on controls, safe popup drag/resize bounds).

### In-PDF Text Search

- [x] **SRCH-01**: User can open a compact floating find bar with `Ctrl+F` (or toolbar icon) docked cleanly below the viewer header (clearing Electron's 36 px `titleBarOverlay`) without overlapping video controls.
- [x] **SRCH-02**: App extracts PDF page text lazily and cancellably off the critical render path, handles zero-text/scanned PDFs gracefully (`0 of 0`), and executes case-insensitive literal substring search safely (never crashing on regex metacharacters like `C++` or `f(x)`).
- [x] **SRCH-03**: User sees match status (`Searching…`, `X of Y`, or `0 of 0`), navigates matches with wrap-around via buttons or `Enter`/`Shift+Enter`, starts near the current page, and auto-scrolls the active match into comfortable viewport view even when the target page is virtualized/unmounted.
- [x] **SRCH-04**: Search highlights all visible matches softly and the active match distinctly without HTML injection/mangling (HTML-escaped `<mark>` renderer memoized on query only, or verified Chromium 130 `CSS.highlights`), without breaking text layout, and without wiping active user text selection when stepping between matches.
- [x] **SRCH-05**: Pressing `Escape` follows a strict layered priority stack: (1) cancel page-jump edit → (2) close search bar & clear highlights → (3) close open dropdown/modal → (4) close PDF pane in `VideoPlayer` → (5) exit/back.

## v2 Requirements

Deferred polish items — tracked here, not in the current milestone roadmap.

### Reading Polish & Persistence

- **POL-01**: Per-PDF remembered last page and zoom/fit mode in renderer `localStorage` (survives popup minimize/restore and app restarts without modifying `JsonDB`).
- **POL-02**: `Ctrl` + Mouse Wheel PDF zoom (center- or cursor-anchored) with brief corner volume/zoom HUD toast.
- **POL-03**: `Shift+ArrowUp`/`Shift+ArrowDown` volume control parity inside `StandalonePdfViewer`'s floating `VideoPopup`.
- **POL-04**: Cross-span / line-break / soft-hyphen (`\u00AD`) normalized search matching across split PDF text items.
- **POL-05**: Match-case / whole-word search toggles and pre-filling `Ctrl+F` query from active PDF text selection.

### Main-Process & Packaging Hardening (Post-Commit Follow-Up)

- **SEC-01**: Custom privileged `sp-media://` protocol with HTTP `206` range streaming for 200+ MB PDFs, removing `webSecurity: false`.
- **SEC-02**: `will-navigate` / `setWindowOpenHandler` guards enabling safe clickable `AnnotationLayer` links and Document Outline / Table of Contents drawer.
- **SEC-03**: Explicit `window:setFullscreen(enabled)` IPC channel, `tsconfig.node.json` `TS6310` fix, and excluding unused native `canvas` binaries from installer output.

## Out of Scope

Explicitly excluded from this milestone to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Uncommitted Factory Reset changes (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`) | Unrelated working-tree changes explicitly left untouched |
| Uncommitted Expo/EAS config stubs (`app.json`, `eas.json`) | Unrelated mobile stubs with no mobile codebase |
| PDF annotations, highlights, ink drawing, editing, or export | Not required for reading/study playback; adds storage and coordinate complexity |
| Remote/CDN `pdfjs-dist` worker, cMaps, or standard fonts | Violates offline-first desktop requirement and breaks offline Windows installs |
| Two-page spread view, page rotation, scrollbar match minimap | Deferred v2+ enhancements beyond current reading needs |
| Bare `Space` scrolling in standalone PDF (no `VideoPopup`) | Explicitly kept unbound to avoid surprises when toggling `VideoPopup` |
| Electron 33 runtime upgrade | Unrelated major runtime migration outside PDF viewer scope |
| Broad refactoring of `RoutineManager`, `ReminderArea`, `JsonDB`, `Dashboard` | Keep milestone tightly scoped to PDF viewer and keyboard scrolling |

## Traceability

Mapped 100% to 4 coarse MVP phases on 2026-12-27.

| Requirement | Phase | Status |
|-------------|-------|--------|
| PDFE-01 | Phase 1 | Complete |
| PDFE-02 | Phase 1 | Complete |
| PDFE-03 | Phase 1 | Complete |
| PDFE-04 | Phase 1 | Complete |
| PDFE-05 | Phase 1 | Complete |
| PDFE-06 | Phase 1 | Complete |
| PDFE-07 | Phase 1 | Complete |
| KNAV-01 | Phase 2 | Complete |
| KNAV-02 | Phase 2 | Complete |
| KNAV-03 | Phase 2 | Complete |
| KNAV-04 | Phase 2 | Complete |
| KNAV-05 | Phase 2 | Complete |
| KNAV-06 | Phase 2 | Complete |
| KNAV-07 | Phase 2 | Complete |
| VIEW-01 | Phase 3 | Complete |
| VIEW-02 | Phase 3 | Complete |
| VIEW-03 | Phase 3 | Complete |
| VIEW-04 | Phase 3 | Complete |
| VIEW-05 | Phase 3 | Complete |
| SRCH-01 | Phase 4 | Complete |
| SRCH-02 | Phase 4 | Complete |
| SRCH-03 | Phase 4 | Complete |
| SRCH-04 | Phase 4 | Complete |
| SRCH-05 | Phase 4 | Complete |

**Coverage:**
- v1 requirements: 24 total
- Mapped to phases: 24
- Unmapped: 0

---
*Requirements defined: 2026-12-27*
*Last updated: 2026-12-27 after roadmap creation*
