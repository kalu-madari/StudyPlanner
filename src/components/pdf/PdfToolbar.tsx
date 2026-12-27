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
  Bookmark,
  Check,
  ChevronDown,
  Minus,
  MoveHorizontal,
  Pencil,
  Plus,
  RectangleVertical,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useLatestRef } from '../../hooks/useLatestRef';
import type { PdfBookmark } from './pdfBookmarks';
import { MAX_ZOOM, MIN_ZOOM, ZOOM_PRESETS } from './pdfVirtualizer';

export type PdfFitMode = 'width' | 'page' | 'manual';

export interface PdfToolbarHandle {
  cancelPageJump: () => boolean;
  closeZoomMenu: () => boolean;
  closeBookmarksMenu: () => boolean;
}

export interface PdfToolbarProps {
  currentPage: number;
  numPages: number;
  effectiveScale: number;
  fitMode: PdfFitMode;
  documentKey: string;
  isSearchOpen: boolean;
  bookmarks: PdfBookmark[];
  onZoomIn: () => void;
  onZoomOut: () => void;
  onSelectZoom: (scale: number) => void;
  onSetFitMode: (mode: 'width' | 'page') => void;
  onJumpToPage: (pageNumber: number) => void;
  onToggleSearch: () => void;
  onToggleBookmark: (page: number, label?: string) => void;
  onRemoveBookmark: (page: number) => void;
  onRenameBookmark: (page: number, label: string) => void;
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
    bookmarks,
    onZoomIn,
    onZoomOut,
    onSelectZoom,
    onSetFitMode,
    onJumpToPage,
    onToggleSearch,
    onToggleBookmark,
    onRemoveBookmark,
    onRenameBookmark,
  },
  ref,
) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const zoomInputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const bookmarksContainerRef = useRef<HTMLDivElement | null>(null);
  const bookmarksTriggerRef = useRef<HTMLButtonElement | null>(null);
  const isEditingRef = useRef(false);
  const isZoomEditingRef = useRef(false);
  const isMenuOpenRef = useRef(false);
  const isBookmarksOpenRef = useRef(false);
  const justFocusedRef = useRef(false);
  const zoomJustFocusedRef = useRef(false);
  const listboxId = useId();
  const bookmarksPanelId = useId();

  const zoomPercent = Math.round(effectiveScale * 100);
  const zoomPercentRef = useLatestRef(zoomPercent);
  const formattedCurrentPage = currentPage > 0 ? String(currentPage) : '';
  const currentPageRef = useLatestRef(currentPage);
  const hasPages = numPages > 0;
  const isCurrentBookmarked = currentPage > 0 && bookmarks.some((b) => b.page === currentPage);

  const [isEditing, setIsEditing] = useState(false);
  const [isZoomEditing, setIsZoomEditing] = useState(false);
  const [zoomDraft, setZoomDraft] = useState(String(zoomPercent));
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isBookmarksOpen, setIsBookmarksOpen] = useState(false);
  const [newBookmarkLabel, setNewBookmarkLabel] = useState('');
  const [editingBookmarkPage, setEditingBookmarkPage] = useState<number | null>(null);
  const [editingBookmarkLabel, setEditingBookmarkLabel] = useState('');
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
        if (isZoomEditingRef.current || document.activeElement === zoomInputRef.current) {
          isZoomEditingRef.current = false;
          zoomJustFocusedRef.current = false;
          setIsZoomEditing(false);
          setZoomDraft(String(zoomPercentRef.current));
          zoomInputRef.current?.blur();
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
      closeBookmarksMenu: () => {
        if (isBookmarksOpenRef.current) {
          isBookmarksOpenRef.current = false;
          setIsBookmarksOpen(false);
          setEditingBookmarkPage(null);
          setEditingBookmarkLabel('');
          return true;
        }
        return false;
      },
    }),
    [currentPageRef, zoomPercentRef],
  );

  // Sync draft with live scroll page when not editing
  useEffect(() => {
    if (!isEditingRef.current) {
      setDraft(currentPage > 0 ? String(currentPage) : '');
    }
  }, [currentPage]);

  // Sync zoom draft with live scale when not editing
  useEffect(() => {
    if (!isZoomEditingRef.current) {
      setZoomDraft(String(zoomPercent));
    }
  }, [zoomPercent]);

  // Reset transient editing/menu state on document switch or empty doc
  useEffect(() => {
    isEditingRef.current = false;
    isZoomEditingRef.current = false;
    isMenuOpenRef.current = false;
    isBookmarksOpenRef.current = false;
    justFocusedRef.current = false;
    zoomJustFocusedRef.current = false;
    setIsEditing(false);
    setIsZoomEditing(false);
    setZoomDraft(String(zoomPercentRef.current));
    setIsMenuOpen(false);
    setIsBookmarksOpen(false);
    setNewBookmarkLabel('');
    setEditingBookmarkPage(null);
    setEditingBookmarkLabel('');
    setDraft(hasPages && currentPageRef.current > 0 ? String(currentPageRef.current) : '');
    if (!hasPages && document.activeElement === inputRef.current) {
      inputRef.current?.blur();
    }
    if (!hasPages && document.activeElement === zoomInputRef.current) {
      zoomInputRef.current?.blur();
    }
  }, [documentKey, hasPages, currentPageRef, zoomPercentRef]);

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

  // Close bookmarks popover on outside mousedown
  useEffect(() => {
    if (!isBookmarksOpen) return;
    const handleOutsideMouseDown = (e: MouseEvent) => {
      if (
        bookmarksContainerRef.current &&
        !bookmarksContainerRef.current.contains(e.target as Node)
      ) {
        isBookmarksOpenRef.current = false;
        setIsBookmarksOpen(false);
        setEditingBookmarkPage(null);
        setEditingBookmarkLabel('');
      }
    };
    document.addEventListener('mousedown', handleOutsideMouseDown);
    return () => document.removeEventListener('mousedown', handleOutsideMouseDown);
  }, [isBookmarksOpen]);

  const closeMenu = () => {
    isMenuOpenRef.current = false;
    setIsMenuOpen(false);
  };

  const closeBookmarksMenu = () => {
    isBookmarksOpenRef.current = false;
    setIsBookmarksOpen(false);
    setEditingBookmarkPage(null);
    setEditingBookmarkLabel('');
  };

  const handleRootMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const target = e.target as Node;
    if (
      isMenuOpenRef.current &&
      menuContainerRef.current &&
      !menuContainerRef.current.contains(target)
    ) {
      closeMenu();
    }
    if (
      isBookmarksOpenRef.current &&
      bookmarksContainerRef.current &&
      !bookmarksContainerRef.current.contains(target)
    ) {
      closeBookmarksMenu();
    }
  };

  const handleInputFocus = (e: FocusEvent<HTMLInputElement>) => {
    if (isMenuOpenRef.current) closeMenu();
    if (isBookmarksOpenRef.current) closeBookmarksMenu();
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

  const handleBookmarksKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape' && isBookmarksOpenRef.current) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      closeBookmarksMenu();
      bookmarksTriggerRef.current?.focus();
    }
  };

  const toggleMenu = () => {
    if (!hasPages) return;
    if (isBookmarksOpenRef.current) closeBookmarksMenu();
    const next = !isMenuOpenRef.current;
    isMenuOpenRef.current = next;
    setIsMenuOpen(next);
  };

  const toggleBookmarksMenu = () => {
    if (!hasPages) return;
    if (isMenuOpenRef.current) closeMenu();
    const next = !isBookmarksOpenRef.current;
    isBookmarksOpenRef.current = next;
    setIsBookmarksOpen(next);
    if (!next) {
      setEditingBookmarkPage(null);
      setEditingBookmarkLabel('');
    }
  };

  const handleSaveCurrentBookmark = () => {
    if (currentPage <= 0) return;
    onToggleBookmark(currentPage, newBookmarkLabel);
    setNewBookmarkLabel('');
  };

  const handleCommitBookmarkRename = (page: number) => {
    onRenameBookmark(page, editingBookmarkLabel);
    setEditingBookmarkPage(null);
    setEditingBookmarkLabel('');
  };

  const startZoomEdit = () => {
    if (!hasPages) return;
    if (isMenuOpenRef.current) closeMenu();
    if (isBookmarksOpenRef.current) closeBookmarksMenu();
    isZoomEditingRef.current = true;
    zoomJustFocusedRef.current = true;
    setZoomDraft(String(zoomPercent));
    setIsZoomEditing(true);
  };

  const handleZoomInputFocus = (e: FocusEvent<HTMLInputElement>) => {
    isZoomEditingRef.current = true;
    zoomJustFocusedRef.current = true;
    e.currentTarget.select();
  };

  const handleZoomInputMouseUp = (e: ReactMouseEvent<HTMLInputElement>) => {
    if (zoomJustFocusedRef.current) {
      zoomJustFocusedRef.current = false;
      e.preventDefault();
    }
  };

  const handleZoomInputBlur = () => {
    if (!isZoomEditingRef.current) return;
    isZoomEditingRef.current = false;
    zoomJustFocusedRef.current = false;
    setIsZoomEditing(false);
    setZoomDraft(String(zoomPercentRef.current));
  };

  const handleZoomInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      const parsed = parseFloat(zoomDraft.replace(/%/g, '').trim());
      isZoomEditingRef.current = false;
      zoomJustFocusedRef.current = false;
      setIsZoomEditing(false);
      if (Number.isFinite(parsed) && parsed > 0) {
        const clampedPct = Math.max(
          Math.round(MIN_ZOOM * 100),
          Math.min(Math.round(MAX_ZOOM * 100), parsed),
        );
        setZoomDraft(String(Math.round(clampedPct)));
        onSelectZoom(clampedPct / 100);
      } else {
        setZoomDraft(String(zoomPercentRef.current));
      }
      zoomInputRef.current?.blur();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      isZoomEditingRef.current = false;
      zoomJustFocusedRef.current = false;
      setIsZoomEditing(false);
      setZoomDraft(String(zoomPercentRef.current));
      zoomInputRef.current?.blur();
    }
  };

  const inputWidthCh = Math.max(2, String(Math.max(1, numPages)).length) + 1;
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
      className="h-[36px] w-full shrink-0 bg-sp-surface border-b border-sp-border px-1 flex items-center justify-between gap-0.5 flex-nowrap min-w-0 select-none"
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
          {isZoomEditing && hasPages ? (
            <input
              ref={zoomInputRef}
              type="text"
              inputMode="decimal"
              autoFocus
              aria-label="Custom zoom percentage"
              value={zoomDraft}
              onChange={(e) => setZoomDraft(e.target.value.replace(/[^\d.]/g, ''))}
              onFocus={handleZoomInputFocus}
              onMouseUp={handleZoomInputMouseUp}
              onBlur={handleZoomInputBlur}
              onKeyDown={handleZoomInputKeyDown}
              className="w-[42px] h-[24px] px-1 text-center text-xs tabular-nums rounded bg-sp-bg border border-accent-main text-sp-text focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={startZoomEdit}
              disabled={!hasPages}
              aria-label="Edit zoom percentage"
              title="Click to enter custom zoom (25%–400%)"
              className="h-[24px] px-1 min-w-[36px] text-xs font-medium tabular-nums flex items-center justify-center rounded-l hover:bg-sp-surface-2 text-sp-text transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {zoomPercent}%
            </button>
          )}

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
            className="w-[16px] h-[24px] flex items-center justify-center rounded-r hover:bg-sp-surface-2 text-sp-text transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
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

      {/* Right group: fit mode toggles, bookmarks popover, and search button */}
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

        <div
          ref={bookmarksContainerRef}
          onKeyDown={handleBookmarksKeyDown}
          className="relative flex items-center"
        >
          <button
            ref={bookmarksTriggerRef}
            type="button"
            onClick={toggleBookmarksMenu}
            disabled={!hasPages}
            aria-haspopup="dialog"
            aria-expanded={isBookmarksOpen}
            aria-controls={bookmarksPanelId}
            aria-label="Bookmarks"
            title={
              bookmarks.length > 0
                ? `Bookmarks (${bookmarks.length}) — Ctrl+D`
                : 'Bookmarks — Ctrl+D'
            }
            className={`relative w-[24px] h-[24px] flex items-center justify-center rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
              isBookmarksOpen
                ? 'bg-sp-surface-2 ring-1 ring-accent-main text-accent-main'
                : isCurrentBookmarked
                  ? 'text-amber-500 hover:bg-sp-surface-2'
                  : 'text-sp-text-secondary hover:bg-sp-surface-2 hover:text-sp-text'
            }`}
          >
            <Bookmark size={13} fill={isCurrentBookmarked ? 'currentColor' : 'none'} />
            {bookmarks.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[12px] h-[12px] px-0.5 rounded-full bg-amber-500 text-[8px] font-bold leading-[12px] text-black tabular-nums text-center pointer-events-none">
                {bookmarks.length > 99 ? '99+' : bookmarks.length}
              </span>
            )}
          </button>

          {isBookmarksOpen && hasPages && (
            <div
              id={bookmarksPanelId}
              role="dialog"
              aria-label="PDF bookmarks"
              className="absolute top-full right-0 mt-1 z-30 w-[236px] max-w-[calc(100vw-24px)] bg-sp-surface border border-sp-border rounded-lg shadow-xl overflow-hidden text-sp-text"
            >
              <div className="p-2 border-b border-sp-border space-y-1.5">
                {isCurrentBookmarked ? (
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(currentPage)}
                    className="w-full h-[28px] px-2 flex items-center justify-center gap-1.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-500 text-xs font-medium transition-colors"
                  >
                    <Bookmark size={12} fill="currentColor" />
                    <span>Remove page {currentPage}</span>
                  </button>
                ) : (
                  <>
                    <input
                      type="text"
                      value={newBookmarkLabel}
                      onChange={(e) => setNewBookmarkLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing) return;
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          e.nativeEvent.stopPropagation();
                          handleSaveCurrentBookmark();
                        }
                      }}
                      placeholder={`Label for page ${currentPage} (optional)`}
                      maxLength={80}
                      className="w-full h-[26px] px-2 rounded bg-sp-bg border border-sp-border text-xs text-sp-text placeholder:text-sp-text-secondary/70 focus:outline-none focus:border-accent-main"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCurrentBookmark}
                      disabled={currentPage <= 0}
                      className="w-full h-[26px] px-2 flex items-center justify-center gap-1.5 rounded bg-amber-500 hover:bg-amber-400 text-black text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      <Bookmark size={12} />
                      <span>Bookmark page {currentPage}</span>
                    </button>
                  </>
                )}
              </div>

              <div className="max-h-[220px] overflow-y-auto py-1">
                {bookmarks.length === 0 ? (
                  <p className="px-3 py-3 text-center text-xs text-sp-text-secondary">
                    No bookmarks yet
                  </p>
                ) : (
                  bookmarks.map((b) => {
                    const isActivePage = b.page === currentPage;
                    const isRenaming = editingBookmarkPage === b.page;
                    return (
                      <div
                        key={b.page}
                        className={`flex items-center gap-1 px-2 py-1 text-xs ${
                          isActivePage ? 'bg-sp-surface-2' : 'hover:bg-sp-surface-2/70'
                        }`}
                      >
                        {isRenaming ? (
                          <>
                            <input
                              type="text"
                              autoFocus
                              value={editingBookmarkLabel}
                              onChange={(e) => setEditingBookmarkLabel(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.nativeEvent.isComposing) return;
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.nativeEvent.stopPropagation();
                                  handleCommitBookmarkRename(b.page);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.nativeEvent.stopPropagation();
                                  setEditingBookmarkPage(null);
                                  setEditingBookmarkLabel('');
                                }
                              }}
                              maxLength={80}
                              className="flex-1 min-w-0 h-[22px] px-1.5 rounded bg-sp-bg border border-accent-main text-xs text-sp-text focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleCommitBookmarkRename(b.page)}
                              aria-label="Save bookmark label"
                              title="Save"
                              className="w-[20px] h-[20px] shrink-0 flex items-center justify-center rounded text-sp-success hover:bg-sp-bg"
                            >
                              <Check size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBookmarkPage(null);
                                setEditingBookmarkLabel('');
                              }}
                              aria-label="Cancel rename"
                              title="Cancel"
                              className="w-[20px] h-[20px] shrink-0 flex items-center justify-center rounded text-sp-text-secondary hover:bg-sp-bg"
                            >
                              <X size={11} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onJumpToPage(b.page);
                                closeBookmarksMenu();
                              }}
                              className="flex-1 min-w-0 flex items-center gap-1.5 text-left py-0.5"
                            >
                              <span className="px-1 py-0.5 rounded bg-sp-bg text-[10px] font-semibold tabular-nums text-sp-text-secondary shrink-0">
                                p.{b.page}
                              </span>
                              <span className="truncate text-sp-text">
                                {b.label || `Page ${b.page}`}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBookmarkPage(b.page);
                                setEditingBookmarkLabel(b.label);
                              }}
                              aria-label={`Rename bookmark page ${b.page}`}
                              title="Rename"
                              className="w-[20px] h-[20px] shrink-0 flex items-center justify-center rounded text-sp-text-secondary hover:bg-sp-bg hover:text-sp-text"
                            >
                              <Pencil size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveBookmark(b.page)}
                              aria-label={`Delete bookmark page ${b.page}`}
                              title="Remove"
                              className="w-[20px] h-[20px] shrink-0 flex items-center justify-center rounded text-sp-text-secondary hover:bg-sp-danger hover:text-white"
                            >
                              <Trash2 size={11} />
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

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
