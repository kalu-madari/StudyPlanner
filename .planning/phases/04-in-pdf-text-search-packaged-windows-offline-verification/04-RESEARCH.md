# Phase 4: In-PDF Text Search & Packaged Windows Offline Verification - Research

**Researched:** 2026-12-27
**Domain:** Offline Electron 33 (`chrome: 130.0.6723.191`) + React 18 + `react-pdf@9.2.1` / `pdfjs-dist@4.8.69` in-PDF text search, `CSS.highlights` highlighting, virtualized auto-scroll, 5-layer `Escape` stack, and packaged Windows offline verification
**Confidence:** HIGH (engine internals, TypeScript `lib.dom`, Chromium version, and all component line numbers verified directly from workspace files; 2 live visual paint details flagged in Assumptions Log for the Phase 4 packaged smoke test)

## User Constraints & Phase Scope

No Phase 4 `CONTEXT.md` exists; scope is governed by `ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`, and `GEMINI.md`:

- **Repo hygiene (MANDATORY — do not edit, revert, or stage):** `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`, `package.json`, `package-lock.json`.
- **Tech stack:** Existing `react-pdf` (`9.2.1`) and `pdfjs-dist` (`4.8.69`) pinned in `package.json:45,48` — zero new npm dependencies.
- **Offline-first:** Zero CDN requests; everything runs locally inside `release/win-unpacked/Study Planner.exe`.
- **Carry-forwards from Phases 1–3 (`STATE.md` / `03-02-SUMMARY.md`):**
  - Edge-to-edge white PDF rendering (`PAGE_GAP = 0`, `HORIZONTAL_PADDING = 0`, `bg-white`, `scrollbarGutter: 'stable'`).
  - Minimized popup stays mounted with `display: none` (`f5580f0`).
  - Assumption A1 already resolved: Electron `33.4.11` default menu zoom accelerators are cleanly suppressed by renderer `e.preventDefault()`.
  - `PDFE-07` manual verification carry-forward: confirm text selection + `Ctrl+C` on a **text-based** PDF across standalone, split, and popup modes.

### Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **SRCH-01** | Compact floating find bar opened via `Ctrl+F` or toolbar icon, docked below viewer header (clearing Electron's `36px` `titleBarOverlay`) without overlapping video controls | Floating `absolute` `PdfSearchBar.tsx` inside the `relative flex-1 min-h-0` wrapper below `PdfToolbar` (`36px`); `24px` `Search` icon appended to `PdfToolbar.tsx` right group (width math verified for `300px` popup) |
| **SRCH-02** | Lazy cancellable text extraction off critical render path; `0 of 0` for scanned/zero-text PDFs; case-insensitive literal substring search (safe for `C++`, `f(x)`) | `pdfSearch.ts` batched `page.getTextContent()` (`SEARCH_BATCH_SIZE = 8`, `setTimeout(0)` yield), per-document `pageTextCacheRef`, cancellation token checked after every `await`, literal `indexOf` (zero `RegExp`) |
| **SRCH-03** | Status (`Searching…`, `X of Y`, `0 of 0`), wrap-around nav via buttons or `Enter`/`Shift+Enter`, start near `currentPage`, auto-scroll active match into view even on unmounted virtualized pages | Two-phase auto-scroll: Phase A scrolls to `layout.topOffsets[pageIndex]` & syncs `visibleRange`; Phase B uses stable per-page `onRenderTextLayerSuccess` + `Range.getBoundingClientRect()` to center match (`~36%` from top) with cancellation on manual scroll/switch/close |
| **SRCH-04** | Soft highlight on all visible matches & distinct active match; zero HTML injection/mangling, no broken layout, no loss of user text selection when stepping | **`CSS.highlights` API** (`Highlight`/`Range` + `::highlight(pdf-search-match)` / `::highlight(pdf-search-active)`) — zero `innerHTML`, zero `TextLayer` teardown, native cross-span matching, zero selection loss |
| **SRCH-05** | Strict layered `Escape`: (1) cancel page-jump edit → (2) close search bar & clear highlights → (3) close open dropdown/modal → (4) close PDF pane in `VideoPlayer` → (5) exit/back | Verified 5-layer stack in `VideoPlayer.tsx` (`showCompletionModal` Layer 0 + Layers 1–5) and `StandalonePdfViewer.tsx` (Layers 1–5), plus `e.nativeEvent.stopPropagation()` inside `PdfSearchBar` input |
| **PDFE-07** *(carry-forward)* | Select & copy text (`Ctrl+C`) on a text-based PDF in standalone, split, and popup modes | Included in final packaged Windows offline verification matrix (alongside selection-preservation check when stepping matches) |

## Summary

Phase 4 has **zero new dependencies** and **zero main-process edits**. Both host views (`VideoPlayer.tsx` and `StandalonePdfViewer.tsx`) already wire `Ctrl+F` → `pdfViewerRef.current?.openSearch()`, `Escape` Layer 2 → `pdfViewerRef.current?.closeSearch()`, and `isEditableTarget` guards from Phases 2–3. Completing search cleanly comes down to four tightly aligned pieces:

1. **Highlighting engine decision:** Use the native **`CSS.highlights` Custom Highlight API** (`Highlight` + `Range` + `::highlight()`) rather than `react-pdf`'s `customTextRenderer`. Verified directly: Electron `33.4.11` embeds Chromium `130.0.6723.191` (`CSS.highlights` supported since Chrome 105), and TypeScript `5.9.3` already declares `Highlight`, `HighlightRegistry`, and `CSS.highlights` in `lib.dom.d.ts` + `lib.dom.iterable.d.ts` (with `tsconfig.json` including `"DOM.Iterable"`). `CSS.highlights` eliminates `child.innerHTML = content` completely (zero XSS / `<int>` swallowing), eliminates `TextLayer` teardown on every keystroke or match step (preserving user text selection 100%), supports cross-span textbook phrases naturally, and gives exact `Range.getBoundingClientRect()` coordinates for scroll-to-match centering.
2. **Search indexing & DOM alignment (`src/components/pdf/pdfSearch.ts`):** Extract text lazily from `pdf.getTextContent()` (default `disableNormalization: false`) in yielding batches of `8` pages (`setTimeout(0)`), cache per page keyed to the active `pdf` proxy, cancel on query/doc/close/unmount, match via literal lowercase `indexOf` (zero `RegExp`), and map `(pageIndex, rawStart, rawEnd)` to rendered DOM `Text` nodes via `document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)` — emitting one `Range` per intersecting `Text` node (avoiding `<br>`, `markedContent`, and `react-pdf`'s latent `TextLayer.js:148` empty-item index-drift bug).
3. **Docking geometry & virtualized auto-scroll (`PdfSearchBar.tsx`, `PdfToolbar.tsx`, `PdfCanvasViewer.tsx`):** Float `PdfSearchBar` via `position: absolute` inside the `relative flex-1 min-h-0` wrapper directly **below** `PdfToolbar` (`36px`) so opening/closing search causes **zero `ResizeObserver` churn / zero Fit-Page re-rasterization**, clears Electron's `36px` `titleBarOverlay` in Standalone, and stays strictly inside the PDF pane in Split and `300px` Popup modes. Use a memoized `<PdfPageSlot>` (or cached per-page callback map) for `onRenderTextLayerSuccess` so `TextLayer.js:157-166` never tears down text layers on re-render, and run two-phase auto-scroll for unmounted virtualized pages.
4. **Final packaged Windows offline gate:** Run scoped strict `tsc --noEmit`, `npx vite build`, `npx electron-builder --dir`, and execute the full offline airplane-mode + `PDFE-07` + `SRCH-01..05` + DPI/stress/keyboard matrix on `release/win-unpacked/Study Planner.exe`.

**Primary recommendation:** Implement `CSS.highlights` with a `Symbol`-keyed module registry (and runtime `isCssHighlightSupported()` guard) inside `src/components/pdf/pdfSearch.ts`, float `PdfSearchBar.tsx` inside `PdfCanvasViewer`'s scroll wrapper below `PdfToolbar`, and deliver Phase 4 as **2 coarse plans**: Wave 1 (complete search feature) + Wave 2 (packaged Windows offline verification & targeted hardening gate).

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Lazy text extraction (`getTextContent()`) & PDF parsing | PDF.js Web Worker | Renderer (`pdfSearch.ts`) | Keeps heavy decompression/text extraction off the UI thread alongside 1080p `<video>` decode |
| Search state, caching, literal `indexOf`, match cursor, `pendingMatchJump` | Renderer (`PdfCanvasViewer.tsx` + `pdfSearch.ts`) | — | Ephemeral per-document reading state; matches Phase 1–3 architecture (no Zustand bloat) |
| Range painting (`CSS.highlights` / `::highlight()`) | Browser/Compositor (Chromium 130) | Renderer (`pdfSearch.ts` + `src/index.css`) | Zero DOM mutation, zero layout reflow, native layering with `::selection` |
| Search bar UI & local `Enter`/`Shift+Enter`/`Escape` | Renderer (`PdfSearchBar.tsx`) | `PdfToolbar.tsx` (`Search` toggle) | Self-contained overlay below `PdfToolbar`; `e.nativeEvent.stopPropagation()` shields host listeners |
| Global `Ctrl+F`, `Ctrl+=`/`-`/`0`, 5-layer `Escape`, `showCompletionModal` gate | Renderer view routers (`VideoPlayer.tsx`, `StandalonePdfViewer.tsx`) | `src/utils/keyboard.ts` | Single centralized `document` listener per active view via `useLatestRef` |
| Offline packaging & Windows `.exe` verification | Electron Builder (`release/win-unpacked/`) | Chromium DevTools / OS Airplane Mode | Confirms offline worker, CMaps, fonts, DPI scaling, and IPC safety without touching `electron/main.ts` |

## Standard Stack

Zero new packages installed. All versions verified directly from installed `node_modules` this session:

| Package / Runtime | Verified Version | Purpose in Phase 4 | Source |
|-------------------|------------------|--------------------|--------|
| `electron` | `33.4.11` | Desktop runtime (embeds Chromium `130.0.6723.191`, Node `20.18.3`) | `[VERIFIED: node_modules/electron/dist/electron.exe process.versions]` |
| `react-pdf` | `9.2.1` | `<Document>`, `<Page>`, `onRenderTextLayerSuccess` | `[VERIFIED: node_modules/react-pdf/package.json]` |
| `pdfjs-dist` | `4.8.69` | `page.getTextContent()`, `TextLayer` | `[VERIFIED: node_modules/pdfjs-dist/package.json]` |
| `typescript` | `5.9.3` | Built-in `Highlight`, `HighlightRegistry`, `CSS.highlights` typings | `[VERIFIED: node_modules/typescript/package.json]` |
| `lucide-react` | `^0.468.0` | `Search`, `ChevronUp`, `ChevronDown`, `X` icons (`13–14px`) | `[VERIFIED: package.json:44]` |

**Package Legitimacy Audit:** Not required — Phase 4 installs zero external packages.

## Highlighting Spike: `CSS.highlights` vs Escaped `customTextRenderer` `<mark>`

### 1. Direct Source Verification

- **Chromium version in Electron `33.4.11`** `[VERIFIED: spawnSync node_modules/electron/dist/electron.exe with ELECTRON_RUN_AS_NODE=1]`:
  `"electron":"33.4.11","chrome":"130.0.6723.191","node":"20.18.3"`
- **CSS Custom Highlight API browser support** `[CITED: developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API]`:
  Supported natively in Chromium/Chrome since **version 105** (Electron 33 ships Chromium 130 — 25 major versions newer). Supports `background-color`, `color`, `text-decoration`, `text-shadow`, `text-emphasis`, `caret-color`; layout-altering properties are ignored by spec. `Highlight.priority` resolves overlaps (higher integer paints on top; equal priority uses registration recency). `[CITED: developer.mozilla.org/en-US/docs/Web/API/Highlight/priority]`
- **TypeScript `5.9.3` built-in declarations** `[VERIFIED: tsconfig.json:6, node_modules/typescript/lib/lib.dom.d.ts:17811-17841,37534, node_modules/typescript/lib/lib.dom.iterable.d.ts:197-201]`:
  - `tsconfig.json:6`: `"lib": ["ES2020", "DOM", "DOM.Iterable"]`
  - `lib.dom.d.ts:17811-17825`: `interface Highlight { priority: number; type: HighlightType; ... }`
  - `lib.dom.d.ts:17827-17830`: `declare var Highlight: { prototype: Highlight; new(...initialRanges: AbstractRange[]): Highlight; };`
  - `lib.dom.d.ts:17837-17839`: `interface HighlightRegistry { ... }`
  - `lib.dom.d.ts:37534`: `var highlights: HighlightRegistry;`
  - `lib.dom.iterable.d.ts:197-201`:
    ```ts
    interface Highlight extends Set<AbstractRange> {}
    interface HighlightRegistry extends Map<string, Highlight> {}
    ```
  - Result: `new Highlight()`, `.add(range)`, `.priority`, `CSS.highlights.set(...)`, and `CSS.highlights.delete(...)` typecheck cleanly under `--strict` with **zero** `@types` installs or `as any` casts.
- **`react-pdf` `TextLayer.js` exact behavior** `[VERIFIED: node_modules/react-pdf/dist/esm/Page/TextLayer.js:84-88,120-166]`:
  - Line `121`: `const textContentSource = page.streamTextContent({ includeMarkedContent: true });`
  - Line `132-134`: Appends `<div class="endOfContent"></div>` after rendering.
  - Line `136`: `const layerChildren = layer.querySelectorAll('[role="presentation"]');`
  - Line `147`: `child.innerHTML = content;` (raw HTML sink — JSX fails, unescaped text is XSS / swallows `<int>`!).
  - Line `148`: `index += item.str && item.hasEOL ? 2 : 1;` (**latent `react-pdf` bug**: when `item.str === ""` and `item.hasEOL === false`, `pdf.mjs:10920` skips appending a `<span>`, so `index` drifts off by +1 for every subsequent item on the page!).
  - Line `150-151`: `onRenderSuccess();` fires immediately after `TextLayer.render()` and `<div class="endOfContent">` append.
  - Lines `157-166`: `useLayoutEffect(renderTextLayer, [customTextRenderer, onRenderError, onRenderSuccess, page, pageIndex, pageNumber, textContent, viewport])` — **ANY identity change in `customTextRenderer` OR `onRenderSuccess` wipes `layer.innerHTML = ''` and rebuilds the entire text layer!**
- **`TextLayer.css` exact behavior** `[VERIFIED: node_modules/react-pdf/dist/esm/Page/TextLayer.css:51-57]`:
  - `.textLayer :is(span, br) { color: transparent; position: absolute; white-space: pre; cursor: text; margin: 0; transform-origin: 0 0; }`
  - Wrapping matches in nested `<span>` triggers `position: absolute` (layout explosion). With `CSS.highlights`, no wrapper element is inserted at all.
- **`pdfjs-dist` `TextLayer` DOM emission** `[VERIFIED: node_modules/pdfjs-dist/build/pdf.mjs:10686,10838-10927,11743-11790]`:
  - `MAX_TEXT_DIVS_TO_RENDER = 100000` (line `10686`).
  - Marked content items (`item.str === undefined`, line `10838`) wrap child `<span>`s inside `<span class="markedContent">` and emit no text characters.
  - Line `10859,10920`: `hasText: geom.str !== ""` — empty strings append **no `<span>`**; whitespace-only `" "` **does** append a `<span>`.
  - Line `10896`: `textDiv.textContent = geom.str;`
  - Lines `10923-10927`: `if (textDivProperties.hasEOL)` appends `<br role="presentation">` (no DOM `Text` node).
  - Lines `11743-11763`: `streamTextContent({ includeMarkedContent = false, disableNormalization = false } = {})`; `getTextContent(params = {})` wraps `streamTextContent(params)` with the same default `disableNormalization: false`.

### 2. Head-to-Head Comparison

| Criterion | **`CSS.highlights` (`Highlight` + `Range`) — WINNER** | Query-memoized HTML-escaped `customTextRenderer` `<mark>` |
|-----------|-------------------------------------------------------|-----------------------------------------------------------|
| **Cross-span phrases** (`"hello world"` across adjacent `<span>`s or `<br>`) | **PASS (native)** — searches concatenated page text; emits 1 `Range` per intersecting DOM `Text` node | **FAIL / complex** — `customTextRenderer` runs per individual `item.str` (`TextLayer.js:144-146`), forcing manual pre-computation of partial slice maps per item; breaks on `TextLayer.js:148` empty-item index drift |
| **Zero HTML injection / mangling** (`<script>`, `a < b & c > d`, `C++`, `f(x)`) | **PASS (structural guarantee)** — never writes `innerHTML`, never parses HTML, never compiles `RegExp` | **PASS only with discipline** — requires flawless HTML escaping before `<mark>` insertion; single slip creates Electron XSS or swallows `<int>` |
| **Virtualized mount/unmount & `display: none` popup (`f5580f0`) & multi-viewer isolation** | **PASS** — ranges built lazily per mounted page inside `onRenderTextLayerSuccess` and cleared on page unmount/scale change; static CSS names isolated via module-level `Map<symbol, ViewerHighlights>` | **PARTIAL** — works on mount/unmount, but rebuilds text layer on every query change for all mounted pages; still shares DOM teardown cost when toggling search off |
| **Zero loss of user text selection when stepping matches** | **PASS (100%)** — DOM and `TextLayer` are never mutated on query typing, stepping `Enter`/`Shift+Enter`, or closing search; `::selection` paints cleanly alongside highlights | **FAIL on typing/closing** — changing `customTextRenderer` identity clears `layer.innerHTML = ''` (`TextLayer.js:120,157`), wiping selection; active match requires extra imperative DOM class-toggling logic anyway |
| **Scroll-to-match centering** | **PASS (native)** — `activeRanges[0].getBoundingClientRect()` returns exact client coordinates even on `scaleX`-transformed or rotated text runs | **PASS** — requires `querySelector('mark[data-match-id="..."]').getBoundingClientRect()` (which fails if a match was split across items or missed by `TextLayer.js:148` drift) |

### 3. Decisive Choice & Architecture

**WINNER: `CSS.highlights` API** (`pdf-search-match` + `pdf-search-active`).

- **Static CSS rules in `src/index.css`** (intentionally **omitting `color`** so `.textLayer :is(span, br)` keeps `color: transparent` and canvas glyphs stay razor-sharp with zero ghost text):
  ```css
  ::highlight(pdf-search-match) {
    background-color: rgba(250, 204, 21, 0.38);
  }

  ::highlight(pdf-search-active) {
    background-color: rgba(249, 115, 22, 0.58);
  }
  ```
- **Multi-viewer isolation** (CSS `::highlight(<ident>)` requires static names, so dynamic per-instance names don't work in CSS): keep a tiny module-scoped registry in `pdfSearch.ts` keyed by `const viewerIdRef = useRef(Symbol('pdf-viewer'))`:
  - `setViewerHighlights(viewerId, matchRanges, activeRanges)` updates only that viewer's bucket and rebuilds `CSS.highlights` (`pdf-search-match` with `priority = 0`, `pdf-search-active` with `priority = 1`).
  - `clearViewerHighlights(viewerId)` deletes only `viewerId`'s bucket and removes global keys only when no viewer has ranges remaining.
- **Avoid spread stack overflow:** Populate each `Highlight` via a `for (const r of ranges) highlight.add(r)` loop — **never** `new Highlight(...ranges)` (dense single-char queries like `"e"` could exceed JS call-argument limits).
- **Runtime capability guard:**
  ```ts
  export function isCssHighlightSupported(): boolean {
    return (
      typeof CSS !== 'undefined' &&
      'highlights' in CSS &&
      typeof Highlight !== 'undefined'
    );
  }
  ```
  If ever false, skip range registration gracefully without crashing (auto-scroll, counter, and navigation still work).
- **Documented contingency (do NOT build proactively — YAGNI):** Only if Phase 4's live Electron `33.4.11` smoke test uncovers a Chromium 130 paint defect in `::highlight()` over `color: transparent` / `scaleX` spans, fall back to HTML-escaped `<mark>` via `customTextRenderer` memoized strictly on `[debouncedQuery]` (with imperative active-class toggle and entity escaping `& < > " '` before wrapping).

## Architecture Patterns

### 1. System Data Flow

```text
User presses Ctrl+F (or clicks Toolbar Search icon)
    │
    ▼
Active Host Router (VideoPlayer.tsx / StandalonePdfViewer.tsx)
  └─ guards: !showCompletionModal && isPdfActive
    │
    ▼
pdfViewerRef.current.openSearch()
  ├─ closes zoom popover & cancels page-jump edit
  ├─ sets isSearchOpen = true, bumps searchFocusTick (re-focus + select text)
  ▼
PdfSearchBar (floating absolute below 36px PdfToolbar — zero ResizeObserver churn)
  ├─ query debounced 150ms (or immediate on Enter)
  ├─ query empty/whitespace → cancel active search, clear matches & highlights
  ▼
pdfSearch.ts: runCancellableSearch(pdfProxy, cache, query, token, onProgress)
  ├─ batches of 8 pages (setTimeout(0) yield between batches)
  ├─ page.getTextContent() (default disableNormalization: false) → CachedPageText
  ├─ literal case-insensitive indexOf (zero RegExp), capped at MAX_SEARCH_MATCHES (5000)
  ├─ emits progress ("Searching…") → final matches[] sorted in reading order
  ▼
Pick initial active match: first match with pageIndex >= currentPage - 1, else 0
    │
    ├──► Visible mounted pages: TreeWalker(SHOW_TEXT) → per-node Range[]
    │      → setViewerHighlights(viewerId, matchRanges, activeRanges)
    │
    └──► Active match scroll (Two-Phase Virtualized Jump):
           ├─ Already mounted & TextLayer rendered → measure activeRanges[0].getBoundingClientRect()
           │    scroll only if outside [container.top + 52, container.bottom - 24] → target ~36% from top
           └─ Unmounted or rendering → store pendingMatchJumpRef
                Phase A: stopAllScrolling(), scroll to layout.topOffsets[pageIndex], sync visibleRange
                Phase B: onRenderTextLayerSuccess(pageIndex) → rebuild page ranges → measure & center
```

### 2. Lazy Cancellable Literal Search & DOM Text Alignment (`src/components/pdf/pdfSearch.ts`)

**Exact concatenation rule (`pdfjs-dist@4.8.69` verified above):**
- Call `page.getTextContent()` with **no overrides** (keeps `disableNormalization: false` identical to `TextLayer.js:121`, and `includeMarkedContent: false` omitting non-text markers).
- Every item with `'str' in item && item.str.length > 0` matches the exact order and UTF-16 code units of `document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)` inside `.react-pdf__Page__textContent` (note `.endOfContent` has zero text nodes; `<br>` has zero text nodes; `markedContent` wrappers are traversed recursively by `TreeWalker`).
- **Line-break (`hasEOL`) handling:** When `item.hasEOL === true` and `item.str.length > 0` and neither the trailing char of `item.str` nor the leading char of the next non-empty item is whitespace, insert a single synthetic `' '` boundary recorded in `eolRawOffsets: number[]`. This makes `"hello world"` match cleanly across wrapped lines while keeping raw DOM offsets exact. (Soft-hyphen `\u00AD` stripping stays deferred to v2 `POL-04`.)
- **Unicode case-expansion safety:** Track `hasCaseExpansion: boolean` per page (true if any code point's `toLowerCase().length !== ch.length`, e.g., Turkish `İ` → `i\u0307`).
  - **Fast path** (`eolRawOffsets.length === 0 && !hasCaseExpansion`): `rawStart = matchStart`, `rawEnd = matchEnd` in O(1).
  - **General path**: walk `rawText` by code point (`codePointAt` so surrogate pairs for math symbols / emoji / CJK Ext-B keep exact UTF-16 offsets) emitting synthetic spaces at `eolRawOffsets` to map `[matchStart, matchEnd)` → `[rawStart, rawEnd)` accurately.
- **Compact cache (`pageTextCacheRef`):** Store `Map<number, CachedPageText>` where each entry holds `{ rawText, searchLower, eolRawOffsets, hasCaseExpansion }`. A 500-page textbook (~3,000 chars/page) uses only ~6 MB total strings (no 48 MB per-char offset arrays). Clear `pageTextCacheRef` and `pdfDocRef` on `pdfUrl` / `retryKey` / unmount.
- **Yielding & cancellation:**
  - `SEARCH_BATCH_SIZE = 8` pages per turn; yield via `await new Promise<void>((r) => setTimeout(r, 0))` between batches so 1080p `<video>` decode and `rAF` scrolling stay responsive.
  - Check `token.cancelled` after every `await` (inside batch loop and right after yield). Cancel immediately on: (1) query change, (2) search bar close, (3) document change / retry, (4) unmount.
  - Skip empty/whitespace-only queries (`!query.trim()` → clear matches/highlights).
  - Literal case-insensitive `indexOf`:
    ```ts
    const needle = query.toLowerCase();
    let from = 0;
    while (from <= haystack.length - needle.length) {
      const idx = haystack.indexOf(needle, from);
      if (idx === -1) break;
      // record match [idx, idx + needle.length) mapped to [rawStart, rawEnd)
      from = idx + Math.max(1, needle.length); // non-overlapping matches
    }
    ```
  - Handles `C++`, `f(x)`, `a < b & c > d`, `<script>alert(1)</script>`, `[0]`, `(test)` safely with zero `RegExp` compilation and zero ReDoS risk.
  - **Scanned / image-only PDFs:** All pages yield empty `rawText`, loop finishes cleanly with `matches = []`, `isSearching = false`, UI displays **`0 of 0`**.
  - **Single-char safety cap:** Stop appending past `MAX_SEARCH_MATCHES = 5000` (store `isTruncated = true` and show e.g. `1 of 5000+` so searching `"a"` on a 500-page textbook never allocates 150,000 match objects).
- **Per-node DOM `Range` builder (`buildRangesForPage`):**
  - Collect all `Text` nodes inside `layer` via `document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)`.
  - Maintain running `[nodeRawStart, nodeRawEnd)` cursor across `Text` nodes.
  - For each match `[rawStart, rawEnd)` (matches are sorted non-overlapping on the page, so walk with a single two-pointer scan — O(nodes + matches)!), emit one `Range` per intersecting `Text` node clamped to `[0, node.nodeValue.length]` (`document.createRange()`, `setStart`, `setEnd`).
  - If `rawEnd > totalDomLen` (e.g., `MAX_TEXT_DIVS_TO_RENDER = 100000` hit at `pdf.mjs:10686`), stop/clamp safely — never throw `IndexSizeError`.

### 3. Two-Phase Auto-Scroll to Unmounted Virtualized Pages (`SRCH-03`)

- **Stable `onRenderTextLayerSuccess` callback (CRITICAL):**
  Because `TextLayer.js:157-166` puts `onRenderSuccess` in its `useLayoutEffect` deps, passing an inline arrow inside `visiblePageIndices.map(...)` rebuilds every page's text layer on every React re-render!
  **Fix:** Either wrap each page in `React.memo` (`PdfPageSlot`) **or** cache stable per-page callbacks in `textLayerCallbacksRef = useRef<Map<number, () => void>>(new Map())`, dispatching through a `useLatestRef` handler `handleTextLayerRendered(pageIndex)`.
- **Track live text layers:**
  `renderedTextLayersRef = useRef<Map<number, { el: HTMLElement; scale: number }>>(new Map())`
  - Record on `onRenderTextLayerSuccess(pageIndex)` by reading `slotEl.querySelector<HTMLElement>('.react-pdf__Page__textContent')` (or storing page slot refs in `pageSlotRefs.current.get(pageIndex)`).
  - Delete stale entry on `<PdfPageSlot>` unmount **and** treat entries with `entry.scale !== effectiveScale` as not-yet-rendered! (Remember `Page.js:180` remounts `TextLayer` under key `${pageIndex}@${scale}/${rotate}` whenever scale changes.)
- **Jump sequence (`scrollToMatch(match)`):**
  1. Call `stopAllScrolling()` and cancel `restoreFrameRef.current` (prevents old scroll restore from overwriting the jump).
  2. Check if `renderedTextLayersRef.current.get(match.pageIndex)` exists with `entry.scale === effectiveScale`.
  3. **If ready (Case A — mounted):** Ensure highlights are synced for mounted pages; compute `matchRect = activeRanges[0].getBoundingClientRect()` and `containerRect = el.getBoundingClientRect()`. Only scroll if outside the comfortable band:
     - Vertical band: `[containerRect.top + 52, containerRect.bottom - 24]` (`52px` clears the floating `PdfSearchBar`!).
     - Target: `targetTop = el.scrollTop + (matchRect.top - containerRect.top) - el.clientHeight * 0.36`, clamped `[0, maxScrollTop]`.
     - Horizontal check (when zoomed past container width): if `matchRect.left < containerRect.left + 24 || matchRect.right > containerRect.right - 24`, adjust `el.scrollLeft` similarly to center horizontally.
     - Update `lastScrollTopRef.current = targetTop`, update `lastAnchorRef.current = captureScrollAnchor(...)`, call `syncVisibleRange()`.
  4. **If not ready (Case B — virtualized out or rendering):**
     - Store `pendingMatchJumpRef.current = { matchKey, pageIndex: match.pageIndex, rawStart: match.rawStart, rawEnd: match.rawEnd }`.
     - **Phase A:** Scroll `el.scrollTop` to clamped `layout.topOffsets[match.pageIndex]`, update `lastScrollTopRef.current`, update `lastAnchorRef.current = { pageIndex: match.pageIndex, fraction: 0, anchorRatio: 0 }`, and call `applyRangeAndPage(...)` immediately so `<Page pageNumber={match.pageIndex + 1} />` mounts on this render.
     - **Phase B:** When `handleTextLayerRendered(pageIndex)` fires and matches `pendingMatchJumpRef.current?.pageIndex === pageIndex`, clear `pendingMatchJumpRef.current = null`, rebuild highlights for that page, then execute Case A's exact rect-centering logic!
  5. **Cancel `pendingMatchJumpRef` on:** user `wheel` / scrollbar `pointerdown` / arrow/page/Home/End/jump navigation, switching to a different match (replaced), `closeSearch()`, `pdfUrl`/`retryKey` change, or unmount. (Do **not** clear it on Phase A's programmatic `el.scrollTop = approxTop`!)

### 4. `PdfSearchBar.tsx` Docking Geometry & Width Math (`SRCH-01`)

**Dock below `PdfToolbar` as a floating overlay inside the `relative flex-1 min-h-0` scroll wrapper:**

```tsx
<div className="flex h-full w-full min-h-0 min-w-0 flex-col bg-white">
  <PdfToolbar ... /> {/* h-[36px] shrink-0 */}
  <div className="relative flex-1 min-h-0 w-full">
    {isSearchOpen && (
      <PdfSearchBar ... /> /* absolute top-1.5 right-2 z-20 */
    )}
    <div ref={scrollContainerRef} ... className="h-full w-full overflow-y-auto overflow-x-auto bg-white select-text" ...>
      ...
    </div>
  </div>
</div>
```

- **Why floating `absolute` beats normal-flow flex bar:** Opening/closing `Ctrl+F` does **NOT** shrink `scrollContainerRef.clientHeight`, preventing `ResizeObserver` churn and preventing full canvas re-rasterization in **Fit Page** (`col` split) mode!
- **Clearance verified across all 3 modes:**
  - **Standalone (`StandalonePdfViewer.tsx:371`, `App.tsx:72`):** App drag overlay (`h-[36px]`) is hidden when `currentView === 'pdf-viewer'`. Top bar (`p-3` ≈ `57px`) + `PdfToolbar` (`36px`) + `top-1.5` (`6px`) = **`~99px`**, comfortably below Electron's `36px` `titleBarOverlay` (`electron/main.ts:785-790`).
  - **Split (`PdfViewer.tsx:56`):** `40px` header + `36px` `PdfToolbar` + `6px` = scoped strictly inside the PDF pane; zero video control overlap.
  - **Popup (`VideoPlayer.tsx:41`, `POPUP_MIN_W = 300`):** Inner width `298px` (`1px` borders). `PdfSearchBar` styled `absolute top-1.5 right-2 z-20 h-[34px] w-[280px] max-w-[calc(100%-16px)]` (input `flex-1 min-w-0`, status badge `whitespace-nowrap tabular-nums`, prev/next/close `w-[22px] h-[22px]`), with `onMouseDown={(e) => e.stopPropagation()}` so clicking never drags the popup, well above the bottom-right `16px × 16px` resize handle.
- **`PdfToolbar.tsx` right-group width budget at `300px` popup (`298px` inner / `288px` safe target):**
  - Outer `px-1.5` = `12px`, 2 group gaps (`gap-1`) = `8px`.
  - Left group (`page input + " / N"`): `~56px` (2-digit) to `~92px` (4-digit `1200 / 1200`).
  - Center group (`-`, `100% v`, `+`): `24 + 2 + 50 + 2 + 24 = 102px` (to `~108px` at `400%`).
  - Right group (Fit Width `24` + Fit Page `24` + **Search `24`** + two `2px` gaps): **`76px`**.
  - **Total:** **`254px`** typical (fits inside `288px` with `34px` to spare!). Worst-case 4-digit PDF = `296px` (tight against `298px` and overflows `288px` by `8px` — trimming the zoom preset button from `min-w-[50px] px-1.5` to `min-w-[44px] px-1` recovers ~`10px` headroom even on 1,000+ page textbooks!).
- **Handle updates in `PdfCanvasViewerHandle` (`PdfCanvasViewer.tsx:48-66`):**
  - `openSearch()`: closes toolbar zoom menu & cancels page-jump edit; sets `isSearchOpen = true` and increments `searchFocusTick` (guarantees repeated `Ctrl+F` re-focuses AND calls `inputRef.current.select()` even when search is already open!).
  - `closeSearch()`: if not open, returns `false`; otherwise cancels active search + `pendingMatchJumpRef`, clears query/matches/highlights, blurs input, sets `isSearchOpen = false`, returns `true`.
  - `isSearchOpen()`: reads `isSearchOpenRef.current`.

### 5. `PdfSearchBar.tsx` Keys & Full 5-Layer `Escape` Stack (`SRCH-05`)

- **Inside `PdfSearchBar` `<input>` `onKeyDown`:**
  - `Enter` (no Ctrl/Meta/Alt): `e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopPropagation();` → `Shift+Enter` calls `onPrevMatch()`, plain `Enter` calls `onNextMatch()` (if query changed and debounce hasn't fired yet, flush search immediately on `Enter`!).
  - `Escape`: `e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopPropagation();` → calls `closeSearch()` (clears query + highlights + blurs input so arrow scrolling resumes immediately!). *Note: `e.nativeEvent.stopPropagation()` is mandatory in React 18 so native `document` listeners don't also fire — matches `PdfToolbar.tsx:194-203`.*
  - Do **NOT** stop propagation for `Ctrl+F` or `Ctrl+=`/`-`/`0` — they must bubble to `document` so `Ctrl+F` re-focuses/selects search and `Ctrl+=`/`-`/`0` zooms/resets the PDF even while typing in search!
  - All other keys (`j`, `k`, `l`, `h`, `;`, ` `, `f`, `m`, `n`, `p`, `[`, `]`, `ArrowUp/Down/Left/Right`, `+`, `-`, `=`) are naturally protected from video/PDF shortcuts by `isEditableTarget(e.target)` (`src/utils/keyboard.ts:16-23`, checks `tag === 'INPUT'`).
- **Complete verified `Escape` priority stack:**

| Layer | `VideoPlayer.tsx:598-625` | `StandalonePdfViewer.tsx:266-288` |
|-------|---------------------------|-----------------------------------|
| 0 (Modal) | `showCompletionModal` → close modal (`Ctrl+F` & `Ctrl+=/-/0` also gated by `!showCompletionModal` at lines `585,591`) | N/A |
| 1 | `isPdfActive && pdfViewerRef.current?.cancelPageJump()` | `pdfViewerRef.current?.cancelPageJump()` |
| 2 | `isPdfActive && pdfViewerRef.current?.closeSearch()` | `pdfViewerRef.current?.closeSearch()` |
| 3 | Host dropdowns (`showLayoutMenu`, `showPdfSelector`, `showVideoSelector`, `showSpeedMenu`) **and** `pdfViewerRef.current?.closeToolbarMenus()` (non-short-circuiting) | Host dropdowns (`showVideoSelector`, `showPdfSelector`, `showLayoutMenu`) **and** `pdfViewerRef.current?.closeToolbarMenus()` |
| 4 | `layoutMode !== 'none'` → stop scroll, `setLayoutMode('none')`, `setIsPopupMinimized(false)` | `popupVideo` → `setPopupVideo(null)` |
| 5 | `void handleBack()` | `stopAllScrolling(); closePdf();` |

- **Minimized popup edge case (`VideoPlayer.tsx:582`):** `isPdfActive = layoutMode !== 'none' && !!activePdf && !isPopupMinimized`. If a user opens search and then minimizes the popup (`display: none`), plain arrows cleanly revert to video volume and `Escape` hits Layer 4 to close the minimized popup without getting trapped on a hidden search bar. Closing or switching PDFs clears `CSS.highlights` cleanly.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Text highlighting inside PDF text layers | Custom `<mark>` HTML string builder / `customTextRenderer` | `CSS.highlights` (`Highlight` + `Range` + `::highlight()`) | Eliminates XSS, layout explosion, `TextLayer.js:148` index drift, and selection loss on Chromium 130 |
| Regex escaping / ReDoS guard | `new RegExp(escapeRegex(q), 'gi')` | Lowercase literal `indexOf` | Zero syntax crashes, zero ReDoS, handles `C++`, `f(x)`, `[0]`, `(test)` trivially |
| Dynamic CSS highlight pseudo-element names | Injecting `<style>` tags with `::highlight(pdf-${id})` | Static `pdf-search-match` / `pdf-search-active` + `Symbol`-keyed registry map | CSS `::highlight()` identifiers are static; registry isolates viewers cleanly |
| `TextLayer` child lookup by `itemIndex` | Scraping `[role="presentation"]` children by `item` loop | `document.createTreeWalker(layer, NodeFilter.SHOW_TEXT)` | Immune to `markedContent` nesting, `<br>`, and `TextLayer.js:148` empty-item index drift |
| Separate virtualized jump math | `element.scrollIntoView({ behavior: 'smooth' })` | Two-phase `layout.topOffsets` + `Range.getBoundingClientRect()` | Works for unmounted pages, respects `scrollBehavior: 'auto'`, clears floating search bar |

## Common Pitfalls

### Pitfall 1: Inline `onRenderTextLayerSuccess` Destroys User Text Selection
- **What goes wrong:** Passing `onRenderTextLayerSuccess={() => handleRendered(pageIndex)}` inside `.map(...)` recreates the function every render. `TextLayer.js:157-166` lists `onRenderSuccess` in its `useLayoutEffect` deps, wiping `layer.innerHTML = ''` and destroying user selection on every search state update.
- **How to avoid:** Cache stable per-page callbacks in a `Map<number, () => void>` (or wrap in `React.memo` `PdfPageSlot`).

### Pitfall 2: React 18 `e.stopPropagation()` Does Not Stop `document` Keydown Listeners
- **What goes wrong:** Pressing `Escape` inside `PdfSearchBar`'s `<input>` closes search AND fires `VideoPlayer`/`StandalonePdfViewer`'s native `document.addEventListener('keydown', ...)` listener in the same tick, also closing host menus or the PDF pane.
- **How to avoid:** Call `e.nativeEvent.stopPropagation()` alongside `e.stopPropagation()` for `Enter`, `Shift+Enter`, and `Escape` inside `PdfSearchBar` (matching `PdfToolbar.tsx:194-203`).

### Pitfall 3: Setting `color` Inside `::highlight(...)` Causes Ghost Text
- **What goes wrong:** Adding `color: #000` in `::highlight(pdf-search-match)` makes the transparent DOM text visible on top of the crisp PDF `<canvas>` glyphs, creating blurry double text.
- **How to avoid:** Style **only `background-color`** inside `::highlight(...)` so `.textLayer :is(span, br)` keeps `color: transparent`.

### Pitfall 4: `new Highlight(...ranges)` Stack Overflow on Single-Char Searches
- **What goes wrong:** Spreading thousands of `Range` objects into `new Highlight(...ranges)` throws `RangeError: Maximum call stack size exceeded`.
- **How to avoid:** Instantiate `new Highlight()` and populate via `for (const r of ranges) highlight.add(r)`. Also cap total match objects (`MAX_SEARCH_MATCHES = 5000`).

### Pitfall 5: `Fit Page` Re-Rasterization When Search Bar Opens
- **What goes wrong:** Inserting `PdfSearchBar` in normal flex flow shrinks `scrollContainerRef.clientHeight`, triggering `ResizeObserver` and re-rendering every mounted PDF canvas in Fit Page mode.
- **How to avoid:** Float `PdfSearchBar` via `position: absolute` inside the `relative flex-1 min-h-0` scroll wrapper below `PdfToolbar`.

### Pitfall 6: `pendingMatchJumpRef` Cleared by Phase A's Own Scroll or Stale `TextLayer`
- **What goes wrong:** Phase A sets `scrollTop = layout.topOffsets[pageIndex]`, or reuses a `TextLayer` entry from an older `scale`, causing the jump to miss or never fire.
- **How to avoid:** Clear `pendingMatchJumpRef` only on manual user input (`wheel`, scrollbar `pointerdown`, nav keys) / match change / close / doc change; store `{ el, scale }` in `renderedTextLayersRef` and reject entries where `scale !== effectiveScale`.

## Code Examples

### `src/components/pdf/pdfSearch.ts` — Core Highlight Registry Pattern
```ts
const MATCH_HIGHLIGHT_NAME = 'pdf-search-match';
const ACTIVE_HIGHLIGHT_NAME = 'pdf-search-active';

interface ViewerHighlightBucket {
  matchRanges: Range[];
  activeRanges: Range[];
}

const viewerBuckets = new Map<symbol, ViewerHighlightBucket>();

export function isCssHighlightSupported(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    'highlights' in CSS &&
    typeof Highlight !== 'undefined'
  );
}

function syncGlobalHighlights(): void {
  if (!isCssHighlightSupported()) return;

  const matchHighlight = new Highlight();
  matchHighlight.priority = 0;
  const activeHighlight = new Highlight();
  activeHighlight.priority = 1;

  let matchCount = 0;
  let activeCount = 0;
  for (const bucket of viewerBuckets.values()) {
    for (const r of bucket.matchRanges) {
      matchHighlight.add(r);
      matchCount++;
    }
    for (const r of bucket.activeRanges) {
      activeHighlight.add(r);
      activeCount++;
    }
  }

  if (matchCount > 0) CSS.highlights.set(MATCH_HIGHLIGHT_NAME, matchHighlight);
  else CSS.highlights.delete(MATCH_HIGHLIGHT_NAME);

  if (activeCount > 0) CSS.highlights.set(ACTIVE_HIGHLIGHT_NAME, activeHighlight);
  else CSS.highlights.delete(ACTIVE_HIGHLIGHT_NAME);
}

export function setViewerHighlights(
  viewerId: symbol,
  matchRanges: Range[],
  activeRanges: Range[],
): void {
  viewerBuckets.set(viewerId, { matchRanges, activeRanges });
  syncGlobalHighlights();
}

export function clearViewerHighlights(viewerId: symbol): void {
  if (viewerBuckets.delete(viewerId)) {
    syncGlobalHighlights();
  }
}
```

### `buildRangesForPage` — Two-Pointer `TreeWalker` Mapping
```ts
export interface PageSearchMatch {
  matchIndex: number;   // global index into matches[]
  pageIndex: number;    // 0-based
  rawStart: number;     // UTF-16 start offset across DOM Text nodes
  rawEnd: number;       // UTF-16 end offset (exclusive)
}

export function buildRangesForPage(
  layer: HTMLElement,
  pageMatches: PageSearchMatch[],
  activeMatchIndex: number,
): { matchRanges: Range[]; activeRanges: Range[] } {
  const matchRanges: Range[] = [];
  const activeRanges: Range[] = [];
  if (pageMatches.length === 0) return { matchRanges, activeRanges };

  const walker = document.createTreeWalker(layer, NodeFilter.SHOW_TEXT);
  const nodes: Array<{ node: Text; start: number; end: number }> = [];
  let cursor = 0;
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    const len = textNode.nodeValue?.length ?? 0;
    if (len > 0) {
      nodes.push({ node: textNode, start: cursor, end: cursor + len });
      cursor += len;
    }
    current = walker.nextNode();
  }
  if (nodes.length === 0) return { matchRanges, activeRanges };

  let nodePtr = 0;
  for (const m of pageMatches) {
    if (m.rawStart >= cursor) break;
    const clampedEnd = Math.min(m.rawEnd, cursor);
    while (nodePtr < nodes.length && nodes[nodePtr].end <= m.rawStart) nodePtr++;
    const isActive = m.matchIndex === activeMatchIndex;
    for (let i = nodePtr; i < nodes.length && nodes[i].start < clampedEnd; i++) {
      const seg = nodes[i];
      const startOff = Math.max(0, m.rawStart - seg.start);
      const endOff = Math.min(seg.node.nodeValue!.length, clampedEnd - seg.start);
      if (endOff > startOff) {
        const range = document.createRange();
        range.setStart(seg.node, startOff);
        range.setEnd(seg.node, endOff);
        if (isActive) activeRanges.push(range);
        else matchRanges.push(range);
      }
    }
  }
  return { matchRanges, activeRanges };
}
```

## Final Packaged Windows Offline Verification Matrix (`SRCH-05` + `PDFE-07`)

### Automated Build & Typecheck Commands (Verified This Session)

- **Direct strict `tsc --noEmit` on PDF subsystem** *(avoids pre-existing `tsconfig.node.json` `TS6310` error verified at `tsconfig.json(27,18)`)*:
  ```powershell
  npx tsc --noEmit --strict --skipLibCheck --isolatedModules --moduleResolution bundler --module ESNext --target ES2020 --lib ES2020,DOM,DOM.Iterable --jsx react-jsx --allowImportingTsExtensions src/utils/keyboard.ts src/components/pdf/pdfVirtualizer.ts src/components/pdf/pdfSearch.ts src/components/pdf/PdfToolbar.tsx src/components/pdf/PdfSearchBar.tsx src/components/pdf/PdfCanvasViewer.tsx
  ```
  *(Verified exit code `0` on the existing 4 files in this session; add `pdfSearch.ts` and `PdfSearchBar.tsx` once created, plus `PdfViewer.tsx`, `StandalonePdfViewer.tsx`, `VideoPlayer.tsx` as scoped sanity check.)*
- **Renderer build:** `npx vite build` (confirm `dist/assets/pdf.worker.min-*.mjs`, `dist/cmaps/`, `dist/standard_fonts/` emitted).
- **Unpacked Windows build:** `npx electron-builder --dir` → updates `release/win-unpacked/Study Planner.exe`.
- **Repo hygiene check:** `git status --short` confirms ONLY intended Phase 4 files changed; untouched: `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`, `package.json`, `package-lock.json`.

### Manual Packaged Verification Checklist (`release/win-unpacked/Study Planner.exe`)

| Category | Concrete Check | Pass Criteria |
|----------|---------------|---------------|
| **Offline & Worker** | Disconnect network / enable Windows Airplane Mode; open PDF; inspect DevTools Network & Console | Zero external/CDN requests; zero `"Setting up fake worker"` warnings; real Web Worker thread active |
| **Stress Test** | Open 200+ page textbook alongside concurrent 1080p HTML5 video; scroll & run `Ctrl+F` search | Smooth scrolling + steady playback; bounded GPU/RAM (no linear canvas memory leak) |
| **Windows DPI** | Test at 125%, 150%, and 200% Windows Display Scaling | Sharp text (`dpr <= 2`), crisp toolbar & `PdfSearchBar`, smooth arrow scrolling |
| **Edge-Case PDFs** | `C# & 100%?.pdf` (spaces + special chars), CJK/non-ASCII filename & content, scanned/image-only PDF, corrupted & password-protected PDF | Special chars & CJK render cleanly; scanned PDF searches to `0 of 0` with no crash; corrupt/password shows error card + Retry |
| **`PDFE-07` Carry-Forward** | Select text & press `Ctrl+C` on a **text-based** PDF in Standalone, Split, and Popup modes; step search matches with `Enter`/`Shift+Enter` while text is selected | Copied text pastes accurately in all 3 modes; stepping matches does NOT wipe active user selection |
| **Search (`SRCH-01..04`)** | Open via `Ctrl+F` & toolbar Search button; test `C++`, `f(x)`, `a < b & c > d`, `<script>alert(1)</script>`, `[0]`, `(test)`, cross-span phrase, line-break phrase, wrap-around, start near `currentPage`, jump from page 1 to unmounted page 180+; inspect `300px` popup | Zero crashes/HTML swallowing; yellow matches & distinct orange active match; zero ghost text (`color: transparent` preserved); `::selection` readable; unmounted target scrolls cleanly into comfortable view; `PdfSearchBar` clears `36px` `titleBarOverlay` and never overlaps video controls; `PdfToolbar` fits inside `300px` popup |
| **Keyboard / `Alt+Tab` / `Escape` / Fullscreen** | Arrow tap + hold in all 3 modes; `Shift+Arrow` volume+unmute; minimized popup arrows → volume + real PDF title + restore scroll; `PageUp`/`PageDown`/`Home`/`End`; `Alt+Tab` mid-hold cancels scroll; typing `j/k/l/h/;/Space/f/m/n/p/[/]/arrows/+/-/=` inside search bar triggers zero shortcuts; `Ctrl+F` re-focuses & selects text (and blocked when completion modal open); `Ctrl+=/-/0` zooms PDF only; full 5-layer `Escape` in both views; fullscreen preserved across Standalone ↔ Split & PDF/video switches; Back never hits blank screen | Every single row passes with zero console errors |

### Deferred Post-Commit v2 Handoff List (Out of Scope for v1)

- **SEC-01:** Custom privileged `sp-media://` protocol with HTTP `206` range streaming for 200+ MB PDFs, removing `webSecurity: false` (`electron/main.ts`).
- **SEC-02:** `will-navigate` / `setWindowOpenHandler` guards enabling safe clickable `AnnotationLayer` links and Document Outline / TOC drawer.
- **SEC-03:** Explicit `window:setFullscreen(enabled)` IPC channel, `tsconfig.node.json` `TS6310` fix, and excluding unused native `canvas` / `@napi-rs/canvas` binaries from installer output.
- **POL-01..POL-05:** `localStorage` per-PDF last page/zoom, `Ctrl`+Wheel zoom, `Shift+Arrow` volume in `StandalonePdfViewer`'s `VideoPopup`, soft-hyphen `\u00AD` cross-line normalization, and match-case / whole-word toggles + selection pre-fill.

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | In Electron `33.4.11` (Chromium `130.0.6723.191`), `::highlight()` with `background-color` only (omitting `color`) preserves `.textLayer`'s `color: transparent` with zero ghost text, aligns with `transform: scaleX(...)` spans, and composites cleanly with `::selection`. | Highlighting Spike | Low-medium — verified on Chromium spec/MDN, NOT visually run in live `Study Planner.exe` yet; if smoke test reveals a paint defect, switch to the documented query-memoized HTML-escaped `<mark>` fallback in Wave 2. |
| A2 | `MAX_SEARCH_MATCHES = 5000` is high enough for real study textbooks while bounding JS allocations on 1-character queries (e.g., `"a"`). | Architecture Patterns §2 | Low — pure constant in `pdfSearch.ts`, trivial to tune if needed. |

## Environment Availability

- **Node.js / npm / TypeScript:** Available (`tsc` `5.9.3` verified exit 0 via direct strict flags; `TS6310` confirmed on `-p tsconfig.json`).
- **Packaged Electron binary:** `release/win-unpacked/Study Planner.exe` present (`188,826,112` bytes, verified this session); `node_modules/electron/dist/electron.exe` is `33.4.11` (`chrome: 130.0.6723.191`).
- **Test runner:** None in repo (`nyquist_validation: false` in `.planning/config.json`) — validation uses scoped strict `tsc --noEmit`, `npx vite build`, `npx electron-builder --dir`, and the manual packaged offline matrix above.

## Security Domain

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V5 Input Validation / XSS (V5.3) | **yes** | `CSS.highlights` eliminates `innerHTML` completely; literal `indexOf` eliminates `RegExp` injection / ReDoS; `PdfSearchBar` renders query only via React controlled `value` |
| V2 / V3 / V4 / V6 | no | Single-user offline desktop app; no auth/sessions/crypto; file access remains via existing unchanged `getPdfUrl` IPC |

## Recommended Plan / Wave Decomposition (`granularity: coarse`)

Follows Phases 1–3's proven 2-plan coarse cadence:

- **Wave 1 — `04-01-PLAN.md` (In-PDF Text Search Engine, Bar & Viewer Wiring):**
  1. `src/index.css`: add `::highlight(pdf-search-match)` and `::highlight(pdf-search-active)` rules (no `color`).
  2. `src/components/pdf/pdfSearch.ts`: lazy cancellable batched `getTextContent()` extraction (`SEARCH_BATCH_SIZE = 8`, `setTimeout(0)` yield, `MAX_SEARCH_MATCHES = 5000`), `hasEOL` + code-point Unicode-safe offset mapping, literal `indexOf`, `TreeWalker` per-node `Range[]` builder, `Symbol`-isolated `CSS.highlights` registry with runtime guard.
  3. `src/components/pdf/PdfSearchBar.tsx`: compact floating overlay (`top-1.5 right-2`, `300px`-popup-safe, `onMouseDown` `stopPropagation()`, `Searching…` / `X of Y` / `0 of 0`, wrap prev/next, `Enter`/`Shift+Enter`/`Escape` with `e.nativeEvent.stopPropagation()`).
  4. `src/components/pdf/PdfToolbar.tsx`: append `24px` `Search` toggle button to right group (`aria-pressed={isSearchOpen}`, trims zoom button `min-w-[44px] px-1` for 4-digit `300px` popup headroom).
  5. `src/components/pdf/PdfCanvasViewer.tsx`: store `pdfDocRef` + `pageTextCacheRef`, wire `openSearch`/`closeSearch`/`isSearchOpen` (`searchFocusTick`), memoize per-page `onRenderTextLayerSuccess` callbacks (`PdfPageSlot` / callback `Map`), two-phase auto-scroll to unmounted pages, clear highlights on close/doc-reset/unmount. Verify `VideoPlayer.tsx` & `StandalonePdfViewer.tsx` already route `Ctrl+F`, `Ctrl+=`/`-`/`0`, and 5-layer `Escape` (zero unneeded edits unless a subtle gap surfaces).
  *(Optional 3-plan split if desired: split `04-01` into `pdfSearch.ts` + `PdfSearchBar.tsx` and `04-02` into `PdfToolbar.tsx` + `PdfCanvasViewer.tsx`, pushing verification to `04-03`.)*
- **Wave 2 — `04-02-PLAN.md` (Packaged Windows Offline Verification & Edge-Case Hardening Gate):**
  1. Run scoped strict `tsc --noEmit`, `npx vite build`, `npx electron-builder --dir`, and `git status --short` hygiene check.
  2. Run full manual offline verification matrix above on `release/win-unpacked/Study Planner.exe` (including `PDFE-07` text selection & `Ctrl+C`, Assumption A1 `::highlight()` visual check, 200+ page + 1080p video stress test, DPI 125%–200%, special-char/CJK/scanned PDFs, full keyboard/`Escape`/`Alt+Tab`/fullscreen/Back matrix).
  3. Apply minimal targeted fixes only if verification flags a defect (re-running build + affected checks), and record the v2 deferred hardening handoff list in `04-02-SUMMARY.md`.

## Sources

### Primary (HIGH confidence)
- Workspace source files inspected directly: `src/components/pdf/PdfCanvasViewer.tsx`, `src/components/pdf/PdfToolbar.tsx`, `src/components/PdfViewer.tsx`, `src/components/StandalonePdfViewer.tsx`, `src/components/VideoPlayer.tsx`, `src/utils/keyboard.ts`, `src/index.css`, `src/App.tsx`, `electron/main.ts:775-823`, `package.json`, `tsconfig.json`.
- Installed package internals inspected directly: `node_modules/react-pdf/dist/esm/Page/TextLayer.js`, `TextLayer.css`, `Page.js`, `node_modules/pdfjs-dist/build/pdf.mjs:10686,10689-10980,11740-11815`, `node_modules/typescript/lib/lib.dom.d.ts:17811-17841,37534`, `node_modules/typescript/lib/lib.dom.iterable.d.ts:197-201`.
- Live Electron binary probe: `node_modules/electron/dist/electron.exe` (`electron: 33.4.11`, `chrome: 130.0.6723.191`, `node: 20.18.3`).

### Secondary (MEDIUM confidence)
- `[CITED: developer.mozilla.org]` — CSS Custom Highlight API (`CSS.highlights`, `Highlight.priority`, `::highlight()` supported in Chrome/Chromium since v105; allowed paint properties subset; `::selection` stacking above custom highlights).

## Metadata

**Confidence breakdown:**
- Highlighting Spike & API Types: HIGH — exact `node_modules` + Electron binary + `lib.dom` verified
- Search & Virtualized Scroll Architecture: HIGH — exact `pdf.mjs` / `TextLayer.js` / `PdfCanvasViewer.tsx` verified
- Live Chromium 130 Paint Aesthetics (`color: transparent` + `::selection`): MEDIUM — pending live `Study Planner.exe` visual smoke check (Assumptions Log A1)
- Verification Matrix & Repo Hygiene: HIGH — `TS6310`, direct `tsc` exit 0, `release/win-unpacked/Study Planner.exe`, and `git status --short` verified

**Research date:** 2026-12-27
**Valid until:** 2027-01-26 (pinned desktop stack)
