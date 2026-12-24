'use client';

/**
 * @file src/app/planificador/components/PanelDocumentoCurricular.tsx
 * @description Visor curricular de NEXUS con lectura estructurada, edición inline
 * en el mismo panel, nombre de archivo PDF editable persistido en Neon, exportación
 * directa a PDF y menú secundario para descarga JSON y ajuste con IA.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Edit3,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Layers,
  Loader2,
  MoreVertical,
  Pencil,
  RefreshCw,
  Save,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { DocumentoCurricularCNEB } from '../../../lib/prompts';
import {
  generarNombreArchivoPorDefectoPDF,
  normalizarNombreArchivoPDF,
} from '../../../lib/pdf-generator';
import type { ArbolProyectoCurricular } from './SidebarArbolProyectos';
import { VistaPlanificacionContextoInicial } from './VistaPlanificacionContextoInicial';

export interface ResultadoGuardadoDocumento {
  ok: boolean;
  documento?: DocumentoCurricularCNEB;
  error?: string;
}

export interface PanelDocumentoCurricularProps {
  abierto: boolean;
  expandido: boolean;
  modoModal?: boolean;
  doc: DocumentoCurricularCNEB | null;
  mensajeId?: string;
  arbolProyecto: ArbolProyectoCurricular;
  cargandoIA: boolean;
  iniciarEnEdicion?: boolean;
  onEdicionIniciada?: () => void;
  onCerrar: () => void;
  onToggleExpandir: () => void;
  onGuardarDocumento?: (
    mensajeId: string,
    docActualizado: DocumentoCurricularCNEB,
    options?: { sincronizarInstitucional?: boolean }
  ) => Promise<ResultadoGuardadoDocumento>;
  onExportarPDF: (doc: DocumentoCurricularCNEB, nombreArchivo?: string) => void;
  onDescargarJSON: (doc: DocumentoCurricularCNEB) => void;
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

const SECCIONES_PLANIFICACION_CONTEXTO = [
  { id: 'ctx-sec-cabecera', numero: '0', etiqueta: 'Datos generales', etiquetaCorta: 'Datos generales' },
  { id: 'ctx-sec-caracterizacion', numero: 'I', etiqueta: 'I. Caracterización del grupo', etiquetaCorta: 'Caracterización' },
  { id: 'ctx-sec-observacion', numero: 'II', etiqueta: 'II. Observación pedagógica', etiquetaCorta: 'Observación' },
  { id: 'ctx-sec-propositos', numero: 'III', etiqueta: 'III. Propósitos y criterios', etiquetaCorta: 'Propósitos' },
  { id: 'ctx-sec-espacios', numero: 'IV', etiqueta: 'IV. Espacios y materiales', etiquetaCorta: 'Espacios' },
  { id: 'ctx-sec-cuidados', numero: 'V', etiqueta: 'V. Cuidados y acompañamiento', etiquetaCorta: 'Cuidados' },
  { id: 'ctx-sec-evidencias', numero: 'VI', etiqueta: 'VI. Evidencias y revisión', etiquetaCorta: 'Evidencias' },
];

function clonarDocumento(doc: DocumentoCurricularCNEB): DocumentoCurricularCNEB {
  return JSON.parse(JSON.stringify(doc)) as DocumentoCurricularCNEB;
}

function textoALineas(value: string): string[] {
  return value.split('\n');
}

function limpiarLineasParaGuardar(lineas: string[] | undefined): string[] {
  if (!Array.isArray(lineas)) return [];
  return lineas.map((line) => line.trim()).filter(Boolean);
}

function sanitizarBorradorParaGuardar(borrador: DocumentoCurricularCNEB): DocumentoCurricularCNEB {
  const copia = clonarDocumento(borrador);
  if (copia.tipoDocumento === 'PLANIFICACION_CONTEXTO' && copia.planificacionContexto) {
    copia.tituloDocumento =
      (copia.planificacionContexto.titulo || copia.tituloDocumento || '').trim() ||
      'Planificación de Contexto';
    copia.datosInformativos = {
      ...copia.datosInformativos,
      institucionEducativa: copia.planificacionContexto.identificacion.institucionEducativa,
      docenteResponsable: copia.planificacionContexto.identificacion.docente,
      gradoYSeccion: `${copia.planificacionContexto.identificacion.nombreGrupoAula} (${copia.planificacionContexto.identificacion.ageGroupLabel})`,
    };
    return copia;
  }
  copia.tituloDocumento = (copia.tituloDocumento || '').trim() || 'Documento curricular';
  copia.propositosAprendizaje = (copia.propositosAprendizaje || []).map((p) => ({
    ...p,
    capacidades: limpiarLineasParaGuardar(p.capacidades),
    desempenosPrecisados: limpiarLineasParaGuardar(p.desempenosPrecisados),
    criteriosEvaluacion: limpiarLineasParaGuardar(p.criteriosEvaluacion),
  }));
  copia.secuenciaDidactica = (copia.secuenciaDidactica || []).map((s) => ({
    ...s,
    actividadesEstrategicas: limpiarLineasParaGuardar(s.actividadesEstrategicas),
    recursosEducativos: limpiarLineasParaGuardar(s.recursosEducativos),
  }));
  if (copia.materialesYBibliografia) {
    copia.materialesYBibliografia = {
      paraElDocente: limpiarLineasParaGuardar(copia.materialesYBibliografia.paraElDocente),
      paraElEstudiante: limpiarLineasParaGuardar(copia.materialesYBibliografia.paraElEstudiante),
    };
  }
  return copia;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#101D49] outline-none transition focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/15';
const TEXTAREA_CLASS =
  'w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#101D49] leading-relaxed outline-none transition focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/15 resize-y';

export function PanelDocumentoCurricular({
  abierto,
  expandido,
  modoModal = false,
  doc,
  mensajeId = 'msg-current',
  arbolProyecto,
  cargandoIA,
  iniciarEnEdicion = false,
  onEdicionIniciada,
  onCerrar,
  onGuardarDocumento,
  onExportarPDF,
  onDescargarJSON,
  onNavegarADocumento,
  onGenerarORegenerarUnidad,
  onGenerarORegenerarSesion,
  onRegenerarDocumentoActual,
}: PanelDocumentoCurricularProps) {
  const [mostrarAjusteIA, setMostrarAjusteIA] = useState<boolean>(false);
  const [instruccionAjuste, setInstruccionAjuste] = useState<string>('');
  const [seccionActivaId, setSeccionActivaId] = useState<string>('sec-prep');

  // Estado de edición inline
  const [modoEdicion, setModoEdicion] = useState<boolean>(false);
  const [borrador, setBorrador] = useState<DocumentoCurricularCNEB | null>(null);
  const [snapshotConfirmado, setSnapshotConfirmado] = useState<string>('');
  const [guardandoEdicion, setGuardandoEdicion] = useState<boolean>(false);
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const [avisoGuardado, setAvisoGuardado] = useState<string | null>(null);
  const [confirmacionPendiente, setConfirmacionPendiente] = useState<
    null | 'exportar' | 'cerrar'
  >(null);

  // Estado de edición inline del nombre del archivo PDF (independiente del título curricular)
  const [editandoNombrePDF, setEditandoNombrePDF] = useState<boolean>(false);
  const [nombrePDFInput, setNombrePDFInput] = useState<string>('');
  const [guardandoNombrePDF, setGuardandoNombrePDF] = useState<boolean>(false);
  const [errorNombrePDF, setErrorNombrePDF] = useState<string | null>(null);

  // Menú secundario de opciones (JSON, IA)
  const [menuMasAbierto, setMenuMasAbierto] = useState<boolean>(false);
  const menuMasRef = useRef<HTMLDivElement | null>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);
  const lastDocIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!menuMasAbierto) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuMasRef.current && !menuMasRef.current.contains(event.target as Node)) {
        setMenuMasAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuMasAbierto]);

  // Reiniciar estado de navegación y edición cuando cambia el documento seleccionado
  useEffect(() => {
    if (!abierto || !doc) return;
    const cambioDoc = lastDocIdRef.current !== doc.id;
    lastDocIdRef.current = doc.id;

    if (cambioDoc) {
      const primeraId =
        doc.tipoDocumento === 'PLANIFICACION_CONTEXTO' ? 'ctx-sec-cabecera' : 'sec-prep';
      setSeccionActivaId(primeraId);
      setErrorGuardado(null);
      setAvisoGuardado(null);
      setConfirmacionPendiente(null);
      setEditandoNombrePDF(false);
      setErrorNombrePDF(null);
      setMenuMasAbierto(false);
      setMostrarAjusteIA(false);
      if (iniciarEnEdicion) {
        const copia = clonarDocumento(doc);
        setBorrador(copia);
        setSnapshotConfirmado(JSON.stringify(doc));
        setModoEdicion(true);
        onEdicionIniciada?.();
      } else {
        setModoEdicion(false);
        setBorrador(null);
        setSnapshotConfirmado('');
      }
      const timer = window.setTimeout(() => {
        const primeraSeccion = document.getElementById(primeraId);
        if (primeraSeccion) {
          primeraSeccion.scrollIntoView({ behavior: 'auto', block: 'start' });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }

    if (iniciarEnEdicion && !modoEdicion) {
      const copia = clonarDocumento(doc);
      setBorrador(copia);
      setSnapshotConfirmado(JSON.stringify(doc));
      setModoEdicion(true);
      setErrorGuardado(null);
      setAvisoGuardado(null);
      setConfirmacionPendiente(null);
      onEdicionIniciada?.();
    }
  }, [abierto, doc?.id, iniciarEnEdicion]);

  useEffect(() => {
    if (!abierto || !doc) return;
    const secciones =
      doc.tipoDocumento === 'PLANIFICACION_CONTEXTO'
        ? SECCIONES_PLANIFICACION_CONTEXTO
        : SECCIONES_CURRICULARES;
    const elementos = secciones
      .map((sec) => document.getElementById(sec.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elementos.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const rootEl = modoModal ? contentScrollRef.current : null;
    const observer = new IntersectionObserver(
      (entries) => {
        const visibles = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visibles[0]?.target.id) {
          setSeccionActivaId(visibles[0].target.id);
        }
      },
      {
        root: rootEl,
        rootMargin: '-10% 0px -65% 0px',
        threshold: [0, 0.25],
      }
    );

    elementos.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [abierto, doc?.id, doc?.tipoDocumento, modoModal, modoEdicion]);

  const hayCambiosPendientes = useMemo(() => {
    if (!modoEdicion || !borrador || !snapshotConfirmado) return false;
    return JSON.stringify(borrador) !== snapshotConfirmado;
  }, [modoEdicion, borrador, snapshotConfirmado]);

  if (!abierto || !doc) return null;

  const docActivo = modoEdicion && borrador ? borrador : doc;
  const nombrePDFConfirmado = normalizarNombreArchivoPDF(
    doc.nombreArchivoPDF || generarNombreArchivoPorDefectoPDF(doc),
    doc
  );

  const unidadActualNum = docActivo.unidadNumero ?? 1;
  const unidadesPCA = arbolProyecto.pcaPrincipal?.documento.secuenciaDidactica || [];
  const limiteUnidadesPCA = unidadesPCA.length || 8;
  const nodoUnidadActual = arbolProyecto.unidades.find(
    (u) => u.unidadNumero === unidadActualNum
  );
  const unidadPCAActual = unidadesPCA.find((item, index) => {
    const numero = Number(String(item.numero || '').match(/\d+/)?.[0] || index + 1);
    return numero === unidadActualNum;
  });
  void limiteUnidadesPCA;
  void unidadPCAActual;

  const badgeTipo = {
    PCA: {
      etiqueta: 'MATRIZ MAESTRA',
      estilo: 'bg-[#101D49] text-white',
      icono: <Layers className="w-3.5 h-3.5 text-[#00A9CF] shrink-0" />,
    },
    UNIDAD: {
      etiqueta: `UNIDAD ${unidadActualNum}`,
      estilo: 'bg-[#2457E8] text-white',
      icono: <FileSpreadsheet className="w-3.5 h-3.5 text-white shrink-0" />,
    },
    SESION: {
      etiqueta: `SESIÓN ${docActivo.sesionNumero || 1}`,
      estilo: 'bg-[#5935D8] text-white',
      icono: <BookOpen className="w-3.5 h-3.5 text-[#00A9CF] shrink-0" />,
    },
    PLANIFICACION_CONTEXTO: {
      etiqueta: 'CONTEXTO · CICLO I',
      estilo: 'bg-[#101D49] text-white',
      icono: <FileText className="w-3.5 h-3.5 text-[#00A9CF] shrink-0" />,
    },
  }[docActivo.tipoDocumento] || {
    etiqueta: 'DOCUMENTO',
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

  const activarModoEdicion = () => {
    if (cargandoIA) return;
    setBorrador(clonarDocumento(doc));
    setSnapshotConfirmado(JSON.stringify(doc));
    setErrorGuardado(null);
    setAvisoGuardado(null);
    setConfirmacionPendiente(null);
    setMenuMasAbierto(false);
    setModoEdicion(true);
  };

  const cancelarEdicion = () => {
    setModoEdicion(false);
    setBorrador(null);
    setSnapshotConfirmado('');
    setErrorGuardado(null);
    setConfirmacionPendiente(null);
  };

  const guardarCambios = async (accionPosterior?: 'exportar' | 'cerrar') => {
    if (!borrador || guardandoEdicion) return;
    if (!onGuardarDocumento) {
      setErrorGuardado('No está disponible el guardado en este momento.');
      return;
    }

    const docLimpio = sanitizarBorradorParaGuardar(borrador);
    setGuardandoEdicion(true);
    setErrorGuardado(null);
    setAvisoGuardado(null);

    try {
      const resultado = await onGuardarDocumento(mensajeId, docLimpio, {
        sincronizarInstitucional: true,
      });

      if (!resultado.ok) {
        setErrorGuardado(
          resultado.error ||
            'No se pudieron guardar los cambios en tu cuenta. Tus ediciones permanecen en pantalla.'
        );
        return;
      }

      const confirmado = resultado.documento || docLimpio;
      setModoEdicion(false);
      setBorrador(null);
      setSnapshotConfirmado('');
      setConfirmacionPendiente(null);
      setAvisoGuardado('Cambios guardados en tu cuenta.');
      window.setTimeout(() => setAvisoGuardado(null), 3500);

      if (accionPosterior === 'exportar') {
        const nombreExport = normalizarNombreArchivoPDF(
          confirmado.nombreArchivoPDF || nombrePDFConfirmado,
          confirmado
        );
        onExportarPDF(confirmado, nombreExport);
      } else if (accionPosterior === 'cerrar') {
        onCerrar();
      }
    } catch (err) {
      setErrorGuardado(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar los cambios en tu cuenta. Intenta nuevamente.'
      );
    } finally {
      setGuardandoEdicion(false);
    }
  };

  const solicitarExportarPDF = () => {
    setMenuMasAbierto(false);
    if (modoEdicion && hayCambiosPendientes) {
      setConfirmacionPendiente('exportar');
      return;
    }
    onExportarPDF(doc, nombrePDFConfirmado);
  };

  const solicitarCerrar = () => {
    setMenuMasAbierto(false);
    if (modoEdicion && hayCambiosPendientes) {
      setConfirmacionPendiente('cerrar');
      return;
    }
    setModoEdicion(false);
    setBorrador(null);
    setConfirmacionPendiente(null);
    onCerrar();
  };

  const iniciarEdicionNombrePDF = () => {
    setNombrePDFInput(nombrePDFConfirmado);
    setErrorNombrePDF(null);
    setEditandoNombrePDF(true);
  };

  const cancelarEdicionNombrePDF = () => {
    setEditandoNombrePDF(false);
    setErrorNombrePDF(null);
  };

  const guardarNombrePDF = async () => {
    if (guardandoNombrePDF) return;
    const normalizado = normalizarNombreArchivoPDF(nombrePDFInput, doc);
    if (normalizado === nombrePDFConfirmado) {
      setEditandoNombrePDF(false);
      setErrorNombrePDF(null);
      return;
    }

    if (!onGuardarDocumento) {
      setEditandoNombrePDF(false);
      return;
    }

    setGuardandoNombrePDF(true);
    setErrorNombrePDF(null);
    try {
      const docConNombrePDF: DocumentoCurricularCNEB = {
        ...clonarDocumento(doc),
        nombreArchivoPDF: normalizado,
      };
      const resultado = await onGuardarDocumento(mensajeId, docConNombrePDF, {
        sincronizarInstitucional: false,
      });
      if (!resultado.ok) {
        setErrorNombrePDF(
          resultado.error || 'No se pudo guardar el nombre del archivo PDF.'
        );
        return;
      }

      if (modoEdicion && borrador) {
        const nextBorrador = { ...borrador, nombreArchivoPDF: normalizado };
        setBorrador(nextBorrador);
        setSnapshotConfirmado(
          JSON.stringify({
            ...(JSON.parse(snapshotConfirmado || JSON.stringify(doc)) as DocumentoCurricularCNEB),
            nombreArchivoPDF: normalizado,
          })
        );
      }

      setEditandoNombrePDF(false);
      setAvisoGuardado(`Nombre de archivo PDF actualizado: ${normalizado}`);
      window.setTimeout(() => setAvisoGuardado(null), 3500);
    } catch (err) {
      setErrorNombrePDF(
        err instanceof Error ? err.message : 'No se pudo guardar el nombre del archivo PDF.'
      );
    } finally {
      setGuardandoNombrePDF(false);
    }
  };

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

  const actualizarCampoInfo = (
    campo: keyof DocumentoCurricularCNEB['datosInformativos'],
    valor: string
  ) => {
    setBorrador((prev) =>
      prev
        ? {
            ...prev,
            datosInformativos: {
              ...prev.datosInformativos,
              [campo]: valor,
            },
          }
        : prev
    );
  };

  const actualizarSituacion = (
    campo: keyof DocumentoCurricularCNEB['situacionSignificativa'],
    valor: string
  ) => {
    setBorrador((prev) =>
      prev
        ? {
            ...prev,
            situacionSignificativa: {
              ...prev.situacionSignificativa,
              [campo]: valor,
            },
          }
        : prev
    );
  };

  return (
    <section
      aria-label="Panel de Documento Curricular"
      className={`bg-white flex flex-col h-full shadow-xl transition-all duration-300 ${
        modoModal
          ? 'fixed inset-0 z-[90] w-full h-[100dvh] border-0 rounded-none'
          : `border-l border-[#E5EAF3] z-30 ${expandido ? 'fixed inset-0 z-[90] w-full' : 'w-full h-full'}`
      }`}
    >
      {/* Cabecera principal del visor */}
      <header className="px-3 sm:px-6 py-2.5 sm:py-3 border-b border-[#E5EAF3] bg-white flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5 shrink-0 w-full min-w-0">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold tracking-wider uppercase shrink-0 select-none mt-0.5 sm:mt-0 ${badgeTipo.estilo}`}
          >
            {badgeTipo.icono}
            <span>{badgeTipo.etiqueta}</span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#101D49] truncate max-w-full">
                {doc.tituloDocumento}
              </h2>
              {modoEdicion && (
                <span className="shrink-0 rounded-md bg-[#EEF4FF] border border-[#C9DCFF] px-2 py-0.5 text-[10px] font-bold text-[#2457E8] uppercase tracking-wide">
                  Modo edición
                </span>
              )}
            </div>

            {/* Nombre personalizado del archivo PDF (independiente del título curricular) */}
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B] min-w-0">
              {editandoNombrePDF ? (
                <div className="flex flex-wrap items-center gap-1.5 max-w-full">
                  <input
                    type="text"
                    value={nombrePDFInput}
                    onChange={(e) => setNombrePDFInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void guardarNombrePDF();
                      } else if (e.key === 'Escape') {
                        cancelarEdicionNombrePDF();
                      }
                    }}
                    disabled={guardandoNombrePDF}
                    autoFocus
                    aria-label="Nombre personalizado del archivo PDF"
                    placeholder="Nombre_del_archivo.pdf"
                    className="min-w-[180px] sm:min-w-[260px] max-w-full rounded-md border border-[#2457E8] bg-white px-2 py-0.5 text-[11px] font-mono text-[#101D49] outline-none focus:ring-2 focus:ring-[#2457E8]/20"
                  />
                  <button
                    type="button"
                    disabled={guardandoNombrePDF}
                    onClick={() => void guardarNombrePDF()}
                    className="inline-flex items-center gap-1 rounded-md bg-[#2457E8] px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                    title="Guardar nombre de archivo PDF"
                  >
                    {guardandoNombrePDF ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Check className="w-3 h-3" />
                    )}
                    <span>Guardar</span>
                  </button>
                  <button
                    type="button"
                    disabled={guardandoNombrePDF}
                    onClick={cancelarEdicionNombrePDF}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5EAF3] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#64748B] hover:text-[#101D49] cursor-pointer"
                    title="Cancelar"
                  >
                    <X className="w-3 h-3" />
                    <span>Cancelar</span>
                  </button>
                  {errorNombrePDF && (
                    <span className="text-[11px] font-medium text-red-700">{errorNombrePDF}</span>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={iniciarEdicionNombrePDF}
                  className="group inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -ml-1.5 text-[11px] font-mono text-[#475569] hover:bg-[#F1F5F9] hover:text-[#2457E8] transition max-w-full cursor-pointer"
                  title="Haz clic para cambiar el nombre del archivo PDF (no cambia el título curricular)"
                >
                  <FileText className="w-3 h-3 shrink-0 text-[#64748B] group-hover:text-[#2457E8]" />
                  <span className="truncate max-w-[210px] sm:max-w-[320px]">
                    {nombrePDFConfirmado}
                  </span>
                  <Pencil className="w-3 h-3 shrink-0 opacity-60 group-hover:opacity-100" />
                </button>
              )}
              <span className="hidden sm:inline text-[#CBD5E1]">·</span>
              <span className="hidden sm:inline truncate text-[10.5px]">
                {doc.datosInformativos.gradoYSeccion} · {doc.datosInformativos.areaCurricular}
              </span>
            </div>
          </div>
        </div>

        {/* Acciones del encabezado */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto">
          {modoEdicion ? (
            <>
              <button
                type="button"
                disabled={guardandoEdicion}
                onClick={cancelarEdicion}
                className="min-h-9 rounded-lg border border-[#E5EAF3] bg-white px-2.5 sm:px-3 text-xs font-semibold text-[#475569] hover:bg-[#F6F8FC] hover:text-[#101D49] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                title="Cancelar edición y descartar cambios"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden">Cancelar</span>
                <span className="hidden sm:inline">Cancelar edición</span>
              </button>
              <button
                type="button"
                disabled={guardandoEdicion}
                onClick={() => void guardarCambios()}
                className="min-h-9 rounded-lg bg-[#2457E8] hover:bg-[#1D4ED8] px-2.5 sm:px-3 text-xs font-bold text-white disabled:opacity-60 inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Guardar cambios en tu cuenta"
              >
                {guardandoEdicion ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="sm:hidden">{guardandoEdicion ? 'Guardando…' : 'Guardar'}</span>
                <span className="hidden sm:inline">
                  {guardandoEdicion ? 'Guardando…' : 'Guardar cambios'}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={cargandoIA}
              onClick={activarModoEdicion}
              className="min-h-9 rounded-lg border border-[#E5EAF3] bg-white px-2.5 sm:px-3 text-xs font-semibold text-[#101D49] hover:bg-[#F6F8FC] disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              title="Editar contenido del documento"
            >
              <Edit3 className="h-3.5 w-3.5 text-[#2457E8]" />
              <span className="hidden sm:inline">Editar</span>
            </button>
          )}

          <button
            type="button"
            disabled={guardandoEdicion}
            onClick={solicitarExportarPDF}
            className="min-h-9 rounded-lg bg-gradient-to-r from-[#2457E8] to-[#101D49] hover:brightness-105 px-2.5 sm:px-3 text-xs font-bold text-white disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
            title={`Exportar ${nombrePDFConfirmado}`}
          >
            <Download className="h-3.5 w-3.5 text-[#00A9CF]" />
            <span className="hidden sm:inline">Exportar PDF</span>
          </button>

          {/* Menú secundario (JSON, Ajustar con IA) */}
          <div ref={menuMasRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuMasAbierto((prev) => !prev)}
              className="h-9 w-9 rounded-lg border border-[#E5EAF3] bg-white text-[#64748B] hover:bg-[#F6F8FC] hover:text-[#101D49] flex items-center justify-center transition cursor-pointer"
              aria-label="Más opciones del documento"
              title="Más opciones"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {menuMasAbierto && (
              <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-[#E5EAF3] bg-white py-1.5 shadow-xl z-40 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMenuMasAbierto(false);
                    onDescargarJSON(doc);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[#101D49] hover:bg-[#F6F8FC] flex items-center gap-2 font-medium cursor-pointer"
                >
                  <FileJson className="w-4 h-4 text-[#5935D8] shrink-0" />
                  <span>Descargar documento JSON</span>
                </button>
                <button
                  type="button"
                  disabled={cargandoIA || modoEdicion}
                  onClick={() => {
                    setMenuMasAbierto(false);
                    setMostrarAjusteIA((prev) => !prev);
                  }}
                  className="w-full px-3.5 py-2 text-left text-[#101D49] hover:bg-[#F6F8FC] disabled:opacity-45 flex items-center gap-2 font-medium cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#2457E8] shrink-0" />
                  <span>Ajustar o regenerar con IA</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={solicitarCerrar}
            className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl border border-[#E5EAF3] bg-white text-[#64748B] hover:bg-[#F6F8FC] hover:text-[#101D49] flex items-center justify-center transition cursor-pointer"
            aria-label="Cerrar documento"
            title="Cerrar documento"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </header>

      {/* Banners inline de estado: guardado, error o confirmación ante cambios pendientes */}
      {errorGuardado && (
        <div className="px-4 sm:px-6 py-2.5 bg-red-50 border-b border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs text-red-900 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
            <span className="font-medium">{errorGuardado}</span>
          </div>
          <button
            type="button"
            disabled={guardandoEdicion}
            onClick={() => void guardarCambios()}
            className="rounded-lg border border-red-300 bg-white px-3 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer shrink-0"
          >
            Reintentar guardado
          </button>
        </div>
      )}

      {avisoGuardado && !errorGuardado && (
        <div className="px-4 sm:px-6 py-2 bg-emerald-50 border-b border-emerald-200 flex items-center gap-2 text-xs text-emerald-900 shrink-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="font-medium">{avisoGuardado}</span>
        </div>
      )}

      {confirmacionPendiente && (
        <div className="px-4 sm:px-6 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-950 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-semibold">
              {confirmacionPendiente === 'exportar'
                ? 'Tienes cambios sin guardar. ¿Qué deseas hacer antes de exportar el PDF?'
                : 'Tienes cambios sin guardar. ¿Qué deseas hacer antes de cerrar?'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={guardandoEdicion}
              onClick={() => setConfirmacionPendiente(null)}
              className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              Seguir editando
            </button>
            <button
              type="button"
              disabled={guardandoEdicion}
              onClick={() => {
                const action = confirmacionPendiente;
                cancelarEdicion();
                if (action === 'exportar') {
                  onExportarPDF(doc, nombrePDFConfirmado);
                } else {
                  onCerrar();
                }
              }}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {confirmacionPendiente === 'exportar'
                ? 'Descartar y exportar'
                : 'Descartar y cerrar'}
            </button>
            <button
              type="button"
              disabled={guardandoEdicion}
              onClick={() => void guardarCambios(confirmacionPendiente)}
              className="rounded-lg bg-[#2457E8] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
            >
              {guardandoEdicion && <Loader2 className="w-3 h-3 animate-spin" />}
              <span>
                {confirmacionPendiente === 'exportar'
                  ? 'Guardar y exportar'
                  : 'Guardar y cerrar'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Barra de Navegación entre Documentos (modo embebido) */}
      {!modoModal &&
        (() => {
          const docsProyecto = [
            ...(arbolProyecto.pcaPrincipal
              ? [
                  {
                    id: arbolProyecto.pcaPrincipal.documento.id,
                    tipo: 'PCA',
                    label: 'PCA Anual',
                  },
                ]
              : []),
            ...arbolProyecto.unidades.flatMap((u) => [
              { id: u.documento.id, tipo: 'UNIDAD', label: `Unidad ${u.unidadNumero}` },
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

      {/* Barra de ajuste IA in-place (opcional desde menú secundario) */}
      {mostrarAjusteIA && !modoEdicion && (
        <div className="px-4 sm:px-6 py-3 bg-[#F6F8FC] border-b border-[#E5EAF3] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between text-xs font-bold text-[#101D49]">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#2457E8]" />
              <span>Ajustar "{badgeTipo.etiqueta}" en su misma posición del árbol:</span>
            </span>
            <button
              type="button"
              onClick={() => setMostrarAjusteIA(false)}
              className="text-[#64748B] hover:text-[#101D49] cursor-pointer"
              aria-label="Cerrar panel de ajuste IA"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleEjecutarRegeneracionInline} className="flex flex-col sm:flex-row gap-2">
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
              className="px-4 py-2 bg-[#2457E8] hover:bg-[#1a46bf] disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cargandoIA ? 'animate-spin' : ''}`} />
              <span>Actualizar Rama</span>
            </button>
          </form>
        </div>
      )}

      {/* Navegación rápida de secciones en modo no-modal (incluye Planificación de Contexto) */}
      {!modoModal && (() => {
        const seccionesNav =
          docActivo.tipoDocumento === 'PLANIFICACION_CONTEXTO'
            ? SECCIONES_PLANIFICACION_CONTEXTO
            : SECCIONES_CURRICULARES;
        return (
          <nav
            aria-label="Navegación de secciones del documento"
            className="px-3 sm:px-6 py-2 border-b border-[#E5EAF3] bg-white flex items-center justify-between gap-2 shrink-0 text-[11px]"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <label
                htmlFor="selector-seccion-doc"
                className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider shrink-0 flex items-center gap-1"
              >
                <Compass className="w-3.5 h-3.5 text-[#2457E8]" />
                <span className="hidden sm:inline">Sección:</span>
              </label>
              <select
                id="selector-seccion-doc"
                value={seccionActivaId}
                onChange={(e) => hacerScrollASeccion(e.target.value)}
                className="px-2 py-1 rounded-lg bg-[#F6F8FC] hover:bg-[#E5EAF3]/70 border border-[#E5EAF3] text-[11px] font-semibold text-[#101D49] focus:outline-none focus:border-[#2457E8] cursor-pointer max-w-[180px] sm:max-w-[230px] truncate"
              >
                {seccionesNav.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.etiqueta}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1 shrink-0 overflow-x-auto no-scrollbar">
              {seccionesNav.map((sec) => {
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
                  >
                    <span className="font-mono text-[10px] font-bold">{sec.numero}</span>
                    <span className="hidden 2xl:inline">{sec.etiquetaCorta}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        );
      })()}

      {/* Cuerpo principal con índice lateral persistente en Lectura y Edición */}
      {(() => {
        const seccionesIndice =
          docActivo.tipoDocumento === 'PLANIFICACION_CONTEXTO'
            ? SECCIONES_PLANIFICACION_CONTEXTO
            : SECCIONES_CURRICULARES;
        return (
          <div className={`flex-1 min-h-0 ${modoModal ? 'flex overflow-hidden' : 'flex flex-col sm:flex-row overflow-y-auto'}`}>
            {(modoModal || docActivo.tipoDocumento === 'PLANIFICACION_CONTEXTO') && (
              <aside
                className={`hidden sm:block w-52 lg:w-60 shrink-0 border-r border-[#E5EAF3] bg-[#F8FAFD] p-4 ${
                  modoModal ? 'overflow-y-auto' : 'sticky top-0 self-start max-h-full overflow-y-auto'
                }`}
              >
                <p className="mb-3 text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                  Índice del documento
                </p>
                <nav aria-label="Índice de secciones" className="space-y-1">
                  {seccionesIndice.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => hacerScrollASeccion(sec.id)}
                      className={`w-full rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                        seccionActivaId === sec.id
                          ? 'bg-[#2457E8] text-white shadow-sm'
                          : 'text-[#475569] hover:bg-white hover:text-[#2457E8]'
                      }`}
                    >
                      {sec.numero !== '0' && <span className="mr-2 opacity-70">{sec.numero}.</span>}
                      {sec.etiquetaCorta}
                    </button>
                  ))}
                </nav>
                {modoEdicion && (
                  <div className="mt-5 rounded-xl border border-[#C9DCFF] bg-[#EEF4FF] p-3 text-[11px] text-[#101D49] space-y-1">
                    <p className="font-bold text-[#2457E8]">Edición inline activa</p>
                    <p className="text-[#475569] leading-relaxed">
                      Navega entre apartados sin perder tus cambios. Pulsa{' '}
                      <strong>Guardar cambios</strong> para actualizar tu cuenta.
                    </p>
                    {hayCambiosPendientes && (
                      <p className="pt-1 font-semibold text-amber-700">• Cambios sin guardar</p>
                    )}
                  </div>
                )}
              </aside>
            )}

            <div
              ref={contentScrollRef}
              className={`min-w-0 ${
                modoModal
                  ? 'flex-1 overflow-y-auto p-4 pb-10 sm:p-7 sm:pb-12 lg:p-10 lg:pb-14'
                  : 'flex-1 w-full p-4 pb-8 sm:p-6 sm:pb-10 lg:p-8 overflow-visible'
              } space-y-8 bg-white text-xs`}
            >
              {/* Índice desplegable responsive en pantallas pequeñas (modoModal) */}
              {modoModal && (
                <div className="sm:hidden sticky top-0 z-10 -mx-1 px-1 pb-2 bg-white/95 backdrop-blur-xs">
                  <label htmlFor="selector-indice-movil" className="sr-only">
                    Ir a sección del documento
                  </label>
                  <select
                    id="selector-indice-movil"
                    value={seccionActivaId}
                    onChange={(e) => hacerScrollASeccion(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFD] px-3 py-2 text-xs font-semibold text-[#101D49] focus:border-[#2457E8] focus:outline-none focus:ring-2 focus:ring-[#2457E8]/15"
                  >
                    {seccionesIndice.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>
              )}

          {docActivo.tipoDocumento === 'PLANIFICACION_CONTEXTO' && docActivo.planificacionContexto ? (
            <VistaPlanificacionContextoInicial
              plan={docActivo.planificacionContexto}
              modoEdicion={modoEdicion}
              onChangePlan={(planActualizado) =>
                setBorrador((prev) =>
                  prev
                    ? {
                        ...prev,
                        tituloDocumento: planActualizado.titulo,
                        planificacionContexto: planActualizado,
                      }
                    : prev
                )
              }
            />
          ) : (
            <>
          {/* CABECERA CURRICULAR */}
          <div className="border-b border-[#E5EAF3] pb-6 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-[#2457E8] bg-[#2457E8]/10 px-2.5 py-0.5 rounded">
                {docActivo.datosInformativos.gradoYSeccion}
              </span>
              <span className="text-[11px] font-bold text-[#101D49] bg-slate-100 px-2.5 py-0.5 rounded">
                {docActivo.datosInformativos.ciclo}
              </span>
              <span className="text-[11px] font-semibold text-[#64748B]">
                R.M. N.° 649-2016-MINEDU
              </span>
            </div>

            {modoEdicion ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                    Título curricular del documento
                  </label>
                  <input
                    type="text"
                    value={docActivo.tituloDocumento}
                    onChange={(e) =>
                      setBorrador((prev) =>
                        prev ? { ...prev, tituloDocumento: e.target.value } : prev
                      )
                    }
                    className={`${INPUT_CLASS} text-sm sm:text-base font-bold`}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      Área curricular
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.areaCurricular}
                      onChange={(e) => actualizarCampoInfo('areaCurricular', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      Grado y sección
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.gradoYSeccion}
                      onChange={(e) => actualizarCampoInfo('gradoYSeccion', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      Docente responsable
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.docenteResponsable}
                      onChange={(e) => actualizarCampoInfo('docenteResponsable', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      Institución Educativa (I.E.)
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.institucionEducativa}
                      onChange={(e) => actualizarCampoInfo('institucionEducativa', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      UGEL
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.ugel}
                      onChange={(e) => actualizarCampoInfo('ugel', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      DRE
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.dre}
                      onChange={(e) => actualizarCampoInfo('dre', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      Director(a) I.E.
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.directorIE}
                      onChange={(e) => actualizarCampoInfo('directorIE', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      Periodo lectivo
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.periodoLectivo}
                      onChange={(e) => actualizarCampoInfo('periodoLectivo', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                      Duración estimada
                    </label>
                    <input
                      type="text"
                      value={docActivo.datosInformativos.duracionEstimada}
                      onChange={(e) => actualizarCampoInfo('duracionEstimada', e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>
            ) : (
              <>
                <h1 className="text-lg sm:text-2xl font-bold text-[#101D49] font-editorial leading-tight">
                  {docActivo.tituloDocumento}
                </h1>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 text-[11px] text-[#64748B]">
                  <div className="flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
                    <span>
                      <strong>Área:</strong> {docActivo.datosInformativos.areaCurricular}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span>
                      <strong>Docente:</strong> {docActivo.datosInformativos.docenteResponsable}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                    <span>
                      <strong>I.E.:</strong> {docActivo.datosInformativos.institucionEducativa}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span>
                      <strong>UGEL:</strong> {docActivo.datosInformativos.ugel}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span>
                      <strong>DRE:</strong> {docActivo.datosInformativos.dre}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span>
                      <strong>Director(a):</strong> {docActivo.datosInformativos.directorIE}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* SECCIÓN I: CARACTERIZACIÓN */}
          <section id="sec-prep" className="space-y-3 scroll-mt-6">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#2457E8]/10 text-[#2457E8] text-xs font-bold flex items-center justify-center shrink-0">
                I
              </span>
              <h3 className="text-sm font-bold text-[#101D49] font-display">
                {docActivo.tipoDocumento === 'SESION'
                  ? 'Justificación Pedagógica y Preparación de la Sesión'
                  : 'Caracterización y Diagnóstico del Aula'}
              </h3>
            </div>
            {modoEdicion ? (
              <div className="pl-0 sm:pl-8">
                <textarea
                  rows={5}
                  value={docActivo.descripcionGeneralYCaracterizacion}
                  onChange={(e) =>
                    setBorrador((prev) =>
                      prev
                        ? { ...prev, descripcionGeneralYCaracterizacion: e.target.value }
                        : prev
                    )
                  }
                  className={TEXTAREA_CLASS}
                />
              </div>
            ) : (
              <p className="text-slate-700 leading-relaxed pl-8 text-xs sm:text-sm whitespace-pre-wrap">
                {docActivo.descripcionGeneralYCaracterizacion}
              </p>
            )}
          </section>

          {/* SECCIÓN II: SITUACIÓN SIGNIFICATIVA */}
          <section id="sec-situacion" className="space-y-3.5 scroll-mt-6">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#00A9CF]/15 text-[#00A9CF] text-xs font-bold flex items-center justify-center shrink-0">
                II
              </span>
              <h3 className="text-sm font-bold text-[#101D49] font-display">
                {docActivo.tipoDocumento === 'SESION'
                  ? 'Situación de Aprendizaje, Reto y Evidencia de la Sesión'
                  : 'Situación Significativa y Reto Pedagógico'}
              </h3>
            </div>

            <div className="space-y-3 pl-0 sm:pl-8">
              <div className="p-4 rounded-xl bg-[#F6F8FC] border-l-4 border-l-[#2457E8] border border-[#E5EAF3]">
                <span className="font-bold text-[#101D49] block mb-1.5">
                  Contexto Real / Problemática:
                </span>
                {modoEdicion ? (
                  <textarea
                    rows={4}
                    value={docActivo.situacionSignificativa.contextoReal}
                    onChange={(e) => actualizarSituacion('contextoReal', e.target.value)}
                    className={TEXTAREA_CLASS}
                  />
                ) : (
                  <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {docActivo.situacionSignificativa.contextoReal}
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-[#F6F8FC] border-l-4 border-l-[#5935D8] border border-[#E5EAF3]">
                <span className="font-bold text-[#101D49] block mb-1.5">
                  Reto Pedagógico Desafiante:
                </span>
                {modoEdicion ? (
                  <textarea
                    rows={3}
                    value={docActivo.situacionSignificativa.retoPedagogico}
                    onChange={(e) => actualizarSituacion('retoPedagogico', e.target.value)}
                    className={TEXTAREA_CLASS}
                  />
                ) : (
                  <p className="text-slate-800 leading-relaxed font-medium whitespace-pre-wrap">
                    {docActivo.situacionSignificativa.retoPedagogico}
                  </p>
                )}
              </div>

              <div className="p-4 rounded-xl bg-[#F6F8FC] border-l-4 border-l-[#00A9CF] border border-[#E5EAF3]">
                <span className="font-bold text-[#101D49] block mb-1.5">
                  {docActivo.tipoDocumento === 'SESION'
                    ? 'Evidencia / Producto de la Sesión:'
                    : 'Producto Integrador Esperado:'}
                </span>
                {modoEdicion ? (
                  <textarea
                    rows={3}
                    value={docActivo.situacionSignificativa.productoIntegrador}
                    onChange={(e) => actualizarSituacion('productoIntegrador', e.target.value)}
                    className={TEXTAREA_CLASS}
                  />
                ) : (
                  <p className="text-slate-700 leading-relaxed font-semibold whitespace-pre-wrap">
                    {docActivo.situacionSignificativa.productoIntegrador}
                  </p>
                )}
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

            {modoEdicion ? (
              <div className="space-y-4">
                {docActivo.propositosAprendizaje.map((p, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] p-4 space-y-3"
                  >
                    <div>
                      <label className="block text-[10.5px] font-bold text-[#2457E8] mb-1">
                        Competencia {idx + 1}
                      </label>
                      <input
                        type="text"
                        value={p.competencia}
                        onChange={(e) => {
                          setBorrador((prev) => {
                            if (!prev) return prev;
                            const next = [...prev.propositosAprendizaje];
                            next[idx] = { ...next[idx], competencia: e.target.value };
                            return { ...prev, propositosAprendizaje: next };
                          });
                        }}
                        className={`${INPUT_CLASS} font-semibold`}
                      />
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#475569] mb-1">
                          Capacidades (1 por línea)
                        </label>
                        <textarea
                          rows={3}
                          value={p.capacidades.join('\n')}
                          onChange={(e) => {
                            setBorrador((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.propositosAprendizaje];
                              next[idx] = {
                                ...next[idx],
                                capacidades: textoALineas(e.target.value),
                              };
                              return { ...prev, propositosAprendizaje: next };
                            });
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#475569] mb-1">
                          Estándar ({docActivo.datosInformativos.ciclo})
                        </label>
                        <textarea
                          rows={3}
                          value={p.estandarCiclo || ''}
                          onChange={(e) => {
                            setBorrador((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.propositosAprendizaje];
                              next[idx] = { ...next[idx], estandarCiclo: e.target.value };
                              return { ...prev, propositosAprendizaje: next };
                            });
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#475569] mb-1">
                          Desempeños precisados (1 por línea)
                        </label>
                        <textarea
                          rows={4}
                          value={p.desempenosPrecisados.join('\n')}
                          onChange={(e) => {
                            setBorrador((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.propositosAprendizaje];
                              next[idx] = {
                                ...next[idx],
                                desempenosPrecisados: textoALineas(e.target.value),
                              };
                              return { ...prev, propositosAprendizaje: next };
                            });
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#475569] mb-1">
                          Criterios de evaluación formativa (1 por línea)
                        </label>
                        <textarea
                          rows={4}
                          value={p.criteriosEvaluacion.join('\n')}
                          onChange={(e) => {
                            setBorrador((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.propositosAprendizaje];
                              next[idx] = {
                                ...next[idx],
                                criteriosEvaluacion: textoALineas(e.target.value),
                              };
                              return { ...prev, propositosAprendizaje: next };
                            });
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#475569] mb-1">
                          Evidencia de aprendizaje
                        </label>
                        <textarea
                          rows={2}
                          value={p.evidenciaAprendizaje}
                          onChange={(e) => {
                            setBorrador((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.propositosAprendizaje];
                              next[idx] = { ...next[idx], evidenciaAprendizaje: e.target.value };
                              return { ...prev, propositosAprendizaje: next };
                            });
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#475569] mb-1">
                          Instrumento de evaluación
                        </label>
                        <textarea
                          rows={2}
                          value={p.instrumentoEvaluacion}
                          onChange={(e) => {
                            setBorrador((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.propositosAprendizaje];
                              next[idx] = { ...next[idx], instrumentoEvaluacion: e.target.value };
                              return { ...prev, propositosAprendizaje: next };
                            });
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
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
                    {docActivo.propositosAprendizaje.map((p, idx) => (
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
                                Estándar ({docActivo.datosInformativos.ciclo}):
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
                                <li key={dIdx} className="leading-relaxed">
                                  {d}
                                </li>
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
                                <li key={crIdx} className="leading-relaxed font-semibold">
                                  {cr}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </td>

                        <td className="p-3.5 text-[11px] space-y-2.5">
                          <div className="p-2.5 rounded-lg bg-white border border-[#E5EAF3]">
                            <span className="font-bold block text-[10px] uppercase tracking-wider text-[#64748B] mb-0.5">
                              Evidencia:
                            </span>
                            <span className="text-slate-800 font-medium leading-relaxed block">
                              {p.evidenciaAprendizaje}
                            </span>
                          </div>
                          <div className="p-2.5 rounded-lg bg-[#F6F8FC] border border-[#E5EAF3]">
                            <span className="font-bold block text-[10px] uppercase tracking-wider text-[#64748B] mb-0.5">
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
            )}
          </section>

          {/* SECCIÓN IV: SECUENCIA DIDÁCTICA */}
          <section id="sec-secuencia" className="space-y-3.5 scroll-mt-6">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-[#101D49]/10 text-[#101D49] text-xs font-bold flex items-center justify-center shrink-0">
                IV
              </span>
              <h3 className="text-sm font-bold text-[#101D49] font-display">
                {docActivo.tipoDocumento === 'PCA'
                  ? 'Catálogo de Unidades Didácticas (1 a 8) y Sesiones Sugeridas'
                  : docActivo.tipoDocumento === 'UNIDAD'
                    ? `Secuencia de Sesiones Sugeridas — Unidad Didáctica ${unidadActualNum}`
                    : 'Momentos Pedagógicos de la Sesión (Inicio · Desarrollo · Cierre)'}
              </h3>
            </div>

            <div className="border border-[#E5EAF3] rounded-xl divide-y divide-[#E5EAF3] text-xs bg-white shadow-2xs">
              {docActivo.secuenciaDidactica.map((sec, sIdx) => {
                const numeroItem = sIdx + 1;
                const nodoUnidadExistente =
                  docActivo.tipoDocumento === 'PCA'
                    ? arbolProyecto.unidades.find((u) => u.unidadNumero === numeroItem)
                    : undefined;
                const nodoSesionExistente =
                  docActivo.tipoDocumento === 'UNIDAD'
                    ? nodoUnidadActual?.sesionesHijas.find((s) => s.sesionNumero === numeroItem)
                    : undefined;

                if (modoEdicion) {
                  return (
                    <div key={sIdx} className="p-4 space-y-3 bg-[#FAFBFE]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#2457E8] uppercase tracking-wide">
                          {sec.numero} ({sec.faseOMomento})
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="sm:col-span-2">
                          <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                            Título
                          </label>
                          <input
                            type="text"
                            value={sec.titulo}
                            onChange={(e) => {
                              setBorrador((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.secuenciaDidactica];
                                next[sIdx] = { ...next[sIdx], titulo: e.target.value };
                                return { ...prev, secuenciaDidactica: next };
                              });
                            }}
                            className={`${INPUT_CLASS} font-semibold`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                            Duración
                          </label>
                          <input
                            type="text"
                            value={sec.duracion}
                            onChange={(e) => {
                              setBorrador((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.secuenciaDidactica];
                                next[sIdx] = { ...next[sIdx], duracion: e.target.value };
                                return { ...prev, secuenciaDidactica: next };
                              });
                            }}
                            className={INPUT_CLASS}
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                          Propósito
                        </label>
                        <textarea
                          rows={2}
                          value={sec.proposito || ''}
                          onChange={(e) => {
                            setBorrador((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.secuenciaDidactica];
                              next[sIdx] = { ...next[sIdx], proposito: e.target.value };
                              return { ...prev, secuenciaDidactica: next };
                            });
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                          Actividades estratégicas (1 por línea)
                        </label>
                        <textarea
                          rows={3}
                          value={sec.actividadesEstrategicas.join('\n')}
                          onChange={(e) => {
                            setBorrador((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.secuenciaDidactica];
                              next[sIdx] = {
                                ...next[sIdx],
                                actividadesEstrategicas: textoALineas(e.target.value),
                              };
                              return { ...prev, secuenciaDidactica: next };
                            });
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                            Recursos educativos (1 por línea)
                          </label>
                          <textarea
                            rows={2}
                            value={(sec.recursosEducativos || []).join('\n')}
                            onChange={(e) => {
                              setBorrador((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.secuenciaDidactica];
                                next[sIdx] = {
                                  ...next[sIdx],
                                  recursosEducativos: textoALineas(e.target.value),
                                };
                                return { ...prev, secuenciaDidactica: next };
                              });
                            }}
                            className={TEXTAREA_CLASS}
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                            Producto o evidencia
                          </label>
                          <textarea
                            rows={2}
                            value={sec.productoOEvidencia || ''}
                            onChange={(e) => {
                              setBorrador((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.secuenciaDidactica];
                                next[sIdx] = {
                                  ...next[sIdx],
                                  productoOEvidencia: e.target.value,
                                };
                                return { ...prev, secuenciaDidactica: next };
                              });
                            }}
                            className={TEXTAREA_CLASS}
                          />
                        </div>
                      </div>

                      {docActivo.tipoDocumento === 'PCA' &&
                        sec.sesionesSugeridas &&
                        sec.sesionesSugeridas.length > 0 && (
                          <div className="mt-2 p-3 rounded-xl bg-white border border-[#E5EAF3] space-y-2">
                            <span className="text-[10.5px] font-bold text-[#101D49] block">
                              Sesiones sugeridas para {sec.numero}
                            </span>
                            {sec.sesionesSugeridas.map((ss, ssIdx) => (
                              <div
                                key={ssIdx}
                                className="grid grid-cols-1 sm:grid-cols-6 gap-2 border-b border-[#EEF1F6] last:border-b-0 pb-2 last:pb-0"
                              >
                                <input
                                  type="text"
                                  value={ss.titulo}
                                  onChange={(e) => {
                                    setBorrador((prev) => {
                                      if (!prev) return prev;
                                      const next = [...prev.secuenciaDidactica];
                                      const sesiones = [...(next[sIdx].sesionesSugeridas || [])];
                                      sesiones[ssIdx] = {
                                        ...sesiones[ssIdx],
                                        titulo: e.target.value,
                                      };
                                      next[sIdx] = { ...next[sIdx], sesionesSugeridas: sesiones };
                                      return { ...prev, secuenciaDidactica: next };
                                    });
                                  }}
                                  placeholder="Título de sesión"
                                  className={`sm:col-span-2 ${INPUT_CLASS}`}
                                />
                                <input
                                  type="text"
                                  value={ss.proposito}
                                  onChange={(e) => {
                                    setBorrador((prev) => {
                                      if (!prev) return prev;
                                      const next = [...prev.secuenciaDidactica];
                                      const sesiones = [...(next[sIdx].sesionesSugeridas || [])];
                                      sesiones[ssIdx] = {
                                        ...sesiones[ssIdx],
                                        proposito: e.target.value,
                                      };
                                      next[sIdx] = { ...next[sIdx], sesionesSugeridas: sesiones };
                                      return { ...prev, secuenciaDidactica: next };
                                    });
                                  }}
                                  placeholder="Propósito"
                                  className={`sm:col-span-3 ${INPUT_CLASS}`}
                                />
                                <input
                                  type="text"
                                  value={ss.duracion}
                                  onChange={(e) => {
                                    setBorrador((prev) => {
                                      if (!prev) return prev;
                                      const next = [...prev.secuenciaDidactica];
                                      const sesiones = [...(next[sIdx].sesionesSugeridas || [])];
                                      sesiones[ssIdx] = {
                                        ...sesiones[ssIdx],
                                        duracion: e.target.value,
                                      };
                                      next[sIdx] = { ...next[sIdx], sesionesSugeridas: sesiones };
                                      return { ...prev, secuenciaDidactica: next };
                                    });
                                  }}
                                  placeholder="Duración"
                                  className={`sm:col-span-1 ${INPUT_CLASS}`}
                                />
                              </div>
                            ))}
                          </div>
                        )}
                    </div>
                  );
                }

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
                        {docActivo.tipoDocumento === 'PCA' &&
                          (nodoUnidadExistente ? (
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
                          ))}

                        {docActivo.tipoDocumento === 'UNIDAD' &&
                          (nodoSesionExistente ? (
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
                                onClick={() =>
                                  onGenerarORegenerarSesion(unidadActualNum, numeroItem)
                                }
                                className="px-2.5 py-1.5 text-[11px] font-semibold bg-white hover:bg-[#F6F8FC] text-slate-700 border border-[#E5EAF3] rounded-lg transition-colors flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw className="w-3 h-3 text-[#5935D8]" />
                                <span>Regenerar</span>
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={cargandoIA}
                              onClick={() =>
                                onGenerarORegenerarSesion(unidadActualNum, numeroItem)
                              }
                              className="px-3 py-1.5 text-[11px] font-bold bg-[#5935D8] hover:bg-[#4323b5] text-white rounded-lg transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer active:scale-95 disabled:opacity-50"
                            >
                              <BookOpen className="w-3.5 h-3.5 text-[#00A9CF]" />
                              <span>Generar Sesión {numeroItem}</span>
                            </button>
                          ))}
                      </div>
                    </div>

                    <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-700">
                      {sec.actividadesEstrategicas.map((act, aIdx) => (
                        <li key={aIdx} className="leading-relaxed">
                          {act}
                        </li>
                      ))}
                    </ul>

                    {docActivo.tipoDocumento === 'PCA' &&
                      sec.sesionesSugeridas &&
                      sec.sesionesSugeridas.length > 0 && (
                        <div className="mt-2.5 p-3 rounded-xl bg-[#F6F8FC] border border-[#E5EAF3] space-y-2">
                          <span className="text-[11px] font-bold text-[#101D49] flex items-center gap-1.5">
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
                                  <span className="font-semibold text-slate-900">
                                    {ss.numero}: {ss.titulo}
                                  </span>
                                  <span className="block text-[#64748B] text-[10.5px]">
                                    Propósito: {ss.proposito}
                                  </span>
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
              {docActivo.enfoquesTransversales.map((enf, eIdx) =>
                modoEdicion ? (
                  <div
                    key={eIdx}
                    className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF3] space-y-2"
                  >
                    <input
                      type="text"
                      value={enf.enfoque}
                      onChange={(e) => {
                        setBorrador((prev) => {
                          if (!prev) return prev;
                          const next = [...prev.enfoquesTransversales];
                          next[eIdx] = { ...next[eIdx], enfoque: e.target.value };
                          return { ...prev, enfoquesTransversales: next };
                        });
                      }}
                      placeholder="Enfoque transversal"
                      className={`${INPUT_CLASS} font-semibold`}
                    />
                    <input
                      type="text"
                      value={enf.valor}
                      onChange={(e) => {
                        setBorrador((prev) => {
                          if (!prev) return prev;
                          const next = [...prev.enfoquesTransversales];
                          next[eIdx] = { ...next[eIdx], valor: e.target.value };
                          return { ...prev, enfoquesTransversales: next };
                        });
                      }}
                      placeholder="Valor"
                      className={INPUT_CLASS}
                    />
                    <textarea
                      rows={3}
                      value={enf.actitudesObservables}
                      onChange={(e) => {
                        setBorrador((prev) => {
                          if (!prev) return prev;
                          const next = [...prev.enfoquesTransversales];
                          next[eIdx] = { ...next[eIdx], actitudesObservables: e.target.value };
                          return { ...prev, enfoquesTransversales: next };
                        });
                      }}
                      placeholder="Actitudes observables"
                      className={TEXTAREA_CLASS}
                    />
                  </div>
                ) : (
                  <div
                    key={eIdx}
                    className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF3] space-y-1"
                  >
                    <p className="font-bold text-[#101D49] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#00A9CF]" />
                      {enf.enfoque}
                      <span className="text-[#2457E8] font-normal">({enf.valor})</span>
                    </p>
                    <p className="text-slate-600 leading-relaxed pl-3.5">
                      {enf.actitudesObservables}
                    </p>
                  </div>
                )
              )}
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
              {docActivo.orientacionesEvaluacion && docActivo.orientacionesEvaluacion.length > 0 && (
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF3] space-y-2.5">
                  <h4 className="text-xs font-bold text-[#101D49]">
                    Orientaciones para la Evaluación Formativa
                  </h4>
                  <div className="space-y-2.5 pt-1">
                    {docActivo.orientacionesEvaluacion.map((oe, oeIdx) =>
                      modoEdicion ? (
                        <div
                          key={oeIdx}
                          className="border-b border-[#E5EAF3] last:border-b-0 pb-2.5 last:pb-0 space-y-1.5"
                        >
                          <span className="font-bold text-[#2457E8] block">
                            {oe.tipoEvaluacion}:
                          </span>
                          <textarea
                            rows={3}
                            value={oe.orientacionPedagogica}
                            onChange={(e) => {
                              setBorrador((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.orientacionesEvaluacion];
                                next[oeIdx] = {
                                  ...next[oeIdx],
                                  orientacionPedagogica: e.target.value,
                                };
                                return { ...prev, orientacionesEvaluacion: next };
                              });
                            }}
                            className={TEXTAREA_CLASS}
                          />
                          <input
                            type="text"
                            value={oe.tecnicasEInstrumentos}
                            onChange={(e) => {
                              setBorrador((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.orientacionesEvaluacion];
                                next[oeIdx] = {
                                  ...next[oeIdx],
                                  tecnicasEInstrumentos: e.target.value,
                                };
                                return { ...prev, orientacionesEvaluacion: next };
                              });
                            }}
                            placeholder="Técnicas e instrumentos"
                            className={INPUT_CLASS}
                          />
                        </div>
                      ) : (
                        <div
                          key={oeIdx}
                          className="border-b border-[#E5EAF3]/70 last:border-b-0 pb-2 last:pb-0 space-y-0.5"
                        >
                          <span className="font-bold text-[#2457E8] block">
                            {oe.tipoEvaluacion}:
                          </span>
                          <p className="text-slate-700 leading-relaxed">
                            {oe.orientacionPedagogica}
                          </p>
                          <span className="text-[10px] text-[#64748B] block font-mono">
                            Instrumentos: {oe.tecnicasEInstrumentos}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </div>
              )}

              {docActivo.materialesYBibliografia && (
                <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF3] space-y-3">
                  <h4 className="text-xs font-bold text-[#101D49]">
                    Materiales Básicos y Recursos Minedu
                  </h4>
                  <div className="space-y-3 pt-1">
                    <div>
                      <span className="font-bold text-slate-800 block text-[10.5px] uppercase tracking-wide mb-1">
                        Para el Docente {modoEdicion ? '(1 por línea)' : ':'}
                      </span>
                      {modoEdicion ? (
                        <textarea
                          rows={4}
                          value={docActivo.materialesYBibliografia.paraElDocente.join('\n')}
                          onChange={(e) => {
                            setBorrador((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    materialesYBibliografia: {
                                      ...prev.materialesYBibliografia,
                                      paraElDocente: textoALineas(e.target.value),
                                    },
                                  }
                                : prev
                            );
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      ) : (
                        <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                          {docActivo.materialesYBibliografia.paraElDocente.map((m, mIdx) => (
                            <li key={mIdx}>{m}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <span className="font-bold text-slate-800 block text-[10.5px] uppercase tracking-wide mb-1">
                        Para el Estudiante {modoEdicion ? '(1 por línea)' : ':'}
                      </span>
                      {modoEdicion ? (
                        <textarea
                          rows={4}
                          value={docActivo.materialesYBibliografia.paraElEstudiante.join('\n')}
                          onChange={(e) => {
                            setBorrador((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    materialesYBibliografia: {
                                      ...prev.materialesYBibliografia,
                                      paraElEstudiante: textoALineas(e.target.value),
                                    },
                                  }
                                : prev
                            );
                          }}
                          className={TEXTAREA_CLASS}
                        />
                      ) : (
                        <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                          {docActivo.materialesYBibliografia.paraElEstudiante.map((m, mIdx) => (
                            <li key={mIdx}>{m}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
            </>
          )}

          {/* Controles de edición centralizados en la cabecera superior (sin barra inferior duplicada) */}

          {/* Pie de continuidad en modo embebido */}
          {!modoModal && !modoEdicion && (
            <div className="pt-4 border-t border-[#E5EAF3] flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-[#64748B]">
                Documento activo en el Árbol Curricular de NEXUS
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={solicitarExportarPDF}
                  className="px-4 py-2 bg-gradient-to-r from-[#2457E8] to-[#101D49] text-white text-xs font-bold rounded-lg transition-all flex items-center gap-2 shadow-nexus-sm cursor-pointer active:scale-95"
                >
                  <Download className="w-3.5 h-3.5 text-[#00A9CF]" />
                  <span>Exportar PDF Oficial</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
        );
      })()}
    </section>
  );
}
