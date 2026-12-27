# Stack Research

**Domain:** Offline-first Electron desktop PDF viewer (`react-pdf` / `pdfjs-dist` replacing Chromium `<iframe src="file:///...">`)
**Researched:** 2026-12-27
**Confidence:** HIGH (on-disk dependency, API, CSS, and build facts verified directly; Electron `app.asar` + Windows `file://` `.mjs` module worker execution flagged MEDIUM/LOW pending packaged runtime smoke test)

> **Scope note:** Covers only what is needed to configure, bundle, and run `react-pdf` `9.2.1` + `pdfjs-dist` offline in this existing Electron `33.4.11` / Vite `6.4.3` / React `18.3.1` / TypeScript `5.9.3` / Tailwind `3.4.19` / `electron-builder` `25.1.8` Windows x64 app. Existing unrelated stack (Zustand, reminders, routines, `ffprobe`, Factory Reset edits, Expo stubs) is intentionally omitted.

## Critical Finding: Pre-Existing `pdfjs-dist` Version Mismatch

Verified via `npm ls pdfjs-dist react-pdf` and direct inspection of `node_modules/`:

```
study-planner@1.0.0
+-- pdfjs-dist@4.10.38          (top-level, from package.json "^4.10.38")
`-- react-pdf@9.2.1
  `-- pdfjs-dist@4.8.69         (nested, pinned exact "pdfjs-dist": "4.8.69" by react-pdf@9.2.1)
```

- `react-pdf@9.2.1` imports `'pdfjs-dist'` from inside `node_modules/react-pdf/dist/esm/`, resolving to **`4.8.69`** (`apiVersion: "4.8.69"` verified in `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs`).
- Any import in `src/` referencing `'pdfjs-dist/build/pdf.worker.min.mjs'` resolves to top-level **`4.10.38`** (`worker` contains `"4.10.38"`).
- `pdf.worker.mjs` throws at startup if `apiVersion !== workerVersion`:
  `Error: The API version "4.8.69" does not match the Worker version "4.10.38".`
- Side effect already visible in `release/win-unpacked/resources/app.asar.unpacked/node_modules/`: **both** native Node optional dependencies (`canvas` from `4.8.69` and `@napi-rs/canvas` from `4.10.38`) are being unpacked into the Windows release even though the browser renderer never uses either.

**Required fix:** Pin `"pdfjs-dist": "4.8.69"` (exact, no `^`) in `package.json` so npm deduplicates to a single `4.8.69` copy matching `react-pdf@9.2.1`. *(Confidence: HIGH — directly verified on disk.)*

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended | Confidence |
|------------|---------|---------|-----------------|------------|
| `react-pdf` | `9.2.1` (exact, installed) | React wrapper for PDF.js (`Document`, `Page`, `pdfjs`, `TextLayer`, `AnnotationLayer`) | Already declared/locked; supports React 18 (`peerDependencies` allows `^18.0.0`) and Chromium ≥ 119 (Electron 33 ships Chromium `130.0.6723.191`). Avoids rewriting PDF lifecycle, cancellation, link service, and layer sync. | HIGH |
| `pdfjs-dist` | `4.8.69` (pin exact; currently `4.10.38` top-level) | Underlying PDF parser, renderer, worker, `cmaps/`, and `standard_fonts/` | Exact version pinned by `react-pdf@9.2.1` (`"dependencies": { "pdfjs-dist": "4.8.69" }`). Eliminates the `4.8.69` vs `4.10.38` worker crash, duplicate `node_modules` copy, and `@napi-rs/canvas` bloat. | HIGH |
| Modern ES module worker (`pdf.worker.min.mjs`) | `4.8.69` (`1.31 MiB` minified) | Off-main-thread PDF parsing & rendering | Verified self-contained (0 static imports, 0 dynamic imports, 0 `import.meta`, trailing `export { ... }`). `pdf.mjs` spawns `new Worker(workerSrc, { type: "module" })`. Electron 33 Chromium 130 supports modern build features (`Promise.withResolvers`, `.at()`), so legacy worker is unnecessary. | HIGH |
| Electron runtime | `33.4.11` (Chromium `130.0.6723.191`, Node `20.18.3`) | Desktop shell, IPC, `file://` renderer | Already installed. Chromium 130 supports ES module workers, `Promise.withResolvers`, and `CSS.highlights` API (`Highlight`/`Range`) for zero-XSS search highlighting. *(Note: Electron 33 is EoS upstream; upgrade is out of scope for this milestone.)* | MEDIUM |
| Vite | `6.4.3` (installed) + `vite-plugin-electron-renderer` `0.14.7` | Renderer bundler & dev server | `vite-plugin-electron-renderer`'s `adaptElectron()` already sets `config.base ??= './'` (verified in `dist/index.html` → `./assets/index-*.js`), enabling relative asset URLs under `file://`. | HIGH |

### Supporting Libraries

| Library | Version | Purpose | When to Use | Confidence |
|---------|---------|---------|-----------------|------------|
| `@tanstack/react-virtual` | `^3.x` (React 18 compatible) | Vertical page virtualization with dynamic height measurement (`measureElement`) | **Recommended** for continuous vertical scroll on 100+ page textbooks/slides alongside concurrent `<video>` decoding. Handles variable page aspect ratios, zoom recalculations, `overscan: 2`, and `scrollToIndex` cleanly using native `scrollTop` (so `requestAnimationFrame` arrow-key scrolling works directly). | MEDIUM |
| Custom Vite plugin (`node:fs` `cpSync` + dev middleware) | Zero packages (built into `vite.config.ts`) | Copies `cmaps/` (169 files, `1.11 MiB`) and `standard_fonts/` (16 files, `0.74 MiB`) into `dist/` and serves them at `/cmaps/` and `/standard_fonts/` in dev | **Recommended** over adding a copy plugin — zero new devDependencies, stays locked to `node_modules/pdfjs-dist`, works identically offline in `vite dev` and `vite build`, and outputs directly into `dist/` which `package.json` `build.files` includes. | HIGH |
| `src/vite-env.d.ts` | Zero packages (`/// <reference types="vite/client" />`) | Vite asset/query module types for TypeScript | **Optional/recommended** if using `?url` worker imports (no `.d.ts` currently exists in `src/`, so `npx tsc --noEmit` with `strict: true` would otherwise throw `TS2307`). Not strictly needed for `new URL(..., import.meta.url)`. | HIGH |
| Native `CSS.highlights` + `requestAnimationFrame` scroll loop | Zero packages (Chromium 130 built-in) | Smooth continuous `ArrowUp`/`ArrowDown` scrolling + `Ctrl+F` match highlighting | Always use instead of smooth-scroll packages or HTML-string highlighters. `CSS.highlights` avoids `TextLayer.js`'s `child.innerHTML` injection sink and avoids re-streaming the entire text layer on every search keystroke. | MEDIUM |

### Development Tools

| Tool | Purpose | Notes |
|------|---------|-------|
| `npx tsc --noEmit` | Type-check `src` and `electron` | No `tsc` npm script exists yet; uses `"moduleResolution": "bundler"` so `react-pdf`'s `"exports"` map resolves cleanly. |
| `npm run build` (`vite build && electron-builder`) | Production bundle + Windows NSIS build | Inspect `dist/assets/` for emitted `pdf.worker.min-*.mjs`, `dist/cmaps/`, and `dist/standard_fonts/`. |
| Packaged `release/win-unpacked/Study Planner.exe` | Runtime smoke test (mandatory gate) | Must test with **network disabled** to confirm offline worker spawn, cMap/font XHR load, and `file:///` PDF loading inside `app.asar`. |

## Installation

```bash
# 1. Align pdfjs-dist with react-pdf@9.2.1's exact dependency (removes 4.10.38 mismatch + duplicate install)
npm install pdfjs-dist@4.8.69 --save-exact

# 2. Recommended virtualization helper for 100+ page continuous PDF scrolling
npm install @tanstack/react-virtual

# 3. Verify single pdfjs-dist tree (must show deduped 4.8.69, NOT two versions)
npm ls pdfjs-dist react-pdf

# 4. Optional only if preferring a plugin over the inline Vite cpSync plugin:
# npm install -D vite-plugin-static-copy@^4.1.1
```

## Exact Configuration Blueprint

### 1. Worker Bundling (Vite 6 — Dev & Packaged Electron)

**Recommended primary pattern** (matches `node_modules/react-pdf/README.md`, verified against `pdf.mjs`):

```ts
// src/lib/pdfWorker.ts (import once before rendering <Document />)
import { pdfjs } from 'react-pdf';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();
```

**Why this works offline in both environments:**
- **Dev (`http://localhost:5173`):** Vite rewrites the URL to serve the local `pdf.worker.min.mjs` module from the dev server.
- **Packaged (`file:///.../app.asar/dist/index.html`):** `pdf.worker.min.mjs` is `1.31 MiB` (far above Vite's default `4096`-byte `assetsInlineLimit`), so Vite emits it as `dist/assets/pdf.worker.min-<hash>.mjs` (never base64-inlined). At runtime `import.meta.url` points to `dist/assets/index-<hash>.js`, so `new URL(...)` resolves to an absolute `file:///.../app.asar/dist/assets/pdf.worker.min-<hash>.mjs` URL with zero ambiguity against `document.baseURI`.
- **Same-origin check:** Under `file://`, `window.location.origin` and the worker URL origin are both `"null"`, so `PDFWorker._isSameOrigin` returns `true` and `pdf.mjs` calls `new Worker(workerSrc, { type: "module" })` directly without a blob CDN wrapper.
- **Confidence:** HIGH for Vite emission and `pdf.mjs` behavior; **LOW** for Windows `file://` `.mjs` MIME-type + `app.asar` module-worker loading until smoke-tested in `release/win-unpacked/Study Planner.exe`.

**Fallback if packaged Windows `file://` rejects `.mjs` MIME type or `app.asar` worker URL:**
1. **Emit as `.js` via Vite `?worker` / static copy** — copy `pdf.worker.min.mjs` to `dist/pdf.worker.min.js` (or construct via `workerPort = new Worker(new URL('.../pdf.worker.min.js', import.meta.url), { type: 'module' })`), since Windows universally maps `.js` to `text/javascript` whereas `.mjs` occasionally hits missing registry MIME entries.
2. **If `app.asar` specifically blocks `new Worker()`** — add `"asarUnpack": ["dist/assets/pdf.worker.min-*.mjs"]` (or `"dist/pdf.worker.min.js"`) in `package.json` `build` and pass the unpacked path via preload IPC, **or** read worker source via main-process `fs` IPC into a `Blob` URL (`type: 'text/javascript'`) and pass `GlobalWorkerOptions.workerPort` / `workerSrc`. *(Verified `pdf.mjs` accepts `GlobalWorkerOptions.workerPort` directly via `PDFWorker.fromPort`.)*

### 2. CSS Layers (`TextLayer.css` & `AnnotationLayer.css`) & Tailwind 3 Interaction

Import once alongside `pdfWorker.ts`:

```ts
import 'react-pdf/dist/Page/TextLayer.css';
import 'react-pdf/dist/Page/AnnotationLayer.css';
```

- **Verified exports quirk:** `node_modules/react-pdf/dist/Page/TextLayer.css` does **not** physically exist on disk — it resolves via `react-pdf/package.json` `"exports"` to `dist/esm/Page/TextLayer.css` (and `AnnotationLayer.css` → `dist/esm/Page/AnnotationLayer.css`). Vite 6 and `tsconfig.json` `"moduleResolution": "bundler"` support this natively.
- **Runtime guard:** Both `TextLayer.js` and `AnnotationLayer.js` check `getComputedStyle(document.body).getPropertyValue('--react-pdf-text-layer') === '1'` / `'--react-pdf-annotation-layer' === '1'` and warn if omitted.
- **Tailwind 3 & `src/index.css` compatibility:** `src/index.css` has an unlayered `* { margin: 0; padding: 0; box-sizing: border-box; }` reset (`(0,0,0)` specificity). Class selectors in `TextLayer.css` / `AnnotationLayer.css` (e.g., `.textLayer .highlight`, `.annotationLayer section`, `.textLayer :is(span, br)`) have higher specificity and win. Do **not** wrap `.textLayer` spans with global utility resets that alter `line-height: 1`, `position: absolute`, `white-space: pre`, or `transform-origin: 0 0`. If annotation borders/inputs look shifted, scope `box-sizing: content-box` inside a `.pdf-viewer-root` exception rather than globally.
- **Security note on `customTextRenderer`:** Verified in `node_modules/react-pdf/dist/esm/Page/TextLayer.js:143` — `react-pdf@9.2.1` requires `customTextRenderer` to return a `string` (NOT React JSX elements) and assigns it directly to `child.innerHTML`. If `customTextRenderer` is used for search highlighting, **HTML-escape `item.str` (`&`, `<`, `>`, `"`, `'`)** and escape RegExp metacharacters in the query, and debounce input (changing `customTextRenderer` re-runs the entire `TextLayer` `useLayoutEffect` and re-streams text content). Better: use Chromium 130's `CSS.highlights` API over rendered `.textLayer` DOM text nodes. *(Confidence: HIGH — read directly from `TextLayer.js`.)*

### 3. Offline `cMaps` & `standard_fonts`

Verified directly in `node_modules/react-pdf/node_modules/pdfjs-dist` (`4.8.69`):
- `cmaps/`: **169 files**, `1,167,747` bytes (`1.11 MiB`) — binary packed `.bcmap` files for CJK / non-Latin PDFs (`cMapPacked: true`).
- `standard_fonts/`: **16 files**, `780,306` bytes (`0.74 MiB`) — Foxit/Liberation fallbacks for non-embedded PDF base-14 fonts (`Courier`, `Helvetica`, `Times`, `Symbol`, `ZapfDingbats`).
- Total footprint: **`1.86 MiB`**. (Byte-for-byte identical between `4.8.69` and `4.10.38`; no `wasm/` directory exists in `pdfjs-dist` 4.x.)

**Recommended zero-dependency Vite plugin in `vite.config.ts`:**
- Copy `node_modules/pdfjs-dist/cmaps` → `dist/cmaps` and `node_modules/pdfjs-dist/standard_fonts` → `dist/standard_fonts` inside `closeBundle()` (using `fs.cpSync`).
- Serve `/cmaps/*` and `/standard_fonts/*` directly from `node_modules/pdfjs-dist/` in `configureServer()` middleware so `http://localhost:5173` dev works identically without copying binaries into git or `public/`.
- *(Alternative: `vite-plugin-static-copy` `^4.1.1` — explicitly supports Vite 6 via `peerDependencies: { "vite": "^6.0.0 || ^7.0.0 || ^8.0.0" }`.)*

**Exact `<Document options={...}>` configuration (MUST be memoized/constant):**

```ts
// Module-level or useMemo([]) — Document.js reloads the entire PDF whenever `options` reference changes!
export const PDF_DOCUMENT_OPTIONS = {
  cMapUrl: new URL('./cmaps/', window.location.href).href,
  cMapPacked: true,
  standardFontDataUrl: new URL('./standard_fonts/', window.location.href).href,
} as const;
```

- **Critical bug to avoid:** Do **not** use `` `${window.location.origin}/cmaps/` `` — under `file://`, `window.location.origin` is the literal string `"null"`, producing `"null/cmaps/"`.
- **How `pdf.mjs` fetches them:** Verified in `pdf.mjs` — `isValidFetchUrl` returns `true` only for `http:`/`https:`.
  - In dev (`http://localhost:5173`): `useWorkerFetch` defaults to `true` and worker uses `fetch()`.
  - In packaged Electron (`file://`): `isValidFetchUrl` returns `false`, so `useWorkerFetch` defaults to `false` and main thread uses `DOMCMapReaderFactory` / `DOMStandardFontDataFactory` via `XMLHttpRequest` (`status === 200 || status === 0`). Trailing `/` is required because `pdf.mjs` concatenates `this.baseUrl + name + ".bcmap"` and `` `${this.baseUrl}${filename}` `` directly. *(Confidence: HIGH.)*

### 4. Local `file:///` PDF Loading, CORS & `ArrayBuffer` vs URL

Verified in `electron/main.ts`: `nodeIntegration: false`, `contextIsolation: true`, `webSecurity: false`, `file:getPdfUrl` returns `` `file:///${filePath.replace(/\\/g, '/')}` ``. Because Node integration is disabled, `pdf.mjs` sets `isNodeJS = false`.

- **Recommended primary: `file:///` URL** (passed as string or `{ url }`), fixing `electron/main.ts:495` to use `pathToFileURL(filePath).href` from `node:url`.
  - **Why:** Current `file:getPdfUrl` does **not** percent-encode `#`, `%`, `?`, or special characters (e.g., `C:\Course\C# Notes 100%.pdf` truncates at `#`). `pathToFileURL` fixes all Windows path encoding edge cases. Passing a `file:///` URL avoids copying 50–200 MB textbook buffers across Electron IPC structured clone and keeps renderer memory lean. `pdf.mjs` sees `isValidFetchUrl('file:///...') === false` and uses `PDFNetworkStream` (`XMLHttpRequest`), which works with `webSecurity: false` and treats `status === 0` as local file errors only on missing file (`MissingPDFException`).
  - **Tradeoff:** `file:///` XHR does not support HTTP Range chunking, so Chromium reads the whole local PDF once into memory; for typical course PDFs (1–100 MB) this is still faster and lighter than IPC `fs.readFile` duplication.
- **Fallback (if `file:///` ever fails, e.g., future `webSecurity: true`):** IPC handler `file:readPdfBytes` returning `Uint8Array`, passed as `file={{ data: bytesCopy }}`.
  - **Detached `ArrayBuffer` rule:** `pdfjs-dist` **transfers** the underlying `ArrayBuffer` to its worker via `postMessage`, detaching the original buffer (`byteLength === 0`). Always clone (`new Uint8Array(bytes.buffer.slice(0))`) per `<Document>` load to avoid `Cannot perform Construct on a detached ArrayBuffer` crashes on React re-renders or StrictMode double-mounts.
- **Ignore `react-pdf`'s console warning on `file://`:** `Document.js` calls `displayCORSWarning()` and `index.js` calls `displayWorkerWarning()` whenever `window.location.protocol === 'file:'` — these are unconditional `warning(!isLocalFileSystem, ...)` dev messages, not runtime failures.

### 5. Impact of `package.json` `build.files` (`["dist/**/*", "dist-electron/**/*"]`)

Two verified `electron-builder` `25.1.8` behaviors affect this stack:

1. **Assets inside `dist/` are included automatically:** `dist/assets/pdf.worker.min-*.mjs`, `dist/cmaps/*`, and `dist/standard_fonts/*` are packed into `resources/app.asar/dist/` with zero changes to `build.files`.
2. **`build.files` does NOT exclude production `dependencies`'s `node_modules/`:** Verified in `release/win-unpacked/resources/app.asar.unpacked/node_modules/` (current `app.asar` is `103.5 MB`) — `electron-builder` automatically packages all `package.json` `"dependencies"` and unpacks native binaries (`canvas/build/Release/canvas.node` + DLLs from `4.8.69`, and `@napi-rs/canvas-win32-x64-msvc` from `4.10.38`).
   - Pinning `pdfjs-dist` to `4.8.69` immediately removes `@napi-rs/canvas` from the installer.
   - Because Vite bundles `react-pdf` and `pdfjs-dist` into `dist/`, adding `"!**/node_modules/canvas/**"` (or moving pure renderer deps to `devDependencies` after verifying no main-process `require`) removes unused native `canvas` DLLs and `pdfjs-dist` duplicates from the installer. *(Flag as an optional packaging optimization, not a blocker.)*

## Alternatives Considered

| Recommended | Alternative | When to Use Alternative |
|-------------|-------------|-------------------------|
| `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()` | `import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'` | Equally valid Vite 6 pattern; prefer `?url` if you want an explicit static asset import (requires adding `src/vite-env.d.ts` with `/// <reference types="vite/client" />` so `tsc --noEmit` passes). |
| Zero-dependency Vite `cpSync` + dev middleware plugin | `vite-plugin-static-copy` (`^4.1.1`) | Use if you prefer declarative config over ~20 lines of `node:fs` code in `vite.config.ts` and don't mind adding a devDependency. |
| `@tanstack/react-virtual` (`^3.x`) | Zero-package `IntersectionObserver` windowing | Use zero-package windowing only if course PDFs are small/uniform (< 40 pages). For 100+ page textbooks with variable aspect ratios, zoom changes, jump-to-page, and search scroll-to-match, `@tanstack/react-virtual` prevents scroll-offset jitter. |
| `file:///` URL (`pathToFileURL`) | IPC `fs.readFile` → `Uint8Array` | Use IPC bytes only if `webSecurity` is turned back on without registering a custom protocol, or as a targeted fallback for problematic filenames. |
| `file:///` URL (`webSecurity: false`, existing) | Custom privileged protocol (`protocol.registerSchemesAsPrivileged` + `protocol.handle` + `net.fetch` / range stream) | Use when hardening Electron security (`webSecurity: true`) or if 200+ MB PDFs need true HTTP 206 byte-range streaming. |

## What NOT to Use

| Avoid | Why | Use Instead |
|-------|-----|-------------|
| CDN `workerSrc` / `cMapUrl` / `standardFontDataUrl` (`unpkg`, `cdnjs`, `jsdelivr`) | Breaks completely offline (violates Study Planner's offline-first Windows requirement) and adds external network dependency. | Local Vite-bundled `pdf.worker.min.mjs` + `dist/cmaps/` + `dist/standard_fonts/`. |
| Top-level `pdfjs-dist@4.10.38` alongside `react-pdf@9.2.1` | Runtime crash: `API version "4.8.69" does not match the Worker version "4.10.38"`. Also duplicates `node_modules` and ships `@napi-rs/canvas` in `app.asar.unpacked`. | Pin `"pdfjs-dist": "4.8.69"` (exact). |
| Deep import `'react-pdf/node_modules/pdfjs-dist/...'` | Fragile workaround; breaks the moment npm hoists `pdfjs-dist` to root `node_modules/`. | Pin `"pdfjs-dist": "4.8.69"` and import `'pdfjs-dist/build/pdf.worker.min.mjs'`. |
| Upgrading to `react-pdf@10.x` | Major breaking change outside milestone scope; `react-pdf` 10+ moves to newer PDF.js/React expectations while `9.2.1` is already installed and matches React 18 / Chromium 130. | Stay on `react-pdf@9.2.1` + `pdfjs-dist@4.8.69`. |
| `react-pdf/dist/esm/pdf.worker.entry.js` (fake worker) | Runs full PDF parsing on the main renderer thread — freezes UI scrolling and concurrent `<video>` playback on large PDFs. | Real module Web Worker via `GlobalWorkerOptions.workerSrc` (or `workerPort`). |
| `pdfjs-dist/legacy/build/pdf.worker.min.mjs` | Larger/slower polyfilled build; unnecessary because Electron 33 ships Chromium 130 (`react-pdf@9` only needs Chrome ≥ 119). | Modern `pdfjs-dist/build/pdf.worker.min.mjs`. |
| `` `${window.location.origin}/cmaps/` `` | Evaluates to `"null/cmaps/"` under `file://` in packaged Electron, silently breaking CJK/non-embedded fonts. | `new URL('./cmaps/', window.location.href).href`. |
| Inline object literal `<Document options={{ cMapUrl: ... }} />` | Verified in `Document.js`: `loadDocument` effect depends on `[options, pdfDispatch, source]`, so inline literals destroy and reload the entire PDF on every React re-render. | Module-level constant or `useMemo(..., [])`. |
| Raw HTML string concatenation in `customTextRenderer` | `TextLayer.js` assigns the returned string straight to `child.innerHTML`; unescaped PDF text creates an XSS vector (even worse while `webSecurity: false` is set) and returning JSX fails TypeScript/runtime. | Chromium 130 `CSS.highlights` API, or strictly HTML-escaped + RegExp-escaped strings with debounced search. |
| Raw `` `file:///${filePath.replace(/\\/g, '/')}` `` for arbitrary Windows filenames | Breaks on `#`, `%`, `?` characters in folder or PDF names. | `pathToFileURL(filePath).href` in `electron/main.ts`. |
| Passing un-cloned `ArrayBuffer` / `Uint8Array` to `<Document file={{ data }} />` | PDF.js transfers and detaches the `ArrayBuffer` on first worker send, throwing `detached ArrayBuffer` on re-render or StrictMode remount. | `file:///` URL (preferred) or `new Uint8Array(bytes.buffer.slice(0))`. |
| Smooth-scroll libraries (`lenis`, `locomotive-scroll`) | Hijack native `scrollTop`, conflicting with `@tanstack/react-virtual` and video/PDF keyboard focus. | Native `scrollTop` + `requestAnimationFrame` loop. |

## Stack Patterns by Variant

**If packaged Windows `Study Planner.exe` loads `pdf.worker.min-*.mjs` cleanly from `app.asar`:**
- Keep `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()` with zero `asarUnpack` rules.
- Because Electron's ASAR docs confirm Chromium can read `file:` URLs from inside `app.asar` and `dist/index.html` already loads ES module `./assets/index-*.js` from `app.asar`.

**If packaged Windows `Study Planner.exe` throws MIME-type or `Failed to construct 'Worker'` error on `.mjs` inside `app.asar`:**
- Emit/copy worker as `.js` (`dist/pdf.worker.min.js`) and construct `pdfjs.GlobalWorkerOptions.workerPort` (or add `asarUnpack` / IPC `Blob` worker loader).
- Keep the exact same `pdfjs-dist@4.8.69` build — only the delivery wrapper changes.

**If `webSecurity: true` hardening is ever pursued in a future milestone:**
- Replace `file:///` PDF loading with a privileged custom protocol (`protocol.registerSchemesAsPrivileged` + `protocol.handle` with `standard: true, secure: true, supportFetchAPI: true, corsEnabled: true`), also unlocking HTTP 206 byte-range streaming for 200+ MB PDFs.

## Version Compatibility

| Package A | Compatible With | Notes |
|-----------|-----------------|-------|
| `react-pdf@9.2.1` | `pdfjs-dist@4.8.69` (exact) | **Verified incompatible** with top-level `pdfjs-dist@4.10.38` worker (`apiVersion` check throws at runtime). |
| `react-pdf@9.2.1` | `react@18.3.1` / `react-dom@18.3.1` | `peerDependencies`: `^16.8.0 \|\| ^17.0.0 \|\| ^18.0.0 \|\| ^19.0.0`. |
| `pdfjs-dist@4.8.69` | Electron `33.4.11` (Chromium `130.0.6723.191`) | `react-pdf@9` requires Chrome ≥ 119; Chromium 130 supports `Promise.withResolvers`, ES module workers, and `CSS.highlights`. |
| `vite@6.4.3` | `vite-plugin-electron-renderer@0.14.7` | `adaptElectron()` auto-sets `config.base ??= './'` for `file://` relative asset paths. |
| `vite@6.4.3` | `vite-plugin-static-copy@^4.1.1` (optional) | Peer dep declares `"vite": "^6.0.0 \|\| ^7.0.0 \|\| ^8.0.0"`. |
| `@tanstack/react-virtual@^3.x` | `react@18.3.1` | Supports React 18 and 19; works with native `scrollTop` and dynamic `measureElement`. |
| `react-pdf@9.2.1` CSS exports | `tailwindcss@3.4.19` + `vite@6.4.3` | Imported via `package.json` `"exports"`; class selectors beat unlayered `*` reset in `src/index.css`. |

## Sources

- **Direct repository & `node_modules/` inspection (HIGH confidence):**
  - `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/index.css`, `src/types/index.ts`, `electron/main.ts`, `electron/preload.ts`, `dist/index.html`
  - `npm ls pdfjs-dist react-pdf` (confirmed `4.10.38` top-level vs `4.8.69` nested)
  - `node_modules/react-pdf/package.json`, `README.md`, `dist/esm/index.js`, `dist/esm/Document.js`, `dist/esm/Page.js`, `dist/esm/Page/TextLayer.js`, `dist/esm/Page/TextLayer.css`, `dist/esm/Page/AnnotationLayer.js`, `dist/esm/Page/AnnotationLayer.css`, `dist/esm/shared/utils.js`, `dist/esm/shared/types.d.ts`
  - `node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs`, `pdf.worker.mjs`, `pdf.worker.min.mjs`, `cmaps/` (169 files / `1,167,747` B), `standard_fonts/` (16 files / `780,306` B)
  - `node_modules/vite-plugin-electron-renderer/dist/index.mjs` (`adaptElectron` setting `config.base ??= './'`)
  - `release/win-unpacked/resources/app.asar` (`103.5 MB`) and `app.asar.unpacked/node_modules/` (`canvas` + `@napi-rs/canvas`)
- **Official docs / web search cross-checks (MEDIUM confidence):**
  - Electron `33.4.11` release notes (`electronjs.org` — Chromium `130.0.6723.191`, Node `20.18.3`, V8 `13.0.245.25`, released 2025-04-26, EoS notice)
  - Electron ASAR documentation (`electronjs.org/docs` — Chromium virtual directory support for `file:` URLs inside ASAR)
  - `vite-plugin-static-copy` v4 Vite 6 peerDependencies and `@tanstack/react-virtual` v3 React 18 compatibility
  - Community reports of Windows `file://` `.mjs` MIME-type and `app.asar` `new Worker()` failures (flagged LOW confidence until verified on `release/win-unpacked/Study Planner.exe`)

---
*Stack research for: offline-first Electron PDF viewer (`react-pdf` 9.2.1 / `pdfjs-dist` 4.8.69)*
*Researched: 2026-12-27*
