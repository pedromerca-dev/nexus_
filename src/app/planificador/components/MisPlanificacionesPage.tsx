'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  FileText,
  FolderOpen,
  MessageSquarePlus,
  Plus,
  Search,
} from 'lucide-react';
import {
  ConversacionPlanificacion,
  construirArbolDeRamas,
} from './SidebarArbolProyectos';

interface MisPlanificacionesPageProps {
  historial: ConversacionPlanificacion[];
  onAbrirDocumento?: (proyectoId: string, documentoId: string) => void;
  onGenerarUnidad: (proyectoId: string, unidadNumero: number) => void;
  onGenerarSesion: (proyectoId: string, unidadNumero: number, sesionNumero: number) => void;
  onNuevaPlanificacion: () => void;
  onEnviarRetroalimentacion: () => void;
  onSobreNexus: () => void;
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
  onGenerarUnidad,
  onGenerarSesion,
  onNuevaPlanificacion,
  onEnviarRetroalimentacion,
  onSobreNexus,
}: MisPlanificacionesPageProps) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroNivel, setFiltroNivel] = useState<'Todos' | 'Inicial' | 'Primaria' | 'Secundaria'>('Todos');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [ordenFecha, setOrdenFecha] = useState<'recientes' | 'antiguos'>('recientes');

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
        const fecha = new Date(item.ultimaActualizacion || '').getTime();
        if (fechaDesde && (!Number.isFinite(fecha) || fecha < new Date(`${fechaDesde}T00:00:00`).getTime())) return false;
        if (fechaHasta && (!Number.isFinite(fecha) || fecha > new Date(`${fechaHasta}T23:59:59`).getTime())) return false;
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
        return ordenFecha === 'recientes' ? fechaB - fechaA : fechaA - fechaB;
      });
  }, [historial, busqueda, filtroNivel, fechaDesde, fechaHasta, ordenFecha]);

  return (
    <main className="flex-1 min-h-0 overflow-hidden bg-[#F6F8FC]">
      <div className="max-w-6xl mx-auto w-full h-full min-h-0 px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3 flex flex-col gap-2.5 overflow-hidden">
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="space-y-1">
            <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[#101D49] leading-tight">
              Mis planificaciones
            </h1>
            <p className="text-[11px] sm:text-xs text-[#64748B] max-w-2xl">
              Organiza tus proyectos curriculares y continúa trabajando donde los dejaste.
            </p>
          </div>
          <button
            type="button"
            onClick={onNuevaPlanificacion}
            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2457E8] to-[#5935D8] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition hover:brightness-105 focus:outline-none focus:ring-2 focus:ring-[#2457E8]/30"
          >
            <Plus className="w-4 h-4" /> Nueva planificación
          </button>
        </section>

        <section className="flex flex-col gap-2 rounded-xl border border-[#E5EAF3] bg-white p-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold text-[#101D49]">Nivel:</span>{(['Todos','Inicial','Primaria','Secundaria'] as const).map((n) => <button key={n} type="button" onClick={() => setFiltroNivel(n)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${filtroNivel === n ? (n === 'Inicial' ? 'bg-[#E58A43] text-white' : n === 'Secundaria' ? 'bg-[#7654C8] text-white' : n === 'Primaria' ? 'bg-[#2457C5] text-white' : 'bg-[#2457E8] text-white') : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'}`}>{n}</button>)}</div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#101D49]">Fecha:</span>
            <label className="text-[11px] text-[#64748B]">Desde <input type="date" value={fechaDesde} onChange={(e) => setFechaDesde(e.target.value)} className="ml-1 rounded-lg border border-[#E5EAF3] px-2 py-1 text-xs text-[#334155]" /></label>
            <label className="text-[11px] text-[#64748B]">Hasta <input type="date" value={fechaHasta} onChange={(e) => setFechaHasta(e.target.value)} className="ml-1 rounded-lg border border-[#E5EAF3] px-2 py-1 text-xs text-[#334155]" /></label>
            <select value={ordenFecha} onChange={(e) => setOrdenFecha(e.target.value as 'recientes' | 'antiguos')} className="rounded-lg border border-[#E5EAF3] px-2 py-1 text-xs text-[#475569]"><option value="recientes">Más recientes</option><option value="antiguos">Más antiguos</option></select>
            {(fechaDesde || fechaHasta) && <button type="button" onClick={() => { setFechaDesde(''); setFechaHasta(''); }} className="text-xs font-semibold text-[#2457C5]">Limpiar fechas</button>}
          </div>
        </section>

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2 shrink-0">
          <div className="rounded-xl border border-[#E5EAF3] bg-white px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-sm">
            <div className="flex items-center justify-between text-[#64748B] text-[9px] sm:text-[11px] font-medium">
              Proyectos guardados <FolderOpen className="w-4 h-4 text-[#2457E8]" />
            </div>
            <p className="mt-0.5 text-lg sm:text-xl font-bold text-[#101D49]">{historial.length}</p>
          </div>
          <div className="rounded-xl border border-[#E5EAF3] bg-white px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-sm">
            <div className="flex items-center justify-between text-[#64748B] text-[9px] sm:text-[11px] font-medium">
              PCA creadas <CalendarDays className="w-4 h-4 text-[#2457E8]" />
            </div>
            <p className="mt-0.5 text-lg sm:text-xl font-bold text-[#101D49]">{totalesDocumentos.pca}</p>
          </div>
          <div className="rounded-xl border border-[#E5EAF3] bg-white px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-sm">
            <div className="flex items-center justify-between text-[#64748B] text-[9px] sm:text-[11px] font-medium">
              Unidades creadas <BookOpen className="w-4 h-4 text-[#2457E8]" />
            </div>
            <p className="mt-0.5 text-lg sm:text-xl font-bold text-[#101D49]">{totalesDocumentos.unidades}</p>
          </div>
          <div className="rounded-xl border border-[#E5EAF3] bg-white px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-sm">
            <div className="flex items-center justify-between text-[#64748B] text-[9px] sm:text-[11px] font-medium">
              Sesiones creadas <FileText className="w-4 h-4 text-[#2457E8]" />
            </div>
            <p className="mt-0.5 text-lg sm:text-xl font-bold text-[#101D49]">{totalesDocumentos.sesiones}</p>
          </div>
        </section>

        <section className="flex-1 min-h-0 rounded-xl border border-[#E5EAF3] bg-white p-2.5 sm:p-3 shadow-sm flex flex-col gap-2 overflow-hidden">
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between shrink-0">
            <div className="relative flex-1 max-w-lg">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
              <input
                value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)}
                placeholder="Buscar por proyecto, grado o área..."
                className="w-full min-h-9 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] pl-9 pr-3 text-sm text-[#101D49] outline-none transition focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/10"
                aria-label="Buscar planificaciones"
              />
            </div>

          </div>

          {proyectos.length === 0 ? (
            <div className="flex-1 min-h-0 rounded-xl border border-dashed border-[#D7DFEC] bg-[#FAFBFE] px-4 py-4 sm:py-5 text-center flex flex-col items-center justify-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-[#2457E8]/8 text-[#2457E8]">
                <FolderOpen className="w-6 h-6" />
              </div>
              <h2 className="mt-2.5 text-sm font-bold text-[#101D49]">
                {historial.length === 0 ? 'Aún no tienes planificaciones' : 'No encontramos resultados'}
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-[#64748B]">
                {historial.length === 0
                  ? 'Crea tu primer proyecto curricular. Se guardará en este espacio de trabajo para que puedas continuarlo después.'
                  : 'Prueba con otro término para encontrar tus proyectos.'}
              </p>
              {historial.length === 0 && (
                <button
                  type="button"
                  onClick={onNuevaPlanificacion}
                  className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  <Plus className="w-4 h-4" /> Crear planificación
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 overflow-y-auto min-h-0 pr-1 content-start">
              {proyectos.map((item) => (
                <article
                  key={item.proyecto.id}
                  className="group w-full rounded-xl border border-[#E5EAF3] bg-white p-3 sm:p-4 transition hover:border-[#2457E8]/35 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <span className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${estilosNivel[obtenerNivelProyecto(item)]}`}>
                          {obtenerNivelProyecto(item)}
                        </span>
                        <span className="text-[10px] text-[#64748B]">
                          {item.proyecto.parametrosBase.grado} · {item.proyecto.parametrosBase.area}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold leading-snug text-[#101D49]">
                        {item.proyecto.tituloSidebar || 'Proyecto curricular sin título'}
                      </h3>
                    </div>

                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[#64748B]">
                    {item.ultimaActualizacion && !Number.isNaN(new Date(item.ultimaActualizacion).getTime()) && <span className="inline-flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> Actualizado {formatearFecha(item.ultimaActualizacion)}</span>}
                    <span>{item.cantidadUnidades} unidades</span>
                    <span>{item.cantidadSesiones} sesiones</span>
                  </div>
                  <div className="mt-3 border-t border-[#EEF1F6] pt-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#64748B]">Documentos del proyecto</span>

                    </div>
                    {item.arbol.pcaPrincipal ? (
                      <div className="space-y-2">
                        <button type="button" onClick={() => onAbrirDocumento?.(item.proyecto.id, item.arbol.pcaPrincipal!.documento.id)} className="w-full flex items-center justify-between gap-3 rounded-lg border border-[#EEF1F6] px-3 py-2 text-left hover:border-[#2457E8]/40 hover:bg-[#F8FAFF] transition">
                          <span className="min-w-0 flex items-center gap-2"><FileText className="w-4 h-4 shrink-0 text-[#2457E8]"/><span className="min-w-0"><span className="block truncate text-xs font-semibold text-[#101D49]">Planificación Curricular Anual</span><span className="block truncate text-[10px] text-[#64748B]">PCA · Matriz maestra</span></span></span>
                          <span className="shrink-0 text-[10px] font-semibold text-[#2457E8]">Ver / Editar →</span>
                        </button>
                        {item.arbol.unidades.map((unidad) => (
                          <div key={unidad.documento.id} className="ml-3 border-l-2 border-[#DCE5F5] pl-3 space-y-1.5">
                            <div className="space-y-1">
                              <button type="button" onClick={() => onAbrirDocumento?.(item.proyecto.id, unidad.documento.id)} className="w-full min-w-0 flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-[#F8FAFF]">
                                <span className="min-w-0 flex items-center gap-2"><BookOpen className="w-3.5 h-3.5 shrink-0 text-[#00A9CF]"/><span className="truncate text-[11px] font-semibold text-[#101D49]">{unidad.etiqueta}</span></span><span className="shrink-0 text-[10px] text-[#2457E8]">Ver documento</span>
                              </button>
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
                                    className="ml-7 inline-flex items-center gap-1 rounded-lg border border-[#DCE5F5] px-2.5 py-1.5 text-[10px] font-semibold text-[#2457E8] hover:bg-[#F4F7FF]"
                                    title={`Generar Sesión ${siguienteSesion}`}
                                  >
                                    <Plus className="h-3 w-3" /> Generar sesión {siguienteSesion}
                                  </button>
                                ) : <span className="ml-7 block text-[10px] text-emerald-700">Sesiones previstas completadas</span>;
                              })()}
                            </div>
                            {unidad.sesionesHijas.map((sesion) => (
                              <button key={sesion.documento.id} type="button" onClick={() => onAbrirDocumento?.(item.proyecto.id, sesion.documento.id)} className="ml-5 w-[calc(100%-1.25rem)] flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[#F8FAFF]">
                                <span className="min-w-0 flex items-center gap-2"><FileText className="w-3 h-3 shrink-0 text-[#64748B]"/><span className="truncate text-[10px] text-[#64748B]">{sesion.etiqueta}</span></span><span className="shrink-0 text-[10px] text-[#2457E8]">Abrir</span>
                              </button>
                            ))}
                          </div>
                        ))}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {item.siguienteUnidad !== null && (
                            <button
                              type="button"
                              onClick={() => onGenerarUnidad(item.proyecto.id, item.siguienteUnidad!)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2457E8] px-3 py-2 text-[11px] font-semibold text-white hover:bg-[#1D4ED8]"
                            >
                              <Plus className="h-3.5 w-3.5" /> Generar Unidad {item.siguienteUnidad}
                            </button>
                          )}
                        </div>
                      </div>
                    ) : item.documentos.length > 0 ? (
                      <div className="space-y-1.5">
                        {item.documentos.map((documento) => {
                          const tipo = documento.tipoDocumento === 'UNIDAD'
                            ? 'Unidad Didáctica'
                            : documento.tipoDocumento === 'SESION'
                              ? 'Sesión de Aprendizaje'
                              : 'Planificación Curricular Anual';
                          return (
                            <button
                              key={documento.id}
                              type="button"
                              onClick={() => onAbrirDocumento?.(item.proyecto.id, documento.id)}
                              className="w-full flex items-center justify-between gap-3 rounded-lg border border-[#EEF1F6] px-3 py-2 text-left hover:border-[#2457E8]/40 hover:bg-[#F8FAFF] transition"
                            >
                              <span className="min-w-0 flex items-center gap-2">
                                {documento.tipoDocumento === 'UNIDAD' ? <BookOpen className="w-4 h-4 shrink-0 text-[#00A9CF]" /> : <FileText className="w-4 h-4 shrink-0 text-[#2457E8]" />}
                                <span className="min-w-0">
                                  <span className="block truncate text-xs font-semibold text-[#101D49]">{documento.tituloDocumento || tipo}</span>
                                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[#64748B]">
                                    <span>{tipo}</span>
                                    <span className={`rounded px-1.5 py-0.5 font-bold uppercase tracking-wide ${estilosNivel[obtenerNivel(documento.nivelEducativo || item.proyecto.parametrosBase.nivel)]}`}>{obtenerNivel(documento.nivelEducativo || item.proyecto.parametrosBase.nivel)}</span>
                                  </span>
                                </span>
                              </span>
                              <span className="shrink-0 text-[10px] font-semibold text-[#2457E8]">Ver / Editar →</span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#94A3B8]">Aún no hay documentos generados.</p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <footer className="flex items-center justify-between gap-2 px-1 text-[9px] sm:text-[10px] text-[#64748B] shrink-0 leading-none">
          <button type="button" onClick={onSobreNexus} className="font-semibold text-[#64748B] hover:text-[#101D49]">Sobre NEXUS</button>
          <span>¿Tienes una sugerencia o encontraste un problema?</span>
          <button
            type="button"
            onClick={onEnviarRetroalimentacion}
            className="inline-flex items-center gap-2 font-semibold text-[#2457E8] hover:text-[#5935D8]"
          >
            <MessageSquarePlus className="w-4 h-4" /> Enviar retroalimentación
          </button>
        </footer>
      </div>
    </main>
  );
}
