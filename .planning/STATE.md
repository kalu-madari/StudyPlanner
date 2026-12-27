# Project State

## Project Reference

See: [.planning/PROJECT.md](.planning/PROJECT.md) (updated 2026-12-27)

**Core value:** Pressing Up/Down arrow keys reliably and smoothly scrolls the active PDF anywhere a PDF is open (standalone, split, or popup) without requiring focus inside the PDF pane or accidentally hijacking video volume.
**Current focus:** Phase 4 — In-PDF Text Search & Packaged Windows Offline Verification (ready to plan)

## Current Position

Phase: 4 of 4 (In-PDF Text Search & Packaged Windows Offline Verification)
Plan: 0 of TBD in current phase
Status: Ready to plan
Last activity: 2026-12-27 — Phase 3 executed, approved in packaged `Study Planner.exe` (Assumption A1 passed: PDF-only zoom), and closed (2/2 plans complete)

Progress: [████████░░] 75%

## Performance Metrics

**Velocity:**
- Total plans completed: 0
- Average duration: -
- Total execution time: 0.0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1. Offline PDF Engine & Virtualized Core | 2/2 | - | - |
| 2. Unified Keyboard Router & Focus-Independent Smooth Scroll | 2/2 | - | - |
| 3. Reading Controls Toolbar (Zoom, Fit & Page Navigation) | 2/2 | - | - |
| 4. In-PDF Text Search & Packaged Windows Offline Verification | 0/TBD | - | - |

## Accumulated Context

### Decisions

- [Init 2026-12-27] **Project mode:** `mvp` with `granularity: "coarse"` (4 vertical MVP phases, target 1–3 plans each; packaged offline verification gate folded into Phase 4, packaged worker smoke gate kept inside Phase 1).
- [Init 2026-12-27] **Engine alignment:** Pin `pdfjs-dist` to exact `4.8.69` matching `react-pdf@9.2.1` (single deduplicated copy in `node_modules`) and bundle `pdf.worker.min.mjs`, `cmaps/`, and `standard_fonts/` offline via Vite `base: './'` + zero-dependency static asset plugin using `new URL(..., window.location.href)` / `import.meta.url` (never `window.location.origin`).
- [Init 2026-12-27] **Virtualization:** Use zero-dependency pure TS `pdfVirtualizer.ts` (prefix-sum offsets + O(log N) binary search, `±2` overscan, `devicePixelRatio <= 2`) rather than adding `@tanstack/react-virtual`.
- [Init 2026-12-27] **Keyboard model:** Centralized view-level `document` `keydown`/`keyup` routers in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx` (`useLatestRef` + `forwardRef` handles); visible PDF → arrows scroll PDF, `Shift+Arrow` adjusts volume (with unmute); no PDF or minimized popup → plain arrows adjust volume; bare `Space` unbound in standalone PDF with no `VideoPopup`.
- [Init 2026-12-27] **Security / renderer scope:** Keep `renderAnnotationLayer={false}` in v1; use renderer-side safe `file:///` encoding (`pdfFileUrl.ts`); leave `electron/main.ts` and unrelated working-tree files completely untouched.
- [Phase 2 2026-12-27] **Playback speed shortcuts:** `[` / `]` adjust playback speed by `±0.25x` (clamped `[0.5, 2.0]`), preserved and re-applied in `handleLoadedMetadata` across video switches.
- [Phase 2 2026-12-27] **Minimized popup persistence:** Popup `<PdfViewer />` remains mounted with `display: none` while minimized; `PdfCanvasViewer` ignores `0x0` resize/scroll collapses and restores saved `scrollTop` on show.
- [Phase 3 2026-12-27] **Edge-to-edge white PDF rendering:** `PAGE_GAP = 0`, `HORIZONTAL_PADDING = 0`, `bg-white`, `Math.floor` height/width alignment, and `scrollbarGutter: 'stable'` (transparent track) across all PDF surfaces.
- [Phase 3 2026-12-27] **Assumption A1 resolved:** Electron `33.4.11` default menu zoom accelerators (`Ctrl+=`/`Ctrl+-`/`Ctrl+0`) are cleanly suppressed by renderer `e.preventDefault()` — PDF zooms independently without zooming the full app UI (no `electron/main.ts` menu change needed).
- [Init 2026-12-27] **Search highlighting:** Defer exact implementation choice (`CSS.highlights` vs query-memoized HTML-escaped `customTextRenderer` `<mark>`) to Phase 4 upfront spike; never use unescaped `innerHTML`, JSX return values, or callbacks depending on `activeMatchIndex`.

### Research & Spike Flags

- **Phase 1:** Inspect `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs:12033-12186` to resolve the `_isSameOrigin()` contradiction (`STACK.md` vs `PITFALLS.md`) under `file://`, and smoke-test real Web Worker execution + `cmaps/` + `standard_fonts/` inside packaged `release/win-unpacked/Study Planner.exe` offline. Keep `.js` / `asarUnpack` / `workerPort` fallback documented.
- **Phase 4:** Run a short spike comparing Chromium 130 `CSS.highlights` (`Highlight`/`Range`) vs query-memoized HTML-escaped `customTextRenderer` `<mark>` for cross-span phrases, virtualized page mount/unmount timing, selection preservation, and scroll-to-match centering.

### Pending Todos

- **Phase 4 verification (`PDFE-07`):** Manually verify text selection + `Ctrl+C` copy on a text-based PDF (Phase 1 smoke test PDF was scanned/image-only).

### Blockers/Concerns

- **Repo hygiene (MANDATORY):** Pre-existing uncommitted files must remain untouched (do not edit, revert, or stage): `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.
- **Resolved — Packaged Windows worker runtime:** Verified offline in `release/win-unpacked/Study Planner.exe` during Phase 1 smoke test (zero DevTools console warnings / zero CDN requests / real Web Worker).
- **Tooling note (`npm` on Node 26 / npm 11):** Direct `npm install` hung extracting `pdfjs-dist@4.8.69`; resolved cleanly via `npm pack` + `tar -xzf` + `npm install --package-lock-only`.
- **Verification tooling:** No automated test runner exists in the repo; `tsconfig.node.json` has a known `TS6310` issue masking strict checks — run `npx tsc --noEmit` scoped appropriately on `src` plus manual/packaged checks.
- **Deferred post-commit hardening (v2 / out of scope):** Custom privileged `sp-media://` HTTP `206` protocol (`webSecurity: true`), `will-navigate` / `setWindowOpenHandler`, `window:setFullscreen` IPC, `tsconfig.node.json` `TS6310` fix, and excluding unused native `canvas` binaries from installer output.

## Session Continuity

Last session: 2026-12-27
Stopped at: Phase 3 complete (`03-01`, `03-02`); ready for `/gsd-plan-phase 4`
Resume file: None
Next step: Run `/gsd-plan-phase 4`.
