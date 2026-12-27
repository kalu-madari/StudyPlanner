import {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  ChevronDown,
  Minus,
  MoveHorizontal,
  Plus,
  RectangleVertical,
  Search,
} from 'lucide-react';
import { useLatestRef } from '../../hooks/useLatestRef';
import { MAX_ZOOM, MIN_ZOOM, ZOOM_PRESETS } from './pdfVirtualizer';

export type PdfFitMode = 'width' | 'page' | 'manual';

export interface PdfToolbarHandle {
  cancelPageJump: () => boolean;
  closeZoomMenu: () => boolean;
}

export interface PdfToolbarProps {
  currentPage: number;
  numPages: number;
  effectiveScale: number;
  fitMode: PdfFitMode;
  documentKey: string;
  isSearchOpen: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSelectZoom: (scale: number) => void;
  onSetFitMode: (mode: 'width' | 'page') => void;
  onJumpToPage: (pageNumber: number) => void;
  onToggleSearch: () => void;
}

const ZOOM_MATCH_EPSILON = 0.005;

const PdfToolbar = forwardRef<PdfToolbarHandle, PdfToolbarProps>(function PdfToolbar(
  {
    currentPage,
    numPages,
    effectiveScale,
    fitMode,
    documentKey,
    isSearchOpen,
    onZoomIn,
    onZoomOut,
    onSelectZoom,
    onSetFitMode,
    onJumpToPage,
    onToggleSearch,
  },
  ref,
) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const isEditingRef = useRef(false);
  const isMenuOpenRef = useRef(false);
  const justFocusedRef = useRef(false);
  const listboxId = useId();

  const formattedCurrentPage = currentPage > 0 ? String(currentPage) : '';
  const currentPageRef = useLatestRef(currentPage);
  const hasPages = numPages > 0;

  const [isEditing, setIsEditing] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [draft, setDraft] = useState(formattedCurrentPage);

  useImperativeHandle(
    ref,
    () => ({
      cancelPageJump: () => {
        if (isEditingRef.current || document.activeElement === inputRef.current) {
          isEditingRef.current = false;
          justFocusedRef.current = false;
          setIsEditing(false);
          setDraft(currentPageRef.current > 0 ? String(currentPageRef.current) : '');
          inputRef.current?.blur();
          return true;
        }
        return false;
      },
      closeZoomMenu: () => {
        if (isMenuOpenRef.current) {
          isMenuOpenRef.current = false;
          setIsMenuOpen(false);
          return true;
        }
        return false;
      },
    }),
    [currentPageRef],
  );

  // Sync draft with live scroll page when not editing
  useEffect(() => {
    if (!isEditingRef.current) {
      setDraft(currentPage > 0 ? String(currentPage) : '');
    }
  }, [currentPage]);

  // Reset transient editing/menu state on document switch or empty doc
  useEffect(() => {
    isEditingRef.current = false;
    isMenuOpenRef.current = false;
    justFocusedRef.current = false;
    setIsEditing(false);
    setIsMenuOpen(false);
    setDraft(hasPages && currentPageRef.current > 0 ? String(currentPageRef.current) : '');
    if (!hasPages && document.activeElement === inputRef.current) {
      inputRef.current?.blur();
    }
  }, [documentKey, hasPages, currentPageRef]);

  // Close zoom popover on outside mousedown
  useEffect(() => {
    if (!isMenuOpen) return;
    const handleOutsideMouseDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        isMenuOpenRef.current = false;
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, [isMenuOpen]);

  const closeMenu = () => {
    isMenuOpenRef.current = false;
    setIsMenuOpen(false);
  };

  const handleRootMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (
      isMenuOpenRef.current &&
      menuContainerRef.current &&
      !menuContainerRef.current.contains(e.target as Node)
    ) {
      closeMenu();
    }
  };

  const handleInputFocus = (e: FocusEvent<HTMLInputElement>) => {
    if (isMenuOpenRef.current) closeMenu();
    isEditingRef.current = true;
    setIsEditing(true);
    setDraft(formattedCurrentPage);
    justFocusedRef.current = true;
    e.currentTarget.select();
  };

  const handleInputMouseUp = (e: ReactMouseEvent<HTMLInputElement>) => {
    if (justFocusedRef.current) {
      justFocusedRef.current = false;
      e.preventDefault();
    }
  };

  const handleInputBlur = () => {
    if (!isEditingRef.current) return;
    isEditingRef.current = false;
    justFocusedRef.current = false;
    setIsEditing(false);
    setDraft(formattedCurrentPage);
  };

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      const parsed = parseInt(draft, 10);
      isEditingRef.current = false;
      justFocusedRef.current = false;
      setIsEditing(false);
      if (Number.isFinite(parsed) && numPages > 0) {
        const clamped = Math.max(1, Math.min(numPages, parsed));
        setDraft(String(clamped));
        onJumpToPage(clamped);
      } else {
        setDraft(formattedCurrentPage);
      }
      inputRef.current?.blur();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      isEditingRef.current = false;
      justFocusedRef.current = false;
      setIsEditing(false);
      setDraft(formattedCurrentPage);
      inputRef.current?.blur();
    }
  };

  const handleMenuKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && isMenuOpenRef.current) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      closeMenu();
      menuTriggerRef.current?.focus();
    }
  };

  const toggleMenu = () => {
    if (!hasPages) return;
    const next = !isMenuOpenRef.current;
    isMenuOpenRef.current = next;
    setIsMenuOpen(next);
  };

  const inputWidthCh = Math.max(2, String(Math.max(1, numPages)).length) + 1;
  const zoomPercent = Math.round(effectiveScale * 100);
  const canZoomOut = hasPages && effectiveScale > MIN_ZOOM + ZOOM_MATCH_EPSILON;
  const canZoomIn = hasPages && effectiveScale < MAX_ZOOM - ZOOM_MATCH_EPSILON;

  const fitButtonClass = (active: boolean) =>
    `w-[24px] h-[24px] flex items-center justify-center rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
      active
        ? 'bg-sp-surface-2 ring-1 ring-accent-main text-accent-main'
        : 'text-sp-text-secondary hover:bg-sp-surface-2 hover:text-sp-text'
    }`;

  return (
    <div
      onMouseDown={handleRootMouseDown}
      data-editing={isEditing ? 'true' : 'false'}
      className="h-[36px] w-full shrink-0 bg-sp-surface border-b border-sp-border px-1.5 flex items-center justify-between gap-1 flex-nowrap min-w-0 select-none"
    >
      {/* Left group: page indicator & editable jump input */}
      <div className="flex items-center gap-1 shrink-0 min-w-0">
        <input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          aria-label="Current page"
          disabled={!hasPages}
          value={draft}
          onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
          onFocus={handleInputFocus}
          onMouseUp={handleInputMouseUp}
          onBlur={handleInputBlur}
          onKeyDown={handleInputKeyDown}
          style={{ width: `${inputWidthCh}ch` }}
          className="min-w-[28px] max-w-[48px] h-[24px] px-1 text-center text-xs tabular-nums rounded bg-sp-bg border border-sp-border text-sp-text focus:outline-none focus:border-accent-main disabled:opacity-50"
        />
        <span className="text-xs text-sp-text-secondary tabular-nums whitespace-nowrap">
          / {hasPages ? numPages : '-'}
        </span>
      </div>

      {/* Center group: zoom out, preset popover, zoom in */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={onZoomOut}
          disabled={!canZoomOut}
          aria-label="Zoom out"
          title="Zoom Out (Ctrl+- / -)"
          className="w-[24px] h-[24px] flex items-center justify-center rounded text-sp-text-secondary hover:bg-sp-surface-2 hover:text-sp-text transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Minus size={13} />
        </button>

        <div
          ref={menuContainerRef}
          onKeyDown={handleMenuKeyDown}
          className="relative flex items-center"
        >
          <button
            ref={menuTriggerRef}
            type="button"
            onClick={toggleMenu}
            disabled={!hasPages}
            aria-haspopup="listbox"
            aria-expanded={isMenuOpen}
            aria-controls={listboxId}
            aria-label="Zoom presets"
            title="Zoom presets (Ctrl+0 to reset)"
            className="h-[24px] px-1 min-w-[44px] text-xs font-medium tabular-nums flex items-center justify-center gap-0.5 rounded hover:bg-sp-surface-2 text-sp-text transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>{zoomPercent}%</span>
            <ChevronDown size={11} className="shrink-0 opacity-75" />
          </button>

          {isMenuOpen && hasPages && (
            <div
              id={listboxId}
              role="listbox"
              aria-label="Zoom presets"
              className="absolute top-full left-1/2 -translate-x-1/2 mt-1 z-30 min-w-[76px] bg-sp-surface border border-sp-border rounded-lg shadow-xl py-1"
            >
              {ZOOM_PRESETS.map((preset) => {
                const isSelected = Math.abs(effectiveScale - preset) <= ZOOM_MATCH_EPSILON;
                return (
                  <button
                    key={preset}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      closeMenu();
                      onSelectZoom(preset);
                    }}
                    className={`w-full px-2.5 py-1 text-left text-xs tabular-nums transition-colors ${
                      isSelected
                        ? 'bg-sp-surface-2 text-accent-main font-medium'
                        : 'text-sp-text hover:bg-sp-surface-2'
                    }`}
                  >
                    {Math.round(preset * 100)}%
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onZoomIn}
          disabled={!canZoomIn}
          aria-label="Zoom in"
          title="Zoom In (Ctrl+= / +)"
          className="w-[24px] h-[24px] flex items-center justify-center rounded text-sp-text-secondary hover:bg-sp-surface-2 hover:text-sp-text transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus size={13} />
        </button>
      </div>

      {/* Right group: fit mode toggles and search button */}
      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={() => onSetFitMode('width')}
          disabled={!hasPages}
          aria-pressed={fitMode === 'width'}
          aria-label="Fit width"
          title="Fit Width"
          className={fitButtonClass(fitMode === 'width')}
        >
          <MoveHorizontal size={14} />
        </button>
        <button
          type="button"
          onClick={() => onSetFitMode('page')}
          disabled={!hasPages}
          aria-pressed={fitMode === 'page'}
          aria-label="Fit page"
          title="Fit Page"
          className={fitButtonClass(fitMode === 'page')}
        >
          <RectangleVertical size={14} />
        </button>
        <button
          type="button"
          onClick={onToggleSearch}
          disabled={!hasPages}
          aria-pressed={isSearchOpen}
          aria-label="Search PDF"
          title="Search (Ctrl+F)"
          className={fitButtonClass(isSearchOpen)}
        >
          <Search size={13} />
        </button>
      </div>
    </div>
  );
});

export default PdfToolbar;
