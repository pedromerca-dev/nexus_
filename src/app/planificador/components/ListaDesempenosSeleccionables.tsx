'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, CheckSquare, Square } from 'lucide-react';
import {
  formatearContadorDesempenos,
  type ItemDesempenoSeleccionable,
} from '../../../lib/curriculum/desempenos-seleccion';

interface ListaDesempenosSeleccionablesProps {
  items: ItemDesempenoSeleccionable[];
  selectedKeys: string[];
  onToggle: (item: ItemDesempenoSeleccionable) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  disabled?: boolean;
  tituloSeccion?: string;
  emptyMessage?: string;
  mostrarCompetencia?: boolean;
  mostrarEtiquetaEdadOGrado?: boolean;
  longitudVistaPrevia?: number;
}

export function ListaDesempenosSeleccionables({
  items,
  selectedKeys,
  onToggle,
  onSelectAll,
  onClearAll,
  disabled = false,
  tituloSeccion = 'Desempeños del grado',
  emptyMessage = 'No hay desempeños oficiales disponibles para esta selección.',
  mostrarCompetencia = true,
  mostrarEtiquetaEdadOGrado = false,
  longitudVistaPrevia = 185,
}: ListaDesempenosSeleccionablesProps) {
  const [expandidos, setExpandidos] = useState<Set<string>>(() => new Set());

  const seleccionSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const cantidadSeleccionada = useMemo(
    () => items.reduce((acc, item) => acc + (seleccionSet.has(item.key) ? 1 : 0), 0),
    [items, seleccionSet]
  );

  const todosSeleccionados = items.length > 0 && cantidadSeleccionada === items.length;
  const algunoSeleccionado = cantidadSeleccionada > 0;

  const alternarExpansion = (key: string) => {
    setExpandidos((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (items.length === 0) {
    return (
      <div className="space-y-1.5">
        <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">
          {tituloSeccion}
        </p>
        <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
          {emptyMessage}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#64748B]">
            {tituloSeccion}
          </p>
          <span
            aria-live="polite"
            className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
              algunoSeleccionado
                ? 'bg-[#2457E8]/10 text-[#2457E8]'
                : 'bg-[#F1F5F9] text-[#64748B]'
            }`}
          >
            {formatearContadorDesempenos(cantidadSeleccionada)}
            <span className="font-normal opacity-80"> · de {items.length}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={disabled || todosSeleccionados}
            onClick={onSelectAll}
            className="inline-flex items-center gap-1 rounded-md border border-[#DCE3F0] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#101D49] hover:border-[#2457E8]/40 hover:text-[#2457E8] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <CheckSquare className="h-3 w-3" />
            <span>Seleccionar todos</span>
          </button>
          <button
            type="button"
            disabled={disabled || !algunoSeleccionado}
            onClick={onClearAll}
            className="inline-flex items-center gap-1 rounded-md border border-[#DCE3F0] bg-white px-2 py-1 text-[10.5px] font-semibold text-[#475569] hover:border-[#94A3B8] hover:text-[#101D49] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Square className="h-3 w-3" />
            <span>Deseleccionar todos</span>
          </button>
        </div>
      </div>

      <ul className="space-y-2" role="list">
        {items.map((item, idx) => {
          const checked = seleccionSet.has(item.key);
          const textoBase = item.displayText || item.text;
          const esLargo = textoBase.length > longitudVistaPrevia;
          const tieneDetalleExtra = Boolean(item.example || item.examples?.length || item.note);
          const puedeExpandir = esLargo || tieneDetalleExtra;
          const expandido = expandidos.has(item.key);
          const textoVisible =
            esLargo && !expandido
              ? `${textoBase.slice(0, longitudVistaPrevia).trim()}…`
              : textoBase;
          const mostrarCompetenciaBadge = mostrarCompetencia && Boolean(item.competencyName);
          const mostrarCapacidadBadge = Boolean(item.capacityLabel);
          const mostrarEdadOGradoBadge = mostrarEtiquetaEdadOGrado && Boolean(item.ageOrGradeLabel);
          const mostrarCompartidoBadge = Boolean(item.sharedBySource);
          const hayBadges =
            mostrarCompetenciaBadge ||
            mostrarCapacidadBadge ||
            mostrarEdadOGradoBadge ||
            mostrarCompartidoBadge;

          return (
            <li
              key={item.key}
              className={`rounded-lg border transition-colors ${
                checked
                  ? 'border-[#2457E8]/45 bg-[#2457E8]/[0.045]'
                  : 'border-[#E5EAF3] bg-white hover:border-[#CBD5E1]'
              }`}
            >
              <div className="flex items-start gap-2.5 p-2.5">
                <input
                  id={`desempeno-${item.key}`}
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={() => onToggle(item)}
                  aria-label={`Desempeño ${idx + 1} de ${item.competencyName}`}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#2457E8] cursor-pointer disabled:cursor-not-allowed"
                />

                <div className="min-w-0 flex-1 space-y-1.5">
                  {hayBadges && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {mostrarCompetenciaBadge && (
                        <span className="inline-flex max-w-full items-center rounded bg-[#EEF2FA] px-1.5 py-0.5 text-[10px] font-semibold text-[#1E3A8A] truncate">
                          {item.competencyName}
                        </span>
                      )}
                      {mostrarCapacidadBadge && (
                        <span className="inline-flex max-w-full items-center rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-medium text-emerald-800 truncate">
                          Capacidad: {item.capacityLabel}
                        </span>
                      )}
                      {mostrarEdadOGradoBadge && (
                        <span className="inline-flex items-center rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#475569]">
                          {item.ageOrGradeLabel}
                        </span>
                      )}
                      {mostrarCompartidoBadge && (
                        <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                          Compartido en la fuente
                        </span>
                      )}
                    </div>
                  )}

                  <label
                    htmlFor={`desempeno-${item.key}`}
                    className={`block text-[11.5px] leading-relaxed cursor-pointer ${
                      checked ? 'text-[#101D49]' : 'text-[#334155]'
                    }`}
                  >
                    {textoVisible}
                  </label>

                  {expandido && tieneDetalleExtra && (
                    <div className="space-y-1.5 pt-1">
                      {item.example && (
                        <p className="border-l-2 border-[#CBD5E1] pl-2 text-[10.5px] italic leading-relaxed text-[#475569]">
                          <strong className="not-italic font-semibold text-[#334155]">
                            Ejemplo:
                          </strong>{' '}
                          {item.example}
                        </p>
                      )}
                      {item.examples && item.examples.length > 0 && (
                        <div className="border-l-2 border-[#CBD5E1] pl-2 space-y-1 text-[10.5px] italic leading-relaxed text-[#475569]">
                          <strong className="block not-italic font-semibold text-[#334155]">
                            Ejemplos de la fuente:
                          </strong>
                          {item.examples.map((ex, i) => (
                            <p key={i}>{ex}</p>
                          ))}
                        </div>
                      )}
                      {item.note && (
                        <p className="rounded border-l-2 border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-[10px] leading-relaxed text-[#475569]">
                          <strong className="font-semibold text-[#334155]">
                            Nota curricular:
                          </strong>{' '}
                          {item.note}
                        </p>
                      )}
                    </div>
                  )}

                  {puedeExpandir && (
                    <button
                      type="button"
                      onClick={() => alternarExpansion(item.key)}
                      aria-expanded={expandido}
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#2457E8] hover:text-[#1D4ED8] cursor-pointer"
                    >
                      {expandido ? (
                        <>
                          <ChevronUp className="h-3 w-3" />
                          <span>Contraer</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3 w-3" />
                          <span>Expandir texto completo</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
