'use client';

/**
 * @file src/app/planificador/components/NexusLogo.tsx
 * @description Componente oficial del logotipo de NEXUS — Planificador Curricular CNEB con IA.
 * Utiliza la imagen oficial sin alterar su diseño, proporciones originales ni paleta de colores.
 */

import React from 'react';

export interface NexusLogoProps {
  /**
   * Tamaño del logotipo
   * - 'sm': Altura ~32px (ideal para barras superiores compactas y móvil)
   * - 'md': Altura ~40px (ideal para cabecera de sidebar)
   * - 'lg': Altura ~56px
   * - 'hero': Altura ~88px (ideal para pantalla de bienvenida)
   */
  size?: 'sm' | 'md' | 'lg' | 'hero';
  /** Muestra u oculta la etiqueta contextual secundaria */
  conSubtitulo?: boolean;
  /** Clases CSS adicionales para el contenedor */
  className?: string;
  /** Si es clickable como enlace hacia la vista principal */
  onClick?: () => void;
}

const ALTURA_POR_TAMANO = {
  sm: 'h-8',
  md: 'h-10',
  lg: 'h-14',
  hero: 'h-20 sm:h-24',
};

export function NexusLogo({
  size = 'md',
  conSubtitulo = false,
  className = '',
  onClick,
}: NexusLogoProps) {
  const altura = ALTURA_POR_TAMANO[size];

  const contenido = (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {/* Logotipo oficial de NEXUS respetando diseño, proporciones y colores originales */}
      <img
        src="/nexus-logo.png"
        alt="NEXUS — Planificador Curricular CNEB con Inteligencia Artificial"
        className={`${altura} w-auto object-contain shrink-0`}
        loading="eager"
        decoding="async"
      />

      {conSubtitulo && (
        <div className="flex flex-col justify-center min-w-0">
          <span className="text-[10px] font-mono font-bold tracking-wider uppercase text-[#2457E8]">
            Planificador CNEB
          </span>
          <span className="text-[11px] text-[#64748B] font-medium truncate">
            Inteligencia Artificial Educativa
          </span>
        </div>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2457E8] rounded-lg transition-transform active:scale-95 cursor-pointer"
        title="NEXUS — Ir al inicio"
      >
        {contenido}
      </button>
    );
  }

  return contenido;
}

export default NexusLogo;
