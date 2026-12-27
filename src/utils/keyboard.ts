import type { PdfCanvasViewerHandle } from '../components/pdf/PdfCanvasViewer';

const EDITABLE_ROLES = new Set([
  'textbox',
  'combobox',
  'listbox',
  'searchbox',
  'spinbutton',
  'slider',
]);

/**
 * Returns true when the event target is a native input/editor widget (including
 * range sliders), contentEditable node, or an editable/slider ARIA role.
 */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  const role = target.getAttribute('role')?.toLowerCase() ?? null;
  return role !== null && EDITABLE_ROLES.has(role);
}

/**
 * Returns true when Ctrl, Meta, or Alt is held.
 */
export function hasBlockingModifier(e: KeyboardEvent): boolean {
  return e.ctrlKey || e.metaKey || e.altKey;
}

/**
 * Returns true when no modifier keys (Ctrl, Meta, Alt, Shift) are held.
 */
export function hasNoModifiers(e: KeyboardEvent): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
}

/**
 * Returns true when the platform primary accelerator (Ctrl or Meta) is held
 * without Alt.
 */
export function isPrimaryAccel(e: KeyboardEvent): boolean {
  return (e.ctrlKey || e.metaKey) && !e.altKey;
}

/**
 * Returns true for Ctrl+F / Cmd+F (without Alt or Shift).
 */
export function isPrimaryOpenSearchShortcut(e: KeyboardEvent): boolean {
  return isPrimaryAccel(e) && !e.shiftKey && e.key.toLowerCase() === 'f';
}

/**
 * Routes unmodified PDF navigation keys (ArrowUp/ArrowDown, PageUp/PageDown,
 * Home/End) to the imperative PdfCanvasViewerHandle. Returns true when consumed
 * even if handle is momentarily null (e.g. while resolving PDF URL) so video
 * volume shortcuts are never hijacked.
 */
export function routePdfNavigationKeyDown(
  e: KeyboardEvent,
  handle: PdfCanvasViewerHandle | null,
): boolean {
  if (hasBlockingModifier(e) || e.shiftKey) return false;

  switch (e.key) {
    case 'ArrowUp':
      e.preventDefault();
      if (!e.repeat) handle?.startContinuousScroll(-1);
      return true;
    case 'ArrowDown':
      e.preventDefault();
      if (!e.repeat) handle?.startContinuousScroll(1);
      return true;
    case 'PageUp':
      e.preventDefault();
      handle?.pageBy(-1);
      return true;
    case 'PageDown':
      e.preventDefault();
      handle?.pageBy(1);
      return true;
    case 'Home':
      e.preventDefault();
      handle?.scrollToTop();
      return true;
    case 'End':
      e.preventDefault();
      handle?.scrollToBottom();
      return true;
    default:
      return false;
  }
}

/**
 * Stops continuous PDF arrow scrolling on matching keyup. Intentionally ignores
 * e.shiftKey so releasing an arrow after tapping Shift still halts scroll.
 */
export function routePdfNavigationKeyUp(
  e: KeyboardEvent,
  handle: PdfCanvasViewerHandle | null,
): void {
  if (e.key === 'ArrowUp') {
    handle?.stopContinuousScroll(-1);
  } else if (e.key === 'ArrowDown') {
    handle?.stopContinuousScroll(1);
  }
}

/**
 * Routes Ctrl/Cmd + =, +, -, 0 (main keyboard and numpad) to the PDF zoom
 * handle. Call BEFORE isEditableTarget() so zoom shortcuts still work while
 * search or page-jump inputs are focused, and return true even if handle is
 * momentarily null so Electron never falls back to full-window zoom.
 */
export function routePdfZoomAccelKeyDown(
  e: KeyboardEvent,
  handle: PdfCanvasViewerHandle | null,
): boolean {
  if (!isPrimaryAccel(e)) return false;

  const isZoomIn =
    e.key === '+' || e.key === '=' || e.code === 'Equal' || e.code === 'NumpadAdd';
  const isZoomOut =
    !e.shiftKey && (e.key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract');
  const isResetZoom =
    !e.shiftKey && (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0');

  if (isZoomIn) {
    e.preventDefault();
    handle?.zoomIn();
    return true;
  }
  if (isZoomOut) {
    e.preventDefault();
    handle?.zoomOut();
    return true;
  }
  if (isResetZoom) {
    e.preventDefault();
    handle?.resetZoom();
    return true;
  }
  return false;
}

/**
 * Routes bare +, =, - (main keyboard and numpad) to the PDF zoom handle.
 * Call ONLY AFTER isEditableTarget() and hasBlockingModifier() checks so
 * typing in inputs remains safe. Allows e.shiftKey for '+' because US
 * keyboards emit Shift+= for '+'.
 */
export function routePdfBareZoomKeyDown(
  e: KeyboardEvent,
  handle: PdfCanvasViewerHandle | null,
): boolean {
  if (hasBlockingModifier(e)) return false;

  const isZoomIn =
    e.key === '+' || (e.key === '=' && !e.shiftKey) || e.code === 'NumpadAdd';
  const isZoomOut =
    (e.key === '-' && !e.shiftKey) || e.code === 'NumpadSubtract';

  if (isZoomIn) {
    e.preventDefault();
    handle?.zoomIn();
    return true;
  }
  if (isZoomOut) {
    e.preventDefault();
    handle?.zoomOut();
    return true;
  }
  return false;
}
