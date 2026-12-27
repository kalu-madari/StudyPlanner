import {
  useEffect,
  useRef,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

export interface PdfSearchBarProps {
  query: string;
  focusTick: number;
  isSearching: boolean;
  matchCount: number;
  activeMatchIndex: number;
  isTruncated: boolean;
  onQueryChange: (nextQuery: string) => void;
  onNextMatch: () => void;
  onPrevMatch: () => void;
  onClose: () => void;
}

export default function PdfSearchBar({
  query,
  focusTick,
  isSearching,
  matchCount,
  activeMatchIndex,
  isTruncated,
  onQueryChange,
  onNextMatch,
  onPrevMatch,
  onClose,
}: PdfSearchBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusTick]);

  const handleRootKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      onClose();
    }
  };

  const handleInputKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;

    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      if (e.shiftKey) {
        onPrevMatch();
      } else {
        onNextMatch();
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      onClose();
    }
  };

  let statusText: string | null = null;
  if (query.trim().length > 0) {
    if (isSearching) {
      statusText = 'Searching…';
    } else if (matchCount === 0) {
      statusText = '0 of 0';
    } else {
      statusText = `${Math.max(0, activeMatchIndex) + 1} of ${matchCount}${isTruncated ? '+' : ''}`;
    }
  }

  const buttonClass =
    'w-[22px] h-[22px] shrink-0 flex items-center justify-center rounded text-sp-text-secondary hover:bg-sp-surface-2 hover:text-sp-text transition-colors disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div
      data-pdf-search-bar="true"
      role="search"
      aria-label="Search PDF"
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={handleRootKeyDown}
      className="absolute top-1.5 right-2 z-20 h-[34px] w-[280px] max-w-[calc(100%-16px)] bg-sp-surface border border-sp-border rounded-lg shadow-xl px-2 flex items-center gap-1 text-sp-text select-none"
    >
      <input
        ref={inputRef}
        type="text"
        aria-label="Find in PDF"
        placeholder="Find..."
        spellCheck={false}
        autoComplete="off"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={handleInputKeyDown}
        className="flex-1 min-w-0 h-[24px] bg-transparent text-xs text-sp-text placeholder:text-sp-text-secondary/70 focus:outline-none"
      />

      {statusText !== null && (
        <span
          aria-live="polite"
          className="text-[11px] text-sp-text-secondary tabular-nums whitespace-nowrap shrink-0"
        >
          {statusText}
        </span>
      )}

      <button
        type="button"
        onClick={onPrevMatch}
        disabled={matchCount === 0}
        aria-label="Previous match"
        title="Previous match (Shift+Enter)"
        className={buttonClass}
      >
        <ChevronUp size={13} />
      </button>

      <button
        type="button"
        onClick={onNextMatch}
        disabled={matchCount === 0}
        aria-label="Next match"
        title="Next match (Enter)"
        className={buttonClass}
      >
        <ChevronDown size={13} />
      </button>

      <button
        type="button"
        onClick={onClose}
        aria-label="Close search"
        title="Close search (Escape)"
        className={buttonClass}
      >
        <X size={13} />
      </button>
    </div>
  );
}
