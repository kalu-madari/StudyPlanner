# Feature Research

**Domain:** Offline desktop study PDF viewer (`react-pdf` 9.2.1 / `pdfjs-dist` 4.10.38 inside Electron 33) replacing Chromium's built-in `<iframe src="file:///...">` PDF plugin across standalone, split-screen, and floating popup modes
**Researched:** 2026-12-27
**Confidence:** HIGH (grounded in direct codebase audit of `VideoPlayer.tsx`, `StandalonePdfViewer.tsx`, `PdfViewer.tsx`, `electron/main.ts`, installed `react-pdf`/`pdfjs-dist` internals, and PDF.js/SumatraPDF/Zotero UX norms)

## Feature Landscape

### Table Stakes (Users Expect These)

Features users assume exist when replacing Chromium's built-in PDF viewer. Missing any of these makes the replacement feel like a regression or fails the Core Value from `PROJECT.md`.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| **Offline `react-pdf` multi-page continuous vertical scroll renderer** | Shared core replacing `<iframe>` in both `PdfViewer.tsx` (split/popup) and `StandalonePdfViewer.tsx`; must work offline in Vite dev and packaged Windows NSIS build | MEDIUM | Bundle local `pdfjs-dist` worker via Vite (no CDN). Render pages in a scrollable column with gap, centered horizontally, matching existing `#323639` dark reading backdrop. Keep `PdfViewer.tsx` header (`onDragStart`, minimize, close) and `StandalonePdfViewer.tsx` top bar (`Back`, selectors, `VideoPopup`, fullscreen) intact. |
| **Focus-independent smooth `ArrowUp` / `ArrowDown` scrolling (tap + held acceleration)** | **Core Value** — users press Up/Down without clicking inside the PDF first, whether focus is on video, toolbar, or PDF pane | MEDIUM | Listen on `window`/`document` (not only the scroll div) whenever a PDF is **visible and mounted** (not minimized popup). Use a `requestAnimationFrame` velocity loop keyed by `keydown`/`keyup` + `blur` reset rather than relying on OS key repeat, delivering a crisp tap step (~60–90 px eased) and smooth ramp-up acceleration when held. Call `e.preventDefault()`. |
| **`PageUp` / `PageDown` / `Home` / `End` navigation** | Standard Windows document reading keys lost or trapped by focus outside the iframe | LOW | `PageUp`/`PageDown` scroll by ~90% of viewport height (overlap keeps reading context, matching PDF.js/browsers); `Home`/`End` jump to top of page 1 / bottom of last page. Guard against editable inputs and `Ctrl`/`Alt`/`Meta` modifiers. |
| **Split-view keyboard conflict resolution & modifier/input guards** | Currently `VideoPlayer.tsx:359-364` steals `ArrowUp`/`ArrowDown` for volume; `f` in both viewers lacks a `Ctrl` guard (breaking `Ctrl+F`!); `VideoPopup` has no input focus guard | MEDIUM | When a visible PDF is open: plain `ArrowUp`/`ArrowDown` scroll PDF, `Shift+ArrowUp`/`Shift+ArrowDown` adjust video volume (and unmute if rising above 0 when muted). When no PDF is open **or popup PDF is minimized**: plain `ArrowUp`/`ArrowDown` adjust video volume. Guard all single-key shortcuts (`Space`, `k`, `j`, `l`, `h`, `;`, `m`, `f`, `n`, `p`, arrows) when focus is inside `<input>`, `<textarea>`, `<select>`, or `contentEditable`, and add `!e.ctrlKey && !e.metaKey && !e.altKey` checks on single-key handlers. |
| **Text selection & copy (`TextLayer`)** | Users routinely copy definitions, code snippets, and formulas from lecture slides/textbooks; removing Chromium's iframe without a working text layer is an immediate regression | LOW–MEDIUM | Import `react-pdf/dist/Page/TextLayer.css` (verified checked by `TextLayer.js` via `--react-pdf-text-layer === 1`). Always zoom via `<Page scale={...} />`, never CSS `transform: scale(...)`. **Critical codebase catch:** `VideoPlayer.tsx:839` puts `select-none` on its root container — explicitly override with `user-select: text` on `.react-pdf__Page__textContent` (and `select-none` on canvas). Support `Ctrl+C` without interception. |
| **Zoom in/out (`+`/`-`/buttons/presets) + Fit Width / Fit Page modes** | Replaces Chromium's toolbar zoom and current `#view=Fit` / `#view=FitH` hash behavior (`PdfViewer.tsx:26-27`) | MEDIUM | Support Fit Width (`FitH` — default for `row` split, popup, and standalone) and Fit Page (`Fit` — default for `col` top/bottom split). Clamp manual zoom (e.g., 25%–400%), step cleanly (`0.1`–`0.25` or preset ladder: 50%, 75%, 100%, 125%, 150%, 200%, 300%, 400%), display current percentage, and bind `Ctrl+=`/`Ctrl++`, `Ctrl+-`, `Ctrl+0` (preventing Chromium's native full-window zoom because `electron/main.ts` keeps default menu accelerators). Use `ResizeObserver` on the scroll container so Fit modes recalculate live during split-divider drags, popup CSS `resize: 'both'` (`VideoPlayer.tsx:666`), and fullscreen toggles. |
| **Current page indicator & editable jump-to-page input (`3 / 42`)** | Essential orientation and instant jumping in long textbooks/slide decks (100+ pages) | LOW–MEDIUM | Track active page continuously on scroll via `IntersectionObserver` (viewport-center rootMargin or max-visible-area ratio) backed by scroll-offset check on `scroll`/fast jumps. Display editable input showing current page beside `/ N`; allow typing digits, committing on `Enter` (and optionally `blur`), clamping to `[1, numPages]`, reverting invalid/empty input on `Escape`/`blur`, and selecting all on focus. |
| **In-PDF text search (`Ctrl+F`) with async extraction, count, next/prev, highlight & layered `Escape`** | Replaces Chromium's `Ctrl+F` find bar; critical for studying long lecture PDFs | HIGH | Floating compact find bar docked **below** viewer header (avoiding Electron's 36 px `titleBarOverlay` in `electron/main.ts`). Async per-page `getTextContent()` extraction (cancellable on PDF switch/unmount, debounced ~150–250 ms). Shows `X of Y` (or `0 of 0` / `Searching…`), `Enter` = next match, `Shift+Enter` = previous match, wraps around, auto-scrolls match to comfortable viewport center (below header), highlights all matches with stronger active-match color, and closes cleanly on `Escape` **before** `VideoPlayer` closes the PDF pane or `StandalonePdfViewer` navigates back. |
| **PDF load/error/empty states & compact responsive toolbar** | Prevents blank `#323639` screens on corrupted/missing/password-protected files and keeps popup usable down to `minWidth: 300px` (`VideoPlayer.tsx:666`) | LOW | Show loading state until metadata arrives, readable error message if a local file fails/is missing, and handle zero-text (scanned image) PDFs gracefully during search (`No text found` / `0 of 0`). Wrap/compact toolbar controls at narrow widths (`300px` popup). |
| **Lazy/windowed page rendering for large PDFs** | `PROJECT.md` explicitly requires smooth scrolling alongside concurrent HTML5 video decoding on 100+ page textbooks/decks | MEDIUM | Rendering 200+ `<canvas>` + `TextLayer` nodes eagerly exhausts GPU/RAM and stutters video playback. Pre-reserve accurate page placeholder boxes from page 1 viewport (or per-page dimensions as resolved) and only mount full `<Page>` canvas/text layers within an overscan window (e.g., visible ± 2–3 pages) using `IntersectionObserver`. |

### Differentiators (Competitive Advantage)

Valuable polish aligned with Study Planner's offline study + side-by-side video workflow. Not required to ship the core milestone, cleanly additive once table stakes work.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| **Per-PDF remembered reading state (last page, zoom/fit mode)** | Students return to the same lecture PDF repeatedly alongside video resume playback (mirrors video `watched_seconds`!) | LOW | Easy to persist in renderer `localStorage` keyed by `fileEntry.id` / path (avoids touching `JsonDB` / `electron/main.ts` uncommitted changes). Restoring zoom + scroll position after `isPopupMinimized` restore is especially nice. |
| **`Ctrl` + Mouse Wheel zoom (cursor-anchored or center-anchored)** | Muscle memory from Chromium, SumatraPDF, and Zotero | LOW | Must call `e.preventDefault()` on `wheel` with `ctrlKey` (`passive: false`) so Chromium doesn't zoom the whole Electron app UI. Keep plain wheel native for smooth scrolling. |
| **Document Outline / Table of Contents drawer & clickable internal links** | Huge navigation boost for 100+ page textbooks and syllabi | MEDIUM | `pdfjs-dist` provides `pdf.getOutline()` and `react-pdf` supports `AnnotationLayer` (`AnnotationLayer.css`). Internal links jump smoothly inside the scroll container; external links must route via `shell.openExternal` (not navigate the Electron window!). |
| **Match-case / whole-word search toggles** | Helpful when searching code/math PDFs (`O` vs `o`, `in` vs `int`) | LOW | Tiny icon toggles inside the `Ctrl+F` find bar; minimal extra complexity once the search matcher exists. |
| **Cross-span & soft-hyphen normalized search matching** | Finds phrases split across PDF text spans/line breaks or hyphenated words (`re-\npresentation`) | MEDIUM | Requires unified per-page normalized string + offset-to-item mapping (or highlight rect overlay) instead of per-`textItem` regex alone. Great quality upgrade if naive `customTextRenderer` misses phrases on textbook PDFs. |
| **Two-page / continuous toggle or rotation (`R` / button)** | Useful for wide monitors reading landscape slides or sideways scanned notes | LOW–MEDIUM | `react-pdf` supports `rotate` prop (`0/90/180/270`). Defer spread/two-page view until requested. |
| **Subtle keyboard feedback HUD (volume % toast / fit mode flash)** | Because `Shift+ArrowUp`/`Shift+ArrowDown` adjusts volume with controls auto-hidden (`VideoPlayer.tsx`), a brief corner badge confirms the action worked | LOW | Especially helpful when transitioning muscle memory from plain arrows to `Shift+Arrow`. |

### Anti-Features (Commonly Requested, Often Problematic)

Deliberately do **not** build these in this milestone.

| Anti-Feature | Why Requested | Why Problematic | Alternative |
|--------------|---------------|-----------------|-------------|
| **PDF annotations, highlights, drawing, or editing/exporting** | Zotero/Edge have ink & highlight tools | Explicitly out of scope in `PROJECT.md`; adds persistent annotation storage, coordinate serialization across zoom/rotation, undo/redo, and risks touching `JsonDB` | Read-only crisp text selection + copy; keep study reminders/notes in existing `ReminderArea` / completion modal workflow. |
| **Remote/CDN `pdfjs-dist` worker, cMaps, or standard fonts** | Default tutorials copy `//unpkg.com/pdfjs-dist/...` | Breaks offline-first desktop promise and fails on air-gapped/offline Windows NSIS installs | Bundle worker locally via Vite (`?url` import or `vite-plugin-static-copy` into `dist/`) and verify in packaged `release/` build with network off. |
| **CSS `transform: scale(...)` zooming** | Looks faster to implement than re-rendering canvas | Blurs text when zoomed in, desynchronizes `TextLayer` selection boxes from visual glyphs, and breaks scroll container width/height geometry | Always pass `scale` prop to `<Page>` (debouncing rapid slider/wheel steps if needed for smooth FPS). |
| **Native browser `window.find()` or Electron `webContents.findInPage()`** | Seems to avoid building custom search UI | Fails on virtualized/unrendered pages (returns wrong match counts for pages not in DOM!), breaks custom dark UI styling, offers no reliable `X of Y` badge inside the viewer pane, and searches video titles/UI chrome too | Async `pdf.getPage(n).getTextContent()` index + custom compact find bar scoped strictly to the active PDF. |
| **Eagerly mounting all `<Page>` canvases at once** | Simpler React code (`Array.from({ length: numPages })`) | Catastrophic memory/CPU spike on 100–500 page textbooks; drops frames in concurrent HTML5 `<video>` playback | Virtualize/window rendered `<Page>` nodes with placeholder dimensions + overscan buffer. |
| **Replacing native scroll with `behavior: 'smooth'` per `keydown` event** | Sounds like an easy one-liner | Calling `scrollBy({ top: 60, behavior: 'smooth' })` on repeated `keydown` events cancels/restarts browser animations unpredictably, producing sluggish stuttering and broken hold acceleration | Use a `requestAnimationFrame` delta-time velocity controller updating `scrollTop` directly (resynced from `container.scrollTop` each frame to coexist with mouse wheel/scrollbar). |
| **Unconditionally returning `if (closest('.pdf-viewer-container')) return` in `VideoPlayer.tsx`** | Existing guard (`VideoPlayer.tsx:342`) kept to "isolate PDF" | Breaks focus-independent behavior in reverse: after selecting a word or clicking zoom/next-match in PDF, video shortcuts (`Space`/`k`, `j`/`l`, `Shift+ArrowUp`/`Shift+ArrowDown`, `m`, `Escape`) silently die until clicking the video again | Replace blanket container guard with **semantic focus + state routing**: ignore single-key shortcuts only in editable inputs/controls, and handle `ArrowUp`/`ArrowDown` vs `Shift+ArrowUp`/`Shift+ArrowDown` consistently anywhere. |
| **Page-flip / slideshow-only mode replacing continuous vertical scroll** | Some presentation viewers jump one full slide per arrow tap | Violates `PROJECT.md` Core Value ("smooth continuous vertical scrolling on `ArrowUp`/`ArrowDown`") and harms tall textbooks zoomed to Fit Width | Default to continuous vertical scroll; `PageUp`/`PageDown` and editable page jump cover discrete jumps. |
| **Touching `JsonDB` / `electron/main.ts` / `Settings.tsx` for PDF settings** | Tempting to store last page or default zoom in `settings.json` / DB | Uncommitted Factory Reset edits already exist in `electron/main.ts`, `preload.ts`, `src/types/index.ts`, `Settings.tsx` (`PROJECT.md` repo hygiene constraint) | Keep UI state in renderer-only React state / optional `localStorage` without modifying main-process files. |

---

## Detailed UX Specifications & Edge Cases (6 Core Areas)

### 1. Focus-Independent Smooth Vertical Scrolling (`ArrowUp`/`ArrowDown`, `PageUp`/`PageDown`, `Home`/`End`)

- **Tap vs. Hold physics (`requestAnimationFrame`):**
  - On initial non-repeat `keydown` (`!e.repeat`): apply an immediate small eased nudge or seed initial velocity (`~280–400 px/s` equivalent or `60–80 px` single tap displacement) so a quick tap feels snappy and legible (~2–3 lines of text at Fit Width) without jumping past a line.
  - While key remains held (track `heldKeys` set via `keydown`/`keyup`, **ignoring OS `e.repeat` timing**): smoothly accelerate velocity (`deltaTime`-scaled so 60 Hz and 144 Hz monitors feel identical!) from base reading speed (~`300–450 px/s`) up to a comfortable capped cruise speed (~`1100–1600 px/s` over ~`0.45–0.7s`).
  - On `keyup`: decay velocity with short friction (~`80–120 ms` stop) for tactile smoothness without drifting past the target paragraph.
- **Required safety & coexistence edge cases:**
  - **Stuck-key prevention:** Clear `heldKeys` and stop the RAF loop on `window` `blur`, `document` `visibilitychange` (hidden), PDF unmount, popup minimize, or when focus enters a text input.
  - **Mouse/trackpad coexistence:** Read `container.scrollTop` at the start of every RAF tick (do not cache an independent float that overwrites manual wheel/scrollbar drags). Keep a sub-pixel remainder accumulator (`fractionalScrollY`) only while actively scrolling via keyboard so low velocities at high refresh rates don't stall on integer `scrollTop` truncation!
  - **Scroll boundaries:** When `scrollTop === 0` (top) or `scrollTop + clientHeight >= scrollHeight - 1` (bottom), zero velocity and stop RAF loop instead of burning CPU.
  - **Ignore `Shift`/`Ctrl`/`Alt`/`Meta` combos:** `Shift+ArrowUp`/`Shift+ArrowDown` must NOT scroll the PDF (reserved for video volume); `Ctrl+ArrowUp`/`Ctrl+ArrowDown` pass through untouched.
  - **`PageUp` / `PageDown`:** Scroll by `Math.max(container.clientHeight * 0.88, 120)` keeping ~12% reading overlap. Use short eased scroll or instant jump if tapped rapidly.
  - **`Home` / `End`:** Jump cleanly to `scrollTop = 0` / `scrollTop = scrollHeight` (cancelling any active RAF arrow momentum). Wait: when `<input>` (search or page jump) is focused, `Home`/`End` must move the text caret normally, NOT jump the PDF!
  - **Opposite keys pressed simultaneously:** Pressing both `ArrowUp` and `ArrowDown` cancels net velocity to `0`.
  - **Event prevention:** Always call `e.preventDefault()` when handling arrow/`PageUp`/`PageDown`/`Home`/`End` keys so focused scrollable ancestors or buttons never double-scroll.
  - **Focused `<button>` / `<select>` nuance:** If a toolbar button was just clicked (`zoom +`, `Next match`), `Space`/`Enter` clicks that button natively — keep `document.activeElement` check sensible: do **not** let clicking a zoom button permanently trap `ArrowUp`/`ArrowDown` away from scrolling (call `e.preventDefault()` on arrows even when a `<button>` is focused; blur icon buttons on click or ignore arrows only on `<input type="text|number|search">`, `<textarea>`, `<select>`, `[contenteditable="true"]`, and `<input type="range">` volume slider!).
  - **Edge case — `<input type="range">` (VideoPlayer volume slider):** If the user focused the volume slider, plain `ArrowUp`/`ArrowDown` natively steps the range input — guard against hijacking range inputs too.

### 2. Split-View Video / PDF Keyboard Conflict Rules

- **Single mental model:** "Is a PDF currently **visible** on screen?"
  - **Yes** (Standalone PDF, Split `custom` PDF open, or `popup` PDF open and **not** minimized):
    - `ArrowUp` / `ArrowDown` → scroll PDF smoothly.
    - `Shift+ArrowUp` / `Shift+ArrowDown` → adjust video volume ±5% or ±10% (use functional state update or read `videoRef.current.volume` to avoid stale closures — existing `VideoPlayer.tsx:372` has incomplete `useCallback` deps!). Also if `isMuted && delta > 0`, unmute (`video.muted = false; setIsMuted(false)`). Wait: **edge case** — `VideoPopup` inside `StandalonePdfViewer.tsx:88-99` currently has NO volume shortcuts; add `Shift+ArrowUp`/`Shift+ArrowDown` support to `VideoPopup` too (or explicitly note as P2 polish) so behavior stays consistent across split and popup!
  - **No** (Video-only mode `layoutMode === 'none'`, OR `layoutMode === 'popup' && isPopupMinimized === true`):
    - `ArrowUp` / `ArrowDown` → adjust video volume (preserves existing muscle memory).
- **Input focus guard (shared helper `isEditableTarget(target)`):**
  - Return `true` for `HTMLInputElement` (except `checkbox`/`button`? safe to include `text`, `search`, `number`, `range`, etc.), `HTMLTextAreaElement`, `HTMLSelectElement`, or `el.isContentEditable` / `el.closest('[contenteditable="true"]')`.
  - **Exception for `Ctrl+F`:** Pressing `Ctrl+F` works even from inside an input (re-focuses and selects all text in the search input — standard browser/VS Code UX).
  - **Exception for `Escape`:** Pressing `Escape` inside the search input or page-jump input MUST be handled (closes search / cancels page edit & blurs back to viewer), NOT ignored by the input guard and NOT bubbled to `closePdf()` / `setLayoutMode('none')`.
- **Modifier guard fix (critical existing bugs):**
  - `VideoPlayer.tsx:366` and `StandalonePdfViewer.tsx:194` currently match `case 'f':` with **zero** modifier guard — pressing `Ctrl+F` toggles fullscreen! Fix by checking `if (e.ctrlKey || e.metaKey || e.altKey)` before single-key branches (`f`, `m`, `j`, `k`, `l`, `h`, `;`, `n`, `p`, `Space`).
  - `VideoPopup` (`StandalonePdfViewer.tsx:88-99`) already checks modifiers, but lacks `isEditableTarget(e.target)` — typing `"lecture"`, `"hello"`, `"skill"`, `"jump"`, or spaces in the PDF search box currently triggers `l`, `h`, `k`, `j`, `;`, and `Space` video seeks/pause! Adding `isEditableTarget(e.target)` fixes this cleanly.
- **Horizontal arrows (`ArrowLeft`/`ArrowRight`) when PDF is zoomed wider than pane:**
  - In `VideoPlayer`, `ArrowLeft`/`ArrowRight` currently skip video ±10 s. Keep that default when no horizontal overflow exists (or keep `j`/`l` + `ArrowLeft`/`ArrowRight` for video skip always so shortcuts don't unpredictably change meaning while zooming!). Note `Shift+ArrowLeft`/`Shift+ArrowRight` or scrollbar covers rare horizontal panning.

### 3. Text Selection & Copy (`TextLayer`) Inside Scaled / Zoomed PDF Pages

- **Required styling & rendering contracts:**
  - Import `react-pdf/dist/Page/TextLayer.css` once globally or in the shared PDF viewer component (verified: `node_modules/react-pdf/dist/esm/Page/TextLayer.js` warns if `--react-pdf-text-layer` CSS variable is missing).
  - Pass `renderTextLayer={true}` and compute scale via `<Page scale={effectiveScale} />` — **never** CSS `transform: scale(...)`.
  - **Mandatory `VideoPlayer.tsx:839` override:** `VideoPlayer` root renders `className="... select-none ..."`. CSS must explicitly set:
    ```css
    .react-pdf__Page__canvas { user-select: none; -webkit-user-select: none; }
    .react-pdf__Page__textContent { user-select: text; -webkit-user-select: text; }
    .react-pdf__Page__textContent span { user-select: text; -webkit-user-select: text; }
    ```
  - **Popup drag vs text selection:** `PdfViewer.tsx:41` only attaches `onMouseDown={onDragStart}` and `select-none` to the 40 px header bar, so dragging across PDF text in popup mode selects text instead of moving the window. Keep this boundary strict.
  - **Global drag overlay (`VideoPlayer.tsx:842`):** Only active while dragging the divider or popup header (`isGlobalDragging`), so normal selection is unaffected.
- **Edge cases:**
  - **Multi-page / fast drag selection:** `TextLayer.js` toggles `.selecting` class on `mousedown`/`mouseup` over the layer to improve end-of-content selection. If user releases mouse outside the PDF pane, browser may leave selection active — normal native behavior, harmless.
  - **Rotated/landscape slides mixed with portrait pages:** Use each page's own intrinsic width/height (`page.getViewport({ scale: 1 })`) when computing Fit Width / Fit Page so text layer matches canvas dimensions per page.
  - **High-DPI scaling on Windows (125% / 150% display scaling):** Let `react-pdf` use `window.devicePixelRatio` cleanly so canvas text stays crisp without drifting relative to DOM text spans.
  - **Copy shortcut (`Ctrl+C`) vs `Ctrl+Shift+C`:** `VideoPlayer.tsx:355-357` binds `Ctrl+Shift+C` to `autoOpenPdfMode('custom')`. Plain `Ctrl+C` (without `Shift`) must remain untouched so copying selected PDF text always works! (Check `e.shiftKey` explicitly; already guarded in `VideoPlayer`, keep it.)

### 4. Zoom In/Out & Fit Width / Fit Page Responsive to Pane Resizing

- **Modes (replace `#view=Fit` / `#view=FitH` from `PdfViewer.tsx:26-27`):**
  - `'fit-width'` (`FitH`): scales reference page width (usually widest page or page 1 width, minus horizontal padding e.g. `32px` total or `16px` in compact `300px` popup) to fill container width. **Default** for `layoutDir === 'row'`, popup view, and `StandalonePdfViewer`.
  - `'fit-page'` (`Fit`): scales `Math.min(availableWidth / pageW, availableHeight / pageH)` minus padding so a full page fits without clipping. **Default** for `layoutDir === 'col'` (top/bottom split, matching `PdfViewer.tsx:26`).
  - `'custom'` (manual numeric scale): clicking `+`/`-`, choosing a preset, or pressing `Ctrl+=`/`Ctrl+-` exits Fit mode into numeric `scale`. Pressing `Ctrl+0` resets to Fit Width (or active layout default — clearer than 100% physical pt on varied monitors, or provide explicit `100%` preset in dropdown).
- **Important transition rule:**
  - When clicking `+` while in `fit-width` (say currently computed at `1.34`), step from the **actual rendered effective scale** (`1.34 → 1.45` or `1.50` preset), NOT from a stale default `1.0` (which would jump *backward*!).
  - Switching `layoutDir` (`row` ↔ `col` via split direction toggle in `VideoPlayer.tsx`) re-evaluates Fit mode only if the user hasn't manually overridden zoom — or cleanly maps `col → fit-page`, `row → fit-width` when still in auto-fit mode.
- **Responsive resizing (`ResizeObserver`):**
  - Attach `ResizeObserver` to the PDF **scroll container** (not `window`, because split divider drags and popup CSS `resize: 'both'` change pane dimensions without firing `window.resize`!).
  - Debounce/throttle resize updates via `requestAnimationFrame` (~50–100 ms debounce during continuous divider drags so canvas doesn't re-rasterize 60 times/sec while dragging — optionally apply lightweight visual placeholder width scaling during drag, then snap crisp canvas render on settle!).
  - **Edge case — scrollbar width oscillation:** Switching between Fit Width and slightly overflowing vertically can appear/disappear a vertical scrollbar (6 px custom scrollbar in `src/index.css`), changing `clientWidth` by 6 px and causing infinite resize flicker! Use `scrollbar-gutter: stable` on the scroll container (or subtract constant gutter / reserve 6–8 px padding) to prevent flicker.
  - **Compact `300px` popup toolbar:** At `< 460px` container width, show compact `-` `125%` `+` `Fit` + search icon + `3/42` without overflowing horizontally or clipping close/minimize buttons.
- **Shortcuts:**
  - `Ctrl+=` / `Ctrl++` (also handle `e.code === 'NumpadAdd'` with `Ctrl`): Zoom in (`e.preventDefault()` overrides Electron's default window zoom!).
  - `Ctrl+-` (`NumpadSubtract` with `Ctrl`): Zoom out (`e.preventDefault()`).
  - `Ctrl+0` (`Numpad0` with `Ctrl`): Reset to Fit Width (or layout default fit mode; `e.preventDefault()`).
  - Avoid bare `+`/`-` without `Ctrl`? Better: bare `+`/`-` can work outside inputs too (if user expects `PROJECT.md`'s `+`/`-`), **provided** `isEditableTarget(e.target)` guards against typing hyphens/plus signs in the search box (`C++`, `well-being`)! Confirming: support BOTH `Ctrl+=`/`Ctrl+-` (always prevented) AND bare `+`/`=`/`-` when not in an editable input (or check if conflict-free — zero conflicts in `VideoPlayer`/`StandalonePdfViewer`!).

### 5. Current Page Tracking on Scroll & Editable Jump-to-Page Input (`3 / 42`)

- **Tracking active page on scroll:**
  - Preferred: **`IntersectionObserver`** rooted at the scroll container with a narrow center trigger band (`rootMargin: '-45% 0px -45% 0px'`, `threshold: 0`) OR computing which mounted page covers the viewport vertical midline (`container.scrollTop + container.clientHeight * 0.4`).
  - Why combine or verify with scroll-offset math: as noted in Zotero/PDF.js discussions, async `IntersectionObserver` callbacks can miss or lag behind rapid `Home`/`End`/scrollbar-thumb jumps or fast RAF arrow-key flings. Using a lightweight `requestAnimationFrame`-throttled scroll handler comparing page wrapper `offsetTop` against the viewport center line (biased slightly above center, ~35–40% down, so the page whose top enters the upper half becomes active immediately) is rock-solid, zero-flicker, and works even when Fit Page shows 2 partial pages!
  - Special cases:
    - At `scrollTop <= 2`: always report page `1`.
    - At bottom (`scrollTop + clientHeight >= scrollHeight - 2`): always report `numPages` (prevents short final pages from staying stuck on `N - 1`!).
    - Programmatic jump suppression: while jumping to page `k` via input or search match, temporarily lock/set `currentPage = k` until scroll settles so it doesn't flash intermediate page numbers.
- **Editable jump-to-page input (`[ 3 ] / 42`):**
  - Keep a separate local draft string `inputValue` synced to `currentPage` **only when the input is not focused**, so typing doesn't fight background scroll updates.
  - On focus: select all text (`e.target.select()`) so users can immediately type `15` + `Enter` without manually backspacing `3`.
  - Allow digits only (or strip non-digits on commit), `inputMode="numeric"`.
  - On `Enter`: parse integer, clamp to `[1, numPages]`, scroll target page wrapper's top to the top of the scroll container (plus small padding), update `currentPage`, blur input so arrow keys immediately resume scrolling!
  - On `Escape`: revert `inputValue` to `String(currentPage)`, blur input, and **stopPropagation** so `Escape` does NOT close the search bar, PDF pane, or viewer!
  - On `blur`: revert invalid/empty input to `String(currentPage)` (safer than surprising jump on accidental click-away; or commit valid integer if changed — committing only on `Enter` and reverting on `blur` matches standard PDF viewers like Chromium/Acrobat/SumatraPDF).
  - Resize input width dynamically (`ch` units based on `String(numPages).length`) so `128 / 450` never truncates digits.

### 6. In-PDF Text Search (`Ctrl+F`)

- **Trigger & placement:**
  - `Ctrl+F` (and toolbar magnifying-glass button) opens the compact find bar anchored inside the PDF pane top-right, **below** the 40 px header / top bar (never overlapping `titleBarOverlay` window controls in `electron/main.ts` or video controls).
  - Pressing `Ctrl+F` when already open focuses the input and selects existing query text (and if the user has text selected in the PDF when pressing `Ctrl+F`, pre-filling the query with `window.getSelection()?.toString().trim()` is a tiny high-value polish!).
- **Async text extraction & cancellation:**
  - Lazily build a per-page text cache (`Map<number, { items, normalized, ... }>`) using `pdf.getPage(pageNum).getTextContent()` once the user opens search or starts typing (do not waste CPU indexing huge PDFs that the user never searches!).
  - Cancel/abort stale extraction loops using a generation counter or `cancelled` flag when switching PDFs, closing the PDF pane, or unmounting.
  - Debounce matching on keystroke (~150–200 ms) so typing a long word in a 300-page textbook stays responsive.
  - Process pages sequentially or in small yielded batches (`await` / `setTimeout(0)` every few pages) so UI scrolling and video playback never freeze during indexing; progressively update the match count as pages finish (`Searching… 4 of 12` → `4 of 12`).
- **Match count, wrap-around, and navigation:**
  - Case-insensitive literal substring search (always escape regex metacharacters like `(`, `)`, `.`, `+`, `[`, `?` so searching `f(x)` or `C++` never crashes!).
  - Show `X of Y` (`1`-indexed); show `0 of 0` or `No matches` when query is non-empty and finished with zero hits; blank/muted state when query is empty.
  - Disable next/prev buttons when `matches.length === 0`.
  - `Enter` advances to next match (wraps `Y of Y` → `1 of Y`); `Shift+Enter` goes to previous match (wraps `1 of Y` → `Y of Y`).
  - Auto-jump to the **first match at or after the current page** when a new query finishes (feels natural when reading page 40 of a 100-page textbook instead of violently ripping you back to page 1!).
- **Highlighting & `customTextRenderer` pitfalls (verified in `node_modules/react-pdf/dist/esm/Page/TextLayer.js`):**
  - `TextLayer.js:146-148` injects `customTextRenderer`'s return value via **`child.innerHTML = content`**, which means:
    1. **HTML escaping is mandatory!** Unescaped `<`, `>`, `&` in math/code PDFs (e.g., `x < y && z > 0`, `Array<T>`) will corrupt the DOM span or trigger markup injection if not escaped before wrapping matches in `<mark>...</mark>`.
    2. **Return type is `string`**, NOT JSX (`ReactNode`) — confirmed in `node_modules/react-pdf/dist/esm/shared/types.d.ts`.
    3. **Cross-span limitation:** `customTextRenderer` runs per `TextItem`; if PDF.js splits `"Neural Network"` across two spans, naive per-item highlighting misses it. Mitigation: for v1, document clearly whether using per-item matching (LOW–MEDIUM) OR building unified normalized text per page + match-offset-to-item mapping (MEDIUM — strongly recommended if textbook/slide PDFs split styled words/bold tokens or wrap lines!).
    4. **Active match differentiation:** Highlight all matches softly (e.g., translucent amber/yellow) and the **active** match prominently (e.g., solid orange `#ff9800` with subtle outline) so eyes lock onto it instantly.
    5. **Virtualization coordination:** If the active match is on an unmounted page (e.g., jumping from match 2 on page 4 to match 3 on page 87), first scroll the page placeholder into view, wait for that page's `TextLayer` to mount and render (`onRenderTextLayerSuccess` or `MutationObserver`/RAF check), and **then** scroll the exact `<mark data-active="true">` element into vertical center of the scroll container (accounting for container header offset via manual `scrollTop` math, not naive `scrollIntoView` which can scroll outer Electron containers!).
- **Layered `Escape` dismissal order (strict priority stack):**
  1. Page-jump `<input>` focused → cancel edit, revert value, blur input, stop propagation.
  2. PDF Find bar open (whether input is focused OR user clicked back on PDF after searching!) → close find bar, clear highlights, return focus safely, stop propagation.
  3. Open dropdown menus in `StandalonePdfViewer` (`showLayoutMenu`, `showVideoSelector`, `showPdfSelector`) or `VideoPlayer` (`showSpeedMenu`, `showPdfSelector`, `showLayoutMenu`, `showVideoSelector`) → close dropdown, stop propagation.
  4. `VideoPlayer` with visible PDF (`layoutMode !== 'none'`) → close PDF pane (`setLayoutMode('none')`).
  5. `VideoPlayer` without PDF → `handleBack()` (with completion modal check).
  6. `StandalonePdfViewer` → `closePdf()`.
  - **Note on clearing search on `Escape` vs keeping query:** Closing the bar should immediately clear visual highlights so yellow marks don't pollute reading; optionally remember `lastQuery` for quick re-open on `Ctrl+F` (selected for instant overwrite).

---

## Feature Dependencies

```
[Offline pdfjs Worker & Shared PdfDocument Core]
    ├──requires──> [Vite local worker bundling (no CDN)]
    └──enables───> [Virtualized Multi-Page Scroll Container]
                       ├──requires──> [Page Dimension Placeholder Sizing]
                       ├──enables───> [Focus-Independent RAF Arrow Scrolling + PgUp/PgDn/Home/End]
                       │                  └──requires──> [Split-View Keyboard Router & Input/Modifier Guards]
                       ├──enables───> [TextLayer Selection & Copy (with select-text override)]
                       ├──enables───> [Zoom (+/-/presets) & Fit Width/Page]
                       │                  └──requires──> [ResizeObserver on Scroll Container]
                       ├──enables───> [Current Page Tracker & Jump-to-Page Input]
                       │                  └──requires──> [Stable Page Element Refs / Heights]
                       └──enables───> [In-PDF Ctrl+F Search & Highlight Overlay]
                                          ├──requires──> [Async getTextContent() Index + Cancellation]
                                          ├──requires──> [TextLayer + HTML-Escaped Highlight Renderer]
                                          ├──requires──> [Jump-to-Page / Scroll-to-Unmounted-Page Hook]
                                          └──requires──> [Layered Escape Dismissal & Modifier Guard on 'f']

[Per-PDF Reading State Persistence] ──enhances──> [Zoom/Fit + Current Page Tracker]
[Ctrl+Wheel Zoom]                   ──enhances──> [Zoom (+/-/presets)]
[Cross-Span Normalized Search]      ──enhances──> [In-PDF Ctrl+F Search]
[Outline / TOC & Annotation Links]  ──enhances──> [Jump-to-Page]

CONFLICTS:
[VideoPlayer plain ArrowUp/ArrowDown volume] ──conflicts──> [Focus-Independent PDF Arrow Scrolling]
[VideoPlayer/StandalonePdfViewer bare 'f']   ──conflicts──> [Ctrl+F Find Bar & typing 'f' in Search]
[VideoPopup window keydown (no input guard)] ──conflicts──> [Typing j/k/l/h/;/Space in Search]
[VideoPlayer/StandalonePdfViewer Escape]     ──conflicts──> [Closing Ctrl+F Find Bar / Cancelling Page Jump]
[VideoPlayer root select-none]               ──conflicts──> [PDF TextLayer Selection & Copy]
[Electron default View Zoom accelerators]    ──conflicts──> [Ctrl+= / Ctrl+- / Ctrl+0 PDF Zoom]
[Blanket .pdf-viewer-container guard]        ──conflicts──> [Unified Split-View Shortcut Routing]
```

### Dependency Notes

- **Everything depends on the shared offline `PdfDocument` core + virtualized scroll container:** Build both `PdfViewer.tsx` (split/popup) and `StandalonePdfViewer.tsx` on top of one shared core component (e.g., `SharedPdfViewer` / `PdfCanvasView`) so arrow scrolling, `Ctrl+F`, zoom, and page tracking never diverge.
- **Layered `Escape` and modifier/input guards MUST ship alongside `Ctrl+F`:** Shipping `Ctrl+F` before fixing the missing `e.ctrlKey` guard on `f` (`VideoPlayer.tsx:366`, `StandalonePdfViewer.tsx:194`) causes `Ctrl+F` to toggle fullscreen instead of searching; shipping before `Escape` priority causes closing search to kick the user out of the PDF/video.
- **Virtualization and `Ctrl+F` scroll-to-match are coupled:** If match #9 is on page 87 and page 87 is virtualized out, `scrollIntoView` fails unless search scrolls the placeholder into view, mounts page 87's `TextLayer`, and then centers the active `<mark>`.
- **Zoom/Fit interacts with page tracking and scroll restoration:** Changing scale alters every page's pixel height; anchor the viewport center (keep the same page & relative page progress in view) when zooming so the user doesn't lose their spot!
- **`VideoPlayer.tsx` `useCallback` deps bug (`VideoPlayer.tsx:372`):** Fix stale closures in `handleKeyDown` while updating arrow/volume/escape routing so `Shift+ArrowUp`/`Shift+ArrowDown` volume and `Escape` always read fresh state.

---

## Keyboard Shortcut & Focus Conflict Matrix

Legend: **PDF Active** = Standalone PDF open, OR `VideoPlayer` split `custom` PDF open, OR `VideoPlayer` `popup` PDF open and **not** minimized. **Input Focused** = `<input>` (search/page-jump/volume range), `<textarea>`, `<select>`, or `contentEditable`.

| Key / Combo | Video-Only (`none` or Popup Minimized) | Video + PDF Active (Split/Popup) | Standalone PDF Only | Standalone PDF + `VideoPopup` | Input Focused (Search / Page Jump) | Conflict / Fix Required |
|-------------|----------------------------------------|----------------------------------|---------------------|-------------------------------|------------------------------------|-------------------------|
| `ArrowUp` / `ArrowDown` | Volume ±10% (or ±5%) | **Scroll PDF smoothly** (tap + RAF hold) | **Scroll PDF smoothly** (tap + RAF hold) | **Scroll PDF smoothly** (tap + RAF hold) | Caret / number nav (pass through) | **CONFLICT** (`VideoPlayer.tsx:359-364`): must check PDF visibility & `e.preventDefault()`; ignore when `Shift`/`Ctrl`/`Alt`/`Meta` pressed or popup minimized. |
| `Shift+ArrowUp` / `Shift+ArrowDown` | Volume ±10% (safe fallback) | **Video volume ±10%** (unmute on up) | No-op | **VideoPopup volume ±10%** (recommended) | Text selection / native | **NEW**: replaces plain arrows when PDF active; `VideoPopup` currently has no volume shortcut — add for parity. |
| `PageUp` / `PageDown` | No-op | Scroll PDF ±88% viewport | Scroll PDF ±88% viewport | Scroll PDF ±88% viewport | Native / pass through | Call `e.preventDefault()` when PDF active; avoid firing on inputs. |
| `Home` / `End` | No-op | Jump PDF page 1 / last | Jump PDF page 1 / last | Jump PDF page 1 / last | Move input caret! | **MUST** guard `isEditableTarget(e.target)` so `Home`/`End` work normally while editing search or page number. |
| `Ctrl+F` | No-op (`e.preventDefault()`) | Open/focus PDF Find bar | Open/focus PDF Find bar | Open/focus PDF Find bar | Re-focus & select search input | **CRITICAL BUG** (`VideoPlayer.tsx:366`, `StandalonePdfViewer.tsx:194`): `f` lacks `!e.ctrlKey` guard — currently toggles fullscreen! |
| `Enter` / `Shift+Enter` | No-op | Next/prev match (if Find bar open) | Next/prev match (if Find bar open) | Next/prev match (if Find bar open) | Search input: next/prev match; Page input: commit jump | Only intercept when Find bar or page input is active (do not hijack focused buttons). |
| `Escape` | Exit video (or completion modal) | 1) Cancel page edit 2) Close Find bar 3) Close menu 4) Close PDF pane | 1) Cancel page edit 2) Close Find bar 3) Close menu 4) `closePdf()` | Same stack (optional: close popup video before `closePdf()` if focused) | Revert & blur input; close Find bar if search input | **CRITICAL CONFLICT**: `VideoPlayer.tsx:367` & `StandalonePdfViewer.tsx:197` must respect Find bar / input / dropdown priority stack! |
| `f` / `F` (bare) | Toggle fullscreen | Toggle fullscreen (outside inputs) | Toggle fullscreen (outside inputs) | Toggle fullscreen (outside inputs) | Type `'f'` | **CRITICAL BUG**: must add `!e.ctrlKey && !e.metaKey && !e.altKey` AND `isEditableTarget` guard. |
| `Space` / `k` | Play/Pause video | Play/Pause video (unless button/input focused) | No-op | Play/Pause `VideoPopup` (outside inputs!) | Type space / `'k'` | **BUG** (`StandalonePdfViewer.tsx:88-99`): `VideoPopup` hijacks `Space`/`k` while typing in search! **Also** decide whether `Space` scrolls PDF in Standalone (no `VideoPopup`) or is left unused. |
| `j` / `l` / `h` / `;` | Seek -10/+10/-30/+30 s | Seek -10/+10/-30/+30 s (outside inputs) | No-op | Seek `VideoPopup` (outside inputs!) | Type letter | **BUG**: `VideoPopup` lacks input focus guard! Add `isEditableTarget` check. |
| `ArrowLeft` / `ArrowRight` | Seek ±10 s | Seek ±10 s (keep video muscle memory) | Horizontal scroll if zoomed wider than pane | No-op / horizontal scroll if overflowing | Move text caret | Guard `isEditableTarget`; keep `ArrowLeft`/`ArrowRight` bound to video seek in `VideoPlayer` to prevent erratic behavior when zooming. |
| `m` / `n` / `p` (bare) | Mute / Next / Prev video | Mute / Next / Prev video (outside inputs) | No-op | No-op (unless added) | Type letter | Guard `!e.ctrlKey && !e.metaKey && !e.altKey` AND `isEditableTarget` (preserve `Ctrl+P`, `Ctrl+Shift+P`). |
| `Ctrl+=` / `Ctrl++` / `Ctrl+-` / `Ctrl+0` | Prevent or allow | Zoom PDF in/out/fit (`e.preventDefault()`) | Zoom PDF in/out/fit (`e.preventDefault()`) | Zoom PDF in/out/fit (`e.preventDefault()`) | Zoom PDF (`e.preventDefault()`) | **CONFLICT**: Electron default menu binds these to full-window Chromium zoom; call `e.preventDefault()` on `keydown` when PDF active. |
| `+` / `=` / `-` (bare) | No-op | Optional PDF zoom in/out (outside inputs) | Optional PDF zoom in/out (outside inputs) | Optional PDF zoom in/out (outside inputs) | Type `'+'`/`'-'` | Safe outside inputs (zero conflict in `VideoPlayer`/`StandalonePdfViewer`), **must** guard `isEditableTarget` so users can search `C++` or `well-being`. |
| `Ctrl+C` | Default copy | Default copy selected PDF text | Default copy selected PDF text | Default copy selected PDF text | Copy input text | Ensure `VideoPlayer.tsx:355-357` `Ctrl+Shift+C` checks `e.shiftKey` (it does) and never blocks plain `Ctrl+C`. |
| `Ctrl+P` / `Ctrl+Shift+P` / `Ctrl+Shift+C` | Open PDF menu / popup / split | Existing behavior | Existing / no-op | Existing / no-op | Existing (or suppress print dialog) | Keep `VideoPlayer` PDF layout shortcuts intact. |

---

## MVP Definition

### Launch With (v1 — This Milestone)

Minimum required to replace Chromium's `<iframe>` with zero regressions and satisfy every Active item in `PROJECT.md`:

- [ ] Shared offline `react-pdf` / `pdfjs-dist` renderer bundled with local worker (zero CDN), replacing `<iframe>` in both `PdfViewer.tsx` and `StandalonePdfViewer.tsx`
- [ ] Virtualized/windowed continuous vertical scroll with page placeholder sizing (smooth alongside concurrent HTML5 video on 100+ page PDFs)
- [ ] Focus-independent smooth `ArrowUp`/`ArrowDown` scrolling (`requestAnimationFrame` tap + hold acceleration, `blur`/visibility stuck-key safety, `PageUp`/`PageDown`/`Home`/`End`)
- [ ] Unified keyboard conflict resolution (`Shift+ArrowUp`/`Shift+ArrowDown` volume when visible PDF open; plain arrows volume when video-only or popup minimized; `isEditableTarget` + modifier guards across `VideoPlayer`, `StandalonePdfViewer`, and `VideoPopup`; `VideoPlayer.tsx` stale `useCallback` deps fix)
- [ ] Text selection & copy (`TextLayer.css`, `scale` prop, explicit `user-select: text` overriding `VideoPlayer.tsx:839` `select-none`)
- [ ] Zoom in/out (`+`/`-`/`Ctrl+=`/`Ctrl+-`/`Ctrl+0`/buttons/presets) + Fit Width / Fit Page defaults (`Fit` for `col`, `FitH` for `row`/popup/standalone) with `ResizeObserver` + scroll-center anchoring + scrollbar-gutter stability
- [ ] Current page indicator + editable jump-to-page input (`3 / 42`) synced with scroll position
- [ ] In-PDF text search (`Ctrl+F`) with async cancellable `getTextContent()`, `X of Y` count, `Enter`/`Shift+Enter` wrap navigation, auto-scroll to active match (including unmounted virtualized pages), HTML-escaped highlight rendering, and strict layered `Escape` dismissal
- [ ] Compact responsive toolbar (usable down to `300px` popup width) + loading/error/scanned-PDF states + preserve all existing split/popup/standalone workflows

### Add After Validation (v1.x)

High-value polish to add once the core viewer is validated on real study courses:

- [ ] Cross-span / line-break / soft-hyphen normalized search matching — trigger: if users report textbook multi-word searches missing visually present phrases
- [ ] Per-PDF remembered last page & zoom/fit mode in `localStorage` (also preserves state across popup minimize/restore) — trigger: immediate follow-up once core works
- [ ] `Ctrl` + Mouse Wheel PDF zoom + brief corner volume/zoom HUD toast — trigger: user polish pass
- [ ] `Shift+ArrowUp`/`Shift+ArrowDown` volume control inside `StandalonePdfViewer`'s `VideoPopup` — trigger: parity request
- [ ] Pre-fill `Ctrl+F` input from active PDF text selection + Match Case toggle

### Future Consideration (v2+)

Defer beyond this milestone:

- [ ] Document Outline / Table of Contents sidebar drawer & clickable internal/external links (`AnnotationLayer` + `shell.openExternal`) — adds UI surface area and security handling for external URLs
- [ ] Page rotation (`90°` increments) & optional two-page spread view for ultrawide monitors
- [ ] Search query highlighting persistence/minimap scrollbar tick marks

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| Offline shared `react-pdf` renderer + worker bundling | HIGH | MEDIUM | P1 |
| Virtualized page windowing for 100+ page PDFs | HIGH | MEDIUM | P1 |
| Focus-independent smooth RAF `ArrowUp`/`ArrowDown` + `PgUp`/`PgDn`/`Home`/`End` | HIGH | MEDIUM | P1 |
| Split-view conflict rules + modifier/input guards + layered `Escape` | HIGH | MEDIUM | P1 |
| `TextLayer` selection & copy (`select-none` override) | HIGH | LOW | P1 |
| Zoom (`+`/`-`/presets/`Ctrl+±/0`) + Fit Width/Page + `ResizeObserver` | HIGH | MEDIUM | P1 |
| Current page indicator & editable jump-to-page (`3 / 42`) | HIGH | LOW–MEDIUM | P1 |
| In-PDF `Ctrl+F` search (async, count, next/prev, highlight, scroll) | HIGH | HIGH | P1 |
| Loading/error/empty states & `300px` compact popup toolbar | HIGH | LOW | P1 |
| Remember last page/zoom in `localStorage` | MEDIUM | LOW | P2 |
| `Ctrl` + Mouse Wheel zoom | MEDIUM | LOW | P2 |
| Cross-span / soft-hyphen search normalization | MEDIUM | MEDIUM | P2 |
| `VideoPopup` `Shift+Arrow` volume parity + volume HUD toast | MEDIUM | LOW | P2 |
| Match-case toggle & selection pre-fill in `Ctrl+F` | LOW | LOW | P2 |
| Outline / TOC drawer + `AnnotationLayer` links | MEDIUM | MEDIUM | P3 |
| Page rotation & two-page spread view | LOW | MEDIUM | P3 |
| PDF annotations / ink / editing | LOW (out of scope) | HIGH | Deferred |

**Priority key:**
- P1: Must have for this milestone launch
- P2: Should have, add as quick polish once P1 is rock-solid
- P3: Nice to have, future milestone consideration

---

## Competitor Feature Analysis

| Feature | Chromium Built-in PDF `<iframe>` (Current) | Mozilla PDF.js Default Viewer | SumatraPDF (Windows Native) | Zotero PDF Reader (Electron/PDF.js) | Study Planner Target Approach |
|---------|--------------------------------------------|-------------------------------|-----------------------------|-------------------------------------|-------------------------------|
| **Focus-independent arrow scrolling** | Broken inside iframe; blocked by `VideoPlayer` volume keys | Works only when viewer pane/window holds focus | Excellent native smooth line scroll (single-app focus) | Works when PDF tab is active | `window`-level RAF velocity scroller active whenever any PDF pane is visible (even with focus on video/toolbar) |
| **Held-key acceleration** | OS key repeat (choppy, delayed ramp) | OS key repeat | Smooth accelerated line scroll | OS key repeat / browser smooth scroll | Custom `deltaTime` RAF acceleration + short friction decay, `blur` reset |
| **Side-by-side video keyboard coexistence** | None (plugin swallows or steals focus unpredictably) | N/A (standalone viewer) | N/A | N/A | Deterministic rule: visible PDF → arrows scroll, `Shift+Arrows` = volume; no visible PDF / minimized popup → arrows = volume |
| **Text selection & copy** | Works | Works via `TextLayer` | Works (MuPDF) | Works via `TextLayer` | `react-pdf` `TextLayer` + `TextLayer.css` + explicit `user-select: text` overriding `VideoPlayer` `select-none` |
| **Zoom & Fit Width / Fit Page** | Toolbar buttons + `#view=Fit`/`FitH` hash (static on resize unless plugin handles) | Toolbar dropdown (`Actual`/`Page Fit`/`Page Width`); no default Fit hotkeys | Toolbar + `Ctrl+0/1/2` + `+/-` + `Ctrl+wheel` | Toolbar + `Ctrl+±/0` + auto-width | Explicit Fit Width / Fit Page modes, `ResizeObserver` live updates, zoom from current effective scale, `Ctrl+=`/`-`/`0` preventing Electron window zoom |
| **Page tracking & jump** | Editable `[ 3 ] / 42` in toolbar | Editable input + sidebar thumbnails | Editable toolbar page box | Editable page box + `IntersectionObserver` tracking | Midline-biased scroll tracker (`top=1`, `bottom=N` clamped) + select-on-focus editable input committing on `Enter` |
| **In-PDF `Ctrl+F` search** | Native find bar inside iframe (requires iframe focus) | `PDFFindController` bar (`Enter`/`Shift+Enter`, match count, multi-span highlight) | Fast incremental find bar | Built-in PDF.js find bar + sidebar matches | Custom compact dark find bar below header, async cancellable `getTextContent()`, `X of Y`, `Enter`/`Shift+Enter`, HTML-escaped highlights, layered `Escape` |
| **Offline desktop bundling** | Built into Chromium | Needs local assets | Native binary | Bundled in Electron | Fully local Vite-bundled `pdfjs-dist` worker (zero CDN) |

---

## Sources

- **Codebase (HIGH confidence, read directly 2026-12-27):**
  - `.planning/PROJECT.md` — milestone goals, Core Value, constraints, out-of-scope rules
  - `src/components/VideoPlayer.tsx` — lines 340–378 (`handleKeyDown`, `closest('.pdf-viewer-container')`, `arrowup`/`arrowdown`, bare `f`, `escape`, incomplete deps), line 638 (`isPopupMinimized`), line 666 (`resize: 'both'`), line 839 (`select-none` root)
  - `src/components/StandalonePdfViewer.tsx` — lines 88–99 (`VideoPopup` window keydown without input guard), lines 194–199 (bare `f`/`F` and `Escape`)
  - `src/components/PdfViewer.tsx` — lines 26–27 (`#view=Fit` / `#view=FitH`), line 41 (`select-none` drag header)
  - `electron/main.ts` — `createWindow()` (`titleBarStyle: 'hidden'`, `titleBarOverlay` height 36, `webSecurity: false`, default Electron menu retained)
  - `node_modules/react-pdf/package.json` (`react-pdf` `9.2.1` pinning `pdfjs-dist: "4.8.69"` vs root `package.json` `^4.10.38`)
  - `node_modules/react-pdf/dist/esm/shared/types.d.ts` (`CustomTextRenderer` returns `string`)
  - `node_modules/react-pdf/dist/esm/Page/TextLayer.js` (`--react-pdf-text-layer === 1` CSS check, `child.innerHTML = content`, `index += item.str && item.hasEOL ? 2 : 1`)
- **Ecosystem / UX Standards (MEDIUM–HIGH confidence, web-verified 2026-12-27):**
  - PDF.js viewer shortcuts & Fit Width/Page behavior (`github.com/mozilla/pdf.js` discussions; `Ctrl+=`/`-` browser zoom interception; `Ctrl+F` custom find controller)
  - `react-pdf` v6–v9 `customTextRenderer` HTML string injection & `TextLayer.css` requirements (`npmjs.com/package/react-pdf`, `wojtekmaj/react-pdf` GitHub issues)
  - `pdfjs-dist` `getTextContent()` cross-span matching, soft-hyphen (`\u00AD`) normalization, unrendered virtualized page scroll-to-match pitfalls, and `IntersectionObserver` fast-scroll gaps (PDF.js / Zotero / SumatraPDF UX references)
  - `requestAnimationFrame` keyboard smooth continuous scrolling acceleration, friction decay, `blur` stuck-key reset, and `scrollTop` mouse-wheel resync patterns

---
*Feature research for: Study Planner offline desktop PDF viewer milestone*
*Researched: 2026-12-27*
