---
last_mapped_commit: 86a6f961401bc869fe8ce281291e494bb390f120
last_mapped_at: 2026-12-27
---
# Testing Patterns

**Analysis Date:** 2026-12-27

## Test Framework

**Runner:**
- **Not detected.** No test framework is installed in `package.json` (`vitest`, `jest`, `@testing-library/*`, `playwright`, `cypress`, and `mocha` are all absent).
- Config: None (`vitest.config.*`, `jest.config.*`, `playwright.config.*` do not exist).

**Assertion Library:**
- Not detected.

**Existing Tests:**
- **0 test or spec files** exist anywhere in the repository (`src/`, `electron/`, or root).

**Gap Summary:**
- Pure utility functions (`src/utils/helpers.ts`, `src/utils/tw.ts`), state transitions (`src/stores/appStore.ts`), persistence/scheduling logic (`JsonDB`, `scanDirectory`, `flattenNodes`, `routine:getTodayTasks`, `queueFfprobe` in `electron/main.ts`), and interactive UI components (`src/components/VideoPlayer.tsx`, `src/components/StandalonePdfViewer.tsx`, `src/components/ui/Select.tsx`, `src/components/CourseDetail.tsx`) have **zero automated test coverage**.

## Existing Scripts & Verification Commands

`package.json` defines only runtime and packaging scripts:

```json
"scripts": {
  "dev": "vite",
  "build": "vite build && electron-builder",
  "preview": "vite preview",
  "start": "concurrently \"vite\" \"wait-on http://localhost:5173 && electron .\""
}
```

**Linting / Formatting / Typecheck / CI Status:**
- **Lint script:** None (no ESLint or Biome installed/configured).
- **Format script:** None (no Prettier or Biome installed/configured).
- **Typecheck script:** None in `package.json`.
- **CI pipeline:** None (no `.github/` directory or workflow files).
- **Manual verification only:** App behavior is verified by running `npm start` (dev server + Electron shell) or `npm run build` (Vite production bundle + NSIS Windows installer in `release/`).

### Current TypeScript Verification Baseline (Observed 2026-12-27)

Running `npx tsc --noEmit` currently **fails immediately** due to a project-reference config mismatch:

```text
tsconfig.json(27,18): error TS6310: Referenced project 'C:/Users/Naveen Jajra/StudyPlanner/tsconfig.node.json' may not disable emit.
```

Cause: `tsconfig.node.json` specifies both `"composite": true` and `"noEmit": true`, which TypeScript 5.7.3 rejects when referenced from `tsconfig.json`.

Typechecking the 20 `.ts`/`.tsx` files directly in PowerShell 5.1 with the compiler options from `tsconfig.json` surfaces **2 real strict-mode errors**:

```powershell
$files = (Get-ChildItem -Path src, electron -Include *.ts,*.tsx -Recurse).FullName
npx tsc --noEmit --target ES2020 --lib ES2020,DOM,DOM.Iterable --module ESNext --moduleResolution bundler --jsx react-jsx --strict --skipLibCheck --allowImportingTsExtensions --isolatedModules --noFallthroughCasesInSwitch --esModuleInterop --resolveJsonModule --forceConsistentCasingInFileNames $files
```

1. `src/components/ReminderArea.tsx(155,25): error TS2322` — `formData.recurrenceInterval` (`string | undefined`) is passed to `<Select value={string} />`. Fix with `formData.recurrenceInterval ?? 'daily'`.
2. `src/stores/appStore.ts(310,24): error TS2322` — `window.electronAPI.loadSettings()` is typed as `{ theme: string; accent: string; textAccent: string } | null` in `src/types/index.ts:22` instead of `AppSettings | null`.

**Environment versions verified:** Node `v26.13.1`, npm `11.20.0`, TypeScript `^5.7.3`, Vite `^6.0.7`, React `^18.3.1`, Electron `^33.4.11`.

## Test File Organization

**Current state:** Not applicable (no tests exist).

**Recommended convention (matching this Vite + Electron layout):**
- Co-locate unit and component tests beside source files using `*.test.ts` / `*.test.tsx` (matching existing PascalCase/camelCase filenames):
  ```text
  src/
    utils/
      helpers.ts
      helpers.test.ts
    stores/
      appStore.ts
      appStore.test.ts
    components/
      ui/
        Select.tsx
        Select.test.tsx
      EditableTitle.tsx
      EditableTitle.test.tsx
      CourseDetail.tsx
      CourseDetail.test.tsx
  electron/
    main.ts
    db.test.ts           # after extracting JsonDB/scanner from electron/main.ts
  tests/
    e2e/
      app.spec.ts        # optional Playwright Electron smoke tests
  ```

## Recommended Testing Setup (Matching This Stack)

Because the project already uses Vite 6, TypeScript 5.7, React 18, and Electron 33, **Vitest** integrates directly with `vite.config.ts` (including the `@/` alias and React plugin) with minimal configuration.

**Suggested devDependencies:**
- Unit + component runner: `vitest`, `@vitest/coverage-v8`, `jsdom`
- React testing: `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`
- Optional Electron E2E: `@playwright/test` (Playwright supports launching Electron apps directly via `_electron.launch`)

**Suggested `package.json` scripts (do not add until test framework is installed):**
```json
"scripts": {
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:coverage": "vitest run --coverage"
}
```

**Suggested `vitest.config.ts` separation:**
- Do **not** blindly reuse the full `vite.config.ts` Electron plugin list during unit tests — configure a separate `vitest.config.ts` (or guard `electron()`/`renderer()` plugins when `process.env.VITEST` is set) so tests do not spawn `vite-plugin-electron` builds.
- Use `environment: 'jsdom'` for `src/**/*.test.tsx` and `environment: 'node'` for `electron/**/*.test.ts` and `src/utils/*.test.ts`.

## Mocking & Fixture Conventions

**Current state:** Not applicable (no test suite or fixtures exist).

**Key boundaries to mock when adding tests:**
1. **`window.electronAPI` (renderer tests):**
   All store actions (`src/stores/appStore.ts`) and several components (`CoursesArea.tsx`, `CourseDetail.tsx`, `PdfViewer.tsx`, `StandalonePdfViewer.tsx`, `ReminderArea.tsx`, `Settings.tsx`, `VideoPlayer.tsx`) call `window.electronAPI.*` directly without dependency injection. Mock the full `ElectronAPI` interface from `src/types/index.ts` on `globalThis.window.electronAPI` in a shared Vitest setup file (`src/test/setup.ts`):
   ```ts
   import { vi, beforeEach } from 'vitest';
   import type { ElectronAPI } from '../types';

   const mockElectronAPI = {
     getAllCourses: vi.fn().mockResolvedValue([]),
     getCourseStats: vi.fn().mockResolvedValue({
       totalFiles: 0, totalVideos: 0, totalPdfs: 0,
       totalDuration: 0, totalWatched: 0, completedVideos: 0, unscannedVideos: 0,
     }),
     getCourseStructure: vi.fn().mockResolvedValue([]),
     scanDurations: vi.fn().mockResolvedValue({ scanned: 0 }),
     loadSettings: vi.fn().mockResolvedValue(null),
     saveSettings: vi.fn().mockResolvedValue({ success: true }),
     // ...remaining methods from ElectronAPI in src/types/index.ts
   } satisfies Partial<ElectronAPI>;

   beforeEach(() => {
     vi.clearAllMocks();
     Object.defineProperty(window, 'electronAPI', {
       value: mockElectronAPI,
       writable: true,
       configurable: true,
     });
   });
   ```
2. **Electron APIs & subprocesses (main-process tests):**
   - Extract `JsonDB`, `scanDirectory`, `flattenNodes`, and routine target calculation out of `electron/main.ts` so they can be unit-tested without importing `electron` (`app`, `BrowserWindow`, `ipcMain`, `dialog`, `Notification`, `shell`).
   - Use temp directories (`fs.mkdtempSync(path.join(os.tmpdir(), ...))`) rather than mocking `fs` for `JsonDB` and `scanDirectory` tests; clean up in `afterEach`.
   - Mock `child_process.execFile` when testing `queueFfprobe` / `getVideoDurationFfprobe` concurrency (`MAX_CONCURRENT_PROBES = 4`), timeout handling, and unparseable stdout.
3. **Browser media & timers:**
   - Stub `HTMLMediaElement.prototype.play` / `pause` in jsdom for `VideoPlayer.tsx` and `VideoPopup` (`StandalonePdfViewer.tsx`).
   - Use `vi.useFakeTimers()` + `vi.setSystemTime(...)` for `formatDate` (`src/utils/helpers.ts:103`), reminder grouping/due checks (`src/components/ReminderArea.tsx`, `electron/main.ts:305`), midnight routine rollover (`src/components/RoutineManager.tsx:19-27`), and `routine:getTodayTasks` Sunday/month-end rest-day logic (`electron/main.ts:558-563`).
4. **Resetting Zustand state between tests:**
   - Reset `useAppStore.setState(...)` (or re-import store cleanly) in `beforeEach` so `viewHistory`, `courseFiles`, `selectedCourseId`, and `settings` never leak between test cases.

**What NOT to mock:**
- Pure helpers in `src/utils/helpers.ts` (`formatDuration`, `formatDurationHuman`, `calcProgress`, `getDisplayName`, `buildTree`, `formatDate`, `getFileExt`) and `cn` in `src/utils/tw.ts`.
- Real filesystem temp trees when verifying `scanDirectory` natural sorting (`numeric: true`) and Windows/POSIX path normalization.

**Typed Fixtures Pattern (recommended):**
Create factory helpers typed against `src/types/index.ts` (avoiding `any`):
```ts
import type { Course, FileEntry } from '../types';

export function makeCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: 1,
    folder_path: 'C:\\Courses\\Demo',
    custom_title: 'Demo Course',
    added_at: '2026-01-01T00:00:00.000Z',
    is_archived: 0,
    ...overrides,
  };
}

export function makeFileEntry(overrides: Partial<FileEntry> = {}): FileEntry {
  return {
    id: 1,
    course_id: 1,
    file_path: 'C:\\Courses\\Demo\\01_intro.mp4',
    relative_path: '01_intro.mp4',
    file_type: 'video',
    custom_title: null,
    duration_seconds: 600,
    watched_seconds: 0,
    is_completed: 0,
    parent_path: null,
    sort_order: 0,
    ...overrides,
  };
}
```

## Coverage

**Requirements:** None enforced.

**Current Coverage:** 0% automated coverage across all 20 `.ts`/`.tsx` files.

## Test Types & Priority Targets

**Unit Tests (Highest ROI — add first):**
- `src/utils/helpers.ts`: `formatDuration` (0, negative, sub-hour, multi-hour), `formatDurationHuman`, `calcProgress` (clamping at 100, divide-by-zero), `getDisplayName` (custom title precedence, extension stripping, `_` and `-` normalization, `\` vs `/` paths), `formatDate` (past/future minutes, hours, days, >7d fallback).
- `electron/main.ts` (after extracting pure/IO modules):
  - `JsonDB`: schema migration fallback (`routines`, `nextId.routine`), `addCourse`/`deleteCourse` cascade, `updateVideoProgress` 98% completion threshold, `deleteFileEntries`/`restoreFileData` preserving progress across rescans, `getSiblingPdfs` same-directory matching.
  - `scanDirectory` / `flattenNodes`: natural numeric sorting (`1, 2, 10`), empty folder exclusion, extension filtering (`.mp4/.mkv/.avi/.webm/.mov/.wmv`, `.pdf`), global `sort_order`.
  - `routine:getTodayTasks`: Sunday and last-day-of-month rest days, cross-midnight duration calculation, Windows/POSIX `target_path` normalization, daily assignment persistence.
  - `queueFfprobe`: concurrency cap of 4, stdout parsing, rejection handling.
- `src/stores/appStore.ts`: `setView`/`goBack` history stack and `sidebarVisible` rules, `deleteCourse` view fallback, `openVideo`/`openPdf` lazy `loadCourseFiles` call, `loadCourses` background `scanDurations` refresh, `updateSettings` deferred `saveSettings` IPC call.

**Component / Integration Tests (Secondary):**
- `src/components/ui/Select.tsx`: keyboard navigation (`Enter`, `Space`, `Escape`, `ArrowUp`, `ArrowDown`, `Home`, `End`), outside-click dismissal, disabled state, ARIA attributes.
- `src/components/EditableTitle.tsx`: double-click edit mode, `Enter` save with trim, `Escape` revert, blur save, no-op when unchanged/blank.
- `src/components/CourseDetail.tsx`: folder-first sorting, breadcrumb reconstruction on `\` and `/` paths, folder progress aggregation.
- `src/components/ReminderArea.tsx`: grouping by title, upcoming vs. past partition, form submission converting local datetime to ISO string.
- `src/components/VideoPlayer.tsx`: completion modal trigger at `>= 98%`, reminder scheduling dates (`tomorrow`, `sunday`, `month_end`), PDF base-name auto-association, drag shield rendering.

**E2E Tests:**
- Not used currently. Once Playwright is introduced, cover one Electron smoke flow: launch app -> verify dashboard renders -> add fixture folder course -> navigate folders -> open video & PDF split view -> persist settings across restart.

## Prerequisites Before Adding Tests

1. Fix `tsconfig.node.json` (remove `"noEmit": true` or remove `"composite": true` and `references` from `tsconfig.json`) so `npx tsc --noEmit` works cleanly.
2. Fix the 2 existing strict-mode TypeScript errors (`src/components/ReminderArea.tsx:155` and `src/stores/appStore.ts:310`).
3. Note Windows-specific paths: tests run on Windows (`win32`) should handle both `\` and `/` path separators, matching `src/utils/helpers.ts:47,70` and `electron/main.ts:587-591`.

---

*Testing analysis: 2026-12-27*
