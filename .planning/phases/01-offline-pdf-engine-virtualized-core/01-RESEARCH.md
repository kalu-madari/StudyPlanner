# Phase 1: Offline PDF Engine & Virtualized Core — Research

**Researched:** 2026-12-27
**Domain:** Offline-first Electron 33 + React 18 + Vite 6 + `react-pdf@9.2.1` / `pdfjs-dist@4.8.69`
**Confidence:** HIGH (static source & `node_modules` inspection); MEDIUM (packaged Windows `app.asar` `file://` module-worker execution — must be smoke-tested in `release/win-unpacked/Study Planner.exe`)

## Summary

Phase 1 pins `pdfjs-dist` to `4.8.69` (matching `react-pdf@9.2.1`), bundles `pdf.worker.min.mjs`, `cmaps/`, and `standard_fonts/` offline into `dist/`, replaces Chromium's `<iframe src="file:///...">` in both `PdfViewer.tsx` and `StandalonePdfViewer.tsx` with a single shared virtualized `PdfCanvasViewer` core, and verifies real Web Worker execution inside the packaged Windows app.

The key spike finding is that **`PDFWorker._isSameOrigin()` explicitly returns `false` under `file://`**, resolving the contradiction between `STACK.md` and `PITFALLS.md`. Because `new URL("file:///...").origin` is `"null"`, `pdfjs-dist` wraps `workerSrc` in a `blob:` module worker (`await import("${url}")`). If that import fails inside `app.asar` on Windows, `pdfjs-dist` silently falls back to `_setupFakeWorker()` on the main thread and permanently sets `PDFWorker.#isWorkerDisabled = true`.

**Primary recommendation:** Pin `"pdfjs-dist": "4.8.69"`, configure `base: './'` + a zero-dependency `node:fs` Vite plugin to copy `cmaps/` and `standard_fonts/` into `dist/`, use `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()` for `GlobalWorkerOptions.workerSrc`, keep `electron/main.ts` untouched by encoding paths via a renderer-side `toPdfFileUrl()`, and run an offline packaged `Study Planner.exe` DevTools smoke check to verify no `"Setting up fake worker."` warning appears.

## 1. Worker `_isSameOrigin()` Spike

**Source inspected:** [pdf.mjs](file:///C:/Users/Naveen%20Jajra/StudyPlanner/node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs#L12033-L12186) (`[VERIFIED: node_modules/react-pdf/node_modules/pdfjs-dist/build/pdf.mjs:12033-12186]`)

Verbatim code from `PDFWorker` static initializer (`pdf.mjs:12033-12050`):

```js
this._isSameOrigin = (baseUrl, otherUrl) => {
  let base;
  try {
    base = new URL(baseUrl);
    if (!base.origin || base.origin === "null") {
      return false;
    }
  } catch {
    return false;
  }
  const other = new URL(otherUrl, base);
  return base.origin === other.origin;
};
this._createCDNWrapper = url => {
  const wrapper = `await import("${url}");`;
  return URL.createObjectURL(new Blob([wrapper], {
    type: "text/javascript"
  }));
};
```

### Exact behavior by runtime
- **Vite dev (`http://localhost:5173`):** `base.origin` is `"http://localhost:5173"` → `_isSameOrigin()` returns `true` → `new Worker(workerSrc, { type: "module" })` loads directly.
- **Packaged Electron 33 (`file://.../dist/index.html`):** `base.origin` is `"null"` → `_isSameOrigin()` returns **`false`** → `_initialize()` calls `_createCDNWrapper(new URL(workerSrc, window.location).href)` and spawns a `blob:` module worker running `await import("file:///.../pdf.worker.min.mjs")`.
- **Silent fallback risk (`pdf.mjs:12103-12174`):** Any `error` event on `worker` before `this._webWorker` is assigned invokes `terminateEarly()`, which calls `this._setupFakeWorker()`, logs `warn("Setting up fake worker.")`, and sets `PDFWorker.#isWorkerDisabled = true` permanently for the session.

### Recommended `GlobalWorkerOptions.workerSrc` setup (`src/components/pdf/pdfWorker.ts`)

```ts
import { pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export const PDF_DOCUMENT_OPTIONS = {
  cMapUrl: new URL('./cmaps/', window.location.href).href,
  cMapPacked: true,
  standardFontDataUrl: new URL('./standard_fonts/', window.location.href).href,
} as const;
```

- Uses `window.location.href` (never `window.location.origin`, which is `"null"` under `file://`).
- Uses `new URL(..., import.meta.url).toString()` so Vite bundles the worker into `dist/assets/` without needing a `vite-env.d.ts` `?url` declaration.
- **Fallback if packaged `.exe` logs `"Setting up fake worker."`:** Either (a) add `asarUnpack: ["dist/assets/pdf.worker*.mjs", "dist/cmaps/**", "dist/standard_fonts/**"]` in `package.json`, or (b) pass an explicit `workerPort` using `new Worker(new URL(...), { type: 'module' })` directly (bypassing `_isSameOrigin` / `_createCDNWrapper`).

## 2. Offline Assets (`cmaps/`, `standard_fonts/`)

Verified on disk:
- `node_modules/react-pdf/node_modules/pdfjs-dist/cmaps` — **exists, 169 files**
- `node_modules/react-pdf/node_modules/pdfjs-dist/standard_fonts` — **exists, 16 files**
- `node_modules/pdfjs-dist/cmaps` — **exists**
- `node_modules/pdfjs-dist/standard_fonts` — **exists**

After pinning `"pdfjs-dist": "4.8.69"` (exact) in `package.json` and reinstalling, `node_modules/pdfjs-dist` will be the single deduplicated copy matching `react-pdf@9.2.1`.

### Minimal zero-dependency Vite plugin (`vite.config.ts`)

Add `base: './'` explicitly and copy `cmaps/` and `standard_fonts/` from `node_modules/pdfjs-dist/` into `dist/cmaps/` and `dist/standard_fonts/` on build (and serve them from disk in dev via `configureServer` middleware):

```ts
import fs from 'node:fs'
import path from 'node:path'

function pdfjsAssetsPlugin() {
  const pdfjsDir = path.resolve(__dirname, 'node_modules/pdfjs-dist')
  const assetDirs = ['cmaps', 'standard_fonts']

  return {
    name: 'pdfjs-assets',
    configureServer(server: { middlewares: { use: Function } }) {
      for (const dir of assetDirs) {
        const srcDir = path.join(pdfjsDir, dir)
        server.middlewares.use(`/${dir}`, (req: any, res: any, next: () => void) => {
          const reqPath = (req.url || '/').split('?')[0].replace(/^\/+/, '')
          const filePath = path.join(srcDir, reqPath)
          if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            fs.createReadStream(filePath).pipe(res)
            return
          }
          next()
        })
      }
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist')
      for (const dir of assetDirs) {
        fs.cpSync(path.join(pdfjsDir, dir), path.join(outDir, dir), { recursive: true })
      }
    },
  }
}
```

## 3. `pdfFileUrl.ts` Encoding

**Source inspected:** [main.ts](file:///C:/Users/Naveen%20Jajra/StudyPlanner/electron/main.ts#L496-L503) (`[VERIFIED: electron/main.ts:496-503]`)

```ts
ipcMain.handle('file:getPdfUrl', async (_event, filePath: string) => {
  return `file:///${filePath.replace(/\\/g, '/')}`;
});
```

`electron/main.ts` returns raw unencoded `file:///C:/...` strings. Paths containing `#`, `?`, `%`, spaces, or non-ASCII characters break PDF.js URL parsing. Do **not** modify `electron/main.ts`; encode in the renderer (`src/components/pdf/pdfFileUrl.ts`):

```ts
export function toPdfFileUrl(rawPathOrUrl: string): string {
  const normalized = rawPathOrUrl
    .replace(/^file:\/\/\//i, '')
    .replace(/\\/g, '/');

  const segments = normalized.split('/').map((segment, index) => {
    // Preserve Windows drive letter (e.g. "C:")
    if (index === 0 && /^[a-zA-Z]:$/.test(segment)) return segment;
    return encodeURIComponent(segment);
  });

  return `file:///${segments.join('/')}`;
}
```

Handles spaces (`%20`), `#` (`%23`), `?` (`%3F`), `%` (`%25`), non-ASCII/CJK characters, and Windows backslashes while preserving `C:/`.

## 4. Virtualized Rendering Architecture

### Module Layout
- `src/components/pdf/pdfWorker.ts` — one-time `workerSrc`, `TextLayer.css` import, memoized `PDF_DOCUMENT_OPTIONS`.
- `src/components/pdf/pdfFileUrl.ts` — safe `toPdfFileUrl(rawPathOrUrl)`.
- `src/components/pdf/pdfVirtualizer.ts` — pure TypeScript prefix-sum height array (`topOffsets`), binary search for visible page range (`±2` overscan), and `scale: 1` intrinsic page dimension cache.
- `src/components/pdf/PdfViewerErrorBoundary.tsx` — React Error Boundary showing a clear recovery UI instead of a blank pane.
- `src/components/pdf/PdfCanvasViewer.tsx` — shared `react-pdf` `<Document>` + virtualized `<Page>` stack used by both `PdfViewer.tsx` and `StandalonePdfViewer.tsx`.

### Key Implementation Rules
- **Memoize `<Document>` props:** Memoize `file={{ url }}` and use module-level `PDF_DOCUMENT_OPTIONS` so `VideoPlayer` `onTimeUpdate` re-renders never reload the PDF.
- **Placeholder pre-sizing:** On `<Document onLoadSuccess={pdf => ...}>`, fetch page 1 (`pdf.getPage(1)`) immediately to seed default intrinsic `{ width, height }` at `scale: 1`, then lazily populate remaining pages via cancellable batched `pdf.getPage(i)` calls so 100–500 page PDFs get accurate scrollbar height without blocking initial paint.
- **Virtualized window:** Render only pages in `[firstVisible - 2, lastVisible + 2]`; render empty placeholder `<div>`s with exact computed pixel height for unmounted pages.
- **HiDPI cap:** Pass `devicePixelRatio={Math.min(window.devicePixelRatio || 1, 2)}` to `<Page>`.
- **Text layer & security:** Import `react-pdf/dist/Page/TextLayer.css`, set `renderAnnotationLayer={false}` (avoids unsafe unguarded external link navigation while `electron/main.ts` is untouched), and add `select-text` on the page wrapper to override `VideoPlayer.tsx`'s root `select-none`.
- **No `<iframe>` or `null` shells:** Both `PdfViewer.tsx` and `StandalonePdfViewer.tsx` remove `<iframe>` completely and render loading/error states (never `return null;` while loading).

## 5. Risks & Working-Tree Constraints

- **Repo hygiene (strict):** Do **not** modify or stage `electron/main.ts`, `electron/preload.ts`, `src/types/index.ts`, `src/components/Settings.tsx`, `app.json`, or `eas.json`.
- **Packaged worker verification gate:** Build and launch `release/win-unpacked/Study Planner.exe` offline, open DevTools, and confirm no `"Setting up fake worker."` warning is logged when opening a PDF.
- **Typecheck note:** `tsconfig.node.json` has a pre-existing `TS6310` config issue (`composite: true` + `noEmit: true`); verify `src/` types cleanly.
