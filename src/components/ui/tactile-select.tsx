import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface TactileSelectOption {
  value: string;
  label: string;
  description?: string;
}

interface TactileSelectProps {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: TactileSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
}

interface MenuPos {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  originY: 'top' | 'bottom';
}

export function TactileSelect({
  id,
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  ariaLabel,
  className,
  size = 'md',
  disabled = false,
}: TactileSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value) ?? null;

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 8;
    const desiredWidth = Math.max(rect.width, 176);
    const width = Math.min(desiredWidth, window.innerWidth - pad * 2);
    let left = rect.left;
    if (left + width > window.innerWidth - pad) {
      left = Math.max(pad, window.innerWidth - pad - width);
    }

    const spaceBelow = window.innerHeight - rect.bottom - pad - 6;
    const spaceAbove = rect.top - pad - 6;
    const estimatedHeight = Math.min(280, options.length * 44 + 12);
    const openUp = spaceBelow < Math.min(estimatedHeight, 180) && spaceAbove > spaceBelow;

    if (openUp) {
      const maxHeight = Math.max(120, Math.min(280, spaceAbove));
      setPos({
        top: Math.max(pad, rect.top - 6 - Math.min(estimatedHeight, maxHeight)),
        left,
        width,
        maxHeight,
        originY: 'bottom',
      });
    } else {
      const maxHeight = Math.max(120, Math.min(280, spaceBelow));
      setPos({
        top: rect.bottom + 6,
        left,
        width,
        maxHeight,
        originY: 'top',
      });
    }
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScrollOrResize = () => updatePosition();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (prev + 1) % Math.max(1, options.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) => (prev - 1 + Math.max(1, options.length)) % Math.max(1, options.length));
      } else if (e.key === 'Home') {
        e.preventDefault();
        setActiveIdx(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        setActiveIdx(Math.max(0, options.length - 1));
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const opt = options[activeIdx];
        if (opt) {
          onValueChange(opt.value);
          setOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, activeIdx, options, onValueChange, updatePosition]);

  const handleToggle = () => {
    if (disabled) return;
    if (!open) {
      const idx = options.findIndex((o) => o.value === value);
      setActiveIdx(idx >= 0 ? idx : 0);
      setOpen(true);
    } else {
      setOpen(false);
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={handleToggle}
        className={cn(
          'inline-flex w-full items-center justify-between gap-2 rounded-xl border border-input bg-canvas text-left text-ink transition-[transform,border-color,box-shadow,background-color] duration-150 active:scale-[0.985] cursor-pointer focus-visible:outline-none focus-visible:border-rule-strong focus-visible:ring-2 focus-visible:ring-accent/30 disabled:opacity-50 disabled:cursor-not-allowed',
          size === 'sm' ? 'min-h-[36px] px-3 py-1.5 text-xs' : 'min-h-[42px] px-3.5 py-2 text-xs',
          open && 'border-rule-strong ring-2 ring-accent/20',
          className
        )}
      >
        <span className={cn('truncate', !selectedOption && 'text-muted-foreground')}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={cn(
            'w-3.5 h-3.5 text-ink-muted shrink-0 transition-transform duration-150',
            open && 'rotate-180 text-ink'
          )}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menuRef}
                role="listbox"
                aria-label={ariaLabel}
                initial={{ opacity: 0, scale: 0.96, y: pos.originY === 'top' ? -4 : 4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: pos.originY === 'top' ? -4 : 4 }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'fixed',
                  top: pos.top,
                  left: pos.left,
                  width: pos.width,
                  maxHeight: pos.maxHeight,
                  transformOrigin: pos.originY === 'top' ? 'top left' : 'bottom left',
                }}
                className="z-[100] overflow-y-auto forma-scroll rounded-2xl border border-rule-strong bg-surface p-1.5 forma-float-shadow"
              >
                {options.map((opt, idx) => {
                  const selected = opt.value === value;
                  const highlighted = idx === activeIdx;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setActiveIdx(idx)}
                      onClick={() => {
                        onValueChange(opt.value);
                        setOpen(false);
                        triggerRef.current?.focus();
                      }}
                      className={cn(
                        'w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer',
                        selected
                          ? 'bg-accent text-accent-ink font-medium'
                          : highlighted
                          ? 'bg-canvas text-ink'
                          : 'text-ink-secondary hover:bg-canvas hover:text-ink'
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{opt.label}</span>
                        {opt.description && (
                          <span
                            className={cn(
                              'block text-[10px] truncate mt-0.5',
                              selected ? 'opacity-80' : 'text-ink-muted'
                            )}
                          >
                            {opt.description}
                          </span>
                        )}
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
