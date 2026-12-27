# Phase 3: Reading Controls Toolbar (Zoom, Fit & Page Navigation) - Research

**Researched:** 2026-12-27
**Domain:** React 18 / TypeScript / Tailwind CSS v3 / Electron 33 PDF toolbar, zoom/fit state model, O(log N) focal scroll anchoring, page sync, `ResizeObserver` debouncing, and popup bounds safety
**Confidence:** HIGH (grounded in direct reads of HEAD source files, `.planning/research/*`, and Electron docs)

## Summary

Phase 3 adds compact, `300px`-ready reading controls (`PdfToolbar.tsx`) directly inside the shared `PdfCanvasViewer` core so Standalone, Split, and Popup views gain zoom (`25%–400%` + presets + keyboard zoom), **Fit Width** / **Fit Page** toggles with layout-aware defaults, focal-point scroll anchoring, synced page indicator with editable jump-to-page input, debounced `ResizeObserver` updates, `scrollbar-gutter: stable`, and clamped popup drag/resize bounds — with zero new npm dependencies and zero edits to `electron/main.ts` or other uncommitted files.

Two existing commits on HEAD constrain Phase 3 directly:
1. Commit `26f9f7a` established edge-to-edge white rendering (`PAGE_GAP = 0`, `HORIZONTAL_PADDING = 0`, `bg-white`, `Math.floor` page height in `pdfVirtualizer.ts`). Every new change must preserve that pure-white aesthetic — `scrollbar-gutter: stable` works cleanly on `bg-white` because `::-webkit-scrollbar-track` is already `background: transparent` (`src/index.css:32-34`).
2. Commit `f5580f0` keeps the minimized popup `<PdfViewer />` mounted with `display: none` and ignores `0x0` resize/scroll collapses via `wasHiddenRef` + `lastScrollTopRef`. Resize debouncing MUST bypass debounce on `wasHiddenRef` hidden→visible transitions so popup restore remains instant and preserves scroll position.

**Primary recommendation:** Put `PdfToolbar` (`36px` tall, `flex-nowrap`) directly inside `PdfCanvasViewer` above the scroll container; drive zoom/fit/anchor/page-sync from pure helpers in `pdfVirtualizer.ts` and `useLayoutEffect`; route `Ctrl+=`/`Ctrl++`/`Ctrl+-`/`Ctrl+0` (plus bare `+`/`=`/`-`, careful with `Shift+=` on US layouts) through the existing centralized `document` routers in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx`; and explicitly verify during Phase 3 smoke testing whether Electron `33.4.11`'s active default menu intercepts `Ctrl+=`/`Ctrl+-`/`Ctrl+0` before renderer `keydown`.

## Project Constraints (from GEMINI.md)

- **Tech stack:** Use existing `react-pdf` (`9.2.1`), `pdfjs-dist` (`4.8.69` pinned on HEAD per `package.json:45`), `lucide-react` (`0.468.0`), React `18.3.1`, Tailwind CSS `3.4.19`. Zero new packages required.
- **Offline-first packaging:** Zero CDN requests; bundled locally inside `dist/` and packaged Windows `release/win-unpacked/Study Planner.exe`.
- **Platform:** Windows x64 Electron `33.4.11` desktop app.
- **Performance:** Smooth scrolling and responsive playback on 100+ page study PDFs alongside concurrent HTML5 video decoding.
- **Repo hygiene (MANDATORY — DO NOT MODIFY/REVERT/STAGE):** `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.
- **Verification note:** No test runner exists; `tsconfig.node.json` has pre-existing `TS6310` defect (`composite: true` + `noEmit: true`), so run `npx tsc --noEmit` scoped appropriately on `src` (plus `npm run build` and packaged smoke testing).
- **Edge-to-edge white (`26f9f7a`):** Preserve `PAGE_GAP = 0`, `HORIZONTAL_PADDING = 0`, `bg-white`, and `Math.floor` height calculations.
- **Minimized popup persistence (`f5580f0`):** Preserve `display: none` mounting and `wasHiddenRef` / `lastScrollTopRef` restore behavior.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VIEW-01 | Zoom via toolbar `-`/`+`, preset selector, `Ctrl+=`/`Ctrl++`/`Ctrl+-`, and bare `+`/`=`/`-` (outside editable inputs), clamped `25%–400%`, stepping from effective scale, preventing Electron window zoom | Section 1 (`ZOOM_PRESETS`, ladder stepping, `routePdfZoomAccelKeyDown` / `routePdfBareZoomKeyDown`, US-keyboard `Shift+=` catch, Electron default-menu caveat) |
| VIEW-02 | Switch Fit Width (default `row` split, popup, standalone) & Fit Page (default `col` split), `Ctrl+0` reset to layout default fit, debounced `ResizeObserver`, `scrollbar-gutter: stable` | Sections 1 & 5 (`fitMode: 'width' \| 'page' \| 'manual'`, `hasUserOverriddenZoom`, `preferredFitMode`, `100ms` debounce bypassing `wasHiddenRef`, `scrollbarGutter: 'stable'`) |
| VIEW-03 | Retain reading focal point (same page & relative vertical position) across zoom, fit toggle, and pane resize | Section 2 (`getPageAtOffset`, `captureScrollAnchor`, `restoreAnchorScrollTop`, `useLayoutEffect` restore with feedback-loop guard) |
| VIEW-04 | Current page synced with scroll (top=`1`, bottom=`numPages`) + select-on-focus editable jump input (`3 / 42`), `Enter` jump clamped `[1, numPages]`, `Escape`/`blur` revert | Section 3 (midline O(log N) sync, draft state, `justFocusedRef` click-select-all, `cancelPageJump()` Layer 1 `Escape`, `scrollToPage`) |
| VIEW-05 | Compact reading controls usable down to `300px` popup min width; header buttons never trigger popup drag; safe popup drag/resize bounds | Section 4 (`230px` / `258px` toolbar budget, `PdfViewer.tsx:66` `stopPropagation()`, `clampPopupSize` / `clampPopupPos`, explicit corner resize handle replacing CSS `resize: 'both'`) |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Zoom/fit/anchor/page math | Browser / Client (`pdfVirtualizer.ts`) | — | Pure deterministic geometry functions, zero DOM/React coupling |
| Keyboard zoom & Escape Layer 1 guards | Browser / Client (`src/utils/keyboard.ts`) | Host views (`VideoPlayer.tsx`, `StandalonePdfViewer.tsx`) | Centralized view-level `document` routers prevent competing global listeners and stale closures |
| Toolbar UI & draft jump input | Browser / Client (`PdfToolbar.tsx`) | `PdfCanvasViewer.tsx` | Shared once inside core viewer so Standalone, Split, and Popup stay 100% consistent |
| Debounced resize, anchor restore, `wasHiddenRef` | Browser / Client (`PdfCanvasViewer.tsx`) | — | Directly owns `scrollContainerRef`, `layout`, `useLayoutEffect`, and `usePdfScrollController` |
| Popup drag/resize clamping & layout direction | Browser / Client (`VideoPlayer.tsx`) | `PdfViewer.tsx` | Host owns `popupPos`, `popupSize`, `isPopupMinimized`, and `layout.dir` (`row` / `col`) |
| Default menu zoom accelerators | Electron Main (`electron/main.ts`) — **read-only in v1** | Browser / Client (`e.preventDefault()`) | `electron/main.ts` is locked by repo hygiene; flag runtime check and post-commit follow-up if menu intercepts |

## Standard Stack

No external packages added. All libraries verified installed on HEAD:

| Library | Version | Purpose | Provenance |
|---------|---------|---------|------------|
| `react` | `^18.3.1` | `useLayoutEffect`, `useImperativeHandle`, `forwardRef`, `useState`, `useRef` | `[VERIFIED: package.json:46]` |
| `react-pdf` | `^9.2.1` | `<Document>`, `<Page scale={effectiveScale} />` | `[VERIFIED: package.json:48]`; `node -p` returned `9.2.1` |
| `pdfjs-dist` | `4.8.69` | Exact pinned match for `react-pdf@9.2.1` | `[VERIFIED: package.json:45]`; `node -p` returned `4.8.69` |
| `lucide-react` | `^0.468.0` | Toolbar icons (`Minus`, `Plus`, `ChevronDown`, `MoveHorizontal`, `Scan`, `RectangleVertical`, `Search`) | `[VERIFIED: package.json:44]`; exports verified via `node -e` |
| `tailwindcss` | `^3.4.17` | Styling via `sp-*` tokens mapped in `tailwind.config.js:30-42` | `[VERIFIED: package.json:63]`, `[VERIFIED: tailwind.config.js:30-42]` |
| `electron` | `^33.4.11` | Desktop runtime | `[VERIFIED: package.json:58]`; `node -p` returned `33.4.11` |

**Package Legitimacy Audit:** Not triggered — zero external packages installed in Phase 3.

**Verified `lucide-react@0.468.0` exports** (confirmed via `node -e` against `./node_modules/lucide-react`): `MoveHorizontal`, `ArrowLeftRight`, `FoldHorizontal`, `UnfoldHorizontal`, `Scan`, `Maximize2`, `Minimize2`, `ZoomIn`, `ZoomOut`, `Minus`, `Plus`, `ChevronDown`, `Search`, `StretchHorizontal`, `RectangleVertical` (all `true`).

---

## Detailed Findings

### 1. Zoom Engine & Keyboard Zoom (`VIEW-01`, `VIEW-02`)

#### Current Code Baseline
- `src/components/pdf/PdfCanvasViewer.tsx:14-18` defines:
  ```ts
  const DEFAULT_PAGE_SIZE: PageSize = { width: 612, height: 792 };
  const PAGE_GAP = 0;
  const HORIZONTAL_PADDING = 0;
  const OVERSCAN = 2;
  const DIMENSION_BATCH_SIZE = 12;
  ```
  `[VERIFIED: src/components/pdf/PdfCanvasViewer.tsx:14-18]`
- `src/components/pdf/PdfCanvasViewer.tsx:175-186` computes `effectiveScale` only from prop `initialFitMode` (`'width' | 'page'`, line 43) with no manual zoom state:
  ```ts
  const availableWidth = Math.max(200, containerSize.width - HORIZONTAL_PADDING * 2);
  const availableHeight = Math.max(200, containerSize.height - PAGE_GAP * 2);
  const widthScale = availableWidth / Math.max(1, defaultSize.width);
  if (initialFitMode === 'page') {
    const heightScale = availableHeight / Math.max(1, defaultSize.height);
    return Math.max(0.25, Math.min(widthScale, heightScale, 4));
  }
  return Math.max(0.25, Math.min(widthScale, 4));
  ```
  `[VERIFIED: src/components/pdf/PdfCanvasViewer.tsx:175-186]`
- **Two concrete bugs found in existing scale math:**
  1. **`Math.max(200, containerSize.height)` breaks Fit Page inside minimum-height popup:** At `minHeight: 200` (`src/components/VideoPlayer.tsx:869`), minus `PdfViewer` header (`40px`, `src/components/PdfViewer.tsx:55`) and `PdfToolbar` (`36px`), viewport height is **`124px`**. Clamping `availableHeight` to `200` causes Fit Page to render taller than the pane and clip vertically. Use `Math.max(1, ...)` (and guard `containerSize.width <= 0 || containerSize.height <= 0` returning `manualScale` or `1`).
  2. **`Math.round` vs `Math.floor` 1px phantom horizontal scrollbar:** `maxScaledPageWidth` at `src/components/pdf/PdfCanvasViewer.tsx:197` uses `Math.round(maxWidth * effectiveScale)`, while `pdfVirtualizer.ts:29` and `PdfCanvasViewer.tsx:339` use `Math.floor`. Float rounding up by `1px` makes `innerMinWidth` exceed `containerSize.width` and triggers a horizontal scrollbar in Fit Width mode. Change line 197 to `Math.floor(maxWidth * effectiveScale)`.

#### Recommended Zoom State Model
Add to `PdfCanvasViewer.tsx` (ephemeral per-document state, **NOT** in Zustand `appStore.ts`):
```ts
export type PdfFitMode = 'width' | 'page' | 'manual';

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4.0;
export const ZOOM_PRESETS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4] as const;
```
State variables inside `PdfCanvasViewer`:
- `preferredFitMode` prop (rename or alias alongside `initialFitMode?: 'width' | 'page'` for compatibility): `PdfViewer.tsx:113` passes `layoutDir === 'col' ? 'page' : 'width'`; `StandalonePdfViewer.tsx:480` passes `'width'`.
- `fitMode: PdfFitMode` (initialized to `preferredFitMode`).
- `manualScale: number` (initialized to `1`).
- `hasUserOverriddenZoomRef` / `hasUserOverriddenZoom: boolean` (initialized to `false`).

**State transition rules:**
| Trigger | `fitMode` | `manualScale` | `hasUserOverriddenZoom` |
|---------|-----------|---------------|-------------------------|
| PDF switch (`pdfUrl` or `retryKey` changes) | `preferredFitMode` | `1` | `false` |
| Split `layoutDir` flips `row` ↔ `col` (while `!hasUserOverriddenZoom`) | `preferredFitMode` | unchanged | `false` |
| Split `layoutDir` flips `row` ↔ `col` (while `hasUserOverriddenZoom`) | unchanged | unchanged | `true` |
| Zoom In (`+`, `=`, `Ctrl+=`, `Ctrl++`, NumpadAdd) | `'manual'` | `stepZoomIn(effectiveScale)` | `true` |
| Zoom Out (`-`, `Ctrl+-`, NumpadSubtract) | `'manual'` | `stepZoomOut(effectiveScale)` | `true` |
| Pick preset `p` (e.g., `150%`) | `'manual'` | `clampZoom(p)` | `true` |
| Click **Fit Width** toolbar button | `'width'` | unchanged (or sync to `effectiveScale`) | `true` |
| Click **Fit Page** toolbar button | `'page'` | unchanged (or sync to `effectiveScale`) | `true` |
| Press **`Ctrl+0` / `Numpad0`** | `preferredFitMode` | `1` | **`false`** (re-enables auto-fit tracking on future `row` ↔ `col` swaps!) |

#### Preset-Ladder Stepping (Recommended over Fixed `±0.25`)
Stepping from the **current effective scale** via `ZOOM_PRESETS` avoids jumping backward from `fit-width` (e.g., `134% → 150%`, never `134% → 100%`) and avoids awkward percentages (`134% → 159%`):
```ts
const ZOOM_STEP_EPSILON = 0.005;

export function clampZoom(scale: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale));
}

export function stepZoomIn(currentScale: number): number {
  const next = ZOOM_PRESETS.find((preset) => preset > currentScale + ZOOM_STEP_EPSILON);
  return next ?? MAX_ZOOM;
}

export function stepZoomOut(currentScale: number): number {
  for (let i = ZOOM_PRESETS.length - 1; i >= 0; i--) {
    if (ZOOM_PRESETS[i] < currentScale - ZOOM_STEP_EPSILON) {
      return ZOOM_PRESETS[i];
    }
  }
  return MIN_ZOOM;
}
```
Notice how `ZOOM_STEP_EPSILON = 0.005` prevents float precision stalls at exact presets (e.g., `1.0000001` stepping back to `1.0`). Display label rounds `Math.round(effectiveScale * 100) + '%'` (e.g., `134%` in Fit Width mode, `150%` after `+`).

#### Keyboard Zoom Shortcuts & Conflict Audit
Existing bindings checked on HEAD:
- `src/components/VideoPlayer.tsx:433-560`:
  - `Ctrl+F` / `Cmd+F` (lines 433-437) — runs before `isEditableTarget` (guarded by `!showCompletionModal && isPdfActive`)
  - `Escape` (lines 440-460) — runs before `isEditableTarget`
  - `showCompletionModal || isEditableTarget(e.target)` guard (line 463)
  - `hasBlockingModifier(e)` block (lines 466-479): `Ctrl+Shift+P` (`popup`), `Ctrl+P` (`handlePdfButtonClick`), `Ctrl+Shift+C` (`custom`)
  - `routePdfNavigationKeyDown` (line 482)
  - Volume: `Shift+ArrowUp`/`Shift+ArrowDown` (PDF visible) or plain arrows (PDF hidden/minimized) (lines 487-512)
  - Speed: `[` / `]` with `!e.shiftKey` (lines 515-525)
  - Bare video keys: `' '`, `'k'`, `'arrowleft'`, `'j'`, `'arrowright'`, `'l'`, `'h'`, `';'`, `'n'`, `'p'`, `'m'`, `'f'` with `if (e.shiftKey) return;` (lines 528-558)
- `src/components/StandalonePdfViewer.tsx:261-327`:
  - `Ctrl+F` / `Cmd+F` (lines 266-270)
  - `Escape` (lines 273-287)
  - `isEditableTarget(e.target)` (line 290)
  - `hasBlockingModifier(e)` (line 293)
  - `routePdfNavigationKeyDown` (line 296)
  - Bare `'f'` fullscreen (lines 299-303)
  - `VideoPopup` keys `' '`, `'k'`, `'j'`, `'l'`, `'h'`, `';'` with `!e.shiftKey` (lines 306-326)

**Conflicts found:** None! Neither `VideoPlayer` nor `StandalonePdfViewer` binds `+`, `=`, `-`, or `0` (with or without `Ctrl`).

**CRITICAL US-keyboard catch (`Shift+=`):**
Pressing bare `+` on a US keyboard emits `e.key === '+'`, `e.code === 'Equal'`, and **`e.shiftKey === true`**. Do NOT guard bare `+` with `hasNoModifiers(e)` — that would silently break bare `+` on US keyboards!

Recommended pure helpers in `src/utils/keyboard.ts`:
```ts
/**
 * Ctrl/Cmd + =, +, -, 0 (main keyboard & numpad). Call BEFORE isEditableTarget
 * so zoom shortcuts work even while search or page-jump inputs are focused.
 */
export function routePdfZoomAccelKeyDown(
  e: KeyboardEvent,
  handle: PdfCanvasViewerHandle | null,
): boolean {
  if (!isPrimaryAccel(e)) return false;

  const isZoomIn =
    e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd';
  const isZoomOut =
    !e.shiftKey && (e.key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract');
  const isResetZoom =
    !e.shiftKey && (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0');

  if (isZoomIn) {
    e.preventDefault();
    handle?.zoomIn();
    return true;
  }
  if (isZoomOut) {
    e.preventDefault();
    handle?.zoomOut();
    return true;
  }
  if (isResetZoom) {
    e.preventDefault();
    handle?.resetZoom();
    return true;
  }
  return false;
}

/**
 * Bare +, =, - (main keyboard & numpad). Call ONLY AFTER isEditableTarget()
 * and hasBlockingModifier() checks so typing "C++" or "2-3" in inputs is safe.
 * Allows e.shiftKey for '+' because US keyboards emit Shift+= for '+'.
 */
export function routePdfBareZoomKeyDown(
  e: KeyboardEvent,
  handle: PdfCanvasViewerHandle | null,
): boolean {
  if (hasBlockingModifier(e)) return false;

  if (e.key === '+' || (e.key === '=' && !e.shiftKey) || e.code === 'NumpadAdd') {
    e.preventDefault();
    handle?.zoomIn();
    return true;
  }
  if ((e.key === '-' && !e.shiftKey) || e.code === 'NumpadSubtract') {
    e.preventDefault();
    handle?.zoomOut();
    return true;
  }
  return false;
}
```
Note: In `VideoPlayer.tsx`, guard `routePdfZoomAccelKeyDown` with `!showCompletionModal && isPdfActive` (same as `Ctrl+F` at line 433). Also note `routePdfZoomAccelKeyDown` returns `true` even if `handle` is transiently null while resolving `pdfUrl` so Electron doesn't zoom the window during loading.

#### Electron Default Menu Accelerator Check (Read-Only Finding)
- `electron/main.ts:1` imports `{ app, BrowserWindow, ipcMain, dialog, Notification, shell } from 'electron';` — **`Menu` is NOT imported and `Menu.setApplicationMenu(null)` is NOT called** `[VERIFIED: electron/main.ts:1,777-823]`.
- `electron/main.ts:785-790` configures `titleBarStyle: 'hidden'` and `titleBarOverlay: { color: '#0f0f13', symbolColor: '#e8e8f0', height: 36 }` `[VERIFIED: electron/main.ts:785-790]`. There is NO `before-input-event` listener anywhere in `electron/main.ts` `[VERIFIED: electron/main.ts:1-823]`.
- Electron's built-in default application menu registers `zoomIn` (`CmdOrCtrl+Plus` / `=`), `zoomOut` (`CmdOrCtrl+-`), and `resetZoom` (`CmdOrCtrl+0`) roles `[CITED: electronjs.org / github.com/electron/electron]`.
- **Risk / Required Verification:** On Windows Electron, default menu accelerators can intercept `Ctrl+=`/`Ctrl+-`/`Ctrl+0` at the browser-process level *before* renderer `keydown` `e.preventDefault()` prevents full-window Chromium zoom `[ASSUMED — exact Electron 33.4.11 dispatch order not runtime-probed in this research session]`.
- **Action for Phase 3:** Implement `e.preventDefault()` in `routePdfZoomAccelKeyDown` (zero changes to `electron/main.ts`). Explicitly test `Ctrl+=`, `Ctrl++`, `Ctrl+-`, `Ctrl+0`, and Numpad variants in packaged `release/win-unpacked/Study Planner.exe`. If Electron still zooms the whole app window, log it as a Phase 3 finding requiring a post-commit `electron/main.ts` patch (`Menu.setApplicationMenu(customTemplateWithoutZoomRoles)` or `mainWindow.webContents.on('before-input-event', ...)` — after uncommitted Factory Reset edits are committed).

---

### 2. Focal-Point Scroll Anchoring (`VIEW-03`)

#### Current Code Baseline
- `src/components/pdf/pdfVirtualizer.ts:17-41` computes `topOffsets` and `heights` using `cursor = gap` (0 when `PAGE_GAP = 0`) and `scaledHeight = Math.max(1, Math.floor(size.height * scale))` `[VERIFIED: src/components/pdf/pdfVirtualizer.ts:17-41]`.
- With `gap = 0`, page `i` strictly partitions `[topOffsets[i], topOffsets[i] + heights[i])` with zero dead zones between pages.

#### Pure Helpers to Add in `src/components/pdf/pdfVirtualizer.ts`
```ts
export interface ScrollAnchor {
  pageIndex: number;   // 0-based
  fraction: number;    // 0..1 vertical fraction within page height
  anchorRatio: number; // 0 = viewport top, 0.5 = midline, 1 = viewport bottom
}

/**
 * O(log N) binary search returning the 0-based page index covering `offset`.
 * Handles gap = 0 cleanly: returns 0 for offset <= 0 and count - 1 past end.
 */
export function getPageAtOffset(layout: VirtualLayout, offset: number): number {
  const count = layout.heights.length;
  if (count === 0) return 0;
  if (offset <= 0) return 0;
  if (offset >= layout.totalHeight) return count - 1;

  let low = 0;
  let high = count - 1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    const top = layout.topOffsets[mid];
    const bottom = top + layout.heights[mid];
    if (offset < top) {
      high = mid - 1;
    } else if (offset >= bottom) {
      low = mid + 1;
    } else {
      return mid;
    }
  }
  return Math.max(0, Math.min(count - 1, low));
}

/**
 * Captures the reading focal point before a zoom, fit-mode, or resize change.
 * Pins top (scrollTop <= 1) and bottom (within 2px of maxScrollTop) cleanly so
 * zooming at boundaries does not drift away from page 1 top or last page end.
 */
export function captureScrollAnchor(
  layout: VirtualLayout,
  scrollTop: number,
  viewportHeight: number,
  anchorRatio = 0.5,
): ScrollAnchor | null {
  const count = layout.heights.length;
  if (count === 0) return null;

  if (scrollTop <= 1) {
    return { pageIndex: 0, fraction: 0, anchorRatio: 0 };
  }

  const maxScrollTop = Math.max(0, layout.totalHeight - Math.max(0, viewportHeight));
  if (maxScrollTop > 0 && scrollTop >= maxScrollTop - 2) {
    return { pageIndex: count - 1, fraction: 1, anchorRatio: 1 };
  }

  const focalOffset = scrollTop + Math.max(0, viewportHeight) * anchorRatio;
  const pageIndex = getPageAtOffset(layout, focalOffset);
  const pageTop = layout.topOffsets[pageIndex];
  const pageHeight = Math.max(1, layout.heights[pageIndex]);
  const fraction = Math.max(0, Math.min(1, (focalOffset - pageTop) / pageHeight));
  return { pageIndex, fraction, anchorRatio };
}

export function restoreAnchorScrollTop(
  layout: VirtualLayout,
  anchor: ScrollAnchor,
  viewportHeight: number,
): number {
  const count = layout.heights.length;
  if (count === 0) return 0;

  const idx = Math.max(0, Math.min(count - 1, anchor.pageIndex));
  const focalOffset = layout.topOffsets[idx] + anchor.fraction * layout.heights[idx];
  const target = focalOffset - Math.max(0, viewportHeight) * anchor.anchorRatio;
  const maxScrollTop = Math.max(0, layout.totalHeight - Math.max(0, viewportHeight));
  return Math.max(0, Math.min(maxScrollTop, Math.round(target)));
}
```
Why midline (`anchorRatio = 0.5`) beats top-edge anchoring: zooming in on a paragraph in the middle of the viewport keeps that exact paragraph centered vertically, and toggling Fit Width ↔ Fit Page stays anchored on the visible page center instead of shifting down to the previous page edge. Top/bottom boundary clamps prevent page 1 top or last-page bottom from drifting.

#### `useLayoutEffect` Restoration & Anti-Feedback-Loop Guard
Use **`useLayoutEffect`** (NOT `useEffect`) right after `layout` updates so Chromium never paints an intermediate frame at the wrong `scrollTop` (avoiding blank-canvas flashes and scroll-jump flicker).

Track four refs in `PdfCanvasViewer.tsx`:
- `lastScrollTopRef` (already present at `src/components/pdf/PdfCanvasViewer.tsx:66`)
- `lastAnchorRef = useRef<ScrollAnchor | null>(null)` — continuously updated by user scrolling only when `layout === committedLayoutRef.current`
- `pendingAnchorRef = useRef<ScrollAnchor | null>(null)` — explicitly captured BEFORE any zoom/fit/resize commit
- `committedLayoutRef = useRef<VirtualLayout | null>(null)` — tracks the layout that `el.scrollTop` currently reflects
- `committedScaleRef = useRef<number>(effectiveScale)` — distinguishes scale/fit/resize changes from harmless background `pageSizes` metadata batches
- `isRestoringAnchorRef = useRef(false)` — prevents synchronous reads from overwriting `lastAnchorRef` during restoration

Exact flow:
1. **Explicit user zoom / fit change:** call `stopAllScrolling()`, set `pendingAnchorRef.current = captureScrollAnchor(layout, el.scrollTop, containerSize.height)`, then call `setFitMode` / `setManualScale`.
2. **Background `pageSizes` batch update:** do **NOT** call `stopAllScrolling()` (user might be holding `ArrowDown` during initial doc load!). `useLayoutEffect` still runs with `lastAnchorRef.current` only when `el.scrollTop > 1 && prevLayout.heights.length > 0` so mixed-size pages arriving above the viewport don't push the reader down.
3. **Debounced resize commit:** capture `pendingAnchorRef.current ??= captureScrollAnchor(layoutRef.current, el.scrollTop, containerSizeRef.current.height)` when the resize debounce timer starts (before viewport dimensions drift), then commit `setContainerSize`.
4. **`useLayoutEffect` on `[layout, containerSize.height, syncVisibleRange, stopAllScrolling]`:**
   - Skip if `!el || el.clientWidth === 0 || el.clientHeight === 0` (minimized popup guard matching `f5580f0`!).
   - Skip if `layout.heights.length === 0` (reset `committedLayoutRef.current = layout`, `pendingAnchorRef.current = null`).
   - If `committedLayoutRef.current === null || committedLayoutRef.current.heights.length === 0`: initial load — just record `committedLayoutRef.current = layout; committedScaleRef.current = effectiveScale;` and sync range/page (stay at `scrollTop = 0`).
   - Otherwise, if `pendingAnchorRef.current !== null || committedScaleRef.current !== effectiveScale`:
     - Call `stopAllScrolling()`.
     - Grab `anchor = pendingAnchorRef.current ?? lastAnchorRef.current`.
     - Clear `pendingAnchorRef.current = null`.
     - Set `committedLayoutRef.current = layout; committedScaleRef.current = effectiveScale;`.
     - If `anchor`:
       - Compute `targetTop = restoreAnchorScrollTop(layout, anchor, el.clientHeight)`.
       - Set `isRestoringAnchorRef.current = true`.
       - Assign `el.scrollTop = targetTop; lastScrollTopRef.current = targetTop;`.
       - Call `syncRangeAndPage(layout, targetTop, el.clientHeight)` synchronously (computes both `visibleRange` and `currentPage` from `targetTop`, updating `lastAnchorRef.current = anchor`!).
       - Set `isRestoringAnchorRef.current = false`.
   - Note on `usePdfScrollController` interaction: `usePdfScrollController.ts:94` automatically resyncs `virtualScrollTopRef.current = el.scrollTop` when `Math.abs(el.scrollTop - virtualScrollTopRef.current) > 1.5`, and `stopAllScrolling()` cancels any running `rAF` tween/momentum first — zero stale scroll position conflict `[VERIFIED: src/hooks/usePdfScrollController.ts:68-74,94-96]`.
   - Note on Chromium async `scroll` event fired after `el.scrollTop = targetTop`: when the event fires on the next frame, `committedLayoutRef.current === layout` and `el.scrollTop === targetTop`, so `syncVisibleRange` is a clean idempotent no-op!

---

### 3. Current Page Sync & Editable Jump-to-Page Input (`VIEW-04`)

#### Exact Midline O(log N) Current Page Calculation
```ts
export function getCurrentPageNumber(
  layout: VirtualLayout,
  scrollTop: number,
  viewportHeight: number,
): number {
  const count = layout.heights.length;
  if (count === 0) return 0;
  if (scrollTop <= 1) return 1;

  const maxScrollTop = Math.max(0, layout.totalHeight - Math.max(0, viewportHeight));
  if (maxScrollTop > 0 && scrollTop >= maxScrollTop - 2) {
    return count;
  }

  const midline = scrollTop + Math.max(0, viewportHeight) * 0.5;
  return getPageAtOffset(layout, midline) + 1;
}
```
Edge cases verified:
- At top (`scrollTop <= 1`): always `1`.
- On a short final page where page `N` never crosses the viewport midline (`scrollTop + clientHeight >= scrollHeight - 2` / `maxScrollTop - 2`): always returns `numPages` (`count`).
- Note: use actual `el.scrollHeight` or `layout.totalHeight` — with `totalHeight` computed by `pdfVirtualizer.ts` and `PAGE_GAP = 0`, `el.scrollHeight` equals `Math.max(el.clientHeight, layout.totalHeight)`. Using `Math.max(layout.totalHeight, el.scrollHeight)` guards against `1px` browser rounding.
- Wait: what if `numPages === 0` (loading/empty)? Render `- / 0` or disable input until `numPages > 0`.

#### Editable Select-on-Focus Jump-to-Page Input (`3 / 42`)
State inside `PdfToolbar.tsx`:
- `draft: string` (kept in sync with `String(currentPage)` only when `!isEditing`).
- `isEditing: boolean` (also exposed via `cancelPageJump()` imperative handle!).
- `inputRef = useRef<HTMLInputElement | null>(null)`.
- `justFocusedRef = useRef(false)` — prevents Chromium click-after-focus `mouseup` from clearing `e.currentTarget.select()`!

Handlers:
- `onFocus`: `setIsEditing(true); setDraft(String(currentPage)); justFocusedRef.current = true; e.currentTarget.select();`
- `onMouseUp`: `if (justFocusedRef.current) { justFocusedRef.current = false; e.preventDefault(); }` (classic Windows Chromium UX polish so clicking directly into `3` highlights `3` for instant replacement typing!).
- `onChange`: allow digits only or free draft (`e.target.value.replace(/[^\d]/g, '')` so users can backspace to `""` and type `"25"` without fighting validation on every keystroke).
- `onKeyDown`:
  - `Enter`: `e.preventDefault(); e.stopPropagation();` parse `parseInt(draft, 10)`. If `Number.isFinite(parsed)`, clamp `Math.max(1, Math.min(numPages, parsed))`, call `onJumpToPage(clamped)`. Reset `isEditing = false`, `inputRef.current?.blur()` (blurring immediately restores arrow-key scrolling!). If `draft` is empty/invalid, revert `draft = String(currentPage)` and blur.
  - `Escape`: `e.preventDefault(); e.stopPropagation();` revert `draft = String(currentPage)`, `setIsEditing(false)`, `inputRef.current?.blur()`. **CRITICAL:** In React 18, `e.stopPropagation()` stops bubbling out of `#root` to `document`'s bubble-phase listener — **AND** ALSO wire `cancelPageJump(): boolean` on `PdfCanvasViewerHandle` as Layer 1 of `VideoPlayer` / `StandalonePdfViewer`'s `Escape` stack so synthetic/capture events never fall through to `closeSearch()` or `closePdf()` (future-proofing Phase 4 `SRCH-05` Layer 1!).
- `onBlur`: `setIsEditing(false); setDraft(String(currentPage));` (reverts cleanly without unexpected jumps on accidental click-away).
- Typing digits inside the jump input never triggers single-key video/PDF shortcuts because `isEditableTarget(e.target)` checks `tag === 'INPUT'` `[VERIFIED: src/utils/keyboard.ts:17-20]`, and `VideoPlayer.tsx:463` / `StandalonePdfViewer.tsx:290` both return early `[VERIFIED: src/components/VideoPlayer.tsx:463]`, `[VERIFIED: src/components/StandalonePdfViewer.tsx:290]`.
- Width sizing: `style={{ width: `${Math.max(2, String(Math.max(1, numPages)).length) + 1}ch` }}` with `tabular-nums`, `min-w-[28px] max-w-[48px]`, `inputMode="numeric"`.

#### `scrollToPage(pageNumber: number)` Handle Method
```ts
const scrollToPage = useCallback((pageNumber: number) => {
  const el = scrollContainerRef.current;
  if (!el || numPages === 0) return;
  const clamped = Math.max(1, Math.min(numPages, Math.floor(pageNumber)));
  stopAllScrolling();
  const maxScrollTop = Math.max(0, layout.totalHeight - el.clientHeight);
  const targetTop = Math.max(0, Math.min(maxScrollTop, layout.topOffsets[clamped - 1] ?? 0));
  el.scrollTop = targetTop;
  lastScrollTopRef.current = targetTop;
  lastAnchorRef.current = { pageIndex: clamped - 1, fraction: 0, anchorRatio: 0 };
  const nextRange = getVisiblePageRange(layout, targetTop, el.clientHeight, OVERSCAN);
  setVisibleRange((prev) =>
    prev.startIndex === nextRange.startIndex && prev.endIndex === nextRange.endIndex ? prev : nextRange,
  );
  setCurrentPage(clamped);
}, [layout, numPages, stopAllScrolling]);
```
Note: `stopAllScrolling()` cancels any active `rAF` momentum or `PageUp`/`PageDown` tween before jumping.

---

### 4. Compact `PdfToolbar.tsx`, `300px` Popup Layout & Drag/Resize Safety (`VIEW-05`)

#### Placement & Vertical Budget
Place `<PdfToolbar />` **inside `PdfCanvasViewer.tsx`** inside a `flex flex-col h-full w-full min-w-0 min-h-0` wrapper directly above the scroll container `<div>` (`flex-1 min-h-0`). Benefits:
- Zero duplication across Standalone, Split, and Popup.
- Electron `titleBarOverlay` clearance (`36px` tall, `electron/main.ts:786-790`):
  - `StandalonePdfViewer.tsx:359` top bar is `p-3` (`~56px` tall), clearing `36px` automatically — `PdfToolbar` sits cleanly below it. *(Pre-existing minor note: `StandalonePdfViewer.tsx:359` top bar has no right-side `pr-[140px]` window-controls clearance when un-fullscreened; leave unrelated top bar styling untouched unless noticed in testing.)*
  - `PdfViewer.tsx:55` header is `h-[40px]`. At popup `minHeight: 200` (`src/components/VideoPlayer.tsx:869`), `200 - 40 - 36 = 124px` remains for the scrollable PDF viewport — cleanly usable.
- Edge-to-edge white preservation (`26f9f7a`): `PdfToolbar` uses `bg-sp-surface border-b border-sp-border` (matching `PdfViewer.tsx:55` and `StandalonePdfViewer.tsx:359`), while the scroll pane underneath stays pure `bg-white` with `PAGE_GAP = 0` and `HORIZONTAL_PADDING = 0`.

#### `300px` Popup Width Budget (`h-[36px]`, `px-1.5`, `gap-1`, `flex-nowrap`)
Inner width = `300px - 12px = 288px`.
| Group | Controls | Width (2-digit pages) | Width (3-digit `300 / 450`) |
|-------|----------|-----------------------|-----------------------------|
| Left (page nav) | `[input]` `/ N` | `~66px` | `~86px` |
| Center (zoom) | `[-]` `[125% ▾]` `[+]` | `~102px` (`24 + 50 + 24 + gaps`) | `~102px` |
| Right (fit + reserved search slot) | `[FitW]` `[FitP]` *(+ `[Search]` in Phase 4)* | `~54px` (`~82px` w/ Phase 4) | `~54px` (`~82px` w/ Phase 4) |
| Inter-group gaps | `2 × 4px` | `8px` | `8px` |
| **Total** | | **`230px`** (`258px` w/ Phase 4) | **`250px`** (`278px` w/ Phase 4) |

Every control fits comfortably inside `288px` with zero wrap/overflow/clipping, even for 3-digit page counts + Phase 4 search icon!
- **Do NOT reuse `src/components/ui/Select.tsx`:** It hardcodes `id="select-listbox"` (`src/components/ui/Select.tsx:122,141`) causing duplicate DOM IDs, and uses `px-3 py-2 text-sm` padding too large for `36px`/`300px` `[VERIFIED: src/components/ui/Select.tsx:122,129,141]`. Build a tiny custom zoom-preset popover inside `PdfToolbar.tsx` matching `VideoPlayer.tsx:803-813`'s speed menu (`absolute top-full left-1/2 -translate-x-1/2 mt-1 z-30 min-w-[80px] bg-sp-surface border border-sp-border rounded-lg shadow-xl py-1`), closing on outside `mousedown` and `Escape` (`cancelZoomMenu` or handled in Layer 3 menus / local `stopPropagation`!).
- Put `onMouseDown={(e) => e.stopPropagation()}` defensively on the `PdfToolbar` root, `type="button"` on every icon button, `title` tooltips (including shortcut hints like `"Zoom In (Ctrl+= / +)"`, `"Fit Width"`, `"Fit Page"`), `tabular-nums`, and `aria-pressed={fitMode === 'width'}` on fit toggles.
- Omit the magnifying glass button in Phase 3 (or reserve comment/slot) until Phase 4 wires `openSearch()`.

#### `PdfViewer.tsx` Header Drag Protection Check
- Verified `src/components/PdfViewer.tsx:55-84`:
  - Drag header `<div>` (line 55-58): `onMouseDown={onDragStart}`, `h-[40px]`, `select-none`.
  - Right-side buttons wrapper (line 66): `<div className="flex items-center gap-1 shrink-0" onMouseDown={e => e.stopPropagation()}>` — **already stops propagation!** `[VERIFIED: src/components/PdfViewer.tsx:66]`
  - Minimize `<button>` (line 68) and Close `<button>` (line 76) omit `type="button"` — add `type="button"` for hygiene.

#### `VideoPlayer.tsx` Popup Drag & Resize Bounds Safety (2 Bugs Found!)
Current verified lines in `src/components/VideoPlayer.tsx`:
- Lines `75-76`: initial `popupPos = { x: window.innerWidth - 420, y: 80 }`, `popupSize = { w: 400, h: Math.min(600, window.innerHeight - 160) }` `[VERIFIED: src/components/VideoPlayer.tsx:75-76]`.
- Lines `148-153`: `isPopupDragging.current` updates `popupPos` with **zero clamping** — header can be dragged completely off-screen and become unreachable! `[VERIFIED: src/components/VideoPlayer.tsx:148-153]`
- Lines `867-878`: uses CSS `resize: 'both'` with `onMouseUp` on the popup `<div>` itself — releasing the mouse outside the popup drops `setPopupSize`, and `isGlobalDragging` is never set during CSS resize! `[VERIFIED: src/components/VideoPlayer.tsx:867-878]`
- **No `window` `resize` listener exists** to re-clamp `popupPos`/`popupSize` when shrinking the Electron window or exiting fullscreen (e.g., `1920x1080` → `1400x900` strands the popup off-screen).
- **Minimized popup chip (`VideoPlayer.tsx:889-893`):** renders at `popupPos.x, popupPos.y`; restoring from minimized without re-clamping for full `popupSize` can leave the right edge of the restored popup off-screen.

**Recommended pure helpers (in `VideoPlayer.tsx`):**
```ts
const POPUP_MIN_W = 300;
const POPUP_MIN_H = 200;
const POPUP_HEADER_H = 40;
const POPUP_MINIMIZED_W = 240;

function clampPopupSize(
  size: { w: number; h: number },
  viewportW: number,
  viewportH: number,
) {
  const maxW = Math.max(POPUP_MIN_W, Math.floor(viewportW * 0.9));
  const maxH = Math.max(POPUP_MIN_H, Math.floor(viewportH * 0.9));
  return {
    w: Math.max(POPUP_MIN_W, Math.min(maxW, Math.round(size.w))),
    h: Math.max(POPUP_MIN_H, Math.min(maxH, Math.round(size.h))),
  };
}

function clampPopupPos(
  pos: { x: number; y: number },
  size: { w: number; h: number },
  viewportW: number,
  viewportH: number,
  isMinimized = false,
) {
  const effectiveW = isMinimized ? Math.min(POPUP_MINIMIZED_W, viewportW) : Math.min(size.w, viewportW);
  const maxX = Math.max(0, viewportW - effectiveW);
  const maxY = Math.max(0, viewportH - POPUP_HEADER_H);
  return {
    x: Math.max(0, Math.min(maxX, Math.round(pos.x))),
    y: Math.max(0, Math.min(maxY, Math.round(pos.y))),
  };
}
```
Keeping `maxX = viewportW - effectiveW` guarantees **both** the drag bar AND the Minimize/Close buttons stay reachable inside the window. Keeping `maxY = viewportH - POPUP_HEADER_H` lets users slide the popup body low while keeping its `40px` header always reachable.

Replace CSS `resize: 'both'` (`VideoPlayer.tsx:867-878`) with an explicit corner resize handle (matching `StandalonePdfViewer.tsx:56-79,161-164`!), wired into the existing global `mousemove`/`mouseup` handler via `isPopupResizing` ref + `popupResizeStart` ref + `isGlobalDragging` overlay, clamping live with `clampPopupSize` and `clampPopupPos`. Add a `window` `resize` listener re-clamping `popupSize` and `popupPos`, and re-clamp `popupPos` with `isMinimized = false` when restoring the minimized popup chip.

---

### 5. Resize Debouncing & `scrollbar-gutter: stable` (`VIEW-02`, `VIEW-05`)

#### `ResizeObserver` Strategy (Preserving `f5580f0` Instant Restore!)
Current `PdfCanvasViewer.tsx:71-111` updates `setContainerSize` synchronously on every `ResizeObserver` callback `[VERIFIED: src/components/pdf/PdfCanvasViewer.tsx:71-111]`. Because `react-pdf` keys `<Page>` canvases on `scale`, live divider/popup/window dragging re-rasterizes every mounted canvas on every drag pixel!

Four-case debounce policy (`RESIZE_DEBOUNCE_MS = 100`):
1. **Hidden (`width === 0 || height === 0`):** cancel pending debounce timer, set `wasHiddenRef.current = true`, return immediately. (Zero state change, `layout` preserved.)
2. **Hidden → Visible (`wasHiddenRef.current === true`):** cancel pending debounce timer, set `wasHiddenRef.current = false`, restore `lastScrollTopRef.current` synchronously + in `requestAnimationFrame` (exact `f5580f0` pattern!), and commit `{ width, height }` **immediately (0ms)** if dimensions changed (e.g., window resized while minimized).
3. **First valid measurement (`containerSizeRef.current.width === 0 || containerSizeRef.current.height === 0`):** commit **immediately (0ms)** so the initial PDF load renders with zero artificial delay.
4. **Live resize while visible:**
   - Ignore sub-2px noise (`Math.abs(width - prev.width) < 2 && Math.abs(height - prev.height) < 2`).
   - Capture `pendingAnchorRef.current ??= captureScrollAnchor(layoutRef.current, el.scrollTop, containerSizeRef.current.height)` right when scheduling the timer (if not already pending).
   - Clear previous timeout and schedule `setTimeout(..., 100)` to commit `{ width, height }`.
   - Clean up both `restoreFrame` and `debounceTimer` on unmount.

Notice how uniform `100ms` debouncing covers **all three** resize sources (window resize, split divider drag, and popup corner resize) with **zero** extra `isResizing` prop threading needed through `PdfViewer`.

#### `scrollbar-gutter: stable` Compatibility Check
- `src/index.css:27-39` defines a classic custom `6px` WebKit scrollbar with `background: transparent` track `[VERIFIED: src/index.css:27-39]`.
- On Windows Electron (classic scrollbars), `scrollbar-gutter: stable` permanently reserves the `6px` vertical track width even when a Fit Page document fits vertically without overflowing — eliminating width-oscillation feedback loops near the overflow threshold `[CITED: developer.mozilla.org / css-tricks.com]`.
- Because `PdfCanvasViewer`'s scroll container has `bg-white` (`src/components/pdf/PdfCanvasViewer.tsx:307`) and `::-webkit-scrollbar-track` is `transparent` (`src/index.css:33`), the reserved `6px` gutter renders **pure white** — preserving commit `26f9f7a`'s edge-to-edge white aesthetic with zero grey stripe!
- Apply via inline style `style={{ scrollBehavior: 'auto', scrollbarGutter: 'stable' }}` on `scrollContainerRef` div (or Tailwind utility if supported — Tailwind v3.4 has no built-in `scrollbar-gutter` class, so inline style is cleanest and unambiguous).

---

## Common Pitfalls & Quick Reference

1. **`Math.max(200, containerSize.height)` in Fit Page mode** (`PdfCanvasViewer.tsx:177`): breaks `minHeight: 200` popup (`124px` canvas viewport). Fix to `Math.max(1, ...)`.
2. **`Math.round` vs `Math.floor` horizontal scrollbar** (`PdfCanvasViewer.tsx:197`): align `maxScaledPageWidth` to `Math.floor`.
3. **US keyboard `Shift+=` for bare `+`:** `hasNoModifiers(e)` silently breaks bare `+`! Allow `e.shiftKey` when `e.key === '+'` (after `isEditableTarget`).
4. **Electron default menu accelerators:** `electron/main.ts` has no `Menu.setApplicationMenu(null)`. Test `Ctrl+=`/`Ctrl+-`/`Ctrl+0` directly in packaged `.exe`!
5. **`useEffect` vs `useLayoutEffect` anchor restore:** `useEffect` flashes one wrong frame; always restore in `useLayoutEffect` and call `stopAllScrolling()` first.
6. **`wasHiddenRef` debounce stall:** Never debounce `hidden → visible` restores or initial `0 → >0` mounts.
7. **Jump input click-select-all cleared by `mouseup`:** Use `justFocusedRef` + `e.preventDefault()` on the first `onMouseUp` after `onFocus`.
8. **Jump input `Escape` bubbling to search/PDF close:** Stop propagation locally **AND** expose `cancelPageJump()` as Layer 1 in outer `Escape` handlers.
9. **Reusing `src/components/ui/Select.tsx`:** Avoid — duplicate `id="select-listbox"` bug and oversized padding for `36px`/`300px`.
10. **CSS `resize: 'both'` losing size on outside `mouseup`:** Replace with explicit corner handle + global `mousemove`/`mouseup` + `clampPopupSize`/`clampPopupPos` + `window` `resize` listener.
11. **`hasUserOverriddenZoom` not cleared by `Ctrl+0`:** Pressing `Ctrl+0` must reset `fitMode = preferredFitMode` **AND** `hasUserOverriddenZoom = false` so future `row` ↔ `col` flips resume tracking.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Electron `33.4.11` default application menu on Windows (`titleBarStyle: 'hidden'`, no `Menu.setApplicationMenu(null)`) may intercept `Ctrl+=`/`Ctrl+-`/`Ctrl+0` before renderer `keydown` `e.preventDefault()` | Section 1 (Electron Default Menu Accelerator Check) | Full window zooms alongside PDF; fix requires post-commit `electron/main.ts` edit (`Menu.setApplicationMenu` or `before-input-event`) once Factory Reset edits are committed |
| A2 | `scrollbar-gutter: stable` reserves `6px` transparent-track space rendered cleanly white in Electron 33 Chromium on Windows | Section 5 (`scrollbar-gutter: stable`) | Minor visual seam or unused `6px` white margin on right edge when non-overflowing; easy to verify in smoke test |

---

## Security Domain

- **ASVS applicability (`security_enforcement: true`, Level 1):**
  - **V5 Input Validation:** Jump-to-page input parses integers strictly with `parseInt(draft, 10)`, rejects `NaN`, and clamps to `[1, numPages]`. Zoom scale is always clamped to `[0.25, 4.0]`. Popup dimensions/positions are clamped to finite viewport bounds. Zero `dangerouslySetInnerHTML`, zero regex compilation, zero IPC additions.
  - **V2 / V3 / V4 / V6:** Not applicable (offline single-user renderer UI; no auth/sessions/network/crypto).
- **Threat check:** No untrusted HTML/URL paths introduced in Phase 3.

---

## Recommended 2-Plan Wave Decomposition

### Plan 03-01 (Wave 1) — Zoom/Anchor Math, Keyboard Helpers, `PdfToolbar` & `PdfCanvasViewer` Core
**Files:**
- `src/components/pdf/pdfVirtualizer.ts` — Add `MIN_ZOOM`, `MAX_ZOOM`, `ZOOM_PRESETS`, `clampZoom`, `stepZoomIn`, `stepZoomOut`, `ScrollAnchor`, `getPageAtOffset`, `captureScrollAnchor`, `restoreAnchorScrollTop`, `getCurrentPageNumber`.
- `src/utils/keyboard.ts` — Add `routePdfZoomAccelKeyDown` and `routePdfBareZoomKeyDown`.
- `src/components/pdf/PdfToolbar.tsx` *(new)* — `36px`, `300px`-ready toolbar with select-on-focus editable jump input (`justFocusedRef`, `Enter`/`Escape`/`blur`, `cancelPageJump` ref/callback), `-` / zoom preset popover / `+`, Fit Width / Fit Page toggles (`aria-pressed`), `onMouseDown={e => e.stopPropagation()}`, tooltips.
- `src/components/pdf/PdfCanvasViewer.tsx` — Wire `PdfToolbar`, `fitMode`/`manualScale`/`hasUserOverriddenZoom`, `preferredFitMode` prop (alias/keep `initialFitMode` compatibility), `Math.max(1, ...)` Fit Page fix, `Math.floor` `maxScaledPageWidth` fix, `useLayoutEffect` focal anchor restore + feedback-loop guard, midline page sync, `100ms` debounced `ResizeObserver` preserving `f5580f0` instant `wasHiddenRef` restore, `scrollbarGutter: 'stable'`, and extend `PdfCanvasViewerHandle` (`zoomIn`, `zoomOut`, `resetZoom`, `scrollToPage`, `cancelPageJump`).

### Plan 03-02 (Wave 2) — Host Shell Integration, Popup Bounds/Resize Safety & Packaged Verification
**Files:**
- `src/components/PdfViewer.tsx` — Pass `preferredFitMode={layoutDir === 'col' ? 'page' : 'width'}` (keep existing `onMouseDown={e => e.stopPropagation()}` at line 66); add `type="button"` on minimize/close buttons.
- `src/components/VideoPlayer.tsx` — Route `routePdfZoomAccelKeyDown` (before `isEditableTarget`, gated by `!showCompletionModal && isPdfActive`) and `routePdfBareZoomKeyDown` (after `isEditableTarget` & `hasBlockingModifier`); call `cancelPageJump()` as Layer 1 of `Escape` before `closeSearch()`; add `clampPopupSize`/`clampPopupPos`, replace CSS `resize: 'both'` with explicit bottom-right corner handle via `isPopupResizing` + `isGlobalDragging`, add `window` `resize` re-clamp listener, and re-clamp on minimized popup restore.
- `src/components/StandalonePdfViewer.tsx` — Route `routePdfZoomAccelKeyDown` and `routePdfBareZoomKeyDown`; call `cancelPageJump()` as Layer 1 of `Escape` before `closeSearch()`.
- **Verification Gate:** `npx tsc --noEmit` on `src` (accounting for `tsconfig.node.json` `TS6310`), `npm run build` (rebuild `dist/` + `release/win-unpacked/Study Planner.exe`), verify `git status` leaves `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json` untouched, and execute interactive smoke test matrix covering:
  - `VIEW-01`: Toolbar `-`/`+`/preset, bare `+`/`=`/`-` (incl. US `Shift+=`), `Ctrl+=`/`Ctrl++`/`Ctrl+-`/`Ctrl+0` + Numpad — **specifically confirm Electron `33.4.11` default menu does not zoom full window** (or log A1 follow-up).
  - `VIEW-02`: Fit Width (`row`/popup/standalone) & Fit Page (`col`), `row` ↔ `col` tracking before vs after manual zoom, `Ctrl+0` re-enabling auto-fit, smooth debounced resize, zero scrollbar oscillation, edge-to-edge white preserved.
  - `VIEW-03`: Focal anchor preserved on mid-page zoom, Fit toggle, divider drag, popup resize; top/bottom pinned cleanly; minimized popup restore instant (`f5580f0`).
  - `VIEW-04`: Page sync top=`1`, midline, short-last-page=`numPages`; click-select-all jump input, `Enter` jump + blur, `Escape` revert without closing PDF, digits don't trigger shortcuts.
  - `VIEW-05`: `300px × 200px` popup readability & zero overflow, header buttons never drag, popup cannot be dragged/resized off-screen, exiting fullscreen re-clamps popup.

## Sources

### Primary (HIGH confidence)
- Direct reads on HEAD: `src/components/pdf/PdfCanvasViewer.tsx:1-403`, `src/components/pdf/pdfVirtualizer.ts:1-90`, `src/components/PdfViewer.tsx:1-124`, `src/components/StandalonePdfViewer.tsx:1-518`, `src/components/VideoPlayer.tsx:1-1076`, `src/utils/keyboard.ts:1-109`, `src/hooks/usePdfScrollController.ts:1-323`, `src/components/ui/Select.tsx:1-172`, `src/index.css:1-114`, `electron/main.ts:1-823`, `tailwind.config.js:1-71`, `package.json:1-67`.
- Git history verified: `26f9f7a` (edge-to-edge white) and `f5580f0` (minimized popup `display: none` + `wasHiddenRef` restore).
- Installed package versions verified via `node -p`: `electron 33.4.11`, `react-pdf 9.2.1`, `pdfjs-dist 4.8.69`; `lucide-react@0.468.0` icon exports verified via `node -e`.

### Secondary (MEDIUM confidence)
- Electron documentation & GitHub discussions on default application menu roles (`zoomIn`, `zoomOut`, `resetZoom`) vs renderer `keydown` `preventDefault()` and `before-input-event` (`electronjs.org`, `github.com/electron/electron`).
- Chromium/MDN behavior for `scrollbar-gutter: stable` with classic `::-webkit-scrollbar` on Windows (`developer.mozilla.org`, `css-tricks.com`).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified from `package.json` and installed `node_modules`.
- Architecture & line references: HIGH — every file path and line number read verbatim on HEAD.
- Pitfalls & Electron menu interaction: MEDIUM–HIGH — renderer/code pitfalls verified directly; Electron `33.4.11` default menu accelerator interception flagged as Assumption A1 for live packaged verification.

**Research date:** 2026-12-27
**Valid until:** 2027-01-26 (30 days; stable Electron 33 / React 18 stack)
