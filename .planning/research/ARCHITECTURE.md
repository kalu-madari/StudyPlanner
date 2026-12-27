# Architecture Research

**Domain:** Embedded Offline PDF Viewer (`react-pdf` 9.2.1 / `pdfjs-dist` 4.8.69) in Electron 33 + React 18 + Zustand 5 Desktop App (Study Planner)
**Researched:** 2026-12-27
**Confidence:** HIGH

## Standard Architecture

### System Overview

Study Planner mounts **one** active media view at a time via `switch (currentView)` with `key={currentView}` in `src/App.tsx:86`. Because `VideoPlayer` and `StandalonePdfViewer` are mutually exclusive routes, the cleanest architecture is a **single shared `PdfCanvasViewer` core** wrapped by two thin shells (`PdfViewer` and `StandalonePdfViewer`), with **all global `keydown`/`keyup` ownership centralized in the active top-level view** rather than split across child widgets.

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                   Global App Shell & Store (Zustand 5)                     │
│  src/App.tsx (key={currentView})  ◄──►  src/stores/appStore.ts             │
│  Owns ONLY routing & active media entry:                                   │
│    videoPlayer | pdfPlayer | openVideo | closeVideo | openPdf | closePdf   │
└───────────────────┬────────────────────────────────────┬───────────────────┘
                    │ route: 'video-player'              │ route: 'pdf-viewer'
                    ▼                                    ▼
┌────────────────────────────────────┐  ┌────────────────────────────────────┐
│      src/components/VideoPlayer    │  │ src/components/StandalonePdfViewer │
│  • Single document keydown/keyup   │  │  • Single document keydown/keyup   │
│    listener (via useLatestRef)     │  │    listener (via useLatestRef)     │
│  • Split/popup lifecycle, divider  │  │  • Full header, folder dropdowns,  │
│    drag, minimize, completion modal│  │    fullscreen, optional VideoPopup │
│  • Holds pdfViewerRef              │  │  • Holds pdfViewerRef + popupRef   │
└───────────────┬────────────────────┘  └──────────┬──────────────────┬──────┘
                │ forwardRef(PdfCanvasViewerHandle)│                  │ ref
                ▼                                  │                  ▼
┌────────────────────────────────────┐             │  ┌──────────────────────┐
│       src/components/PdfViewer     │             │  │ VideoPopup (local)   │
│  • Compact drag/minimize/close hdr │             │  │ NO window keydown    │
│  • Maps layoutDir -> initialFitMode│             │  │ exposes handle ref   │
│    ('col'→fit-page, else fit-width)│             │  │ (togglePlay, skip,   │
└───────────────┬────────────────────┘             │  │  adjustVolume)       │
                │                                  │  └──────────────────────┘
                └────────────────┬─────────────────┘
                                 ▼
┌────────────────────────────────────────────────────────────────────────────┐
│              Shared PDF Core: src/components/pdf/*                         │
│                                                                            │
│  ┌───────────────────────────┐   ┌──────────────────────────────────────┐  │
│  │ pdfWorker.ts (bootstrap)  │   │ PdfToolbar.tsx   &   PdfSearchBar.tsx│  │
│  │ • Sets workerSrc locally  │   │ • Zoom (-/+/%)       • Ctrl+F input  │  │
│  │ • Imports TextLayer.css   │   │ • FitWidth/FitPage   • Match X / Y   │  │
│  │ • Version-match assertion │   │ • Page N / M jump    • Prev / Next   │  │
│  └─────────────┬─────────────┘   └──────────────────┬───────────────────┘  │
│                ▼                                    ▼                      │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ PdfCanvasViewer.tsx (forwardRef<PdfCanvasViewerHandle>)              │  │
│  │ • Calls usePdfSource(filePath) (IPC getPdfUrl + safe file:/// encode)│  │
│  │ • Owns ephemeral state: numPages, pageMetrics, zoom, fitMode, search │  │
│  │ • <Document> + virtualized <Page> window (select-text, DPR <= 2)     │  │
│  │ • ResizeObserver (rAF/debounced when isResizing)                     │  │
│  │ • Hooks: usePdfScrollController (rAF tap + hold acceleration)        │  │
│  └──────────────────┬───────────────────────────────────┬───────────────┘  │
│                     ▼                                   ▼                  │
│          pdfVirtualizer.ts                        pdfSearch.ts             │
│    (prefix sums, binary search,              (PDFDocumentProxy text index, │
│     fit/scale & scroll preservation)          cross-item match, escaped    │
│                                               <mark> customTextRenderer)   │
└────────────────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼ (local file:/// + offline Vite worker)
┌────────────────────────────────────────────────────────────────────────────┐
│  Electron 33 Renderer Sandbox (webSecurity: false) + Main Process IPC      │
│  window.electronAPI.getPdfUrl(filePath)  (no changes needed in main.ts)    │
└────────────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Location / Ownership |
|-----------|----------------|----------------------|
| `pdfWorker.ts` | Side-effect bootstrap imported once before `<Document>`; binds `pdfjs.GlobalWorkerOptions.workerSrc` to the Vite-bundled local worker asset matching `react-pdf`'s `pdfjs-dist` (`4.8.69`), imports `TextLayer.css` (and `AnnotationLayer.css` if links enabled), guards against API/worker version mismatch | `src/components/pdf/pdfWorker.ts` |
| `pdfFileUrl.ts` | Converts `file:///` paths returned by `window.electronAPI.getPdfUrl` into safe fetchable URLs (encodes spaces, `#`, `?`, `%`, unicode without breaking Windows drive letters `C:/`) | `src/components/pdf/pdfFileUrl.ts` |
| `usePdfSource` | Shared async IPC loader with `cancelled` guard so rapid PDF switching never flashes a stale document or drops the viewer shell | `src/components/pdf/usePdfSource.ts` (or inline in `PdfCanvasViewer.tsx`) |
| `pdfVirtualizer.ts` | Pure math: intrinsic page dimensions (`scale: 1`), pixel height calculation per `fitMode`/`zoom`, prefix-sum `topOffsets`, O(log N) binary search for visible `[start, end]` range and active page number, focal scroll restoration across scale changes | `src/components/pdf/pdfVirtualizer.ts` |
| `pdfSearch.ts` | Pure/async helpers: cancellable lazy `page.getTextContent()` indexing on `PDFDocumentProxy`, concatenated page text with `[itemStart, itemEnd]` offset map, case-insensitive match list across unmounted pages, HTML-escaped `<mark>` renderer for `customTextRenderer` | `src/components/pdf/pdfSearch.ts` |
| `PdfToolbar.tsx` | Compact reading controls bar shared across standalone, split, and popup views: page indicator + editable jump-to-page input, zoom out/in/percentage reset, Fit Width / Fit Page toggle, search trigger button | `src/components/pdf/PdfToolbar.tsx` |
| `PdfSearchBar.tsx` | Overlay/inline search bar triggered by `Ctrl+F`: query input, indexing indicator, `matchIdx / total`, prev/next buttons, close button; handles `Enter`/`Shift+Enter`/`Escape` locally with `stopPropagation()` | `src/components/pdf/PdfSearchBar.tsx` |
| `PdfCanvasViewer.tsx` | Core reusable viewer (`forwardRef<PdfCanvasViewerHandle>`). Mounts `<Document>`, virtualized `<Page>` window with `select-text`, `ResizeObserver`, `PdfToolbar`, `PdfSearchBar`, loading/error UI, and wires `usePdfScrollController` | `src/components/pdf/PdfCanvasViewer.tsx` |
| `usePdfScrollController.ts` | Manages smooth `requestAnimationFrame` scrolling on `ArrowUp`/`ArrowDown` (responsive tap step + accelerated continuous scroll while held), `PageUp`/`PageDown`/`Home`/`End`, and guaranteed cancellation on `keyup`, `blur`, `visibilitychange`, or unmount | `src/hooks/usePdfScrollController.ts` |
| `useLatestRef.ts` | Tiny ref-sync hook so a single `document` `keydown`/`keyup` listener registered once per view always reads fresh state/callbacks without stale closures or listener churn | `src/hooks/useLatestRef.ts` |
| `keyboard.ts` | Shared `isEditableTarget(target)` guard covering `<input>`, `<textarea>`, `<select>`, `[contenteditable]`, `[role="textbox"]`, `[role="combobox"]`, `[role="listbox"]` plus modifier helper `hasNoActionModifiers(e)` | `src/utils/keyboard.ts` |
| `PdfViewer.tsx` | Thin `forwardRef` wrapper for `VideoPlayer` split and popup modes: compact draggable header (`select-none`), minimize/close buttons, derives `initialFitMode` from `layoutDir` (`'col'` → `'fit-page'`, else `'fit-width'`), passes `isResizing` | `src/components/PdfViewer.tsx` (existing, refactored) |
| `StandalonePdfViewer.tsx` | Full-viewport route shell: full header, folder Video/PDF dropdowns, fullscreen toggle, floating `VideoPopup` (with imperative `VideoPopupHandle` and **zero** global listeners), and the single `document` `keydown`/`keyup` router | `src/components/StandalonePdfViewer.tsx` (existing, refactored) |
| `VideoPlayer.tsx` | Video playback shell: split/popup layout state, divider drag, minimize/close, completion modal, and the single `document` `keydown`/`keyup` router dispatching to `pdfViewerRef` when `isPdfActive` | `src/components/VideoPlayer.tsx` (existing, targeted edits) |
| `useAppStore` | Retains ONLY app/route/media-selection state (`pdfPlayer`, `videoPlayer`, `openVideo`, `closeVideo`, `openPdf`, `closePdf`). Reading state (scroll, zoom, search, page) stays local to `PdfCanvasViewer` | `src/stores/appStore.ts` (existing, minimal fullscreen guard) |

## Recommended Project Structure

```text
src/
├── components/
│   ├── pdf/                          # New cohesive PDF subsystem
│   │   ├── pdfWorker.ts              # Offline worker + CSS bootstrap (matches react-pdf's pdfjs 4.8.69)
│   │   ├── pdfFileUrl.ts             # Safe file:/// URL encoder (handles spaces, #, ?, %)
│   │   ├── pdfVirtualizer.ts         # Prefix-sum offsets, binary search, fit/zoom math (pure TS)
│   │   ├── pdfSearch.ts              # Lazy PDFDocumentProxy text index + escaped <mark> renderer
│   │   ├── PdfToolbar.tsx            # Compact page jump, zoom, fit mode, search trigger
│   │   ├── PdfSearchBar.tsx          # Ctrl+F bar (query, count, prev/next, Esc close)
│   │   ├── PdfCanvasViewer.tsx       # Shared core viewer + PdfCanvasViewerHandle
│   │   └── types.ts                  # PdfFitMode, PageMetric, SearchMatch, PdfCanvasViewerHandle
│   ├── PdfViewer.tsx                 # Existing — refactored to thin wrapper over PdfCanvasViewer
│   ├── StandalonePdfViewer.tsx       # Existing — refactored to wrap PdfCanvasViewer + own keydown
│   └── VideoPlayer.tsx               # Existing — targeted edits for keyboard routing + isResizing
├── hooks/                            # Already exists (currently empty)
│   ├── usePdfScrollController.ts     # rAF tap + hold-accelerated smooth scroll controller
│   └── useLatestRef.ts               # Keeps single document listener free of stale closures
├── utils/
│   └── keyboard.ts                   # Shared isEditableTarget() & modifier guards
└── stores/
    └── appStore.ts                   # Existing — check isFullscreen() before toggleFullscreen()
```

### Structure Rationale

- **`src/components/pdf/`:** Follows the existing `src/components/ui/` subfolder convention while keeping PDF-specific engine code, math, toolbar, and search cleanly grouped instead of cluttering `src/components/` or inflating a single 800-line file.
- **`src/hooks/`:** Uses the repository's existing empty `src/hooks/` directory rather than inventing a new location.
- **Pure TS modules (`pdfVirtualizer.ts`, `pdfSearch.ts`, `pdfFileUrl.ts`, `keyboard.ts`):** Separates deterministic geometry, search matching, URL escaping, and input-target guards from React state so they can be verified cleanly with unit tests later and reused without pulling in DOM/React boilerplate.
- **No changes to uncommitted backend/config files:** Leaves `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, and `eas.json` completely untouched.

## Architectural Patterns

### Pattern 1: Offline Worker Bootstrap Aligned to Nested `pdfjs-dist`

**What:** A dedicated `src/components/pdf/pdfWorker.ts` module imported at the top of `PdfCanvasViewer.tsx` that sets `pdfjs.GlobalWorkerOptions.workerSrc` to a Vite-bundled local worker URL (`?url`) and imports `react-pdf`'s required `TextLayer.css`.

**Critical repo-specific constraint:** Inspecting `node_modules` reveals a **version split**:
- Root `package.json` declares `"pdfjs-dist": "^4.10.38"` → installed at `node_modules/pdfjs-dist` (`4.10.38`).
- `react-pdf@9.2.1` pins `"pdfjs-dist": "4.8.69"` (`node_modules/react-pdf/package.json:58`) → installed at `node_modules/react-pdf/node_modules/pdfjs-dist` (`4.8.69`).
- `node_modules/react-pdf/dist/esm/index.js:12` defaults `pdfjs.GlobalWorkerOptions.workerSrc = 'pdf.worker.mjs'` on import.

Loading the `4.10.38` worker with `react-pdf`'s `4.8.69` API throws a runtime version-mismatch error in PDF.js. **Recommendation:** Pin root `package.json` `"pdfjs-dist"` to exact `"4.8.69"` (matching `react-pdf@9.2.1`) so there is a single hoisted `pdfjs-dist` copy, AND import the worker via Vite's `?url` suffix in `pdfWorker.ts`. (If `package.json` is intentionally not changed, Vite must explicitly resolve the worker from `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.worker.min.mjs?url` — far more fragile than pinning `"4.8.69"`.)

**When to use:** Always — must execute before any `<Document>` mounts. Note `dist/index.html:10-11` already emits relative `./assets/...` paths via Vite/Electron config, so `?url` assets load offline inside `file:///.../dist/index.html` with zero CDN dependency.

```typescript
// src/components/pdf/pdfWorker.ts
import { pdfjs } from 'react-pdf';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjs };
```

**Trade-offs:** Pinning `pdfjs-dist` to `4.8.69` locks PDF.js to `react-pdf@9.2.1`'s exact tested version (eliminating duplicate ~10 MB builds in `node_modules` and eliminating runtime API/worker mismatch). If `cmaps/` or `standard_fonts/` are needed for CJK/scanned PDFs later, copy them locally via Vite static copy into `dist/` — never point `cMapUrl` to a CDN.

### Pattern 2: Windowed Virtualization with Cached Intrinsic Page Metrics

**What:** Render **only** the visible window of `<Page>` components (`overscan = 2` pages above and below the viewport, plus the active search-match page if jumping across the document) inside normal-flow placeholder `<div>` slots sized from cached `scale: 1` page dimensions (`pageMetrics`).

**When to use:** Mandatory for study PDFs (slide decks/textbooks with 100+ pages) running concurrently with HTML5 `<video>` decoding in Electron.

**Why NOT `IntersectionObserver`-only:**
- *Mount-once `IntersectionObserver`* (never unmounting) accumulates hundreds of live `<canvas>` bitmaps when jumping around a textbook, exhausting GPU/VRAM alongside video decoding.
- *Mount/unmount `IntersectionObserver` without prefix-summed heights* makes total `scrollHeight` jump as pages mount/unmount, breaking `Home`/`End`, scrollbar thumb accuracy, and `scrollTop` page jumps.

**How it works:**
1. On `<Document onLoadSuccess={pdf}>`: fetch page 1's `getViewport({ scale: 1 })` immediately to seed all `numPages` entries in `pageMetrics` with a sensible uniform estimate (renders in 1 worker round-trip).
2. Background probe (cancellable via `docGenRef` token): fetch `getViewport({ scale: 1 })` in small batches (e.g., 12 pages per tick) for remaining pages, patching `pageMetrics` as exact sizes arrive (handles mixed portrait/landscape PDFs). Also patch `pageMetrics[i]` on `<Page onLoadSuccess>` if loaded earlier.
3. Derive `effectiveScale` from `(containerWidth, containerHeight, fitMode, manualZoom, referencePageMetric)` using pure functions in `pdfVirtualizer.ts`:
   - `'fit-width'`: `(containerWidth - horizontalPadding) / referenceWidth`
   - `'fit-page'`: `Math.min((containerWidth - hPad) / refWidth, (containerHeight - vPad) / refHeight)`
   - `'manual'`: `manualZoom` (clamped e.g. `0.25` to `4.0`)
4. Compute prefix sums `topOffsets[i]` and `totalHeight` deterministically for all pages (including unmounted placeholders).
5. Use binary search on `topOffsets` against `[scrollTop - overscanPx, scrollTop + clientHeight + overscanPx]` to pick `visibleRange = [start, end]`, and against `scrollTop + clientHeight * 0.4` for `currentPage`.
6. Pass `devicePixelRatio={Math.min(window.devicePixelRatio || 1, 2)}` and `renderAnnotationLayer={false}` (or keep links disabled/minimal in Phase 1) on `<Page>` to bound memory and raster cost alongside video playback.
7. Wrap the page list container in **`select-text`** to override `VideoPlayer.tsx:839`'s ancestor `select-none`.

```typescript
// src/components/pdf/types.ts
export type PdfFitMode = 'fit-width' | 'fit-page' | 'manual';

export interface PageMetric {
  width: number;   // PDF points at scale = 1 (rotation applied)
  height: number;  // PDF points at scale = 1 (rotation applied)
}

export interface PdfCanvasViewerHandle {
  handleNavigationKeyDown: (e: KeyboardEvent) => boolean;
  handleNavigationKeyUp: (e: KeyboardEvent) => void;
  stopScrolling: () => void;
  openSearch: () => void;
  closeSearch: () => boolean;
  isSearchOpen: () => boolean;
  goToPage: (pageNumber: number) => void;
}
```

**Trade-offs:** ~120 lines of pure code in `pdfVirtualizer.ts` with zero extra npm dependencies (`react-window`/`@tanstack/react-virtual` not needed for a single vertical stack of variable-height PDF pages).

### Pattern 3: Centralized View-Level Keyboard Router (Zero Child Global Listeners)

**What:** Eliminate competing `document`/`window` `keydown` listeners across `VideoPlayer`, `StandalonePdfViewer`, `PdfCanvasViewer`, and `VideoPopup`. **Only the active top-level view registers one `document` `keydown` listener and one `keyup` listener** (plus `window` `blur` / `visibilitychange` to cancel hold-scrolling).

**Current bugs this directly fixes:**
1. `VideoPlayer.tsx:342` bails out when `.pdf-viewer-container` has focus — preventing unified keyboard scrolling after clicking inside the PDF.
2. `VideoPlayer.tsx:366` and `StandalonePdfViewer.tsx:194-196` handle `'f'`/`'F'` **without** checking `!e.ctrlKey && !e.metaKey && !e.altKey`, so pressing **`Ctrl+F` currently toggles fullscreen!**
3. `VideoPlayer.tsx:359-364` binds plain `ArrowUp`/`ArrowDown` to volume even when a PDF is visible.
4. `VideoPlayer.tsx:372` has an incomplete `useCallback` dependency array (`[isPlaying, volume, isMuted, layoutMode]`), leaving stale closures over `hasNext`, `hasPrev`, `playNext`, `playPrev`, `togglePlay`, `skip`, `toggleMute`, `handleToggleFullscreen`, `handleBack`, and PDF handlers.
5. `StandalonePdfViewer.tsx:88-99` registers a second `window` `keydown` listener inside `VideoPopup` with no `isEditableTarget` guard.
6. `StandalonePdfViewer.tsx:197-199` calls `closePdf()` immediately on `Escape` even if search or `VideoPopup` is open.

```typescript
// src/utils/keyboard.ts
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  const role = target.getAttribute('role');
  return role === 'textbox' || role === 'combobox' || role === 'listbox';
}

export function hasNoModifiers(e: KeyboardEvent): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
}
```

```typescript
// Inside VideoPlayer (same pattern in StandalonePdfViewer) using useLatestRef:
const keyHandlerRef = useLatestRef((e: KeyboardEvent) => {
  const isPdfActive = layoutMode !== 'none' && !!activePdf && !isPopupMinimized;

  // 1. Ctrl/Cmd+F always targets in-PDF search when PDF is active (even from inputs/video)
  if (isPdfActive && (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') {
    e.preventDefault();
    pdfViewerRef.current?.openSearch();
    return;
  }

  // 2. Completion modal or editable input owns keys (search/jump handle Enter/Esc locally)
  if (showCompletionModal || isEditableTarget(e.target)) return;

  // 3. Escape unwinds innermost active UI layer first
  if (e.key === 'Escape') {
    if (isPdfActive && pdfViewerRef.current?.closeSearch()) { e.preventDefault(); return; }
    if (showLayoutMenu || showPdfSelector || showVideoSelector || showSpeedMenu) {
      closeAllMenus(); return;
    }
    if (layoutMode !== 'none') { setLayoutMode('none'); return; }
    handleBack();
    return;
  }

  // 4. Active PDF owns ArrowUp/ArrowDown (plain), PageUp/PageDown, Home/End
  if (isPdfActive && pdfViewerRef.current?.handleNavigationKeyDown(e)) {
    return;
  }

  // 5. Volume: Shift+ArrowUp/Down when PDF active; plain ArrowUp/Down when PDF hidden/minimized
  const volumeUp = isPdfActive ? e.shiftKey && e.key === 'ArrowUp' : !e.shiftKey && e.key === 'ArrowUp';
  const volumeDown = isPdfActive ? e.shiftKey && e.key === 'ArrowDown' : !e.shiftKey && e.key === 'ArrowDown';
  if ((volumeUp || volumeDown) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    adjustVolume(volumeUp ? 0.1 : -0.1);
    return;
  }

  // 6. Plain video shortcuts (guarded against Ctrl/Meta/Alt!)
  if (e.ctrlKey || e.metaKey || e.altKey) {
    // Handle Ctrl+P, Ctrl+Shift+P, Ctrl+Shift+C explicitly here
    return;
  }
  // Space, k, j, l, h, ;, ArrowLeft, ArrowRight, m, f, n, p ...
});
```

**Trade-offs:** Keeping routing in two small explicit dispatchers (one in `VideoPlayer`, one in `StandalonePdfViewer`) avoids building a heavy global shortcut registry or Zustand keybinding bus while guaranteeing zero competing listeners and zero stale closures.

**Critical edge case — minimized popup:** In `VideoPlayer.tsx:638-681`, setting `isPopupMinimized = true` unmounts `<PdfViewer>`. Defining `isPdfActive = layoutMode !== 'none' && !!activePdf && !isPopupMinimized` ensures plain `ArrowUp`/`ArrowDown` cleanly revert to video volume while the popup is minimized, and `stopScrolling()` runs automatically when minimized or closed.

### Pattern 4: Safe Unmounted-Page Text Search (`PDFDocumentProxy` + Memoized Escaped `<mark>`)

**What:** Build the `Ctrl+F` search index directly from `pdf.getPage(p).getTextContent()` (lazy on first search, cached per document instance, cancellable on document switch) rather than querying the DOM or calling `window.find()`.

**Why:** Virtualized pages aren't mounted in the DOM; DOM search silently misses off-screen pages.

**`react-pdf` 9.2.1 caveat verified in `node_modules/react-pdf/dist/esm/Page/TextLayer.js:148,158`:**
1. `TextLayer` writes `child.innerHTML = content;` — so `customTextRenderer` **must HTML-escape** `&`, `<`, `>`, `"`, `'` in `item.str` before inserting `<mark>` tags (critical for CS/math study PDFs containing code snippets or inequalities).
2. `customTextRenderer` is in the `TextLayer` `useEffect` dependency array — so pass `undefined` for pages with zero matches, and memoize a per-page renderer callback keyed by `(pageNumber, matchesVersion, activeMatchId)` so typing/scrolling doesn't cancel and re-render every page's text layer.
3. For matches spanning multiple adjacent `textContent.items`, build a per-page concatenated string alongside `itemRanges: Array<{ itemIndex: number; start: number; end: number }>` so partial highlights land accurately on each spanned item.
4. When navigating to a match on an unmounted page, first call `scrollToPage(match.pageNumber)` so the virtualizer mounts that page, then scroll the active `mark[data-pdf-match-active="true"]` into view (`block: 'center'`) once rendered.

### Pattern 5: Resize-Safe Fit Mode & Focal Scroll Preservation

**What:** Track `hasUserOverriddenZoom` (reset when `documentKey` / `pdfEntry.id` changes) and debounce `ResizeObserver` canvas re-rasterization while dragging the split divider or resizing the popup (`isResizing` prop).

**Details:**
- `PdfViewer` sets `initialFitMode = layoutDir === 'col' ? 'fit-page' : 'fit-width'` (replacing `PdfViewer.tsx:26`'s `#view=Fit` vs `#view=FitH`). Popup mode omits `layoutDir`, defaulting to `'fit-width'`.
- When the user flips split direction (`row` ↔ `col`) in `VideoPlayer`, `PdfCanvasViewer` follows the updated `preferredFitMode` **unless** `hasUserOverriddenZoom` is `true` (user manually zoomed or picked Fit mode).
- Before any scale change (zoom, fit toggle, finalized resize), record `{ pageIndex, fractionWithinPage }`; after recomputing `topOffsets`, restore `scrollTop = newTopOffsets[pageIndex] + fractionWithinPage * newPageHeight`.
- While `VideoPlayer`'s `isGlobalDragging` is `true` (divider drag) or during continuous CSS popup resize (`VideoPlayer.tsx:660-676`), debounce scale updates by ~120ms so `pdfjs-dist` doesn't thrash canvas allocations at 60Hz while video is decoding.

## Data Flow

### Document Load & Virtualization Flow

```text
User clicks PDF (Standalone or Split/Popup)
    ↓
useAppStore.openPdf / openVideo  ──► checks isFullscreen() before toggleFullscreen()
    ↓
PdfViewer / StandalonePdfViewer renders shell immediately (never returns null while loading)
    ↓
PdfCanvasViewer calls usePdfSource(filePath)
    ↓
window.electronAPI.getPdfUrl(filePath) ──► encodePdfFileUrl() ──► memoized { url }
    ↓
<Document file={fileObj} onLoadSuccess={pdf}>  (uses offline pdfWorker.ts)
    ↓
Seed pageMetrics[0..N-1] from page 1 getViewport({ scale: 1 })
    ├──► Background batched getViewport({ scale: 1 }) updates mixed-size pages
    ▼
pdfVirtualizer computes: effectiveScale, topOffsets[], totalHeight, visibleRange
    ↓
Render placeholder <div>s for all pages; mount <Page> only for visibleRange (+overscan)
```

### State Management Boundary

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Zustand Store (src/stores/appStore.ts) — App/Navigation Scope           │
│   currentView, viewHistory, pdfPlayer, videoPlayer, courseFiles         │
│   (NO scrollTop, NO currentPage, NO zoom, NO searchQuery)               │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ props: fileEntry / layoutDir / onClose
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Host Shell (VideoPlayer.tsx / StandalonePdfViewer.tsx) — Layout Scope   │
│   VideoPlayer: layoutMode, activePdf, customSplit, customDirection,     │
│                isVideoFirst, popupPos/Size, isPopupMinimized,           │
│                isGlobalDragging, showCompletionModal, menus             │
│   Standalone:  popupVideo, isFullscreen, selector dropdowns             │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ forwardRef (PdfCanvasViewerHandle)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ PdfCanvasViewer.tsx — Ephemeral Reading Scope (resets per fileEntry.id) │
│   fileUrl, loadError, numPages, pageMetrics, currentPage, fitMode,      │
│   manualZoom, hasUserOverriddenZoom, isSearchOpen, searchQuery,         │
│   searchMatches, activeMatchIndex, isIndexingSearch                     │
└─────────────────────────────────────────────────────────────────────────┘
```

*Future note (out of scope now):* Persisting per-PDF reading position later only requires adding optional `initialPage?: number` and `onPageChange?: (page: number) => void` props on `PdfCanvasViewer` — no store refactor required.

### Keyboard Event Precedence Matrix

| Key / Combo | Active PDF + Editing Input (search/jump/other) | `VideoPlayer` (PDF visible & not minimized) | `VideoPlayer` (no PDF or popup minimized) | `StandalonePdfViewer` (PDF only) | `StandalonePdfViewer` (`VideoPopup` open) |
|-------------|-----------------------------------------------|---------------------------------------------|------------------------------------------|----------------------------------|-------------------------------------------|
| `Ctrl/Cmd+F` | Focus/select PDF search bar (prevents Chromium find) | Open & focus PDF search bar | Ignored (no PDF) | Open & focus PDF search bar | Open & focus PDF search bar |
| `Escape` | Search input: close search; Jump input: revert & blur | 1. Close search → 2. Close menu → 3. Close PDF pane → 4. Back | 1. Close menu → 2. Back | 1. Close search → 2. Close menu → 3. `closePdf()` | 1. Close search → 2. Close menu → 3. Close `VideoPopup` → 4. `closePdf()` |
| `ArrowUp` / `ArrowDown` | Native input behavior | Smooth PDF scroll (tap + hold accel) | Video volume ±0.1 | Smooth PDF scroll (tap + hold accel) | Smooth PDF scroll (tap + hold accel) |
| `Shift+ArrowUp` / `Shift+ArrowDown` | Native input behavior | Video volume ±0.1 | Video volume ±0.1 (or ignored) | No-op | Popup video volume ±0.1 (optional) |
| `PageUp` / `PageDown` | Native input behavior | PDF viewport step (~90% height) | No-op | PDF viewport step (~90% height) | PDF viewport step (~90% height) |
| `Home` / `End` | Native caret jump | PDF top / bottom | No-op | PDF top / bottom | PDF top / bottom |
| `Space` | Native space char | Video play/pause | Video play/pause | PDF page down (or Shift+Space up) | Popup video play/pause |
| `k`, `j`, `l`, `h`, `;` | Native typing | Video play / seek ±10s / ±30s | Video play / seek ±10s / ±30s | No-op | Popup video play / seek ±10s / ±30s |
| `ArrowLeft` / `ArrowRight` | Native caret move | Video seek ±10s *(see note below)* | Video seek ±10s | Native/optional horizontal PDF scroll | Native/optional horizontal PDF scroll |
| `F` (no Ctrl/Meta/Alt) | Native typing | Toggle fullscreen | Toggle fullscreen | Toggle fullscreen | Toggle fullscreen |
| `m`, `n`, `p`, `Ctrl+P`, `Ctrl+Shift+P/C` | Native typing (unless Ctrl chord) | Existing `VideoPlayer` shortcuts | Existing `VideoPlayer` shortcuts | No-op | No-op |
| `Enter` / `Shift+Enter` | Search: next/prev match; Jump: commit page | Default | Default | Default | Default |

*Trade-off note on `ArrowLeft`/`ArrowRight` in `VideoPlayer`:* Preserves existing video seek muscle memory (`VideoPlayer.tsx:346-347`). Users zoomed far past container width can still pan horizontally via trackpad/scrollbar/shift-wheel without risking broken video seek shortcuts.

### Key Data Flows

1. **Smooth Hold-Scroll Flow (`usePdfScrollController`):**
   - `keydown` (`ArrowUp`/`ArrowDown`, `!e.repeat` starts the loop; repeat events return `true` to suppress browser scroll without restarting timers): records `activeDir = -1 | 1`, `pressStartMs = performance.now()`, fires an immediate smooth tap impulse (or starts velocity ramp), and runs `requestAnimationFrame`.
   - Each frame computes `dt` (clamped `<= 50ms` to avoid jump after GC/frame hitch), ramps speed from base reading speed (e.g., `~420 px/s`) up to accelerated hold speed (e.g., `~1600 px/s` after `~650ms`), and updates `el.scrollTop += activeDir * speed * dt` directly (no React `setState` per frame!).
   - Native `scroll` listener updates `currentPage` via throttled `rAF` binary search — only triggers React re-render when `currentPage` actually changes.
   - `keyup` (matching arrow key), `window` `blur`, `document` `visibilitychange`, or `stopScrolling()` (triggered by jump-to-page, search jump, modal open, popup minimize, or unmount) immediately clears `activeDir` and cancels the `rAF` handle.
2. **Switch from `StandalonePdfViewer` to `VideoPlayer` Split View:**
   - User clicks Split View (`StandalonePdfViewer.tsx:224`) → `useAppStore.openVideo(video, courseId, fileEntry, 'custom', false)`.
   - **Recommended fix in `src/stores/appStore.ts:194,234`:** Replace bare `await window.electronAPI.toggleFullscreen()` with:
     ```typescript
     if (!(await window.electronAPI.isFullscreen())) {
       await window.electronAPI.toggleFullscreen();
     }
     ```
     This prevents accidentally exiting fullscreen when jumping between standalone PDF and video split mode — with **zero** changes to `electron/main.ts` or `electron/preload.ts`!
   - `App.tsx:86`'s `key={currentView}` unmounts `StandalonePdfViewer` (cleaning up its `document` listeners and worker document task) and mounts `VideoPlayer` with `activePdf = fileEntry`.
3. **Search Flow (`Ctrl+F`):**
   - `Ctrl+F` intercepted by active view → `pdfViewerRef.current.openSearch()` → mounts/focuses `PdfSearchBar` and selects existing query text.
   - Debounced query change (~150ms) triggers lazy `ensureTextIndex(pdf)` if not cached (cancellable via `docGenRef`), then computes `SearchMatch[]` across all pages.
   - Active match navigates to `match.pageNumber` (forcing it into the virtual window via `scrollTop`), highlights via memoized page-scoped `customTextRenderer`, and scrolls the active `<mark>` into center view.

## Scaling Considerations

Desktop single-user app — scaling is driven by **PDF page count, page resolution, and concurrent `<video>` decoding**, not concurrent users.

| Document Scale | Architecture Behavior | Memory / Perf Strategy |
|----------------|----------------------|------------------------|
| Small (1–30 pages, lecture notes) | Virtual window mounts visible pages + 2 overscan (~3–6 live `<canvas>` elements); full `pageMetrics` & search index finish in tens of ms | Instant startup; crisp text layer enabled on mounted pages |
| Medium (30–200 pages, slide decks/chapters) | Only ~3–7 `<Page>` components mounted regardless of scroll depth; uniform seed from page 1 + background batched dimension scan | Bounded canvas VRAM alongside 1080p/4K HTML5 `<video>` decode; smooth 60fps `rAF` scroll |
| Large (200–1000+ pages, textbooks) | Same fixed window of live `<Page>`s; O(log N) binary search for visible range and page indicator; lazy cancellable search index (only built when user presses `Ctrl+F`) | No DOM bloat; avoid `window.devicePixelRatio > 2` canvas blowup; zero upfront text indexing unless searching |

### Scaling Priorities

1. **First bottleneck — Canvas VRAM & raster stalls during resize:** Re-rendering 10+ high-DPI canvases on every split-divider `mousemove` frame starves the compositor and drops video frames. **Fix:** Virtualize strictly (`overscan = 2`), cap `devicePixelRatio` at `2`, and debounce `ResizeObserver` scale updates (~120ms) while `isResizing` is active.
2. **Second bottleneck — Full-document search indexing on large textbooks:** Calling `getTextContent()` on 800 pages sequentially without cancellation blocks navigation or leaks work after switching PDFs. **Fix:** Index lazily only when search opens, yield between small batches, check `docGenRef` cancellation token on every page, and run only inside the PDF.js Web Worker (off the UI thread).
3. **Third bottleneck — React re-renders during continuous `rAF` scrolling:** Calling `setScrollTop` in React state every frame stalls smooth arrow scrolling. **Fix:** Mutate `container.scrollTop` imperatively inside `usePdfScrollController`; sync only `visibleRange` (when window indices actually change) and `currentPage` (when page number changes).

## Anti-Patterns

### Anti-Pattern 1: Importing Root `pdfjs-dist` Worker Against `react-pdf`'s Nested API

**What people do:** Write `import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'` while `package.json` declares `pdfjs-dist: ^4.10.38` and `react-pdf@9.2.1` bundles `pdfjs-dist@4.8.69`.
**Why it's wrong:** PDF.js throws a fatal runtime version mismatch error (`API 4.8.69 !== Worker 4.10.38`) and fails to load any PDF.
**Do this instead:** Pin root `pdfjs-dist` to exact `"4.8.69"` in `package.json` (matching `node_modules/react-pdf/package.json:58`) and assert worker setup inside `src/components/pdf/pdfWorker.ts`.

### Anti-Pattern 2: Competing Global `keydown` Listeners Across View, Popup, and Viewer

**What people do:** Add `document.addEventListener('keydown', ...)` inside `PdfCanvasViewer`, keep `window.addEventListener('keydown', ...)` inside `VideoPopup`, and keep `document.addEventListener('keydown', ...)` inside `VideoPlayer` / `StandalonePdfViewer`.
**Why it's wrong:** Keys double-fire (`Ctrl+F` triggers fullscreen, `Escape` closes the whole PDF instead of the search bar, typing in search pauses the video or scrolls the PDF behind it).
**Do this instead:** Register **one** `document` `keydown`/`keyup` listener per active top-level view (`VideoPlayer`, `StandalonePdfViewer`) using `useLatestRef`, routing to child refs (`pdfViewerRef`, `videoPopupRef`) via explicit precedence.

### Anti-Pattern 3: Mounting Every `<Page>` or Relying on `window.find()`

**What people do:** Render `Array.from({ length: numPages }, (_, i) => <Page pageNumber={i + 1} />)` and use browser `window.find()` for `Ctrl+F`.
**Why it's wrong:** Hundreds of `<canvas>` + text-layer DOM nodes blow up memory and stutter concurrent `<video>` playback; conversely, if virtualized, `window.find()` misses unmounted pages.
**Do this instead:** Virtualize `<Page>` slots via prefix-summed `pageMetrics` and search directly against `PDFDocumentProxy` (`getTextContent()`).

### Anti-Pattern 4: Unescaped or Unmemoized `customTextRenderer`

**What people do:** Pass an inline arrow function `customTextRenderer={({ str }) => str.replace(q, '<mark>$&</mark>')}` to `<Page>`.
**Why it's wrong:** `node_modules/react-pdf/dist/esm/Page/TextLayer.js:148` assigns `child.innerHTML = content`, so unescaped `<`/`>`/`&` corrupts rendering or introduces HTML injection; and because `customTextRenderer` is in `TextLayer`'s `useEffect` deps (line 158), an inline function cancels and re-renders text layers on every parent render.
**Do this instead:** Escape HTML entities before inserting `<mark>`, pass `undefined` for pages with zero matches, and memoize the renderer per matched page.

### Anti-Pattern 5: Leaving `select-none` Inherited from `VideoPlayer`

**What people do:** Drop `<PdfCanvasViewer>` directly into `VideoPlayer.tsx:839` (`className="... select-none ..."`) without resetting user-select.
**Why it's wrong:** `select-none` inherits into `.react-pdf__Page__textContent`, silently breaking text selection and copy in split and popup modes.
**Do this instead:** Explicitly apply `select-text` on the PDF page viewport inside `PdfCanvasViewer.tsx`.

### Anti-Pattern 6: Unencoded `file:///` URLs and `return null` Before IPC Resolves

**What people do:** Pass raw `file:///${filePath.replace(/\\/g, '/')}` directly to `<Document file={...}>` (breaks on filenames containing `#`, `?`, `%`) and keep `if (!fileEntry || !pdfUrl) return null;` (`StandalonePdfViewer.tsx:208`).
**Why it's wrong:** `#` truncates URLs at the fragment identifier; returning `null` hides the Back button if IPC stalls or errors; missing `cancelled` guard (`StandalonePdfViewer.tsx:181`) risks stale PDF flashes.
**Do this instead:** Use `encodePdfFileUrl()` + a cancellable `usePdfSource(filePath)` hook, keep header shells mounted, and render loading/error states inside `PdfCanvasViewer`.

### Anti-Pattern 7: Putting Ephemeral PDF Reading State in Zustand

**What people do:** Store `pdfZoom`, `pdfScrollTop`, `pdfCurrentPage`, and `pdfSearchQuery` inside `src/stores/appStore.ts`.
**Why it's wrong:** Triggers unnecessary app-wide re-renders, leaks stale state across PDF switches, and adds coupling for state that never leaves the mounted viewer.
**Do this instead:** Keep all reading/search state local to `PdfCanvasViewer.tsx`, keyed/reset by `fileEntry.id`.

## Integration Points

### External / Runtime Dependencies

| Service / Package | Integration Pattern | Notes |
|-------------------|---------------------|-------|
| `react-pdf` (`9.2.1`) | `<Document>`, `<Page>`, `pdfjs` re-export, `TextLayer.css` | Exported `pdfjs` is `4.8.69`; memoize `file` prop object (`{ url }`) so `<Document>` doesn't reload on re-render |
| `pdfjs-dist` (`4.8.69` target) | Local worker bundled via `?url` in `pdfWorker.ts` | Align root `package.json` from `^4.10.38` → exact `"4.8.69"`; zero CDN usage |
| Electron Renderer (`33.4.11`) | `webSecurity: false` allows direct `file:///` loading by PDF.js | Must verify packaged `dist/index.html` (`loadFile`) loads Vite `?url` worker cleanly without CORS/CSP errors |
| `window.electronAPI.getPdfUrl` | Existing IPC channel returning `file:///...` string | Unchanged main process; renderer encodes special URL characters via `pdfFileUrl.ts` |
| `window.electronAPI.isFullscreen` / `toggleFullscreen` | Existing IPC channels called from `appStore.ts` | Guard `openVideo`/`openPdf` with `isFullscreen()` before toggling — avoids touching `electron/main.ts` |

### Internal Boundaries (Exact Existing File Touchpoints)

| Boundary | Exact File & Lines | Integration Change |
|----------|-------------------|--------------------|
| Embedded PDF pane | `src/components/PdfViewer.tsx:1-87` | Convert to `forwardRef<PdfCanvasViewerHandle, PdfViewerProps>`; replace `<iframe>` (line 78) and `#view=Fit`/`#view=FitH` (line 26) with `<PdfCanvasViewer>`; map `layoutDir === 'col' ? 'fit-page' : 'fit-width'`; forward `isResizing` |
| Standalone PDF view | `src/components/StandalonePdfViewer.tsx:88-99, 181, 192-208, 346` | Remove `VideoPopup` `window` `keydown` listener (lines 88-99) and expose `VideoPopupHandle`; remove `if (!fileEntry \|\| !pdfUrl) return null` (line 208); replace `<iframe>` (line 346) with `<PdfCanvasViewer ref={pdfRef}>`; upgrade `handleKeyDown` (lines 192-206) to single centralized router with modifier guards (`Ctrl+F` bug at line 194) |
| Video player + split/popup | `src/components/VideoPlayer.tsx:340-377, 638-705, 839` | Hold `pdfViewerRef`; pass `ref` and `isResizing={isGlobalDragging}` to `<PdfViewer>`; replace `.pdf-viewer-container` bailout (line 342) and stale `useCallback` deps (line 372) with `useLatestRef`-backed router implementing `isPdfActive` (`!isPopupMinimized`), `Ctrl+F`, layered `Escape`, `Shift+ArrowUp/Down` volume, and modifier guard on `f` (line 366); override root `select-none` (line 839) inside `PdfCanvasViewer` |
| Store fullscreen guard | `src/stores/appStore.ts:194, 234` | Check `!(await window.electronAPI.isFullscreen())` before calling `toggleFullscreen()` in `openVideo` and `openPdf` |
| Untouched out-of-scope files | `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json` | Explicitly **do not modify** — preserves pre-existing uncommitted Factory Reset work and Expo stubs |

*Minor secondary note:* `VideoPlayer.tsx:180-183` closes over a stale `saveProgress` callback inside `setInterval(..., 5000)`. Wrapping `saveProgress` in `useLatestRef` is a 2-line improvement if `VideoPlayer.tsx` is already being edited, though strictly optional for the PDF milestone.

## Suggested Build Order

Coarse 4-phase dependency-ordered plan (each phase ends with `npx tsc --noEmit`, `vite build`, and targeted Electron smoke verification; Phases 3 and 4 can be merged into one phase if a 3-phase roadmap is preferred):

1. **Phase 1 — Offline PDF Engine, Core Virtualized Viewer & `<iframe>` Replacement**
   - *Depends on:* Nothing (foundation).
   - *Scope:* Align `pdfjs-dist` to `4.8.69` in `package.json`; add `pdfWorker.ts`, `pdfFileUrl.ts`, `types.ts`, `pdfVirtualizer.ts`, `usePdfSource.ts`, and `PdfCanvasViewer.tsx` (with `select-text`, `<Document>`, virtualized `<Page>` window with uniform seed + background dimension scan, `ResizeObserver` fit math, loading/error UI). Replace `<iframe>` in `PdfViewer.tsx` and `StandalonePdfViewer.tsx` (keep header/layout workflows intact, fix `return null` shell disappearance).
   - *Verification gate:* Open small, 100+ page, mixed-orientation, and space/`#`-named local PDFs in dev AND packaged `dist/` (`electron-builder` NSIS / unpacked exe) with zero CDN requests, no worker mismatch error, crisp text selection/copy, and smooth concurrent video playback.

2. **Phase 2 — Unified Keyboard Ownership & Smooth Scroll Controller**
   - *Depends on:* Phase 1 (`PdfCanvasViewer` scroll container ref exists).
   - *Scope:* Add `src/utils/keyboard.ts`, `src/hooks/useLatestRef.ts`, and `src/hooks/usePdfScrollController.ts`. Expose `PdfCanvasViewerHandle` via `forwardRef` on `PdfCanvasViewer` and `PdfViewer`. Replace competing `keydown` listeners in `VideoPlayer.tsx`, `StandalonePdfViewer.tsx`, and `VideoPopup` with centralized view-level routers (fixes `Ctrl+F` → fullscreen bug, `.pdf-viewer-container` bailout, stale `useCallback` deps, `isPopupMinimized` volume fallback, `Shift+ArrowUp/Down` volume split, and `Escape` layer order). Add `isFullscreen()` guard in `src/stores/appStore.ts:194,234`.
   - *Verification gate:* Tap and hold `ArrowUp`/`ArrowDown`, `PageUp`/`PageDown`, `Home`/`End` regardless of whether video, PDF, or header has focus; verify `Shift+Arrow` adjusts volume when PDF is open and plain `Arrow` adjusts volume when PDF is closed or popup minimized; verify `alt-tab` mid-hold cancels scroll; verify switching Standalone PDF → Split View keeps fullscreen intact.

3. **Phase 3 — Reading Controls Toolbar (Zoom, Fit Width/Page, Page Indicator & Jump)**
   - *Depends on:* Phases 1–2 (`pdfVirtualizer` scale math, `goToPage`, and `isEditableTarget` input guard exist).
   - *Scope:* Add `src/components/pdf/PdfToolbar.tsx` wired into `PdfCanvasViewer`: current page synced via O(log N) prefix-sum binary search, editable jump-to-page input (`e.stopPropagation()` + Enter/Escape/blur safety), zoom out/in/percentage reset, Fit Width / Fit Page buttons, `hasUserOverriddenZoom` behavior on split-direction switch, focal scroll preservation across zoom/fit/resize, and `isResizing` debounce during divider drag/popup resize.
   - *Verification gate:* Verify typing digits/arrows in jump input never scrolls PDF or seeks video; verify Fit Width vs Fit Page switches accurately on `row` vs `col` split; verify zoom/fit keeps the user on the same page position; verify smooth dragging of split divider alongside playing video.

4. **Phase 4 — In-PDF Text Search (`Ctrl+F`) & Safe Highlighting**
   - *Depends on:* Phases 1–3 (`PdfCanvasViewerHandle.openSearch/closeSearch`, virtualized jump-to-page, and keyboard precedence ready).
   - *Scope:* Add `src/components/pdf/pdfSearch.ts` (lazy cancellable `PDFDocumentProxy` text index, cross-item match spans, HTML-escaped memoized `customTextRenderer`) and `src/components/pdf/PdfSearchBar.tsx`. Wire `Ctrl/Cmd+F`, `Enter`/`Shift+Enter` cycling, match counter, `Escape` closing search *before* closing PDF/popup, and auto-scrolling unmounted match pages into the virtual window.
   - *Verification gate:* Verify `Ctrl+F` opens in-PDF search (never toggles fullscreen or opens Chromium find) from video, PDF, or toolbar focus; verify matches on off-screen page 100+ jump and highlight cleanly; verify special chars (`<script>`, `a < b & c`) render literally without HTML breakage; verify switching PDFs mid-index cancels cleanly.

## Sources

- Local repository inspection (`C:/Users/Naveen Jajra/StudyPlanner`):
  - `src/components/PdfViewer.tsx` (lines 1–87)
  - `src/components/StandalonePdfViewer.tsx` (lines 1–360)
  - `src/components/VideoPlayer.tsx` (lines 1–866)
  - `src/stores/appStore.ts` (lines 1–345)
  - `src/App.tsx` (lines 1–91), `src/index.css`, `package.json`, `vite.config.ts`, `electron/main.ts` (lines 470–823), `dist/index.html`
- Installed library source inspection:
  - `node_modules/react-pdf/package.json` (`9.2.1`, pins `"pdfjs-dist": "4.8.69"`)
  - `node_modules/pdfjs-dist/package.json` (root hoisted `4.10.38`)
  - `node_modules/react-pdf/node_modules/pdfjs-dist/` (nested `4.8.69` with `build/pdf.worker.min.mjs`, `cmaps/`, `standard_fonts/`)
  - `node_modules/react-pdf/dist/esm/index.js` (`pdfjs.GlobalWorkerOptions.workerSrc = 'pdf.worker.mjs'`)
  - `node_modules/react-pdf/dist/esm/Document.d.ts`, `Page.d.ts`
  - `node_modules/react-pdf/dist/esm/Page/TextLayer.js` (lines 23, 135–164: `--react-pdf-text-layer`, `child.innerHTML = content`, `customTextRenderer` effect dep)

---
*Architecture research for: Study Planner offline `react-pdf` / `pdfjs-dist` viewer integration*
*Researched: 2026-12-27*
