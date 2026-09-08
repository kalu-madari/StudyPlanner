import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '../../utils/tw';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  disabled?: boolean;
  className?: string;
  error?: boolean;
  'aria-label'?: string;
}

export function Select({ value, onChange, options, disabled, className, error, 'aria-label': ariaLabel }: SelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);

  const selectedOption = options.find(o => o.value === value) || options[0];

  useEffect(() => {
    if (isOpen) {
      const idx = options.findIndex(o => o.value === value);
      setHighlightedIndex(idx >= 0 ? idx : 0);
    }
  }, [isOpen, value, options]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    
    switch (e.key) {
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (isOpen) {
          if (highlightedIndex >= 0 && highlightedIndex < options.length) {
            onChange(options[highlightedIndex].value);
          }
          setIsOpen(false);
        } else {
          setIsOpen(true);
        }
        break;
      case 'Escape':
        e.preventDefault();
        setIsOpen(false);
        break;
      case 'ArrowDown':
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
        } else {
          setHighlightedIndex(prev => Math.min(prev + 1, options.length - 1));
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!isOpen) {
          setIsOpen(true);
        } else {
          setHighlightedIndex(prev => Math.max(prev - 1, 0));
        }
        break;
      case 'Home':
        e.preventDefault();
        if (isOpen) setHighlightedIndex(0);
        break;
      case 'End':
        e.preventDefault();
        if (isOpen) setHighlightedIndex(options.length - 1);
        break;
    }
  };

  const handleOptionClick = (val: string) => {
    onChange(val);
    setIsOpen(false);
  };

  // Adjust scroll when highlighting with keyboard
  useEffect(() => {
    if (isOpen && listboxRef.current && highlightedIndex >= 0) {
      const el = listboxRef.current.children[highlightedIndex] as HTMLElement;
      if (el) {
        const listRect = listboxRef.current.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        if (elRect.bottom > listRect.bottom) {
          listboxRef.current.scrollTop += (elRect.bottom - listRect.bottom);
        } else if (elRect.top < listRect.top) {
          listboxRef.current.scrollTop -= (listRect.top - elRect.top);
        }
      }
    }
  }, [highlightedIndex, isOpen]);

  return (
    <div 
      className={cn("relative w-full", className)} 
      ref={containerRef}
    >
      <div
        role="combobox"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls="select-listbox"
        aria-label={ariaLabel || "Select an option"}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={handleKeyDown}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={cn(
          "flex items-center justify-between w-full px-3 py-2 text-sm bg-background-primary border rounded-md cursor-pointer select-none outline-none transition-colors",
          error ? "border-red-500" : "border-background-tertiary",
          isOpen ? "ring-2 ring-accent-main border-accent-main" : "hover:border-text-tertiary focus:ring-2 focus:ring-accent-main focus:border-accent-main",
          disabled ? "opacity-50 cursor-not-allowed bg-background-secondary" : ""
        )}
      >
        <span className="truncate">{selectedOption?.label}</span>
        <ChevronDown className={cn("w-4 h-4 ml-2 text-text-tertiary transition-transform", isOpen ? "rotate-180" : "")} />
      </div>

      {isOpen && (
        <ul
          id="select-listbox"
          ref={listboxRef}
          role="listbox"
          className="absolute z-50 w-full py-1 mt-1 overflow-auto text-sm bg-background-primary border border-background-tertiary rounded-md shadow-lg max-h-60"
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isHighlighted = index === highlightedIndex;

            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                onClick={(e) => { e.stopPropagation(); handleOptionClick(option.value); }}
                onMouseEnter={() => setHighlightedIndex(index)}
                className={cn(
                  "flex items-center justify-between px-3 py-2 cursor-pointer select-none",
                  isHighlighted ? "bg-background-tertiary" : "",
                  isSelected && !isHighlighted ? "bg-accent-main/10 text-accent-main font-medium" : ""
                )}
              >
                <span className="truncate block">{option.label}</span>
                {isSelected && <Check className="w-4 h-4 text-accent-main shrink-0 ml-2" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
