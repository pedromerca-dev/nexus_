'use client';

/**
 * @file src/app/planificador/components/SidebarArbolProyectos.tsx
 * @description Sidebar lateral con historial de "Proyectos PCA" ordenados en árbol desplegable (Tree View):
 * Proyecto PCA -> Unidad Didáctica 1..8 -> Sesión 1..N
 */

import React, { useState } from 'react';
import { fetchDocumentHistoryRemote, type RemoteDocumentHistoryEntry } from '../../../lib/persistence-client';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  MessageSquarePlus,
  PanelLeft,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
  ExternalLink,
  History,
  Loader2,
} from 'lucide-react';
import { DocumentoCurricularCNEB, ParametrosPlanificacionCNEB } from '../../../lib/prompts';
import { GOOGLE_FORMS_FEEDBACK_URL } from '../../../lib/feedback-config';
import { NexusLogo } from './NexusLogo';

export interface MensajeChatCNEB {
  id: string;
  rol: 'user' | 'assistant';
  contenidoTexto: string;
  fecha: string;
  documento?: DocumentoCurricularCNEB;
  parentDocumentoId?: string;
  etiquetaRama?: string;
  unidadNumero?: number;
  sesionNumero?: number;
}

export interface ConversacionPlanificacion {
  id: string;
  tituloSidebar: string; // Formato: "Proyecto PCA 5.º Primaria — Comunicación"
  fechaActualizacion: string;
  parametrosBase: ParametrosPlanificacionCNEB;
  mensajes: MensajeChatCNEB[];
  ultimoDocumento?: DocumentoCurricularCNEB;
}

export interface NodoRamaUnidad {
  mensajeId: string;
  unidadNumero: number;
  etiqueta: string;
  documento: DocumentoCurricularCNEB;
  sesionesHijas: {
    mensajeId: string;
    sesionNumero: number;
    etiqueta: string;
    documento: DocumentoCurricularCNEB;
  }[];
}

export interface ArbolProyectoCurricular {
  pcaPrincipal: {
    mensajeId: string;
    etiqueta: string;
    documento: DocumentoCurricularCNEB;
  } | null;
  unidades: NodoRamaUnidad[];
}

export function construirArbolDeRamas(
  proyecto: ConversacionPlanificacion
): ArbolProyectoCurricular {
  const mensajesConDoc = proyecto.mensajes.filter(
    (m): m is MensajeChatCNEB & { documento: DocumentoCurricularCNEB } =>
      m.rol === 'assistant' && Boolean(m.documento)
  );

  const pcaMsg = mensajesConDoc.find((m) => m.documento.tipoDocumento === 'PCA') || null;
  const unidadesMsgs = mensajesConDoc.filter((m) => m.documento.tipoDocumento === 'UNIDAD');
  const sesionesMsgs = mensajesConDoc.filter((m) => m.documento.tipoDocumento === 'SESION');

  const unidadesOrdenadas = [...unidadesMsgs].sort((a, b) => {
    const numA = a.unidadNumero ?? a.documento.unidadNumero ?? 99;
    const numB = b.unidadNumero ?? b.documento.unidadNumero ?? 99;
    return numA - numB;
  });

  const unidades: NodoRamaUnidad[] = unidadesOrdenadas.map((uMsg, idx) => {
    const uNum = uMsg.unidadNumero ?? uMsg.documento.unidadNumero ?? idx + 1;
    const etiqueta = uMsg.etiquetaRama || `Unidad Didáctica ${uNum}`;

    const sesionesDeEstaUnidad = sesionesMsgs
      .filter((sMsg) => {
        if (sMsg.parentDocumentoId === uMsg.documento.id) return true;
        const sUnidadNum = sMsg.unidadNumero ?? sMsg.documento.unidadNumero;
        return sUnidadNum === uNum;
      })
      .sort((a, b) => {
        const sA = a.sesionNumero ?? a.documento.sesionNumero ?? 99;
        const sB = b.sesionNumero ?? b.documento.sesionNumero ?? 99;
        return sA - sB;
      })
      .map((sMsg, sIdx) => {
        const sNum = sMsg.sesionNumero ?? sMsg.documento.sesionNumero ?? sIdx + 1;
        return {
          mensajeId: sMsg.id,
          sesionNumero: sNum,
          etiqueta: `Sesión ${sNum}`,
          documento: sMsg.documento,
        };
      });

    return {
      mensajeId: uMsg.id,
      unidadNumero: uNum,
      etiqueta,
      documento: uMsg.documento,
      sesionesHijas: sesionesDeEstaUnidad,
    };
  });

  return {
    pcaPrincipal: pcaMsg
      ? {
          mensajeId: pcaMsg.id,
          etiqueta: 'PCA Anual (Matriz Maestra)',
          documento: pcaMsg.documento,
        }
      : null,
    unidades,
  };
}

export interface SidebarArbolProyectosProps {
  abierto: boolean;
  abiertoMovil?: boolean;
  onCerrarMovil?: () => void;
  onToggleColapsarEscritorio?: () => void;
  workspaceId?: string;
  historial: ConversacionPlanificacion[];
  conversacionActivaId: string | null;
  proyectosExpandidos: Record<string, boolean>;
  documentoEnfocadoId: string | null;
  isGenerating?: boolean;
  onIntentoAccionDuranteCarga?: () => void;
  onNuevaPlanificacion: () => void;
  onSeleccionarProyecto: (proyectoId: string, docId?: string) => void;
  onToggleExpandirProyecto: (proyectoId: string, e: React.MouseEvent) => void;
  onNavegarARama: (proyectoId: string, documentoId: string) => void;
  onEliminarProyecto: (proyectoId: string, e: React.MouseEvent) => void;
  onExportarProyectoJson?: (proyecto: ConversacionPlanificacion, e?: React.MouseEvent) => void;
  onSolicitarImportarJson?: () => void;
  onLimpiarEspacioTrabajo?: () => void;
  onAbrirRetroalimentacion?: () => void;
}

export function SidebarArbolProyectos({
  abierto,
  abiertoMovil = false,
  onCerrarMovil,
  onToggleColapsarEscritorio,
  workspaceId,
  historial,
  conversacionActivaId,
  proyectosExpandidos,
  documentoEnfocadoId,
  isGenerating = false,
  onIntentoAccionDuranteCarga,
  onNuevaPlanificacion,
  onSeleccionarProyecto,
  onToggleExpandirProyecto,
  onNavegarARama,
  onEliminarProyecto,
  onExportarProyectoJson,
  onSolicitarImportarJson,
  onLimpiarEspacioTrabajo,
  onAbrirRetroalimentacion,
}: SidebarArbolProyectosProps) {
  const [confirmandoLimpiarEspacio, setConfirmandoLimpiarEspacio] = useState<boolean>(false);
  const [documentoHistorial, setDocumentoHistorial] = useState<{ id: string; titulo: string } | null>(null);
  const [historialDocumento, setHistorialDocumento] = useState<RemoteDocumentHistoryEntry[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null);

  const abrirHistorialDocumento = async (documentoId: string, titulo: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDocumentoHistorial({ id: documentoId, titulo });
    setHistorialDocumento([]);
    setErrorHistorial(null);
    setCargandoHistorial(true);
    try {
      const response = await fetchDocumentHistoryRemote(documentoId);
      setHistorialDocumento(response.history || []);
    } catch (error) {
      setErrorHistorial(error instanceof Error ? error.message : 'No se pudo cargar el historial.');
    } finally {
      setCargandoHistorial(false);
    }
  };


  const manejarClickProtegido = (accion: () => void, e?: React.MouseEvent) => {
    if (isGenerating) {
      if (e) e.stopPropagation();
      onIntentoAccionDuranteCarga?.();
      return;
    }
    accion();
  };

  const proyectoActivo =
    historial.find((p) => p.id === conversacionActivaId) || null;

  const idCortoWorkspace = workspaceId
    ? workspaceId.replace(/^ws_/, '').slice(0, 8)
    : 'local';

  return (
    <>
      {/* Fondo oscuro táctil en móviles cuando el cajón del árbol está abierto */}
      {abiertoMovil && (
        <div
          onClick={onCerrarMovil}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-slate-900/45 backdrop-blur-[1px] md:hidden"
        />
      )}

      <aside
        aria-label="Árbol de proyectos curriculares PCA"
        className={`fixed inset-y-0 left-0 z-40 w-[86vw] max-w-[300px] bg-white border-r border-[#E5EAF3] shadow-2xl transition-transform duration-200 flex flex-col shrink-0 overflow-hidden ${
          abiertoMovil ? 'translate-x-0' : '-translate-x-full'
        } md:static md:z-auto md:shadow-none md:translate-x-0 md:transition-all ${
          abierto ? 'md:w-[260px] lg:w-[275px] md:border-r md:border-[#E5EAF3]' : 'md:w-0 md:border-r-0'
        }`}
      >
        {/* Cabecera de Marca Oficial NEXUS (Visible en Escritorio) con botón para colapsar */}
        <div className="hidden md:flex items-center justify-between gap-2 px-3.5 py-3 border-b border-[#E5EAF3] bg-white shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <NexusLogo size="sm" conSubtitulo={true} onClick={onNuevaPlanificacion} />
          </div>
          {onToggleColapsarEscritorio && (
            <button
              type="button"
              onClick={onToggleColapsarEscritorio}
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#101D49] hover:bg-[#F6F8FC] transition-colors cursor-pointer shrink-0"
              title="Contraer barra lateral"
              aria-label="Contraer barra lateral"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Barra superior exclusiva para móvil para cerrar el árbol fácilmente */}
        <div className="flex md:hidden items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#E5EAF3] bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <NexusLogo size="sm" onClick={onNuevaPlanificacion} />
          </div>
          <button
            type="button"
            onClick={onCerrarMovil}
            className="min-h-[38px] px-2.5 py-1 rounded-lg bg-[#F6F8FC] hover:bg-[#E5EAF3] text-[#101D49] text-xs font-semibold flex items-center gap-1 cursor-pointer"
            aria-label="Cerrar árbol de proyectos"
          >
            <X className="w-3.5 h-3.5" />
            <span>Cerrar</span>
          </button>
        </div>

        {/* Controles del Espacio de Trabajo Local: Nuevo Proyecto, Importar .JSON, Exportar .JSON y Limpiar */}
        <div className="p-3.5 border-b border-[#E5EAF3] space-y-2 shrink-0 bg-[#F6F8FC]/50">
          <button
            type="button"
            aria-disabled={isGenerating}
            onClick={(e) =>
              manejarClickProtegido(() => {
                onNuevaPlanificacion();
                onCerrarMovil?.();
              }, e)
            }
            className={`w-full min-h-[42px] py-2.5 px-3.5 bg-gradient-to-r from-[#2457E8] to-[#101D49] hover:from-[#1b46bf] hover:to-[#0c1638] text-white text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-2 shadow-nexus-sm hover:shadow-nexus-md whitespace-nowrap ${
              isGenerating
                ? 'opacity-60 cursor-not-allowed'
                : 'cursor-pointer active:scale-[0.99]'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Nuevo Proyecto PCA</span>
          </button>

          {/* Acciones de respaldo y gestión del espacio de trabajo (.JSON / Limpiar) */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              aria-disabled={isGenerating}
              onClick={(e) =>
                manejarClickProtegido(() => {
                  onSolicitarImportarJson?.();
                  onCerrarMovil?.();
                }, e)
              }
              className={`min-h-[36px] py-1.5 px-2 bg-white border border-[#E5EAF3] hover:border-[#2457E8]/40 hover:bg-[#F6F8FC] text-[#101D49] text-[11px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                isGenerating ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
              }`}
              title="Importar un proyecto desde un archivo .json válido"
            >
              <Upload className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
              <span className="truncate">Importar</span>
            </button>

            <button
              type="button"
              aria-disabled={isGenerating || !proyectoActivo}
              disabled={!proyectoActivo}
              onClick={(e) =>
                proyectoActivo &&
                manejarClickProtegido(
                  () => onExportarProyectoJson?.(proyectoActivo, e),
                  e
                )
              }
              className={`min-h-[36px] py-1.5 px-2 bg-white border border-[#E5EAF3] hover:border-[#2457E8]/40 hover:bg-[#F6F8FC] text-[#101D49] text-[11px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                isGenerating || !proyectoActivo
                  ? 'opacity-50 cursor-not-allowed'
                  : 'cursor-pointer'
              }`}
              title="Exportar el proyecto actual como archivo .json"
            >
              <Download className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
              <span className="truncate">Exportar</span>
            </button>

            <button
              type="button"
              aria-disabled={isGenerating}
              onClick={(e) =>
                manejarClickProtegido(
                  () => setConfirmandoLimpiarEspacio((prev) => !prev),
                  e
                )
              }
              className={`min-h-[36px] py-1.5 px-2 bg-white border border-[#E5EAF3] hover:border-red-300 hover:bg-red-50/70 text-slate-700 hover:text-red-700 text-[11px] font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                isGenerating ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
              }`}
              title="Limpiar el espacio de trabajo local"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">Limpiar</span>
            </button>
          </div>

          {/* Confirmación en línea para limpiar el espacio de trabajo (sin usar window.confirm) */}
          {confirmandoLimpiarEspacio && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 space-y-2 text-[11px] text-red-950">
              <p className="font-medium leading-snug">
                ¿Limpiar este espacio de trabajo local? Se eliminarán los proyectos guardados en este navegador.
              </p>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmandoLimpiarEspacio(false)}
                  className="px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={(e) =>
                    manejarClickProtegido(() => {
                      setConfirmandoLimpiarEspacio(false);
                      onLimpiarEspacioTrabajo?.();
                      onCerrarMovil?.();
                    }, e)
                  }
                  className="px-2.5 py-1 rounded bg-red-700 hover:bg-red-800 text-white font-semibold cursor-pointer"
                >
                  Confirmar limpieza
                </button>
              </div>
            </div>
          )}

          {isGenerating && (
            <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium leading-tight">
              Generación en curso: cambio de ramas bloqueado temporalmente.
            </div>
          )}
        </div>

        {/* Historial de Proyectos PCA en Árbol Desplegable (Tree View) */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          <div className="px-2 py-1 flex items-center justify-between text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
            <span>Proyectos recientes ({historial.length})</span>
          </div>

          {historial.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500 bg-white/60 border border-dashed border-[#E5EAF3] rounded-xl space-y-1.5">
              <p className="font-semibold text-[#101D49]">
                Tu espacio de trabajo está vacío
              </p>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Crea un nuevo Proyecto PCA o importa un archivo <span className="font-mono">.json</span> para comenzar.
              </p>
            </div>
          ) : (
            historial.map((proyecto) => {
              const esProyectoActivo = proyecto.id === conversacionActivaId;
              const expandido = proyectosExpandidos[proyecto.id] ?? true;
              const arbol = construirArbolDeRamas(proyecto);
              const totalSesiones = arbol.unidades.reduce(
                (acc, u) => acc + u.sesionesHijas.length,
                0
              );

              return (
                <div
                  key={proyecto.id}
                  className={`rounded-xl border transition-all ${
                    esProyectoActivo
                      ? 'bg-white border-[#2457E8]/40 ring-1 ring-[#2457E8]/10 shadow-nexus-sm'
                      : 'bg-white/80 border-[#E5EAF3] hover:border-[#2457E8]/30 hover:bg-white'
                  } ${isGenerating ? 'opacity-75' : ''}`}
                >
                  {/* Nodo Raíz: Proyecto PCA */}
                  <div
                    onClick={(e) =>
                      manejarClickProtegido(
                        () => {
                          onSeleccionarProyecto(
                            proyecto.id,
                            arbol.pcaPrincipal?.documento.id
                          );
                          onCerrarMovil?.();
                        },
                        e
                      )
                    }
                    className={`group flex items-center justify-between gap-1.5 px-2.5 py-2.5 rounded-t-xl ${
                      isGenerating ? 'cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={(e) =>
                          manejarClickProtegido(
                            () => onToggleExpandirProyecto(proyecto.id, e),
                            e
                          )
                        }
                        className="p-1 rounded hover:bg-[#F6F8FC] text-slate-500 shrink-0"
                        title={expandido ? 'Contraer árbol' : 'Desplegar árbol'}
                      >
                        {expandido ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <FolderOpen
                        className={`w-4 h-4 shrink-0 ${
                          esProyectoActivo ? 'text-[#2457E8]' : 'text-slate-500'
                        }`}
                      />
                      <div className="truncate flex-1">
                        <span className={`block text-xs font-bold truncate ${
                          esProyectoActivo ? 'text-[#101D49]' : 'text-slate-800'
                        }`}>
                          {proyecto.tituloSidebar}
                        </span>
                        <span className="mt-0.5 inline-flex items-center gap-1.5 text-[10px] text-[#64748B]">
                          {(() => {
                            const nivelReal = arbol.pcaPrincipal?.documento.nivelEducativo
                              || arbol.unidades.find((u) => u.documento.nivelEducativo)?.documento.nivelEducativo
                              || proyecto.parametrosBase.nivel
                              || 'Primaria';
                            const estilo = nivelReal === 'Inicial'
                              ? 'bg-[#FFF1E8] text-[#C45B20]'
                              : nivelReal === 'Secundaria'
                                ? 'bg-[#F1EAFF] text-[#7042B8]'
                                : 'bg-[#EAF2FF] text-[#2457C5]';
                            return <span className={`rounded px-1.5 py-0.5 font-bold uppercase tracking-wide ${estilo}`}>{nivelReal}</span>;
                          })()}
                          <span>· PCA · {arbol.unidades.length} Unidad(es) · {totalSesiones} Sesión(es)</span>
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {onExportarProyectoJson && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            manejarClickProtegido(
                              () => onExportarProyectoJson(proyecto, e),
                              e
                            );
                          }}
                          className="opacity-70 group-hover:opacity-100 text-slate-400 hover:text-slate-800 p-1.5 rounded transition-opacity"
                          title="Exportar proyecto como archivo .json"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) =>
                          manejarClickProtegido(
                            () => onEliminarProyecto(proyecto.id, e),
                            e
                          )
                        }
                        className="opacity-70 group-hover:opacity-100 text-slate-400 hover:text-red-600 p-1.5 rounded transition-opacity"
                        title="Eliminar proyecto PCA"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Árbol Desplegable de Ramas */}
                  {expandido && (
                    <div className="px-2.5 pb-2.5 pt-1.5 border-t border-slate-100 space-y-1 text-xs">
                      {/* Matriz Maestra PCA */}
                      {arbol.pcaPrincipal && (
                        <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-disabled={isGenerating}
                          onClick={(e) =>
                            manejarClickProtegido(
                              () => {
                                onNavegarARama(
                                  proyecto.id,
                                  arbol.pcaPrincipal!.documento.id
                                );
                                onCerrarMovil?.();
                              },
                              e
                            )
                          }
                          className={`w-full min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-left transition-colors ${
                            isGenerating ? 'cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            esProyectoActivo &&
                            documentoEnfocadoId === arbol.pcaPrincipal.documento.id
                              ? 'bg-[#2457E8]/10 text-[#2457E8] font-semibold border-l-2 border-[#2457E8]'
                              : 'text-slate-700 hover:bg-[#F6F8FC]'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0 text-[#2457E8]" />
                          <span className="truncate">{arbol.pcaPrincipal.etiqueta}</span>
                        </button>
                        <button type="button" title="Ver historial" aria-label={`Ver historial de ${arbol.pcaPrincipal.etiqueta}`} onClick={(e) => abrirHistorialDocumento(arbol.pcaPrincipal!.documento.id, arbol.pcaPrincipal!.etiqueta, e)} className="shrink-0 rounded-md p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-700" disabled={isGenerating}>
                          <History className="h-3.5 w-3.5" />
                        </button>
                        </div>
                      )}

                      {/* Ramas de Unidades Didácticas y Sub-ramas de Sesiones */}
                      {arbol.unidades.map((unidad, uIdx) => {
                        const esUltimaUnidad = uIdx === arbol.unidades.length - 1;
                        const conectorUnidad = esUltimaUnidad ? '└──' : '├──';
                        const unidadActiva =
                          esProyectoActivo && documentoEnfocadoId === unidad.documento.id;

                        return (
                          <div key={unidad.documento.id} className="space-y-0.5">
                            <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-disabled={isGenerating}
                              onClick={(e) =>
                                manejarClickProtegido(
                                  () => {
                                    onNavegarARama(proyecto.id, unidad.documento.id);
                                    onCerrarMovil?.();
                                  },
                                  e
                                )
                              }
                              className={`w-full min-h-[36px] flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-left transition-colors ${
                                isGenerating ? 'cursor-not-allowed' : 'cursor-pointer'
                              } ${
                                unidadActiva
                                  ? 'bg-[#2457E8]/10 text-[#2457E8] font-semibold border-l-2 border-[#2457E8]'
                                  : 'text-slate-800 hover:bg-[#F6F8FC]'
                              }`}
                            >
                              <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                {conectorUnidad}
                              </span>
                              <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-[#00A9CF]" />
                              <span className="truncate">{unidad.etiqueta}</span>
                            </button>
                            <button type="button" title="Ver historial" aria-label={`Ver historial de ${unidad.etiqueta}`} onClick={(e) => abrirHistorialDocumento(unidad.documento.id, unidad.etiqueta, e)} className="shrink-0 rounded-md p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-700" disabled={isGenerating}>
                              <History className="h-3.5 w-3.5" />
                            </button>
                            </div>

                            {/* Sesiones Hijas de la Unidad */}
                            {unidad.sesionesHijas.length > 0 && (
                              <div className="pl-4 space-y-0.5">
                                {unidad.sesionesHijas.map((sesion, sIdx) => {
                                  const esUltimaSesion =
                                    sIdx === unidad.sesionesHijas.length - 1;
                                  const conectorSesion = esUltimaSesion ? '└──' : '├──';
                                  const sesionActiva =
                                    esProyectoActivo &&
                                    documentoEnfocadoId === sesion.documento.id;

                                  return (
                                    <div key={sesion.documento.id} className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      aria-disabled={isGenerating}
                                      onClick={(e) =>
                                        manejarClickProtegido(
                                          () => {
                                            onNavegarARama(
                                              proyecto.id,
                                              sesion.documento.id
                                            );
                                            onCerrarMovil?.();
                                          },
                                          e
                                        )
                                      }
                                      className={`w-full min-h-[34px] flex items-center gap-1.5 px-2 py-1.5 rounded-md text-left text-[11px] transition-colors ${
                                        isGenerating ? 'cursor-not-allowed' : 'cursor-pointer'
                                      } ${
                                        sesionActiva
                                          ? 'bg-[#101D49] text-white font-semibold shadow-xs'
                                          : 'text-slate-600 hover:bg-[#F6F8FC] hover:text-[#101D49]'
                                      }`}
                                    >
                                      <span className="font-mono text-[10px] opacity-60 shrink-0">
                                        {esUltimaUnidad ? '   ' : '│  '} {conectorSesion}
                                      </span>
                                      <BookOpen className="w-3 h-3 shrink-0 text-[#5935D8]" />
                                      <span className="truncate">{sesion.etiqueta}</span>
                                    </button>
                                    <button type="button" title="Ver historial" aria-label={`Ver historial de ${sesion.etiqueta}`} onClick={(e) => abrirHistorialDocumento(sesion.documento.id, sesion.etiqueta, e)} className="shrink-0 rounded-md p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-700" disabled={isGenerating}>
                                      <History className="h-3.5 w-3.5" />
                                    </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {documentoHistorial && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-labelledby="nexus-document-history-title" onClick={() => setDocumentoHistorial(null)}>
            <section className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden" onClick={(e) => e.stopPropagation()}>
              <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
                <div className="min-w-0">
                  <h2 id="nexus-document-history-title" className="text-sm font-bold text-slate-900">Historial del documento</h2>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{documentoHistorial.titulo}</p>
                </div>
                <button type="button" onClick={() => setDocumentoHistorial(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Cerrar historial"><X className="h-4 w-4" /></button>
              </header>
              <div className="max-h-[60vh] overflow-y-auto p-4">
                {cargandoHistorial ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Cargando historial...</div>
                ) : errorHistorial ? (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errorHistorial}</p>
                ) : historialDocumento.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">Todavía no hay actividad registrada para este documento.</p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {historialDocumento.map((item) => (
                      <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start gap-2">
                          <span className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${item.action === 'created' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>{item.action === 'created' ? 'Generado' : 'Modificado'}</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-slate-800">{item.summary || (item.action === 'created' ? 'Documento generado' : 'Documento modificado')}</p>
                            <p className="mt-1 text-[11px] text-slate-500">{item.createdAt ? new Date(item.createdAt).toLocaleString('es-PE') : 'Fecha no disponible'}</p>
                            {item.changedFields?.length > 0 && <p className="mt-1 text-[11px] text-slate-500">Campos: {item.changedFields.join(', ')}</p>}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <footer className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400">Historial informativo. No permite restaurar versiones anteriores.</footer>
            </section>
          </div>
        )}

        {/* Pie del sidebar con botón Enviar retroalimentación e identificador de espacio de trabajo */}
        <div className="p-3 border-t border-[#E5EAF3] space-y-2.5 text-[11px] text-[#64748B] shrink-0 bg-[#F6F8FC]">
          <a
            href={GOOGLE_FORMS_FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              onAbrirRetroalimentacion?.();
              onCerrarMovil?.();
            }}
            className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-[#E5EAF3] hover:border-[#2457E8]/40 text-[#101D49] text-xs font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-nexus-sm"
            title="Abrir formulario de retroalimentación en una nueva pestaña"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
            <span>Enviar retroalimentación</span>
            <ExternalLink className="w-3 h-3 text-[#64748B] shrink-0" />
          </a>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#101D49]">
                <HardDrive className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
                <span>Espacio local de navegador</span>
              </span>
              <span
                className="font-mono text-[10px] text-[#64748B]"
                title={workspaceId || 'Espacio de trabajo local'}
              >
                #{idCortoWorkspace}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-[#64748B]">
              <span>NEXUS · Planificador CNEB</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
