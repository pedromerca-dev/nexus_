'use client';

/**
 * @file src/app/planificador/components/TarjetaDocumentoRama.tsx
 * @description Tarjeta de Artefacto Curricular CNEB dentro del flujo conversacional (FASE 3.2).
 * Formato compacto inspirado en ChatGPT Canvas y Claude Artifacts:
 * - Muestra la respuesta conversacional de NEXUS limpia y legible.
 * - Presenta el documento generado como un artefacto compacto (título, tipo, rama activa).
 * - Permite abrirlo inmediatamente en el panel derecho con "Abrir en Panel".
 * - Incluye acciones rápidas para editar, exportar a PDF y continuar la secuencia curricular.
 */

import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Layers,
  Lightbulb,
  Maximize2,
  RefreshCw,
  Sparkles,
  Target,
  User,
} from 'lucide-react';
import { DocumentoCurricularCNEB } from '../../../lib/prompts';
import { ArbolProyectoCurricular, MensajeChatCNEB } from './SidebarArbolProyectos';
import { NexusLogo } from './NexusLogo';

export interface TarjetaDocumentoRamaProps {
  msg: MensajeChatCNEB;
  doc: DocumentoCurricularCNEB;
  estaEnfocado: boolean;
  arbolProyecto: ArbolProyectoCurricular;
  cargandoIA: boolean;
  onAbrirEnPanel?: (docId: string) => void;
  onIntentoAccionDuranteCarga?: () => void;
  onAbrirArbolMovil?: () => void;
  onAbrirModal: (
    mensajeId: string,
    doc: DocumentoCurricularCNEB,
    modo: 'descargar' | 'formulario' | 'json'
  ) => void;
  onNavegarADocumento: (docId: string) => void;
  onGenerarORegenerarUnidad: (unidadNumero: number, instruccionOpcional?: string) => void;
  onGenerarORegenerarSesion: (
    unidadNumero: number,
    sesionNumero: number,
    instruccionOpcional?: string
  ) => void;
  onRegenerarDocumentoActual: (
    mensajeId: string,
    doc: DocumentoCurricularCNEB,
    instruccion: string
  ) => void;
}

const SUGERENCIAS_AJUSTE_RAPIDO = [
  'Profundizar criterios de evaluación formativa y rúbrica',
  'Incorporar material concreto estructurado del Minedu',
  'Adaptar actividades para trabajo colaborativo',
  'Vincular con la problemática comunitaria local',
];

export function TarjetaDocumentoRama({
  msg,
  doc,
  estaEnfocado,
  arbolProyecto,
  cargandoIA,
  onAbrirEnPanel,
  onIntentoAccionDuranteCarga,
  onAbrirArbolMovil,
  onAbrirModal,
  onNavegarADocumento,
  onGenerarORegenerarUnidad,
  onGenerarORegenerarSesion,
  onRegenerarDocumentoActual,
}: TarjetaDocumentoRamaProps) {
  const [mostrarAjusteIA, setMostrarAjusteIA] = useState<boolean>(false);
  const [instruccionAjuste, setInstruccionAjuste] = useState<string>('');

  const ejecutarSiNoEstaCargando = (accion: () => void) => {
    if (cargandoIA) {
      onIntentoAccionDuranteCarga?.();
      return;
    }
    accion();
  };

  const unidadActualNum = doc.unidadNumero ?? msg.unidadNumero ?? 1;
  const sesionActualNum = doc.sesionNumero ?? msg.sesionNumero ?? 1;
  const siguienteSesionCorrelativa = sesionActualNum + 1;

  // Buscar siguiente unidad pendiente en el árbol
  const numerosUnidadesCreadas = new Set(arbolProyecto.unidades.map((u) => u.unidadNumero));
  let siguienteUnidadPendiente = 1;
  while (numerosUnidadesCreadas.has(siguienteUnidadPendiente) && siguienteUnidadPendiente < 8) {
    siguienteUnidadPendiente++;
  }

  const handleEjecutarRegeneracionInline = (e: React.FormEvent) => {
    e.preventDefault();
    if (cargandoIA) {
      onIntentoAccionDuranteCarga?.();
      return;
    }
    onRegenerarDocumentoActual(
      msg.id,
      doc,
      instruccionAjuste.trim() ||
        'Profundizar las estrategias metodológicas y precisión de desempeños manteniendo la coherencia del proyecto.'
    );
    setMostrarAjusteIA(false);
    setInstruccionAjuste('');
  };

  const badgeTipo = {
    PCA: {
      etiqueta: 'PCA Anual',
      estilo: 'bg-[#101D49] text-white',
      icono: <Layers className="w-4 h-4 text-[#00A9CF]" />,
      colorIconoBg: 'bg-[#101D49]/10 text-[#101D49]',
    },
    UNIDAD: {
      etiqueta: `Unidad Didáctica ${unidadActualNum}`,
      estilo: 'bg-[#2457E8] text-white',
      icono: <FileSpreadsheet className="w-4 h-4 text-[#2457E8]" />,
      colorIconoBg: 'bg-[#2457E8]/10 text-[#2457E8]',
    },
    SESION: {
      etiqueta: `Sesión de Clase ${doc.sesionNumero || 1}`,
      estilo: 'bg-[#5935D8] text-white',
      icono: <BookOpen className="w-4 h-4 text-[#5935D8]" />,
      colorIconoBg: 'bg-[#5935D8]/10 text-[#5935D8]',
    },
    PLANIFICACION_CONTEXTO: {
      etiqueta: 'Planificación de Contexto',
      estilo: 'bg-[#C45B20] text-white',
      icono: <FileText className="w-4 h-4 text-[#C45B20]" />,
      colorIconoBg: 'bg-[#FEF2E8] text-[#C45B20]',
    },
  }[doc.tipoDocumento] || {
    etiqueta: 'Documento CNEB',
    estilo: 'bg-slate-800 text-white',
    icono: <FileText className="w-4 h-4 text-slate-800" />,
    colorIconoBg: 'bg-slate-100 text-slate-800',
  };

  const handleAbrirEnPanelDerecho = () => {
    if (onAbrirEnPanel) {
      onAbrirEnPanel(doc.id);
    } else {
      onNavegarADocumento(doc.id);
    }
  };

  return (
    <div
      id={`doc-card-${doc.id}`}
      className="flex items-start gap-3 sm:gap-3.5 scroll-mt-6 animate-in fade-in duration-200"
    >
      {/* Avatar oficial NEXUS */}
      <div className="shrink-0 mt-1">
        <NexusLogo size="sm" />
      </div>

      <div className="flex-1 min-w-0 space-y-2">
        {/* Encabezado Conversacional */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-bold text-[#101D49] font-display">
              NEXUS · Asistente Curricular
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Sincronizado en árbol
            </span>
            {msg.fecha && (
              <span className="text-[10px] text-[#64748B]">· {msg.fecha}</span>
            )}
          </div>

          {msg.etiquetaRama && (
            <span className="text-[10px] font-mono font-semibold text-[#2457E8] px-2 py-0.5 rounded bg-[#2457E8]/5 border border-[#2457E8]/20">
              {msg.etiquetaRama}
            </span>
          )}
        </div>

        {/* Respuesta Conversacional Explicativa de la IA */}
        {msg.contenidoTexto && (
          <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
            {msg.contenidoTexto}
          </p>
        )}

        {/* TARJETA DE ARTEFACTO COMPACTA (Estilo ChatGPT Canvas / Claude Artifacts) */}
        <div
          className={`bg-white border rounded-xl p-3 sm:p-3.5 transition-all space-y-2.5 ${
            estaEnfocado
              ? 'border-[#2457E8] ring-2 ring-[#2457E8]/20 shadow-nexus-md'
              : 'border-[#E5EAF3] shadow-nexus-sm hover:border-[#2457E8]/40'
          }`}
        >
          {/* Fila Principal del Artefacto */}
          <div className="flex items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {/* Icono del tipo de artefacto */}
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border border-slate-200/60 ${badgeTipo.colorIconoBg}`}
              >
                {badgeTipo.icono}
              </div>

              {/* Información y Título del Documento */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#2457E8] font-mono">
                    {badgeTipo.etiqueta}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span className="text-[10px] text-[#64748B] font-medium truncate">
                    {doc.datosInformativos.gradoYSeccion} ({doc.datosInformativos.areaCurricular})
                  </span>
                </div>
                <h3
                  onClick={handleAbrirEnPanelDerecho}
                  className="text-xs sm:text-sm font-bold text-[#101D49] truncate hover:text-[#2457E8] cursor-pointer transition-colors"
                  title="Abrir este documento en el panel derecho"
                >
                  {doc.tituloDocumento}
                </h3>
              </div>
            </div>

            {/* Botón Principal: Abrir en Panel Derecho */}
            <div className="shrink-0 flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleAbrirEnPanelDerecho}
                className="px-3 py-1.5 bg-gradient-to-r from-[#2457E8] to-[#101D49] hover:from-[#1b46bf] hover:to-[#0c1638] text-white text-[11px] sm:text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95"
                title="Ver y editar en el Panel Derecho"
              >
                <Eye className="w-3.5 h-3.5 text-[#00A9CF]" />
                <span className="hidden sm:inline">Ver en Panel</span>
                <span className="sm:hidden">Ver</span>
                <ArrowRight className="w-3 h-3 opacity-80" />
              </button>
            </div>
          </div>

          {/* Barra de Acciones Rápidas del Artefacto */}
          <div className="pt-2 border-t border-[#E5EAF3] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onAbrirModal(msg.id, doc, 'formulario')}
                className="px-2.5 py-1 bg-[#F6F8FC] hover:bg-[#E5EAF3] text-[#101D49] border border-[#E5EAF3] text-[11px] font-semibold rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                title="Editar datos del documento"
              >
                <Edit3 className="w-3 h-3 text-[#2457E8]" />
                <span>Editar</span>
              </button>

              <button
                type="button"
                onClick={() => onAbrirModal(msg.id, doc, 'descargar')}
                className="px-2.5 py-1 bg-[#F6F8FC] hover:bg-[#E5EAF3] text-[#101D49] border border-[#E5EAF3] text-[11px] font-semibold rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                title="Descargar documento en PDF oficial"
              >
                <Download className="w-3 h-3 text-[#2457E8]" />
                <span>PDF</span>
              </button>

              <button
                type="button"
                aria-disabled={cargandoIA}
                onClick={() => ejecutarSiNoEstaCargando(() => setMostrarAjusteIA((prev) => !prev))}
                className="px-2.5 py-1 bg-[#F6F8FC] hover:bg-[#E5EAF3] text-[#101D49] border border-[#E5EAF3] text-[11px] font-semibold rounded-md transition-colors flex items-center gap-1 cursor-pointer"
                title="Ajustar esta rama con IA"
              >
                <RefreshCw className={`w-3 h-3 text-[#5935D8] ${mostrarAjusteIA ? 'rotate-180' : ''}`} />
                <span>Ajustar IA</span>
              </button>
            </div>

            {/* Accesos de continuidad pedagógica según el tipo de documento */}
            <div className="flex items-center gap-1.5">
              {doc.tipoDocumento === 'PCA' && (
                <button
                  type="button"
                  disabled={cargandoIA}
                  onClick={() => ejecutarSiNoEstaCargando(() => onGenerarORegenerarUnidad(siguienteUnidadPendiente))}
                  className="px-2.5 py-1 bg-[#101D49] hover:bg-[#1a2d70] disabled:opacity-50 text-white text-[11px] font-bold rounded-md transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                >
                  <FileSpreadsheet className="w-3 h-3 text-[#00A9CF]" />
                  <span>+ Generar Unidad {siguienteUnidadPendiente}</span>
                </button>
              )}

              {doc.tipoDocumento === 'UNIDAD' && (
                <button
                  type="button"
                  disabled={cargandoIA}
                  onClick={() => ejecutarSiNoEstaCargando(() => onGenerarORegenerarSesion(unidadActualNum, 1))}
                  className="px-2.5 py-1 bg-[#101D49] hover:bg-[#1a2d70] disabled:opacity-50 text-white text-[11px] font-bold rounded-md transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                >
                  <BookOpen className="w-3 h-3 text-[#00A9CF]" />
                  <span>+ Generar Sesión 1</span>
                </button>
              )}

              {doc.tipoDocumento === 'SESION' && (
                <button
                  type="button"
                  disabled={cargandoIA}
                  onClick={() => ejecutarSiNoEstaCargando(() => onGenerarORegenerarSesion(unidadActualNum, siguienteSesionCorrelativa))}
                  className="px-2.5 py-1 bg-[#101D49] hover:bg-[#1a2d70] disabled:opacity-50 text-white text-[11px] font-bold rounded-md transition-all flex items-center gap-1 shadow-2xs cursor-pointer"
                >
                  <BookOpen className="w-3 h-3 text-[#00A9CF]" />
                  <span>+ Generar Sesión {siguienteSesionCorrelativa}</span>
                </button>
              )}
            </div>
          </div>

          {/* Formulario de Ajuste Rápido Desplegable */}
          {mostrarAjusteIA && (
            <div className="pt-2 border-t border-[#E5EAF3] space-y-2 animate-in fade-in duration-150">
              <div className="flex flex-wrap items-center gap-1">
                {SUGERENCIAS_AJUSTE_RAPIDO.slice(0, 3).map((sug, sIdx) => (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() => setInstruccionAjuste(sug)}
                    className="text-[10px] px-2 py-0.5 rounded bg-[#F6F8FC] hover:bg-[#2457E8]/10 text-slate-700 hover:text-[#2457E8] border border-[#E5EAF3] transition-colors cursor-pointer"
                  >
                    + {sug}
                  </button>
                ))}
              </div>

              <form onSubmit={handleEjecutarRegeneracionInline} className="flex gap-1.5">
                <input
                  type="text"
                  value={instruccionAjuste}
                  onChange={(e) => setInstruccionAjuste(e.target.value)}
                  placeholder="Describe la modificación pedagógica para esta rama..."
                  className="flex-1 px-3 py-1.5 text-xs bg-[#F6F8FC] border border-[#E5EAF3] rounded-lg text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:bg-white"
                />
                <button
                  type="submit"
                  disabled={cargandoIA}
                  className="px-3 py-1.5 bg-[#2457E8] hover:bg-[#1a46bf] disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-all cursor-pointer shadow-2xs flex items-center gap-1"
                >
                  <RefreshCw className={`w-3 h-3 ${cargandoIA ? 'animate-spin' : ''}`} />
                  <span>Ajustar</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
