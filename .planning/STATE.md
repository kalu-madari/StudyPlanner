# Project State

## Project Reference

See: [.planning/PROJECT.md](.planning/PROJECT.md) (updated 2026-12-27)

**Core value:** Pressing Up/Down arrow keys reliably and smoothly scrolls the active PDF anywhere a PDF is open (standalone, split, or popup) without requiring focus inside the PDF pane or accidentally hijacking video volume.
**Current focus:** Phase 1 — Offline PDF Engine & Virtualized Core (ready to plan)

## Current Position

Phase: 1 of 4 (Offline PDF Engine & Virtualized Core)
Plan: 0 of TBD in current phase
Status: Ready to plan
Last activity: 2026-12-27 — Roadmap created (4 coarse MVP phases, 24/24 v1 requirements mapped)

Progress: [░░░░░░░░░░] 0%

## Performance Metrics

**Velocity:**
- Total plans completed: 0
- Average duration: -
- Total execution time: 0.0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1. Offline PDF Engine & Virtualized Core | 0/TBD | - | - |
| 2. Unified Keyboard Router & Focus-Independent Smooth Scroll | 0/TBD | - | - |
| 3. Reading Controls Toolbar (Zoom, Fit & Page Navigation) | 0/TBD | - | - |
| 4. In-PDF Text Search & Packaged Windows Offline Verification | 0/TBD | - | - |

## Accumulated Context

### Decisions

- [Init 2026-12-27] **Project mode:** `mvp` with `granularity: "coarse"` (4 vertical MVP phases, target 1–3 plans each; packaged offline verification gate folded into Phase 4, packaged worker smoke gate kept inside Phase 1).
- [Init 2026-12-27] **Engine alignment:** Pin `pdfjs-dist` to exact `4.8.69` matching `react-pdf@9.2.1` (single deduplicated copy in `node_modules`) and bundle `pdf.worker.min.mjs`, `cmaps/`, and `standard_fonts/` offline via Vite `base: './'` + zero-dependency static asset plugin using `new URL(..., window.location.href)` / `import.meta.url` (never `window.location.origin`).
- [Init 2026-12-27] **Virtualization:** Use zero-dependency pure TS `pdfVirtualizer.ts` (prefix-sum offsets + O(log N) binary search, `±2` overscan, `devicePixelRatio <= 2`) rather than adding `@tanstack/react-virtual`.
- [Init 2026-12-27] **Keyboard model:** Centralized view-level `document` `keydown`/`keyup` routers in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx` (`useLatestRef` + `forwardRef` handles); visible PDF → arrows scroll PDF, `Shift+Arrow` adjusts volume (with unmute); no PDF or minimized popup → plain arrows adjust volume; bare `Space` unbound in standalone PDF with no `VideoPopup`.
- [Init 2026-12-27] **Security / renderer scope:** Keep `renderAnnotationLayer={false}` in v1; use renderer-side safe `file:///` encoding (`pdfFileUrl.ts`); leave `electron/main.ts` and unrelated working-tree files completely untouched.
- [Init 2026-12-27] **Search highlighting:** Defer exact implementation choice (`CSS.highlights` vs query-memoized HTML-escaped `customTextRenderer` `<mark>`) to Phase 4 upfront spike; never use unescaped `innerHTML`, JSX return values, or callbacks depending on `activeMatchIndex`.

### Research & Spike Flags

- **Phase 1:** Inspect `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs:12033-12186` to resolve the `_isSameOrigin()` contradiction (`STACK.md` vs `PITFALLS.md`) under `file://`, and smoke-test real Web Worker execution + `cmaps/` + `standard_fonts/` inside packaged `release/win-unpacked/Study Planner.exe` offline. Keep `.js` / `asarUnpack` / `workerPort` fallback documented.
- **Phase 4:** Run a short spike comparing Chromium 130 `CSS.highlights` (`Highlight`/`Range`) vs query-memoized HTML-escaped `customTextRenderer` `<mark>` for cross-span phrases, virtualized page mount/unmount timing, selection preservation, and scroll-to-match centering.

### Pending Todos

None yet.

### Blockers/Concerns

- **Repo hygiene (MANDATORY):** Pre-existing uncommitted files must remain untouched (do not edit, revert, or stage): `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.
- **Packaged Windows worker runtime (LOW confidence until Phase 1 smoke gate):** `.mjs` module worker inside `app.asar` under `file://` may trigger silent main-thread fake-worker fallback — must be verified directly in `release/win-unpacked/Study Planner.exe` inside Phase 1.
- **Verification tooling:** No automated test runner exists in the repo; `tsconfig.node.json` has a known `TS6310` issue masking strict checks — run `npx tsc --noEmit` scoped appropriately on `src` plus manual/packaged checks.
- **Deferred post-commit hardening (v2 / out of scope):** Custom privileged `sp-media://` HTTP `206` protocol (`webSecurity: true`), `will-navigate` / `setWindowOpenHandler`, `window:setFullscreen` IPC, `tsconfig.node.json` `TS6310` fix, and excluding unused native `canvas` binaries from installer output.

## Session Continuity

Last session: 2026-12-27
Stopped at: Roadmap, STATE.md, and REQUIREMENTS.md traceability initialized (no files committed)
Resume file: None
Next step: Run `/gsd-plan-phase 1` after roadmap approval.
