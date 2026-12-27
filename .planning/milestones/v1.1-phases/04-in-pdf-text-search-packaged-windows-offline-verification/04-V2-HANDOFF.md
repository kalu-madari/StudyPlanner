# Deferred v2 Hardening & Polish Handoff

Recorded during Phase 4 (`04-02`) after completing the v1 Offline Embedded PDF Viewer milestone across `src/`. None of the items below were executed in v1 so that pre-existing uncommitted working-tree changes (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`) remained completely untouched.

> **Prerequisite before starting main-process items:** Commit or resolve the pre-existing Factory Reset edits in `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, and `src/components/Settings.tsx`.

## Security & Main-Process Items

- **SEC-01 — Custom privileged `sp-media://` protocol & `webSecurity: true`**
  - Register a privileged `sp-media://` scheme with HTTP `206` range streaming in `electron/main.ts` for large (200+ MB) local PDFs and HTML5 videos, then restore `webSecurity: true` on `BrowserWindow` (removing raw `file:///` cross-origin reliance).
- **SEC-02 — Navigation guards & safe clickable annotations**
  - Add `will-navigate` and `setWindowOpenHandler` guards in `electron/main.ts` to block untrusted external/local navigation from PDFs. Only after those guards are in place, consider enabling `AnnotationLayer` clickable links and a Document Outline / TOC drawer.
- **SEC-03 — Explicit fullscreen IPC, `TS6310` fix & native binary pruning**
  - Add explicit `window:setFullscreen(enabled: boolean)` IPC in `electron/main.ts` / `electron/preload.ts` (replacing toggle-only `ensureFullscreen()` race semantics).
  - Resolve `tsconfig.node.json` `TS6310` (`composite: true` paired with `noEmit: true`) so `npx tsc --noEmit` works repo-wide without scoped flags.
  - Exclude unused optional native `canvas` / `@napi-rs/canvas` binaries from `electron-builder` installer output (`build.files` / `asarUnpack` tuning) to reduce packaged installer size.

## Deferred UX & Polish Items

- **POL-01** — Per-PDF reading state persistence (remember last page, zoom/fit mode).
- **POL-02** — Page rotation controls (`90°` increments).
- **POL-03** — `Shift+ArrowUp` / `Shift+ArrowDown` volume parity inside `StandalonePdfViewer.tsx`'s floating `VideoPopup` (deferred from Phase 2).
- **POL-04** — Soft-hyphen (`\u00AD`) cross-line normalization in `src/components/pdf/pdfSearch.ts` for hyphenated textbook words broken across PDF line wraps.
- **POL-05** — Match-by-match multi-page thumbnail drawer or keyboard shortcut cheat-sheet overlay.

## Assumption A1 Contingency (Search Highlighting)

Phase 4 uses Chromium 130's native `CSS.highlights` API (`::highlight(pdf-search-match)` / `::highlight(pdf-search-active)` in `src/index.css`, omitting `color` so `.textLayer` remains `color: transparent`).

If Task 2's offline packaged verification on `release/win-unpacked/Study Planner.exe` discovers any Chromium 130 `::highlight()` paint defect (e.g., misalignment over scaled `scaleX` spans, ghost text, or invisible fill over `color: transparent`), fall back to a **query-memoized HTML-escaped `<mark>` renderer** inside `PdfCanvasViewer` (never build proactively unless Task 2 fails).
