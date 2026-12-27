# Phase 2: Unified Keyboard Router & Focus-Independent Smooth Scroll - Research

**Researched:** 2026-12-27
**Domain:** React 18 / Electron 33 centralized keyboard routing, `requestAnimationFrame` focus-independent smooth scrolling, imperative ref handles, video-switch state integrity, and fullscreen / Back-navigation safety
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md / Project Instructions)

No `02-CONTEXT.md` exists for Phase 2. Constraints below come verbatim from `GEMINI.md`, `ROADMAP.md`, `REQUIREMENTS.md`, `STATE.md`, and phase dispatch scope.

### Locked Decisions
- **Core value:** Pressing Up/Down arrow keys reliably and smoothly scrolls the active PDF anywhere a PDF is open (standalone, split, or popup) without requiring focus inside the PDF pane or accidentally hijacking video volume.
- **Tech stack:** Use existing `react-pdf` (`9.2.1`), `pdfjs-dist` (`4.8.69`), React `18.3.1`, TypeScript `5.9.3`, Zustand `5.0.15` — zero new external packages.
- **Keyboard model:** Centralized view-level `document` `keydown`/`keyup` routers in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx` (`useLatestRef` + `forwardRef` handles); visible PDF → plain arrows scroll PDF, `Shift+Arrow` adjusts volume (unmuting when raising above `0`); no PDF or minimized popup → plain arrows adjust volume; bare `Space` stays unbound in standalone PDF with no `VideoPopup`.
- **Approved user addition:** `[` / `]` shortcuts in `VideoPlayer` for `-0.25x` / `+0.25x` playback speed (clamped `0.5x`–`2.0x`), keeping playback speed badge and `<video>` element synced across video switches and playback.
- **Ctrl+F handoff:** Phase 2 eliminates the `Ctrl+F` → fullscreen bug and routes `Ctrl+F` to a `PdfCanvasViewerHandle.openSearch()` stub; Phase 4 delivers the visible find bar (`SRCH-01`).
- **Repo hygiene (MANDATORY):** Do NOT modify, revert, or stage pre-existing uncommitted files: `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.

### Discretion Areas
- Exact scroll feel tuning constants (`BASE_SPEED`, `MAX_SPEED`, `HOLD_DELAY_MS`, `RELEASE_DECAY`, `TAP_MIN_STEP`, `PAGE_TWEEN_MS`) — designed cleanly as named module constants for easy smoke-test adjustment.
- Whether `PdfViewer.tsx` / `VideoPlayer.tsx` deduplicate `getBaseName` locally or via `src/utils/helpers.ts`.
- Preserving `volume`, `isMuted`, `playbackRate`, split layout geometry, and popup position/size across video switches via an in-component `[fileEntry?.id]` reset effect (rather than keying `<VideoPlayer>` in `src/App.tsx`).

### Deferred Ideas (OUT OF SCOPE)
- Visible `Ctrl+F` find bar, text indexing, and highlighting (`SRCH-01..05` → Phase 4).
- Reading controls toolbar: zoom, Fit Width/Page toggle, page indicator/jump (`VIEW-01..05` → Phase 3).
- Removing/reducing `#323639` margin around white PDF pages (Phase 3 carry-forward).
- `Shift+ArrowUp`/`Shift+ArrowDown` volume parity inside `StandalonePdfViewer`'s floating `VideoPopup` (`POL-03` → v2).
- `window:setFullscreen(enabled)` IPC channel (`SEC-03` → v2 post-commit hardening, since `electron/main.ts` is untouched).
- `tsconfig.node.json` `TS6310` fix (`SEC-03` → v2) and pre-existing errors in `ReminderArea.tsx:155` / `appStore.ts:310`.
- Per-PDF remembered page/zoom (`POL-01`), `Ctrl`+Wheel zoom (`POL-02`).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| **KNAV-01** | Pressing `ArrowUp`/`ArrowDown` smoothly scrolls the active PDF continuously regardless of whether focus is on the PDF pane, video pane, or toolbar controls (never requiring a click inside the PDF first). | Centralized `document` `keydown`/`keyup` routers in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx`; remove `.pdf-viewer-container` blanket bailout at `VideoPlayer.tsx:344`; expose `PdfCanvasViewerHandle` via `forwardRef` through `PdfViewer.tsx`. |
| **KNAV-02** | Holding `ArrowUp`/`ArrowDown` accelerates smooth continuous scrolling via a delta-time normalized `requestAnimationFrame` loop with short release decay, clearing cleanly on key release, `blur`, `visibilitychange`, unmount, mouse-wheel takeover, or scroll bounds (`scroll-behavior: auto` on scroll container). | `src/hooks/usePdfScrollController.ts` hybrid tap+hold velocity loop with subpixel `virtualScrollTopRef`, `scrollBehavior: 'auto'` (already set at `PdfCanvasViewer.tsx:252`), `heldOrder` chord tracking, `keyup` / `window.blur` / `visibilitychange` / unmount / `wheel` / scrollbar `pointerdown` / bound stops. |
| **KNAV-03** | Pressing `PageUp`/`PageDown` scrolls by ~88% of viewport height (keeping reading overlap), and pressing `Home`/`End` jumps to page 1 top / last page bottom when no editable input is focused. | `pageBy(-1 | 1)` cancelable ease-out tween (`clientHeight * 0.88`) and instant `scrollToTop()` / `scrollToBottom()` with immediate `syncVisibleRange()` call; routed via shared `routePdfNavigationKeyDown()` in `src/utils/keyboard.ts`. |
| **KNAV-04** | When a visible PDF is open (split or non-minimized popup), plain `ArrowUp`/`ArrowDown` scroll the PDF and `Shift+ArrowUp`/`Shift+ArrowDown` adjust video volume (unmuting when raising above 0); when no PDF is open or the popup PDF is minimized, plain `ArrowUp`/`ArrowDown` continue adjusting video volume. | `isPdfActive = layoutMode !== 'none' && !!activePdf && !isPopupMinimized`; unified `adjustVolume(delta)` helper syncing `video.volume`, `volume`, `video.muted`, and `isMuted`; `Shift+Arrow` / plain `Arrow` branch table below. |
| **KNAV-05** | Typing in editable inputs (`<input>`, `<textarea>`, `<select>`, `[contenteditable]`, range sliders) never triggers single-key video or PDF shortcuts (fixing `VideoPopup`'s unguarded `window` listener while keeping `Ctrl+F` and `Escape` handled properly); bare `Space` remains unbound in standalone PDF when no `VideoPopup` is open. | `isEditableTarget(target)` in `src/utils/keyboard.ts` covering `INPUT` (incl. `range`), `TEXTAREA`, `SELECT`, `isContentEditable`, and ARIA roles; remove `VideoPopup`'s `window.addEventListener('keydown', ...)` (`StandalonePdfViewer.tsx:88-101`) and expose `VideoPopupHandle`. |
| **KNAV-06** | Pressing `Ctrl+F` opens/focuses PDF search instead of toggling fullscreen (fixing bare `f` modifier checks in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx`), and single-key shortcuts operate on fresh state via centralized view-level listeners (fixing `VideoPlayer.tsx` stale `useCallback` deps, `.pdf-viewer-container` focus trap, video-switch reset, and minimized popup label). | Modifier guards before bare letters, `Ctrl+F` intercepted before `isEditableTarget` to call `openSearch()` stub, `useLatestRef` listener pattern eliminating stale deps (`VideoPlayer.tsx:374`), `[fileEntry?.id]` reset + `saveProgress` flush/interval fix (`VideoPlayer.tsx:121,180-183`), `autoOpenPdfMode` minimize fix (`VideoPlayer.tsx:324-327`), `[` / `]` speed shortcuts; note minimized popup label (`getDisplayName(activePdf)`) already fixed at `VideoPlayer.tsx:649` in commit `08118f4`. |
| **KNAV-07** | Switching between `StandalonePdfViewer` and `VideoPlayer` split view preserves fullscreen state instead of unexpectedly exiting fullscreen, and Back navigation never lands on a blank player screen (`isFullscreen()` guard and `viewHistory` deduplication in `src/stores/appStore.ts`). | Guard `appStore.ts:194` (`openVideo`) and `appStore.ts:234` (`openPdf`) with `if (!(await window.electronAPI.isFullscreen())) await window.electronAPI.toggleFullscreen()` *before* `setView(...)`; sync `isFullscreen` on mount in `StandalonePdfViewer.tsx:157`; deduplicate `setView` and pop past null-backed player entries with `'course-detail'`/`'dashboard'` fallback in `closeVideo`/`closePdf`/`goBack`. |
</phase_requirements>

## Project Constraints (from GEMINI.md)

- **Existing stack only:** Use `react-pdf` (`9.2.1`) and `pdfjs-dist` (`4.8.69`) already installed; no new PDF/scroll/hotkey libraries.
- **Offline-first & Windows x64:** Electron `33.4.11` desktop app; zero CDN/network requests.
- **Performance:** Smooth scrolling alongside concurrent HTML5 video decoding on 100+ page study PDFs (avoid React `setState` per scroll frame; keep `OVERSCAN = 2`).
- **Repo hygiene:** Never modify, revert, or stage `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`.
- **Conventions:** Functional components, default exports for feature components, `import type` for type-only imports (`isolatedModules: true`), `useCallback` + cleanup for listeners, avoid `any`, save files as UTF-8, avoid duplicate `getBaseName` copies and unused bindings.
- **Verification reality:** No test runner or linter exists in `package.json`; `npx tsc --noEmit` fails at `tsconfig.json:27` (`TS6310` on `tsconfig.node.json`), and `src/components/ReminderArea.tsx:155` + `src/stores/appStore.ts:310` have pre-existing strict errors.

## Summary

Phase 1 (`08118f4`, `d66d09b`) already replaced all Chromium `<iframe>` embeds with `PdfCanvasViewer.tsx`, enabled `scrollBehavior: 'auto'` inline (`PdfCanvasViewer.tsx:252`), kept `OVERSCAN = 2` (`PdfCanvasViewer.tsx:16`), and already fixed the minimized popup title (`VideoPlayer.tsx:649`) plus Restore/Close button `onMouseDown` drag bugs (`VideoPlayer.tsx:650-667`).

Phase 2 wires **zero-dependency** centralized keyboard routing and a delta-time normalized `requestAnimationFrame` scroll engine so every open PDF (standalone, split, or non-minimized popup) scrolls smoothly on `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`/`Home`/`End` regardless of focus. At the same time it removes five verified defects across `VideoPlayer.tsx`, `StandalonePdfViewer.tsx`, and `appStore.ts`: (1) `Ctrl+F` toggling fullscreen via unguarded `'f'` handlers, (2) `VideoPopup`'s unguarded `window` `keydown` listener, (3) `VideoPlayer`'s `.pdf-viewer-container` bailout, stale `useCallback` deps, broken `saveIntervalRef` closure/cleanup, un-flushed video switches, and unsynced `playbackRate` on `src` swap, (4) `appStore.ts` blind `toggleFullscreen()` calls exiting fullscreen when transitioning between players, and (5) `viewHistory` duplicate player entries causing blank Back screens.

**Primary recommendation:** Deliver Phase 2 as **2 sequential plans**: Plan `02-01` creates the shared primitives (`src/utils/keyboard.ts`, `src/hooks/useLatestRef.ts`, `src/hooks/usePdfScrollController.ts`) and adds `forwardRef` imperative handles (`PdfCanvasViewerHandle` through `PdfViewer.tsx`, `VideoPopupHandle`); Plan `02-02` replaces the fragmented listeners in `VideoPlayer.tsx` and `StandalonePdfViewer.tsx` with `useLatestRef`-backed centralized routers, adds `[` / `]` speed shortcuts and video-switch/save fixes, and hardens fullscreen preservation & `viewHistory` in `src/stores/appStore.ts`.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| `isEditableTarget`, modifier guards, `routePdfNavigationKeyDown`/`Up` | Shared Utility (`src/utils/keyboard.ts`) | — | Single source of truth prevents routing drift between `VideoPlayer` and `StandalonePdfViewer`. |
| Latest-closure callback ref (`useLatestRef`) | Shared Hook (`src/hooks/useLatestRef.ts`) | — | Allows registering one `document` listener per view with zero stale closures and zero listener churn. |
| `rAF` tap + hold-accelerated smooth scroll, `PageUp`/`PageDown`, `Home`/`End`, stop triggers | Shared Hook (`src/hooks/usePdfScrollController.ts`) | `PdfCanvasViewer.tsx` (`onScroll={syncVisibleRange}`) | Imperative DOM writes (`el.scrollTop`) avoid 60 fps React re-renders while `PdfCanvasViewer` owns virtual windowing. |
| Imperative PDF scroll/search contract (`PdfCanvasViewerHandle`) | `src/components/pdf/PdfCanvasViewer.tsx` | `src/components/PdfViewer.tsx` (`forwardRef` passthrough) | Keeps reading/scroll state encapsulated inside the PDF engine while letting top-level views dispatch keys. |
| Imperative popup video control (`VideoPopupHandle`) | `VideoPopup` in `src/components/StandalonePdfViewer.tsx` | — | Eliminates competing global `window` `keydown` listener inside `VideoPopup`. |
| Single global `keydown`/`keyup`/`blur`/`visibilitychange` router + video/speed/volume/reset | `src/components/VideoPlayer.tsx` & `src/components/StandalonePdfViewer.tsx` | — | Exactly one view is mounted at a time (`src/App.tsx:85` `key={currentView}`), so top-level view owns global shortcuts. |
| Fullscreen preservation & Back-navigation history safety | Zustand Store (`src/stores/appStore.ts`) | `StandalonePdfViewer.tsx` mount `isFullscreen()` sync | Store owns `openVideo`/`openPdf`/`closeVideo`/`closePdf`/`setView`/`goBack` transitions without modifying `electron/main.ts`. |

## Standard Stack

Phase 2 requires **zero** new npm packages. All dependencies are already installed `[VERIFIED: package.json:42-52]`:

| Library / API | Version | Purpose | Why Standard |
|---------------|---------|---------|--------------|
| `react` | `^18.3.1` (`forwardRef`, `useImperativeHandle`, `useRef`, `useEffect`) | Imperative handles & lifecycle cleanup | Built-in React primitives; no extra ref/hotkey packages needed. |
| `zustand` | `^5.0.3` | `openVideo`, `openPdf`, `closeVideo`, `closePdf`, `setView`, `goBack` | Existing global store in `src/stores/appStore.ts`. |
| Web DOM APIs | Chromium 130 (Electron `33.4.11`) | `requestAnimationFrame`, `performance.now()`, `KeyboardEvent`, `wheel`, `blur`, `visibilitychange` | Frame-rate-independent smooth scroll without CSS `scroll-behavior` conflict. |
| `electron` IPC bridge | Already exposed on `window.electronAPI` | `isFullscreen()`, `toggleFullscreen()`, `exitFullscreen()` | Existing preload API `[VERIFIED: src/types/index.ts:34-36]`; avoids touching `electron/main.ts`. |

**Packages installed:** None. No `Package Legitimacy Audit` required.

## Architecture Patterns

### 1. Focus-Independent Smooth Scroll Engine (`src/hooks/usePdfScrollController.ts`)

#### Existing `PdfCanvasViewer` Scroll Foundation
`PdfCanvasViewer.tsx` already satisfies the CSS prerequisite and virtualizer hook:
- `[VERIFIED: src/components/pdf/PdfCanvasViewer.tsx:248-253]`:
  ```tsx
  <div
    ref={scrollContainerRef}
    onScroll={syncVisibleRange}
    className="relative h-full w-full overflow-y-auto overflow-x-auto bg-[#323639] select-text"
    style={{ scrollBehavior: 'auto' }}
  >
  ```
- `[VERIFIED: src/components/pdf/PdfCanvasViewer.tsx:16]`: `const OVERSCAN = 2;`
- `[VERIFIED: src/components/pdf/PdfCanvasViewer.tsx:187-194]`:
  ```tsx
  const syncVisibleRange = useCallback(() => {
    const el = scrollContainerRef.current;
    const currentScrollTop = el ? el.scrollTop : 0;
    const next = getVisiblePageRange(layout, currentScrollTop, containerSize.height, OVERSCAN);
    setVisibleRange((prev) =>
      prev.startIndex === next.startIndex && prev.endIndex === next.endIndex ? prev : next,
    );
  }, [layout, containerSize.height]);
  ```
- Programmatic `el.scrollTop = nextScrollTop` fires Chromium's native `scroll` event (coalesced per compositor frame before paint) and calls `syncVisibleRange`, which bails out with referential equality (`prev`) whenever `startIndex` and `endIndex` are unchanged — zero wasted React renders during smooth scrolling. At `1750 px/s` max speed (~`29 px/frame` at 60 Hz) on a typical `~900 px` page, `OVERSCAN = 2` provides ~1 second of pre-rendered buffer ahead of the viewport.
- For **instant large jumps** (`Home` / `End`), call `onScrollSync?.()` synchronously right after assigning `el.scrollTop` so the virtual window updates immediately instead of waiting a frame.

#### Delta-Time Normalized `rAF` Physics Parameters
All physics constants below are `[ASSUMED]` initial tuning defaults chosen for responsive reading feel; centralize them at the top of `src/hooks/usePdfScrollController.ts` for easy smoke-test tweaking:

| Constant | Default | Purpose |
|----------|---------|---------|
| `MAX_DT_SECONDS` | `0.05` (50 ms) | Clamps frame delta so GC pauses / window stalls never teleport the PDF. |
| `BASE_SPEED_PX_S` | `460` | Comfortable initial reading cruise while holding `ArrowUp`/`ArrowDown`. |
| `MAX_SPEED_PX_S` | `1750` | Fast skimming velocity reached after sustained hold. |
| `HOLD_ACCEL_DELAY_MS` | `140` | Grace window before hold ramp engages so quick taps never feel twitchy. |
| `HOLD_ACCEL_RAMP_MS` | `660` | Ease-in (`ramp * ramp`) duration from `BASE_SPEED` to `MAX_SPEED` (max at `~800 ms` total hold). |
| `ACCEL_RESPONSE` | `14` (`/s`) | Exponential velocity tracking (`1 - Math.exp(-14 * dt)`) for smooth start & direction flip. |
| `RELEASE_DECAY_RATE` | `18` (`/s`) | Exponential release decay (`velocity *= Math.exp(-18 * dt)`) — ~90% stopped in `~128 ms`, zero sluggish drift. |
| `STOP_EPSILON_PX_S` | `10` | Stops `rAF` cleanly once residual decay speed drops below `10 px/s`. |
| `TAP_MIN_STEP_PX` | `105` | Minimum smooth glide distance on a quick tap (`< 160 ms` press) so a fast tap moves ~3–4 lines instead of `~20 px`. |
| `PAGE_STEP_RATIO` | `0.88` | `PageUp`/`PageDown` step = `Math.round(el.clientHeight * 0.88)` (retains ~12% reading overlap per `KNAV-03`). |
| `PAGE_TWEEN_MS` | `180` | Cancelable cubic ease-out (`1 - (1 - t)^3`) duration for `PageUp`/`PageDown`. |

#### Subpixel Accumulator (Critical for Chromium 100% DPI)
On Windows at 100% DPI scaling, `el.scrollTop` can round fractional writes to integer pixels. If `el.scrollTop += velocity * dt` runs directly during slow decay (`< 0.5 px/frame`), rounding swallows the delta and stalls early. Maintain `virtualScrollTopRef = useRef(0)`:
- On loop start (or if `Math.abs(el.scrollTop - virtualScrollTopRef.current) > 1.5`), resync `virtualScrollTopRef.current = el.scrollTop`.
- Each frame: `virtualScrollTopRef.current = clamp(virtualScrollTopRef.current + delta, 0, maxScrollTop)` and assign `el.scrollTop = virtualScrollTopRef.current`.

#### Complete Stop & Takeover Conditions
1. **Matching `keyup`:** Maintain `heldOrderRef: Array<-1 | 1>` (length ≤ 2). Removing only the released direction handles rapid `ArrowDown` → `ArrowUp` overlap cleanly without stuck scrolling; never gate `keyup` on `!e.shiftKey` (releasing `ArrowDown` after tapping `Shift` must still stop scroll).
2. **`window` `blur` (`Alt+Tab`):** Call `stopAllScrolling()` immediately (clears `heldOrderRef`, zeroes `velocity`, cancels tween, cancels `rAF`).
3. **`document` `visibilitychange`:** When `document.hidden === true`, call `stopAllScrolling()`.
4. **Component unmount / PDF URL change:** Cleanup inside `useEffect` cancels `rAF` and clears all state; expose `stopAllScrolling()` on `PdfCanvasViewerHandle` so `VideoPlayer` also calls it on popup minimize, PDF close, and video switch.
5. **Mouse-wheel takeover:** Attach `{ passive: true }` `wheel` listener on `scrollContainerRef.current` calling `stopAllScrolling()` so wheel/trackpad scrolling immediately wins over any active decay tail, tween, or held loop.
6. **Scrollbar drag takeover:** Attach `pointerdown` listener on `scrollContainerRef.current`; if the pointer hits the vertical scrollbar gutter (`e.clientX >= rect.left + el.clientWidth`), call `stopAllScrolling()`. (Clicking PDF body text to select does not interrupt unrelated state unless an active tween/decay is running — stopping active `tween` on any `pointerdown` is also clean.)
7. **Scroll bounds:** Compute `const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight)`. When `dir < 0 && next <= 0` or `dir > 0 && next >= maxScrollTop`, clamp to the bound, zero `velocity`, cancel `tween`, and stop the `rAF` loop (do not spin at 60 fps doing no-op writes while pinned at top/bottom). Note: `e.repeat` keydowns while still at the bound return `true` (preventing default) without restarting `rAF` against the wall.

#### `usePdfScrollController` Skeleton
```typescript
// src/hooks/usePdfScrollController.ts
import { useCallback, useEffect, useRef, type RefObject } from 'react';

export type ScrollDirection = -1 | 1;

const MAX_DT_SECONDS = 0.05;
const BASE_SPEED_PX_S = 460;
const MAX_SPEED_PX_S = 1750;
const HOLD_ACCEL_DELAY_MS = 140;
const HOLD_ACCEL_RAMP_MS = 660;
const ACCEL_RESPONSE = 14;
const RELEASE_DECAY_RATE = 18;
const STOP_EPSILON_PX_S = 10;
const TAP_MIN_STEP_PX = 105;
const TAP_MAX_HOLD_MS = 160;
const PAGE_STEP_RATIO = 0.88;
const PAGE_TWEEN_MS = 180;

export function usePdfScrollController(
  scrollContainerRef: RefObject<HTMLDivElement | null>,
  onScrollSync?: () => void,
) {
  const rafIdRef = useRef<number | null>(null);
  const lastFrameMsRef = useRef<number>(0);
  const virtualScrollTopRef = useRef<number>(0);
  const velocityRef = useRef<number>(0);
  const heldOrderRef = useRef<ScrollDirection[]>([]);
  const pressStartMsRef = useRef<number>(0);
  const pressMovedPxRef = useRef<number>(0);
  const tapRemainingRef = useRef<number>(0);
  const tweenRef = useRef<{
    startTop: number;
    targetTop: number;
    startMs: number;
    durationMs: number;
  } | null>(null);

  const cancelRaf = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameMsRef.current = 0;
  }, []);

  const stopAllScrolling = useCallback(() => {
    heldOrderRef.current = [];
    velocityRef.current = 0;
    tapRemainingRef.current = 0;
    tweenRef.current = null;
    cancelRaf();
  }, [cancelRaf]);

  const step = useCallback(
    (now: number) => {
      const el = scrollContainerRef.current;
      if (!el) {
        stopAllScrolling();
        return;
      }

      if (lastFrameMsRef.current === 0) lastFrameMsRef.current = now;
      const dt = Math.min(MAX_DT_SECONDS, Math.max(0.001, (now - lastFrameMsRef.current) / 1000));
      lastFrameMsRef.current = now;

      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      if (Math.abs(el.scrollTop - virtualScrollTopRef.current) > 1.5) {
        virtualScrollTopRef.current = el.scrollTop;
      }

      // Mode 1: PageUp / PageDown ease-out tween
      const tween = tweenRef.current;
      if (tween) {
        const t = Math.min(1, (now - tween.startMs) / tween.durationMs);
        const eased = 1 - Math.pow(1 - t, 3);
        const nextTop = Math.max(
          0,
          Math.min(maxScrollTop, tween.startTop + (tween.targetTop - tween.startTop) * eased),
        );
        virtualScrollTopRef.current = nextTop;
        el.scrollTop = nextTop;
        if (t >= 1) {
          tweenRef.current = null;
          cancelRaf();
          return;
        }
        rafIdRef.current = requestAnimationFrame(step);
        return;
      }

      // Mode 2: Hold velocity / tap glide / release decay
      const held = heldOrderRef.current;
      const activeDir = held.length > 0 ? held[held.length - 1] : null;
      let delta = 0;

      if (activeDir !== null) {
        const elapsedMs = now - pressStartMsRef.current;
        const ramp = Math.max(0, Math.min(1, (elapsedMs - HOLD_ACCEL_DELAY_MS) / HOLD_ACCEL_RAMP_MS));
        const targetSpeed = BASE_SPEED_PX_S + (MAX_SPEED_PX_S - BASE_SPEED_PX_S) * ramp * ramp;
        const blend = 1 - Math.exp(-ACCEL_RESPONSE * dt);
        velocityRef.current += (activeDir * targetSpeed - velocityRef.current) * blend;
        delta = velocityRef.current * dt;
        pressMovedPxRef.current += Math.abs(delta);
      } else if (Math.abs(tapRemainingRef.current) > 0.5) {
        const slice = tapRemainingRef.current * (1 - Math.exp(-RELEASE_DECAY_RATE * dt));
        tapRemainingRef.current -= slice;
        delta = slice;
      } else {
        velocityRef.current *= Math.exp(-RELEASE_DECAY_RATE * dt);
        if (Math.abs(velocityRef.current) < STOP_EPSILON_PX_S) {
          velocityRef.current = 0;
          cancelRaf();
          return;
        }
        delta = velocityRef.current * dt;
      }

      const unclamped = virtualScrollTopRef.current + delta;
      const nextTop = Math.max(0, Math.min(maxScrollTop, unclamped));
      virtualScrollTopRef.current = nextTop;
      el.scrollTop = nextTop;

      const hitTop = delta < 0 && nextTop <= 0;
      const hitBottom = delta > 0 && nextTop >= maxScrollTop;
      if (hitTop || hitBottom) {
        velocityRef.current = 0;
        tapRemainingRef.current = 0;
        cancelRaf();
        return;
      }

      rafIdRef.current = requestAnimationFrame(step);
    },
    [cancelRaf, scrollContainerRef, stopAllScrolling],
  );

  const ensureRaf = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (rafIdRef.current === null) {
      virtualScrollTopRef.current = el.scrollTop;
      lastFrameMsRef.current = 0;
      rafIdRef.current = requestAnimationFrame(step);
    }
  }, [scrollContainerRef, step]);

  const startContinuousScroll = useCallback(
    (dir: ScrollDirection) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      tweenRef.current = null;
      tapRemainingRef.current = 0;

      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      if ((dir < 0 && el.scrollTop <= 0) || (dir > 0 && el.scrollTop >= maxScrollTop)) {
        return;
      }

      const prevTop = heldOrderRef.current[heldOrderRef.current.length - 1];
      heldOrderRef.current = [...heldOrderRef.current.filter((d) => d !== dir), dir];
      if (prevTop !== dir) {
        pressStartMsRef.current = performance.now();
        pressMovedPxRef.current = 0;
        velocityRef.current = dir * Math.max(BASE_SPEED_PX_S, Math.abs(velocityRef.current) * 0.3);
      }
      ensureRaf();
    },
    [ensureRaf, scrollContainerRef],
  );

  const stopContinuousScroll = useCallback(
    (dir?: ScrollDirection) => {
      if (dir === undefined) {
        heldOrderRef.current = [];
        return;
      }
      const wasActive = heldOrderRef.current[heldOrderRef.current.length - 1] === dir;
      heldOrderRef.current = heldOrderRef.current.filter((d) => d !== dir);

      if (wasActive && heldOrderRef.current.length === 0) {
        const elapsedMs = performance.now() - pressStartMsRef.current;
        if (elapsedMs < TAP_MAX_HOLD_MS && pressMovedPxRef.current < TAP_MIN_STEP_PX) {
          tapRemainingRef.current = dir * (TAP_MIN_STEP_PX - pressMovedPxRef.current);
          velocityRef.current = 0;
          ensureRaf();
        }
      } else if (wasActive && heldOrderRef.current.length > 0) {
        pressStartMsRef.current = performance.now();
        pressMovedPxRef.current = 0;
      }
    },
    [ensureRaf],
  );

  const scrollByStep = useCallback(
    (deltaPx: number) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      stopAllScrolling();
      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const nextTop = Math.max(0, Math.min(maxScrollTop, el.scrollTop + deltaPx));
      virtualScrollTopRef.current = nextTop;
      el.scrollTop = nextTop;
      onScrollSync?.();
    },
    [onScrollSync, scrollContainerRef, stopAllScrolling],
  );

  const pageBy = useCallback(
    (dir: ScrollDirection) => {
      const el = scrollContainerRef.current;
      if (!el) return;
      heldOrderRef.current = [];
      velocityRef.current = 0;
      tapRemainingRef.current = 0;
      const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
      const baseTop = tweenRef.current ? tweenRef.current.targetTop : el.scrollTop;
      const distance = Math.round(el.clientHeight * PAGE_STEP_RATIO);
      const targetTop = Math.max(0, Math.min(maxScrollTop, baseTop + dir * distance));
      if (Math.abs(targetTop - el.scrollTop) < 1) return;
      tweenRef.current = {
        startTop: el.scrollTop,
        targetTop,
        startMs: performance.now(),
        durationMs: PAGE_TWEEN_MS,
      };
      virtualScrollTopRef.current = el.scrollTop;
      ensureRaf();
    },
    [ensureRaf, scrollContainerRef],
  );

  const scrollToTop = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    stopAllScrolling();
    virtualScrollTopRef.current = 0;
    el.scrollTop = 0;
    onScrollSync?.();
  }, [onScrollSync, scrollContainerRef, stopAllScrolling]);

  const scrollToBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    stopAllScrolling();
    const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    virtualScrollTopRef.current = maxScrollTop;
    el.scrollTop = maxScrollTop;
    onScrollSync?.();
  }, [onScrollSync, scrollContainerRef, stopAllScrolling]);

  // Safety listeners: mouse-wheel/scrollbar takeover, Alt-Tab blur, tab hide, unmount
  useEffect(() => {
    const el = scrollContainerRef.current;
    const handleWheel = () => stopAllScrolling();
    const handlePointerDown = (e: PointerEvent) => {
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const onVerticalScrollbar = e.clientX >= rect.left + el.clientWidth;
      if (onVerticalScrollbar || tweenRef.current || Math.abs(tapRemainingRef.current) > 0) {
        stopAllScrolling();
      }
    };
    const handleBlur = () => stopAllScrolling();
    const handleVisibilityChange = () => {
      if (document.hidden) stopAllScrolling();
    };

    el?.addEventListener('wheel', handleWheel, { passive: true });
    el?.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      el?.removeEventListener('wheel', handleWheel);
      el?.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      stopAllScrolling();
    };
  }, [scrollContainerRef, stopAllScrolling]);

  return {
    scrollByStep,
    startContinuousScroll,
    stopContinuousScroll,
    pageBy,
    scrollToTop,
    scrollToBottom,
    stopAllScrolling,
  };
}
```
*Note on rapid `PageDown` presses:* Basing `targetTop` on `tweenRef.current ? tweenRef.current.targetTop : el.scrollTop` lets double-tapping `PageDown` advance two full viewport steps instead of losing the first partial tween.
*Note on `useEffect` mount timing:* `scrollContainerRef.current` is always attached on `PdfCanvasViewer` mount (`PdfCanvasViewer.tsx:249`), because `<PdfViewerErrorBoundary>` renders the scroll `<div>` directly without conditional mounting.

---

### 2. Imperative Handles & `useLatestRef`

#### `src/hooks/useLatestRef.ts`
```typescript
import { useRef, type MutableRefObject } from 'react';

export function useLatestRef<T>(value: T): MutableRefObject<T> {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}
```
Both `VideoPlayer.tsx` and `StandalonePdfViewer.tsx` register a **single** `useEffect(..., [])` attaching `document.addEventListener('keydown', ...)`, `document.addEventListener('keyup', ...)`, and invoking `onKeyDownRef.current(e)` / `onKeyUpRef.current(e)`. Zero stale closures, zero listener teardown/re-registration churn during video `timeUpdate`.

#### `PdfCanvasViewerHandle` (`PdfCanvasViewer.tsx` → forwarded via `PdfViewer.tsx`)
```typescript
export interface PdfCanvasViewerHandle {
  scrollByStep: (deltaPx: number) => void;
  startContinuousScroll: (dir: -1 | 1) => void;
  stopContinuousScroll: (dir?: -1 | 1) => void;
  pageBy: (dir: -1 | 1) => void;
  scrollToTop: () => void;
  scrollToBottom: () => void;
  stopAllScrolling: () => void;
  openSearch: () => void;       // Phase 2 stub (no-op); Phase 4 opens PdfSearchBar
  closeSearch: () => boolean;   // Phase 2 stub (returns false); Phase 4 closes & clears highlights
  isSearchOpen: () => boolean;  // Phase 2 stub (returns false)
}
```
- Wrap `PdfCanvasViewer` (`src/components/pdf/PdfCanvasViewer.tsx:31`) in `forwardRef<PdfCanvasViewerHandle, PdfCanvasViewerProps>(...)` with `useImperativeHandle`.
- Reset scroll controller (`stopAllScrolling()`) inside the existing `[pdfUrl, retryKey]` effect (`PdfCanvasViewer.tsx:58-74`).
- Wrap `PdfViewer` (`src/components/PdfViewer.tsx:15`) in `forwardRef<PdfCanvasViewerHandle, PdfViewerProps>(...)` and forward `ref={ref}` to `<PdfCanvasViewer>` (`PdfViewer.tsx:108-112`).
- **Brief loading window edge case:** While `PdfViewer` displays `Loading PDF...` or `loadError` (`PdfViewer.tsx:85-106`), `<PdfCanvasViewer>` is unmounted so `pdfViewerRef.current === null`. In `VideoPlayer.tsx`, when `isPdfActive === true`, still consume `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`/`Home`/`End` (`e.preventDefault()`) even if `pdfViewerRef.current` is momentarily `null`, so volume is never accidentally changed during the ~50 ms IPC resolution window.

#### `VideoPopupHandle` (`src/components/StandalonePdfViewer.tsx:8-150`)
Currently `VideoPopup` registers an unguarded global listener `[VERIFIED: src/components/StandalonePdfViewer.tsx:88-101]`:
```tsx
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.key.toLowerCase()) {
        case ' ': case 'k': e.preventDefault(); togglePlay(); break;
        case 'j': skip(-10); break;
        case 'l': skip(10); break;
        case 'h': skip(-30); break;
        case ';': skip(30); break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
```
Also note `skip` at `StandalonePdfViewer.tsx:69-72` does **not** clamp to `[0, video.duration]`, and `getVideoUrl` at `StandalonePdfViewer.tsx:20-22` has no `cancelled` guard.
Convert `VideoPopup` to `forwardRef<VideoPopupHandle, VideoPopupProps>` exposing:
```typescript
export interface VideoPopupHandle {
  togglePlay: () => void;
  skip: (seconds: number) => void;
}
```
- Delete lines `88-101` completely.
- Clamp `skip(seconds)` against `video.duration` when `Number.isFinite(video.duration) && video.duration > 0`.
- Add `let cancelled = false;` guard in `VideoPopup`'s `getVideoUrl` effect (`lines 20-22`).
- Hold `const videoPopupRef = useRef<VideoPopupHandle | null>(null)` in `StandalonePdfViewer`.

---

### 3. Centralized Keyboard Routing Rules (`src/utils/keyboard.ts`)

#### `isEditableTarget` & Modifier Helpers
```typescript
// src/utils/keyboard.ts
import type { PdfCanvasViewerHandle } from '../components/pdf/PdfCanvasViewer';

const EDITABLE_ROLES = new Set([
  'textbox',
  'combobox',
  'listbox',
  'searchbox',
  'spinbutton',
  'slider',
]);

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  const role = target.getAttribute('role');
  return role !== null && EDITABLE_ROLES.has(role);
}

export function hasNoModifiers(e: KeyboardEvent): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
}

export function isPrimaryAccel(e: KeyboardEvent): boolean {
  return (e.ctrlKey || e.metaKey) && !e.altKey;
}

export function routePdfNavigationKeyDown(
  e: KeyboardEvent,
  handle: PdfCanvasViewerHandle | null,
): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;

  switch (e.key) {
    case 'ArrowUp':
      if (e.shiftKey) return false; // Reserved for Shift+ArrowUp volume in VideoPlayer
      e.preventDefault();
      if (!e.repeat) handle?.startContinuousScroll(-1);
      return true;
    case 'ArrowDown':
      if (e.shiftKey) return false; // Reserved for Shift+ArrowDown volume in VideoPlayer
      e.preventDefault();
      if (!e.repeat) handle?.startContinuousScroll(1);
      return true;
    case 'PageUp':
      if (e.shiftKey) return false;
      e.preventDefault();
      handle?.pageBy(-1);
      return true;
    case 'PageDown':
      if (e.shiftKey) return false;
      e.preventDefault();
      handle?.pageBy(1);
      return true;
    case 'Home':
      if (e.shiftKey) return false;
      e.preventDefault();
      handle?.scrollToTop();
      return true;
    case 'End':
      if (e.shiftKey) return false;
      e.preventDefault();
      handle?.scrollToBottom();
      return true;
    default:
      return false;
  }
}

export function routePdfNavigationKeyUp(
  e: KeyboardEvent,
  handle: PdfCanvasViewerHandle | null,
): void {
  // Intentionally ignore e.shiftKey so releasing Arrow after Shift still halts scroll.
  if (e.key === 'ArrowUp') {
    handle?.stopContinuousScroll(-1);
  } else if (e.key === 'ArrowDown') {
    handle?.stopContinuousScroll(1);
  }
}
```
*Note on `<input type="range">` (`KNAV-05`):* The volume slider at `VideoPlayer.tsx:625` is an `<input type="range">`, so `tag === 'INPUT'` guarantees native slider handling when focused. `role="slider"` is also included for custom accessible sliders. `target.isContentEditable` is `true` for descendant nodes inside `contenteditable` hosts in Chromium.

#### Exact Conflict-Free Routing Precedence Table

In `VideoPlayer.tsx` define `const isPdfActive = layoutMode !== 'none' && !!activePdf && !isPopupMinimized;`:

| Priority | Condition / Key | `VideoPlayer` (`isPdfActive === true`) | `VideoPlayer` (`isPdfActive === false`) | `StandalonePdfViewer` (no `popupVideo`) | `StandalonePdfViewer` (`popupVideo` open) |
|----------|-----------------|----------------------------------------|-----------------------------------------|-----------------------------------------|-------------------------------------------|
| 1 | `Ctrl/Cmd+F` (`!alt && !shift`) | `e.preventDefault()` → `pdfViewerRef.current?.openSearch()` *(runs even from inputs)* | No-op (let browser default be ignored) | `e.preventDefault()` → `pdfViewerRef.current?.openSearch()` | `e.preventDefault()` → `pdfViewerRef.current?.openSearch()` |
| 2 | `Escape` *(runs even from completion-modal input)* | 1. Close `showCompletionModal` → 2. `pdfViewerRef.current?.closeSearch()` → 3. Close open menus → 4. `stopAllScrolling(); setLayoutMode('none'); setIsPopupMinimized(false)` → 5. `handleBack()` | 1. Close `showCompletionModal` → 2. Close open menus → 3. `handleBack()` | 1. `pdfViewerRef.current?.closeSearch()` → 2. Close open menus → 3. `closePdf()` | 1. `pdfViewerRef.current?.closeSearch()` → 2. Close open menus → 3. `setPopupVideo(null)` → 4. `closePdf()` |
| 3 | `isEditableTarget(e.target)` or `showCompletionModal` | Return immediately (native typing/slider) | Return immediately | Return immediately | Return immediately |
| 4 | `Ctrl+P` / `Ctrl+Shift+P` / `Ctrl+Shift+C` (`!alt`) | Existing PDF layout shortcuts (`autoOpenPdfMode` also resets `isPopupMinimized(false)`) | Same | Pass through (or no-op) | Pass through (or no-op) |
| 5 | Any other `ctrlKey \|\| metaKey \|\| altKey` | Return immediately (never hijack OS/browser shortcuts or `Ctrl+F`/`Ctrl+C`) | Return immediately | Return immediately | Return immediately |
| 6 | Plain `ArrowUp` / `ArrowDown` / `PageUp` / `PageDown` / `Home` / `End` | `routePdfNavigationKeyDown(e, pdfViewerRef.current)` (`e.preventDefault()`, even during `!pdfUrl` load) | `ArrowUp`/`ArrowDown` → `adjustVolume(±0.1)` (`e.preventDefault()`); others ignored | `routePdfNavigationKeyDown(e, pdfViewerRef.current)` | `routePdfNavigationKeyDown(e, pdfViewerRef.current)` |
| 7 | `Shift+ArrowUp` / `Shift+ArrowDown` | `e.preventDefault()` → `adjustVolume(±0.1)` (unmutes if raising above `0`) | Ignored (or `adjustVolume(±0.1)`? Keep plain arrows as primary, optional no-op) | No-op | No-op (`POL-03` deferred to v2) |
| 8 | Bare `Space` | `e.preventDefault()` → `togglePlay()` | `e.preventDefault()` → `togglePlay()` | **Unbound** (no action, no `preventDefault`) | `e.preventDefault()` → `videoPopupRef.current?.togglePlay()` |
| 9 | Bare `k`, `j`, `l`, `h`, `;` | `k` play/pause, `j`/`l` ±10s, `h`/`;` ±30s | Same | Unbound | `k` play/pause, `j`/`l` ±10s, `h`/`;` ±30s via `videoPopupRef` |
| 10 | Bare `[` / `]` (`!shiftKey`) | **`-0.25x` / `+0.25x` playback speed**, clamped `[0.5, 2.0]` | Same | Unbound | Unbound (no speed UI in `VideoPopup`) |
| 11 | Bare `ArrowLeft`/`ArrowRight`, `m`, `f`, `n`, `p` | Existing `VideoPlayer` shortcuts (`!shiftKey` or `toLowerCase()` with `hasNoModifiers`) | Same | Only bare `f` (`hasNoModifiers`) → `handleToggleFullscreen()` | Only bare `f` (`hasNoModifiers`) → `handleToggleFullscreen()` |

*Note on `[` / `]` conflicts:* Verified via full-repo search (`src/`): neither `'['` nor `']'` is bound anywhere in `VideoPlayer.tsx`, `StandalonePdfViewer.tsx`, or any other component. Speed menu presets `[VERIFIED: src/components/VideoPlayer.tsx:615]`: `[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]` — exact `0.25x` increments.
*Note on `Space` with focused `<button>`:* Calling `e.preventDefault()` on `keydown` for `Space` prevents Chromium from firing a synthetic `click` on the focused toolbar button on `keyup`.
*Note on `VideoPlayer.tsx:346-374` existing bugs fixed by this table:*
- Line `344`: `if ((e.target as HTMLElement)?.closest('.pdf-viewer-container')) return;` — **remove** (keep `.pdf-viewer-container` class on lines `674` & `712` for styling hooks).
- Line `361-366`: `arrowup`/`arrowdown` had no `e.preventDefault()` and never updated `isMuted`/`video.muted`.
- Line `368`: `case 'f': handleToggleFullscreen(); break;` — missing `!e.ctrlKey && !e.metaKey && !e.altKey`, so **`Ctrl+F` toggled fullscreen!** Same bug at `[VERIFIED: src/components/StandalonePdfViewer.tsx:224-226]`: `case 'f': case 'F': handleToggleFullscreen(); break;`.
- Line `374`: `}, [isPlaying, volume, isMuted, layoutMode]);` — missing `hasNext`, `hasPrev`, `playNext`, `playPrev`, `togglePlay`, `skip`, `toggleMute`, `handleToggleFullscreen`, `handleBack`, `autoOpenPdfMode`, `handlePdfButtonClick`. Replaced completely by `useLatestRef`.
- Line `324-327`: `autoOpenPdfMode` returns early `if (activePdf) { setLayoutMode(mode); return; }` without calling `setIsPopupMinimized(false)`. Fix it!

#### Volume Helper (Floating-Point & Mute Sync)
```typescript
const adjustVolume = (delta: number) => {
  const video = videoRef.current;
  if (!video) return;
  const next = Math.max(0, Math.min(1, Math.round((volume + delta) * 100) / 100));
  video.volume = next;
  setVolume(next);
  if (delta > 0 && next > 0 && (isMuted || video.muted)) {
    video.muted = false;
    setIsMuted(false);
  } else if (next === 0 && !video.muted) {
    video.muted = true;
    setIsMuted(true);
  }
};
```
Using `volume` (state) as the base handles unmuting cleanly back to the user's prior volume (e.g., muted at `0.6` → `Shift+ArrowUp` sets `0.7` and unmutes; dragged to `0` → `Shift+ArrowUp` sets `0.1` and unmutes). Rounding to 2 decimal places eliminates `0.1 + 0.2 = 0.30000000000000004`.

#### Playback Speed Helper (`[` / `]`) & `<video>` Sync
```typescript
const adjustPlaybackRate = (delta: number) => {
  const next = Math.max(0.5, Math.min(2, Math.round((playbackRate + delta) * 100) / 100));
  handleSetPlaybackRate(next);
};

const handleSetPlaybackRate = (rate: number) => {
  const clamped = Math.max(0.5, Math.min(2, rate));
  if (videoRef.current) {
    videoRef.current.playbackRate = clamped;
    videoRef.current.defaultPlaybackRate = clamped;
  }
  setPlaybackRate(clamped);
  setShowSpeedMenu(false);
};
```
**Important Chromium `<video>` trap:** Currently `[VERIFIED: src/components/VideoPlayer.tsx:205-213]`, `handleLoadedMetadata` never re-applies `playbackRate`, `volume`, or `muted`! When `src` changes on a reused `<video>` element, Chromium resets `video.playbackRate` to `defaultPlaybackRate` (`1.0`). Setting `video.playbackRate = playbackRate; video.defaultPlaybackRate = playbackRate; video.volume = volume; video.muted = isMuted;` inside `handleLoadedMetadata` (plus syncing via `useEffect` on `[playbackRate, videoUrl]`) guarantees the badge and actual playback stay locked together.

---

### 4. Video-Switch Reset, `saveProgress` Integrity, Fullscreen Preservation & Back Navigation

#### Phase 1 Fixes Already Present (Verified after `08118f4`)
- `[VERIFIED: src/components/VideoPlayer.tsx:649]`: `<span className="text-sm font-medium select-none truncate max-w-[150px]">{getDisplayName(activePdf)}</span>` (minimized popup title already fixed!).
- `[VERIFIED: src/components/VideoPlayer.tsx:650-667]`: Both Restore (`Maximize`) and Close (`X`) buttons already have `onMouseDown={(e) => e.stopPropagation()}` and `onClick={(e) => { e.stopPropagation(); ... }}`.
- `[VERIFIED: src/components/pdf/PdfCanvasViewer.tsx:252]`: `style={{ scrollBehavior: 'auto' }}` is already set.

#### Bug Audit: `saveIntervalRef` Stale Closure & Dead Interval (`VideoPlayer.tsx`)
- `[VERIFIED: src/components/VideoPlayer.tsx:180-183]`:
  ```tsx
  useEffect(() => {
    saveIntervalRef.current = setInterval(() => { saveProgress(); }, 5000);
    return () => { if (saveIntervalRef.current) clearInterval(saveIntervalRef.current); };
  }, []);
  ```
  1. Empty deps `[]` freeze the initial `saveProgress` closure forever (first video's `fileEntry.id` and `isCompleted`).
  2. `[VERIFIED: src/components/VideoPlayer.tsx:120-123]`: the `[fileEntry]` effect cleanup calls `if (saveIntervalRef.current) clearInterval(saveIntervalRef.current);`, permanently killing the 5s auto-save timer after the very first video switch!
- **Fix:** Store `saveProgress` in `const saveProgressRef = useLatestRef(saveProgress);`, call `saveProgressRef.current()` inside the single mount `setInterval(..., 5000)` effect, and **remove** `clearInterval(saveIntervalRef.current)` from the `[fileEntry]` effect cleanup. Also fix `skip()` (`VideoPlayer.tsx:250-253`) to use `const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration;` so seeking works immediately after switching.
- **Flush outgoing progress before switching:** Currently `playNext` (`VideoPlayer.tsx:88-90`), `playPrev` (`VideoPlayer.tsx:92-94`), and the `folderVideos` dropdown (`VideoPlayer.tsx:483`) call `openVideo(...)` without flushing `saveProgress()`. Wrap all three in `switchToVideo = async (nextVideo: FileEntry) => { pdfViewerRef.current?.stopAllScrolling(); await saveProgress(); if (courseId) await openVideo(nextVideo, courseId); }` (note: guard against double-clicking with a local check if needed; `saveProgress` reads the outgoing `fileEntry` and `videoRef.current` before `openVideo` updates the store).

#### Video-Switch State Matrix (`[fileEntry?.id]` Reset Effect vs Remounting)
`src/App.tsx:85` keys only on `key={currentView}`, so `VideoPlayer` stays mounted across video switches. An explicit `[fileEntry?.id]` reset effect is **better than keying `<VideoPlayer>` on `fileEntry.id`** because it lets us flush `saveProgress()` synchronously before switching and preserve user preferences:

| State | Action on `fileEntry.id` change | Reason |
|-------|---------------------------------|--------|
| `activePdf` | **Reset** to `videoPlayer?.initialPdf ?? primaryPdf ?? (siblingPdfs.length === 1 ? siblingPdfs[0] : null)` | Currently guarded by `if (!activePdf)` (`VideoPlayer.tsx:104`), leaking video #1's PDF into video #2. |
| `layoutMode` | **Reset** to `videoPlayer?.initialLayout ?? 'none'` | Prevents leaving an orphaned split/popup pane from the previous video (or showing video #2's unrelated PDF unexpectedly). |
| `isPopupMinimized` | **Reset** to `false` | Avoids starting the next video with a minimized bar. |
| `isCompleted` | **Reset** to `fileEntry.is_completed === 1` | Currently never reset — video #2 falsely shows `✓ Done` badge (`VideoPlayer.tsx:460`). |
| `showCompletionModal`, `reminderTitle`, `selectedReminders` | **Reset** (`false`, `''`, `new Set()`) | Avoids carrying completion modal across switch. |
| `currentTime`, `duration` | **Reset** (`0`, `0`) | Prevents stale progress bar / `skip()` clamping before `onLoadedMetadata`. |
| `showLayoutMenu`, `showPdfSelector`, `showVideoSelector`, `showSpeedMenu` | **Reset** (all `false`) | Closes dangling menus on switch. |
| `videoUrl` | **Reset** to `''` + `cancelled` guard on `getVideoUrl` (`VideoPlayer.tsx:99-101`) | Prevents slow IPC on outgoing video from overwriting incoming video URL. |
| `volume`, `isMuted`, `playbackRate` | **Preserve** (re-apply in `handleLoadedMetadata` & effect) | Students expect their audio level and lecture speed (e.g. `1.5x`) to stay consistent across lectures. |
| `customSplit`, `customDirection`, `isVideoFirst`, `popupPos`, `popupSize` | **Preserve** (`isVideoFirst` updates if `videoPlayer?.initialVideoFirst !== undefined`) | Preserves user's preferred split geometry across playlist lectures. |

*Note on `getBaseName` helper:* Currently duplicated at `VideoPlayer.tsx:105-108, 295-298, 329-332` and `StandalonePdfViewer.tsx:244-247`. Extract once to a module helper (or `src/utils/helpers.ts`) to stay clean when editing `VideoPlayer.tsx`.

#### Fullscreen Preservation & Mount Sync (`src/stores/appStore.ts`, `StandalonePdfViewer.tsx`)
Verified exact IPC handlers `[VERIFIED: electron/main.ts:638-650]` (read-only — do NOT edit `electron/main.ts`):
- `window:toggleFullscreen` toggles `mainWindow.setFullScreen(!mainWindow.isFullScreen())` and returns the new boolean.
- `window:isFullscreen` returns `mainWindow?.isFullScreen() ?? false`.
- `window:exitFullscreen` calls `mainWindow.setFullScreen(false)`.

Verified bugs:
- `[VERIFIED: src/stores/appStore.ts:193-194]` (`openVideo`): calls `get().setView('video-player');` then unconditionally `await window.electronAPI.toggleFullscreen();`.
- `[VERIFIED: src/stores/appStore.ts:233-234]` (`openPdf`): calls `get().setView('pdf-viewer');` then unconditionally `await window.electronAPI.toggleFullscreen();`.
- Callers that trigger the inversion bug: `StandalonePdfViewer.tsx:254` (Split View from fullscreen PDF → exits fullscreen!), `StandalonePdfViewer.tsx:355` (switching PDFs → exits fullscreen!), `VideoPlayer.tsx:89, 93, 483` (switching videos → exits fullscreen!).
- `[VERIFIED: src/components/StandalonePdfViewer.tsx:157]`: `const [isFullscreen, setIsFullscreen] = useState(false);` — never queries `window.electronAPI.isFullscreen()` on mount (unlike `VideoPlayer.tsx:185-191`), so the icon is inverted immediately upon opening a PDF.

**Fix (zero `electron/main.ts` changes):**
1. Add helper inside `src/stores/appStore.ts`:
   ```typescript
   const ensureFullscreen = async () => {
     if (!(await window.electronAPI.isFullscreen())) {
       await window.electronAPI.toggleFullscreen();
     }
   };
   ```
2. Call `await ensureFullscreen();` **before** `get().setView(...)` in both `openVideo` and `openPdf`. Running it *before* `setView` also removes the race where the newly mounted view's `isFullscreen()` effect queries before `toggleFullscreen()` runs.
3. Add mount `useEffect` in `StandalonePdfViewer.tsx` querying `window.electronAPI.isFullscreen()` with a `cancelled` guard (mirroring `VideoPlayer.tsx:185-191`).

#### Blank Back-Navigation Fix (`src/stores/appStore.ts`)
Verified exact current code:
- `[VERIFIED: src/stores/appStore.ts:71-78]`:
  ```ts
  setView: (view) => {
    const current = get().currentView;
    set((state) => ({
      currentView: view,
      viewHistory: [...state.viewHistory, current],
      sidebarVisible: view !== 'video-player' && view !== 'pdf-viewer',
    }));
  },
  ```
- `[VERIFIED: src/stores/appStore.ts:331-342]`: `goBack()` pops only 1 entry and does **nothing** when `history.length === 0`.
- **Failure modes:**
  1. `course-detail` → `openVideo(v1)` → `playNext()` (`openVideo(v2)`) pushes duplicate `'video-player'`. `closeVideo()` sets `videoPlayer: null` and pops `'video-player'` → `VideoPlayer.tsx:381` returns `null` → **blank black screen with sidebar hidden**.
  2. `course-detail` → `openPdf(p1)` → pick `p2` (`StandalonePdfViewer.tsx:355`) pushes duplicate `'pdf-viewer'`. `closePdf()` sets `pdfPlayer: null` and pops `'pdf-viewer'` → `StandalonePdfViewer.tsx:238` returns `null` → **blank screen with sidebar hidden**.
  3. Empty `viewHistory`: `goBack()` is a no-op, leaving the app stranded on a blank player view.
- **Note on legitimate `PDF → Split View → Back` flow:** When `course-detail → openPdf(p1) → openVideo(v1, courseId, p1, 'custom', false)`, `pdfPlayer` remains non-null in the store! Deduplicating `current === view` keeps `viewHistory = ['course-detail', 'pdf-viewer']`, so `closeVideo()` returns cleanly to `StandalonePdfViewer(p1)` (not blank!), and then `closePdf()` returns to `course-detail`.
- **Fix in `src/stores/appStore.ts`:**
  1. In `setView(view)`: if `current === view`, update only `sidebarVisible` (do not push duplicate onto `viewHistory`).
  2. In `goBack()`: pop entries in a loop, skipping any `'video-player'` when `!get().videoPlayer` and any `'pdf-viewer'` when `!get().pdfPlayer`. If history drains empty, fall back to `get().selectedCourseId ? 'course-detail' : 'dashboard'` (only if currently on a player view, or always fallback when called from `closeVideo`/`closePdf`), always syncing `sidebarVisible: target !== 'video-player' && target !== 'pdf-viewer'`.
  3. `closeVideo()` sets `videoPlayer: null` then calls `get().goBack()`; `closePdf()` sets `pdfPlayer: null` then calls `get().goBack()`. Neither can ever land on a blank player screen.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Shortcut registry / global event bus | Custom pub/sub keybinding store in Zustand | Explicit `document` listener per top-level view + shared helpers in `src/utils/keyboard.ts` | Only one view mounts at a time (`App.tsx:85`); explicit precedence makes `Escape`, `Ctrl+F`, and `Shift+Arrow` bugs impossible to hide. |
| Smooth scroll animation library | Installing `lenis`/`gsap`/custom spring engine | `usePdfScrollController.ts` (~220 lines pure `rAF`) | Zero dependencies, exact tap+hold+decay+bound/wheel cancellation semantics tailored to `PdfCanvasViewer`. |
| Main-process fullscreen IPC edit | Adding `window:setFullscreen` to `electron/main.ts` | `isFullscreen()` guard before `toggleFullscreen()` in `src/stores/appStore.ts` | Hard repo-hygiene constraint forbids editing `electron/main.ts` until Factory Reset commits land. |

## Common Pitfalls

### Pitfall 1: Releasing `ArrowDown` After Tapping `Shift` Leaves Scroll Stuck
- **Root cause:** Filtering `keyup` with `if (e.shiftKey) return;`.
- **Avoid:** `routePdfNavigationKeyUp` ignores `e.shiftKey` and always calls `stopContinuousScroll(dir)`.

### Pitfall 2: `e.repeat` Restarts Acceleration or Fires Chromium Native Scroll
- **Root cause:** Returning `false` or resetting `pressStartMs` when `e.repeat === true`.
- **Avoid:** Always `e.preventDefault()` and return `true` on `ArrowUp`/`ArrowDown` regardless of `e.repeat`, while calling `startContinuousScroll(dir)` only when `!e.repeat`.

### Pitfall 3: `src` Swap Resets HTML5 `<video>` `playbackRate`
- **Root cause:** Chromium resets `video.playbackRate` to `defaultPlaybackRate` (`1.0`) when `src` changes, while React badge still reads `playbackRate` (`1.5x`).
- **Avoid:** Set both `playbackRate` and `defaultPlaybackRate`, and re-apply `playbackRate`, `volume`, and `muted` inside `handleLoadedMetadata` (`VideoPlayer.tsx:205-213`).

### Pitfall 4: Fullscreen Mount Race in `openVideo` / `openPdf`
- **Root cause:** `setView()` runs before `await window.electronAPI.toggleFullscreen()`.
- **Avoid:** Run `if (!(await window.electronAPI.isFullscreen())) await window.electronAPI.toggleFullscreen();` *before* `setView(...)`.

### Pitfall 5: `Space` Double-Fires Focused Toolbar Buttons
- **Root cause:** Chromium triggers button `click` on `keyup` for `Space` unless `keydown` called `e.preventDefault()`.
- **Avoid:** Call `e.preventDefault()` on `Space` in `VideoPlayer` and in `StandalonePdfViewer` when `popupVideo` is mounted.

### Pitfall 6: Subpixel Rounding Stalls Release Decay at 100% DPI
- **Root cause:** Chromium rounds `el.scrollTop += 0.4` back down to `0` delta.
- **Avoid:** Track float `virtualScrollTopRef.current` across `rAF` frames, resyncing from `el.scrollTop` on drift `> 1.5 px`.

### Pitfall 7: Typing in `VideoPlayer` Completion Modal Input Hijacks Video
- **Root cause:** `reminderTitle` `<input>` at `VideoPlayer.tsx:798-803` had no `isEditableTarget` guard.
- **Avoid:** Handle `Escape` first (closing modal cleanly), then bail out on `showCompletionModal || isEditableTarget(e.target)`.

### Pitfall 8: Calling `setState` in `onScroll` Every Frame
- **Root cause:** Updating pixel offset in React state kills 60 fps scroll alongside 1080p video.
- **Avoid:** Write `el.scrollTop` imperatively inside `usePdfScrollController`; `PdfCanvasViewer`'s `syncVisibleRange` only triggers React state updates when `startIndex`/`endIndex` cross a page boundary.

### Pitfall 9: Editing Untouched Working-Tree Files or Breaking on `TS6310`
- **Root cause:** `npx tsc --noEmit` exits 2 with `tsconfig.json(27,18): error TS6310` because `tsconfig.node.json` sets both `"composite": true` and `"noEmit": true`.
- **Avoid:** Never edit `tsconfig.node.json` or the 6 untouched files (`electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, `eas.json`). Note pre-existing errors at `src/components/ReminderArea.tsx:155` (`recurrenceInterval?: string` passed to `Select value: string`) and `src/stores/appStore.ts:310` (`loadSettings` return type `{ theme: string; accent: string; textAccent: string } | null`).

## Code Examples

### `useLatestRef` Single-Listener Pattern in `VideoPlayer.tsx`
```typescript
const keyDownHandlerRef = useLatestRef((e: KeyboardEvent) => {
  const isPdfActive = layoutMode !== 'none' && !!activePdf && !isPopupMinimized;
  const key = e.key.toLowerCase();

  // 1. Ctrl/Cmd+F always targets PDF search when visible PDF is open
  if (isPdfActive && isPrimaryAccel(e) && !e.shiftKey && key === 'f') {
    e.preventDefault();
    pdfViewerRef.current?.openSearch();
    return;
  }

  // 2. Escape unwinds innermost layer (works even inside completion-modal input)
  if (e.key === 'Escape') {
    if (showCompletionModal) { e.preventDefault(); setShowCompletionModal(false); return; }
    if (isPdfActive && pdfViewerRef.current?.closeSearch()) { e.preventDefault(); return; }
    if (showLayoutMenu || showPdfSelector || showVideoSelector || showSpeedMenu) {
      e.preventDefault();
      setShowLayoutMenu(false);
      setShowPdfSelector(false);
      setShowVideoSelector(false);
      setShowSpeedMenu(false);
      return;
    }
    if (layoutMode !== 'none') {
      e.preventDefault();
      pdfViewerRef.current?.stopAllScrolling();
      setLayoutMode('none');
      setIsPopupMinimized(false);
      return;
    }
    e.preventDefault();
    void handleBack();
    return;
  }

  // 3. Editable widgets (inputs, textareas, selects, contenteditable, range sliders) own keys
  if (showCompletionModal || isEditableTarget(e.target)) return;

  // 4. Modifier chords explicitly supported
  if (e.ctrlKey || e.metaKey || e.altKey) {
    if (isPrimaryAccel(e) && e.shiftKey && key === 'p') {
      e.preventDefault();
      autoOpenPdfMode('popup');
    } else if (isPrimaryAccel(e) && !e.shiftKey && key === 'p') {
      e.preventDefault();
      handlePdfButtonClick();
    } else if (isPrimaryAccel(e) && e.shiftKey && key === 'c') {
      e.preventDefault();
      autoOpenPdfMode('custom');
    }
    return; // Never fall through on Ctrl/Meta/Alt chords!
  }

  // 5. PDF navigation when visible PDF is active (swallows arrows even while !pdfUrl)
  if (isPdfActive && routePdfNavigationKeyDown(e, pdfViewerRef.current)) {
    return;
  }

  // 6. Volume: Shift+ArrowUp/Down with visible PDF; plain ArrowUp/Down otherwise
  const isVolumeUp = isPdfActive ? e.shiftKey && e.key === 'ArrowUp' : !e.shiftKey && e.key === 'ArrowUp';
  const isVolumeDown = isPdfActive ? e.shiftKey && e.key === 'ArrowDown' : !e.shiftKey && e.key === 'ArrowDown';
  if (isVolumeUp || isVolumeDown) {
    e.preventDefault();
    adjustVolume(isVolumeUp ? 0.1 : -0.1);
    return;
  }

  // 7. Playback speed ([ / ]) — approved user addition
  if (!e.shiftKey && e.key === '[') { e.preventDefault(); adjustPlaybackRate(-0.25); return; }
  if (!e.shiftKey && e.key === ']') { e.preventDefault(); adjustPlaybackRate(0.25); return; }

  // 8. Single-key video shortcuts (all guarded against Ctrl/Meta/Alt above)
  switch (key) {
    case ' ': case 'k': e.preventDefault(); togglePlay(); break;
    case 'arrowleft': case 'j': skip(-10); break;
    case 'arrowright': case 'l': skip(10); break;
    case 'h': skip(-30); break;
    case ';': skip(30); break;
    case 'n': if (hasNext) void switchToVideo(playlist[currentIndex + 1]); break;
    case 'p': if (hasPrev) void switchToVideo(playlist[currentIndex - 1]); break;
    case 'm': toggleMute(); break;
    case 'f': if (!e.shiftKey) void handleToggleFullscreen(); break;
  }
});

const keyUpHandlerRef = useLatestRef((e: KeyboardEvent) => {
  routePdfNavigationKeyUp(e, pdfViewerRef.current);
});

useEffect(() => {
  const onKeyDown = (e: KeyboardEvent) => keyDownHandlerRef.current(e);
  const onKeyUp = (e: KeyboardEvent) => keyUpHandlerRef.current(e);
  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  return () => {
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
  };
}, []);
```

### Safe `appStore.ts` `setView` / `goBack` / Fullscreen Helper
```typescript
const ensureFullscreen = async () => {
  if (!(await window.electronAPI.isFullscreen())) {
    await window.electronAPI.toggleFullscreen();
  }
};

// Inside useAppStore:
setView: (view) => {
  const current = get().currentView;
  set((state) => ({
    currentView: view,
    viewHistory: current === view ? state.viewHistory : [...state.viewHistory, current],
    sidebarVisible: view !== 'video-player' && view !== 'pdf-viewer',
  }));
},

goBack: () => {
  const { viewHistory, videoPlayer, pdfPlayer, selectedCourseId } = get();
  const nextHistory = [...viewHistory];
  while (nextHistory.length > 0) {
    const candidate = nextHistory.pop()!;
    if (candidate === 'video-player' && !videoPlayer) continue;
    if (candidate === 'pdf-viewer' && !pdfPlayer) continue;
    set({
      currentView: candidate,
      viewHistory: nextHistory,
      sidebarVisible: candidate !== 'video-player' && candidate !== 'pdf-viewer',
    });
    return;
  }
  const fallback: ViewType = selectedCourseId ? 'course-detail' : 'dashboard';
  set({
    currentView: fallback,
    viewHistory: [],
    sidebarVisible: true,
  });
},
```
*Note:* In `openVideo` and `openPdf`, call `await ensureFullscreen();` **before** `get().setView(...)`. Note `closeVideo` sets `videoPlayer: null` *before* calling `get().goBack()`, so `goBack()` sees `!videoPlayer` and skips any stale `'video-player'` entry automatically (and likewise for `closePdf` with `pdfPlayer: null`).

## Recommended 2-Plan Wave Decomposition

| Wave | Plan | Scope & Files | Exit Gate |
|------|------|---------------|-----------|
| **1** | `02-01` | Create `src/utils/keyboard.ts`, `src/hooks/useLatestRef.ts`, `src/hooks/usePdfScrollController.ts`; add `forwardRef<PdfCanvasViewerHandle>` to `src/components/pdf/PdfCanvasViewer.tsx` (with `stopAllScrolling()` on doc reset & `openSearch`/`closeSearch`/`isSearchOpen` stubs) and forward `ref` through `src/components/PdfViewer.tsx`. Also convert `VideoPopup` in `src/components/StandalonePdfViewer.tsx` to `forwardRef<VideoPopupHandle>` removing its `window` `keydown` listener (or do that in `02-02` alongside the router — cleaner in `02-02` so `StandalonePdfViewer.tsx` is only edited once!). | New modules compile cleanly under strict TS check + `npx vite build` succeeds. |
| **2** | `02-02` | Centralized `document` `keydown`/`keyup` routers via `useLatestRef` in `src/components/VideoPlayer.tsx` and `src/components/StandalonePdfViewer.tsx` (including `VideoPopupHandle` refactor, `Ctrl+F` fix, `Escape` stack, `Shift+Arrow` volume + mute sync, bare `Space` unbound without `VideoPopup`, `[` / `]` speed shortcuts + `handleLoadedMetadata` sync, `.pdf-viewer-container` bailout removal, `saveIntervalRef` fix, `switchToVideo` flush, `[fileEntry?.id]` reset, `autoOpenPdfMode` minimize fix, `StandalonePdfViewer` mount `isFullscreen()` sync), plus `src/stores/appStore.ts` `ensureFullscreen()` guard + `setView`/`goBack` deduplication/fallback. Deduplicate `getBaseName` cleanly. | `npx vite build` succeeds, strict `tsc` shows 0 new errors (only pre-existing `TS6310` / `ReminderArea.tsx:155` / `appStore.ts:310`), manual smoke checklist passes across standalone, split, popup, minimized popup, `Alt+Tab`, `Ctrl+F`, `[` / `]`, video switch, fullscreen switch, and Back nav. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Initial scroll physics constants (`BASE_SPEED_PX_S = 460`, `MAX_SPEED_PX_S = 1750`, `HOLD_ACCEL_DELAY_MS = 140`, `HOLD_ACCEL_RAMP_MS = 660`, `RELEASE_DECAY_RATE = 18`, `TAP_MIN_STEP_PX = 105`, `PAGE_TWEEN_MS = 180`) feel natural across 60 Hz–144 Hz Windows monitors. | Architecture §1 | Low — all named constants live at top of `usePdfScrollController.ts` and can be tuned in seconds during user smoke testing. |
| A2 | On `VideoPlayer` switch to another video with no `initialLayout`, resetting `layoutMode` to `'none'` (rather than keeping split open with the next video's PDF) is the safest default. | Architecture §4 | Low — users who prefer keeping split open across playlist videos can toggle it back with `Ctrl+Shift+C`/`Ctrl+Shift+P` or request persistence later. |
| A3 | Keeping `Shift+ArrowUp`/`Shift+ArrowDown` scoped to `VideoPlayer` (not `VideoPopup` in `StandalonePdfViewer`) matches `POL-03` deferral. | Architecture §3 | Low — explicitly documented in `REQUIREMENTS.md` (`POL-03` v2). |
| A4 | Treating `volume` state (rather than `0`) as the base when raising volume from mute (`Shift+ArrowUp` while muted at `0.6` → `0.7` unmuted) matches user expectation. | Architecture §3 | Low — matches YouTube/VLC standard; if dragged to `0`, raises `0 → 0.1`. |

## Open Questions

None blocking planning. Minor optional confirmation for user during Phase 2 smoke test:
1. Tune `usePdfScrollController.ts` speed constants if tap step or hold top speed feels slightly too slow/fast on user's display refresh rate.
2. Confirm whether `VideoPlayer` video-switch (`N` / `P`) should reset `layoutMode` to `'none'` (recommended default above) or carry `'custom'`/`'popup'` forward when the next video also has a matching sibling PDF.

## Environment Availability

No new external tools, runtimes, or services are required by Phase 2. Verified existing workspace build/check tooling: Node.js + Vite (`npx vite build`) and TypeScript (`npx tsc --noEmit` exhibits known `TS6310` on `tsconfig.json:27` referencing `tsconfig.node.json`).

## Security Domain

`security_enforcement` is `true` in `.planning/config.json:45`.

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Single-user offline desktop app, no login. |
| V3 Session Management | no | No sessions or tokens. |
| V4 Access Control | no | No multi-user authorization boundaries. |
| V5 Input Validation | yes (light) | Validate/clamp numeric bounds on playback speed (`[0.5, 2.0]`), volume (`[0, 1]`), video seek (`[0, duration]`), and scroll offset (`[0, maxScrollTop]`). Guard `isEditableTarget` so untrusted keystrokes in form inputs never trigger player actions. |
| V6 Cryptography | no | Not used. |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Focus hijack / unintended destructive action via keyboard | Tampering / Repudiation | `isEditableTarget` guard, explicit modifier checks (never run bare shortcuts under `Ctrl`/`Meta`/`Alt`), `Escape` unwinds innermost layer instead of jumping straight out. |
| Stale closure writing progress to wrong video ID | Tampering (data corruption) | `useLatestRef(saveProgress)` in 5s interval + flush `saveProgress()` before `openVideo()` switch. |

## Sources

### Primary (HIGH confidence — verified directly in repository this session)
- `src/components/pdf/PdfCanvasViewer.tsx:16, 31, 58-74, 187-194, 248-253` — `OVERSCAN = 2`, `scrollBehavior: 'auto'`, `onScroll={syncVisibleRange}`, equality guard, doc reset effect.
- `src/components/PdfViewer.tsx:15, 85-115` — non-`forwardRef` wrapper, loading/error guard unmounting `PdfCanvasViewer`, `initialFitMode={layoutDir === 'col' ? 'page' : 'width'}`.
- `src/components/StandalonePdfViewer.tsx:20-22, 69-72, 88-101, 157, 222-238, 244-247, 254, 355` — `VideoPopup` unguarded `window` `keydown`, unclamped `skip`, missing `isFullscreen()` mount sync, unguarded `'f'`/`'F'`, `openVideo`/`openPdf` callers.
- `src/components/VideoPlayer.tsx:40-67, 88-124, 180-191, 205-213, 250-253, 280-283, 321-379, 381, 460, 483, 615, 625, 649-667, 674, 712, 798-803` — stale `saveIntervalRef`, premature `clearInterval`, un-reset state on video switch, `handleLoadedMetadata` missing `playbackRate`/`volume` sync, `.pdf-viewer-container` bailout, unguarded `'f'`/`Ctrl+F`, incomplete `useCallback` deps, `autoOpenPdfMode` missing `setIsPopupMinimized(false)`, Phase 1 popup label & `onMouseDown` fixes (`08118f4`), speed presets `[0.5..2]`, `reminderTitle` input.
- `src/stores/appStore.ts:71-78, 185-247, 307-312, 330-342` — blind `toggleFullscreen()`, `setView` duplicate push, `goBack` empty-history no-op, pre-existing `loadSettings` type mismatch at line `310`.
- `src/App.tsx:46-89` — `key={currentView}` single mounted view architecture.
- `electron/main.ts:638-650` (read-only) — `window:toggleFullscreen`, `window:isFullscreen`, `window:exitFullscreen` IPC handlers.
- `src/types/index.ts:22, 34-36, 105, 146-153` (read-only), `src/components/ReminderArea.tsx:14-20, 155`, `tsconfig.json:27`, `tsconfig.node.json:1-12` — pre-existing typecheck baseline verified (`TS6310` observed via `npx tsc --noEmit`).
- `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md`, `.planning/STATE.md`, `.planning/config.json`, `.planning/phases/01-offline-pdf-engine-virtualized-core/01-02-SUMMARY.md`, `.planning/research/ARCHITECTURE.md`, `.planning/research/PITFALLS.md`.

### Secondary (LOW confidence — `[ASSUMED]` tuning parameters)
- Scroll physics constants in `usePdfScrollController.ts` (standard UX starting defaults, isolated for easy tuning).

## Metadata

**Confidence breakdown:**
- Codebase findings & line numbers: **HIGH** (read directly from current post-`08118f4` files and confirmed via line-numbered dumps).
- Architecture & keyboard routing matrix: **HIGH** (exact conflict-free specification matching `KNAV-01..07` and Phase 4 `SRCH-05`).
- Scroll physics tuning constants: **MEDIUM** (mathematically sound dt-normalized subpixel hybrid model; exact numeric feel constants tagged `[ASSUMED]` for smoke-test tuning).

**Research date:** 2026-12-27
**Valid until:** 2027-01-26 (stable internal codebase)
