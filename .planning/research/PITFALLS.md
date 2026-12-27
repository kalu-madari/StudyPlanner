# Pitfalls Research

**Domain:** Migrating Electron 33 + Vite 6 + React 18 Windows desktop app from Chromium `<iframe src="file:///...">` PDF viewer to `react-pdf` 9.2.1 / `pdfjs-dist` 4.x with focus-independent smooth keyboard scrolling, text selection, zoom/fit, page jump, and `Ctrl+F` search
**Researched:** 2026-12-27
**Confidence:** HIGH (all repo and package-internal findings verified directly from source files and installed `node_modules`)

## Critical Pitfalls

### Pitfall 1: Dual `pdfjs-dist` Version Mismatch (`4.8.69` vs `4.10.38`) Causes Fatal Worker/API Crash

**What goes wrong:**
At runtime, PDF loading fails immediately with `API version "4.8.69" does not match the Worker version "4.10.38"` (or vice versa), even though `package.json` explicitly lists `pdfjs-dist: ^4.10.38` and `react-pdf: ^9.2.1`.

**Why it happens:**
Verified directly in the repository:
- `package.json:45` declares top-level `"pdfjs-dist": "^4.10.38"` (`node_modules/pdfjs-dist/build/pdf.mjs` and `pdf.worker.mjs` both contain `const pdfjsVersion = "4.10.38";`).
- `package.json:48` declares `"react-pdf": "^9.2.1"`, whose `dependencies["pdfjs-dist"]` is pinned to exact `"4.8.69"` — installed nested at `node_modules/react-pdf/node_modules/pdfjs-dist` (`apiVersion: "4.8.69"` at `build/pdf.mjs:11219`, `const pdfjsVersion = "4.8.69";`).
- When code imports `{ pdfjs } from 'react-pdf'` (which loads `4.8.69`) and points `workerSrc` at `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)` (which Vite resolves to top-level `4.10.38`), the API and worker versions mismatch and `pdfjs` refuses to initialize.
- Additionally, both versions pull separate native canvas packages into `release/win-unpacked/resources/app.asar.unpacked` (`@napi-rs/canvas` + `canvas` 3.2.3, totaling **70.83 MB** unpacked per `.planning/codebase/CONCERNS.md`).

**How to avoid:**
1. Remove the redundant top-level `pdfjs-dist` dependency **or** align it to exact `"4.8.69"` (matching `react-pdf` 9.2.1's exact pin) and run a clean install so only a single `pdfjs-dist` copy exists in `node_modules`.
2. Verify in build/CI that `node_modules/react-pdf/node_modules/pdfjs-dist` does not exist and that the copied/bundled `pdf.worker.min.mjs` has the exact same `pdfjsVersion` string as `pdfjs.version` from `react-pdf`.
3. Exclude unused Node native canvas binaries (`@napi-rs/canvas`, `canvas`) from `electron-builder` packaging (`build.files` exclusions) since Electron renders PDFs on Chromium's `<canvas>`, not Node.

**Warning signs:**
- `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)` points to `4.10.38` while `pdfjs.version` logs `"4.8.69"`.
- Two entries for `pdfjs-dist` appear in `package-lock.json` (`node_modules/pdfjs-dist` and `node_modules/react-pdf/node_modules/pdfjs-dist`).
- Packaged installer stays >100 MB even though app JS/CSS is ~300 KB.

**Phase to address:**
Phase 1 (PDF Engine Foundation, Dependency Alignment & Packaging)

---

### Pitfall 2: `pdf.worker.min.mjs` Breaks in Packaged Electron (`file://` Opaque Origin, `app.asar`, and Silent Fake-Worker Fallback)

**What goes wrong:**
PDF rendering works in `npm start` (`http://localhost:5173`), then breaks in the packaged Windows NSIS executable (`dist/index.html` loaded via `file://` inside `app.asar`): either throwing module-worker MIME/load errors, hanging on `Loading PDF...`, or **silently falling back to main-thread "fake worker" execution** that freezes UI scrolling and drops HTML5 video frames on large PDFs.

**Why it happens:**
Verified directly in `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs:12033-12236` and `electron/main.ts:805`:
1. In production, `mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))` gives `window.location.href` a `file:` scheme whose `new URL(window.location.href).origin` is **`"null"`** (opaque origin). Any naive `${window.location.origin}/pdf.worker.min.mjs` evaluates to `"null/pdf.worker.min.mjs"` and fails immediately.
2. `PDFWorker._isSameOrigin()` (`pdf.mjs:12033-12045`) explicitly returns `false` when `base.origin === "null"` (line `12037`).
3. Because `_isSameOrigin()` returns `false`, `pdf.mjs:12108-12113` wraps `workerSrc` in a `blob:` module worker executing `await import("file:///.../pdf.worker.min.mjs")`.
4. `package.json:19-22` has no `asarUnpack` configuration, so `dist/pdf.worker.min.mjs` gets packed inside `app.asar`. On Windows Electron builds, module-worker `import()` into `app.asar` or `file://` URLs with strict MIME checks can fail (and will definitely be blocked if `webSecurity: false` is ever removed).
5. Worse, `pdf.mjs:12126-12129` catches the worker `error` event **silently** and calls `this._setupFakeWorker()` (`pdf.mjs:12167-12186`), which logs only a warning and runs all PDF decompression/parsing on the main React thread — competing directly with `<video>` playback and 60 fps scroll. If `await import(this.workerSrc)` at `pdf.mjs:12232` also fails, the PDF fails to load entirely.
6. `vite.config.ts` does not explicitly set `base: './'` (it currently relies implicitly on `vite-plugin-electron` to emit `./assets/...` in `dist/index.html`), and still enables unnecessary `vite-plugin-electron-renderer` (`vite.config.ts:4,34`).
7. Also offline assets: `node_modules/react-pdf/node_modules/pdfjs-dist` ships `cmaps/` (169 files) and `standard_fonts/` (16 files). If omitted from Vite output and `options`, non-Latin/CJK/math/CID-font textbooks render blank boxes or missing glyphs offline — and `isValidFetchUrl()` (`pdf.mjs:1086-1094`) returns `false` for `file://`, disabling `useWorkerFetch` (`pdf.mjs:11183`) so CMap/font fetches fall back to main-thread `XMLHttpRequest`.

**How to avoid:**
1. Prefer serving renderer assets (or at minimum the worker, CMaps, standard fonts, and registered course PDFs) via a custom privileged Electron protocol (e.g., `app://study-planner/...` registered with `protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])`) returning explicit `Content-Type: text/javascript` for `.mjs`. That eliminates `origin === "null"`, makes `_isSameOrigin()` return `true`, enables `useWorkerFetch`, and avoids `blob:` wrappers entirely.
2. If keeping `mainWindow.loadFile()` for renderer HTML temporarily: copy the **single version-matched** `pdf.worker.min.mjs`, `cmaps/`, and `standard_fonts/` into `public/pdfjs/` (via a `prebuild`/`postinstall` script), add `"asarUnpack": ["dist/pdfjs/**"]` in `package.json:build`, resolve URLs via `new URL('./pdfjs/pdf.worker.min.mjs', window.location.href).href` (never `window.location.origin`), **or** instantiate a real Vite `?worker` module and pass it via `pdfjs.GlobalWorkerOptions.workerPort` (`pdf.mjs:12065-12071`, `12212-12214`).
3. Explicitly set `base: './'` in `vite.config.ts` so asset paths never break if `vite-plugin-electron` changes defaults.
4. Set `cMapUrl`, `cMapPacked: true`, and `standardFontDataUrl` in a **module-scoped memoized** `options` object (see Pitfall 3).

**Warning signs:**
- DevTools Console prints `"Setting up fake worker."` or `"Failed to load module script"`.
- Task Manager shows no separate Renderer/Worker thread CPU activity; opening a heavy PDF stalls video controls and arrow scrolling.
- DevTools Network/Sources shows `pdf.worker.min.mjs` requested from `http://localhost:5173` in dev, `null/pdf.worker.min.mjs` or `file:///C:/.../app.asar/...` in prod.
- Math symbols, CJK text, or embedded PDF fonts render blank or substituted.

**Phase to address:**
Phase 1 (PDF Engine Foundation, Dependency Alignment & Packaging) and Phase 5 (Packaged NSIS Verification)

---

### Pitfall 3: Unencoded `file:///` URLs, Special Characters (`#`, `?`, `%`), and Missing Range Requests

**What goes wrong:**
PDFs fail to open, truncate mid-path, or spike memory when course folders/filenames contain `#`, `?`, `%`, spaces, parentheses, or non-ASCII characters (e.g., `C# Basics/Lecture 1.pdf`, `100% Review.pdf`, `What? Notes.pdf`), and large textbooks (150–400 MB) stall before rendering page 1.

**Why it happens:**
Verified directly in `electron/main.ts:495-501` and `pdf.mjs:856-875,9741,1086-1094`:
- `electron/main.ts:499-501` returns `` `file:///${filePath.replace(/\\/g, '/')}` `` with **zero URL encoding**. Chromium interprets `#` as fragment start, `?` as query start, and invalid `%` sequences as malformed percent-encoding.
- In `pdfjs-dist`, `isValidFetchUrl()` (`pdf.mjs:1086-1094`) returns `true` **only** for `http:` and `https:`. On `file://`:
  - `fetchData()` (`pdf.mjs:856-875`) falls back to `XMLHttpRequest`.
  - `allowRangeRequests` (`pdf.mjs:9741`) requires `isHttp` and `Accept-Ranges: bytes`. So `file://` cannot stream byte ranges (`206 Partial Content`); PDF.js loads the whole file into renderer RAM before displaying page 1.
- Reading PDFs via `ipcRenderer.invoke` + `fs.readFile` and sending a `Uint8Array` avoids URL encoding bugs, **but** duplicates the entire PDF in main-process memory + IPC structured clone + renderer memory — disastrous for a 300 MB textbook alongside 1080p video decoding.
- Passing unmemoized `{ url }` or `options` object literals into `<Document file={{ ... }} options={{ ... }} />` triggers `Document.js:65-75` warnings and **destroys and reloads the entire PDF document** on every parent re-render (e.g., every `currentTime` update from `<video>` in `VideoPlayer.tsx`!).

**How to avoid:**
1. Replace raw `file:///` strings with a custom privileged protocol registered in `electron/main.ts` (e.g., `sp-media://pdf/<fileId>` or `sp-media://video/<fileId>`), looking up the canonical `file_path` strictly from `db.data.fileEntries` by numeric `fileId`. This simultaneously:
   - Eliminates `#`, `?`, `%`, spaces, Windows drive-letter (`C:\`), UNC, and Unicode path bugs (URL carries only an integer ID).
   - Serves true HTTP `206 Partial Content` with `Accept-Ranges: bytes`, `Content-Length`, `Content-Range`, and `Content-Type: application/pdf` (enabling PDF.js streaming & instant page-1 open on huge PDFs).
   - Closes the arbitrary file-read IPC risk flagged in `CONCERNS.md` and lets you drop `webSecurity: false` when ready.
2. If you temporarily keep `file:///` during prototyping, use Node's `pathToFileURL(filePath).href` (from `node:url`) in `electron/main.ts:499-501` — never manual string replacement — and encode nothing twice.
3. Memoize `file` (if object) and `options` via `useMemo` or module-level constants so `VideoPlayer`'s `onTimeUpdate` (`VideoPlayer.tsx:213`) never causes `<Document>` to re-fetch or re-parse the PDF.

**Warning signs:**
- PDFs in folders like `C#`, `C++`, `100%`, or with Hindi/CJK/accented names fail with `MissingPDFException` or `Unexpected server response (0)`.
- React console logs: `Options prop passed to <Document /> changed, but it's equal to previous one.`
- Opening a 150 MB PDF freezes memory at +400–600 MB RAM before showing page 1.
- PDF flashes `Loading PDF...` every second while the companion video plays (`setCurrentTime` triggering parent re-render).

**Phase to address:**
Phase 1 (PDF Engine Foundation, Dependency Alignment & Packaging)

---

### Pitfall 4: Memory & GPU Canvas Crashes on 200+ Page PDFs (Eager Rendering × HiDPI × Zoom)

**What goes wrong:**
Rendering all `<Page>` components eagerly works on a 5-page test PDF, then crashes the Electron renderer (black screen, blank white pages, dropped video frames, or GPU process reset) when a student opens a 200–500 page textbook or high-res slide deck — especially on Windows laptops at 125%–200% display scaling or when zoomed to 150%–200%.

**Why it happens:**
Verified directly in `node_modules/react-pdf/dist/esm/Page/Canvas.js:47-84`:
- `Canvas.js:47` renders at `scale * devicePixelRatio`.
- Backing bitmap math for one US Letter page (`612 × 792 pt`):
  - At `scale = 1.0, dpr = 1`: `~1.9 MB` RGBA.
  - At `scale = 1.5, dpr = 1.5` (Windows 150% scaling + slight zoom): `~9.8 MB` per page.
  - At `scale = 2.0, dpr = 2.0` (200% zoom on HiDPI): `2448 × 3168 × 4 bytes ≈ 31 MB` per page!
- 200 eagerly rendered pages = **~2–6 GB** of canvas backing memory, plus double buffering and text-layer DOM nodes (`200 × ~800 spans = 160,000 positioned DOM nodes`) alongside active hardware/software video decoding.
- `Canvas.js:73-84` only releases canvas GPU memory (`canvas.width = 0; canvas.height = 0`) on **unmount** — so keeping pages mounted in the DOM keeps their GPU textures allocated forever.

**How to avoid:**
1. **Virtualize page rendering from day one** (do NOT ship eager rendering of `Array.from({ length: numPages })` as a "temporary" step):
   - Pre-fetch page 1's dimensions (and lazily cache individual page sizes via `pdf.getPage(n).then(p => p.getViewport({ scale: 1 }))` or batch in idle frames for mixed portrait/landscape decks).
   - Render lightweight fixed-height placeholder `<div>`s for all `numPages` pages so native scrollbar height, scroll-position math, and jump-to-page offsets stay exact.
   - Mount real `<Page>` components only for pages within the viewport **plus a small overscan window** (e.g., `±1` to `±2` pages; cap simultaneously mounted canvases).
2. Cap `devicePixelRatio` on `<Page devicePixelRatio={Math.min(window.devicePixelRatio || 1, 2)} />` so 250%–300% Windows scaling or huge zoom levels do not blow up VRAM.
3. Pass `renderAnnotationLayer` intentionally (only enable if needed, and properly guarded — see Pitfall 5).
4. Use `React.memo` on page wrappers and keep callbacks (`onLoadSuccess`, `customTextRenderer`) referentially stable so scrolling past page 15 does not re-render pages 14 and 16.
5. Note on `Ctrl+F` search with virtualization: do **not** scrape `.textLayer` DOM nodes to search — extract text from `pdfDocument.getPage(n).getTextContent()` in an async, cancellable background index (yielded across frames) so search finds matches on unmounted pages immediately without mounting 200 canvases.

**Warning signs:**
- Electron renderer memory climbs linearly while scrolling down a 200-page PDF and never drops back down.
- Pages turn solid white/black after zooming to 200%, or DevTools reports `Canvas area exceeds the maximum limit` / `Context Lost`.
- Scrolling becomes sluggish once `numPages > 50` while a lecture video plays concurrently.
- Task Manager shows Chromium GPU Process > 1.5 GB.

**Phase to address:**
Phase 2 (Shared Virtualized PDF Renderer) and Phase 3 (Search Indexing)

---

### Pitfall 5: `TextLayer` Misalignment, Root `select-none` Breaking Selection, CSS Imports, and Unsafe `AnnotationLayer` Links

**What goes wrong:**
Four interlocking failures break reading UX:
1. Users **cannot select or copy text** at all in Split View or Popup View (it works in Standalone View, baffling debugging).
2. Text layer spans render visibly shifted/offset below the canvas or stacked in a column on top-left.
3. External links inside PDFs **navigate the entire Electron window** away from Study Planner (blank/external website replacing the app), and internal TOC links silently do nothing on virtualized pages.
4. Tailwind resets / unlayered `* { margin: 0; padding: 0; }` interfere with layer geometry and highlight spans.

**Why it happens:**
Verified directly in source files:
1. **`VideoPlayer.tsx:839`** puts **`select-none`** (`user-select: none`) on the root flex wrapper enclosing both `<video>` and `<PdfViewer>`! We verified all 119 lines of `node_modules/react-pdf/dist/esm/Page/TextLayer.css`: it **never sets `user-select: text`** on `.textLayer` or `.textLayer :is(span, br)` (only `user-select: none` on `.endOfContent` at line `103`). Because `user-select` inherits, **selection is completely dead inside `PdfViewer` in Split and Popup modes!**
2. `react-pdf` 9.2.1 requires explicit stylesheet imports via its package `exports` map (`'react-pdf/dist/Page/TextLayer.css'` and `'react-pdf/dist/Page/AnnotationLayer.css'`). Without them, `TextLayer.js:23` warns (`--react-pdf-text-layer !== 1`) and text spans lose `color: transparent; position: absolute;`. Note that `'react-pdf/dist/esm/Page/TextLayer.css'` is not listed in `react-pdf`'s `exports` map (only `./dist/Page/*.css` and `./*`), so use the documented `'react-pdf/dist/Page/TextLayer.css'` and `'react-pdf/dist/Page/AnnotationLayer.css'` paths.
3. `src/index.css:11-15` declares an **unlayered** `* { margin: 0; padding: 0; box-sizing: border-box; }` outside `@layer base`. Unlayered rules override Tailwind `@layer` utilities and element defaults; combined with Tailwind preflight (`img, svg, canvas { display: block }`, font-family inheritance), any custom highlight or annotation element without explicit scoped styles shifts unexpectedly.
4. `Page.js:188` defaults `renderAnnotationLayer` to **`true`**. Meanwhile `electron/main.ts` has **zero `will-navigate` handler** and **zero `setWindowOpenHandler`** (verified across `electron/main.ts:777-823`). Clicking a hyperlink inside a PDF can navigate `mainWindow` directly to `https://...` or launch unguarded child windows. And for internal document links, `Document.js:88-90` calls `pages.current[pageIndex].scrollIntoView()`, which fails silently when the target page is unmounted by virtualization!

**How to avoid:**
1. Put `select-text` (`user-select: text`) explicitly on the PDF page/text-layer wrapper (`.pdf-viewer-container .textLayer { user-select: text; }`) while keeping `select-none` on toolbars, drag headers, and resize dividers.
2. Import `'react-pdf/dist/Page/TextLayer.css'` and `'react-pdf/dist/Page/AnnotationLayer.css'` once in the shared PDF viewer module (verify `--react-pdf-text-layer === 1` at runtime with no warning).
3. Move `* { margin: 0; padding: 0; box-sizing: border-box; }` inside `@layer base` in `src/index.css` (or verify Tailwind utilities aren't overridden inside the PDF toolbar/search bar) and ensure `.textLayer` explicitly preserves `line-height: 1; font-family` metrics expected by PDF.js (do not apply custom `letter-spacing`, `word-spacing`, or `zoom` CSS).
4. Wire `onItemClick={({ pageNumber }) => jumpToPage(pageNumber)}` on `<Document>` so internal TOC/footnote links work with virtualization.
5. In `electron/main.ts`, attach `mainWindow.webContents.setWindowOpenHandler` (opening only `http:`/`https:` URLs via `shell.openExternal` after protocol allowlist check, returning `{ action: 'deny' }`) and `will-navigate` (blocking navigations outside app origin).

**Warning signs:**
- Dragging cursor over PDF text in Split/Popup mode shows no blue selection highlight (while Standalone mode works).
- Console warning: `TextLayer styles not found.` or `AnnotationLayer styles not found.`
- Ghost duplicate black text appears offset from crisp rendered canvas text.
- Clicking a URL inside a syllabus PDF replaces the Study Planner UI with a webpage.

**Phase to address:**
Phase 2 (Shared Virtualized PDF Renderer) + Phase 1 (`will-navigate`/`setWindowOpenHandler` guard in `electron/main.ts`)

---

### Pitfall 6: `customTextRenderer` XSS/HTML Mangling, Regex Crashes, Destroyed Selection & Full-Layer Re-Renders

**What goes wrong:**
Implementing `Ctrl+F` highlighting with `react-pdf`'s `customTextRenderer` causes:
- Crashes when searching `C++`, `f(x)`, `a[0]`, `*.js`, or unclosed `(` (uncaught `SyntaxError` with **no React `ErrorBoundary`** in `src/App.tsx` or `src/main.tsx` — blank black app!).
- Garbled text or **HTML/script injection (XSS)** on study PDFs containing `<`, `>`, `&` (e.g., `vector<int>`, `<div>`, `a < b && c > d`).
- Broken layout (`[object Object]` rendered into DOM if returning JSX, or match highlights flying to `top: 0; left: 0` if wrapped in `<span>` instead of `<mark>`).
- Severe lag and **wiped-out user text selection** on every keystroke or `Next/Prev Match` press.
- Missed matches spanning across multiple PDF text items or hyphenated line breaks.

**Why it happens:**
Verified directly in `node_modules/react-pdf/dist/esm/Page/TextLayer.js:133-166` and `TextLayer.css:51-57`:
- **`TextLayer.js:147`:** `child.innerHTML = content;` — `customTextRenderer` **must return an HTML string**, NOT React JSX! (Warning: several online tutorials still show JSX examples that fail in `react-pdf` 9.x.)
- Because the string goes straight into `innerHTML`, unescaped `<`, `>`, `&`, `"` from the PDF's own `item.str` are parsed as HTML markup! In an Electron renderer with `window.electronAPI`, malicious PDF text becomes executable XSS if unescaped.
- **`TextLayer.css:51-57`:** `.textLayer :is(span, br) { color: transparent; position: absolute; white-space: pre; ... }`. Wrapping matches in a nested `<span>` triggers `position: absolute` on the highlight, exploding text layout! Use `<mark>` instead (note: verify `<mark>` keeps `color: transparent` or proper translucent background so it never double-renders text offset from the canvas!).
- **`TextLayer.js:157-166`:** `useLayoutEffect(renderTextLayer, [customTextRenderer, ...])` clears `layer.innerHTML = ''` and re-runs `new pdfjs.TextLayer(...).render()` for **every mounted page** every time `customTextRenderer` changes identity! Passing an inline arrow function or recreating the callback when `activeMatchIndex` changes wipes selection and triggers full text-layer rebuilds across all visible pages on every `Enter`.
- **`TextLayer.js:149`:** `index += item.str && item.hasEOL ? 2 : 1;` maps `textContent.items` to `layerChildren` (`[role="presentation"]`); if PDF.js emits unexpected DOM nodes for unusual marked content, per-item index mapping can drift.

**How to avoid:**
1. Always **escape HTML entities first** (`&`, `<`, `>`, `"`, `'`) on every literal text segment before wrapping matches in `<mark class="...">...</mark>`. Never return JSX.
2. Always **escape regex metacharacters** (`query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')`) — or better, use `toLowerCase().indexOf(...)` string scanning with original-slice indices (zero regex compilation, zero ReDoS risk!).
3. Wrap highlights in `<mark>` (never `<span>`), styled with translucent background (`rgba(250, 204, 21, 0.4)` for matches, `rgba(249, 115, 22, 0.65)` for active match) and `color: transparent` so the crisp canvas glyphs show cleanly underneath without fuzzy double-text.
4. **Decouple active-match highlight from `customTextRenderer`:** memoize `customTextRenderer` on `[normalizedQuery]` **only** (never `activeMatchIndex`!), debounced ~150 ms while typing, and toggle `.active-match` class imperatively via DOM ref/query when stepping `Next/Prev Match` (zero `TextLayer` teardown!). Or render highlight rectangles using PDF.js item coordinates/DOM `Range.getClientRects()` in an overlay layer **below** `.textLayer` so `.textLayer` is never mutated via `innerHTML` at all (also natively supports cross-span matches and preserves user selection!).
5. Add a React `ErrorBoundary` around the PDF viewer so malformed PDFs or unexpected render errors show a recovery card instead of blanking the whole app.

**Warning signs:**
- Typing `(` or `C++` into `Ctrl+F` turns the entire app blank black.
- Searching `int` inside a C++ PDF turns `vector<int>` into `vector` (swallowing `<int>` as an unknown HTML tag!).
- Searching displays `[object Object]` across the entire PDF page.
- Highlighted words jump to the top-left corner of the page.
- Pressing `Enter` to cycle matches flickers the entire page and clears selected text.

**Phase to address:**
Phase 3 (Text Selection, Zoom/Fit, Page Jump & `Ctrl+F` Search)

---

### Pitfall 7: Keyboard Conflicts, Stale Closures, `Ctrl+F` Toggling Fullscreen, and `Escape` Collisions

**What goes wrong:**
- Pressing **`Ctrl+F`** to open PDF search **toggles Electron fullscreen** instead (in both Split View and Standalone View)!
- Typing `"j"`, `"k"`, `"l"`, `"h"`, `";"`, `"n"`, `"p"`, `"f"`, `"m"`, `" "`, `ArrowLeft`, or `ArrowRight` into the search bar, page-jump input, or completion-modal reminder input pauses the video, seeks ±10s/±30s, switches to the next lecture, mutes, or toggles fullscreen!
- In Split View, once a user clicks inside the PDF pane (e.g., to select text), `VideoPlayer`'s keyboard shortcuts stop working (`Shift+ArrowUp`/`Shift+ArrowDown` volume, `Space`, `Escape`).
- Pressing `Escape` while the search box is open closes the entire PDF pane (or exits the viewer altogether).
- Switching videos or pressing `N`/`P` in `VideoPlayer` runs stale callbacks and corrupts watch progress under the first video's `fileEntry.id`.
- Holding `ArrowDown` fires both OS key-repeat `keydown` events and the `rAF` held-key loop, producing erratic jumps — or scrolling gets permanently stuck after Alt-Tab while holding a key.

**Why it happens:**
Verified directly in source files:
- **`VideoPlayer.tsx:366`:** `case 'f': handleToggleFullscreen(); break;` — **no `!e.ctrlKey && !e.metaKey && !e.altKey` guard!**
- **`StandalonePdfViewer.tsx:194-196`:** `case 'f': case 'F': handleToggleFullscreen(); break;` — **no modifier guard!**
- **`StandalonePdfViewer.tsx:88-99` (`VideoPopup`):** listens on `window` for `keydown` (`' '`, `'k'`, `'j'`, `'l'`, `'h'`, `';'`) with **no input-focus guard**!
- **`VideoPlayer.tsx:340-372`:** **no input-focus guard** (already breaks the completion modal's Reminder Name input at `VideoPlayer.tsx:783-789`), omits `e.preventDefault()` on `ArrowUp`/`ArrowDown` (`359-364`), does not clear `isMuted` on volume up/down, and omits **11+ dependencies** from its `useCallback` array (`line 372`: only `[isPlaying, volume, isMuted, layoutMode]`).
- **`VideoPlayer.tsx:342`:** `if ((e.target as HTMLElement)?.closest('.pdf-viewer-container')) return;` blocks `VideoPlayer` from handling `Shift+ArrowUp`/`Shift+ArrowDown`, `Space`, or `Escape` whenever focus sits inside the PDF viewer!
- **`VideoPlayer.tsx:367-370` & `StandalonePdfViewer.tsx:197-199`:** `Escape` goes straight to `setLayoutMode('none')` / `handleBack()` / `closePdf()` with no awareness of open search bars, dropdowns, or modals.
- **`VideoPlayer.tsx:180-183` & `App.tsx:85`:** `VideoPlayer` is not keyed on `videoPlayer?.fileEntry.id`, so `saveIntervalRef` (`[]` deps) freezes the first video's `saveProgress` closure, and `useEffect([fileEntry])` (`VideoPlayer.tsx:96-123`) fails to reset `activePdf`, `isCompleted`, `playbackRate`, or `duration` across video switches.

**How to avoid:**
1. Create a shared `isEditableTarget(target: EventTarget | null)` helper checking `INPUT`, `TEXTAREA`, `SELECT`, and `isContentEditable` — exit early from playback/scroll shortcuts when focused in an editable control (allowing only `Escape`, `Enter`/`Shift+Enter` in search/jump, and `Ctrl+F` to re-focus search!).
2. Guard all bare letter/arrow shortcuts (`f`, `m`, `n`, `p`, `k`, `j`, `l`, `h`, `;`, `' '`, `Arrow*`) with `!e.ctrlKey && !e.metaKey && !e.altKey`, and handle `Ctrl+F` (`(e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f'`) with `e.preventDefault()` before bare `f`.
3. Replace the brittle `.closest('.pdf-viewer-container')` early-return with **explicit precedence in a single coordinated shortcut policy**:
   - When a PDF is open (standalone, split, or popup): plain `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`/`Home`/`End` scroll the active PDF regardless of focus; `Shift+ArrowUp`/`Shift+ArrowDown` adjust video volume (clearing `isMuted`).
   - When no PDF is open: plain `ArrowUp`/`ArrowDown` adjust video volume.
4. Enforce strict `Escape` priority chain (consume with `stopPropagation` / handled flag):
   1. Open dropdown menu / completion modal → close it
   2. Open PDF search bar → close search bar (and clear highlights)
   3. Focused page-jump input → revert/blur it
   4. Open PDF in split/popup mode → close PDF pane (`setLayoutMode('none')`)
   5. Otherwise → `handleBack()` / `closePdf()`
5. Ignore `e.repeat` when driving a `requestAnimationFrame` held-key loop, and clear the `pressedKeys` `Set` on `window.blur`, `document.visibilitychange`, PDF close, and component unmount.
6. Fix `VideoPlayer.tsx:372`'s dependency array (or read fresh values via refs) and key `<VideoPlayer key={videoPlayer?.fileEntry.id} />` (or reset state cleanly in effect + fix `saveIntervalRef` deps) — note also checking `App.tsx:85` so switching videos doesn't silently leave stale `activePdf` open!

**Warning signs:**
- Pressing `Ctrl+F` expands/exits fullscreen instead of focusing search.
- Searching `"loop"` seeks the video forward 10s (`l`), pauses (` `), and skips to the previous video (`p`)!
- Clicking a PDF word and pressing `Escape` does nothing (swallowed by `.pdf-viewer-container` guard).
- Alt-Tabbing while holding `ArrowDown` leaves the PDF auto-scrolling until `ArrowDown` is tapped again.

**Phase to address:**
Phase 4 (Focus-Independent Smooth Keyboard Engine & VideoPlayer/Standalone Integration)

---

### Pitfall 8: CSS `scroll-behavior: smooth` Fighting `requestAnimationFrame` Held-Key Scrolling

**What goes wrong:**
Tapping `ArrowDown` looks smooth, **but holding `ArrowDown`** causes severe stuttering, jitter, rubber-banding, sluggish "underwater" acceleration, or continued drifting hundreds of milliseconds after releasing the key.

**Why it happens:**
- Setting `scroll-behavior: smooth` on the scroll container (or passing `{ behavior: 'smooth' }` to `scrollBy` inside a `requestAnimationFrame` loop) causes every frame (~16 ms) to abort the previous browser easing animation and start a fresh 300–500 ms curve from the current offset. The browser fights your velocity controller every frame.
- Similarly, mixing `dt`-less fixed pixel increments (`scrollTop += 10`) runs at 2× speed on 120 Hz/144 Hz Windows gaming monitors vs 60 Hz laptops!
- Using `scrollTop` directly while virtualized page heights settle (when real page dimensions replace default aspect-ratio estimates) causes scroll-position jitter and page-indicator flickering (`3 / 42` ↔ `4 / 42`).

**How to avoid:**
1. Keep the PDF scroll container strictly `scroll-behavior: auto` (never put CSS `scroll-behavior: smooth` on it).
2. Drive **both** tap easing (short damped impulse) and hold velocity (smooth ramp-up with `dt = Math.min((now - last) / 1000, 0.05)` clamping) inside a single `requestAnimationFrame` loop writing `container.scrollTop` directly (instant assignment).
3. Cancel the animation immediately when the user starts a wheel/trackpad scroll (`wheel`), drags the scrollbar (`pointerdown` on scrollbar), clicks Jump-to-Page, or switches PDFs so scripted scrolling never fights manual input.
4. For `PageUp`/`PageDown`/`Home`/`End`, use a clean one-shot eased scroll (or instant jump for `Home`/`End` on 300-page PDFs) using the same cancelable loop — never fire competing `scrollIntoView({ behavior: 'smooth' })` calls.
5. Apply hysteresis/midpoint rule when computing current page from scroll position (page whose top/center dominates the viewport centerline) and suspend scroll-spy updates during programmatic jump-to-page until arrived.

**Warning signs:**
- Held `ArrowDown` visibly stutters or moves noticeably faster on 144 Hz monitors than 60 Hz.
- Releasing `ArrowDown` lets the PDF keep drifting 200–500 px further.
- Current page indicator flickers between adjacent page numbers when scrolling near a page boundary.

**Phase to address:**
Phase 4 (Focus-Independent Smooth Keyboard Engine & VideoPlayer/Standalone Integration)

---

### Pitfall 9: Fullscreen Inversion Races (`openVideo`/`openPdf`) and Blank-Screen Back Navigation

**What goes wrong:**
- Switching from `StandalonePdfViewer` to `VideoPlayer` split view, picking another video in the playlist/dropdown, or picking another PDF while already fullscreen **unexpectedly exits fullscreen** (and leaves `isFullscreen` UI icons inverted).
- Pressing Back after switching video→video or PDF→PDF renders a **blank black screen with the sidebar hidden**, requiring app restart.

**Why it happens:**
Verified directly in `src/stores/appStore.ts`:
- `openVideo` (`appStore.ts:194`) and `openPdf` (`appStore.ts:233`) both unconditionally call `window.electronAPI.toggleFullscreen()` instead of an explicit `setFullscreen(true)`.
- `StandalonePdfViewer.tsx:224` calls `openVideo(video, courseId, fileEntry, 'custom', false)` when clicking **Split View** from a fullscreen standalone PDF → toggles fullscreen **OFF**!
- `StandalonePdfViewer.tsx:325` calls `openPdf(pdf, courseId)` when switching PDFs while fullscreen → toggles fullscreen **OFF**!
- `StandalonePdfViewer.tsx:154` initializes `isFullscreen` to `false` and **never queries `window.electronAPI.isFullscreen()` on mount** (unlike `VideoPlayer.tsx:185-191`), so the maximize/minimize icon is wrong immediately after entering standalone mode.
- `appStore.ts:71-78` (`setView`) appends consecutive `'video-player'` or `'pdf-viewer'` entries to `viewHistory`; `closeVideo` (`appStore.ts:209`) / `closePdf` (`appStore.ts:243`) null out state then call `goBack()` (`appStore.ts:330-342`), popping back to `'video-player'`/`'pdf-viewer'` with `null` state → blank black screen!

**How to avoid:**
1. Add explicit `window:setFullscreen(enabled: boolean)` IPC in `electron/main.ts` (`mainWindow?.setFullScreen(enabled)`) and use `setFullscreen(true)` in `openVideo`/`openPdf` (only toggling on the user's explicit fullscreen button/`F` shortcut).
2. Sync `isFullscreen` via IPC on mount (or subscribe to Electron `enter-full-screen` / `leave-full-screen` events pushed from `electron/main.ts`).
3. Deduplicate consecutive player views in `appStore.ts:setView` (or store a dedicated non-player `returnView` for `closeVideo`/`closePdf`) so switching between PDFs or videos never leaves a player entry on top of `viewHistory`.

**Warning signs:**
- Entering Standalone PDF (fullscreen) → clicking `Open Video → Split View` shrinks the window out of fullscreen.
- Switching PDFs via `PDFs (N)` dropdown exits fullscreen, then clicking Back shows a black void.
- Maximize icon shows `Maximize` even while already fullscreen in `StandalonePdfViewer`.

**Phase to address:**
Phase 4 (Focus-Independent Smooth Keyboard Engine & VideoPlayer/Standalone Integration)

---

### Pitfall 10: `PdfViewer` Popup Dragging, Divider Resize & `ResizeObserver` Feedback Loops

**What goes wrong:**
- Dragging the split divider or resizing the floating popup **flashes every PDF page blank white** on every pixel of drag and pegs CPU at 100%.
- In Fit-Width mode, the PDF pane enters an **oscillating scrollbar loop** (`ResizeObserver loop completed with undelivered notifications`) where a 6 px vertical scrollbar repeatedly appears and disappears.
- Clicking the new page-jump input, search box, or zoom buttons inside `PdfViewer`'s header **starts dragging the popup** instead of focusing the control.
- Resizing the popup via CSS `resize: 'both'` drops the new size when releasing the mouse outside the popup, or allows the user to drag the popup title bar completely off-screen.

**Why it happens:**
Verified directly in `VideoPlayer.tsx`, `PdfViewer.tsx`, `Page.js`, and `Canvas.js`:
1. **`Page.js:180` + `Canvas.js:58`:** `react-pdf` keys `<Canvas>`, `<TextLayer>`, and `<AnnotationLayer>` on `${pageIndex}@${scale}/${rotate}` and hides the canvas (`visibility: 'hidden'`) until redraw resolves. Feeding unthrottled `ResizeObserver` pixel width directly into `<Page width={containerWidth} />` tears down and re-renders every mounted page on every single pixel of drag!
2. **Scrollbar oscillation:** `src/index.css:27-30` defines a 6 px scrollbar. In Fit-Width mode, fitting page width without reserving scrollbar gutter (`scrollbar-gutter: stable` or `overflow-y: scroll`) makes the vertical scrollbar appear → shrinks `clientWidth` by 6 px → `ResizeObserver` shrinks page height → scrollbar disappears → `clientWidth` grows by 6 px → loop!
3. **`PdfViewer.tsx:41-51`:** The header attaches `onMouseDown={onDragStart}`, and only the right-side button wrapper (`PdfViewer.tsx:51`) calls `e.stopPropagation()`. Any new center/left toolbar controls (zoom, page jump, search toggle) will trigger popup dragging unless wrapped in `onMouseDown={e => e.stopPropagation()}`.
4. **`VideoPlayer.tsx:666-676`:** Popup uses CSS `resize: 'both'` and updates `popupSize` only on `onMouseUp` attached to the popup `<div>` (releasing outside misses the event). CSS `resize: 'both'` also does not activate `isGlobalDragging` (`VideoPlayer.tsx:842`), allowing mouse movement over `<video>` or `.textLayer` to interfere; popup `popupPos` (`VideoPlayer.tsx:129-132`) is never clamped to keep the header reachable inside the viewport.
5. **`VideoPlayer.tsx:136-139`:** Split divider drag computes `total = isHz ? window.innerWidth : window.innerHeight` and `e.clientX`/`e.clientY` without accounting for container bounding box (`getBoundingClientRect()`).
6. **`VideoPlayer.tsx:126-162` & `StandalonePdfViewer.tsx:55-58`:** Global `mousemove`/`mouseup` listeners stay mounted permanently even when not dragging.

**How to avoid:**
1. Debounce/throttle `ResizeObserver` scale updates (e.g., ignore `< 2 px` deltas, commit live CSS transform preview during active drag, and re-render PDF canvas at crisp resolution ~100–150 ms after resize settles / on `mouseup`).
2. Add `overflow-y: scroll` (or `scrollbar-gutter: stable`) on the PDF scroll container to break Fit-Width scrollbar oscillation permanently.
3. Wrap **all** interactive controls in `PdfViewer`'s header (inputs, zoom buttons, search toggle, page jump) with `onMouseDown={e => e.stopPropagation()}` (and apply `cursor-default` so they don't show the grab hand).
4. Replace CSS `resize: 'both'` on the popup with an explicit corner resize handle (matching `StandalonePdfViewer.tsx:31-38,143-146`) driven by pointer/global drag state + `isGlobalDragging` overlay, clamp `popupPos` inside viewport bounds, and attach `mousemove`/`mouseup` listeners only while actively dragging/resizing.

**Warning signs:**
- Dragging the split divider turns PDF pages solid white until mouse release.
- Console warning: `ResizeObserver loop completed with undelivered notifications.`
- Right scrollbar flickers rapidly when resizing pane near page-height boundary.
- Clicking into the page-jump box moves the floating popup instead of focusing the cursor.

**Phase to address:**
Phase 2 (Shared Virtualized PDF Renderer — `ResizeObserver` & `scrollbar-gutter`) and Phase 4 (Split/Popup Integration)

---

## Technical Debt Patterns

| Shortcut | Immediate Benefit | Long-term Cost | When Acceptable |
|----------|-------------------|----------------|-----------------|
| Keeping both `pdfjs-dist` (`4.10.38`) and `react-pdf`'s nested `4.8.69` | Avoids editing `package.json` | Fatal API/Worker mismatch + 70.8 MB wasted unpacked native canvas modules | Never |
| Rendering all `<Page>` nodes eagerly (`numPages` loop) | 10 fewer lines of code | Renderer OOM / blank canvases on 200+ page textbooks alongside video | Only for throwaway spike (<10 pages), never ship |
| Passing `file:///` with string `.replace(/\\/g, '/')` | Zero main-process protocol code | Breaks `#`, `?`, `%` filenames, disables HTTP `206` Range streaming, keeps `webSecurity: false` required | Never in final milestone |
| Duplicating `react-pdf` logic in `PdfViewer.tsx` and `StandalonePdfViewer.tsx` | Avoids designing shared props | Keyboard, search, zoom, and virtualization fixes drift out of sync | Never — extract shared `CorePdfViewer` |
| Leaving `tsconfig.node.json` `TS6310` broken (`composite: true` + `noEmit: true`) | Skips fixing 2 pre-existing strict errors | `vite build` ships undetected type errors in new PDF/search hooks | Never — check `tsc` manually or fix config early |
| Leaving `VideoPlayer.tsx` unkeyed on video switch (`App.tsx:85`) | Avoids resetting layout state | Stale `activePdf`, `saveProgress` corrupting wrong video's watch time | Fix `saveProgress` & reset video state cleanly (preserve user's chosen split direction if desired) |
| Keeping `webSecurity: false` with `AnnotationLayer` enabled | Simplifies `file://` fetches | Local file read exposure & unguarded PDF links | Only if paired with strict `will-navigate` + `setWindowOpenHandler`, target removal via custom protocol |

## Integration Gotchas

| Integration | Common Mistake | Correct Approach |
|-------------|----------------|------------------|
| `react-pdf` 9.2.1 + `pdfjs-dist` | Importing worker from top-level `pdfjs-dist` (`4.10.38`) while `react-pdf` uses nested `4.8.69` | Align to a single `pdfjs-dist` `4.8.69` copy; assert worker version matches `pdfjs.version` |
| `react-pdf` 9.2.1 CSS | Importing `react-pdf/dist/esm/Page/TextLayer.css` (unlisted in `exports`) or omitting CSS entirely | Import `'react-pdf/dist/Page/TextLayer.css'` and `'react-pdf/dist/Page/AnnotationLayer.css'` |
| `react-pdf` 9.2.1 `customTextRenderer` | Returning JSX `<mark>...</mark>` (outdated tutorials/AI snippets!) | Return an **HTML-escaped string** with `<mark>` (since `TextLayer.js:147` sets `child.innerHTML = content`) — or use a non-mutating DOM Rect highlight overlay |
| Vite 6 + `electron-builder` NSIS | Using `window.location.origin + '/pdf.worker.min.mjs'` or packing `.mjs` worker inside `app.asar` | Custom `app://` protocol with `Content-Type: text/javascript` **or** `public/pdfjs/` + `asarUnpack` + `new URL('./pdfjs/pdf.worker.min.mjs', window.location.href).href` / `workerPort` |
| Electron 33 + PDF.js `file://` | Expecting `fetch()` + HTTP Range requests (`206`) on `file://` URLs | Use custom `protocol.handle` returning `206 Partial Content` byte ranges keyed by registered `fileId` |
| `electron` `BrowserWindow` + `AnnotationLayer` | Leaving `setWindowOpenHandler` / `will-navigate` unset | Deny navigation outside app origin; open allowlisted `http:`/`https:` external links via `shell.openExternal` |
| `react-pdf` + Electron `VideoPlayer` | Forgetting `VideoPlayer.tsx:839` sets `select-none` globally | Explicitly apply `select-text` on `.textLayer` inside the PDF viewer |
| `electron` `main.ts` + Fullscreen | Calling `toggleFullscreen()` inside `openVideo`/`openPdf` | Add explicit `window:setFullscreen(boolean)` IPC; use `setFullscreen(true)` on open |

## Performance Traps

| Trap | Symptoms | Prevention | When It Breaks |
|------|----------|------------|----------------|
| Eagerly mounting all `<Page>` canvases at HiDPI | RAM climbs to 2–6 GB, blank canvases, GPU crash | Virtualize pages (viewport + `±1–2` overscan), cap `dpr` at `2`, unmount offscreen canvases | >30–50 pages at 150% DPI or >100 pages at 100% DPI |
| Silent fake-worker fallback on `file://` | Main thread freezes during PDF parse; video stutters & audio skips | Serve worker via custom scheme / `asarUnpack` + `workerPort`; assert no fake-worker warning in prod | Any PDF >5 MB or image-heavy slide decks |
| Unmemoized `file` / `options` / `customTextRenderer` | Full document reload every video `timeUpdate`; full text-layer rebuild on every search keystroke | Memoize `options` (module constant), `file`, and `customTextRenderer` (only on debounced query, not active match index) | Immediately on any PDF while video plays |
| Unthrottled `ResizeObserver` feeding `<Page width>` | Blank white flashing during split divider or popup resize | CSS-scale preview during drag; re-render canvas after ~100–150 ms settle, ignore `< 2 px` jitter | Immediately during any drag resize |
| Synchronous main-thread `Ctrl+F` indexing on open | UI freezes when pressing `Ctrl+F` on a 400-page textbook | Lazy/cancellable async `getTextContent()` indexing yielding between batches (e.g., 5–10 pages per tick) | >100–150 text-dense pages |
| `VideoPlayer` 5s `saveProgress` firing synchronous `fs.writeFileSync` in main process | Periodic micro-stutter every 5 s even while paused (`CONCERNS.md`) | Already flagged in `CONCERNS.md`; skip save when paused/unchanged when touching `VideoPlayer.tsx` | Large `study-planner-data.json` (>2k entries) |
| Full-file `ipcRenderer.invoke` `Uint8Array` PDF transfer | Double/triple RAM usage & slow open | Stream via custom `protocol.handle` with HTTP `206` byte ranges | Textbooks >50–100 MB |

## Security Mistakes

| Mistake | Risk | Prevention |
|---------|------|------------|
| Unescaped `customTextRenderer` string passed to `child.innerHTML` (`TextLayer.js:147`) | XSS inside Electron renderer from crafted PDF text containing `<img onerror=...>` or `<script>` — plus broken rendering of `<int>` / `<div>` in legitimate CS PDFs | HTML-escape every literal text slice before wrapping matches in `<mark>`, or render highlight overlays via absolute rects without mutating `innerHTML` |
| Unchecked `AnnotationLayer` links with missing `will-navigate` / `setWindowOpenHandler` | Clicking a malicious/external link inside a PDF navigates the Electron window away or opens unexpected child windows | Add `will-navigate` origin guard + `setWindowOpenHandler` allowing only `http:`/`https:` via `shell.openExternal` |
| Unvalidated `file:getPdfUrl` / custom protocol accepting arbitrary paths (`electron/main.ts:499-501`) | Path traversal / arbitrary local file read from renderer | Key custom protocol URLs strictly by numeric `fileId` resolved against `db.data.fileEntries` (and verify `.pdf` extension + canonical path) |
| Keeping `webSecurity: false` globally (`electron/main.ts:795`) | Removes SOP/CORS boundaries across the whole app | Remove `webSecurity: false` once both PDFs and videos stream via the privileged custom protocol |

## UX Pitfalls

| Pitfall | User Impact | Better Approach |
|---------|-------------|-----------------|
| Scroll position jumps when zooming or toggling Fit-Width ↔ Fit-Page | User loses their exact reading line on a 200-page textbook | Capture normalized scroll anchor `(pageNumber, offsetRatioWithinPage)` before zoom/mode change and restore `scrollTop` after layout recalculates |
| Page-jump input validates eagerly on every keystroke | User cannot backspace `"12"` to type `"25"` (snaps back to `"1"` immediately) | Keep separate draft string state; commit & clamp `[1, numPages]` only on `Enter` or `blur`; revert on `Escape` |
| Active `Ctrl+F` match scrolls under the sticky toolbar | User presses `Enter` and cannot see the matched word | Scroll match into view with `scrollMarginTop` / explicit offset accounting for toolbar height (`40px` + search bar height) |
| Highlight contrast invisible or obscuring text | Yellow-on-white unreadable or solid `background` covers canvas letters | Use semi-transparent highlights (`rgba(250, 204, 21, 0.38)` / active `rgba(249, 115, 22, 0.62)`) with `color: transparent` on `.textLayer` marks |
| `Ctrl+F` doesn't pre-fill selected PDF text or allow `Shift+Enter` backwards | Slower keyboard-only study flow | Pre-fill search input if `window.getSelection()` is non-empty when pressing `Ctrl+F`; support `Enter` (next) and `Shift+Enter` (prev) |
| Minimized popup in `VideoPlayer.tsx:647` shows literal `'PDF Document'` | Hard to tell which PDF is minimized | Reuse `getDisplayName(activePdf)` |
| Losing reading layout / page when toggling Fit-Width ↔ Fit-Page or switching split direction (`row` ↔ `col`) | Currently `PdfViewer.tsx:26` sets `#view=Fit` (`col`) vs `#view=FitH` (`row`) | Preserve automatic default (`col` → Fit Page, `row` → Fit Width) until the user manually overrides zoom/fit |
| Popup PDF overlaps top-right `VideoPlayer` controls or goes off-screen on window un-maximize | User loses drag handle to move/close popup | Clamp `popupPos` on drag end **and** on `window.resize` / fullscreen exit |

## "Looks Done But Isn't" Checklist

- [ ] **Packaged NSIS Build Tested (Not Just Dev Server):** Verify PDF loading, worker, CMaps, fonts, search, and scrolling inside `release/win-unpacked/Study Planner.exe` with zero internet connection (airplane mode / network disconnected).
- [ ] **Real Web Worker Confirmed:** Confirm DevTools Console does **not** log `"Setting up fake worker."` and check that `pdfjs.version` matches the loaded worker file version.
- [ ] **Special-Character Filenames:** Open PDFs with `#`, `?`, `%`, spaces, parentheses, long Windows paths, and non-ASCII characters (e.g., `C# & 100% Guide (v2)?.pdf`).
- [ ] **200+ Page Textbook Stress Test:** Scroll top-to-bottom at 150% zoom alongside an actively playing 1080p video; confirm RAM stays bounded (no linear leak) and video doesn't stutter.
- [ ] **Windows HiDPI Scaling:** Test at 125% / 150% / 200% Windows display scale (`devicePixelRatio` capped at `2`).
- [ ] **Text Selection in ALL 3 Modes:** Select and `Ctrl+C` copy text inside Standalone PDF, Split View `PdfViewer`, and Popup `PdfViewer` (verifying `VideoPlayer.tsx:839` `select-none` does not block it).
- [ ] **`Ctrl+F` Edge Cases:** Verify `Ctrl+F` opens search (never toggles fullscreen), `C++`/`f(x)`/`(` do not crash, `<int>`/`<div>`/`a & b` render literally with no HTML injection, `Enter`/`Shift+Enter` cycle matches without wiping selection or freezing, and matches on unmounted virtualized pages are found and jumped to.
- [ ] **Input Focus Isolation:** Type `space`, `k`, `j`, `l`, `h`, `;`, `n`, `p`, `f`, `m`, `ArrowLeft`, `ArrowRight` inside search bar, page-jump input, and VideoPlayer completion-modal reminder input — including with `VideoPopup` open in `StandalonePdfViewer`!
- [ ] **Focus-Independent Arrow Scrolling:** Click video pane, click toolbar, click PDF text, then tap & hold `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`/`Home`/`End` — confirm PDF scrolls smoothly every time while `Shift+ArrowUp`/`Shift+ArrowDown` adjusts volume (clearing `isMuted`).
- [ ] **Key-Hold Release / Alt-Tab:** Hold `ArrowDown`, Alt-Tab away, release key, Alt-Tab back — confirm PDF stops scrolling immediately (no stuck `pressedKeys`).
- [ ] **No `scroll-behavior: smooth` Conflict:** Verify held `ArrowDown` moves smoothly with constant frame-rate-independent velocity on both 60 Hz and high-refresh monitors with zero jitter.
- [ ] **`Escape` Priority Chain:** With search bar open → `Escape` closes search only; with dropdown open → closes dropdown only; with PDF open and no overlay → closes PDF; with no PDF open → exits player.
- [ ] **Fullscreen & Back-Nav Matrix:** Standalone (fullscreen) → Split View stays fullscreen; PDF → another PDF stays fullscreen; Video → Next Video stays fullscreen and doesn't leak old `activePdf` or corrupt watch progress; clicking Back always returns to Course Detail/Dashboard (never blank black screen).
- [ ] **Popup/Divider Drag & `ResizeObserver`:** Drag divider rapidly and resize popup corner (releasing mouse *outside* popup) — zero white flashes, zero scrollbar oscillation, header inputs do not trigger drag.
- [ ] **PDF Links Safety:** Click an internal TOC link (jumps correctly even if target page was unmounted) and an external `https://` link (opens safely in OS browser or blocked — never replaces Study Planner UI).
- [ ] **Offline CMap / Font Test:** Open a PDF using non-Latin glyphs (CJK / Greek math / CID Type0 fonts) offline and verify glyphs render cleanly.
- [ ] **Typecheck Gate:** Run strict `tsc --noEmit` directly on `src` (not masked by `tsconfig.node.json`'s `TS6310`) and verify zero new errors.

## Recovery Strategies

| Pitfall | Recovery Cost | Recovery Steps |
|---------|---------------|----------------|
| Dual `pdfjs-dist` version mismatch | LOW | Remove duplicate top-level `pdfjs-dist` (or pin `"4.8.69"`), delete `node_modules` + lock entry, clean `npm install`, rebuild worker copy |
| `pdf.worker.min.mjs` blocked in `app.asar` / `file://` | MEDIUM | Move worker/CMaps/fonts to custom privileged `app://` protocol handler (or `public/pdfjs/` + `asarUnpack` + `workerPort`) |
| `file:///` `#`/`?`/`%` / Range request failures | MEDIUM | Switch `file:getPdfUrl` / `file:getVideoUrl` to custom `protocol.handle` keyed by `fileId` with HTTP `206` byte ranges |
| Renderer OOM on 200+ page PDF | HIGH (if retrofitted) | Introduce virtualized page window + aspect-ratio placeholders + `dpr` cap; refactor search to query `pdf.getPage(n).getTextContent()` instead of DOM |
| `customTextRenderer` XSS / broken `<mark>` / selection wipe | MEDIUM | Replace with HTML-escaped string + memoized renderer on query only (or switch to separate highlight-rect overlay layer below `.textLayer`) |
| Stale closures / `Ctrl+F` / `Escape` / stuck keys | MEDIUM | Centralize keyboard controller with `isEditableTarget` guard, modifier checks, `Escape` priority stack, and `blur`/`visibilitychange` key-set clearing |
| Fullscreen inversion & blank Back screen | LOW | Add `window:setFullscreen(boolean)` IPC, sync initial `isFullscreen`, deduplicate consecutive player entries in `appStore.ts:viewHistory` |

## Pitfall-to-Phase Mapping

| Pitfall | Prevention Phase | Verification |
|---------|------------------|--------------|
| P1: Dual `pdfjs-dist` version mismatch (`4.8.69` vs `4.10.38`) | Phase 1: Foundation & Packaging | Single `pdfjs-dist` copy in `node_modules`; `pdfjs.version` equals worker version; `app.asar.unpacked` free of unused canvas binaries |
| P2: Worker loading on `file://` / `app.asar` / fake worker / offline CMaps | Phase 1: Foundation & Packaging | Packaged `.exe` loads PDFs offline with zero `"Setting up fake worker"` warning and renders CID/math fonts |
| P3: Unencoded `file:///` URLs (`#`, `?`, `%`) & missing HTTP `206` Ranges | Phase 1: Foundation & Packaging | `C# & 100%?.pdf` opens cleanly; 150 MB PDF streams page 1 immediately; `<Document>` does not reload on video `timeUpdate` |
| P4: Memory / GPU canvas crashes on 200+ page PDFs | Phase 2: Shared Virtualized Renderer | 200-page PDF scrolls at bounded RAM with ≤5 mounted canvases and `dpr` capped at `2` |
| P5: `TextLayer` CSS, `select-none`, `AnnotationLayer` link safety | Phase 2: Shared Virtualized Renderer (+ Phase 1 link guards) | Text selection works in Standalone, Split, and Popup; internal TOC links jump properly; external links never replace app window |
| P6: `customTextRenderer` XSS, regex crash, selection wipe | Phase 3: Reading Controls & `Ctrl+F` Search | Searching `(`, `C++`, `<int>`, `a & b` succeeds safely; active match cycling keeps text selection intact; finds hits on unmounted pages |
| P7: `Ctrl+F` fullscreen clash, input-focus leaks, stale closures, `Escape` priority | Phase 4: Keyboard Engine & Viewer Integration | All shortcut matrix checks pass across `VideoPlayer`, `StandalonePdfViewer`, and `VideoPopup` |
| P8: `scroll-behavior: smooth` fighting `rAF` held-key loop | Phase 4: Keyboard Engine & Viewer Integration | Smooth dt-normalized hold scroll stops instantly on release / Alt-Tab / wheel; no page-indicator flicker |
| P9: Fullscreen inversion & blank Back navigation | Phase 4: Keyboard Engine & Viewer Integration | Fullscreen stays active across Standalone → Split and item switches; Back never hits blank screen |
| P10: Popup drag, divider resize & `ResizeObserver` feedback loop | Phase 2 (`ResizeObserver` & gutter) + Phase 4 (popup/divider) | Dragging divider / resizing popup shows zero white canvas flashes, zero scrollbar oscillation, clamped viewport bounds |

## Sources

### Verified Local Codebase & Installed Packages (HIGH confidence)
- `package.json:19-22,45,48` — `build.files` (no `asarUnpack`), `pdfjs-dist: ^4.10.38`, `react-pdf: ^9.2.1`
- `package-lock.json` — duplicate `node_modules/pdfjs-dist` (`4.10.38`) and `node_modules/react-pdf/node_modules/pdfjs-dist` (`4.8.69`)
- `node_modules/react-pdf/package.json` — exact `pdfjs-dist: "4.8.69"` pin & CSS `exports` map (`./dist/Page/TextLayer.css`, `./dist/Page/AnnotationLayer.css`)
- `node_modules/react-pdf/dist/esm/Document.js:65-95` — memoization warnings & `scrollIntoView()` internal link handler
- `node_modules/react-pdf/dist/esm/Page.js:48-65,180,188,232-238` — `pageKey` remount behavior, `renderAnnotationLayer = true` default, `min-content`
- `node_modules/react-pdf/dist/esm/Page/Canvas.js:47-84` — `scale * devicePixelRatio`, `visibility: 'hidden'`, unmount zeroing
- `node_modules/react-pdf/dist/esm/Page/TextLayer.js:23,112-166` — `--react-pdf-text-layer` check, `child.innerHTML = content`, `useLayoutEffect` rebuild deps, `index` tracking
- `node_modules/react-pdf/dist/esm/Page/TextLayer.css:1-119` — `.textLayer :is(span, br)` `position: absolute`, absence of `user-select: text`
- `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs:856-875,1086-1094,9741,11183,11219,12033-12236` — `apiVersion: "4.8.69"`, `isValidFetchUrl`, `XMLHttpRequest` fallback, `allowRangeRequests`, `_isSameOrigin` `"null"` check, `_createCDNWrapper` `blob:` wrapper, silent `_setupFakeWorker` fallback, `workerPort` support
- `src/components/VideoPlayer.tsx:96-123,126-162,180-191,213,340-377,647,660-704,783-789,839,842`
- `src/components/PdfViewer.tsx:26,41-51`
- `src/components/StandalonePdfViewer.tsx:31-58,88-99,143-146,154,181,192-206,224,325`
- `src/stores/appStore.ts:71-78,193-194,209,232-233,243,330-342`
- `src/index.css:11-15,27-30`
- `src/App.tsx:73,85`
- `electron/main.ts:495-501,638-644,777-823`
- `vite.config.ts:4,34`
- `.planning/codebase/CONCERNS.md` — `TS6310`, `70.83 MB` unpacked canvas binaries, `webSecurity: false`, 5s sync JSON writes

### External Web Research Cross-Checked Against Installed Code (MEDIUM confidence)
- Electron `file://` / `app.asar` `.mjs` module worker MIME rejections and `asarUnpack` / custom `protocol.handle` mitigations (note: discarded inaccurate web snippet advising `window.location.origin + '/pdf.worker.min.mjs'` because `origin` is `"null"` on `file://`).
- `react-pdf` v9 `customTextRenderer` + Tailwind CSS conflicts (note: discarded inaccurate web snippet returning JSX `<mark>` elements because `react-pdf` 9.2.1 `TextLayer.js:147` writes directly to `child.innerHTML`).
- `pdfjs-dist` v4 `#` / `%` URL encoding & `file://` Range request limitations (confirmed directly against `pdf.mjs:1086-1094,9741`).

---
*Pitfalls research for: Study Planner PDF viewer migration (`react-pdf` 9.2.1 / `pdfjs-dist` 4.x / Electron 33 / Vite 6)*
*Researched: 2026-12-27*
