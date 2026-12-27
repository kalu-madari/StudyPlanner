# Milestones

## v1.1 Offline Embedded PDF Viewer (Shipped: 2026-12-27)

**Phases completed:** 4 phases, 8 plans (Phases 1–4)
**Closeout type:** `override_closeout` (user-approved: all 4 phases passed live packaged Windows `Study Planner.exe` smoke tests instead of separate `*-VERIFICATION.md` reports; 24/24 requirements complete; zero open audit items)
**Code stats:** 20 code/config files changed (`+4,012` / `-533` lines); `6,947` total lines in `src/` (`.ts`/`.tsx`/`.css`)
**Git range:** `86a6f96` → `a471d45` (same-day build, `2026-12-27`)

**Key accomplishments:**
1. **Offline virtualized PDF engine (Phase 1):** Pinned `pdfjs-dist` to exact `4.8.69` matching `react-pdf@9.2.1`, bundled worker/CMaps (`169`)/standard fonts (`16`) locally with Vite `base: './'` + zero-dependency static asset plugin, built shared `PdfCanvasViewer` + `PdfViewerErrorBoundary` + `pdfFileUrl.ts` + `pdfVirtualizer.ts`, removed all Chromium `<iframe>` embeds across Standalone/Split/Popup, and proved real Web Worker execution offline inside packaged `release/win-unpacked/Study Planner.exe`.
2. **Focus-independent smooth scrolling & keyboard router (Phase 2):** Built dt-normalized hybrid tap+hold `rAF` scroll engine (`usePdfScrollController.ts`) with floating-point accumulator, `PageUp`/`PageDown`/`Home`/`End`, centralized `useLatestRef` `document` routers in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx`, `Shift+Arrow` volume + unmute conflict resolution, `[` / `]` `±0.25x` playback speed shortcuts, `Ctrl+F` fullscreen fix, `saveIntervalRef` + `switchToVideo` integrity, minimized popup scroll persistence (`f5580f0`), fullscreen preservation, and blank-screen-free Back navigation.
3. **Compact reading controls toolbar & edge-to-edge white reading view (Phase 3):** Built `36px`/`300px`-ready `PdfToolbar.tsx` (`useId()` preset popover, select-on-focus jump input), zoom (`25%–400%`, PDF-only `Ctrl+=`/`-`/`0` — Assumption A1 passed), Fit Width / Fit Page defaults + override lock, `useLayoutEffect` focal scroll anchoring, `100ms` debounced `ResizeObserver`, `scrollbarGutter: 'stable'`, clamped explicit corner popup resize handle, and edge-to-edge white rendering (`26f9f7a`: `PAGE_GAP=0`, `HORIZONTAL_PADDING=0`, `Math.floor`).
4. **Native `CSS.highlights` in-PDF search & offline verification (Phase 4):** Delivered zero-`innerHTML`, zero-`RegExp` literal batched cancellable search (`pdfSearch.ts`), floating `PdfSearchBar.tsx`, `24px` `PdfToolbar` Search button, two-phase unmounted-page auto-scroll, background-only `::highlight()` rules (Assumption A1 passed: zero ghost text, selection preserved), full 5-layer `Escape` stack, `PDFE-07` text selection + `Ctrl+C` verified across all 3 modes, deferred v2 handoff (`04-V2-HANDOFF.md`), and final Airplane Mode packaged Windows verification matrix.

**Archives:**
- [v1.1-ROADMAP.md](./milestones/v1.1-ROADMAP.md)
- [v1.1-REQUIREMENTS.md](./milestones/v1.1-REQUIREMENTS.md)
- [v1.1-phases/](./milestones/v1.1-phases/)

---
