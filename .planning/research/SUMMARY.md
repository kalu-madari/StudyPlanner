# Project Research Summary

**Project:** Study Planner — Offline Embedded PDF Viewer (`react-pdf` / `pdfjs-dist` replacing `<iframe src="file:///...">`)
**Domain:** Offline-first Electron 33 + React 18 + Vite 6 + TypeScript Windows desktop PDF reader integrated alongside HTML5 video playback (standalone, split-screen, and floating popup modes)
**Researched:** 2026-12-27
**Confidence:** HIGH (on-disk repository, `node_modules` internals, and PDF.js API behavior verified directly; packaged Windows `app.asar` + `file://` module-worker runtime flagged LOW until smoke-tested in `release/win-unpacked/Study Planner.exe`)

## Executive Summary

Study Planner is migrating from Chromium's built-in `<iframe src="file:///...">` PDF plugin to a unified, offline-first `react-pdf` (`9.2.1`) / `pdfjs-dist` viewer shared across Standalone, Split-Screen, and Floating Popup modes. Experts building Electron + PDF.js readers converge on four invariants: (1) a single version-locked `pdfjs-dist` API/worker pair with locally bundled worker, `cmaps/`, and `standard_fonts/` (zero CDN); (2) one shared, virtualized `<Page>` core so 100–500 page textbooks do not exhaust GPU/canvas memory alongside concurrent video decoding; (3) centralized top-level keyboard routing with focus-independent `requestAnimationFrame` scrolling and strict modifier/input guards; and (4) non-DOM text search directly against `PDFDocumentProxy` so matches on unmounted pages are found, safely highlighted, and scrolled into view.

The single highest-priority technical fix before writing viewer UI is **resolving a pre-existing dual `pdfjs-dist` version mismatch**: root `package.json` declares `"pdfjs-dist": "^4.10.38"`, whereas `react-pdf@9.2.1` pins `"pdfjs-dist": "4.8.69"` nested in `node_modules/react-pdf/node_modules/pdfjs-dist`. Any `src/` worker import resolves to `4.10.38` against `react-pdf`'s `4.8.69` API and throws a fatal startup mismatch error while shipping two native canvas optional dependencies (`canvas` + `@napi-rs/canvas`, ~70.8 MB unpacked). Pinning `"pdfjs-dist": "4.8.69"` (exact), building one shared `src/components/pdf/PdfCanvasViewer.tsx` core backed by pure prefix-sum virtualization (`pdfVirtualizer.ts`), and refactoring `VideoPlayer.tsx` and `StandalonePdfViewer.tsx` to own one `document` `keydown`/`keyup` router each (fixing existing `Ctrl+F` → fullscreen, `VideoPopup` unguarded keys, `select-none` blocking copy, stale `useCallback` deps, and `Escape` collisions) addresses every requirement while leaving pre-existing uncommitted `electron/main.ts` / `Settings.tsx` edits untouched.

The main residual risks are: (1) **packaged Windows `file://` / `app.asar` module-worker execution** (including silent fallback to main-thread fake worker — see the verified `pdf.mjs:12037` contradiction noted under *Gaps to Address*), (2) **HTML injection/selection-wipe pitfalls in `react-pdf`'s `TextLayer.js`** (`child.innerHTML = content`), (3) **renderer-only workarounds vs. `electron/main.ts` hardening** (special-char `file:///` encoding, `AnnotationLayer` link safety, and fullscreen state sync), and (4) **canvas thrash during split-divider/popup resize**. Mitigate these by smoke-testing `release/win-unpacked/Study Planner.exe` offline right at the end of Phase 1, keeping `renderAnnotationLayer={false}` in v1 until main-process navigation guards are added, escaping all `customTextRenderer` strings (or validating Chromium 130 `CSS.highlights`), and debouncing `ResizeObserver` redraws while dragging.

## Key Findings

### Recommended Stack

Stay on the existing Electron `33.4.11` (Chromium `130.0.6723.191`, Node `20.18.3`), React `18.3.1`, Vite `6.4.3`, TypeScript `5.9.3`, Tailwind `3.4.19`, and `electron-builder` `25.1.8` toolchain with minimal dependency churn. See [STACK.md](./STACK.md) for full configuration blueprints.

**Core technologies:**
- **`react-pdf` `9.2.1` (exact, installed):** React wrapper for PDF.js (`Document`, `Page`, `pdfjs`, `TextLayer`) — supports React 18 and Chromium ≥ 119; avoid upgrading to `10.x` in this milestone.
- **`pdfjs-dist` `4.8.69` (pin exact; currently `^4.10.38` top-level):** Must match `react-pdf@9.2.1`'s exact dependency to eliminate the `4.8.69` vs `4.10.38` worker startup crash, deduplicate `node_modules`, and remove `@napi-rs/canvas` from `app.asar.unpacked`.
- **Modern ES module worker (`pdf.worker.min.mjs`, `1.31 MiB`):** Off-main-thread PDF parsing/rendering bundled via `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()` (zero new `.d.ts` files needed; legacy polyfill build and fake worker are unnecessary/harmful on Chromium 130).
- **Zero-dependency Vite static asset plugin (`node:fs` `cpSync` + dev middleware):** Copies `cmaps/` (169 files, `1.11 MiB`) and `standard_fonts/` (16 files, `0.74 MiB`) into `dist/` (automatically packed by `build.files`) and serves them identically in `vite dev`. Always build URLs with `new URL('./cmaps/', window.location.href).href`, **never** `window.location.origin` (evaluates to `"null"` under `file://`).
- **Explicit `base: './'` in `vite.config.ts`:** Currently set implicitly by `vite-plugin-electron-renderer` (`adaptElectron()`). Setting it explicitly guards relative `./assets/...` paths across future config edits.
- **Native Chromium 130 APIs (`requestAnimationFrame` + optional `CSS.highlights`):** Drive continuous smooth arrow scrolling via native `scrollTop` (no smooth-scroll libraries like `lenis`); `CSS.highlights` is available as an `innerHTML`-free search highlighting option.
- **Virtualization — zero-dependency `pdfVirtualizer.ts` (preferred over `@tanstack/react-virtual`):** See *Cross-Research Reconciliations* below; keep `@tanstack/react-virtual@^3.x` as an optional fallback only if dynamic height drift occurs.

### Expected Features

Grounded in codebase audit of `VideoPlayer.tsx`, `StandalonePdfViewer.tsx`, `PdfViewer.tsx`, and desktop PDF reader norms (PDF.js, SumatraPDF, Zotero). See [FEATURES.md](./FEATURES.md) for the full keyboard conflict matrix and UX edge-case specs.

**Must have (table stakes — v1 milestone):**
- **Offline multi-page continuous vertical scroll renderer** — shared across standalone, split, and floating popup modes; dark `#323639` reading backdrop; preserves existing headers and layout workflows.
- **Virtualized/windowed page rendering** — cached `scale: 1` dimension placeholders with `±2` overscan so 100–500 page textbooks run smoothly beside concurrent HTML5 video playback.
- **Focus-independent smooth `ArrowUp`/`ArrowDown` scrolling** — **Core Value**: works regardless of whether video, toolbar, or PDF has focus; `requestAnimationFrame` `dt`-scaled tap step + hold ramp-up + short decay, reset on `blur`/`visibilitychange`/unmount, plus `PageUp`/`PageDown` (~88% viewport overlap) and `Home`/`End`.
- **Split-view keyboard conflict resolution & guards** — visible PDF (including non-minimized popup): plain arrows scroll PDF, `Shift+ArrowUp`/`Shift+ArrowDown` adjust video volume (unmuting when rising above 0); no PDF or minimized popup: plain arrows adjust video volume. Add `isEditableTarget` + `!ctrl/meta/alt` guards on all single-key shortcuts (`VideoPlayer`, `StandalonePdfViewer`, `VideoPopup`) and fix `VideoPlayer.tsx:372` stale `useCallback` deps.
- **Text selection & copy (`TextLayer`)** — import `react-pdf/dist/Page/TextLayer.css`, render via `<Page scale={...} />` (never CSS `transform: scale`), override `VideoPlayer.tsx:839`'s root `select-none` with `user-select: text`, keep plain `Ctrl+C` untouched.
- **Zoom (`+`/`-`/presets/`Ctrl+=`/`-`/`0`) + Fit Width / Fit Page** — defaults match `#view=Fit` (`col` split → Fit Page) and `#view=FitH` (`row`/popup/standalone → Fit Width); steps from current effective scale; `ResizeObserver` live updates with `scrollbar-gutter: stable` and focal scroll anchoring; overrides Electron's default window zoom.
- **Current page indicator & editable jump-to-page input (`3 / 42`)** — midline-biased scroll tracker (`top = 1`, `bottom = numPages` clamped), select-on-focus numeric draft committing on `Enter`, reverting on `Escape`/`blur`.
- **In-PDF text search (`Ctrl+F`)** — floating compact bar below viewer header (clearing Electron's 36 px `titleBarOverlay`); lazy cancellable async `getTextContent()` index; `X of Y` counter (`Searching…` / `0 of 0` for scanned PDFs); `Enter`/`Shift+Enter` wrap navigation; auto-jump from current page and scroll to unmounted virtualized match pages; safe highlighting; strict layered `Escape` dismissal.
- **Loading/error/empty states & compact `300px` popup toolbar** — never render a blank pane or return `null` on missing/corrupt/loading PDFs.

**Should have (competitive polish — v1.x after validation):**
- Per-PDF remembered last page & zoom/fit mode in renderer `localStorage` (survives popup minimize/restore without touching `JsonDB`).
- `Ctrl` + Mouse Wheel zoom + brief corner volume/zoom HUD toast (helpful for `Shift+Arrow` muscle memory).
- Cross-span / line-break / soft-hyphen (`\u00AD`) normalized search matching (if not built directly into v1 `pdfSearch.ts`).
- `Shift+ArrowUp`/`Shift+ArrowDown` volume parity inside `StandalonePdfViewer`'s `VideoPopup`.
- Match-case toggle & pre-filling `Ctrl+F` query from active PDF text selection.

**Defer (v2+ / explicitly out of scope):**
- PDF annotations, highlights, ink drawing, editing/exporting (explicitly excluded by `PROJECT.md`).
- Document Outline / Table of Contents drawer & clickable `AnnotationLayer` external/internal links (wait until `electron/main.ts` adds `will-navigate` + `setWindowOpenHandler`).
- Two-page spread view, page rotation, scrollbar match-tick minimap.
- Anti-features to reject: remote CDNs, CSS `transform: scale` zooming, `window.find()` / `webContents.findInPage()`, eager rendering of all `<Page>` nodes, CSS `scroll-behavior: smooth` on the scroll container, blanket `.pdf-viewer-container` shortcut bailout, and touching `JsonDB` / `Settings.tsx` for PDF reading state.

### Architecture Approach

Because `src/App.tsx:86` renders `VideoPlayer` and `StandalonePdfViewer` exclusively (`key={currentView}`), use **one shared `src/components/pdf/PdfCanvasViewer.tsx` core** wrapped by two thin shells (`PdfViewer.tsx` for split/popup and `StandalonePdfViewer.tsx` for full view), with **all global `keydown`/`keyup` ownership centralized in the active top-level view** via `useLatestRef` and imperative `forwardRef` handles (`PdfCanvasViewerHandle` and `VideoPopupHandle`). Ephemeral reading state (zoom, fit mode, page, search, metrics) stays strictly local to `PdfCanvasViewer` (reset on `fileEntry.id`), while `useAppStore` keeps only routing and active media selection. See [ARCHITECTURE.md](./ARCHITECTURE.md).

**Major components:**
1. **`src/components/pdf/pdfWorker.ts` & `pdfFileUrl.ts`** — One-time offline worker/CSS bootstrap (`pdfjs-dist@4.8.69`, `TextLayer.css`, memoized `cMapUrl`/`standardFontDataUrl` options) and safe renderer-side `file:///` encoder (escaping spaces, `#`, `?`, `%`, unicode without breaking `C:/`).
2. **`src/components/pdf/pdfVirtualizer.ts`** — Pure TS math: intrinsic `scale: 1` page metrics (seeded from page 1 + cancellable batched scan), prefix-sum `topOffsets`, O(log N) binary search for `visibleRange` (`±2` overscan) and `currentPage`, fit/scale formulas, and focal scroll preservation across zoom/resize.
3. **`src/components/pdf/PdfCanvasViewer.tsx` + `PdfToolbar.tsx` + `PdfSearchBar.tsx`** — Reusable core viewer (`forwardRef<PdfCanvasViewerHandle>`), `usePdfSource` (cancellable IPC load), `ErrorBoundary`, `ResizeObserver` (debounced/preview during `isResizing`), `select-text` page wrapper, `devicePixelRatio` capped at `2`, compact reading controls, and `Ctrl+F` find bar.
4. **`src/hooks/usePdfScrollController.ts` + `useLatestRef.ts` + `src/utils/keyboard.ts`** — `dt`-clamped `rAF` tap + hold-accelerated scroll controller with stuck-key safety; shared `isEditableTarget()` / modifier helpers; ref-synced single `document` listener eliminating stale closures.
5. **`src/components/PdfViewer.tsx`, `StandalonePdfViewer.tsx`, `VideoPlayer.tsx` (refactored shells)** — `PdfViewer` wraps `PdfCanvasViewer` with draggable header (`stopPropagation()` on controls) and `layoutDir` → initial fit mapping; `StandalonePdfViewer` removes `VideoPopup`'s competing `window` listener and stops returning `null` while loading; `VideoPlayer` routes shortcuts via `isPdfActive = layoutMode !== 'none' && !!activePdf && !isPopupMinimized`.
6. **`src/stores/appStore.ts` (minimal guard)** — Check `!(await window.electronAPI.isFullscreen())` before `toggleFullscreen()` in `openVideo`/`openPdf`, and deduplicate consecutive player entries in `viewHistory` so switching PDFs/videos never exits fullscreen or leads Back to a blank screen.

### Critical Pitfalls

See [PITFALLS.md](./PITFALLS.md) for the complete 10-pitfall catalog, warning signs, and recovery costs. Top 5 roadblock pitfalls:

1. **Dual `pdfjs-dist` version mismatch (`4.8.69` vs `4.10.38`)** — Fatal runtime API/worker version crash + duplicate `canvas` / `@napi-rs/canvas` unpacked binaries (`70.83 MB`). *Prevention:* Pin `"pdfjs-dist": "4.8.69"` exact, confirm single `node_modules/pdfjs-dist` entry, verify `pdfjs.version` matches bundled worker.
2. **Packaged Electron `file://` worker / `app.asar` / silent fake-worker fallback** — `window.location.origin` is `"null"` on `file://`, and `pdf.mjs` silently falls back to main-thread `_setupFakeWorker()` on worker error (freezing video + scroll). *Prevention:* Use `new URL(..., window.location.href)` / `import.meta.url` (never `origin`), include `cmaps/` + `standard_fonts/`, smoke-test `release/win-unpacked/Study Planner.exe` offline checking DevTools for `"Setting up fake worker."`, and keep `.js` / `asarUnpack` / `workerPort` fallback ready.
3. **Eager rendering & HiDPI canvas OOM + `select-none` / `AnnotationLayer` regressions** — 200 pages at `scale=2, dpr=2` hit ~2–6 GB VRAM; `VideoPlayer.tsx:839`'s `select-none` kills text selection silently; `AnnotationLayer` defaults `true` while `electron/main.ts` has no `will-navigate` / `setWindowOpenHandler`. *Prevention:* Virtualize from day one (`±2` overscan, `dpr <= 2`), apply explicit `select-text` on `.textLayer`, and set `renderAnnotationLayer={false}` in v1.
4. **`customTextRenderer` XSS, regex crash, and selection wipe** — `TextLayer.js:147` writes directly to `child.innerHTML` and rebuilds the entire layer whenever `customTextRenderer` identity changes. *Prevention:* Never return JSX; use `toLowerCase().indexOf()` (no raw regex), HTML-escape every literal slice (`&`, `<`, `>`, `"`, `'`), wrap matches in `<mark>` (never `<span>`), memoize strictly on debounced query (never `activeMatchIndex`), and toggle active-match class imperatively (or validate Chromium 130 `CSS.highlights`).
5. **Keyboard conflicts, `Ctrl+F` fullscreen bug, `scroll-behavior: smooth` jitter, and fullscreen/Back bugs** — Bare `'f'` toggles fullscreen on `Ctrl+F`; `VideoPopup` hijacks typing inside search; `VideoPlayer.tsx:342` traps shortcuts after clicking PDF; `VideoPlayer.tsx:372` holds stale closures; CSS `scroll-behavior: smooth` fights `rAF` hold loops; `openVideo`/`openPdf` invert fullscreen and `viewHistory` hits blank screens. *Prevention:* Single view-level router with `isEditableTarget` + modifier guards, strict `Escape` chain, `scroll-behavior: auto` + `dt`-clamped `rAF` cancelled on `blur`/`visibilitychange`/wheel, `isFullscreen()` guard + `viewHistory` dedup, and `ErrorBoundary` around the viewer.

*Additional build/repo traps to guard:* Unmemoized `<Document file/options>` reloading on `VideoPlayer` `onTimeUpdate`; `ResizeObserver` canvas flashes + 6 px scrollbar oscillation (`scrollbar-gutter: stable` + drag debounce); unencoded `file:///` paths with `#`, `?`, `%`; `PdfViewer` header buttons triggering popup drag (`stopPropagation()` on every control); CSS `resize: 'both'` missing external `mouseup`; `VideoPlayer.tsx:180-183` stale `saveProgress` / unkeyed video-switch `activePdf` leak; minimized popup literal `'PDF Document'`; and `tsconfig.node.json` `TS6310` masking strict `tsc --noEmit` errors.

### Cross-Research Reconciliations

Where the 4 research documents diverged, this summary adopts one clear recommendation for roadmap creation:

| Tension | Conflicting Positions | Decision for Roadmap |
|---------|----------------------|----------------------|
| **Touching `electron/main.ts` vs repo hygiene** | `ARCHITECTURE.md` / `FEATURES.md`: do **not** touch `electron/main.ts` (uncommitted Factory Reset edits). `STACK.md`: fix `file:getPdfUrl` with `pathToFileURL`. `PITFALLS.md`: add custom `app://`/`sp-media://` protocol (HTTP `206` ranges), `window:setFullscreen`, `will-navigate`, `setWindowOpenHandler`. | **Keep `electron/main.ts` untouched during v1 PDF phases.** Use renderer-side `pdfFileUrl.ts` encoding, `renderAnnotationLayer={false}`, `appStore.ts` `isFullscreen()` guard + `viewHistory` dedup, and `localStorage` if persistence is added later. Track main-process protocol/security hardening (`206` streaming, `webSecurity: true`, link handlers, `canvas` exclusion) as an **isolated post-commit follow-up** after Factory Reset edits are committed. |
| **Virtualization approach** | `STACK.md`: install `@tanstack/react-virtual` (`^3.x`). `ARCHITECTURE.md`: pure TS `pdfVirtualizer.ts` (prefix sums + binary search, zero packages). | **Use zero-dependency `pdfVirtualizer.ts`.** PDF pages are a single vertical stack with exact mathematical `scale: 1` dimensions from `page.getViewport()`, making prefix sums simpler, deterministic, and better suited to focal scroll anchoring. Keep `@tanstack/react-virtual` as fallback only if unexpected layout drift appears. |
| **Search highlighting API** | `STACK.md`: Chromium 130 `CSS.highlights` (`Highlight`/`Range`). `FEATURES.md`/`ARCHITECTURE.md`/`PITFALLS.md`: HTML-escaped `customTextRenderer` with `<mark>` + imperative active class toggle. | **Design Phase 4 for safe escaped `customTextRenderer` (memoized on query only) OR `CSS.highlights` after a short spike.** `CSS.highlights` eliminates `innerHTML` and cross-span pain completely; escaped `<mark>` is well-proven if `CSS.highlights` hits edge cases with virtualized mounts. Either way, never use unescaped `innerHTML` or inline callbacks depending on `activeMatchIndex`. |
| **Worker `_isSameOrigin()` under `file://`** | `STACK.md`: asserts `origin === "null"` matches `"null"`, so `_isSameOrigin` returns `true` (direct module worker). `PITFALLS.md`: cites `pdf.mjs:12033-12045` saying line `12037` returns `false` on `origin === "null"` (blob wrapper + silent fake worker fallback). | **Treat `PITFALLS.md`'s line-cited behavior as higher risk.** Verify `pdf.mjs:12037` and test real worker vs fake-worker warning in `release/win-unpacked/Study Planner.exe` as a mandatory **Phase 1 gate**. |
| **Worker import syntax** | `STACK.md`: `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()`. `ARCHITECTURE.md`: `?url` import (requires `src/vite-env.d.ts`). | **Use `new URL(..., import.meta.url).toString()`** (matches `react-pdf` README, avoids adding `src/vite-env.d.ts` for `TS2307`). Fall back to `.js` copy / `workerPort` / `asarUnpack` if Windows rejects `.mjs` in `app.asar`. |

## Implications for Roadmap

Recommended **5-phase** structure (4 feature phases + 1 dedicated packaged offline verification & hardening gate). Phase 1 ships a working offline replacement immediately with an early packaged worker smoke test; Phase 2 delivers the Core Value (focus-independent smooth scrolling + bug fixes); Phases 3–4 complete toolbar and search; Phase 5 closes every edge case on the real Windows executable.

### Phase 1: Offline PDF Engine, Dependency Alignment & Virtualized Core
**Rationale:** Fixes the fatal dual `pdfjs-dist` mismatch and de-risks packaged offline worker loading before building interactive controls, while delivering the shared `PdfCanvasViewer` replacing `<iframe>` in both modes.
**Delivers:** Pinned `pdfjs-dist@4.8.69` (deduped single copy), `vite.config.ts` explicit `base: './'` + inline `cmaps/`/`standard_fonts/` Vite plugin, `pdfWorker.ts`, `pdfFileUrl.ts`, `types.ts`, `usePdfSource.ts`, `pdfVirtualizer.ts`, `PdfCanvasViewer.tsx` (memoized `file`/`options`, virtualized `<Page>` window with `±2` overscan, `dpr <= 2`, `TextLayer.css` + `select-text`, `renderAnnotationLayer={false}`, loading/error states, `ErrorBoundary`), and thin `<iframe>`-free `PdfViewer.tsx` + `StandalonePdfViewer.tsx` (shells stay mounted while loading).
**Addresses:** Offline multi-page continuous scroll renderer; virtualized rendering; text selection & copy; load/error states.
**Avoids:** P1 (version mismatch), P2 (worker/CMaps/`file://` fake worker), P3 (unencoded `#`/`?`/`%` URLs & unmemoized `<Document>` reloads), P4 (HiDPI canvas OOM), P5 (`select-none`, missing CSS, unguarded `AnnotationLayer` links).
**Gate:** Verify dev AND packaged `release/win-unpacked/Study Planner.exe` offline — real Web Worker (zero `"Setting up fake worker"` warning), `pdfjs.version === "4.8.69"`, text selection/copy works in all 3 modes, and `npx tsc --noEmit` (on `src`) passes.

### Phase 2: Unified Keyboard Router & Focus-Independent Smooth Scroll
**Rationale:** Delivers the project's Core Value directly on top of Phase 1's scroll container ref and eliminates competing listeners before adding toolbar inputs (`Page Jump`) and search (`Ctrl+F`) that depend on `isEditableTarget` and modifier guards.
**Delivers:** `src/utils/keyboard.ts`, `src/hooks/useLatestRef.ts`, `src/hooks/usePdfScrollController.ts`, `forwardRef<PdfCanvasViewerHandle>` on `PdfCanvasViewer` & `PdfViewer`, `VideoPopupHandle`, centralized view-level `document` `keydown`/`keyup` routers in `VideoPlayer.tsx` & `StandalonePdfViewer.tsx`, `isPopupMinimized` volume fallback, `Shift+ArrowUp`/`Shift+ArrowDown` volume (with unmute), `PageUp`/`PageDown`/`Home`/`End`, `blur`/`visibilitychange`/wheel cancellation, `appStore.ts` `isFullscreen()` guard + `viewHistory` dedup, and `VideoPlayer.tsx` stale `useCallback` deps fix (+ clean video-switch reset / `saveProgress` ref and literal `'PDF Document'` minimized label fix).
**Addresses:** Focus-independent smooth `ArrowUp`/`ArrowDown` scrolling (tap + hold acceleration); `PageUp`/`PageDown`/`Home`/`End`; split-view keyboard conflict resolution & modifier/input guards; fixes `Ctrl+F` → fullscreen bug.
**Avoids:** P7 (competing listeners, `Ctrl+F` clash, input leaks, stale closures, `Escape` base layer), P8 (`scroll-behavior: smooth` fighting `rAF` loop, stuck keys), P9 (fullscreen inversion & blank Back screen).

### Phase 3: Reading Controls Toolbar (Zoom, Fit Width/Page, Page Indicator & Jump)
**Rationale:** Builds on Phase 1's `pdfVirtualizer` scale math and Phase 2's `isEditableTarget` / `stopPropagation()` conventions to deliver crisp reading controls and resize-safe split/popup geometry.
**Delivers:** `src/components/pdf/PdfToolbar.tsx` (compact down to `300px` popup width), current page indicator synced via O(log N) midline binary search (`top=1`, `bottom=N` clamped), editable select-on-focus jump-to-page input (`Enter` commits/clamps, `Escape`/`blur` reverts), zoom `-`/`+`/presets/`Ctrl+=`/`-`/`0` (preventing Electron window zoom) + bare `+`/`=`/`-` outside inputs, Fit Width / Fit Page modes (`col` → Fit Page, `row`/popup/standalone → Fit Width; `hasUserOverriddenZoom` flag), step from effective scale, focal scroll preservation across zoom/fit/resize, `scrollbar-gutter: stable`, debounced `ResizeObserver` / CSS preview during `isResizing`, `onMouseDown={e => e.stopPropagation()}` on all `PdfViewer` header controls, and optional explicit popup corner resize handle + clamped `popupPos`.
**Addresses:** Zoom & Fit Width/Page responsive to resize; current page indicator & editable jump-to-page; compact `300px` popup toolbar.
**Avoids:** P10 (blank canvas drag flashes, 6 px scrollbar oscillation, header drag hijacking, missed `mouseup` on CSS `resize: 'both'`, off-screen popup), scroll-position loss on zoom, eager keystroke clamping on page input.

### Phase 4: In-PDF Text Search (`Ctrl+F`) & Safe Highlighting
**Rationale:** Most complex reading feature; depends on Phase 1 virtualization (`goToPage` mounting unmounted pages), Phase 2 centralized `Ctrl+F` + `Escape` routing, and Phase 3 toolbar layout geometry (docking below header + `titleBarOverlay` clearance).
**Delivers:** `src/components/pdf/pdfSearch.ts` (lazy cancellable batched `PDFDocumentProxy.getTextContent()` index, cross-item offset mapping, literal case-insensitive `indexOf` search, safe HTML-escaped `<mark>` renderer memoized on query only **or** verified `CSS.highlights` overlay), `src/components/pdf/PdfSearchBar.tsx` (`Searching…` / `X of Y` / `0 of 0` scanned-PDF state, `Enter`/`Shift+Enter` wrap navigation, start from current page, auto-scroll unmounted match page then center mark below header/search bar), and full layered `Escape` priority stack (page-jump → search bar → dropdowns/modal → PDF pane/popup → exit/back).
**Addresses:** In-PDF `Ctrl+F` text search with async extraction, count, next/prev, highlight & layered `Escape`.
**Avoids:** P6 (XSS/HTML mangling on `<int>`/`a & b`, regex crashes on `C++`/`(`, JSX return error, `<span>` positioning breakage, selection wipe on match cycling), DOM search missing virtualized pages, active match scrolling under sticky toolbar.

### Phase 5: Packaged Windows Offline Verification & Edge-Case Hardening
**Rationale:** Several critical risks (Electron `app.asar` `.mjs` loading, offline `cmaps/`/`standard_fonts/`, HiDPI VRAM alongside 1080p video, special-char Windows paths, and `tsconfig.node.json` `TS6310`) only manifest on the real packaged build.
**Delivers:** Full execution of the *Looks Done But Isn't* checklist on `release/win-unpacked/Study Planner.exe` with network disconnected (airplane mode), 200+ page textbook + concurrent 1080p video stress test, Windows 125%–200% DPI scaling, `C# & 100%?.pdf` + non-ASCII/CJK font PDFs, full keyboard/input/Alt-Tab/`Escape`/fullscreen/Back-nav matrix, strict `tsc --noEmit` check on `src`, and targeted bug fixes (e.g., applying worker fallback if `.mjs` fails in `app.asar`). Produces an explicit handoff list of deferred `electron/main.ts` / packaging improvements (custom `sp-media://` HTTP `206` protocol, `webSecurity: true`, `will-navigate`/`setWindowOpenHandler`, `window:setFullscreen`, `node_modules/canvas/**` exclusion, and v1.x `localStorage` reading-state polish).
**Addresses:** Offline reliability guarantee & zero-regression sign-off across all 3 viewer modes.
**Avoids:** Shipping a dev-only fix that breaks in Windows NSIS production builds.

### Phase Ordering Rationale

- **Foundation & packaged worker risk first (Phase 1):** Pinning `pdfjs-dist@4.8.69` and proving real worker execution in `app.asar` removes the only potential architecture-level surprise (blob/ASAR/MIME fallback) on day 1 before UI builds on top of it.
- **Keyboard architecture before inputs (Phase 2 before Phases 3–4):** Centralizing `document` listeners and `isEditableTarget` guards before adding numeric page-jump and `Ctrl+F` search inputs eliminates rework and guarantees `Ctrl+F`, `Home`/`End`, and `Escape` work cleanly the moment those controls mount.
- **Toolbar & jump math before search (Phase 3 before Phase 4):** `PdfSearchBar` depends on `goToPage`, stable header/toolbar height offset math, and `scrollbar-gutter: stable`.
- **Single-responsibility hardening gate (Phase 5):** Prevents "works in `vite dev`" blindness without bloating Phases 1–4.
- **Strict repo hygiene throughout:** Keeps uncommitted Factory Reset files (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`) untouched across all 5 phases.

### Research Flags

Phases needing targeted spike/research during planning:
- **Phase 1:** Verify `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs:12033-12186` directly (resolving `STACK.md` vs `PITFALLS.md` contradiction on `_isSameOrigin()` under `file://`) and run a packaged `Study Planner.exe` worker/CMap/font smoke test (`.mjs` inside `app.asar` vs `.js` / `asarUnpack` / `workerPort` fallback).
- **Phase 4:** Short spike deciding between Chromium 130 `CSS.highlights` API vs memoized HTML-escaped `customTextRenderer` `<mark>` (specifically verifying cross-span textbook phrases, virtualized page mount/unmount timing, and scroll-to-match centering).

Phases with well-documented standard patterns (skip `--research-phase`):
- **Phase 2:** Standard React `useLatestRef` + `rAF` `dt`-normalized scroll controller + modifier/editable-target keyboard routing.
- **Phase 3:** Standard `ResizeObserver` debounce, `scrollbar-gutter: stable`, prefix-sum `pdfVirtualizer` scale/anchor math, and controlled draft page-jump input.
- **Phase 5:** Direct execution of the verified checklist from [PITFALLS.md](./PITFALLS.md).

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH (MEDIUM–LOW on packaged worker) | All versions (`react-pdf@9.2.1`, `pdfjs-dist` `4.8.69` vs `4.10.38`, Vite `6.4.3`, Electron `33.4.11`), `cmaps/`/`standard_fonts/` sizes, and `electron-builder` unpacked canvas bloat verified directly on disk. Only Windows `file://` `.mjs` + `app.asar` module-worker execution requires runtime verification. |
| Features | HIGH | Grounded directly in `PROJECT.md`, `VideoPlayer.tsx`, `StandalonePdfViewer.tsx`, `PdfViewer.tsx`, and cross-checked with PDF.js / SumatraPDF / Zotero norms. Exact line numbers for every existing keyboard/selection bug verified. |
| Architecture | HIGH | Full component map, state boundaries, data flows, and exact existing file touchpoints verified directly against `src/App.tsx`, `appStore.ts`, and viewer files. |
| Pitfalls | HIGH | Every critical pitfall backed by exact file/line citations inside `src/`, `electron/main.ts`, `node_modules/react-pdf/`, and `pdf.mjs`. Web snippets contradicting installed source (e.g., JSX in `customTextRenderer`, `window.location.origin`) were caught and discarded. |

**Overall confidence:** HIGH (with one explicit LOW-confidence runtime gate: packaged Windows `app.asar` module-worker execution).

### Gaps to Address

- **`PDFWorker._isSameOrigin()` contradiction (`STACK.md` vs `PITFALLS.md`):** `STACK.md` says `"null" === "null"` returns `true`; `PITFALLS.md` cites `pdf.mjs:12037` returning `false` (blob wrapper + silent `_setupFakeWorker` fallback). **Resolution:** Confirm line `12037` and test `release/win-unpacked/Study Planner.exe` DevTools console during Phase 1 planning/execution.
- **Packaged Windows `.mjs` MIME-type & `app.asar` worker loading:** Cannot be confirmed by static inspection alone. **Resolution:** Mandatory offline smoke test in Phase 1 with documented `.js` / `asarUnpack` / `workerPort` / IPC `Blob` fallbacks.
- **Cross-span & hyphenated search strategy in v1:** Decide in Phase 4 planning whether to build unified normalized page text + item offset mapping (or `CSS.highlights`) upfront vs deferring soft-hyphen/line-break normalization to v1.x.
- **`Space` behavior in Standalone PDF (no `VideoPopup`) & `VideoPopup` `Shift+Arrow` parity:** Decide during Phase 2 discussion whether bare `Space` scrolls PDF down when no video is present (`Shift+Space` up) and whether to add `Shift+ArrowUp`/`Shift+ArrowDown` volume control to `VideoPopup` in v1 or v1.x.
- **Uncommitted `electron/main.ts` changes (deferred hardening):** Custom privileged `sp-media://` protocol (HTTP `206` range streaming for 200+ MB PDFs, removing `webSecurity: false`), `pathToFileURL`, `will-navigate` / `setWindowOpenHandler`, `window:setFullscreen`, `tsconfig.node.json` `TS6310` fix, and `node_modules/canvas/**` installer exclusion remain deferred until existing Factory Reset edits are committed.
- **Large PDF load time without HTTP `206` byte ranges:** Under `file:///` XHR, Chromium reads whole local PDFs into memory once. Acceptable for typical 1–100 MB course PDFs; benchmark a 150–300 MB textbook in Phase 5 to confirm whether the deferred custom protocol is warranted.
- **Electron 33 EoS upstream:** Noted in `STACK.md`; runtime upgrade is explicitly out of scope for this milestone.

## Sources

### Primary (HIGH confidence — direct repository & `node_modules/` inspection)
- Project source: `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `src/App.tsx`, `src/index.css`, `src/stores/appStore.ts`, `src/components/VideoPlayer.tsx`, `src/components/PdfViewer.tsx`, `src/components/StandalonePdfViewer.tsx`, `electron/main.ts`, `dist/index.html`, `.planning/PROJECT.md`, `.planning/codebase/CONCERNS.md`
- Installed packages: `npm ls pdfjs-dist react-pdf`; `node_modules/react-pdf/` (`package.json`, `README.md`, `dist/esm/index.js`, `Document.js`, `Page.js`, `Canvas.js`, `TextLayer.js`, `TextLayer.css`, `AnnotationLayer.js`, `AnnotationLayer.css`, `shared/types.d.ts`); `node_modules/react-pdf/node_modules/pdfjs-dist/` (`build/pdf.mjs`, `pdf.worker.min.mjs`, `cmaps/`, `standard_fonts/`); `node_modules/vite-plugin-electron-renderer/dist/index.mjs`; `release/win-unpacked/resources/`

### Secondary (MEDIUM confidence — official docs & ecosystem cross-checks)
- Electron `33.4.11` release notes (Chromium `130.0.6723.191`, Node `20.18.3`, EoS notice) and Electron ASAR documentation
- `vite-plugin-static-copy` v4 Vite 6 peerDependencies and `@tanstack/react-virtual` v3 React 18 compatibility
- Mozilla PDF.js, SumatraPDF, Zotero PDF Reader UX norms; `wojtekmaj/react-pdf` v6–v9 `TextLayer.css` & `customTextRenderer` notes; `requestAnimationFrame` scroll acceleration patterns

### Tertiary (LOW confidence — needs runtime validation on packaged app)
- Community reports of Windows `file://` `.mjs` MIME-type rejections and `app.asar` `new Worker()` failures (to be smoke-tested directly in `release/win-unpacked/Study Planner.exe`)

---
*Research completed: 2026-12-27*
*Ready for roadmap: yes*
