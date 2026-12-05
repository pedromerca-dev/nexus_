'use client';

/**
 * @file src/app/planificador/components/PanelDocumentoCurricular.tsx
 * @description Panel de Documento Curricular (Canvas / Inspector de Artefacto) de NEXUS.
 * Permite visualizar el documento curricular completo en paralelo con el chat,
 * navegar entre secciones pedagógicas, editar, regenerar in-place y exportar a PDF oficial.
 */

import React, { useEffect, useState } from 'react';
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
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Layers,
  Maximize2,
  Minimize2,
  RefreshCw,
  Sparkles,
  Target,
  User,
  X,
} from 'lucide-react';
import { DocumentoCurricularCNEB } from '../../../lib/prompts';
import { ArbolProyectoCurricular } from './SidebarArbolProyectos';

export interface PanelDocumentoCurricularProps {
  abierto: boolean;
  expandido: boolean;
  modoModal?: boolean;
  doc: DocumentoCurricularCNEB | null;
  mensajeId?: string;
  arbolProyecto: ArbolProyectoCurricular;
  cargandoIA: boolean;
  onCerrar: () => void;
  onToggleExpandir: () => void;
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

const SECCIONES_CURRICULARES = [
  { id: 'sec-prep', numero: 'I', etiqueta: 'I. Caracterización', etiquetaCorta: 'Caracterización' },
  { id: 'sec-situacion', numero: 'II', etiqueta: 'II. Situación Significativa', etiquetaCorta: 'Situación' },
  { id: 'sec-propositos', numero: 'III', etiqueta: 'III. Propósitos y Criterios', etiquetaCorta: 'Propósitos' },
  { id: 'sec-secuencia', numero: 'IV', etiqueta: 'IV. Secuencia Didáctica', etiquetaCorta: 'Secuencia' },
  { id: 'sec-enfoques', numero: 'V', etiqueta: 'V. Enfoques Transversales', etiquetaCorta: 'Enfoques' },
  { id: 'sec-evaluacion', numero: 'VI', etiqueta: 'VI. Evaluación y Recursos', etiquetaCorta: 'Evaluación' },
];

export function PanelDocumentoCurricular({
  abierto,
  expandido,
  modoModal = false,
  doc,
  mensajeId = 'msg-current',
  arbolProyecto,
  cargandoIA,
  onCerrar,
  onToggleExpandir,
  onAbrirModal,
  onNavegarADocumento,
  onGenerarORegenerarUnidad,
  onGenerarORegenerarSesion,
  onRegenerarDocumentoActual,
}: PanelDocumentoCurricularProps) {
  const [mostrarAjusteIA, setMostrarAjusteIA] = useState<boolean>(false);
  const [instruccionAjuste, setInstruccionAjuste] = useState<string>('');
  const [seccionActivaId, setSeccionActivaId] = useState<string>('sec-prep');

  // Cada documento nuevo comienza siempre desde la primera sección (ítem I).
  useEffect(() => {
    if (!abierto || !doc) return;
    setSeccionActivaId('sec-prep');
    const timer = window.setTimeout(() => {
      const primeraSeccion = document.getElementById('sec-prep');
      if (primeraSeccion) {
        primeraSeccion.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [abierto, doc?.id]);

  if (!abierto || !doc) return null;

  const unidadActualNum = doc.unidadNumero ?? 1;
  const sesionActualNum = doc.sesionNumero ?? 1;
  const unidadesPCA = arbolProyecto.pcaPrincipal?.documento.secuenciaDidactica || [];
  const limiteUnidadesPCA = unidadesPCA.length || 8;
  const siguienteUnidadCorrelativa = Math.min(limiteUnidadesPCA, unidadActualNum + 1);
  const siguienteSesionCorrelativa = sesionActualNum + 1;

  // El PCA es la fuente de verdad para determinar cuántas unidades pueden generarse.
  const numerosUnidadesCreadas = new Set(arbolProyecto.unidades.map((u) => u.unidadNumero));
  let siguienteUnidadPendiente = 1;
  while (numerosUnidadesCreadas.has(siguienteUnidadPendiente) && siguienteUnidadPendiente <= limiteUnidadesPCA) {
    siguienteUnidadPendiente++;
  }

  // Siguiente sesión pendiente
  const nodoUnidadActual = arbolProyecto.unidades.find(
    (u) => u.unidadNumero === unidadActualNum
  );
  const numerosSesionesCreadasEnUnidad = new Set(
    (nodoUnidadActual?.sesionesHijas || []).map((s) => s.sesionNumero)
  );
  const unidadPCAActual = unidadesPCA.find((item, index) => {
    const numero = Number(String(item.numero || '').match(/\d+/)?.[0] || index + 1);
    return numero === unidadActualNum;
  });
  const limiteSesionesPCA = unidadPCAActual?.sesionesSugeridas?.length || 4;
  let siguienteSesionPendiente = 1;
  while (
    numerosSesionesCreadasEnUnidad.has(siguienteSesionPendiente) &&
    siguienteSesionPendiente <= limiteSesionesPCA
  ) {
    siguienteSesionPendiente++;
  }

  const handleEjecutarRegeneracionInline = (e: React.FormEvent) => {
    e.preventDefault();
    if (cargandoIA) return;
    onRegenerarDocumentoActual(
      mensajeId,
      doc,
      instruccionAjuste.trim() ||
        'Profundizar las estrategias metodológicas y precisión de desempeños manteniendo la coherencia del proyecto.'
    );
    setMostrarAjusteIA(false);
    setInstruccionAjuste('');
  };

  const badgeTipo = {
    PCA: {
      etiqueta: 'MATRIZ MAESTRA',
      detalle: 'PCA ANUAL',
      estilo: 'bg-[#101D49] text-white',
      icono: <Layers className="w-3.5 h-3.5 text-[#00A9CF] shrink-0" />,
    },
    UNIDAD: {
      etiqueta: `UNIDAD ${unidadActualNum}`,
      detalle: 'DIDÁCTICA',
      estilo: 'bg-[#2457E8] text-white',
      icono: <FileSpreadsheet className="w-3.5 h-3.5 text-white shrink-0" />,
    },
    SESION: {
      etiqueta: `SESIÓN ${doc.sesionNumero || 1}`,
      detalle: 'APRENDIZAJE',
      estilo: 'bg-[#5935D8] text-white',
      icono: <BookOpen className="w-3.5 h-3.5 text-[#00A9CF] shrink-0" />,
    },
  }[doc.tipoDocumento] || {
    etiqueta: 'DOCUMENTO',
    detalle: 'CNEB',
    estilo: 'bg-slate-800 text-white',
    icono: <FileText className="w-3.5 h-3.5 shrink-0" />,
  };

  const hacerScrollASeccion = (id: string) => {
    setSeccionActivaId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      aria-label="Panel de Documento Curricular"
      className={`bg-white flex flex-col h-full shadow-xl transition-all duration-300 ${
        modoModal
          ? 'fixed inset-0 z-[100] w-full h-[100dvh] border-0 rounded-none'
          : `border-l border-[#E5EAF3] z-30 ${expandido ? 'fixed inset-0 z-50 w-full' : 'w-full h-full'}`
      }`}
    >
      {/* Cabecera del documento. En modo modal solo se permite cerrar. */}
      <header className="px-4 sm:px-6 py-3 border-b border-[#E5EAF3] bg-white flex items-center justify-between gap-3 shrink-0 w-full min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wider uppercase shrink-0 select-none ${badgeTipo.estilo}`}>
            {badgeTipo.icono}
            <span>{badgeTipo.etiqueta}</span>
          </span>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-[#101D49] truncate">{doc.tituloDocumento}</h2>
            <span className="text-[10px] text-[#64748B] block truncate">
              {doc.datosInformativos.gradoYSeccion} · {doc.datosInformativos.areaCurricular}
            </span>
          </div>
        </div>
        {modoModal ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onAbrirModal(mensajeId, doc, 'formulario')}
              className="min-h-9 rounded-lg border border-[#E5EAF3] bg-white px-3 text-xs font-semibold text-[#101D49] hover:bg-[#F6F8FC] inline-flex items-center gap-1.5"
              title="Editar contenido del documento"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#2457E8]" /> <span className="hidden sm:inline">Editar</span>
            </button>
            <button
              type="button"
              onClick={() => onAbrirModal(mensajeId, doc, 'descargar')}
              className="min-h-9 rounded-lg bg-gradient-to-r from-[#2457E8] to-[#101D49] px-3 text-xs font-bold text-white inline-flex items-center gap-1.5"
              title="Exportar PDF"
            >
              <Download className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Exportar PDF</span>
            </button>
            <button
              type="button"
              onClick={onCerrar}
              className="h-10 w-10 shrink-0 rounded-xl border border-[#E5EAF3] bg-white text-[#64748B] hover:bg-[#F6F8FC] hover:text-[#101D49] flex items-center justify-center transition"
              aria-label="Cerrar documento"
              title="Cerrar documento"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onAbrirModal(mensajeId, doc, 'formulario')}
              className="min-h-[34px] px-2.5 py-1 bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] text-[#101D49] text-xs font-semibold rounded-lg flex items-center gap-1.5"
              title="Editar contenido del documento"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#2457E8]" /><span>Editar</span>
            </button>
            <button
              type="button"
              disabled={cargandoIA}
              onClick={() => setMostrarAjusteIA((prev) => !prev)}
              className="min-h-[34px] px-2.5 py-1 bg-white border border-[#E5EAF3] text-[#101D49] text-xs font-semibold rounded-lg flex items-center gap-1.5 disabled:opacity-50"
              title="Ajustar o regenerar esta rama con IA"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#5935D8]" /><span>Ajustar IA</span>
            </button>
            <button
              type="button"
              onClick={() => onAbrirModal(mensajeId, doc, 'descargar')}
              className="min-h-[34px] px-3 py-1 bg-gradient-to-r from-[#2457E8] to-[#101D49] text-white text-xs font-bold rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#00A9CF]" /><span>Exportar PDF</span>
            </button>
            {expandido && (
              <button type="button" onClick={onCerrar} className="h-9 w-9 rounded-lg border border-[#E5EAF3] text-[#64748B] flex items-center justify-center" aria-label="Cerrar documento">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </header>

      {/* 2. Barra de Navegación entre Documentos del Proyecto Actual (FASE 3.2) */}
      {!modoModal && (() => {
        const docsProyecto = [
          ...(arbolProyecto.pcaPrincipal
            ? [{ id: arbolProyecto.pcaPrincipal.documento.id, tipo: 'PCA', label: 'PCA Anual' }]
            : []),
          ...arbolProyecto.unidades.flatMap((u) => [
            {
              id: u.documento.id,
              tipo: 'UNIDAD',
              label: `Unidad ${u.unidadNumero}`,
            },
            ...u.sesionesHijas.map((s) => ({
              id: s.documento.id,
              tipo: 'SESION',
              label: `Sesión ${u.unidadNumero}.${s.sesionNumero}`,
            })),
          ]),
        ];

        if (docsProyecto.length <= 1) return null;

        return (
          <div className="px-4 sm:px-6 py-2 bg-[#F6F8FC] border-b border-[#E5EAF3] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 text-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] shrink-0 flex items-center gap-1 mr-1">
              <FolderOpen className="w-3.5 h-3.5 text-[#2457E8]" />
              <span>Documentos:</span>
            </span>
            {docsProyecto.map((item) => {
              const activo = item.id === doc.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavegarADocumento(item.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    activo
                      ? 'bg-[#101D49] text-white shadow-2xs font-bold'
                      : 'bg-white hover:bg-[#E5EAF3] text-slate-700 border border-[#E5EAF3]'
                  }`}
                  title={`Ver ${item.label}`}
                >
                  {activo && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00A9CF] animate-pulse" />
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* 3. Barra de Navegación Rápida entre Secciones del Documento (Adaptable: Selector + Pestañas) */}
      {!modoModal && <nav aria-label="Navegación de secciones del documento" className="px-3 sm:px-6 py-2 border-b border-[#E5EAF3] bg-white flex items-center justify-between gap-2 shrink-0 text-[11px]">
        {/* Selector Desplegable Rápido para Espacios Compactos o Navegación Directa */}
        <div className="flex items-center gap-1.5 min-w-0">
          <label htmlFor="selector-seccion-doc" className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider shrink-0 flex items-center gap-1">
            <Compass className="w-3.5 h-3.5 text-[#2457E8]" />
            <span className="hidden sm:inline">Sección:</span>
          </label>
          <select
            id="selector-seccion-doc"
            value={seccionActivaId}
            onChange={(e) => hacerScrollASeccion(e.target.value)}
            className="px-2 py-1 rounded-lg bg-[#F6F8FC] hover:bg-[#E5EAF3]/70 border border-[#E5EAF3] text-[11px] font-semibold text-[#101D49] focus:outline-none focus:border-[#2457E8] cursor-pointer max-w-[170px] sm:max-w-[210px] truncate"
            title="Seleccionar sección curricular para desplazamiento directo"
          >
            {SECCIONES_CURRICULARES.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.etiqueta}
              </option>
            ))}
          </select>
        </div>

        {/* Pestañas Adaptables (Icono / Número Romano en pantallas compactas, Texto Completo en amplias) */}
        <div className="flex items-center gap-1 shrink-0 overflow-x-auto no-scrollbar">
          {SECCIONES_CURRICULARES.map((sec) => {
            const esActiva = seccionActivaId === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => hacerScrollASeccion(sec.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                  esActiva
                    ? 'bg-[#101D49] text-white shadow-2xs font-bold'
                    : 'bg-white hover:bg-[#2457E8]/10 text-slate-700 hover:text-[#2457E8] border border-[#E5EAF3]'
                }`}
                title={`Ir a ${sec.etiqueta}`}
              >
                <span className="font-mono text-[10px] font-bold">{sec.numero}</span>
                <span className="hidden 2xl:inline">{sec.etiquetaCorta}</span>
              </button>
            );
          })}
        </div>
      </nav>}

      {/* 3. Desplegable de Ajuste IA In-Place */}
      {!modoModal && mostrarAjusteIA && (
        <div className="px-4 sm:px-6 py-3 bg-[#F6F8FC] border-b border-[#E5EAF3] space-y-2.5 animate-in fade-in duration-200 shrink-0">
          <div className="flex items-center justify-between text-xs font-bold text-[#101D49]">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#2457E8]" />
              <span>Ajustar "{badgeTipo.etiqueta}" en su misma posición del árbol:</span>
            </span>
          </div>

          <form onSubmit={handleEjecutarRegeneracionInline} className="flex gap-2">
            <input
              type="text"
              value={instruccionAjuste}
              onChange={(e) => setInstruccionAjuste(e.target.value)}
              placeholder="Ej.: Enfocar las actividades en material concreto estructurado y rúbrica formativa..."
              className="flex-1 px-3.5 py-2 text-xs bg-white border border-[#E5EAF3] rounded-lg text-[#101D49] placeholder:text-[#64748B] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/20"
            />
            <button
              type="submit"
              disabled={cargandoIA}
              className="px-4 py-2 bg-[#2457E8] hover:bg-[#1a46bf] disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-nexus-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cargandoIA ? 'animate-spin' : ''}`} />
              <span>Actualizar Rama</span>
            </button>
          </form>
        </div>
      )}

      {/* 4. Documento con índice lateral en modo modal */}
      <div className={`flex-1 min-h-0 ${modoModal ? 'flex overflow-hidden' : 'overflow-y-auto'}`}>
        {modoModal && (
          <aside className="w-36 sm:w-60 shrink-0 border-r border-[#E5EAF3] bg-[#F8FAFD] p-3 sm:p-4 overflow-y-auto">
            <p className="mb-3 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">Índice del documento</p>
            <nav aria-label="Índice de secciones" className="space-y-1">
              {SECCIONES_CURRICULARES.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => hacerScrollASeccion(sec.id)}
                  className={`w-full rounded-lg px-2.5 py-2 text-left text-[11px] sm:text-xs font-semibold transition ${
                    seccionActivaId === sec.id
                      ? 'bg-[#2457E8] text-white shadow-sm'
                      : 'text-[#475569] hover:bg-white hover:text-[#2457E8]'
                  }`}
                >
                  <span className="mr-2 opacity-70">{sec.numero}.</span>{sec.etiquetaCorta}
                </button>
              ))}
            </nav>
          </aside>
        )}
        <div className={`min-w-0 ${modoModal ? 'flex-1 overflow-y-auto p-4 sm:p-7 lg:p-10' : 'w-full p-4 sm:p-6 lg:p-8 overflow-visible'} space-y-8 bg-white text-xs`}>
        {/* Cabecera del Documento */}
        <div className="border-b border-[#E5EAF3] pb-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-[#2457E8] bg-[#2457E8]/10 px-2.5 py-0.5 rounded">
              {doc.datosInformativos.gradoYSeccion}
            </span>
            <span className="text-[11px] font-bold text-[#101D49] bg-slate-100 px-2.5 py-0.5 rounded">
              {doc.datosInformativos.ciclo}
            </span>
            <span className="text-[11px] font-semibold text-[#64748B]">
              R.M. N.° 649-2016-MINEDU
            </span>
          </div>

          <h1 className="text-lg sm:text-2xl font-bold text-[#101D49] font-editorial leading-tight">
            {doc.tituloDocumento}
          </h1>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 text-[11px] text-[#64748B]">
            <div className="flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
              <span><strong>Área:</strong> {doc.datosInformativos.areaCurricular}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              <span><strong>Docente:</strong> {doc.datosInformativos.docenteResponsable}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              <span><strong>I.E.:</strong> {doc.datosInformativos.institucionEducativa}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span><strong>UGEL:</strong> {doc.datosInformativos.ugel}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span><strong>DRE:</strong> {doc.datosInformativos.dre}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span><strong>Director(a):</strong> {doc.datosInformativos.directorIE}</span>
            </div>
          </div>
        </div>

        {/* SECCIÓN I: CARACTERIZACIÓN */}
        <section id="sec-prep" className="space-y-3 scroll-mt-6">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#2457E8]/10 text-[#2457E8] text-xs font-bold flex items-center justify-center shrink-0">
              I
            </span>
            <h3 className="text-sm font-bold text-[#101D49] font-display">
              {doc.tipoDocumento === 'SESION'
                ? 'Justificación Pedagógica y Preparación de la Sesión'
                : 'Caracterización y Diagnóstico del Aula'}
            </h3>
          </div>
          <p className="text-slate-700 leading-relaxed pl-8 text-xs sm:text-sm">
            {doc.descripcionGeneralYCaracterizacion}
          </p>
        </section>

        {/* SECCIÓN II: SITUACIÓN SIGNIFICATIVA */}
        <section id="sec-situacion" className="space-y-3.5 scroll-mt-6">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#00A9CF]/15 text-[#00A9CF] text-xs font-bold flex items-center justify-center shrink-0">
              II
            </span>
            <h3 className="text-sm font-bold text-[#101D49] font-display">
              {doc.tipoDocumento === 'SESION'
                ? 'Situación de Aprendizaje, Reto y Evidencia de la Sesión'
                : 'Situación Significativa y Reto Pedagógico'}
            </h3>
          </div>

          <div className="space-y-3 pl-8">
            <div className="p-4 rounded-xl bg-[#F6F8FC] border-l-4 border-l-[#2457E8] border border-[#E5EAF3]">
              <span className="font-bold text-[#101D49] block mb-1">Contexto Real / Problemática:</span>
              <p className="text-slate-700 leading-relaxed">{doc.situacionSignificativa.contextoReal}</p>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8FC] border-l-4 border-l-[#5935D8] border border-[#E5EAF3]">
              <span className="font-bold text-[#101D49] block mb-1">Reto Pedagógico Desafiante:</span>
              <p className="text-slate-800 leading-relaxed font-medium">{doc.situacionSignificativa.retoPedagogico}</p>
            </div>

            <div className="p-4 rounded-xl bg-[#F6F8FC] border-l-4 border-l-[#00A9CF] border border-[#E5EAF3]">
              <span className="font-bold text-[#101D49] block mb-1">
                {doc.tipoDocumento === 'SESION'
                  ? 'Evidencia / Producto de la Sesión:'
                  : 'Producto Integrador Esperado:'}
              </span>
              <p className="text-slate-700 leading-relaxed font-semibold">{doc.situacionSignificativa.productoIntegrador}</p>
            </div>
          </div>
        </section>

        {/* SECCIÓN III: PROPÓSITOS DE APRENDIZAJE */}
        <section id="sec-propositos" className="space-y-3.5 scroll-mt-6">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#5935D8]/10 text-[#5935D8] text-xs font-bold flex items-center justify-center shrink-0">
              III
            </span>
            <h3 className="text-sm font-bold text-[#101D49] font-display">
              Propósitos de Aprendizaje, Estándares, Criterios y Evidencias (CNEB)
            </h3>
          </div>

          <div className="border border-[#E5EAF3] rounded-xl overflow-x-auto bg-white shadow-2xs">
            <table className="w-full text-xs border-collapse min-w-[620px]">
              <thead>
                <tr className="bg-[#101D49] text-white text-left">
                  <th className="p-3 font-semibold border-r border-white/10 w-[32%] text-xs">
                    Competencia, Capacidades y Estándar
                  </th>
                  <th className="p-3 font-semibold border-r border-white/10 w-[42%] text-xs">
                    Desempeños Precisados y Criterios Formativos
                  </th>
                  <th className="p-3 font-semibold w-[26%] text-xs">
                    Evidencia e Instrumento
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EAF3] align-top">
                {doc.propositosAprendizaje.map((p, idx) => (
                  <tr key={idx} className="hover:bg-[#F6F8FC]/40 transition-colors">
                    <td className="p-3.5 border-r border-[#E5EAF3] space-y-2.5">
                      <div>
                        <p className="font-bold text-[#101D49] mb-1 leading-snug">
                          {p.competencia}
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#64748B]">
                          {p.capacidades.map((c, cIdx) => (
                            <li key={cIdx}>{c}</li>
                          ))}
                        </ul>
                      </div>
                      {p.estandarCiclo && (
                        <div className="p-2.5 rounded-lg bg-[#F6F8FC] border border-[#E5EAF3] text-[10.5px] text-slate-700 leading-relaxed">
                          <span className="font-bold text-[#2457E8] block mb-0.5 uppercase tracking-wide text-[9.5px]">
                            Estándar ({doc.datosInformativos.ciclo}):
                          </span>
                          {p.estandarCiclo}
                        </div>
                      )}
                    </td>

                    <td className="p-3.5 border-r border-[#E5EAF3] space-y-3 text-[11px]">
                      <div>
                        <span className="font-bold text-slate-900 block mb-1">
                          Desempeños precisados:
                        </span>
                        <ul className="list-disc pl-4 space-y-1 text-slate-700">
                          {p.desempenosPrecisados.map((d, dIdx) => (
                            <li key={dIdx} className="leading-relaxed">{d}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="p-2.5 rounded-lg bg-[#2457E8]/5 border border-[#2457E8]/20">
                        <span className="font-bold text-[#2457E8] block mb-1 flex items-center gap-1">
                          <Check className="w-3 h-3 stroke-[3]" />
                          Criterios de evaluación formativa:
                        </span>
                        <ul className="list-disc pl-4 space-y-1 text-slate-800">
                          {p.criteriosEvaluacion.map((cr, crIdx) => (
                            <li key={crIdx} className="leading-relaxed font-semibold">{cr}</li>
                          ))}
                        </ul>
                      </div>
                    </td>

                    <td className="p-3.5 text-[11px] space-y-2.5">
                      <div className="p-2.5 rounded-lg bg-white border border-[#E5EAF3]">
                        <span className="font-bold text-[#101D49] block text-[10px] uppercase tracking-wider text-[#64748B] mb-0.5">
                          Evidencia:
                        </span>
                        <span className="text-slate-800 font-medium leading-relaxed block">
                          {p.evidenciaAprendizaje}
                        </span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#F6F8FC] border border-[#E5EAF3]">
                        <span className="font-bold text-[#101D49] block text-[10px] uppercase tracking-wider text-[#64748B] mb-0.5">
                          Instrumento:
                        </span>
                        <span className="text-slate-700 font-mono text-[11px] block">
                          {p.instrumentoEvaluacion}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* SECCIÓN IV: SECUENCIA DIDÁCTICA */}
        <section id="sec-secuencia" className="space-y-3.5 scroll-mt-6">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#101D49]/10 text-[#101D49] text-xs font-bold flex items-center justify-center shrink-0">
              IV
            </span>
            <h3 className="text-sm font-bold text-[#101D49] font-display">
              {doc.tipoDocumento === 'PCA'
                ? 'Catálogo de Unidades Didácticas (1 a 8) y Sesiones Sugeridas'
                : doc.tipoDocumento === 'UNIDAD'
                ? `Secuencia de Sesiones Sugeridas — Unidad Didáctica ${unidadActualNum}`
                : 'Momentos Pedagógicos de la Sesión (Inicio · Desarrollo · Cierre)'}
            </h3>
          </div>

          <div className="border border-[#E5EAF3] rounded-xl divide-y divide-[#E5EAF3] text-xs bg-white shadow-2xs">
            {doc.secuenciaDidactica.map((sec, sIdx) => {
              const numeroItem = sIdx + 1;
              const nodoUnidadExistente =
                doc.tipoDocumento === 'PCA'
                  ? arbolProyecto.unidades.find((u) => u.unidadNumero === numeroItem)
                  : undefined;
              const nodoSesionExistente =
                doc.tipoDocumento === 'UNIDAD'
                  ? nodoUnidadActual?.sesionesHijas.find((s) => s.sesionNumero === numeroItem)
                  : undefined;

              return (
                <div key={sIdx} className="p-4 space-y-2.5 hover:bg-[#F6F8FC]/30 transition-colors">
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[#101D49] text-xs sm:text-sm">
                          {sec.numero} ({sec.faseOMomento}) — {sec.titulo}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#F6F8FC] border border-[#E5EAF3] text-[#64748B] flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {sec.duracion}
                        </span>
                      </div>
                      {sec.proposito && (
                        <p className="text-[11px] text-slate-600 mt-1">
                          <strong className="text-slate-800 font-semibold">Propósito: </strong>
                          {sec.proposito}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {doc.tipoDocumento === 'PCA' && (
                        <>
                          {nodoUnidadExistente ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={cargandoIA}
                                onClick={() => onNavegarADocumento(nodoUnidadExistente.documento.id)}
                                className="px-3 py-1.5 text-[11px] font-bold bg-[#101D49] hover:bg-[#1a2d70] text-white rounded-lg transition-all flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50"
                              >
                                <ArrowRight className="w-3 h-3" />
                                <span>Ver Unidad {numeroItem}</span>
                              </button>
                              <button
                                type="button"
                                disabled={cargandoIA}
                                onClick={() => onGenerarORegenerarUnidad(numeroItem)}
                                className="px-2.5 py-1.5 text-[11px] font-semibold bg-white hover:bg-[#F6F8FC] text-slate-700 border border-[#E5EAF3] rounded-lg transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Regenerar esta unidad"
                              >
                                <RefreshCw className="w-3 h-3 text-[#5935D8]" />
                                <span>Regenerar</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={cargandoIA}
                              onClick={() => onGenerarORegenerarUnidad(numeroItem)}
                              className="px-3 py-1.5 text-[11px] font-bold bg-[#2457E8] hover:bg-[#1b46bf] text-white rounded-lg transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                              <span>Generar Unidad {numeroItem}</span>
                            </button>
                          )}
                        </>
                      )}

                      {doc.tipoDocumento === 'UNIDAD' && (
                        <>
                          {nodoSesionExistente ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={cargandoIA}
                                onClick={() => onNavegarADocumento(nodoSesionExistente.documento.id)}
                                className="px-3 py-1.5 text-[11px] font-bold bg-[#101D49] hover:bg-[#1a2d70] text-white rounded-lg transition-all flex items-center gap-1 shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50"
                              >
                                <ArrowRight className="w-3 h-3" />
                                <span>Ver Sesión {numeroItem}</span>
                              </button>
                              <button
                                type="button"
                                disabled={cargandoIA}
                                onClick={() => onGenerarORegenerarSesion(unidadActualNum, numeroItem)}
                                className="px-2.5 py-1.5 text-[11px] font-semibold bg-white hover:bg-[#F6F8FC] text-slate-700 border border-[#E5EAF3] rounded-lg transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title="Regenerar esta sesión"
                              >
                                <RefreshCw className="w-3 h-3 text-[#5935D8]" />
                                <span>Regenerar</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={cargandoIA}
                              onClick={() => onGenerarORegenerarSesion(unidadActualNum, numeroItem)}
                              className="px-3 py-1.5 text-[11px] font-bold bg-[#5935D8] hover:bg-[#4323b5] text-white rounded-lg transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              <BookOpen className="w-3.5 h-3.5 text-[#00A9CF]" />
                              <span>Generar Sesión {numeroItem}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-700">
                    {sec.actividadesEstrategicas.map((act, aIdx) => (
                      <li key={aIdx} className="leading-relaxed">{act}</li>
                    ))}
                  </ul>

                  {doc.tipoDocumento === 'PCA' && sec.sesionesSugeridas && sec.sesionesSugeridas.length > 0 && (
                    <div className="mt-2.5 p-3 rounded-xl bg-[#F6F8FC] border border-[#E5EAF3] space-y-2">
                      <span className="block text-[11px] font-bold text-[#101D49] flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-[#2457E8]" />
                        <span>Sesiones Sugeridas para la {sec.numero}:</span>
                      </span>
                      <div className="space-y-1.5">
                        {sec.sesionesSugeridas.map((ss, ssIdx) => (
                          <div
                            key={ssIdx}
                            className="text-[11px] text-slate-700 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E5EAF3]/70 last:border-b-0 pb-1.5 last:pb-0"
                          >
                            <div>
                              <span className="font-semibold text-slate-900">{ss.numero}: {ss.titulo}</span>
                              <span className="block text-[#64748B] text-[10.5px]">Propósito: {ss.proposito}</span>
                            </div>
                            <span className="font-mono text-[10px] text-[#2457E8] font-semibold bg-white px-2 py-0.5 rounded border border-[#E5EAF3]">
                              {ss.duracion}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* SECCIÓN V: ENFOQUES TRANSVERSALES */}
        <section id="sec-enfoques" className="space-y-3.5 scroll-mt-6">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#00A9CF]/15 text-[#00A9CF] text-xs font-bold flex items-center justify-center shrink-0">
              V
            </span>
            <h3 className="text-sm font-bold text-[#101D49] font-display">
              Enfoques Transversales y Competencias Transversales Priorizados (CNEB)
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
            {doc.enfoquesTransversales.map((enf, eIdx) => (
              <div key={eIdx} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF3] space-y-1">
                <p className="font-bold text-[#101D49] flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#00A9CF]" />
                  {enf.enfoque}
                  <span className="text-[#2457E8] font-normal">({enf.valor})</span>
                </p>
                <p className="text-slate-600 leading-relaxed pl-3.5">{enf.actitudesObservables}</p>
              </div>
            ))}
          </div>
        </section>

        {/* SECCIÓN VI: EVALUACIÓN Y MATERIALES */}
        <section id="sec-evaluacion" className="space-y-3.5 scroll-mt-6">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-lg bg-[#2457E8]/10 text-[#2457E8] text-xs font-bold flex items-center justify-center shrink-0">
              VI
            </span>
            <h3 className="text-sm font-bold text-[#101D49] font-display">
              Evaluación Formativa (R.V.M. N.° 094-2020-MINEDU) y Materiales Educativos
            </h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-[11px]">
            {doc.orientacionesEvaluacion && doc.orientacionesEvaluacion.length > 0 && (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF3] space-y-2">
                <h4 className="text-xs font-bold text-[#101D49]">
                  Orientaciones para la Evaluación Formativa
                </h4>
                <div className="space-y-2 pt-1">
                  {doc.orientacionesEvaluacion.map((oe, oeIdx) => (
                    <div key={oeIdx} className="border-b border-[#E5EAF3]/70 last:border-b-0 pb-2 last:pb-0 space-y-0.5">
                      <span className="font-bold text-[#2457E8] block">{oe.tipoEvaluacion}:</span>
                      <p className="text-slate-700 leading-relaxed">{oe.orientacionPedagogica}</p>
                      <span className="text-[10px] text-[#64748B] block font-mono">
                        Instrumentos: {oe.tecnicasEInstrumentos}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {doc.materialesYBibliografia && (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF3] space-y-2">
                <h4 className="text-xs font-bold text-[#101D49]">
                  Materiales Básicos y Recursos Minedu
                </h4>
                <div className="space-y-2 pt-1">
                  <div>
                    <span className="font-bold text-slate-800 block text-[10.5px] uppercase tracking-wide mb-0.5">
                      Para el Docente:
                    </span>
                    <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                      {doc.materialesYBibliografia.paraElDocente.map((m, mIdx) => (
                        <li key={mIdx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <span className="font-bold text-slate-800 block text-[10.5px] uppercase tracking-wide mb-0.5">
                      Para el Estudiante:
                    </span>
                    <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                      {doc.materialesYBibliografia.paraElEstudiante.map((m, mIdx) => (
                        <li key={mIdx}>{m}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 5. Pie de Continuidad Curricular */}
        {!modoModal && <div className="pt-4 border-t border-[#E5EAF3] flex flex-wrap items-center justify-between gap-3">
          <div className="text-[11px] text-[#64748B]">
            Documento activo en el Árbol Curricular de NEXUS
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAbrirModal(mensajeId, doc, 'descargar')}
              className="px-4 py-2 bg-gradient-to-r from-[#2457E8] to-[#101D49] text-white text-xs font-bold rounded-lg transition-all flex items-center gap-2 shadow-nexus-sm cursor-pointer active:scale-95"
            >
              <Download className="w-3.5 h-3.5 text-[#00A9CF]" />
              <span>Exportar PDF Oficial</span>
            </button>
          </div>
        </div>}
        </div>
      </div>
    </section>
  );
}
