'use client';

import React, { useState } from 'react';
import { Eraser, Lightbulb } from 'lucide-react';

export interface AccionesSeccionEjemploProps {
  /** Identificador estable de la sección (solo para accesibilidad). */
  etiquetaSeccion: string;
  /** True si al menos uno de los campos de esta sección ya tiene contenido. */
  tieneContenido: boolean;
  /** Carga únicamente los datos de ejemplo de esta sección. */
  onCargarEjemplo: () => void;
  /** Limpia únicamente los campos de esta sección. */
  onLimpiarSeccion: () => void;
  disabled?: boolean;
  /** Variante compacta para cabeceras de campos pequeños. */
  compacto?: boolean;
  /** Textos personalizables para reutilizar en barras por paso. */
  textoCargar?: string;
  textoLimpiar?: string;
  textoConfirmar?: string;
}

/**
 * Controles secundarios discretos por sección:
 * - "Cargar ejemplo": solicita confirmación inline si la sección ya tiene contenido
 *   (sin window.confirm / window.alert).
 * - "Limpiar sección": borra únicamente esta sección sin afectar el resto del formulario.
 */
export function AccionesSeccionEjemplo({
  etiquetaSeccion,
  tieneContenido,
  onCargarEjemplo,
  onLimpiarSeccion,
  disabled = false,
  compacto = false,
  textoCargar = 'Cargar ejemplo',
  textoLimpiar = 'Limpiar sección',
  textoConfirmar = '¿Reemplazar contenido?',
}: AccionesSeccionEjemploProps) {
  const [confirmandoReemplazo, setConfirmandoReemplazo] = useState(false);

  const handleClickEjemplo = () => {
    if (disabled) return;
    if (tieneContenido) {
      setConfirmandoReemplazo(true);
      return;
    }
    onCargarEjemplo();
  };

  const handleConfirmar = () => {
    setConfirmandoReemplazo(false);
    onCargarEjemplo();
  };

  const handleCancelar = () => {
    setConfirmandoReemplazo(false);
  };

  const handleLimpiar = () => {
    if (disabled) return;
    setConfirmandoReemplazo(false);
    onLimpiarSeccion();
  };

  const btnBase = compacto
    ? 'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap'
    : 'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap';

  if (confirmandoReemplazo) {
    return (
      <div
        role="group"
        aria-label={`Confirmar reemplazo en ${etiquetaSeccion}`}
        className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-900"
      >
        <span>{textoConfirmar}</span>
        <button
          type="button"
          onClick={handleConfirmar}
          disabled={disabled}
          className="rounded-md bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-amber-700 transition-colors cursor-pointer disabled:opacity-50"
        >
          Reemplazar
        </button>
        <button
          type="button"
          onClick={handleCancelar}
          className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-100/60 transition-colors cursor-pointer"
        >
          Cancelar
        </button>
      </div>
    );
  }

  return (
    <div
      className="inline-flex flex-wrap items-center gap-1.5 shrink-0"
      aria-label={`Acciones de ${etiquetaSeccion}`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={handleClickEjemplo}
        className={`${btnBase} border border-[#2457E8]/20 bg-[#2457E8]/[0.04] text-[#2457E8] hover:bg-[#2457E8]/10`}
        title={`Cargar ejemplo para ${etiquetaSeccion}`}
      >
        <Lightbulb className={compacto ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        <span>{textoCargar}</span>
      </button>
      <button
        type="button"
        disabled={disabled || !tieneContenido}
        onClick={handleLimpiar}
        className={`${btnBase} border border-[#E5EAF3] bg-white text-[#64748B] hover:bg-[#F6F8FC] hover:text-[#101D49]`}
        title={`Limpiar solo ${etiquetaSeccion}`}
      >
        <Eraser className={compacto ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        <span>{textoLimpiar}</span>
      </button>
    </div>
  );
}
