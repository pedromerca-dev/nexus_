import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, LoaderCircle, Search, X } from 'lucide-react';
import { normalizeGeoText, type GeoOption } from '../lib/geo/peru-ubigeo';

interface GeoComboboxProps {
  id: string;
  label: string;
  placeholder: string;
  searchPlaceholder?: string;
  value: string;
  options: GeoOption[];
  onChange: (code: string, option?: GeoOption) => void;
  disabled?: boolean;
  loading?: boolean;
  allowClear?: boolean;
  emptyMessage?: string;
  helperText?: string;
}

export function GeoCombobox({
  id,
  label,
  placeholder,
  searchPlaceholder = 'Buscar…',
  value,
  options,
  onChange,
  disabled = false,
  loading = false,
  allowClear = true,
  emptyMessage = 'No se encontraron resultados',
  helperText,
}: GeoComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.code === value) || null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeGeoText(query);
    if (!q) return options;
    return options.filter((opt) => normalizeGeoText(opt.name).includes(q));
  }, [options, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 0);
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const selectOption = (opt: GeoOption) => {
    onChange(opt.code, opt);
    setOpen(false);
    setQuery('');
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange('', undefined);
    setQuery('');
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => Math.min(filteredOptions.length - 1, prev + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const target = filteredOptions[activeIndex];
      if (target) selectOption(target);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-600">
        {label}
      </label>

      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-listbox`}
        aria-haspopup="listbox"
        disabled={disabled || loading}
        onClick={() => {
          if (disabled || loading) return;
          setOpen((prev) => !prev);
          setQuery('');
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm transition outline-none ${
          disabled || loading
            ? 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400'
            : open
              ? 'border-[#2457E8] bg-white text-[#101D49] ring-4 ring-blue-100'
              : 'border-slate-200 bg-white text-[#101D49] hover:border-slate-300 focus:border-[#2457E8] focus:ring-4 focus:ring-blue-100'
        }`}
      >
        <span className={`truncate ${selectedOption ? 'text-[#101D49]' : 'text-slate-400'}`}>
          {loading ? 'Cargando ubicaciones…' : selectedOption ? selectedOption.name : placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {allowClear && selectedOption && !disabled && !loading && (
            <span
              role="button"
              tabIndex={-1}
              aria-label={`Limpiar ${label}`}
              onClick={handleClear}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          {loading ? (
            <LoaderCircle className="h-4 w-4 animate-spin text-[#2457E8]" />
          ) : (
            <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
          )}
        </span>
      </button>

      {helperText && (
        <p className="mt-1 text-[11px] text-slate-400">{helperText}</p>
      )}

      {open && !disabled && !loading && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          aria-label={label}
          className="absolute left-0 right-0 z-[140] mt-1.5 overflow-hidden rounded-xl border border-[#E5EAF3] bg-white shadow-xl"
        >
          <div className="border-b border-[#E5EAF3] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-slate-200 bg-[#F6F8FC] py-1.5 pl-8 pr-3 text-xs text-[#101D49] placeholder:text-slate-400 outline-none focus:border-[#2457E8] focus:bg-white"
              />
            </div>
          </div>

          <div className="max-h-52 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500">{emptyMessage}</p>
            ) : (
              filteredOptions.map((opt, idx) => {
                const selected = opt.code === value;
                const active = idx === activeIndex;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition ${
                      selected
                        ? 'bg-[#2457E8]/10 font-semibold text-[#2457E8]'
                        : active
                          ? 'bg-[#F6F8FC] text-[#101D49]'
                          : 'text-slate-700 hover:bg-[#F6F8FC]'
                    }`}
                  >
                    <span className="truncate">{opt.name}</span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#2457E8]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
