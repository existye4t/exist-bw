import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useI18n } from '../useI18n';
import type { Lang } from '../messages';

const LANGUAGES: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'tr', label: 'Türkçe' },
];

export const LanguageMenu: React.FC<{ opensAbove?: boolean }> = ({ opensAbove = false }) => {
  const { lang, setLang, t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const listId = useId();
  const selected = LANGUAGES.findIndex((item) => item.code === lang);

  useEffect(() => {
    if (!open) return;
    options.current[selected]?.focus();
    const onPointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open, selected]);

  function closeAndFocus() {
    setOpen(false);
    trigger.current?.focus();
  }

  function moveOption(event: React.KeyboardEvent, index: number) {
    const last = LANGUAGES.length - 1;
    switch (event.key) {
      case 'ArrowDown': options.current[Math.min(last, index + 1)]?.focus(); break;
      case 'ArrowUp': options.current[Math.max(0, index - 1)]?.focus(); break;
      case 'Home': options.current[0]?.focus(); break;
      case 'End': options.current[last]?.focus(); break;
      case 'Escape': closeAndFocus(); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <div className="relative" ref={ref} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button
        ref={trigger}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          setOpen(true);
        }}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={t('lang.label')}
        className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pr-2.5 pl-3 text-[13px] text-white/80 backdrop-blur-md transition-colors hover:border-white/20 hover:text-white"
      >
        <span className="font-mono text-[11px] tracking-widest">{lang.toUpperCase()}</span>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && <div
        id={listId}
        role="listbox"
        aria-label={t('lang.label')}
        className={`absolute z-50 w-40 overflow-hidden rounded-xl border border-white/10 bg-black/80 shadow-2xl shadow-black/50 backdrop-blur-xl ${
          opensAbove ? 'bottom-full left-0 mb-2' : 'right-0 mt-2'
        }`}
      >
        {LANGUAGES.map((item, index) => {
          const active = item.code === lang;
          return (
            <button
              key={item.code}
              role="option"
              tabIndex={-1}
              ref={(node) => { options.current[index] = node; }}
              aria-selected={active}
              onKeyDown={(event) => moveOption(event, index)}
              onClick={() => {
                setLang(item.code);
                closeAndFocus();
              }}
              className={`flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition-colors focus-visible:bg-white/15 focus-visible:text-white ${
                active ? 'text-white' : 'text-white/60 hover:bg-white/[0.05] hover:text-white'
              }`}
            >
              <span className="flex-1">{item.label}</span>
              <Check className={`h-3.5 w-3.5 transition-opacity duration-200 ${active ? 'opacity-100' : 'opacity-0'}`} />
            </button>
          );
        })}
      </div>}
    </div>
  );
};
