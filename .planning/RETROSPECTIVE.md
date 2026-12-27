# Project Retrospective

*A living document updated after each milestone. Lessons feed forward into future planning.*

## Milestone: v1.1 — Offline Embedded PDF Viewer

**Shipped:** 2026-12-27
**Phases:** 4 | **Plans:** 8 | **Closeout:** `override_closeout` (live packaged smoke tests passed on all 4 phases)

### What Was Built
- Offline `react-pdf@9.2.1` + pinned `pdfjs-dist@4.8.69` engine with bundled `pdf.worker.min.mjs`, `cmaps/` (`169`), and `standard_fonts/` (`16`), shared across Standalone, Split, and Popup with zero `<iframe>` embeds.
- Focus-independent smooth `rAF` scrolling (`ArrowUp`/`ArrowDown` tap + hold + decay, `PageUp`/`PageDown`/`Home`/`End`), centralized `useLatestRef` keyboard routers, `Shift+Arrow` volume + unmute, `[` / `]` `±0.25x` playback speed, `Ctrl+F` fullscreen fix, minimized popup scroll persistence, fullscreen preservation, and blank-screen-free Back navigation.
- Compact `36px`/`300px`-ready `PdfToolbar.tsx`, zoom (`25%–400%`, PDF-only `Ctrl+=`/`-`/`0`), Fit Width/Fit Page defaults + override lock, `useLayoutEffect` focal anchoring, midline page sync + jump input, `100ms` debounced `ResizeObserver`, `scrollbarGutter: 'stable'`, clamped explicit corner popup resize, and edge-to-edge white rendering.
- Native Chromium 130 `CSS.highlights` `Ctrl+F` search (`pdfSearch.ts`, `PdfSearchBar.tsx`, `24px` toolbar button), literal batched cancellable `indexOf` (zero `RegExp`/`innerHTML`), two-phase unmounted-page auto-scroll, 5-layer `Escape` stack, and `PDFE-07` text copy verified offline in Airplane Mode.

### What Worked
- Upfront research + plan checking before every wave caught high-impact defects early (dual `pdfjs-dist` mismatch, `useLatestRef` stale-ref race in `jumpToMatch`, `bg-accent-main/20` emitting no CSS, `restoreFrame` racing `useLayoutEffect`, hardcoded `appStore.ts(310,24)` filter).
- Choosing native `CSS.highlights` over `customTextRenderer` avoided every XSS, text-layer teardown, and selection-loss pitfall with zero new dependencies.
- Building and smoke-testing `release/win-unpacked/Study Planner.exe` at the end of every phase surfaced real UX issues immediately (minimized popup drag bug, stray volume dot, scroll reset on restore, dark/grey page margins).

### What Was Inefficient
- Direct `npm install` on Node 26 / npm 11 hung extracting `pdfjs-dist@4.8.69` and corrupted `node_modules/pdfjs-dist` during Wave 1 until audited and restored via `npm pack` + `tar -xzf` + `npm install --package-lock-only`.
- Running `electron-builder --dir` while the previous smoke-test `Study Planner.exe` was still open hit file locks three times, requiring manual close/rebuild pauses.
- Generating separate `*-VERIFICATION.md` files was skipped in favor of inline Wave 2 smoke gates, causing `init.manager` to require `override_closeout` at milestone archive time.

### Patterns Established
- `useLatestRef` + single `document` `keydown`/`keyup` router per view with `isEditableTarget` and `hasBlockingModifier` guards.
- `e.nativeEvent.stopPropagation()` on inline input `Enter`/`Escape` handlers to prevent React 18 `#root` → `document` double-handling.
- Scoped strict `tsc --noEmit` with line-agnostic `appStore.ts` `loadSettings` `TS2322` filter and negative `git grep` gates (`innerHTML`, `customTextRenderer`, `RegExp(`, `http://`, `https://`, `cdn`, `<iframe`).
- Explicit file-path commits only (`gsd-tools.cjs query commit ... --files ...`) to keep unrelated working-tree changes pristine.

### Key Lessons
1. Always inspect `node_modules/` tarball integrity after canceling a hung `npm install` — never trust `npm ls` alone.
2. On Electron 33, test `CSS.highlights` and default menu zoom accelerators directly inside the packaged `.exe` early — both worked natively with zero main-process edits.
3. Keep popup/hidden stateful components mounted with `display: none` + `0x0` `ResizeObserver` guards rather than unmounting and losing user position.

### Cost Observations
- Model mix: Gemini Helium (Low for initial Wave 1 of Phase 1 before user switch; XHigh for Wave 1 audit and Phases 2–4)
- Sessions: 1 continuous session (2026-12-27)
- Notable: Zero new npm packages added; all 4 phases verified end-to-end offline on the first packaged test pass after targeted UX fixes.

---

## Cross-Milestone Trends

### Process Evolution

| Milestone | Sessions | Phases | Key Change |
|-----------|----------|--------|------------|
| v1.1 | 1 | 4 | Added plan-checker pass + packaged Windows smoke test gate per phase + `CSS.highlights` spike |

### Cumulative Quality

| Milestone | Tests | Coverage | Zero-Dep Additions |
|-----------|-------|----------|-------------------|
| v1.1 | Manual packaged offline matrix (24/24 reqs) | 100% v1 reqs | 0 new deps (`pdfjs-dist` pinned `4.8.69`) |

### Top Lessons (Verified Across Milestones)

1. Verify packaged Electron `file://` behavior directly (worker, assets, zoom menu, `CSS.highlights`) — dev server alone misses real issues.
2. Keep strict explicit-path commits when unrelated working-tree edits coexist.
