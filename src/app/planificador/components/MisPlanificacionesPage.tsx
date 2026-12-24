'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Cloud,
  FileText,
  FolderOpen,
  Loader2,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  ConversacionPlanificacion,
  construirArbolDeRamas,
} from './SidebarArbolProyectos';

export interface ResultadoEliminacionDocumento {
  ok: boolean;
  error?: string;
}

interface MisPlanificacionesPageProps {
  historial: ConversacionPlanificacion[];
  onAbrirDocumento?: (proyectoId: string, documentoId: string) => void;
  onEliminarDocumento?: (
    proyectoId: string,
    documentoId: string,
    titulo: string
  ) => Promise<ResultadoEliminacionDocumento | void>;
  onGenerarUnidad: (proyectoId: string, unidadNumero: number) => void;
  onGenerarSesion: (proyectoId: string, unidadNumero: number, sesionNumero: number) => void;
  onNuevaPlanificacion: () => void;
  onEnviarRetroalimentacion: () => void;
  onSobreNexus: () => void;
  syncStatus?: 'idle' | 'loading' | 'saving' | 'synced' | 'error' | 'conflict';
  syncError?: string | null;
  onRetrySync?: () => void;
  localMigrationBanner?: React.ReactNode;
}

function formatearFecha(fecha?: string): string {
  if (!fecha) return 'Sin fecha registrada';
  const parsed = new Date(fecha);
  if (Number.isNaN(parsed.getTime())) return fecha;
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function MisPlanificacionesPage({
  historial,
  onAbrirDocumento,
  onEliminarDocumento,
  onGenerarUnidad,
  onGenerarSesion,
  onNuevaPlanificacion,
  onEnviarRetroalimentacion,
  onSobreNexus,
  syncStatus = 'idle',
  syncError = null,
  onRetrySync,
  localMigrationBanner,
}: MisPlanificacionesPageProps) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroNivel, setFiltroNivel] = useState<'Todos' | 'Inicial' | 'Primaria' | 'Secundaria'>('Todos');
  const [confirmacionEliminar, setConfirmacionEliminar] = useState<{
    proyectoId: string;
    documentoId: string;
    titulo: string;
    esPCAconHijos?: boolean;
  } | null>(null);
  const [eliminandoDocId, setEliminandoDocId] = useState<string | null>(null);
  const [feedbackEliminacion, setFeedbackEliminacion] = useState<{
    tipo: 'ok' | 'error';
    mensaje: string;
  } | null>(null);

  const ejecutarEliminacionDocumento = async () => {
    if (!confirmacionEliminar || !onEliminarDocumento || eliminandoDocId) return;
    const { proyectoId, documentoId, titulo } = confirmacionEliminar;
    setEliminandoDocId(documentoId);
    setFeedbackEliminacion(null);
    try {
      const res = await onEliminarDocumento(proyectoId, documentoId, titulo);
      if (res && res.ok === false) {
        setFeedbackEliminacion({
          tipo: 'error',
          mensaje: res.error || 'No se pudo eliminar el documento.',
        });
        return;
      }
      setConfirmacionEliminar(null);
      setFeedbackEliminacion({
        tipo: 'ok',
        mensaje: `Se eliminó "${titulo}".`,
      });
    } catch (err) {
      setFeedbackEliminacion({
        tipo: 'error',
        mensaje: err instanceof Error ? err.message : 'No se pudo eliminar el documento.',
      });
    } finally {
      setEliminandoDocId(null);
    }
  };

  const estilosNivel = {
    Inicial: 'bg-[#FFF1E8] text-[#C45B20] border border-[#F7D2BC]',
    Primaria: 'bg-[#EAF2FF] text-[#2457C5] border border-[#C9DCFF]',
    Secundaria: 'bg-[#F1EAFF] text-[#7042B8] border border-[#DCCBFF]',
  } as const;
  const obtenerNivel = (nivel?: string) => nivel === 'Inicial' || nivel === 'Secundaria' ? nivel : 'Primaria';
  const obtenerNivelProyecto = (item: { proyecto: ConversacionPlanificacion; documentos: NonNullable<ConversacionPlanificacion['mensajes'][number]['documento']>[] }) => {
    const documentoPrincipal = item.documentos.find((d) => d.tipoDocumento === 'PCA') || item.documentos[0];
    return obtenerNivel(documentoPrincipal?.nivelEducativo || item.proyecto.parametrosBase.nivel);
  };
  const obtenerCicloInicialProyecto = (item: { proyecto: ConversacionPlanificacion; documentos: NonNullable<ConversacionPlanificacion['mensajes'][number]['documento']>[] }): 'I' | 'II' | null => {
    if (obtenerNivelProyecto(item) !== 'Inicial') return null;
    if (
      item.documentos.some(
        (d) =>
          d.tipoDocumento === 'PLANIFICACION_CONTEXTO' ||
          d.planificacionContexto?.identificacion?.cycle === 'I'
      ) ||
      item.proyecto.parametrosBase.tipoDocumento === 'PLANIFICACION_CONTEXTO' ||
      /ciclo\s*i\b|cuna/i.test(String(item.proyecto.parametrosBase.grado || ''))
    ) {
      return 'I';
    }
    return 'II';
  };

  // Los indicadores se calculan sobre documentos persistidos, no sobre el árbol padre-hijo.
  // Así también cuentan PCA, Unidades y Sesiones creadas de forma independiente.
  const totalesDocumentos = useMemo(() => {
    const documentos = historial.flatMap((proyecto) =>
      proyecto.mensajes
        .filter((mensaje) => mensaje.rol === 'assistant' && mensaje.documento)
        .map((mensaje) => mensaje.documento!)
    );
    return {
      pca: documentos.filter((documento) => documento.tipoDocumento === 'PCA').length,
      unidades: documentos.filter((documento) => documento.tipoDocumento === 'UNIDAD').length,
      sesiones: documentos.filter((documento) => documento.tipoDocumento === 'SESION').length,
      contexto: documentos.filter((documento) => documento.tipoDocumento === 'PLANIFICACION_CONTEXTO').length,
    };
  }, [historial]);

  const proyectos = useMemo(() => {
    return [...historial]
      .map((proyecto) => {
        const arbol = construirArbolDeRamas(proyecto);
        const documentos = proyecto.mensajes
          .filter((mensaje) => mensaje.rol === 'assistant' && mensaje.documento)
          .map((mensaje) => mensaje.documento!);
        // Contabilizar documentos por su tipo real, incluidos los creados de forma independiente.
        const cantidadUnidades = documentos.filter((documento) => documento.tipoDocumento === 'UNIDAD').length;
        const cantidadSesiones = documentos.filter((documento) => documento.tipoDocumento === 'SESION').length;
        const pca = arbol.pcaPrincipal?.documento;
        const tienePCA = Boolean(pca);
        const unidadesPCA = Array.isArray(pca?.secuenciaDidactica) ? pca.secuenciaDidactica : [];
        const limiteUnidades = unidadesPCA.length || 8;
        const unidadesExistentes = new Set(arbol.unidades.map((unidad) => unidad.unidadNumero));
        let siguienteUnidad = 1;
        while (unidadesExistentes.has(siguienteUnidad) && siguienteUnidad <= limiteUnidades) siguienteUnidad += 1;
        return {
          proyecto,
          documentos,
          arbol,
          cantidadUnidades,
          cantidadSesiones,
          tienePCA,
          limiteUnidades,
          siguienteUnidad: siguienteUnidad <= limiteUnidades ? siguienteUnidad : null,
          ultimaActualizacion: proyecto.fechaActualizacion,
        };
      })
      .filter((item) => {
        const nivelProyecto = obtenerNivelProyecto(item);
        if (filtroNivel !== 'Todos' && nivelProyecto !== filtroNivel && !item.documentos.some((d) => (d.nivelEducativo || item.proyecto.parametrosBase.nivel || 'Primaria') === filtroNivel)) return false;
        const termino = busqueda.trim().toLocaleLowerCase('es');
        const coincide = !termino || [
          item.proyecto.tituloSidebar,
          item.proyecto.parametrosBase.grado,
          item.proyecto.parametrosBase.area,
        ].some((valor) => String(valor || '').toLocaleLowerCase('es').includes(termino));
        return coincide;
      })
      .sort((a, b) => {
        const fechaA = new Date(a.ultimaActualizacion || 0).getTime() || 0;
        const fechaB = new Date(b.ultimaActualizacion || 0).getTime() || 0;
        return fechaB - fechaA;
      });
  }, [historial, busqueda, filtroNivel]);

  return (
    <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden lg:overflow-hidden bg-[#F6F8FC]">
      <div className="max-w-6xl mx-auto w-full min-h-full lg:h-full lg:min-h-0 px-3 sm:px-5 lg:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-4 flex flex-col gap-3 lg:overflow-hidden">
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-2 shrink-0">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[#101D49] leading-tight">
                Mis planificaciones
              </h1>
              {syncStatus !== 'idle' && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    syncStatus === 'error' || syncStatus === 'conflict'
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : syncStatus === 'synced'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-[#EEF4FF] text-[#2457E8] border border-[#D4E2FF]'
                  }`}
                >
                  {syncStatus === 'loading' || syncStatus === 'saving' ? (
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                  ) : syncStatus === 'synced' ? (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  ) : syncStatus === 'error' || syncStatus === 'conflict' ? (
                    <AlertCircle className="w-3 h-3 shrink-0" />
                  ) : (
                    <Cloud className="w-3 h-3 shrink-0" />
                  )}
                  <span>
                    {syncStatus === 'loading'
                      ? 'Cargando…'
                      : syncStatus === 'saving'
                        ? 'Guardando…'
                        : syncStatus === 'synced'
                          ? 'Guardado en tu cuenta'
                          : syncStatus === 'conflict'
                            ? 'Revisión pendiente'
                            : 'Sin sincronizar'}
                  </span>
                  {(syncStatus === 'error' || syncStatus === 'conflict') && onRetrySync && (
                    <button
                      type="button"
                      onClick={onRetrySync}
                      className="ml-0.5 inline-flex items-center gap-0.5 underline font-semibold hover:opacity-80 cursor-pointer"
                    >
                      <RefreshCw className="w-2.5 h-2.5" /> Reintentar
                    </button>
                  )}
                </span>
              )}
            </div>
            <p className="text-xs text-[#64748B] leading-relaxed max-w-2xl">
              {syncError
                ? syncError
                : 'Organiza tus proyectos curriculares y continúa trabajando donde los dejaste.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onNuevaPlanificacion}
            className="w-full sm:w-auto shrink-0 inline-flex min-h-[42px] sm:min-h-9 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2457E8] to-[#5935D8] px-4 py-2.5 sm:px-3.5 sm:py-2 text-sm font-semibold text-white shadow-sm transition hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-[#2457E8]/30 cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" /> Nueva planificación
          </button>
        </section>

        {localMigrationBanner && (
          <div className="shrink-0 min-w-0">{localMigrationBanner}</div>
        )}

        <section className="rounded-xl border border-[#E5EAF3] bg-white p-2.5 shrink-0 min-w-0">
          <div className="flex items-center gap-2 overflow-x-auto overflow-y-hidden flex-nowrap pb-0.5 -mb-0.5">
            <span className="shrink-0 text-xs font-semibold text-[#101D49] pr-0.5">Nivel:</span>
            {(['Todos', 'Inicial', 'Primaria', 'Secundaria'] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setFiltroNivel(n)}
                className={`shrink-0 whitespace-nowrap min-h-[38px] sm:min-h-[32px] rounded-lg px-3.5 sm:px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  filtroNivel === n
                    ? n === 'Inicial'
                      ? 'bg-[#E58A43] text-white'
                      : n === 'Secundaria'
                        ? 'bg-[#7654C8] text-white'
                        : n === 'Primaria'
                          ? 'bg-[#2457C5] text-white'
                          : 'bg-[#2457E8] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </section>

        {feedbackEliminacion && (
          <div
            role={feedbackEliminacion.tipo === 'error' ? 'alert' : 'status'}
            className={`shrink-0 flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              feedbackEliminacion.tipo === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {feedbackEliminacion.tipo === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              )}
              <span className="break-words">{feedbackEliminacion.mensaje}</span>
            </span>
            <button
              type="button"
              onClick={() => setFeedbackEliminacion(null)}
              className="p-1 rounded hover:bg-black/5 cursor-pointer shrink-0"
              aria-label="Cerrar aviso de eliminación"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-2 shrink-0">
          <div className="min-w-0 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:px-3.5 sm:py-2.5 shadow-sm flex flex-col justify-between gap-1.5">
            <div className="flex items-start justify-between gap-2 text-[#64748B] text-[11px] font-medium leading-tight">
              <span className="min-w-0">Proyectos guardados</span>
              <FolderOpen className="w-4 h-4 shrink-0 text-[#2457E8]" />
            </div>
            <p className="text-xl font-bold tabular-nums text-[#101D49] leading-none">{historial.length}</p>
          </div>
          <div className="min-w-0 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:px-3.5 sm:py-2.5 shadow-sm flex flex-col justify-between gap-1.5">
            <div className="flex items-start justify-between gap-2 text-[#64748B] text-[11px] font-medium leading-tight">
              <span className="min-w-0">PCA creadas</span>
              <CalendarDays className="w-4 h-4 shrink-0 text-[#2457E8]" />
            </div>
            <p className="text-xl font-bold tabular-nums text-[#101D49] leading-none">{totalesDocumentos.pca}</p>
          </div>
          <div className="min-w-0 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:px-3.5 sm:py-2.5 shadow-sm flex flex-col justify-between gap-1.5">
            <div className="flex items-start justify-between gap-2 text-[#64748B] text-[11px] font-medium leading-tight">
              <span className="min-w-0">Unidades creadas</span>
              <BookOpen className="w-4 h-4 shrink-0 text-[#2457E8]" />
            </div>
            <p className="text-xl font-bold tabular-nums text-[#101D49] leading-none">{totalesDocumentos.unidades}</p>
          </div>
          <div className="min-w-0 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:px-3.5 sm:py-2.5 shadow-sm flex flex-col justify-between gap-1.5">
            <div className="flex items-start justify-between gap-2 text-[#64748B] text-[11px] font-medium leading-tight">
              <span className="min-w-0">Sesiones creadas</span>
              <FileText className="w-4 h-4 shrink-0 text-[#2457E8]" />
            </div>
            <p className="text-xl font-bold tabular-nums text-[#101D49] leading-none">{totalesDocumentos.sesiones}</p>
          </div>
          <div className="min-w-0 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:px-3.5 sm:py-2.5 shadow-sm flex flex-col justify-between gap-1.5 col-span-2 sm:col-span-1">
            <div className="flex items-start justify-between gap-2 text-[#64748B] text-[11px] font-medium leading-tight">
              <span className="min-w-0">Contexto (Cuna)</span>
              <FileText className="w-4 h-4 shrink-0 text-[#C45B20]" />
            </div>
            <p className="text-xl font-bold tabular-nums text-[#101D49] leading-none">{totalesDocumentos.contexto}</p>
          </div>
        </section>

        <section className="flex-1 min-w-0 rounded-xl border border-[#E5EAF3] bg-white p-3 shadow-sm flex flex-col gap-3 lg:min-h-0 lg:overflow-hidden">
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between shrink-0">
            <div className="relative w-full lg:max-w-lg">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
              <input
                value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)}
                placeholder="Buscar por proyecto, grado o área..."
                className="w-full min-h-[42px] sm:min-h-9 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] pl-9 pr-3 text-sm text-[#101D49] placeholder:text-[#94A3B8] outline-none transition focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/10"
                aria-label="Buscar planificaciones"
              />
            </div>
          </div>

          {proyectos.length === 0 ? (
            <div className="min-h-[210px] sm:min-h-[240px] lg:flex-1 lg:min-h-0 rounded-xl border border-dashed border-[#D7DFEC] bg-[#FAFBFE] px-5 py-7 sm:py-8 text-center flex flex-col items-center justify-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#2457E8]/8 text-[#2457E8]">
                <FolderOpen className="w-6 h-6" />
              </div>
              <h2 className="mt-3 text-sm sm:text-base font-bold text-[#101D49]">
                {historial.length === 0 ? 'Aún no tienes planificaciones' : 'No encontramos resultados'}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-xs sm:text-sm leading-relaxed text-[#64748B]">
                {historial.length === 0
                  ? 'Crea tu primer proyecto curricular. Se guardará en tu cuenta para que puedas continuarlo desde cualquier dispositivo.'
                  : 'Prueba con otro término para encontrar tus proyectos.'}
              </p>
              {historial.length === 0 && (
                <button
                  type="button"
                  onClick={onNuevaPlanificacion}
                  className="mt-4 inline-flex min-h-[42px] w-full max-w-[260px] sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" /> Crear planificación
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 lg:overflow-y-auto lg:min-h-0 lg:pr-1 content-start">
              {proyectos.map((item) => (
                <article
                  key={item.proyecto.id}
                  className="group w-full min-w-0 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:p-4 transition hover:border-[#2457E8]/35 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${estilosNivel[obtenerNivelProyecto(item)]}`}>
                          {obtenerNivelProyecto(item)}
                        </span>
                        {(() => {
                          const cicloIni = obtenerCicloInicialProyecto(item);
                          if (!cicloIni) return null;
                          return (
                            <span
                              className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide border ${
                                cicloIni === 'I'
                                  ? 'bg-[#FFF7ED] text-[#B45309] border-[#FED7AA]'
                                  : 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                              }`}
                            >
                              {cicloIni === 'I' ? 'Ciclo I · Cuna' : 'Ciclo II · Jardín'}
                            </span>
                          );
                        })()}
                        <span className="text-[11px] text-[#64748B]">
                          {item.proyecto.parametrosBase.grado} · {item.proyecto.parametrosBase.area}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold leading-snug text-[#101D49] break-words">
                        {item.proyecto.tituloSidebar || 'Proyecto curricular sin título'}
                      </h3>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#64748B]">
                    {item.ultimaActualizacion && !Number.isNaN(new Date(item.ultimaActualizacion).getTime()) && <span className="inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5 shrink-0" /> Actualizado {formatearFecha(item.ultimaActualizacion)}</span>}
                    <span>{item.cantidadUnidades} unidades</span>
                    <span>{item.cantidadSesiones} sesiones</span>
                  </div>
                  <div className="mt-3 border-t border-[#EEF1F6] pt-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">Documentos del proyecto</span>
                    </div>
                    {item.arbol.pcaPrincipal || item.arbol.unidades.length > 0 ? (
                      <div className="space-y-2">
                        {item.arbol.pcaPrincipal && (() => {
                          const pcaDoc = item.arbol.pcaPrincipal!.documento;
                          const tituloPCA = pcaDoc.tituloDocumento || 'Planificación Curricular Anual';
                          const confirmandoPCA =
                            confirmacionEliminar?.proyectoId === item.proyecto.id &&
                            confirmacionEliminar?.documentoId === pcaDoc.id;
                          const tieneHijos = item.arbol.unidades.length > 0 || item.cantidadSesiones > 0;
                          return (
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-1.5 rounded-lg border border-[#EEF1F6] hover:border-[#2457E8]/40 hover:bg-[#F8FAFF] transition pr-1.5">
                                <button type="button" onClick={() => onAbrirDocumento?.(item.proyecto.id, pcaDoc.id)} className="min-w-0 flex-1 min-h-[42px] flex items-center justify-between gap-3 px-3 py-2 text-left cursor-pointer">
                                  <span className="min-w-0 flex items-center gap-2"><FileText className="w-4 h-4 shrink-0 text-[#2457E8]"/><span className="min-w-0"><span className="block truncate text-xs font-semibold text-[#101D49]">Planificación Curricular Anual</span><span className="block truncate text-[10px] text-[#64748B]">{obtenerCicloInicialProyecto(item) === 'II' ? 'PCA · Inicial Ciclo II (Jardín)' : 'PCA · Matriz maestra'}</span></span></span>
                                  <span className="shrink-0 text-[11px] font-semibold text-[#2457E8]">Ver / Editar →</span>
                                </button>
                                {onEliminarDocumento && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFeedbackEliminacion(null);
                                      setConfirmacionEliminar({
                                        proyectoId: item.proyecto.id,
                                        documentoId: pcaDoc.id,
                                        titulo: tituloPCA,
                                        esPCAconHijos: tieneHijos,
                                      });
                                    }}
                                    disabled={Boolean(eliminandoDocId)}
                                    title="Eliminar PCA"
                                    aria-label={`Eliminar ${tituloPCA}`}
                                    className="shrink-0 p-2 rounded-lg text-[#94A3B8] hover:text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-40"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                              {confirmandoPCA && (
                                <div role="alertdialog" aria-label="Confirmar eliminación" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-red-900">
                                  <span className="leading-snug">
                                    ¿Eliminar <strong>{tituloPCA}</strong>?
                                    {tieneHijos && (
                                      <span className="block text-[11px] text-red-700 mt-0.5">
                                        Solo se eliminará esta PCA; las unidades y sesiones asociadas se conservarán.
                                      </span>
                                    )}
                                  </span>
                                  <span className="flex items-center gap-2 shrink-0">
                                    <button type="button" disabled={Boolean(eliminandoDocId)} onClick={() => setConfirmacionEliminar(null)} className="px-2.5 py-1 rounded-md border border-red-200 bg-white text-[11px] font-semibold text-[#475569] hover:bg-slate-50 cursor-pointer disabled:opacity-50">Cancelar</button>
                                    <button type="button" disabled={Boolean(eliminandoDocId)} onClick={() => void ejecutarEliminacionDocumento()} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-60">
                                      {eliminandoDocId === pcaDoc.id && <Loader2 className="w-3 h-3 animate-spin" />}
                                      Eliminar
                                    </button>
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {item.arbol.unidades.map((unidad) => {
                          const confirmandoUnidad =
                            confirmacionEliminar?.proyectoId === item.proyecto.id &&
                            confirmacionEliminar?.documentoId === unidad.documento.id;
                          const tituloUnidad = unidad.documento.tituloDocumento || unidad.etiqueta;
                          return (
                          <div key={unidad.documento.id} className="ml-2 sm:ml-3 border-l-2 border-[#DCE5F5] pl-2.5 sm:pl-3 space-y-1.5">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1 rounded-lg hover:bg-[#F8FAFF] pr-1">
                                <button type="button" onClick={() => onAbrirDocumento?.(item.proyecto.id, unidad.documento.id)} className="min-w-0 flex-1 min-h-[38px] flex items-center justify-between gap-2 px-2.5 py-2 text-left cursor-pointer">
                                  <span className="min-w-0 flex items-center gap-2"><BookOpen className="w-3.5 h-3.5 shrink-0 text-[#00A9CF]"/><span className="truncate text-[11px] font-semibold text-[#101D49]">{item.arbol.pcaPrincipal ? unidad.etiqueta : tituloUnidad}</span>{!item.arbol.pcaPrincipal && <span className="hidden sm:inline shrink-0 rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#64748B]">Independiente</span>}</span><span className="shrink-0 text-[10px] font-medium text-[#2457E8]">Ver</span>
                                </button>
                                {onEliminarDocumento && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFeedbackEliminacion(null);
                                      setConfirmacionEliminar({
                                        proyectoId: item.proyecto.id,
                                        documentoId: unidad.documento.id,
                                        titulo: tituloUnidad,
                                      });
                                    }}
                                    disabled={Boolean(eliminandoDocId)}
                                    title="Eliminar unidad"
                                    aria-label={`Eliminar ${tituloUnidad}`}
                                    className="shrink-0 p-1.5 rounded-md text-[#94A3B8] hover:text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-40"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                              {confirmandoUnidad && (
                                <div role="alertdialog" aria-label="Confirmar eliminación" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-red-900">
                                  <span>¿Eliminar <strong>{tituloUnidad}</strong>? Solo se borrará esta unidad.</span>
                                  <span className="flex items-center gap-1.5 shrink-0">
                                    <button type="button" disabled={Boolean(eliminandoDocId)} onClick={() => setConfirmacionEliminar(null)} className="px-2 py-1 rounded-md border border-red-200 bg-white font-semibold text-[#475569] hover:bg-slate-50 cursor-pointer disabled:opacity-50">Cancelar</button>
                                    <button type="button" disabled={Boolean(eliminandoDocId)} onClick={() => void ejecutarEliminacionDocumento()} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-red-600 font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-60">
                                      {eliminandoDocId === unidad.documento.id && <Loader2 className="w-3 h-3 animate-spin" />}
                                      Eliminar
                                    </button>
                                  </span>
                                </div>
                              )}
                              {(() => {
                                const sesionesExistentes = new Set(unidad.sesionesHijas.map((sesion) => sesion.sesionNumero));
                                const secuenciaPCA = item.arbol.pcaPrincipal?.documento.secuenciaDidactica;
                                const unidadesPCA = Array.isArray(secuenciaPCA) ? secuenciaPCA : [];
                                const unidadPCA = unidadesPCA.find((item, index) => {
                                  const numero = Number(String(item.numero || '').match(/\d+/)?.[0] || index + 1);
                                  return numero === unidad.unidadNumero;
                                });
                                const limiteSesiones = unidadPCA?.sesionesSugeridas?.length || 4;
                                let siguienteSesion = 1;
                                while (sesionesExistentes.has(siguienteSesion) && siguienteSesion <= limiteSesiones) siguienteSesion += 1;
                                return siguienteSesion <= limiteSesiones ? (
                                  <button
                                    type="button"
                                    onClick={() => onGenerarSesion(item.proyecto.id, unidad.unidadNumero, siguienteSesion)}
                                    className="ml-6 sm:ml-7 min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-[#DCE5F5] px-2.5 py-1.5 text-[11px] font-semibold text-[#2457E8] hover:bg-[#F4F7FF] cursor-pointer"
                                    title={`Generar Sesión ${siguienteSesion}`}
                                  >
                                    <Plus className="h-3 w-3 shrink-0" /> Generar sesión {siguienteSesion}
                                  </button>
                                ) : <span className="ml-6 sm:ml-7 block text-[10px] text-emerald-700">Sesiones previstas completadas</span>;
                              })()}
                            </div>
                            {unidad.sesionesHijas.map((sesion) => {
                              const confirmandoSesion =
                                confirmacionEliminar?.proyectoId === item.proyecto.id &&
                                confirmacionEliminar?.documentoId === sesion.documento.id;
                              const tituloSesion = sesion.documento.tituloDocumento || sesion.etiqueta;
                              return (
                                <div key={sesion.documento.id} className="ml-4 sm:ml-5 space-y-1">
                                  <div className="flex items-center gap-1 rounded-lg hover:bg-[#F8FAFF] pr-1">
                                    <button type="button" onClick={() => onAbrirDocumento?.(item.proyecto.id, sesion.documento.id)} className="min-w-0 flex-1 min-h-[34px] flex items-center justify-between gap-2 px-2.5 py-1.5 text-left cursor-pointer">
                                      <span className="min-w-0 flex items-center gap-2"><FileText className="w-3 h-3 shrink-0 text-[#64748B]"/><span className="truncate text-[11px] text-[#64748B]">{sesion.etiqueta}</span></span><span className="shrink-0 text-[10px] font-medium text-[#2457E8]">Abrir</span>
                                    </button>
                                    {onEliminarDocumento && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setFeedbackEliminacion(null);
                                          setConfirmacionEliminar({
                                            proyectoId: item.proyecto.id,
                                            documentoId: sesion.documento.id,
                                            titulo: tituloSesion,
                                          });
                                        }}
                                        disabled={Boolean(eliminandoDocId)}
                                        title="Eliminar sesión"
                                        aria-label={`Eliminar ${tituloSesion}`}
                                        className="shrink-0 p-1.5 rounded-md text-[#94A3B8] hover:text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-40"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  {confirmandoSesion && (
                                    <div role="alertdialog" aria-label="Confirmar eliminación" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-red-900">
                                      <span>¿Eliminar <strong>{tituloSesion}</strong>?</span>
                                      <span className="flex items-center gap-1.5 shrink-0">
                                        <button type="button" disabled={Boolean(eliminandoDocId)} onClick={() => setConfirmacionEliminar(null)} className="px-2 py-1 rounded-md border border-red-200 bg-white font-semibold text-[#475569] hover:bg-slate-50 cursor-pointer disabled:opacity-50">Cancelar</button>
                                        <button type="button" disabled={Boolean(eliminandoDocId)} onClick={() => void ejecutarEliminacionDocumento()} className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-red-600 font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-60">
                                          {eliminandoDocId === sesion.documento.id && <Loader2 className="w-3 h-3 animate-spin" />}
                                          Eliminar
                                        </button>
                                      </span>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                          );
                        })}
                        {item.arbol.pcaPrincipal && item.siguienteUnidad !== null && (
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onGenerarUnidad(item.proyecto.id, item.siguienteUnidad!)}
                              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-[#2457E8] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5 shrink-0" /> Generar Unidad {item.siguienteUnidad}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : item.documentos.length > 0 ? (
                      <div className="space-y-1.5">
                        {item.documentos.map((documento) => {
                          const esContexto = documento.tipoDocumento === 'PLANIFICACION_CONTEXTO';
                          const tipo = esContexto
                            ? 'Planificación de Contexto · Ciclo I (Cuna)'
                            : documento.tipoDocumento === 'UNIDAD'
                              ? 'Unidad Didáctica'
                              : documento.tipoDocumento === 'SESION'
                                ? 'Sesión de Aprendizaje'
                                : 'Planificación Curricular Anual';
                          const tituloDoc = documento.tituloDocumento || tipo;
                          const confirmandoDoc =
                            confirmacionEliminar?.proyectoId === item.proyecto.id &&
                            confirmacionEliminar?.documentoId === documento.id;
                          return (
                            <div key={documento.id} className="space-y-1.5">
                              <div className="flex items-center gap-1.5 rounded-lg border border-[#EEF1F6] hover:border-[#2457E8]/40 hover:bg-[#F8FAFF] transition pr-1.5">
                                <button
                                  type="button"
                                  onClick={() => onAbrirDocumento?.(item.proyecto.id, documento.id)}
                                  className="min-w-0 flex-1 min-h-[42px] flex items-center justify-between gap-3 px-3 py-2 text-left cursor-pointer"
                                >
                                  <span className="min-w-0 flex items-center gap-2">
                                    {esContexto ? (
                                      <FileText className="w-4 h-4 shrink-0 text-[#C45B20]" />
                                    ) : documento.tipoDocumento === 'UNIDAD' ? (
                                      <BookOpen className="w-4 h-4 shrink-0 text-[#00A9CF]" />
                                    ) : (
                                      <FileText className="w-4 h-4 shrink-0 text-[#2457E8]" />
                                    )}
                                    <span className="min-w-0">
                                      <span className="block truncate text-xs font-semibold text-[#101D49]">{tituloDoc}</span>
                                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#64748B]">
                                        <span>{tipo}</span>
                                        <span className={`rounded px-1.5 py-0.5 font-bold uppercase tracking-wide ${estilosNivel[obtenerNivel(documento.nivelEducativo || item.proyecto.parametrosBase.nivel)]}`}>{obtenerNivel(documento.nivelEducativo || item.proyecto.parametrosBase.nivel)}</span>
                                      </span>
                                    </span>
                                  </span>
                                  <span className="shrink-0 text-[11px] font-semibold text-[#2457E8]">Ver / Editar →</span>
                                </button>
                                {onEliminarDocumento && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setFeedbackEliminacion(null);
                                      setConfirmacionEliminar({
                                        proyectoId: item.proyecto.id,
                                        documentoId: documento.id,
                                        titulo: tituloDoc,
                                      });
                                    }}
                                    disabled={Boolean(eliminandoDocId)}
                                    title="Eliminar documento"
                                    aria-label={`Eliminar ${tituloDoc}`}
                                    className="shrink-0 p-2 rounded-lg text-[#94A3B8] hover:text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-40"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                              {confirmandoDoc && (
                                <div role="alertdialog" aria-label="Confirmar eliminación" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-red-900">
                                  <span>¿Eliminar <strong>{tituloDoc}</strong>? Esta acción no se puede deshacer.</span>
                                  <span className="flex items-center gap-2 shrink-0">
                                    <button type="button" disabled={Boolean(eliminandoDocId)} onClick={() => setConfirmacionEliminar(null)} className="px-2.5 py-1 rounded-md border border-red-200 bg-white text-[11px] font-semibold text-[#475569] hover:bg-slate-50 cursor-pointer disabled:opacity-50">Cancelar</button>
                                    <button type="button" disabled={Boolean(eliminandoDocId)} onClick={() => void ejecutarEliminacionDocumento()} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer disabled:opacity-60">
                                      {eliminandoDocId === documento.id && <Loader2 className="w-3 h-3 animate-spin" />}
                                      Eliminar
                                    </button>
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[#94A3B8]">Aún no hay documentos generados.</p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-auto shrink-0 border-t border-[#E5EAF3] pt-3 pb-1 px-1 flex flex-col items-center gap-1.5 text-center text-xs leading-normal text-[#64748B] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:text-left sm:text-[11px]">
          <button
            type="button"
            onClick={onSobreNexus}
            className="inline-flex min-h-[36px] sm:min-h-0 items-center font-semibold text-[#64748B] hover:text-[#101D49] cursor-pointer"
          >
            Sobre NEXUS
          </button>
          <span className="max-w-[300px] sm:max-w-none">
            ¿Tienes una sugerencia o encontraste un problema?
          </span>
          <button
            type="button"
            onClick={onEnviarRetroalimentacion}
            className="inline-flex min-h-[36px] sm:min-h-0 items-center gap-1.5 font-semibold text-[#2457E8] hover:text-[#5935D8] cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" />
            <span>Enviar retroalimentación</span>
          </button>
        </footer>
      </div>
    </main>
  );
}
