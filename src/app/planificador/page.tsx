'use client';

/**
 * @file src/app/planificador/page.tsx
 * @description Planificador Curricular CNEB — Educación Primaria (R.M. N.° 649-2016-MINEDU).
 * Experiencia conversacional natural estilo ChatGPT / Gemini con:
 * - Árbol de Proyectos PCA por ramas (PCA Matriz Maestra -> Unidades 1..8 -> Sesiones 1..N)
 * - Navegación libre desde cualquier rama del árbol con continuidad contextual (Unidad padre + Sesiones previas)
 * - Control de bloqueo de multitarea mientras `isGenerating` es true con Toast de aviso
 * - Pantalla de carga interactiva con recomendaciones CNEB rotando cada 5 segundos
 * - Tono conversacional directo, empático y natural orientado al docente
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Baby,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Layers,
  Lightbulb,
  Loader2,
  MessageSquarePlus,
  MoreVertical,
  PanelLeft,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  AREAS_CURRICULARES_CNEB,
  DocumentoCurricularCNEB,
  ESCENARIOS_PEDAGOGICOS_PERU,
  GRADOS_CNEB,
  ParametrosPlanificacionCNEB,
  NivelEducativoCNEB,
  SeleccionCurricularInicialCicloII,
  SeleccionCurricularPrimaria,
  SesionSugeridaItem,
} from '../../lib/prompts';
import {
  type ContextoHeredadoConfigurador,
  extraerAlineacionHeredadaInicial,
  extraerAlineacionHeredadaPrimaria,
  filtrarAdvertenciasParaDocente,
} from '../../lib/curriculum/herencia-curricular';
import {
  type SnapshotValidacionPCA,
  inferirCampoDesdeMensajeBackend,
  normalizarNombreCampoModal,
} from '../../lib/curriculum/validacion-campos-pca';
import {
  descargarDocumentoCurricularPDF,
  normalizarNombreArchivoPDF,
} from '../../lib/pdf-generator';
import {
  ContextoPreservacionDocumento,
  preservarEdicionesManuales,
  registrarEdicionesManuales,
} from '../../lib/document-preservation';
import {
  DOCUMENTO_EJEMPLO_INICIAL_CNEB,
  SESION_2_EJEMPLO_INICIAL_CNEB,
  SESION_EJEMPLO_INICIAL_CNEB,
  UNIDAD_2_EJEMPLO_INICIAL_CNEB,
  UNIDAD_EJEMPLO_INICIAL_CNEB,
} from '../../lib/cneb-initial-data';
import {
  PARAMETROS_INICIALES_POR_DEFECTO,
  descargarProyectoComoArchivoJSON,
  importarProyectoDesdeJson,
} from '../../lib/workspace-storage';
import {
  PersistenceApiError,
  type RemoteDocument,
  type SyncDocumentResult,
  buildWorkspaceRemoteState,
  deleteDocumentRemote,
  deleteProjectDocumentsRemote,
  extractProjectDocuments,
  fetchUserWorkspaceAndDocuments,
  inspectPendingLocalProjectsForUser,
  markLocalMigrationDismissedForUser,
  markProjectsMigratedForUser,
  normalizeLevel,
  rehydrateFromRemote,
  saveWorkspaceStateRemote,
  syncDocumentsBatchRemote,
  upsertDocumentRemote,
} from '../../lib/persistence-client';
import {
  EstadoRetroalimentacionObligatoria,
  cargarEstadoRetroalimentacionObligatoria,
  confirmarRetroalimentacionEnviada,
  estaGeneracionBloqueadaPorRetroalimentacion,
  registrarAperturaFormularioRetroalimentacion,
  registrarDocumentoCurricularGenerado,
} from '../../lib/feedback-config';
import {
  ConversacionPlanificacion,
  MensajeChatCNEB,
  construirArbolDeRamas,
} from './components/SidebarArbolProyectos';
import { TarjetaDocumentoRama } from './components/TarjetaDocumentoRama';
import {
  PanelDocumentoCurricular,
  type ResultadoGuardadoDocumento,
} from './components/PanelDocumentoCurricular';
import { ModalRetroalimentacionBeta } from './components/ModalRetroalimentacionBeta';
import { ModalRetroalimentacionObligatoria } from './components/ModalRetroalimentacionObligatoria';
import { ModalConfiguradorCurricular } from './components/ModalConfiguradorCurricular';
import { ModalPlanificacionContextoInicial } from './components/ModalPlanificacionContextoInicial';
import type { JardinPlanningInputV1 } from '../../lib/contracts/inicial/jardin-planning.types';
import type { SecundariaPlanningInputV1 } from '../../lib/contracts/secundaria/secundaria-planning.types';
import {
  getInicialAreaByIdOrName,
  getInicialCatalog,
  getInicialCatalogRefMeta,
  getInicialPerformanceAbsences,
  getInicialPerformancesByAge,
  normalizeInicialCycleIIAge,
} from '../../lib/catalogs/inicial/catalog.adapter';
import {
  getSecundariaAreaByIdOrName,
  getSecundariaCatalogRefMeta,
  getSecundariaCompetenciesByArea,
  getSecundariaCycleForGrade,
  getSecundariaPerformancesByGrade,
  normalizeSecundariaGradeLabel,
  normalizeSecundariaGradeNumber,
} from '../../lib/catalogs/secundaria/catalog.adapter';
import { ModalSeleccionProyectoRama } from './components/ModalSeleccionProyectoRama';
import type { ContextPlanningInputInicialV1 } from '../../lib/contracts/inicial/context-planning.types';
import { NexusLogo } from './components/NexusLogo';
import { MisPlanificacionesPage } from './components/MisPlanificacionesPage';
import { HistorialDocumentosPage } from './components/HistorialDocumentosPage';
import { NavigationDrawer } from './components/NavigationDrawer';
import { useAuth, VISTA_PRINCIPAL_SESSION_KEY } from '../../auth/AuthGate';

const MENSAJE_BLOQUEO_MULTITAREA =
  'Hay una generación en curso. Por favor espera unos segundos a que finalice para cambiar de proyecto o sección.';

const MENSAJE_BLOQUEO_RETROALIMENTACION =
  'Has generado 3 documentos curriculares. Por favor envía tu retroalimentación y pulsa «Ya envié mi retroalimentación» para continuar generando.';

const MENSAJE_ALTA_DEMANDA_503 =
  'No se pudo completar la generación. Inténtalo nuevamente en unos momentos.';

const TIMEOUT_GENERACION_CLIENTE_MS = 120_000;

/**
 * Único punto de entrada del navegador para generar documentos.
 * El timeout cliente supera el presupuesto del router del servidor (105 s),
 * pero evita que cualquier flujo quede cargando indefinidamente.
 * Nunca expone proveedor/modelo ni errores internos al docente.
 */
async function fetchGeneracionDocumento(payload: unknown): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(
    () => controller.abort(),
    TIMEOUT_GENERACION_CLIENTE_MS
  );

  try {
    return await fetch('/api/generar-documento', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      cache: 'no-store',
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch (error) {
    if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
      throw new Error(
        'La generación está tardando más de lo esperado. Inténtalo nuevamente.'
      );
    }
    throw new Error(
      'No pudimos conectar con el servicio de generación. Inténtalo nuevamente.'
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}

/**
 * Recomendaciones pedagógicas dinámicas que rotan cada 5 segundos durante la carga (loading)
 */
const RECOMENDACIONES_CNEB_CARGA: string[] = [
  'Tip CNEB: Asegúrate de que las evidencias de aprendizaje respondan a los criterios definidos.',
  'Sugerencia: Para este ciclo se recomienda priorizar el uso de material concreto.',
  'Tip CNEB: Comunica el propósito de la sesión y los criterios de evaluación en un lenguaje claro y cercano para los niños y niñas al inicio de la clase.',
  'Sugerencia: En la retroalimentación por descubrimiento (R.V.M. N.° 094-2020-MINEDU), formula preguntas reflexivas para que el estudiante identifique por sí mismo cómo mejorar su trabajo.',
  'Tip CNEB: Toda Situación Significativa en Primaria parte de un contexto real o cercano a los estudiantes e incluye un reto abierto formulado como pregunta.',
  'Sugerencia: Articula secuencialmente los procesos didácticos del área durante el Inicio, Desarrollo y Cierre junto con los acuerdos de convivencia del aula.',
];

const PARAMETROS_POR_DEFECTO: ParametrosPlanificacionCNEB =
  ESCENARIOS_PEDAGOGICOS_PERU[0]?.datos || {
    tipoDocumento: 'PCA',
    nivel: 'Primaria',
    grado: '5.° de Primaria',
    area: 'Comunicación',
    periodo: 'Año Lectivo 2026 (I al IV Bimestre — 8 Unidades Didácticas)',
    diagnostico:
      'De acuerdo con las actas del SIAGIE y la Evaluación Diagnóstica de Entrada, el 70% de los niños y niñas de 5.° grado localiza información explícita en textos narrativos, pero solo el 36% logra realizar inferencias de causa-efecto y reflexionar críticamente sobre textos expositivos y argumentativos discontinuos.',
    contexto:
      'Estudiantes de 10 a 11 años de la I.E. N.° 1145 República de Colombia en San Juan de Lurigancho (Lima). En los patios escolares y alrededores se observa acumulación de residuos plásticos tras el recreo.',
    institucion: 'I.E. N.° 1145 República de Colombia',
    dre: 'DRE Lima Metropolitana',
    ugel: 'UGEL 05 San Juan de Lurigancho',
    docente: 'Lic. María Elena Paredes Rengifo',
    director: 'Dr. Jorge Luis Mendoza Castro',
  };

function formatearGradoCorto(grado: string, nivelActual?: NivelEducativoCNEB): string {
  if (nivelActual === 'Inicial') return grado || 'Ciclo I (Cuna)';
  if (nivelActual === 'Secundaria') {
    const num = grado.match(/\d+/)?.[0] || '1';
    return `${num}.º Secundaria`;
  }
  const num = grado.match(/\d+/)?.[0] || '5';
  return `${num}.º Primaria`;
}

function construirTituloProyectoPCA(grado: string, area: string): string {
  return `Proyecto PCA ${formatearGradoCorto(grado)} — ${area}`;
}

function construirConversacionEjemploPorDefecto(): ConversacionPlanificacion {
  return {
    id: 'proyecto-pca-5to-comunicacion-2026',
    tituloSidebar: construirTituloProyectoPCA(
      PARAMETROS_POR_DEFECTO.grado,
      PARAMETROS_POR_DEFECTO.area
    ),
    fechaActualizacion: 'Hoy, 08:38 AM',
    parametrosBase: PARAMETROS_POR_DEFECTO,
    mensajes: [
      {
        id: 'msg-user-init-1',
        rol: 'user',
        contenidoTexto: `Generar Matriz Maestra de Planificación Curricular Anual (PCA) para ${PARAMETROS_POR_DEFECTO.grado} en el área de ${PARAMETROS_POR_DEFECTO.area}.`,
        fecha: 'Hoy, 08:30 AM',
      },
      {
        id: 'msg-assistant-pca-1',
        rol: 'assistant',
        contenidoTexto:
          'Aquí tienes la Matriz Maestra de tu Planificación Curricular Anual (PCA) de Comunicación para 5.° de Primaria, organizada en 8 Unidades Didácticas con sus Sesiones Sugeridas listas para trabajar en el aula.',
        fecha: 'Hoy, 08:31 AM',
        documento: DOCUMENTO_EJEMPLO_INICIAL_CNEB,
        etiquetaRama: 'Planificación anual (PCA)',
      },
      {
        id: 'msg-assistant-unidad-1',
        rol: 'assistant',
        contenidoTexto:
          'Aquí tienes la Unidad Didáctica 1 articulada con el diagnóstico de tu aula y tu Matriz PCA. Incluye los propósitos de aprendizaje, criterios de evaluación y la secuencia ordenada de sesiones.',
        fecha: 'Hoy, 08:33 AM',
        documento: UNIDAD_EJEMPLO_INICIAL_CNEB,
        parentDocumentoId: DOCUMENTO_EJEMPLO_INICIAL_CNEB.id,
        etiquetaRama: 'Unidad Didáctica 1',
        unidadNumero: 1,
      },
      {
        id: 'msg-assistant-sesion-1-u1',
        rol: 'assistant',
        contenidoTexto:
          'Aquí tienes la Sesión de Aprendizaje 1 de la Unidad Didáctica 1, estructurada en sus momentos de Inicio, Desarrollo y Cierre con procesos didácticos y criterios de evaluación formativa.',
        fecha: 'Hoy, 08:35 AM',
        documento: SESION_EJEMPLO_INICIAL_CNEB,
        parentDocumentoId: UNIDAD_EJEMPLO_INICIAL_CNEB.id,
        etiquetaRama: 'Sesión 1',
        unidadNumero: 1,
        sesionNumero: 1,
      },
      {
        id: 'msg-assistant-sesion-2-u1',
        rol: 'assistant',
        contenidoTexto:
          'Aquí tienes la Sesión de Aprendizaje 2 de la Unidad Didáctica 1, dando continuidad directa a lo trabajado en la primera sesión para consolidar los aprendizajes del grupo.',
        fecha: 'Hoy, 08:36 AM',
        documento: SESION_2_EJEMPLO_INICIAL_CNEB,
        parentDocumentoId: UNIDAD_EJEMPLO_INICIAL_CNEB.id,
        etiquetaRama: 'Sesión 2',
        unidadNumero: 1,
        sesionNumero: 2,
      },
      {
        id: 'msg-assistant-unidad-2',
        rol: 'assistant',
        contenidoTexto:
          'Aquí tienes la Unidad Didáctica 2 vinculada a tu Matriz Maestra PCA. Puedes continuar generando su Sesión 1 cuando lo necesites.',
        fecha: 'Hoy, 08:38 AM',
        documento: UNIDAD_2_EJEMPLO_INICIAL_CNEB,
        parentDocumentoId: DOCUMENTO_EJEMPLO_INICIAL_CNEB.id,
        etiquetaRama: 'Unidad Didáctica 2',
        unidadNumero: 2,
      },
    ],
    ultimoDocumento: SESION_2_EJEMPLO_INICIAL_CNEB,
  };
}

export default function PlanificadorCurricularPage() {
  const { user, openProfileSettings } = useAuth();
  const userId = user?.id || '';
  const defaultWorkspaceId = userId
    ? `ws_u_${userId.replace(/[^a-zA-Z0-9_-]/g, '')}`
    : 'ws_guest';

  // Espacio de trabajo sincronizado con Neon PostgreSQL (sin mezclar datos locales de otros usuarios)
  const [workspaceId, setWorkspaceId] = useState<string>(defaultWorkspaceId);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'loading' | 'saving' | 'synced' | 'error' | 'conflict'>('loading');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingLocalMigration, setPendingLocalMigration] = useState<{
    projects: ConversacionPlanificacion[];
    totalDocuments: number;
  } | null>(null);
  const [isMigratingLocal, setIsMigratingLocal] = useState<boolean>(false);
  const [pendingConflicts, setPendingConflicts] = useState<Array<{
    clientDocumentId: string;
    projectId: string;
    title: string;
    localDoc: DocumentoCurricularCNEB;
    remoteDoc: RemoteDocument;
    project: ConversacionPlanificacion;
  }>>([]);

  // 1. Estado del Sidebar (Escritorio vs Cajón Móvil), Beta y Retroalimentación
  const [sidebarAbierto, setSidebarAbierto] = useState<boolean>(false);
  const [sidebarMovilAbierto, setSidebarMovilAbierto] = useState<boolean>(false);
  const [vistaPrincipal, setVistaPrincipal] = useState<'planificador' | 'mis-planificaciones' | 'historial-documentos'>(
    () => {
      if (typeof window === 'undefined') return 'planificador';
      try {
        const saved = window.sessionStorage.getItem(VISTA_PRINCIPAL_SESSION_KEY);
        return saved === 'mis-planificaciones' || saved === 'historial-documentos' ? saved : 'planificador';
      } catch {
        return 'planificador';
      }
    }
  );
  useEffect(() => {
    try {
      window.sessionStorage.setItem(VISTA_PRINCIPAL_SESSION_KEY, vistaPrincipal);
    } catch {
      // Ignorar si sessionStorage no está disponible.
    }
  }, [vistaPrincipal]);
  const [accionPendienteDesdePlanificaciones, setAccionPendienteDesdePlanificaciones] = useState<
    | { tipo: 'unidad'; proyectoId: string; unidadNumero: number }
    | { tipo: 'sesion'; proyectoId: string; unidadNumero: number; sesionNumero: number }
    | null
  >(null);
  const generacionRamaEnCursoRef = useRef<Set<string>>(new Set());
  const [sobreNexusAbierto, setSobreNexusAbierto] = useState(false);
  const [menuGeneralAbierto, setMenuGeneralAbierto] = useState(false);
  const [modalFeedbackAbierto, setModalFeedbackAbierto] = useState<boolean>(false);
  const [estadoFeedbackObligatorio, setEstadoFeedbackObligatorio] =
    useState<EstadoRetroalimentacionObligatoria>(() =>
      cargarEstadoRetroalimentacionObligatoria()
    );
  const bloqueoRetroalimentacionActivo = estaGeneracionBloqueadaPorRetroalimentacion(
    estadoFeedbackObligatorio
  );
  const [historial, setHistorial] = useState<ConversacionPlanificacion[]>([]);
  const [conversacionActivaId, setConversacionActivaId] = useState<string | null>(null);
  const [proyectosExpandidos, setProyectosExpandidos] = useState<Record<string, boolean>>({});
  const [documentoEnfocadoId, setDocumentoEnfocadoId] = useState<string | null>(null);

  const historialRef = useRef<ConversacionPlanificacion[]>(historial);
  historialRef.current = historial;
  const docUpdatedAtMapRef = useRef<Record<string, string | null>>({});
  const workspaceUpdatedAtRef = useRef<string | null>(null);
  const remoteLoadedForUserRef = useRef<string | null>(null);
  const lastFailedSyncActionRef = useRef<(() => Promise<void>) | null>(null);
  // Serializa escrituras remotas para evitar que una sincronización antigua sobrescriba una nueva.
  const sincronizacionEnColaRef = useRef<Promise<void>>(Promise.resolve());
  const paramSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastPDFTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 2. Estado del Formulario Inicial y Parámetros del Proyecto PCA
  const [nivel, setNivel] = useState<NivelEducativoCNEB>(
    () => normalizeLevel(PARAMETROS_INICIALES_POR_DEFECTO.nivel)
  );
  const [modalPlanificacionContextoAbierto, setModalPlanificacionContextoAbierto] =
    useState<boolean>(false);
  const [grado, setGrado] = useState<string>(
    () => PARAMETROS_INICIALES_POR_DEFECTO.grado
  );
  const [area, setArea] = useState<string>(
    () => PARAMETROS_INICIALES_POR_DEFECTO.area
  );
  const [periodo, setPeriodo] = useState<string>(
    () =>
      PARAMETROS_INICIALES_POR_DEFECTO.periodo ||
      'Año Lectivo 2026 (I al IV Bimestre — 8 Unidades Didácticas)'
  );
  const [diagnostico, setDiagnostico] = useState<string>(
    () => PARAMETROS_INICIALES_POR_DEFECTO.diagnostico
  );
  const [contexto, setContexto] = useState<string>(
    () => PARAMETROS_INICIALES_POR_DEFECTO.contexto
  );
  const [institucion, setInstitucion] = useState<string>(
    () =>
      PARAMETROS_INICIALES_POR_DEFECTO.institucion ||
      'I.E. N.° 1145 República de Colombia'
  );
  const [dre, setDre] = useState<string>(
    () => PARAMETROS_INICIALES_POR_DEFECTO.dre || 'DRE Lima Metropolitana'
  );
  const [ugel, setUgel] = useState<string>(
    () =>
      PARAMETROS_INICIALES_POR_DEFECTO.ugel ||
      'UGEL 05 San Juan de Lurigancho'
  );
  const [docente, setDocente] = useState<string>(
    () =>
      PARAMETROS_INICIALES_POR_DEFECTO.docente ||
      'Lic. María Elena Paredes Rengifo'
  );
  const [director, setDirector] = useState<string>(
    () =>
      PARAMETROS_INICIALES_POR_DEFECTO.director ||
      'Dr. Jorge Luis Mendoza Castro'
  );

  // 2.1. Estado del Asistente Progresivo de Configuración Curricular y Selección de Proyecto
  const [modalConfiguradorAbierto, setModalConfiguradorAbierto] = useState<boolean>(false);
  const [contextoHeredadoModal, setContextoHeredadoModal] = useState<ContextoHeredadoConfigurador | null>(null);
  const [tareaEnfoqueModal, setTareaEnfoqueModal] = useState<'pca' | 'unidad' | 'sesion' | null>('pca');
  const [modalSeleccionRama, setModalSeleccionRama] = useState<'unidad' | 'sesion' | null>(null);
  // 3. Estado Conversacional, Carga Interactiva (isGenerating) y Control de Multitarea
  const [promptChatInput, setPromptChatInput] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [modalGeneracionRama, setModalGeneracionRama] = useState(false);
  const [progresoGeneracionTexto, setProgresoGeneracionTexto] = useState<string | null>(null);
  const [indiceRecomendacionCarga, setIndiceRecomendacionCarga] = useState<number>(0);
  const [alertaMultitarea, setAlertaMultitarea] = useState<string | null>(null);
  const [errorNotificacion, setErrorNotificacion] = useState<string | null>(null);
  const [errorModalConfigurador, setErrorModalConfigurador] = useState<{
    mensaje?: string | null;
    detalles?: string[];
    erroresCampos?: Record<string, string>;
    timestamp: number;
    requestId?: number;
    valoresEnviados?: SnapshotValidacionPCA;
  } | null>(null);
  const configuradorRequestSeqRef = useRef<number>(0);

  const limpiarErrorCampoModalConfigurador = (campo: string) => {
    const campoNorm = normalizarNombreCampoModal(campo);
    setErrorModalConfigurador((prev) => {
      if (!prev) return prev;
      let cambio = false;
      const mensajesRemovidos = new Set<string>();
      let nextErroresCampos = prev.erroresCampos;

      if (prev.erroresCampos) {
        const copia: Record<string, string> = {};
        for (const [k, v] of Object.entries(prev.erroresCampos)) {
          if (normalizarNombreCampoModal(k) === campoNorm) {
            cambio = true;
            if (typeof v === 'string' && v.trim()) {
              mensajesRemovidos.add(v.trim());
            }
          } else {
            copia[k] = v;
          }
        }
        if (cambio) {
          nextErroresCampos = Object.keys(copia).length > 0 ? copia : undefined;
        }
      }

      let nextDetalles = prev.detalles;
      if (Array.isArray(prev.detalles) && prev.detalles.length > 0) {
        const filtrados = prev.detalles.filter((d) => {
          const texto = typeof d === 'string' ? d.trim() : '';
          if (!texto) return false;
          if (mensajesRemovidos.has(texto)) return false;
          const campoInferido = inferirCampoDesdeMensajeBackend(texto);
          if (campoInferido && normalizarNombreCampoModal(campoInferido) === campoNorm) {
            return false;
          }
          return true;
        });
        if (filtrados.length !== prev.detalles.length) {
          cambio = true;
          nextDetalles = filtrados.length > 0 ? filtrados : undefined;
        }
      }

      let nextMensaje = prev.mensaje ?? null;
      if (nextMensaje) {
        const msgLimpio = nextMensaje.trim();
        const campoMensaje = inferirCampoDesdeMensajeBackend(msgLimpio);
        if (
          mensajesRemovidos.has(msgLimpio) ||
          (campoMensaje && normalizarNombreCampoModal(campoMensaje) === campoNorm)
        ) {
          nextMensaje = null;
          cambio = true;
        }
      }

      if (!cambio) return prev;
      const quedanErrores =
        Boolean(nextErroresCampos && Object.keys(nextErroresCampos).length > 0) ||
        Boolean(nextDetalles && nextDetalles.length > 0) ||
        Boolean(nextMensaje && nextMensaje.trim());
      if (!quedanErrores) return null;
      return {
        ...prev,
        mensaje: nextMensaje,
        detalles: nextDetalles,
        erroresCampos: nextErroresCampos,
      };
    });
  };
  const [debugErrorDetalle, setDebugErrorDetalle] = useState<string | null>(null);
  const [avisoExito, setAvisoExito] = useState<string | null>(null);
  const [mostrarAjustesContexto, setMostrarAjustesContexto] = useState<boolean>(false);

  // 4. Estado del Visor Curricular Unificado (lectura, edición inline, PDF y JSON)
  const [panelDocumentoAbierto, setPanelDocumentoAbierto] = useState<boolean>(false);
  const [panelDocumentoExpandido, setPanelDocumentoExpandido] = useState<boolean>(false);
  const [abrirViewerEnEdicion, setAbrirViewerEnEdicion] = useState<boolean>(false);
  const [toastModalPDF, setToastModalPDF] = useState<{
    tipo: 'exito' | 'error';
    mensaje: string;
  } | null>(null);
  const [vistaMovilActiva, setVistaMovilActiva] = useState<'chat' | 'documento'>('documento');
  const [asistenteAbierto, setAsistenteAbierto] = useState<boolean>(false);
  const [anchoPanelDoc, setAnchoPanelDoc] = useState<number>(72); // Documento protagonista; el asistente ocupa el espacio restante
  const [isDraggingSplitter, setIsDraggingSplitter] = useState<boolean>(false);

  const [menuOpcionesAbierto, setMenuOpcionesAbierto] = useState<boolean>(false);
  const menuOpcionesRef = useRef<HTMLDivElement | null>(null);

  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mainFileInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceContainerRef = useRef<HTMLDivElement | null>(null);

  // Cerrar menú de opciones al hacer clic afuera
  useEffect(() => {
    if (!menuOpcionesAbierto) return;
    const handleClickAfuera = (e: MouseEvent) => {
      if (menuOpcionesRef.current && !menuOpcionesRef.current.contains(e.target as Node)) {
        setMenuOpcionesAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickAfuera);
    return () => document.removeEventListener('mousedown', handleClickAfuera);
  }, [menuOpcionesAbierto]);

  // Control interactivo del divisor de ancho de paneles (Split Resizer táctil y mouse)
  useEffect(() => {
    if (!isDraggingSplitter) return;

    const actualizarAnchoPorPosicion = (clientX: number) => {
      if (!workspaceContainerRef.current) return;
      const rect = workspaceContainerRef.current.getBoundingClientRect();
      const x = clientX - rect.left;
      const newChatPercent = (x / rect.width) * 100;
      // Límites ergonómicos: el panel documental oscila entre 28% y 72%
      const newDocPercent = Math.min(72, Math.max(28, 100 - newChatPercent));
      setAnchoPanelDoc(Math.round(newDocPercent));
    };

    const handleMouseMove = (e: MouseEvent) => {
      actualizarAnchoPorPosicion(e.clientX);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        actualizarAnchoPorPosicion(e.touches[0].clientX);
      }
    };

    const finalizarArrastre = () => {
      setIsDraggingSplitter(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };

    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', finalizarArrastre);
    window.addEventListener('touchmove', handleTouchMove);
    window.addEventListener('touchend', finalizarArrastre);
    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', finalizarArrastre);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', finalizarArrastre);
    };
  }, [isDraggingSplitter]);

  // Rotación automática de recomendaciones pedagógicas CNEB cada 5 segundos mientras isGenerating sea true
  useEffect(() => {
    if (!isGenerating) {
      setIndiceRecomendacionCarga(0);
      return;
    }
    const intervalId = setInterval(() => {
      setIndiceRecomendacionCarga((prev) => (prev + 1) % RECOMENDACIONES_CNEB_CARGA.length);
    }, 5000);
    return () => clearInterval(intervalId);
  }, [isGenerating]);

  // Desplazar suavemente hacia la burbuja de carga cuando se inicia una generación
  useEffect(() => {
    if (isGenerating && chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [isGenerating]);

  const construirParametrosFormularioActual = (
    overrideNivel?: NivelEducativoCNEB
  ): ParametrosPlanificacionCNEB => ({
    tipoDocumento: 'PCA',
    nivel: normalizeLevel(overrideNivel || nivel),
    grado,
    area,
    periodo,
    diagnostico,
    contexto,
    institucion,
    dre,
    ugel,
    docente,
    director,
  });

  const cargarEspacioDesdeCuenta = async (targetUserId: string) => {
    if (!targetUserId) return;
    // Nunca restaurar modales ni visores temporales al iniciar sesión.
    setModalConfiguradorAbierto(false);
    setContextoHeredadoModal(null);
    setModalSeleccionRama(null);
    setPanelDocumentoAbierto(false);
    setPanelDocumentoExpandido(false);
    setAbrirViewerEnEdicion(false);
    setAsistenteAbierto(false);
    setToastModalPDF(null);

    setSyncStatus('loading');
    setSyncError(null);
    setPendingConflicts([]);
    try {
      const { workspace, documents } = await fetchUserWorkspaceAndDocuments();
      const hydrated = rehydrateFromRemote(workspace, documents);
      const nextWorkspaceId =
        hydrated.clientWorkspaceId || `ws_u_${targetUserId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

      setWorkspaceId(nextWorkspaceId);
      setHistorial(hydrated.historial);
      historialRef.current = hydrated.historial;
      // Recuperar los documentos para el listado sin abrir automáticamente ningún visor o editor.
      setConversacionActivaId(null);
      setDocumentoEnfocadoId(null);
      setPanelDocumentoAbierto(false);
      setPanelDocumentoExpandido(false);
      setAbrirViewerEnEdicion(false);
      setProyectosExpandidos(hydrated.proyectosExpandidos);
      setNivel(normalizeLevel(hydrated.parametrosFormulario.nivel));
      setGrado(hydrated.parametrosFormulario.grado);
      setArea(hydrated.parametrosFormulario.area);
      setPeriodo(hydrated.parametrosFormulario.periodo);
      setDiagnostico(hydrated.parametrosFormulario.diagnostico);
      setContexto(hydrated.parametrosFormulario.contexto);
      setInstitucion(hydrated.parametrosFormulario.institucion || '');
      setDre(hydrated.parametrosFormulario.dre || '');
      setUgel(hydrated.parametrosFormulario.ugel || '');
      setDocente(hydrated.parametrosFormulario.docente || '');
      setDirector(hydrated.parametrosFormulario.director || '');
      // No cambiar vistaPrincipal al recuperar datos: un login nuevo inicia en Planificador
      // y una recarga con sesión activa conserva la sección actual del usuario.

      docUpdatedAtMapRef.current = hydrated.docUpdatedAtMap;
      workspaceUpdatedAtRef.current = workspace?.updatedAt || null;
      remoteLoadedForUserRef.current = targetUserId;
      setSyncStatus('synced');
      setSyncError(null);
      lastFailedSyncActionRef.current = null;

      // Detección no destructiva de proyectos locales previos (nunca se importan automáticamente entre cuentas)
      const remoteProjectIds = new Set(hydrated.historial.map((p) => p.id));
      const localCheck = inspectPendingLocalProjectsForUser(targetUserId, remoteProjectIds);
      if (localCheck.pendingProjects.length > 0) {
        setPendingLocalMigration({
          projects: localCheck.pendingProjects,
          totalDocuments: localCheck.totalLocalDocuments,
        });
      } else {
        setPendingLocalMigration(null);
      }
    } catch (error) {
      setSyncStatus('error');
      const msg =
        error instanceof Error
          ? error.message
          : 'No se pudieron cargar tus planificaciones desde tu cuenta.';
      setSyncError(msg);
      lastFailedSyncActionRef.current = () => cargarEspacioDesdeCuenta(targetUserId);
    }
  };

  // Cargar datos del usuario autenticado desde Neon PostgreSQL (sin tocar localStorage legacy)
  useEffect(() => {
    if (!userId) {
      remoteLoadedForUserRef.current = null;
      setConversacionActivaId(null);
      setDocumentoEnfocadoId(null);
      setPanelDocumentoAbierto(false);
      setPanelDocumentoExpandido(false);
      setAbrirViewerEnEdicion(false);
      setAsistenteAbierto(false);
      return;
    }
    if (remoteLoadedForUserRef.current === userId) return;
    void cargarEspacioDesdeCuenta(userId);
    return () => {
      if (paramSyncTimerRef.current) {
        clearTimeout(paramSyncTimerRef.current);
      }
      if (toastPDFTimeoutRef.current) {
        clearTimeout(toastPDFTimeoutRef.current);
        toastPDFTimeoutRef.current = null;
      }
    };
  }, [userId]);

  const sincronizarDocumentoYWorkspace = async (params: {
    doc: DocumentoCurricularCNEB;
    proyecto: ConversacionPlanificacion;
    nextHistorial: ConversacionPlanificacion[];
    nextConversacionActivaId?: string | null;
    nextDocumentoEnfocadoId?: string | null;
    nextProyectosExpandidos?: Record<string, boolean>;
    expectedUpdatedAt?: string | null;
    forceOverwrite?: boolean;
  }): Promise<boolean> => {
    const run = async () => {
      setSyncStatus('saving');
      setSyncError(null);
      const wsId = workspaceId || defaultWorkspaceId;
      const wsState = buildWorkspaceRemoteState({
        conversacionActivaId:
          params.nextConversacionActivaId !== undefined
            ? params.nextConversacionActivaId
            : conversacionActivaId,
        documentoEnfocadoId:
          params.nextDocumentoEnfocadoId !== undefined
            ? params.nextDocumentoEnfocadoId
            : documentoEnfocadoId,
        proyectosExpandidos: params.nextProyectosExpandidos || proyectosExpandidos,
        parametrosFormulario: construirParametrosFormularioActual(params.proyecto.parametrosBase.nivel),
        historial: params.nextHistorial,
      });

      const docTitle = String(
        params.doc.tituloDocumento || params.doc.tipoDocumento || 'Documento curricular'
      )
        .trim()
        .slice(0, 300);

      // Persist document and workspace state in one PostgreSQL transaction.
      const batchRes = await syncDocumentsBatchRemote({
        clientWorkspaceId: wsId,
        workspaceState: wsState,
        documents: [{
          clientDocumentId: params.doc.id,
          projectId: params.proyecto.id,
          documentType: params.doc.tipoDocumento,
          educationalLevel: normalizeLevel(
            params.doc.nivelEducativo ||
              params.doc.datosInformativos?.nivel ||
              params.proyecto.parametrosBase.nivel
          ),
          title: docTitle,
          content: params.doc,
          expectedUpdatedAt:
            params.expectedUpdatedAt ?? docUpdatedAtMapRef.current[params.doc.id] ?? null,
        }],
        conflictStrategy: params.forceOverwrite ? 'overwrite' : 'reject',
      });

      const result = batchRes.results.find((item) => item.clientDocumentId === params.doc.id);
      if (!result || result.status === 'invalid') {
        throw new Error(result?.error || 'El servidor no confirmó el guardado del documento.');
      }
      if (result.status === 'conflict') {
        throw new PersistenceApiError(
          'Existe una versión más reciente de este documento en tu cuenta.',
          409,
          'DOCUMENT_CONFLICT',
          result.remote
        );
      }
      if (result.document?.updatedAt) {
        docUpdatedAtMapRef.current[params.doc.id] = result.document.updatedAt;
      }
      if (batchRes.workspace?.updatedAt) {
        workspaceUpdatedAtRef.current = batchRes.workspace.updatedAt;
      }
      setSyncStatus('synced');
      setSyncError(null);
      lastFailedSyncActionRef.current = null;
    };

    try {
      const sincronizacionEncolada = sincronizacionEnColaRef.current.then(run, run);
      sincronizacionEnColaRef.current = sincronizacionEncolada.then(
        () => undefined,
        () => undefined
      );
      await sincronizacionEncolada;
      return true;
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'No se pudo guardar el documento en tu cuenta.';
      const isConflict =
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        (error as { status?: number }).status === 409;
      setSyncStatus(isConflict ? 'conflict' : 'error');
      setSyncError(msg);
      setErrorNotificacion(
        isConflict
          ? 'Existe una versión más reciente de este documento en tu cuenta. Recarga tus planificaciones antes de sobrescribirlo.'
          : `Cambios visibles en pantalla, pero pendientes de guardar en tu cuenta: ${msg}`
      );
      lastFailedSyncActionRef.current = async () => {
        try {
          await run();
          setErrorNotificacion(null);
          setAvisoExito('Documento sincronizado correctamente con tu cuenta.');
          setTimeout(() => setAvisoExito(null), 3500);
        } catch (retryErr) {
          const retryMsg =
            retryErr instanceof Error ? retryErr.message : 'No se pudo completar la sincronización.';
          setSyncStatus('error');
          setSyncError(retryMsg);
        }
      };
      return false;
    }
  };

  const sincronizarProyectoCompleto = async (params: {
    proyecto: ConversacionPlanificacion;
    nextHistorial: ConversacionPlanificacion[];
    nextConversacionActivaId?: string | null;
    nextDocumentoEnfocadoId?: string | null;
    nextProyectosExpandidos?: Record<string, boolean>;
    conflictStrategy?: 'reject' | 'keep_remote' | 'overwrite';
  }): Promise<{ ok: boolean; conflicts: SyncDocumentResult[]; error?: string }> => {
    const wsId = workspaceId || defaultWorkspaceId;
    const docsPayload = extractProjectDocuments(
      params.proyecto,
      wsId,
      docUpdatedAtMapRef.current
    );
    const wsState = buildWorkspaceRemoteState({
      conversacionActivaId:
        params.nextConversacionActivaId !== undefined
          ? params.nextConversacionActivaId
          : conversacionActivaId,
      documentoEnfocadoId:
        params.nextDocumentoEnfocadoId !== undefined
          ? params.nextDocumentoEnfocadoId
          : documentoEnfocadoId,
      proyectosExpandidos: params.nextProyectosExpandidos || proyectosExpandidos,
      parametrosFormulario: construirParametrosFormularioActual(params.proyecto.parametrosBase.nivel),
      historial: params.nextHistorial,
    });

    const run = async (): Promise<SyncDocumentResult[]> => {
      setSyncStatus('saving');
      setSyncError(null);
      const res = await syncDocumentsBatchRemote({
        clientWorkspaceId: wsId,
        workspaceState: wsState,
        documents: docsPayload,
        conflictStrategy: params.conflictStrategy || 'overwrite',
      });
      if (res.workspace?.updatedAt) {
        workspaceUpdatedAtRef.current = res.workspace.updatedAt;
      }
      for (const item of res.results) {
        if (item.document?.updatedAt) {
          docUpdatedAtMapRef.current[item.clientDocumentId] = item.document.updatedAt;
        }
      }
      const conflicts = res.results.filter((r) => r.status === 'conflict');
      if (conflicts.length > 0) {
        setSyncStatus('conflict');
        setSyncError('Algunos documentos tienen una versión diferente guardada en tu cuenta.');
      } else {
        setSyncStatus('synced');
        setSyncError(null);
        lastFailedSyncActionRef.current = null;
      }
      return conflicts;
    };

    try {
      const conflicts = await run();
      return { ok: conflicts.length === 0, conflicts };
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'No se pudo sincronizar el proyecto con tu cuenta.';
      setSyncStatus('error');
      setSyncError(msg);
      lastFailedSyncActionRef.current = async () => {
        try {
          await run();
          setErrorNotificacion(null);
        } catch (retryErr) {
          setSyncStatus('error');
          setSyncError(retryErr instanceof Error ? retryErr.message : msg);
        }
      };
      return { ok: false, conflicts: [], error: msg };
    }
  };

  const handleImportarProyectosLocales = async () => {
    if (!userId || !pendingLocalMigration || isMigratingLocal) return;
    setIsMigratingLocal(true);
    setSyncStatus('saving');
    setSyncError(null);

    try {
      const wsId = workspaceId || defaultWorkspaceId;
      const mergedHistorial = [...historialRef.current];
      for (const proj of pendingLocalMigration.projects) {
        if (!mergedHistorial.some((h) => h.id === proj.id)) {
          mergedHistorial.push(proj);
        }
      }

      const allDocs = pendingLocalMigration.projects.flatMap((proj) =>
        extractProjectDocuments(proj, wsId)
      );

      const newConflicts: typeof pendingConflicts = [];
      const docMapById = new Map<string, { doc: DocumentoCurricularCNEB; proj: ConversacionPlanificacion }>();
      for (const proj of pendingLocalMigration.projects) {
        for (const msg of proj.mensajes) {
          if (msg.documento?.id && !docMapById.has(msg.documento.id)) {
            docMapById.set(msg.documento.id, { doc: msg.documento, proj });
          }
        }
      }

      const chunkSize = 20;
      for (let i = 0; i < allDocs.length; i += chunkSize) {
        const chunk = allDocs.slice(i, i + chunkSize);
        const isLast = i + chunkSize >= allDocs.length;
        const batchRes = await syncDocumentsBatchRemote({
          clientWorkspaceId: wsId,
          workspaceState: isLast
            ? buildWorkspaceRemoteState({
                conversacionActivaId: conversacionActivaId || mergedHistorial[0]?.id || null,
                documentoEnfocadoId,
                proyectosExpandidos,
                parametrosFormulario: construirParametrosFormularioActual(),
                historial: mergedHistorial,
              })
            : undefined,
          documents: chunk,
          conflictStrategy: 'reject',
        });

        for (const item of batchRes.results) {
          if (item.document?.updatedAt) {
            docUpdatedAtMapRef.current[item.clientDocumentId] = item.document.updatedAt;
          }
          if (item.status === 'conflict' && item.remote) {
            const localEntry = docMapById.get(item.clientDocumentId);
            if (localEntry) {
              newConflicts.push({
                clientDocumentId: item.clientDocumentId,
                projectId: localEntry.proj.id,
                title: localEntry.doc.tituloDocumento || item.remote.title,
                localDoc: localEntry.doc,
                remoteDoc: item.remote,
                project: localEntry.proj,
              });
            }
          }
        }
      }

      if (newConflicts.length > 0) {
        setPendingConflicts(newConflicts);
        setSyncStatus('conflict');
        setSyncError('Detectamos documentos que ya existen en tu cuenta con contenido distinto. Elige qué versión conservar.');
      } else {
        markProjectsMigratedForUser(
          userId,
          pendingLocalMigration.projects.map((p) => p.id)
        );
        setPendingLocalMigration(null);
        await cargarEspacioDesdeCuenta(userId);
        setAvisoExito(
          'Tus proyectos locales se sincronizaron con tu cuenta. Los datos originales del navegador se conservaron sin eliminarse.'
        );
        setTimeout(() => setAvisoExito(null), 5000);
      }
    } catch (error) {
      setSyncStatus('error');
      const msg =
        error instanceof Error
          ? error.message
          : 'No se pudieron importar los proyectos locales. Tus datos del navegador permanecen intactos.';
      setSyncError(msg);
      setErrorNotificacion(msg);
    } finally {
      setIsMigratingLocal(false);
    }
  };

  const handleResolverConflictoLocal = async (
    clientDocumentId: string,
    decision: 'keep_remote' | 'overwrite'
  ) => {
    const conflicto = pendingConflicts.find((c) => c.clientDocumentId === clientDocumentId);
    if (!conflicto) return;
    setIsMigratingLocal(true);
    try {
      if (decision === 'overwrite') {
        const res = await upsertDocumentRemote({
          clientDocumentId: conflicto.clientDocumentId,
          projectId: conflicto.projectId,
          documentType: conflicto.localDoc.tipoDocumento,
          educationalLevel: normalizeLevel(
            conflicto.localDoc.nivelEducativo || conflicto.project.parametrosBase.nivel
          ),
          title: conflicto.title,
          content: conflicto.localDoc,
          clientWorkspaceId: workspaceId || defaultWorkspaceId,
          createWorkspaceIfMissing: true,
          forceOverwrite: true,
        });
        docUpdatedAtMapRef.current[conflicto.clientDocumentId] = res.document.updatedAt || null;
      }

      const restantes = pendingConflicts.filter((c) => c.clientDocumentId !== clientDocumentId);
      setPendingConflicts(restantes);
      if (restantes.length === 0) {
        if (pendingLocalMigration && userId) {
          markProjectsMigratedForUser(
            userId,
            pendingLocalMigration.projects.map((p) => p.id)
          );
        }
        setPendingLocalMigration(null);
        await cargarEspacioDesdeCuenta(userId);
        setAvisoExito('Conflictos resueltos y sincronizados con tu cuenta.');
        setTimeout(() => setAvisoExito(null), 4000);
      }
    } catch (error) {
      setSyncStatus('error');
      setErrorNotificacion(
        error instanceof Error ? error.message : 'No se pudo resolver el conflicto.'
      );
    } finally {
      setIsMigratingLocal(false);
    }
  };

  const handlePosponerMigracionLocal = () => {
    if (userId) {
      markLocalMigrationDismissedForUser(userId);
    }
    setPendingLocalMigration(null);
  };

  const mostrarAvisoBloqueoMultitarea = () => {
    setAlertaMultitarea(MENSAJE_BLOQUEO_MULTITAREA);
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = setTimeout(() => {
      setAlertaMultitarea(null);
    }, 4500);
  };

  const mostrarAvisoBloqueoRetroalimentacion = () => {
    setAlertaMultitarea(MENSAJE_BLOQUEO_RETROALIMENTACION);
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = setTimeout(() => {
      setAlertaMultitarea(null);
    }, 4500);
  };

  const registrarDocumentoNuevoConControlFeedback = (
    doc: DocumentoCurricularCNEB
  ): boolean => {
    const actualizado = registrarDocumentoCurricularGenerado({
      id: doc.id,
      tipoDocumento: doc.tipoDocumento,
      esNuevoDocumento: true,
    });
    setEstadoFeedbackObligatorio(actualizado);
    return estaGeneracionBloqueadaPorRetroalimentacion(actualizado);
  };

  const handleAbrirFormularioFeedback = () => {
    const actualizado = registrarAperturaFormularioRetroalimentacion();
    setEstadoFeedbackObligatorio(actualizado);
  };

  const handleConfirmarRetroalimentacionObligatoria = () => {
    const actualizado = confirmarRetroalimentacionEnviada();
    setEstadoFeedbackObligatorio(actualizado);
    setAlertaMultitarea(null);
    setAvisoExito(
      'Confirmación registrada localmente. ¡Muchas gracias por ayudarnos a mejorar el Planificador Curricular CNEB!'
    );
    setTimeout(() => setAvisoExito(null), 4500);
  };

  const conversacionActiva =
    historial.find((c) => c.id === conversacionActivaId) || null;

  const arbolProyectoActivo = conversacionActiva
    ? construirArbolDeRamas(conversacionActiva)
    : { pcaPrincipal: null, unidades: [] };

  // Identificar el mensaje/documento actualmente seleccionado en el árbol (Rama Activa)
  const mensajeRamaActiva = conversacionActiva
    ? conversacionActiva.mensajes.find(
        (m) => m.rol === 'assistant' && m.documento?.id === documentoEnfocadoId
      ) ||
      [...conversacionActiva.mensajes]
        .reverse()
        .find((m) => m.rol === 'assistant' && Boolean(m.documento)) ||
      null
    : null;

  const docRamaActiva = mensajeRamaActiva?.documento || null;

  const handleSeleccionarProyecto = (proyectoId: string, docIdOpcional?: string) => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    const conv = historial.find((c) => c.id === proyectoId);
    if (!conv) return;
    setConversacionActivaId(conv.id);
    setProyectosExpandidos((prev) => ({ ...prev, [conv.id]: true }));
    setNivel(conv.parametrosBase.nivel || 'Primaria');
    setGrado(conv.parametrosBase.grado);
    setArea(conv.parametrosBase.area);
    setPeriodo(conv.parametrosBase.periodo);
    setDiagnostico(conv.parametrosBase.diagnostico);
    setContexto(conv.parametrosBase.contexto);
    setInstitucion(conv.parametrosBase.institucion || '');
    setDre(conv.parametrosBase.dre || '');
    setUgel(conv.parametrosBase.ugel || '');
    setDocente(conv.parametrosBase.docente || '');
    setDirector(conv.parametrosBase.director || '');
    setErrorNotificacion(null);

    if (docIdOpcional) {
      setDocumentoEnfocadoId(docIdOpcional);
      setPanelDocumentoAbierto(true);
      setTimeout(() => {
        const el = document.getElementById(`doc-card-${docIdOpcional}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    } else if (conv.ultimoDocumento) {
      setDocumentoEnfocadoId(conv.ultimoDocumento.id);
      setPanelDocumentoAbierto(true);
    }
  };

  const handleNavegarARama = (proyectoId: string, documentoId: string) => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    if (conversacionActivaId !== proyectoId) {
      handleSeleccionarProyecto(proyectoId, documentoId);
      return;
    }
    setDocumentoEnfocadoId(documentoId);
    setPanelDocumentoAbierto(true);
    const conv = historial.find((c) => c.id === proyectoId);
    const msg = conv?.mensajes.find((m) => m.documento?.id === documentoId);
    if (msg?.documento) {
      setAvisoExito(
        `Rama activa: ${
          msg.etiquetaRama || msg.documento.tituloDocumento
        }. Documento sincronizado en el panel derecho.`
      );
      setTimeout(() => setAvisoExito(null), 3500);
    }
    setTimeout(() => {
      const el = document.getElementById(`doc-card-${documentoId}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleAbrirDocumentoEnPanel = (documentoId: string) => {
    setDocumentoEnfocadoId(documentoId);
    setAbrirViewerEnEdicion(false);
    setPanelDocumentoAbierto(true);
    setPanelDocumentoExpandido(true);
    setAsistenteAbierto(false);
    setVistaMovilActiva('documento');
  };

  const handleToggleExpandirProyecto = (proyectoId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    setProyectosExpandidos((prev) => ({
      ...prev,
      [proyectoId]: !(prev[proyectoId] ?? true),
    }));
  };

  const handleNuevaPlanificacion = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    setVistaPrincipal('planificador');
    setConversacionActivaId(null);
    setDocumentoEnfocadoId(null);
    setAbrirViewerEnEdicion(false);
    setPanelDocumentoAbierto(false);
    setPanelDocumentoExpandido(false);
    setPromptChatInput('');
    setErrorNotificacion(null);
  };

  // Cerrar el visor curricular de forma controlada sin dejar estados transitorios abiertos.
  const handleCerrarVisorDocumento = () => {
    setAbrirViewerEnEdicion(false);
    setPanelDocumentoExpandido(false);
    setPanelDocumentoAbierto(false);
    setVistaPrincipal('mis-planificaciones');
  };

  const handleAbrirConfiguradorPCA = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    // Cada tarjeta abre un configurador nuevo independiente con un nivel base válido.
    setContextoHeredadoModal(null);
    setNivel('Primaria');
    setGrado('1.° de Primaria');
    setArea('Personal Social');
    setTareaEnfoqueModal('pca');
    setModalConfiguradorAbierto(true);
  };

  const handleAbrirConfiguradorUnidad = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    // Cada tarjeta abre un configurador nuevo independiente con un nivel base válido.
    setContextoHeredadoModal(null);
    setNivel('Primaria');
    setGrado('1.° de Primaria');
    setArea('Personal Social');
    setTareaEnfoqueModal('unidad');
    setModalConfiguradorAbierto(true);
  };

  const handleAbrirConfiguradorSesion = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    // Cada tarjeta abre un configurador nuevo independiente con un nivel base válido.
    setContextoHeredadoModal(null);
    setNivel('Primaria');
    setGrado('1.° de Primaria');
    setArea('Personal Social');
    setTareaEnfoqueModal('sesion');
    setModalConfiguradorAbierto(true);
  };

  const handleEliminarProyecto = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    const filtrado = historialRef.current.filter((c) => c.id !== id);
    const nextActiva =
      conversacionActivaId === id
        ? filtrado.length > 0
          ? filtrado[0].id
          : null
        : conversacionActivaId;
    const nextDocId =
      conversacionActivaId === id
        ? filtrado.length > 0
          ? filtrado[0].ultimoDocumento?.id || null
          : null
        : documentoEnfocadoId;

    setSyncStatus('saving');
    setSyncError(null);
    try {
      await deleteProjectDocumentsRemote(id);
      const wsState = buildWorkspaceRemoteState({
        conversacionActivaId: nextActiva,
        documentoEnfocadoId: nextDocId,
        proyectosExpandidos,
        parametrosFormulario: construirParametrosFormularioActual(),
        historial: filtrado,
      });
      const wsRes = await saveWorkspaceStateRemote(workspaceId || defaultWorkspaceId, wsState, {
        forceOverwrite: true,
      });
      workspaceUpdatedAtRef.current = wsRes.workspace.updatedAt || null;

      setHistorial(filtrado);
      historialRef.current = filtrado;
      if (conversacionActivaId === id) {
        setConversacionActivaId(nextActiva);
        setDocumentoEnfocadoId(nextDocId);
      }
      setSyncStatus('synced');
      setAvisoExito('Proyecto eliminado correctamente de tu cuenta.');
      setTimeout(() => setAvisoExito(null), 3500);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'No se pudo eliminar el proyecto de tu cuenta.';
      setSyncStatus('error');
      setSyncError(msg);
      setErrorNotificacion(msg);
    }
  };

  const handleEliminarDocumento = async (
    proyectoId: string,
    documentoId: string,
    titulo: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return { ok: false, error: MENSAJE_BLOQUEO_MULTITAREA };
    }
    const proyectoActual = historialRef.current.find((c) => c.id === proyectoId);
    if (!proyectoActual) {
      return { ok: false, error: 'No se encontró el proyecto seleccionado.' };
    }
    const existeDoc = proyectoActual.mensajes.some((m) => m.documento?.id === documentoId);
    if (!existeDoc) {
      return { ok: false, error: 'No se encontró el documento seleccionado.' };
    }

    setSyncStatus('saving');
    setSyncError(null);
    try {
      try {
        await deleteDocumentRemote(documentoId);
      } catch (remoteErr) {
        // Si el documento ya no existe en el servidor (ej. nunca se sincronizó), permitir limpiar la referencia local;
        // ante cualquier otro error (permisos, red, 5xx), conservar el documento intacto y reportar el error.
        if (!(remoteErr instanceof PersistenceApiError && remoteErr.status === 404)) {
          throw remoteErr;
        }
      }

      // Eliminar exclusivamente el mensaje del documento seleccionado sin tocar documentos hermanos o hijos.
      const mensajesRestantes = proyectoActual.mensajes.filter(
        (m) => m.documento?.id !== documentoId
      );
      const docsRestantes = mensajesRestantes
        .filter((m) => m.rol === 'assistant' && m.documento)
        .map((m) => m.documento!);

      const nextHistorial =
        docsRestantes.length > 0
          ? historialRef.current.map((c) =>
              c.id !== proyectoId
                ? c
                : {
                    ...c,
                    fechaActualizacion: new Date().toISOString(),
                    mensajes: mensajesRestantes,
                    ultimoDocumento: docsRestantes[docsRestantes.length - 1],
                  }
            )
          : historialRef.current.filter((c) => c.id !== proyectoId);

      let nextActiva = conversacionActivaId;
      let nextDocId = documentoEnfocadoId;
      if (docsRestantes.length === 0 && conversacionActivaId === proyectoId) {
        nextActiva = nextHistorial[0]?.id || null;
        nextDocId = nextHistorial[0]?.ultimoDocumento?.id || null;
      } else if (documentoEnfocadoId === documentoId) {
        nextDocId = docsRestantes[docsRestantes.length - 1]?.id || null;
      }

      const wsState = buildWorkspaceRemoteState({
        conversacionActivaId: nextActiva,
        documentoEnfocadoId: nextDocId,
        proyectosExpandidos,
        parametrosFormulario: construirParametrosFormularioActual(),
        historial: nextHistorial,
      });
      const wsRes = await saveWorkspaceStateRemote(workspaceId || defaultWorkspaceId, wsState, {
        forceOverwrite: true,
      });
      workspaceUpdatedAtRef.current = wsRes.workspace.updatedAt || null;

      delete docUpdatedAtMapRef.current[documentoId];
      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      if (conversacionActivaId !== nextActiva) {
        setConversacionActivaId(nextActiva);
      }
      if (documentoEnfocadoId !== nextDocId) {
        setDocumentoEnfocadoId(nextDocId);
      }
      if (documentoEnfocadoId === documentoId) {
        setPanelDocumentoAbierto(false);
        setPanelDocumentoExpandido(false);
        setAbrirViewerEnEdicion(false);
      }

      setSyncStatus('synced');
      setAvisoExito(`Documento "${titulo}" eliminado correctamente.`);
      setTimeout(() => setAvisoExito(null), 3500);
      return { ok: true };
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'No se pudo eliminar el documento en tu cuenta.';
      setSyncStatus('error');
      setSyncError(msg);
      setErrorNotificacion(msg);
      return { ok: false, error: msg };
    }
  };

  /**
   * Actualiza y persiste un parámetro institucional del proyecto activo tanto en el estado
   * del formulario como en `parametrosBase` y `datosInformativos` del proyecto en curso.
   */
  const actualizarParametroProyectoActivo = (
    campo: 'institucion' | 'ugel' | 'docente' | 'dre' | 'director',
    valor: string
  ) => {
    if (campo === 'institucion') setInstitucion(valor);
    if (campo === 'ugel') setUgel(valor);
    if (campo === 'docente') setDocente(valor);
    if (campo === 'dre') setDre(valor);
    if (campo === 'director') setDirector(valor);

    if (!conversacionActivaId) return;

    const fechaISO = new Date().toISOString();
    let proyectoActualizado: ConversacionPlanificacion | null = null;
    const nextHistorial = historialRef.current.map((c) => {
      if (c.id !== conversacionActivaId) return c;
      const nuevosParametros: ParametrosPlanificacionCNEB = {
        ...c.parametrosBase,
        [campo]: valor,
      };
      const mensajesActualizados = c.mensajes.map((m) => {
        if (!m.documento) return m;
        return {
          ...m,
          documento: {
            ...m.documento,
            datosInformativos: {
              ...m.documento.datosInformativos,
              ...(campo === 'institucion' ? { institucionEducativa: valor } : {}),
              ...(campo === 'ugel' ? { ugel: valor } : {}),
              ...(campo === 'docente' ? { docenteResponsable: valor } : {}),
              ...(campo === 'dre' ? { dre: valor } : {}),
              ...(campo === 'director' ? { directorIE: valor } : {}),
            },
          },
        };
      });
      proyectoActualizado = {
        ...c,
        fechaActualizacion: fechaISO,
        parametrosBase: nuevosParametros,
        mensajes: mensajesActualizados,
      };
      return proyectoActualizado;
    });

    setHistorial(nextHistorial);
    historialRef.current = nextHistorial;

    if (paramSyncTimerRef.current) {
      clearTimeout(paramSyncTimerRef.current);
    }
    if (proyectoActualizado) {
      const targetProj = proyectoActualizado;
      paramSyncTimerRef.current = setTimeout(() => {
        void sincronizarProyectoCompleto({
          proyecto: targetProj,
          nextHistorial: historialRef.current,
          conflictStrategy: 'overwrite',
        });
      }, 900);
    }
  };

  /**
   * Restablece el formulario activo sin eliminar documentos guardados en Neon ni datos locales legacy.
   */
  const handleLimpiarEspacioTrabajo = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    setConversacionActivaId(null);
    setDocumentoEnfocadoId(null);
    setNivel(normalizeLevel(PARAMETROS_INICIALES_POR_DEFECTO.nivel));
    setGrado(PARAMETROS_INICIALES_POR_DEFECTO.grado);
    setArea(PARAMETROS_INICIALES_POR_DEFECTO.area);
    setPeriodo(
      PARAMETROS_INICIALES_POR_DEFECTO.periodo ||
        'Año Lectivo 2026 (I al IV Bimestre — 8 Unidades Didácticas)'
    );
    setDiagnostico(PARAMETROS_INICIALES_POR_DEFECTO.diagnostico);
    setContexto(PARAMETROS_INICIALES_POR_DEFECTO.contexto);
    setInstitucion(
      PARAMETROS_INICIALES_POR_DEFECTO.institucion ||
        'I.E. N.° 1145 República de Colombia'
    );
    setDre(PARAMETROS_INICIALES_POR_DEFECTO.dre || 'DRE Lima Metropolitana');
    setUgel(
      PARAMETROS_INICIALES_POR_DEFECTO.ugel || 'UGEL 05 San Juan de Lurigancho'
    );
    setDocente(
      PARAMETROS_INICIALES_POR_DEFECTO.docente ||
        'Lic. María Elena Paredes Rengifo'
    );
    setDirector(
      PARAMETROS_INICIALES_POR_DEFECTO.director ||
        'Dr. Jorge Luis Mendoza Castro'
    );
    setErrorNotificacion(null);
    setDebugErrorDetalle(null);
    setAvisoExito(
      'Vista restablecida. Tus proyectos guardados en tu cuenta permanecen disponibles en «Mis planificaciones».'
    );
    setTimeout(() => setAvisoExito(null), 4000);
  };

  /**
   * Exporta el proyecto indicado (o el activo) a un archivo `.json` descargable.
   */
  const handleExportarProyectoJson = (proyectoId?: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const idObjetivo = proyectoId || conversacionActivaId;
    const proyecto =
      (idObjetivo ? historial.find((c) => c.id === idObjetivo) : null) ||
      conversacionActiva ||
      historial[0] ||
      null;

    if (!proyecto) {
      setErrorNotificacion('No hay ningún proyecto activo para exportar a JSON.');
      return;
    }

    const { nombreArchivo } = descargarProyectoComoArchivoJSON(proyecto, workspaceId);
    setAvisoExito(`Proyecto exportado exitosamente como "${nombreArchivo}".`);
    setTimeout(() => setAvisoExito(null), 4000);
  };

  /**
   * Importa un proyecto completo desde un archivo `.json` seleccionado por el usuario.
   */
  const handleImportarProyectoJson = async (archivo: File) => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    try {
      const texto = await archivo.text();
      const resultado = importarProyectoDesdeJson(texto, historial);
      if (resultado.valido === false) {
        setErrorNotificacion(resultado.error);
        return;
      }

      const proyectoImportado: ConversacionPlanificacion = {
        ...resultado.proyecto,
        fechaActualizacion: new Date().toISOString(),
      };
      const existe = historialRef.current.some((c) => c.id === proyectoImportado.id);
      const nextHistorial = existe
        ? historialRef.current.map((c) =>
            c.id === proyectoImportado.id ? proyectoImportado : c
          )
        : [proyectoImportado, ...historialRef.current];
      const nextExpandidos = {
        ...proyectosExpandidos,
        [proyectoImportado.id]: true,
      };
      const nextDocId = proyectoImportado.ultimoDocumento?.id || null;

      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      setConversacionActivaId(proyectoImportado.id);
      setProyectosExpandidos(nextExpandidos);
      setDocumentoEnfocadoId(nextDocId);

      setNivel(normalizeLevel(proyectoImportado.parametrosBase.nivel));
      setGrado(proyectoImportado.parametrosBase.grado);
      setArea(proyectoImportado.parametrosBase.area);
      setPeriodo(proyectoImportado.parametrosBase.periodo);
      setDiagnostico(proyectoImportado.parametrosBase.diagnostico);
      setContexto(proyectoImportado.parametrosBase.contexto);
      setInstitucion(proyectoImportado.parametrosBase.institucion || '');
      setDre(proyectoImportado.parametrosBase.dre || '');
      setUgel(proyectoImportado.parametrosBase.ugel || '');
      setDocente(proyectoImportado.parametrosBase.docente || '');
      setDirector(proyectoImportado.parametrosBase.director || '');
      setErrorNotificacion(null);
      setDebugErrorDetalle(null);

      const syncRes = await sincronizarProyectoCompleto({
        proyecto: proyectoImportado,
        nextHistorial,
        nextConversacionActivaId: proyectoImportado.id,
        nextDocumentoEnfocadoId: nextDocId,
        nextProyectosExpandidos: nextExpandidos,
        conflictStrategy: 'reject',
      });

      if (syncRes.conflicts.length > 0) {
        const nuevosConflictos = syncRes.conflicts
          .map((item) => {
            const localDoc = proyectoImportado.mensajes.find(
              (m) => m.documento?.id === item.clientDocumentId
            )?.documento;
            if (!localDoc || !item.remote) return null;
            return {
              clientDocumentId: item.clientDocumentId,
              projectId: proyectoImportado.id,
              title: localDoc.tituloDocumento || item.remote.title,
              localDoc,
              remoteDoc: item.remote,
              project: proyectoImportado,
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x));
        if (nuevosConflictos.length > 0) {
          setPendingConflicts((prev) => [...prev, ...nuevosConflictos]);
        }
        setErrorNotificacion(
          'Algunos documentos del archivo JSON ya existen en tu cuenta con contenido distinto. Elige qué versión conservar.'
        );
      } else if (syncRes.ok) {
        setAvisoExito(
          resultado.reemplazoExistente
            ? `Proyecto "${proyectoImportado.tituloSidebar}" actualizado y guardado en tu cuenta.`
            : `Proyecto "${proyectoImportado.tituloSidebar}" importado y guardado en tu cuenta.`
        );
        setTimeout(() => setAvisoExito(null), 4500);
      } else {
        setErrorNotificacion(
          'El proyecto se abrió en pantalla, pero no se pudo guardar en tu cuenta. Usa «Reintentar» para sincronizarlo.'
        );
      }
    } catch {
      setErrorNotificacion(
        'No se pudo leer el archivo seleccionado. Asegúrate de seleccionar un archivo .json válido.'
      );
    }
  };

  /**
   * Permite cargar bajo demanda un proyecto demostrativo local dentro del espacio
   * de trabajo aislado del navegador si el docente desea explorar un ejemplo.
   */
  const handleCargarProyectoDemostrativo = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    const baseDemo = construirConversacionEjemploPorDefecto();
    const demoLocal: ConversacionPlanificacion = {
      ...baseDemo,
      id: `demo-local-${workspaceId}-${Date.now()}`,
      fechaActualizacion: new Date().toISOString(),
    };
    const nextHistorial = [demoLocal, ...historialRef.current];
    const nextExpandidos = { ...proyectosExpandidos, [demoLocal.id]: true };
    const nextDocId = demoLocal.ultimoDocumento?.id || null;
    setHistorial(nextHistorial);
    historialRef.current = nextHistorial;
    setConversacionActivaId(demoLocal.id);
    setProyectosExpandidos(nextExpandidos);
    setDocumentoEnfocadoId(nextDocId);
    void sincronizarProyectoCompleto({
      proyecto: demoLocal,
      nextHistorial,
      nextConversacionActivaId: demoLocal.id,
      nextDocumentoEnfocadoId: nextDocId,
      nextProyectosExpandidos: nextExpandidos,
      conflictStrategy: 'overwrite',
    }).then((res) => {
      if (res.ok) {
        setAvisoExito('Proyecto demostrativo guardado en tu cuenta.');
        setTimeout(() => setAvisoExito(null), 3500);
      }
    });
  };

  /**
   * Llamada resiliente al endpoint /api/generar-documento con AbortController
   * y desbloqueo inmediato de `isGenerating` ante errores 503/429.
   */
  const invocarMotorCurricularAPI = async (
    payload: ParametrosPlanificacionCNEB
  ): Promise<DocumentoCurricularCNEB> => {
    try {
      const response = await fetchGeneracionDocumento(payload);

      let result: {
        ok?: boolean;
        success?: boolean;
        documento?: DocumentoCurricularCNEB;
        data?: DocumentoCurricularCNEB;
        error?: string;
        message?: string;
        debugError?: string;
        diagnosticoClaves?: {
          GEMINI: string;
          GROQ: string;
          OPENROUTER: string;
        };
        detalles?: string[];
        erroresCampos?: Record<string, string>;
      };

      try {
        result = await response.json();
      } catch {
        setIsGenerating(false);
        setProgresoGeneracionTexto(null);
        throw new Error(MENSAJE_ALTA_DEMANDA_503);
      }

      // Los diagnósticos técnicos se registran en el servidor; no se muestran al docente.
      setDebugErrorDetalle(null);

      if (response.status === 503 || response.status === 429) {
        setIsGenerating(false);
        setProgresoGeneracionTexto(null);
        throw new Error(result.error || result.message || MENSAJE_ALTA_DEMANDA_503);
      }

      const docRecibido = result.documento || result.data;
      if (!response.ok || (!result.ok && !result.success) || !docRecibido) {
        setIsGenerating(false);
        setProgresoGeneracionTexto(null);
        const mensajeError =
          result.detalles?.length
            ? result.detalles.join(' · ')
            : result.error || result.message || MENSAJE_ALTA_DEMANDA_503;
        const errValidacion = new Error(mensajeError) as Error & {
          detalles?: string[];
          erroresCampos?: Record<string, string>;
          status?: number;
        };
        errValidacion.detalles = result.detalles;
        errValidacion.erroresCampos = result.erroresCampos;
        errValidacion.status = response.status;
        throw errValidacion;
      }

      setDebugErrorDetalle(null);
      docRecibido.nivelEducativo = payload.nivel || 'Primaria';
      return docRecibido;
    } catch (error: unknown) {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
      if (
        error instanceof Error &&
        (error.name === 'AbortError' || error.message.toUpperCase().includes('ABORT'))
      ) {
        throw new Error(MENSAJE_ALTA_DEMANDA_503);
      }
      throw error instanceof Error ? error : new Error(MENSAJE_ALTA_DEMANDA_503);
    }
  };

  /**
   * Construye el contexto pedagógico de continuidad de rama:
   * Incluye los datos de la Matriz PCA, la Unidad Didáctica padre y el listado
   * de las Sesiones previas (1..X-1) de esa Unidad para garantizar coherencia total.
   */
  const construirContextoContinuidadDeRama = (
    conv: ConversacionPlanificacion,
    unidadNum: number,
    sesionNum?: number
  ): {
    pcaDoc?: DocumentoCurricularCNEB;
    unidadExistente?: DocumentoCurricularCNEB;
    itemUnidadEnPCA?: DocumentoCurricularCNEB['secuenciaDidactica'][number];
    sesionesSugeridasContexto?: SesionSugeridaItem[];
    sesionSugeridaActual?: SesionSugeridaItem;
    contextoContinuidadRama: string;
    matrizCurricularUnidadPadre?: NonNullable<ParametrosPlanificacionCNEB['matrizCurricularUnidadPadre']>;
  } => {
    const arbol = construirArbolDeRamas(conv);
    const pcaDoc = arbol.pcaPrincipal?.documento;
    const nodoUnidad = arbol.unidades.find((u) => u.unidadNumero === unidadNum);
    const unidadExistente = nodoUnidad?.documento;

    const itemUnidadEnPCA =
      pcaDoc?.secuenciaDidactica.find((it, idx) => idx + 1 === unidadNum) ||
      pcaDoc?.secuenciaDidactica[0];

    const sesionesSugeridasContexto: SesionSugeridaItem[] | undefined =
      unidadExistente?.secuenciaDidactica.map((s, idx) => ({
        numero: `Sesión ${idx + 1}`,
        titulo: s.titulo,
        proposito: s.proposito || s.actividadesEstrategicas.join(' '),
        duracion: s.duracion || '90 minutos',
      })) || itemUnidadEnPCA?.sesionesSugeridas;

    const sesionSugeridaActual = sesionNum
      ? sesionesSugeridasContexto?.[sesionNum - 1]
      : undefined;

    const bloquesContexto: string[] = [];

    if (pcaDoc) {
      bloquesContexto.push(
        `PROYECTO PCA PRINCIPAL: "${pcaDoc.tituloDocumento}" (${pcaDoc.datosInformativos.gradoYSeccion} - ${pcaDoc.datosInformativos.areaCurricular}).`
      );
    }

    if (unidadExistente) {
      bloquesContexto.push(
        `UNIDAD DIDÁCTICA PADRE (Unidad ${unidadNum}): "${unidadExistente.tituloDocumento}". Reto de la Unidad: ${unidadExistente.situacionSignificativa.retoPedagogico}. Producto integrador: ${unidadExistente.situacionSignificativa.productoIntegrador}.`
      );
    } else if (itemUnidadEnPCA) {
      bloquesContexto.push(
        `UNIDAD DIDÁCTICA PADRE EN MATRIZ PCA (Unidad ${unidadNum}): "${itemUnidadEnPCA.titulo}". Propósito: ${
          itemUnidadEnPCA.proposito || itemUnidadEnPCA.actividadesEstrategicas.join(' ')
        }. Producto previsto: ${itemUnidadEnPCA.productoOEvidencia}.`
      );
    }

    // Si estamos generando una Sesión X, incluir las sesiones previas (1..X-1) ya creadas en el árbol
    if (sesionNum && nodoUnidad && nodoUnidad.sesionesHijas.length > 0) {
      const previas = nodoUnidad.sesionesHijas.filter((s) => s.sesionNumero < sesionNum);
      if (previas.length > 0) {
        const resumenPrevias = previas
          .map(
            (p) =>
              `- Sesión ${p.sesionNumero} ("${p.documento.tituloDocumento}"): Producto/Evidencia trabajada: ${p.documento.situacionSignificativa.productoIntegrador}`
          )
          .join('\n');
        bloquesContexto.push(
          `SESIONES PREVIAS YA DESARROLLADAS EN ESTA UNIDAD ${unidadNum} (mantener progresión didáctica sin repetir actividades):\n${resumenPrevias}`
        );
      }
    }

    // Si hay unidades previas creadas y estamos generando la Unidad N+1
    if (!sesionNum && arbol.unidades.length > 0) {
      const unidadesPrevias = arbol.unidades.filter((u) => u.unidadNumero < unidadNum);
      if (unidadesPrevias.length > 0) {
        const resumenUnidades = unidadesPrevias
          .map((u) => `- Unidad ${u.unidadNumero}: "${u.documento.tituloDocumento}"`)
          .join('\n');
        bloquesContexto.push(
          `UNIDADES DIDÁCTICAS PREVIAS DEL PROYECTO:\n${resumenUnidades}`
        );
      }
    }

    return {
      pcaDoc,
      unidadExistente,
      itemUnidadEnPCA,
      sesionesSugeridasContexto,
      sesionSugeridaActual,
      matrizCurricularUnidadPadre: unidadExistente?.propositosAprendizaje?.length
        ? {
            unidadNumero: unidadNum,
            tituloUnidad: unidadExistente.tituloDocumento,
            propositosAprendizaje: unidadExistente.propositosAprendizaje.map((item) => ({
              competencia: item.competencia,
              capacidades: [...item.capacidades],
              estandarCiclo: item.estandarCiclo,
              desempenosPrecisados: [...item.desempenosPrecisados],
              criteriosEvaluacion: [...item.criteriosEvaluacion],
              evidenciaAprendizaje: item.evidenciaAprendizaje,
              instrumentoEvaluacion: item.instrumentoEvaluacion,
            })),
          }
        : undefined,
      contextoContinuidadRama: bloquesContexto.join('\n\n'),
    };
  };

  /**
   * Crear un Nuevo Proyecto PCA desde el configurador curricular:
   * Genera la Matriz Maestra PCA Anual individualmente con IA para iniciar
   * la planificación curricular progresiva (PCA -> Unidad Didáctica -> Sesión).
   */
  const handleCrearNuevoProyectoPCA = async (e: React.FormEvent, seleccionCurricular: ParametrosPlanificacionCNEB['seleccionCurricular'] | null, detallesDocumento: NonNullable<ParametrosPlanificacionCNEB['detallesDocumento']>) => {
    e.preventDefault();
    if (bloqueoRetroalimentacionActivo) {
      mostrarAvisoBloqueoRetroalimentacion();
      return;
    }
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    if (nivel === 'Inicial') {
      return;
    }

    const requestId = ++configuradorRequestSeqRef.current;
    const valoresEnviados: SnapshotValidacionPCA = {
      diagnostico: diagnostico.trim(),
      contexto: contexto.trim(),
      periodo: periodo.trim(),
    };
    setIsGenerating(true);
    setErrorNotificacion(null);
    setErrorModalConfigurador(null);
    const tipoGeneracion = tareaEnfoqueModal === 'unidad' ? 'UNIDAD' : tareaEnfoqueModal === 'sesion' ? 'SESION' : 'PCA';
    const nombreTipo = tipoGeneracion === 'UNIDAD' ? 'Unidad Didáctica' : tipoGeneracion === 'SESION' ? 'Sesión de Aprendizaje' : 'Matriz Maestra PCA Anual';
    setProgresoGeneracionTexto(`Diseñando tu ${nombreTipo} de ${area} para ${grado}...`);

    const payloadBase: ParametrosPlanificacionCNEB = {
      tipoDocumento: tareaEnfoqueModal === 'unidad' ? 'UNIDAD' : tareaEnfoqueModal === 'sesion' ? 'SESION' : 'PCA',
      nivel,
      grado,
      area,
      periodo,
      diagnostico: diagnostico.trim(),
      contexto: contexto.trim(),
      institucion:
        institucion.trim() ||
        (nivel === 'Primaria' ? 'I.E. N.° 1145 República de Colombia' : 'Institución Educativa'),
      dre: dre.trim() || 'DRE Lima Metropolitana',
      ugel: ugel.trim() || 'UGEL correspondiente',
      docente: docente.trim() || `Docente de Educación ${nivel}`,
      director: director.trim() || 'Director(a) de la I.E.',
      ...(seleccionCurricular ? { seleccionCurricular } : {}),
      ...(tipoGeneracion !== 'PCA' ? { tituloPersonalizado: detallesDocumento.titulo, detallesDocumento } : {}),
    };

    try {
      const docPCA = await invocarMotorCurricularAPI(payloadBase);
      docPCA.nivelEducativo = nivel;
      if (nivel === 'Primaria' && seleccionCurricular) {
        docPCA.seleccionCurricular = seleccionCurricular;
      }
      if (tipoGeneracion === 'UNIDAD' && !docPCA.unidadNumero) {
        docPCA.unidadNumero = 1;
      }
      if (tipoGeneracion === 'SESION' && !docPCA.sesionNumero) {
        docPCA.sesionNumero = 1;
      }
      const nuevoProyectoId = `proj-${tipoGeneracion.toLowerCase()}-${Date.now()}`;
      const horaActual = new Date().toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const msgUsuario: MensajeChatCNEB = {
        id: `msg-u-${Date.now()}`,
        rol: 'user',
        contenidoTexto: `Generar ${nombreTipo} para ${grado} en el área de ${area}.`,
        fecha: `Hoy, ${horaActual}`,
      };

      const msgPCA: MensajeChatCNEB = {
        id: `msg-a-pca-${Date.now() + 1}`,
        rol: 'assistant',
        contenidoTexto: `Aquí tienes tu ${nombreTipo} de ${area} para ${grado}.`,
        fecha: `Hoy, ${horaActual}`,
        documento: docPCA,
        etiquetaRama: nombreTipo,
      };

      const nuevaConvInicial: ConversacionPlanificacion = {
        id: nuevoProyectoId,
        tituloSidebar: `${nombreTipo} — ${nivel} · ${formatearGradoCorto(grado)} · ${area}`,
        fechaActualizacion: new Date().toISOString(),
        parametrosBase: payloadBase,
        mensajes: [msgUsuario, msgPCA],
        ultimoDocumento: docPCA,
      };

      const nextHistorial = [nuevaConvInicial, ...historialRef.current];
      const nextExpandidos = { ...proyectosExpandidos, [nuevoProyectoId]: true };
      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      setConversacionActivaId(nuevoProyectoId);
      setProyectosExpandidos(nextExpandidos);
      // Mantener la vista de origen como fondo y abrir el documento recién generado.
      setDocumentoEnfocadoId(docPCA.id);
      configuradorRequestSeqRef.current += 1;
      setErrorModalConfigurador(null);
      setModalConfiguradorAbierto(false);
      setPanelDocumentoAbierto(true);
      setPanelDocumentoExpandido(true);
      setAsistenteAbierto(false);

      registrarDocumentoNuevoConControlFeedback(docPCA);
      void sincronizarDocumentoYWorkspace({
        doc: docPCA,
        proyecto: nuevaConvInicial,
        nextHistorial,
        nextConversacionActivaId: nuevoProyectoId,
        nextDocumentoEnfocadoId: docPCA.id,
        nextProyectosExpandidos: nextExpandidos,
      });
    } catch (err) {
      if (configuradorRequestSeqRef.current === requestId) {
        const errApi = err as Error & {
          detalles?: string[];
          erroresCampos?: Record<string, string>;
        };
        const mensaje =
          err instanceof Error ? err.message : MENSAJE_ALTA_DEMANDA_503;
        setErrorModalConfigurador({
          mensaje,
          detalles: errApi?.detalles,
          erroresCampos: errApi?.erroresCampos,
          timestamp: Date.now(),
          requestId,
          valoresEnviados,
        });
      }
    } finally {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
    }
  };

  const handleGenerarPlanificacionContexto = async (
    payloadCtx: ContextPlanningInputInicialV1
  ) => {
    if (isGenerating || bloqueoRetroalimentacionActivo) return;
    setErrorNotificacion(null);
    setIsGenerating(true);
    setProgresoGeneracionTexto('Generando Planificación de Contexto (Inicial · Ciclo I)…');
    try {
      const response = await fetchGeneracionDocumento({
        tipoDocumento: 'PLANIFICACION_CONTEXTO',
        nivelEducativo: 'Inicial',
        ciclo: 'I',
        ...payloadCtx,
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok || !json?.documento) {
        throw new Error(
          json?.detalles?.join(' · ') ||
            json?.error ||
            'No se pudo generar la Planificación de Contexto.'
        );
      }
      const docCtx = json.documento as DocumentoCurricularCNEB;
      docCtx.tipoDocumento = 'PLANIFICACION_CONTEXTO';
      docCtx.nivelEducativo = 'Inicial';

      const nuevoProyectoId = `proj-contexto-${Date.now()}`;
      const horaActual = new Date().toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const parametrosCtx: ParametrosPlanificacionCNEB = {
        tipoDocumento: 'PLANIFICACION_CONTEXTO',
        nivel: 'Inicial',
        grado: `Ciclo I (Cuna) — ${payloadCtx.nombreGrupoAula}`,
        area: 'Planificación de Contexto',
        periodo: payloadCtx.periodo || 'Periodo en curso',
        diagnostico: payloadCtx.caracteristicasGrupo,
        contexto: payloadCtx.espacioEducativo,
        institucion: payloadCtx.institucionEducativa,
        docente: payloadCtx.docente,
      };
      const msgUsuario: MensajeChatCNEB = {
        id: `msg-u-ctx-${Date.now()}`,
        rol: 'user',
        contenidoTexto: `Generar Planificación de Contexto para ${payloadCtx.nombreGrupoAula} (Inicial · Ciclo I).`,
        fecha: `Hoy, ${horaActual}`,
      };
      const msgAsistente: MensajeChatCNEB = {
        id: `msg-a-ctx-${Date.now() + 1}`,
        rol: 'assistant',
        contenidoTexto: `Aquí tienes tu Planificación de Contexto para ${payloadCtx.nombreGrupoAula} (Inicial · Ciclo I - Cuna).`,
        fecha: `Hoy, ${horaActual}`,
        documento: docCtx,
        etiquetaRama: 'Planificación de Contexto',
      };
      const nuevaConvCtx: ConversacionPlanificacion = {
        id: nuevoProyectoId,
        tituloSidebar: `Planificación de Contexto — ${payloadCtx.nombreGrupoAula}`,
        fechaActualizacion: new Date().toISOString(),
        parametrosBase: parametrosCtx,
        mensajes: [msgUsuario, msgAsistente],
        ultimoDocumento: docCtx,
      };

      const nextHistorial = [nuevaConvCtx, ...historialRef.current];
      const nextExpandidos = { ...proyectosExpandidos, [nuevoProyectoId]: true };
      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      setConversacionActivaId(nuevoProyectoId);
      setProyectosExpandidos(nextExpandidos);
      setDocumentoEnfocadoId(docCtx.id);
      setModalPlanificacionContextoAbierto(false);
      setPanelDocumentoAbierto(true);
      setPanelDocumentoExpandido(true);
      setAsistenteAbierto(false);

      registrarDocumentoNuevoConControlFeedback(docCtx);
      void sincronizarDocumentoYWorkspace({
        doc: docCtx,
        proyecto: nuevaConvCtx,
        nextHistorial,
        nextConversacionActivaId: nuevoProyectoId,
        nextDocumentoEnfocadoId: docCtx.id,
        nextProyectosExpandidos: nextExpandidos,
      });
    } catch (err) {
      setErrorNotificacion(
        err instanceof Error
          ? err.message
          : 'No se pudo generar la Planificación de Contexto.'
      );
    } finally {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
    }
  };

  const handleGenerarDocumentoInicialJardin = async (payload: JardinPlanningInputV1) => {
    if (isGenerating || bloqueoRetroalimentacionActivo) return;
    const requestId = ++configuradorRequestSeqRef.current;
    const valoresEnviados: SnapshotValidacionPCA = {
      diagnostico: payload.necesidadesAprendizaje.trim(),
      contexto: payload.contexto.trim(),
      periodo: payload.periodo.trim(),
    };
    setErrorNotificacion(null);
    setErrorModalConfigurador(null);
    setIsGenerating(true);
    setProgresoGeneracionTexto(
      `Generando ${payload.tipoDocumento} — Jardín (Inicial · Ciclo II · ${payload.edad})…`
    );
    try {
      const response = await fetchGeneracionDocumento(payload);
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok || !json?.documento) {
        const errApi = new Error(
          json?.detalles?.join(' · ') ||
            json?.error ||
            'No se pudo generar la planificación de Jardín (Inicial · Ciclo II).'
        ) as Error & { detalles?: string[]; erroresCampos?: Record<string, string> };
        errApi.detalles = Array.isArray(json?.detalles) ? json.detalles : undefined;
        errApi.erroresCampos =
          json?.erroresCampos && typeof json.erroresCampos === 'object'
            ? json.erroresCampos
            : undefined;
        throw errApi;
      }

      const docJardin = json.documento as DocumentoCurricularCNEB;
      docJardin.nivelEducativo = 'Inicial';
      docJardin.tipoDocumento = payload.tipoDocumento;
      if (payload.tipoDocumento === 'UNIDAD' && !docJardin.unidadNumero) {
        docJardin.unidadNumero = 1;
      }
      if (payload.tipoDocumento === 'SESION' && !docJardin.sesionNumero) {
        docJardin.sesionNumero = 1;
      }

      const nuevoProyectoId = `proj-jardin-${payload.tipoDocumento.toLowerCase()}-${Date.now()}`;
      const horaActual = new Date().toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const parametrosJardin: ParametrosPlanificacionCNEB = {
        tipoDocumento: payload.tipoDocumento,
        nivel: 'Inicial',
        grado: payload.edad,
        area: payload.area,
        periodo: payload.periodo,
        diagnostico: payload.necesidadesAprendizaje,
        contexto: payload.contexto,
        institucion: payload.institucion,
        dre: payload.dre,
        ugel: payload.ugel,
        docente: payload.docente,
        director: payload.director,
      };
      const etiqueta =
        payload.tipoDocumento === 'PCA'
          ? 'PCA · Jardín (Ciclo II)'
          : payload.tipoDocumento === 'UNIDAD'
            ? 'Unidad · Jardín (Ciclo II)'
            : 'Sesión · Jardín (Ciclo II)';
      const msgUsuario: MensajeChatCNEB = {
        id: `msg-u-jar-${Date.now()}`,
        rol: 'user',
        contenidoTexto: `Generar ${payload.tipoDocumento} para ${payload.area} (${payload.edad} — Inicial · Ciclo II).`,
        fecha: `Hoy, ${horaActual}`,
      };
      const advertenciasDocente = filtrarAdvertenciasParaDocente(json.advertencias);
      const msgAsistente: MensajeChatCNEB = {
        id: `msg-a-jar-${Date.now() + 1}`,
        rol: 'assistant',
        contenidoTexto: `Aquí tienes tu ${payload.tipoDocumento} de ${payload.area} para ${payload.edad} (Inicial · Ciclo II - Jardín).${
          advertenciasDocente.length > 0
            ? `\n\nAvisos curriculares:\n- ${advertenciasDocente.join('\n- ')}`
            : ''
        }`,
        fecha: `Hoy, ${horaActual}`,
        documento: docJardin,
        etiquetaRama: etiqueta,
      };
      const nuevaConvJardin: ConversacionPlanificacion = {
        id: nuevoProyectoId,
        tituloSidebar: `${payload.tipoDocumento} Jardín — ${payload.area} (${payload.edad})`,
        fechaActualizacion: new Date().toISOString(),
        parametrosBase: parametrosJardin,
        mensajes: [msgUsuario, msgAsistente],
        ultimoDocumento: docJardin,
      };

      const nextHistorial = [nuevaConvJardin, ...historialRef.current];
      const nextExpandidos = { ...proyectosExpandidos, [nuevoProyectoId]: true };
      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      setConversacionActivaId(nuevoProyectoId);
      setProyectosExpandidos(nextExpandidos);
      setDocumentoEnfocadoId(docJardin.id);
      configuradorRequestSeqRef.current += 1;
      setErrorModalConfigurador(null);
      setModalConfiguradorAbierto(false);
      setPanelDocumentoAbierto(true);
      setPanelDocumentoExpandido(true);
      setAsistenteAbierto(false);

      registrarDocumentoNuevoConControlFeedback(docJardin);
      void sincronizarDocumentoYWorkspace({
        doc: docJardin,
        proyecto: nuevaConvJardin,
        nextHistorial,
        nextConversacionActivaId: nuevoProyectoId,
        nextDocumentoEnfocadoId: docJardin.id,
        nextProyectosExpandidos: nextExpandidos,
      });
    } catch (err) {
      if (configuradorRequestSeqRef.current === requestId) {
        const errApi = err as Error & {
          detalles?: string[];
          erroresCampos?: Record<string, string>;
        };
        setErrorModalConfigurador({
          mensaje:
            err instanceof Error
              ? err.message
              : 'No se pudo generar la planificación de Jardín (Inicial · Ciclo II).',
          detalles: errApi?.detalles,
          erroresCampos: errApi?.erroresCampos,
          timestamp: Date.now(),
          requestId,
          valoresEnviados,
        });
      }
    } finally {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
    }
  };

  const handleGenerarDocumentoSecundaria = async (payload: SecundariaPlanningInputV1) => {
    if (isGenerating || bloqueoRetroalimentacionActivo) return;
    const requestId = ++configuradorRequestSeqRef.current;
    const valoresEnviados: SnapshotValidacionPCA = {
      diagnostico: payload.necesidadesAprendizaje.trim(),
      contexto: payload.contexto.trim(),
      periodo: payload.periodo.trim(),
    };
    setErrorNotificacion(null);
    setErrorModalConfigurador(null);
    setIsGenerating(true);
    setProgresoGeneracionTexto(
      `Generando ${payload.tipoDocumento} — Educación Secundaria (Ciclo ${payload.ciclo} · ${payload.grado})…`
    );
    try {
      const response = await fetchGeneracionDocumento(payload);
      const json = await response.json().catch(() => ({}));
      if (!response.ok || !json?.ok || !json?.documento) {
        const errApi = new Error(
          json?.detalles?.join(' · ') ||
            json?.error ||
            'No se pudo generar la planificación de Educación Secundaria.'
        ) as Error & { detalles?: string[]; erroresCampos?: Record<string, string> };
        errApi.detalles = Array.isArray(json?.detalles) ? json.detalles : undefined;
        errApi.erroresCampos =
          json?.erroresCampos && typeof json.erroresCampos === 'object'
            ? json.erroresCampos
            : undefined;
        throw errApi;
      }

      const docSec = json.documento as DocumentoCurricularCNEB;
      docSec.nivelEducativo = 'Secundaria';
      docSec.tipoDocumento = payload.tipoDocumento;
      if (payload.tipoDocumento === 'UNIDAD' && !docSec.unidadNumero) {
        docSec.unidadNumero = 1;
      }
      if (payload.tipoDocumento === 'SESION' && !docSec.sesionNumero) {
        docSec.sesionNumero = 1;
      }

      const nuevoProyectoId = `proj-sec-${payload.tipoDocumento.toLowerCase()}-${Date.now()}`;
      const horaActual = new Date().toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const parametrosSec: ParametrosPlanificacionCNEB = {
        tipoDocumento: payload.tipoDocumento,
        nivel: 'Secundaria',
        grado: payload.grado,
        area: payload.area,
        periodo: payload.periodo,
        diagnostico: payload.necesidadesAprendizaje,
        contexto: payload.contexto,
        institucion: payload.institucion,
        dre: payload.dre,
        ugel: payload.ugel,
        docente: payload.docente,
        director: payload.director,
      };
      const etiqueta =
        payload.tipoDocumento === 'PCA'
          ? `PCA · Secundaria (Ciclo ${payload.ciclo})`
          : payload.tipoDocumento === 'UNIDAD'
            ? `Unidad · Secundaria (Ciclo ${payload.ciclo})`
            : `Sesión · Secundaria (Ciclo ${payload.ciclo})`;
      const msgUsuario: MensajeChatCNEB = {
        id: `msg-u-sec-${Date.now()}`,
        rol: 'user',
        contenidoTexto: `Generar ${payload.tipoDocumento} para ${payload.area} (${payload.grado} — Ciclo ${payload.ciclo}).`,
        fecha: `Hoy, ${horaActual}`,
      };
      const advertenciasDocente = filtrarAdvertenciasParaDocente(json.advertencias);
      const msgAsistente: MensajeChatCNEB = {
        id: `msg-a-sec-${Date.now() + 1}`,
        rol: 'assistant',
        contenidoTexto: `Aquí tienes tu ${payload.tipoDocumento} de ${payload.area} para ${payload.grado} (Educación Secundaria · Ciclo ${payload.ciclo}).${
          advertenciasDocente.length > 0
            ? `\n\nAvisos curriculares:\n- ${advertenciasDocente.join('\n- ')}`
            : ''
        }`,
        fecha: `Hoy, ${horaActual}`,
        documento: docSec,
        etiquetaRama: etiqueta,
      };
      const nuevaConvSec: ConversacionPlanificacion = {
        id: nuevoProyectoId,
        tituloSidebar: `${payload.tipoDocumento} Secundaria — ${payload.area} (${payload.grado})`,
        fechaActualizacion: new Date().toISOString(),
        parametrosBase: parametrosSec,
        mensajes: [msgUsuario, msgAsistente],
        ultimoDocumento: docSec,
      };

      const nextHistorial = [nuevaConvSec, ...historialRef.current];
      const nextExpandidos = { ...proyectosExpandidos, [nuevoProyectoId]: true };
      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      setConversacionActivaId(nuevoProyectoId);
      setProyectosExpandidos(nextExpandidos);
      setDocumentoEnfocadoId(docSec.id);
      configuradorRequestSeqRef.current += 1;
      setErrorModalConfigurador(null);
      setModalConfiguradorAbierto(false);
      setPanelDocumentoAbierto(true);
      setPanelDocumentoExpandido(true);
      setAsistenteAbierto(false);

      registrarDocumentoNuevoConControlFeedback(docSec);
      void sincronizarDocumentoYWorkspace({
        doc: docSec,
        proyecto: nuevaConvSec,
        nextHistorial,
        nextConversacionActivaId: nuevoProyectoId,
        nextDocumentoEnfocadoId: docSec.id,
        nextProyectosExpandidos: nextExpandidos,
      });
    } catch (err) {
      if (configuradorRequestSeqRef.current === requestId) {
        const errApi = err as Error & {
          detalles?: string[];
          erroresCampos?: Record<string, string>;
        };
        setErrorModalConfigurador({
          mensaje:
            err instanceof Error
              ? err.message
              : 'No se pudo generar la planificación de Educación Secundaria.',
          detalles: errApi?.detalles,
          erroresCampos: errApi?.erroresCampos,
          timestamp: Date.now(),
          requestId,
          valoresEnviados,
        });
      }
    } finally {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
    }
  };

  const construirPayloadSecundariaDerivado = (params: {
    tipoDocumento: 'UNIDAD' | 'SESION';
    conv: ConversacionPlanificacion;
    docOrigen?: DocumentoCurricularCNEB;
    pcaDoc?: DocumentoCurricularCNEB;
    unidadNumero?: number;
    sesionNumero?: number;
    periodoDerivado: string;
    contextoContinuidadRama?: string;
    parentDocumentoId?: string;
    pcaOrigenId?: string;
    instruccionRegeneracion?: string;
    detallesDocumento?: SecundariaPlanningInputV1['detallesDocumento'];
  }): SecundariaPlanningInputV1 | null => {
    const base = params.conv.parametrosBase;
    const docOrigen = params.docOrigen;
    const pcaDoc = params.pcaDoc;
    const selExistente =
      docOrigen?.seleccionCurricularSecundaria ||
      pcaDoc?.seleccionCurricularSecundaria ||
      null;
    const areaRef =
      selExistente?.areaId ||
      docOrigen?.datosInformativos?.areaCurricular ||
      pcaDoc?.datosInformativos?.areaCurricular ||
      base.area;
    const areaObj = getSecundariaAreaByIdOrName(areaRef);
    const gradeNum =
      selExistente?.gradeNumber ||
      normalizeSecundariaGradeNumber(docOrigen?.datosInformativos?.gradoYSeccion) ||
      normalizeSecundariaGradeNumber(pcaDoc?.datosInformativos?.gradoYSeccion) ||
      normalizeSecundariaGradeNumber(base.grado);
    const gradeLabel = gradeNum ? normalizeSecundariaGradeLabel(gradeNum) : null;
    const ciclo = gradeNum ? getSecundariaCycleForGrade(gradeNum) : null;
    if (!areaObj || !gradeNum || !gradeLabel || !ciclo) return null;

    const meta = getSecundariaCatalogRefMeta();
    const seleccionCurricularSecundaria =
      selExistente && selExistente.catalogId === 'CNEB-SECUNDARIA'
        ? {
            ...selExistente,
            cycle: ciclo,
            grade: gradeLabel,
            gradeNumber: gradeNum,
            areaId: areaObj.id,
            areaName: areaObj.name,
          }
        : {
            catalogId: 'CNEB-SECUNDARIA' as const,
            catalogVersion: meta.catalogVersion,
            catalogStatus: meta.status,
            operationalStatus: meta.operationalStatus,
            documentaryAuditStatus: meta.documentaryAuditStatus,
            cycle: ciclo,
            grade: gradeLabel,
            gradeNumber: gradeNum,
            areaId: areaObj.id,
            areaName: areaObj.name,
            competencies: getSecundariaCompetenciesByArea(areaObj.id).slice(0, 1).map((comp) => ({
              catalogId: 'CNEB-SECUNDARIA' as const,
              catalogVersion: meta.catalogVersion,
              cycle: ciclo,
              areaId: areaObj.id,
              competencyId: comp.id,
              competencyName: comp.name,
              grade: gradeLabel,
              gradeNumber: gradeNum,
              capacities: comp.capacities.map((c) => c.name),
              standardText: comp.standardsByCycle[ciclo]?.description ?? null,
              performances: getSecundariaPerformancesByGrade(comp.id, gradeNum).map((p) => ({
                text: p.text,
                ...(p.example ? { example: p.example } : {}),
                ...(p.examples ? { examples: p.examples } : {}),
                ...(p.note ? { note: p.note } : {}),
                ...(typeof p.printedPage === 'number' ? { printedPage: p.printedPage } : {}),
                ...(typeof p.pdfPage === 'number' ? { pdfPage: p.pdfPage } : {}),
              })),
            })),
            transversalCompetencyIds: [],
          };

    const contextoTexto = (
      base.contexto ||
      docOrigen?.situacionSignificativa?.contextoReal ||
      pcaDoc?.situacionSignificativa?.contextoReal ||
      'Contexto escolar de Educación Secundaria.'
    ).padEnd(15, ' ');
    const necesidadesTexto = (
      base.diagnostico ||
      docOrigen?.descripcionGeneralYCaracterizacion ||
      pcaDoc?.descripcionGeneralYCaracterizacion ||
      'Necesidades de aprendizaje identificadas en el grupo.'
    ).padEnd(15, ' ');

    return {
      tipoDocumento: params.tipoDocumento,
      nivel: 'Secundaria',
      ciclo,
      grado: gradeLabel,
      gradoNumero: gradeNum,
      areaId: areaObj.id,
      area: areaObj.name,
      periodo: params.periodoDerivado || base.periodo || 'Año lectivo vigente',
      contexto: contextoTexto,
      necesidadesAprendizaje: necesidadesTexto,
      institucion: base.institucion || docOrigen?.datosInformativos?.institucionEducativa || 'I.E. de Educación Secundaria',
      dre: base.dre || docOrigen?.datosInformativos?.dre || 'DRE correspondiente',
      ugel: base.ugel || docOrigen?.datosInformativos?.ugel || 'UGEL correspondiente',
      docente: base.docente || docOrigen?.datosInformativos?.docenteResponsable || 'Docente del área',
      director: base.director || docOrigen?.datosInformativos?.directorIE || 'Dirección de la I.E.',
      ...(params.detallesDocumento ? { detallesDocumento: params.detallesDocumento } : {}),
      seleccionCurricularSecundaria,
      ...(params.unidadNumero ? { unidadNumero: params.unidadNumero } : {}),
      ...(params.sesionNumero ? { sesionNumero: params.sesionNumero } : {}),
      ...(params.parentDocumentoId ? { parentDocumentoId: params.parentDocumentoId } : {}),
      ...(params.pcaOrigenId ? { pcaOrigenId: params.pcaOrigenId } : {}),
      ...(params.contextoContinuidadRama ? { contextoContinuidadRama: params.contextoContinuidadRama } : {}),
      ...(params.instruccionRegeneracion ? { instruccionRegeneracion: params.instruccionRegeneracion } : {}),
    };
  };

  const construirPayloadInicialJardinDerivado = (params: {
    tipoDocumento: 'UNIDAD' | 'SESION';
    conv: ConversacionPlanificacion;
    docOrigen?: DocumentoCurricularCNEB;
    pcaDoc?: DocumentoCurricularCNEB;
    unidadNumero: number;
    sesionNumero?: number;
    periodoDerivado: string;
    contextoContinuidadRama: string;
    detallesDocumento?: JardinPlanningInputV1['detallesDocumento'];
    instruccionRegeneracion?: string;
    parentDocumentoId?: string;
    pcaOrigenId?: string;
    seleccionOverride?: SeleccionCurricularInicialCicloII | null;
  }): JardinPlanningInputV1 | null => {
    const {
      tipoDocumento,
      conv,
      docOrigen,
      pcaDoc,
      unidadNumero,
      sesionNumero,
      periodoDerivado,
      contextoContinuidadRama,
      detallesDocumento,
      instruccionRegeneracion,
      parentDocumentoId,
      pcaOrigenId,
      seleccionOverride,
    } = params;

    const infoOrigen = docOrigen?.datosInformativos || pcaDoc?.datosInformativos;
    const baseParams = conv.parametrosBase;
    const areaCandidate =
      seleccionOverride?.areaId ||
      seleccionOverride?.areaName ||
      docOrigen?.seleccionCurricularInicial?.areaId ||
      pcaDoc?.seleccionCurricularInicial?.areaId ||
      infoOrigen?.areaCurricular ||
      baseParams.area ||
      '';
    const gradoCandidate =
      seleccionOverride?.age ||
      docOrigen?.seleccionCurricularInicial?.age ||
      pcaDoc?.seleccionCurricularInicial?.age ||
      infoOrigen?.gradoYSeccion ||
      baseParams.grado ||
      '4 años';

    const selExistente =
      seleccionOverride ||
      extraerAlineacionHeredadaInicial({
        nivelObjetivo: 'Inicial',
        areaObjetivo: areaCandidate,
        gradoObjetivo: gradoCandidate,
        docOrigen,
        pcaDoc,
      });

    const edadNorm =
      selExistente?.age ||
      normalizeInicialCycleIIAge(gradoCandidate) ||
      '4 años';

    const areaObj = getInicialAreaByIdOrName('II', areaCandidate);
    if (!areaObj) return null;

    const meta = getInicialCatalogRefMeta();
    let seleccionCurricularInicial = selExistente;
    if (!seleccionCurricularInicial || seleccionCurricularInicial.competencies.length === 0) {
      const catII = getInicialCatalog('II');
      const compsArea = catII.competencies.filter((c) => c.areaId === areaObj.id);
      if (compsArea.length === 0) return null;
      seleccionCurricularInicial = {
        catalogId: 'CNEB-INICIAL',
        catalogVersion: meta.catalogVersion,
        catalogStatus: meta.status,
        cycle: 'II',
        service: 'Jardín',
        age: edadNorm,
        areaId: areaObj.id,
        areaName: areaObj.name,
        competencies: compsArea.slice(0, 2).map((comp) => {
          const perfs = getInicialPerformancesByAge(comp.id, edadNorm);
          const abs = getInicialPerformanceAbsences(comp.id, edadNorm);
          return {
            catalogId: 'CNEB-INICIAL',
            catalogVersion: meta.catalogVersion,
            cycle: 'II',
            areaId: areaObj.id,
            competencyId: comp.id,
            competencyName: comp.name,
            age: edadNorm,
            capacities: comp.capacities.map((c) => c.name),
            standardText: comp.standard?.text ?? null,
            performances: perfs.map((p) => ({
              text: p.text,
              ...(p.example ? { example: p.example } : {}),
              ...(p.printedPage ? { printedPage: p.printedPage } : {}),
              ...(p.pdfPage !== undefined ? { pdfPage: p.pdfPage } : {}),
            })),
            ...(perfs.length === 0 && abs[0]?.note ? { sourceAbsenceNote: abs[0].note } : {}),
          };
        }),
        transversalCompetencyIds: [],
      };
    }

    const contextoRaw =
      baseParams.contexto?.trim() ||
      docOrigen?.situacionSignificativa?.contextoReal?.trim() ||
      pcaDoc?.situacionSignificativa?.contextoReal?.trim() ||
      'Contexto del aula de Educación Inicial Ciclo II (Jardín) con sectores de juego y participación familiar.';
    const necesidadesRaw =
      baseParams.diagnostico?.trim() ||
      docOrigen?.descripcionGeneralYCaracterizacion?.trim() ||
      pcaDoc?.descripcionGeneralYCaracterizacion?.trim() ||
      'Necesidades de aprendizaje observadas en el grupo de Jardín respetando ritmos individuales.';

    return {
      tipoDocumento,
      nivel: 'Inicial',
      ciclo: 'II',
      servicio: 'Jardín',
      edad: seleccionCurricularInicial.age,
      areaId: seleccionCurricularInicial.areaId,
      area: seleccionCurricularInicial.areaName,
      periodo: periodoDerivado.trim().length >= 3 ? periodoDerivado.trim() : baseParams.periodo || 'Año lectivo en curso',
      contexto: contextoRaw.length >= 20 ? contextoRaw : `${contextoRaw} (aula de Jardín - Ciclo II)`,
      necesidadesAprendizaje: necesidadesRaw.length >= 20 ? necesidadesRaw : `${necesidadesRaw} (grupo Ciclo II - Jardín)`,
      institucion: infoOrigen?.institucionEducativa || baseParams.institucion || 'I.E.I. de Educación Inicial',
      dre: infoOrigen?.dre || baseParams.dre || 'DRE correspondiente',
      ugel: infoOrigen?.ugel || baseParams.ugel || 'UGEL correspondiente',
      docente: infoOrigen?.docenteResponsable || baseParams.docente || 'Docente de aula',
      director: infoOrigen?.directorIE || baseParams.director || 'Dirección de la I.E.I.',
      seleccionCurricularInicial,
      ...(detallesDocumento ? { detallesDocumento } : {}),
      ...(instruccionRegeneracion ? { instruccionRegeneracion } : {}),
      unidadNumero,
      ...(sesionNumero ? { sesionNumero } : {}),
      ...(parentDocumentoId ? { parentDocumentoId } : {}),
      ...(pcaOrigenId ? { pcaOrigenId } : {}),
      contextoContinuidadRama,
    };
  };

  const abrirModalHerenciaCurricular = (params: {
    modo: 'UNIDAD_DESDE_PCA' | 'SESION_DESDE_UNIDAD';
    conv: ConversacionPlanificacion;
    unidadNumero: number;
    sesionNumero?: number;
  }) => {
    const { modo, conv, unidadNumero, sesionNumero } = params;
    const { pcaDoc, unidadExistente } = construirContextoContinuidadDeRama(
      conv,
      unidadNumero,
      sesionNumero
    );
    const docOrigen = modo === 'SESION_DESDE_UNIDAD' ? unidadExistente || pcaDoc : pcaDoc;
    const nivelOrigen = normalizeLevel(
      docOrigen?.nivelEducativo || conv.parametrosBase.nivel || 'Primaria'
    );
    const gradoOrigen =
      docOrigen?.datosInformativos?.gradoYSeccion ||
      conv.parametrosBase.grado ||
      (nivelOrigen === 'Inicial' ? '4 años de Inicial' : nivelOrigen === 'Secundaria' ? '1.° de Secundaria' : '1.° de Primaria');
    const areaOrigen =
      docOrigen?.datosInformativos?.areaCurricular ||
      conv.parametrosBase.area ||
      'Personal Social';
    const gradoModal =
      nivelOrigen === 'Inicial'
        ? `${normalizeInicialCycleIIAge(gradoOrigen) || '4 años'} de Inicial`
        : gradoOrigen;

    const seleccionPrimaria =
      nivelOrigen === 'Primaria'
        ? extraerAlineacionHeredadaPrimaria({
            nivelObjetivo: 'Primaria',
            areaObjetivo: areaOrigen,
            gradoObjetivo: gradoOrigen,
            docOrigen,
            pcaDoc,
            seleccionBase: conv.parametrosBase.seleccionCurricular,
          })
        : null;
    const seleccionInicial =
      nivelOrigen === 'Inicial'
        ? extraerAlineacionHeredadaInicial({
            nivelObjetivo: 'Inicial',
            areaObjetivo: areaOrigen,
            gradoObjetivo: gradoOrigen,
            docOrigen,
            pcaDoc,
          })
        : null;

    const ctx: ContextoHeredadoConfigurador = {
      modo,
      proyectoId: conv.id,
      unidadNumero,
      ...(sesionNumero ? { sesionNumero } : {}),
      tituloOrigen:
        docOrigen?.tituloDocumento ||
        conv.tituloSidebar ||
        (modo === 'SESION_DESDE_UNIDAD' ? `Unidad Didáctica ${unidadNumero}` : 'Planificación Curricular Anual'),
      nivel: nivelOrigen,
      grado: gradoModal,
      area: seleccionPrimaria?.areaName || seleccionInicial?.areaName || areaOrigen,
      periodo: docOrigen?.datosInformativos?.periodoLectivo || conv.parametrosBase.periodo || '',
      institucion: docOrigen?.datosInformativos?.institucionEducativa || conv.parametrosBase.institucion || '',
      ugel: docOrigen?.datosInformativos?.ugel || conv.parametrosBase.ugel || '',
      docente: docOrigen?.datosInformativos?.docenteResponsable || conv.parametrosBase.docente || '',
      dre: docOrigen?.datosInformativos?.dre || conv.parametrosBase.dre || '',
      director: docOrigen?.datosInformativos?.directorIE || conv.parametrosBase.director || '',
      diagnostico: conv.parametrosBase.diagnostico || '',
      contexto: conv.parametrosBase.contexto || '',
      parentDocumentoId: modo === 'SESION_DESDE_UNIDAD' ? unidadExistente?.id || pcaDoc?.id : pcaDoc?.id,
      pcaOrigenId: pcaDoc?.id || unidadExistente?.pcaOrigenId,
      seleccionPrimaria,
      seleccionInicial,
    };

    setNivel(nivelOrigen);
    setGrado(gradoModal);
    setArea(ctx.area);
    setTareaEnfoqueModal(modo === 'UNIDAD_DESDE_PCA' ? 'unidad' : 'sesion');
    setContextoHeredadoModal(ctx);
    setModalConfiguradorAbierto(true);
  };

  /**
   * Generar o Regenerar in-place una Unidad Didáctica específica (1 a 8)
   * a partir de la Matriz Maestra PCA, permitiendo ajustar competencias compatibles.
   */
  const handleGenerarORegenerarUnidad = async (
    unidadNumero: number,
    instruccionOpcional?: string,
    preservacion?: ContextoPreservacionDocumento,
    proyectoOverride?: ConversacionPlanificacion,
    seleccionOverride?: {
      seleccionPrimaria?: SeleccionCurricularPrimaria | null;
      seleccionInicial?: SeleccionCurricularInicialCicloII | null;
    }
  ): Promise<boolean> => {
    const convObjetivo = proyectoOverride || conversacionActiva;
    if (!convObjetivo) return false;
    if (bloqueoRetroalimentacionActivo) {
      mostrarAvisoBloqueoRetroalimentacion();
      return false;
    }
    const lockKey = `${convObjetivo.id}:U${unidadNumero}`;
    if (isGenerating || generacionRamaEnCursoRef.current.has(lockKey)) {
      mostrarAvisoBloqueoMultitarea();
      return false;
    }

    const esCuna =
      convObjetivo.parametrosBase.tipoDocumento === 'PLANIFICACION_CONTEXTO' ||
      /ciclo\s*i\b|cuna/i.test(String(convObjetivo.parametrosBase.grado || ''));
    if (esCuna) {
      setNivel('Inicial');
      setModalPlanificacionContextoAbierto(true);
      return false;
    }

    generacionRamaEnCursoRef.current.add(lockKey);
    setModalGeneracionRama(true);
    setIsGenerating(true);
    setErrorNotificacion(null);
    setProgresoGeneracionTexto(
      `Desarrollando la Unidad Didáctica ${unidadNumero} con sus propósitos de aprendizaje y secuencia de sesiones...`
    );

    const { pcaDoc, unidadExistente, itemUnidadEnPCA, contextoContinuidadRama } =
      construirContextoContinuidadDeRama(convObjetivo, unidadNumero);

    const esRegeneracion = Boolean(unidadExistente);
    // La generación derivada desde una PCA importa automáticamente el contexto,
    // propósitos, competencias y alineación curricular. No se abre un modal intermedio.
    const esInicialCicloII =
      (pcaDoc?.nivelEducativo || unidadExistente?.nivelEducativo || convObjetivo.parametrosBase.nivel) === 'Inicial';
    const esSecundaria =
      !esInicialCicloII &&
      (pcaDoc?.nivelEducativo || unidadExistente?.nivelEducativo || convObjetivo.parametrosBase.nivel) === 'Secundaria';
    const horaActual = new Date().toLocaleTimeString('es-PE', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const msgUsuarioId = `msg-u-${Date.now()}`;
    const msgUsuario: MensajeChatCNEB = {
      id: msgUsuarioId,
      rol: 'user',
      contenidoTexto: esRegeneracion
        ? `Actualizar la Unidad Didáctica ${unidadNumero}${
            instruccionOpcional ? `: "${instruccionOpcional}"` : ''
          }.`
        : `Generar la Unidad Didáctica ${unidadNumero}${
            itemUnidadEnPCA ? ` ("${itemUnidadEnPCA.titulo}")` : ''
          } a partir de la Matriz Maestra PCA.`,
      fecha: `Hoy, ${horaActual}`,
    };

    setHistorial((prev) =>
      prev.map((c) =>
        c.id === convObjetivo.id
          ? { ...c, mensajes: [...c.mensajes, msgUsuario] }
          : c
      )
    );

    try {
      const parentId = pcaDoc?.id || unidadExistente?.parentDocumentoId;
      const pcaOrigenId = pcaDoc?.id || unidadExistente?.pcaOrigenId;
      const periodoUnidad = itemUnidadEnPCA
        ? `${itemUnidadEnPCA.faseOMomento} — Unidad Didáctica ${unidadNumero} (${itemUnidadEnPCA.duracion})`
        : `Unidad Didáctica ${unidadNumero}`;

      let nuevoDoc: DocumentoCurricularCNEB;

      if (esInicialCicloII) {
        const payloadInicial = construirPayloadInicialJardinDerivado({
          tipoDocumento: 'UNIDAD',
          conv: convObjetivo,
          docOrigen: unidadExistente || pcaDoc,
          pcaDoc,
          unidadNumero,
          periodoDerivado: periodoUnidad,
          contextoContinuidadRama,
          parentDocumentoId: parentId,
          pcaOrigenId,
          seleccionOverride: seleccionOverride?.seleccionInicial ?? null,
          instruccionRegeneracion: esRegeneracion
            ? instruccionOpcional || `Actualizar la Unidad Didáctica ${unidadNumero} manteniendo coherencia con la PCA.`
            : instruccionOpcional,
          detallesDocumento: {
            titulo: itemUnidadEnPCA?.titulo || `Unidad Didáctica ${unidadNumero}`,
            duracion: itemUnidadEnPCA?.duracion || '3 a 4 semanas',
            proposito: itemUnidadEnPCA?.proposito || itemUnidadEnPCA?.actividadesEstrategicas.join(' '),
            producto: itemUnidadEnPCA?.productoOEvidencia,
            situacionSignificativa: pcaDoc?.situacionSignificativa?.contextoReal,
          },
        });
        if (!payloadInicial) {
          throw new Error('No se encontró la estructura curricular CNEB-INICIAL Ciclo II para generar la Unidad.');
        }
        const response = await fetchGeneracionDocumento(payloadInicial);
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json?.ok || !json?.documento) {
          throw new Error(
            json?.detalles?.join(' · ') ||
              json?.error ||
              'No se pudo generar la Unidad Didáctica de Inicial Ciclo II.'
          );
        }
        nuevoDoc = json.documento as DocumentoCurricularCNEB;
        nuevoDoc.nivelEducativo = 'Inicial';
        nuevoDoc.tipoDocumento = 'UNIDAD';
      } else if (esSecundaria) {
        const payloadSec = construirPayloadSecundariaDerivado({
          tipoDocumento: 'UNIDAD',
          conv: convObjetivo,
          docOrigen: unidadExistente || pcaDoc,
          pcaDoc,
          unidadNumero,
          periodoDerivado: periodoUnidad,
          contextoContinuidadRama,
          parentDocumentoId: parentId,
          pcaOrigenId,
          instruccionRegeneracion: esRegeneracion
            ? instruccionOpcional || `Actualizar la Unidad Didáctica ${unidadNumero} manteniendo coherencia con la PCA.`
            : instruccionOpcional,
          detallesDocumento: {
            titulo: itemUnidadEnPCA?.titulo || `Unidad Didáctica ${unidadNumero}`,
            duracion: itemUnidadEnPCA?.duracion || '4 a 5 semanas',
            proposito: itemUnidadEnPCA?.proposito || itemUnidadEnPCA?.actividadesEstrategicas.join(' '),
            producto: itemUnidadEnPCA?.productoOEvidencia,
            situacionSignificativa: pcaDoc?.situacionSignificativa?.contextoReal,
          },
        });
        if (!payloadSec) {
          throw new Error('No se encontró la estructura curricular CNEB-SECUNDARIA para generar la Unidad.');
        }
        const response = await fetchGeneracionDocumento(payloadSec);
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json?.ok || !json?.documento) {
          throw new Error(
            json?.detalles?.join(' · ') ||
              json?.error ||
              'No se pudo generar la Unidad Didáctica de Educación Secundaria.'
          );
        }
        nuevoDoc = json.documento as DocumentoCurricularCNEB;
        nuevoDoc.nivelEducativo = 'Secundaria';
        nuevoDoc.tipoDocumento = 'UNIDAD';
      } else {
        const seleccionPrimUnidad =
          seleccionOverride?.seleccionPrimaria !== undefined
            ? seleccionOverride.seleccionPrimaria
            : extraerAlineacionHeredadaPrimaria({
                nivelObjetivo: normalizeLevel(convObjetivo.parametrosBase.nivel || 'Primaria'),
                areaObjetivo: convObjetivo.parametrosBase.area || '',
                gradoObjetivo: convObjetivo.parametrosBase.grado || '',
                docOrigen: unidadExistente || pcaDoc,
                pcaDoc,
                seleccionBase: convObjetivo.parametrosBase.seleccionCurricular,
              });
        const payloadDerivado: ParametrosPlanificacionCNEB = {
          ...convObjetivo.parametrosBase,
          tipoDocumento: 'UNIDAD',
          unidadNumero,
          periodo: periodoUnidad,
          sesionesSugeridasContexto: itemUnidadEnPCA?.sesionesSugeridas,
          contextoContinuidadRama,
          ...(seleccionPrimUnidad ? { seleccionCurricular: seleccionPrimUnidad } : {}),
          instruccionRegeneracion: esRegeneracion
            ? instruccionOpcional ||
              `Actualizar y profundizar la Unidad Didáctica ${unidadNumero} manteniendo coherencia con la PCA.`
            : undefined,
          tituloPersonalizado: itemUnidadEnPCA
            ? `Unidad Didáctica N.° ${unidadNumero}: ${itemUnidadEnPCA.titulo}. Propósito: ${
                itemUnidadEnPCA.proposito || itemUnidadEnPCA.actividadesEstrategicas.join(' ')
              }. Producto integrador: ${itemUnidadEnPCA.productoOEvidencia}. ${
                instruccionOpcional || ''
              }`
            : `Unidad Didáctica N.° ${unidadNumero}. ${instruccionOpcional || ''}`,
        };

        nuevoDoc = await invocarMotorCurricularAPI(payloadDerivado);
        if (seleccionPrimUnidad) {
          nuevoDoc.seleccionCurricular = seleccionPrimUnidad;
        }
      }

      const { documento: docPreservado } = preservarEdicionesManuales(nuevoDoc, preservacion);
      const docFinal: DocumentoCurricularCNEB = {
        ...docPreservado,
        id: unidadExistente ? unidadExistente.id : nuevoDoc.id,
        nivelEducativo:
          docPreservado.nivelEducativo || convObjetivo.parametrosBase.nivel || 'Primaria',
        unidadNumero,
        ...(parentId ? { parentDocumentoId: parentId } : {}),
        ...(pcaOrigenId ? { pcaOrigenId } : {}),
      };

      const fechaISO = new Date().toISOString();
      let proyectoUnidadActualizado: ConversacionPlanificacion | null = null;
      const nextHistorial = historialRef.current.map((c) => {
        if (c.id !== convObjetivo.id) return c;

        if (esRegeneracion && unidadExistente) {
          const mensajesActualizados = c.mensajes.map((m) =>
            m.documento?.id === unidadExistente.id
              ? {
                  ...m,
                  contenidoTexto: `Aquí tienes la Unidad Didáctica ${unidadNumero} actualizada con los ajustes solicitados.`,
                  fecha: `Hoy, ${horaActual}`,
                  documento: docFinal,
                  ...(parentId ? { parentDocumentoId: parentId } : {}),
                }
              : m
          );
          proyectoUnidadActualizado = {
            ...c,
            fechaActualizacion: fechaISO,
            mensajes: mensajesActualizados,
            ultimoDocumento: docFinal,
          };
          return proyectoUnidadActualizado;
        } else {
          const nuevoMsgAsistente: MensajeChatCNEB = {
            id: `msg-a-u${unidadNumero}-${Date.now()}`,
            rol: 'assistant',
            contenidoTexto: `Aquí tienes la Unidad Didáctica ${unidadNumero} articulada con tu Proyecto PCA. Cuando gustes, puedes continuar generando la Sesión 1 de esta unidad.`,
            fecha: `Hoy, ${horaActual}`,
            documento: docFinal,
            parentDocumentoId: parentId,
            etiquetaRama: `Unidad Didáctica ${unidadNumero}`,
            unidadNumero,
          };
          proyectoUnidadActualizado = {
            ...c,
            fechaActualizacion: fechaISO,
            mensajes: [...c.mensajes, nuevoMsgAsistente],
            ultimoDocumento: docFinal,
          };
          return proyectoUnidadActualizado;
        }
      });

      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      setConversacionActivaId(convObjetivo.id);
      setDocumentoEnfocadoId(docFinal.id);
      setPanelDocumentoAbierto(true);
      setPanelDocumentoExpandido(true);
      setAsistenteAbierto(false);
      if (!esRegeneracion) {
        registrarDocumentoNuevoConControlFeedback(docFinal);
      }
      if (proyectoUnidadActualizado) {
        void sincronizarDocumentoYWorkspace({
          doc: docFinal,
          proyecto: proyectoUnidadActualizado,
          nextHistorial,
          nextConversacionActivaId: convObjetivo.id,
          nextDocumentoEnfocadoId: docFinal.id,
          forceOverwrite: esRegeneracion,
        });
      }
      return true;
    } catch (err) {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
      setHistorial((prev) =>
        prev.map((c) =>
          c.id === convObjetivo.id
            ? { ...c, mensajes: c.mensajes.filter((m) => m.id !== msgUsuarioId) }
            : c
        )
      );
      const msgError =
        err instanceof Error ? err.message : MENSAJE_ALTA_DEMANDA_503;
      setErrorNotificacion(msgError);
      return false;
    } finally {
      generacionRamaEnCursoRef.current.delete(lockKey);
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
      setModalGeneracionRama(false);
    }
  };

  /**
   * Generar o Regenerar in-place una Sesión de Aprendizaje X perteneciente a la Unidad N
   * (sea Unidad derivada de PCA o Unidad independiente), sin reabrir el configurador.
   */
  const handleGenerarORegenerarSesion = async (
    unidadNumero: number,
    sesionNumero: number,
    instruccionOpcional?: string,
    preservacion?: ContextoPreservacionDocumento,
    proyectoOverride?: ConversacionPlanificacion,
    seleccionOverride?: {
      seleccionPrimaria?: SeleccionCurricularPrimaria | null;
      seleccionInicial?: SeleccionCurricularInicialCicloII | null;
    }
  ): Promise<boolean> => {
    const convObjetivo = proyectoOverride || conversacionActiva;
    if (!convObjetivo) return false;
    if (bloqueoRetroalimentacionActivo) {
      mostrarAvisoBloqueoRetroalimentacion();
      return false;
    }
    const lockKey = `${convObjetivo.id}:U${unidadNumero}:S${sesionNumero}`;
    if (isGenerating || generacionRamaEnCursoRef.current.has(lockKey)) {
      mostrarAvisoBloqueoMultitarea();
      return false;
    }

    const esCuna =
      convObjetivo.parametrosBase.tipoDocumento === 'PLANIFICACION_CONTEXTO' ||
      /ciclo\s*i\b|cuna/i.test(String(convObjetivo.parametrosBase.grado || ''));
    if (esCuna) {
      setNivel('Inicial');
      setModalPlanificacionContextoAbierto(true);
      return false;
    }

    generacionRamaEnCursoRef.current.add(lockKey);
    setModalGeneracionRama(true);
    setIsGenerating(true);
    setErrorNotificacion(null);
    setProgresoGeneracionTexto(
      `Diseñando la Sesión de Aprendizaje ${sesionNumero} (Unidad ${unidadNumero}) con momentos de Inicio, Desarrollo y Cierre...`
    );

    const arbol = construirArbolDeRamas(convObjetivo);
    const nodoUnidad = arbol.unidades.find((u) => u.unidadNumero === unidadNumero);
    const sesionExistente = nodoUnidad?.sesionesHijas.find(
      (s) => s.sesionNumero === sesionNumero
    )?.documento;

    const {
      pcaDoc,
      unidadExistente,
      itemUnidadEnPCA,
      sesionSugeridaActual,
      contextoContinuidadRama,
      matrizCurricularUnidadPadre,
    } = construirContextoContinuidadDeRama(convObjetivo, unidadNumero, sesionNumero);

    const esRegeneracion = Boolean(sesionExistente);
    // La sesión hereda automáticamente la matriz curricular y el contexto de su unidad
    // (y de la PCA de origen). El docente pasa directamente al modal de generación.
    const esInicialCicloII =
      (unidadExistente?.nivelEducativo || pcaDoc?.nivelEducativo || convObjetivo.parametrosBase.nivel) === 'Inicial';
    const esSecundaria =
      !esInicialCicloII &&
      (unidadExistente?.nivelEducativo || pcaDoc?.nivelEducativo || convObjetivo.parametrosBase.nivel) === 'Secundaria';
    const horaActual = new Date().toLocaleTimeString('es-PE', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const msgUsuarioId = `msg-u-${Date.now()}`;
    const msgUsuario: MensajeChatCNEB = {
      id: msgUsuarioId,
      rol: 'user',
      contenidoTexto: esRegeneracion
        ? `Actualizar la Sesión ${sesionNumero} de la Unidad Didáctica ${unidadNumero}${
            instruccionOpcional ? `: "${instruccionOpcional}"` : ''
          }.`
        : `Generar la Sesión de Aprendizaje ${sesionNumero}${
            sesionSugeridaActual ? ` ("${sesionSugeridaActual.titulo}")` : ''
          } de la Unidad Didáctica ${unidadNumero}.`,
      fecha: `Hoy, ${horaActual}`,
    };

    setHistorial((prev) =>
      prev.map((c) =>
        c.id === convObjetivo.id
          ? { ...c, mensajes: [...c.mensajes, msgUsuario] }
          : c
      )
    );

    try {
      const parentId = unidadExistente?.id || pcaDoc?.id;
      const pcaOrigenId = pcaDoc?.id || unidadExistente?.pcaOrigenId;
      const periodoSesion = `Unidad ${unidadNumero} — Sesión ${sesionNumero} (${
        sesionSugeridaActual?.duracion || (esInicialCicloII ? '45 minutos' : '90 minutos')
      })`;

      let nuevoDoc: DocumentoCurricularCNEB;

      if (esInicialCicloII) {
        const payloadInicial = construirPayloadInicialJardinDerivado({
          tipoDocumento: 'SESION',
          conv: convObjetivo,
          docOrigen: unidadExistente || pcaDoc,
          pcaDoc,
          unidadNumero,
          sesionNumero,
          periodoDerivado: periodoSesion,
          contextoContinuidadRama,
          parentDocumentoId: parentId,
          pcaOrigenId,
          seleccionOverride: seleccionOverride?.seleccionInicial ?? null,
          instruccionRegeneracion: esRegeneracion
            ? instruccionOpcional || `Reajustar la Sesión ${sesionNumero} de la Unidad ${unidadNumero}.`
            : instruccionOpcional,
          detallesDocumento: {
            titulo: sesionSugeridaActual?.titulo || `Sesión de Aprendizaje ${sesionNumero} (Unidad ${unidadNumero})`,
            duracion: sesionSugeridaActual?.duracion || '45 minutos',
            proposito: sesionSugeridaActual?.proposito || unidadExistente?.situacionSignificativa?.retoPedagogico,
            situacionSignificativa: unidadExistente?.situacionSignificativa?.contextoReal,
            evidencia: unidadExistente?.propositosAprendizaje?.[0]?.evidenciaAprendizaje,
            instrumento: unidadExistente?.propositosAprendizaje?.[0]?.instrumentoEvaluacion,
          },
        });
        if (!payloadInicial) {
          throw new Error('No se encontró la estructura curricular CNEB-INICIAL Ciclo II para generar la Sesión.');
        }
        const response = await fetchGeneracionDocumento(payloadInicial);
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json?.ok || !json?.documento) {
          throw new Error(
            json?.detalles?.join(' · ') ||
              json?.error ||
              'No se pudo generar la Sesión de Aprendizaje de Inicial Ciclo II.'
          );
        }
        nuevoDoc = json.documento as DocumentoCurricularCNEB;
        nuevoDoc.nivelEducativo = 'Inicial';
        nuevoDoc.tipoDocumento = 'SESION';
      } else if (esSecundaria) {
        const payloadSec = construirPayloadSecundariaDerivado({
          tipoDocumento: 'SESION',
          conv: convObjetivo,
          docOrigen: unidadExistente || pcaDoc,
          pcaDoc,
          unidadNumero,
          sesionNumero,
          periodoDerivado: periodoSesion,
          contextoContinuidadRama,
          parentDocumentoId: parentId,
          pcaOrigenId,
          instruccionRegeneracion: esRegeneracion
            ? instruccionOpcional || `Reajustar la Sesión ${sesionNumero} de la Unidad ${unidadNumero}.`
            : instruccionOpcional,
          detallesDocumento: {
            titulo: sesionSugeridaActual?.titulo || `Sesión de Aprendizaje ${sesionNumero} (Unidad ${unidadNumero})`,
            duracion: sesionSugeridaActual?.duracion || '90 minutos',
            proposito: sesionSugeridaActual?.proposito || unidadExistente?.situacionSignificativa?.retoPedagogico,
            situacionSignificativa: unidadExistente?.situacionSignificativa?.contextoReal,
            evidencia: unidadExistente?.propositosAprendizaje?.[0]?.evidenciaAprendizaje,
            instrumento: unidadExistente?.propositosAprendizaje?.[0]?.instrumentoEvaluacion,
          },
        });
        if (!payloadSec) {
          throw new Error('No se encontró la estructura curricular CNEB-SECUNDARIA para generar la Sesión.');
        }
        const response = await fetchGeneracionDocumento(payloadSec);
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json?.ok || !json?.documento) {
          throw new Error(
            json?.detalles?.join(' · ') ||
              json?.error ||
              'No se pudo generar la Sesión de Aprendizaje de Educación Secundaria.'
          );
        }
        nuevoDoc = json.documento as DocumentoCurricularCNEB;
        nuevoDoc.nivelEducativo = 'Secundaria';
        nuevoDoc.tipoDocumento = 'SESION';
      } else {
        const seleccionPrimSesion =
          seleccionOverride?.seleccionPrimaria !== undefined
            ? seleccionOverride.seleccionPrimaria
            : extraerAlineacionHeredadaPrimaria({
                nivelObjetivo: normalizeLevel(convObjetivo.parametrosBase.nivel || 'Primaria'),
                areaObjetivo: unidadExistente?.datosInformativos?.areaCurricular || convObjetivo.parametrosBase.area || '',
                gradoObjetivo: unidadExistente?.datosInformativos?.gradoYSeccion || convObjetivo.parametrosBase.grado || '',
                docOrigen: unidadExistente || pcaDoc,
                pcaDoc,
                seleccionBase: convObjetivo.parametrosBase.seleccionCurricular,
              });
        const payloadDerivado: ParametrosPlanificacionCNEB = {
          ...convObjetivo.parametrosBase,
          tipoDocumento: 'SESION',
          unidadNumero,
          sesionNumero,
          periodo: periodoSesion,
          contextoContinuidadRama,
          matrizCurricularUnidadPadre,
          ...(seleccionPrimSesion ? { seleccionCurricular: seleccionPrimSesion } : {}),
          instruccionRegeneracion: esRegeneracion
            ? instruccionOpcional ||
              `Reajustar la Sesión ${sesionNumero} de la Unidad ${unidadNumero} fortaleciendo los procesos didácticos.`
            : undefined,
          tituloPersonalizado: `Sesión de Aprendizaje N.° ${sesionNumero} de la Unidad Didáctica ${unidadNumero} ("${
            unidadExistente?.tituloDocumento || itemUnidadEnPCA?.titulo || `Unidad ${unidadNumero}`
          }"). ${
            sesionSugeridaActual
              ? `Título sugerido en catálogo: "${sesionSugeridaActual.titulo}". Propósito específico de la sesión: "${sesionSugeridaActual.proposito}". Duración: ${sesionSugeridaActual.duracion}.`
              : ''
          } ${instruccionOpcional || ''}`,
        };

        nuevoDoc = await invocarMotorCurricularAPI(payloadDerivado);
        if (seleccionPrimSesion) {
          nuevoDoc.seleccionCurricular = seleccionPrimSesion;
        }
      }

      const { documento: docPreservado } = preservarEdicionesManuales(nuevoDoc, preservacion);
      const docFinal: DocumentoCurricularCNEB = {
        ...docPreservado,
        id: sesionExistente ? sesionExistente.id : nuevoDoc.id,
        nivelEducativo:
          docPreservado.nivelEducativo || convObjetivo.parametrosBase.nivel || 'Primaria',
        unidadNumero,
        sesionNumero,
        ...(parentId ? { parentDocumentoId: parentId } : {}),
        ...(pcaOrigenId ? { pcaOrigenId } : {}),
      };

      const fechaISO = new Date().toISOString();
      let proyectoSesionActualizado: ConversacionPlanificacion | null = null;
      const nextHistorial = historialRef.current.map((c) => {
        if (c.id !== convObjetivo.id) return c;

        if (esRegeneracion && sesionExistente) {
          const mensajesActualizados = c.mensajes.map((m) =>
            m.documento?.id === sesionExistente.id
              ? {
                  ...m,
                  contenidoTexto: `Aquí tienes la Sesión ${sesionNumero} de la Unidad Didáctica ${unidadNumero} actualizada según tus indicaciones.`,
                  fecha: `Hoy, ${horaActual}`,
                  documento: docFinal,
                  ...(parentId ? { parentDocumentoId: parentId } : {}),
                }
              : m
          );
          proyectoSesionActualizado = {
            ...c,
            fechaActualizacion: fechaISO,
            mensajes: mensajesActualizados,
            ultimoDocumento: docFinal,
          };
          return proyectoSesionActualizado;
        } else {
          const nuevoMsgAsistente: MensajeChatCNEB = {
            id: `msg-a-u${unidadNumero}-s${sesionNumero}-${Date.now()}`,
            rol: 'assistant',
            contenidoTexto: `Aquí tienes la Sesión de Aprendizaje ${sesionNumero} de la Unidad Didáctica ${unidadNumero}, articulada con la unidad y las sesiones previas de tu programación.`,
            fecha: `Hoy, ${horaActual}`,
            documento: docFinal,
            parentDocumentoId: parentId,
            etiquetaRama: `Sesión ${sesionNumero}`,
            unidadNumero,
            sesionNumero,
          };
          proyectoSesionActualizado = {
            ...c,
            fechaActualizacion: fechaISO,
            mensajes: [...c.mensajes, nuevoMsgAsistente],
            ultimoDocumento: docFinal,
          };
          return proyectoSesionActualizado;
        }
      });

      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      setConversacionActivaId(convObjetivo.id);
      setDocumentoEnfocadoId(docFinal.id);
      setPanelDocumentoAbierto(true);
      setPanelDocumentoExpandido(true);
      setAsistenteAbierto(false);
      if (!esRegeneracion) {
        registrarDocumentoNuevoConControlFeedback(docFinal);
      }
      if (proyectoSesionActualizado) {
        void sincronizarDocumentoYWorkspace({
          doc: docFinal,
          proyecto: proyectoSesionActualizado,
          nextHistorial,
          nextConversacionActivaId: convObjetivo.id,
          nextDocumentoEnfocadoId: docFinal.id,
          forceOverwrite: esRegeneracion,
        });
      }
      return true;
    } catch (err) {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
      setHistorial((prev) =>
        prev.map((c) =>
          c.id === convObjetivo.id
            ? { ...c, mensajes: c.mensajes.filter((m) => m.id !== msgUsuarioId) }
            : c
        )
      );
      const msgError =
        err instanceof Error ? err.message : MENSAJE_ALTA_DEMANDA_503;
      setErrorNotificacion(msgError);
      return false;
    } finally {
      generacionRamaEnCursoRef.current.delete(lockKey);
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
      setModalGeneracionRama(false);
    }
  };

  /**
   * Regenerar in-place cualquier documento (PCA, Unidad o Sesión) desde su tarjeta o modal.
   */
  const handleRegenerarDocumentoActual = async (
    mensajeId: string,
    docActual: DocumentoCurricularCNEB,
    instruccion: string
  ): Promise<boolean> => {
    if (!conversacionActiva) return false;
    if (bloqueoRetroalimentacionActivo) {
      mostrarAvisoBloqueoRetroalimentacion();
      return false;
    }
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return false;
    }

    const documentoGuardado = conversacionActiva.mensajes.find(
      (mensaje) => mensaje.id === mensajeId
    )?.documento;
    const preservacion: ContextoPreservacionDocumento | undefined = documentoGuardado
      ? { base: documentoGuardado, editado: docActual }
      : undefined;

    // Regeneración aislada para Educación Inicial — Ciclo II (Jardín) con preservación de ediciones manuales
    if (
      docActual.nivelEducativo === 'Inicial' &&
      docActual.seleccionCurricularInicial &&
      (docActual.tipoDocumento === 'PCA' ||
        docActual.tipoDocumento === 'UNIDAD' ||
        docActual.tipoDocumento === 'SESION')
    ) {
      const selIni = docActual.seleccionCurricularInicial;
      const baseParams = conversacionActiva.parametrosBase;
      const infoDoc = docActual.datosInformativos;
      const payloadRegen: JardinPlanningInputV1 = {
        tipoDocumento: docActual.tipoDocumento,
        nivel: 'Inicial',
        ciclo: 'II',
        servicio: 'Jardín',
        edad: selIni.age,
        areaId: selIni.areaId,
        area: selIni.areaName,
        periodo: infoDoc?.periodoLectivo || baseParams.periodo || 'Año lectivo en curso',
        contexto: baseParams.contexto || docActual.situacionSignificativa?.contextoReal || 'Contexto de aula de Educación Inicial Ciclo II (Jardín).',
        necesidadesAprendizaje: baseParams.diagnostico || docActual.situacionSignificativa?.retoPedagogico || 'Necesidades de aprendizaje observadas en el aula.',
        institucion: infoDoc?.institucionEducativa || baseParams.institucion || 'Institución Educativa Inicial',
        dre: infoDoc?.dre || baseParams.dre || '',
        ugel: infoDoc?.ugel || baseParams.ugel || '',
        docente: infoDoc?.docenteResponsable || baseParams.docente || '',
        director: infoDoc?.directorIE || baseParams.director || '',
        seleccionCurricularInicial: selIni,
        instruccionRegeneracion: instruccion,
      };
      setIsGenerating(true);
      setErrorNotificacion(null);
      setProgresoGeneracionTexto(`Actualizando ${docActual.tipoDocumento} — Jardín (Inicial · Ciclo II)...`);
      const horaActual = new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
      try {
        const response = await fetchGeneracionDocumento(payloadRegen);
        const json = await response.json().catch(() => ({}));
        if (!response.ok || !json?.ok || !json?.documento) {
          throw new Error(
            json?.detalles?.join(' · ') ||
              json?.error ||
              'No se pudo actualizar la planificación de Jardín (Inicial · Ciclo II).'
          );
        }
        const nuevoDocIni = json.documento as DocumentoCurricularCNEB;
        nuevoDocIni.nivelEducativo = 'Inicial';
        nuevoDocIni.tipoDocumento = docActual.tipoDocumento;
        const { documento: docPreservado } = preservarEdicionesManuales(nuevoDocIni, preservacion);
        const docFinal: DocumentoCurricularCNEB = {
          ...docPreservado,
          id: docActual.id,
        };
        const fechaISO = new Date().toISOString();
        let proyectoActualizado: ConversacionPlanificacion | null = null;
        const nextHistorial = historialRef.current.map((c) => {
          if (c.id !== conversacionActiva.id) return c;
          proyectoActualizado = {
            ...c,
            fechaActualizacion: fechaISO,
            ultimoDocumento: docFinal,
            mensajes: c.mensajes.map((m) =>
              m.id === mensajeId
                ? {
                    ...m,
                    contenidoTexto: `Aquí tienes tu ${docActual.tipoDocumento} de Jardín (Inicial · Ciclo II) actualizado y preservando tus ediciones manuales.`,
                    fecha: `Hoy, ${horaActual}`,
                    documento: docFinal,
                  }
                : m
            ),
          };
          return proyectoActualizado;
        });
        setHistorial(nextHistorial);
        historialRef.current = nextHistorial;
        if (proyectoActualizado) {
          void sincronizarDocumentoYWorkspace({
            doc: docFinal,
            proyecto: proyectoActualizado,
            nextHistorial,
          });
        }
        return true;
      } catch (err) {
        setErrorNotificacion(
          err instanceof Error
            ? err.message
            : 'No se pudo regenerar la planificación de Jardín (Inicial · Ciclo II).'
        );
        return false;
      } finally {
        setIsGenerating(false);
        setProgresoGeneracionTexto('');
      }
    }

    // Proteger Planificación de Contexto (Ciclo I) y cualquier doc Inicial sin seleccionCurricularInicial
    // para que nunca caiga al motor PCA de Primaria.
    if (docActual.tipoDocumento === 'PLANIFICACION_CONTEXTO') {
      setNivel('Inicial');
      setModalPlanificacionContextoAbierto(true);
      return false;
    }
    if (docActual.nivelEducativo === 'Inicial') {
      setNivel('Inicial');
      setGrado(docActual.datosInformativos?.gradoYSeccion || '4 años de Inicial');
      setArea(docActual.datosInformativos?.areaCurricular || 'Personal Social');
      setTareaEnfoqueModal(
        docActual.tipoDocumento === 'UNIDAD'
          ? 'unidad'
          : docActual.tipoDocumento === 'SESION'
            ? 'sesion'
            : 'pca'
      );
      setModalConfiguradorAbierto(true);
      return false;
    }

    if (docActual.tipoDocumento === 'UNIDAD') {
      return await handleGenerarORegenerarUnidad(
        docActual.unidadNumero || 1,
        instruccion,
        preservacion
      );
    }

    if (docActual.tipoDocumento === 'SESION') {
      return await handleGenerarORegenerarSesion(
        docActual.unidadNumero || 1,
        docActual.sesionNumero || 1,
        instruccion,
        preservacion
      );
    }

    // Regenerar PCA Matriz Maestra in-place
    setIsGenerating(true);
    setErrorNotificacion(null);
    setProgresoGeneracionTexto('Actualizando la Matriz Maestra de tu PCA Anual...');
    const horaActual = new Date().toLocaleTimeString('es-PE', {
      hour: '2-digit',
      minute: '2-digit',
    });

    try {
      const nuevoPCA = await invocarMotorCurricularAPI({
        ...conversacionActiva.parametrosBase,
        tipoDocumento: 'PCA',
        instruccionRegeneracion: instruccion,
      });
      const { documento: pcaPreservado } = preservarEdicionesManuales(nuevoPCA, preservacion);

      const docFinal: DocumentoCurricularCNEB = {
        ...pcaPreservado,
        id: docActual.id,
      };

      const fechaISO = new Date().toISOString();
      let proyectoPcaActualizado: ConversacionPlanificacion | null = null;
      const nextHistorial = historialRef.current.map((c) => {
        if (c.id !== conversacionActiva.id) return c;
        proyectoPcaActualizado = {
          ...c,
          fechaActualizacion: fechaISO,
          ultimoDocumento: docFinal,
          mensajes: c.mensajes.map((m) =>
            m.id === mensajeId
              ? {
                  ...m,
                  contenidoTexto:
                    'Aquí tienes la Matriz Maestra de tu PCA Anual actualizada y sincronizada con los ajustes indicados.',
                  fecha: `Hoy, ${horaActual}`,
                  documento: docFinal,
                }
              : m
          ),
        };
        return proyectoPcaActualizado;
      });
      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      if (proyectoPcaActualizado) {
        void sincronizarDocumentoYWorkspace({
          doc: docFinal,
          proyecto: proyectoPcaActualizado,
          nextHistorial,
          nextConversacionActivaId: conversacionActiva.id,
          nextDocumentoEnfocadoId: docFinal.id,
          forceOverwrite: true,
        });
      }
      return true;
    } catch (err) {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
      setErrorNotificacion(
        err instanceof Error ? err.message : MENSAJE_ALTA_DEMANDA_503
      );
      return false;
    } finally {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
    }
  };

  /**
   * Enviar mensaje en el chat inferior tomando como punto de partida la Rama Activa seleccionada
   * en el Sidebar Tree View.
   * Si la API devuelve 503, `isGenerating` pasa a false y se conserva el texto para poder volver a presionar "Enviar".
   */
  const handleEnviarMensajeChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bloqueoRetroalimentacionActivo) {
      mostrarAvisoBloqueoRetroalimentacion();
      return;
    }
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    if (!conversacionActiva) return;

    const instruccion = promptChatInput.trim();

    // Determinar la Unidad y Sesión de contexto según la Rama Activa seleccionada en el Árbol
    const unidadContextoRamaActiva =
      docRamaActiva?.unidadNumero ??
      mensajeRamaActiva?.unidadNumero ??
      conversacionActiva.ultimoDocumento?.unidadNumero ??
      1;

    const sesionContextoRamaActiva =
      docRamaActiva?.sesionNumero ??
      mensajeRamaActiva?.sesionNumero ??
      1;

    // Si el docente presiona "Enviar" sin texto escrito, ejecutar continuación directa de la rama activa
    if (!instruccion) {
      if (docRamaActiva?.tipoDocumento === 'SESION') {
        await handleGenerarORegenerarSesion(
          unidadContextoRamaActiva,
          sesionContextoRamaActiva + 1
        );
      } else if (docRamaActiva?.tipoDocumento === 'UNIDAD') {
        await handleGenerarORegenerarSesion(unidadContextoRamaActiva, 1);
      } else {
        await handleGenerarORegenerarUnidad(1);
      }
      return;
    }

    const matchUnidad = instruccion.match(/unidad\s*(?:did[aá]ctica)?\s*(\d+)/i);
    const matchSesion = instruccion.match(/sesi[oó]n\s*(?:de\s*aprendizaje)?\s*(\d+)/i);
    const pideSiguienteSesion = /siguiente\s+sesi[oó]n/i.test(instruccion);
    const pideSiguienteUnidad = /siguiente\s+unidad/i.test(instruccion);

    let exito = false;

    if (pideSiguienteSesion) {
      const numU = matchUnidad
        ? Math.min(8, Math.max(1, parseInt(matchUnidad[1], 10)))
        : unidadContextoRamaActiva;
      const numS =
        docRamaActiva?.tipoDocumento === 'SESION' ? sesionContextoRamaActiva + 1 : 1;
      exito = await handleGenerarORegenerarSesion(numU, numS, instruccion);
    } else if (pideSiguienteUnidad) {
      const numU = Math.min(8, unidadContextoRamaActiva + 1);
      exito = await handleGenerarORegenerarUnidad(numU, instruccion);
    } else if (matchSesion) {
      const numS = Math.max(1, parseInt(matchSesion[1], 10));
      const numU = matchUnidad
        ? Math.min(8, Math.max(1, parseInt(matchUnidad[1], 10)))
        : unidadContextoRamaActiva;
      exito = await handleGenerarORegenerarSesion(numU, numS, instruccion);
    } else if (matchUnidad) {
      const numU = Math.min(8, Math.max(1, parseInt(matchUnidad[1], 10)));
      exito = await handleGenerarORegenerarUnidad(numU, instruccion);
    } else if (mensajeRamaActiva && docRamaActiva) {
      // Si es una instrucción de ajuste sobre el documento actualmente enfocado en el árbol
      exito = await handleRegenerarDocumentoActual(
        mensajeRamaActiva.id,
        docRamaActiva,
        instruccion
      );
    }

    if (exito) {
      setPromptChatInput('');
    }
  };

  /**
   * Abrir modal de edición o descarga PDF
   */
  const mostrarToastPDF = (tipo: 'exito' | 'error', mensaje: string) => {
    setToastModalPDF({ tipo, mensaje });
    if (toastPDFTimeoutRef.current) {
      clearTimeout(toastPDFTimeoutRef.current);
    }
    toastPDFTimeoutRef.current = setTimeout(() => {
      setToastModalPDF(null);
    }, tipo === 'error' ? 5500 : 3500);
  };

  const buscarDocumentoCompletoPorId = (
    docId?: string | null,
    mensajeId?: string | null
  ): { proyecto: ConversacionPlanificacion; mensajeId: string; documento: DocumentoCurricularCNEB } | null => {
    for (const proyecto of historialRef.current) {
      for (const msg of proyecto.mensajes) {
        if (!msg.documento) continue;
        if ((docId && msg.documento.id === docId) || (mensajeId && msg.id === mensajeId)) {
          return { proyecto, mensajeId: msg.id, documento: msg.documento };
        }
      }
    }
    return null;
  };

  const handleExportarPDFDirecto = (
    doc: DocumentoCurricularCNEB,
    nombreArchivo?: string
  ) => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    try {
      const encontrado = buscarDocumentoCompletoPorId(doc.id);
      const docCompleto = encontrado?.documento || doc;
      if (!docCompleto || !docCompleto.tituloDocumento) {
        throw new Error('El documento no contiene datos suficientes para generar el PDF.');
      }
      const nombreLimpio = normalizarNombreArchivoPDF(
        nombreArchivo || docCompleto.nombreArchivoPDF,
        docCompleto
      );
      descargarDocumentoCurricularPDF(docCompleto, undefined, nombreLimpio);
      mostrarToastPDF('exito', `PDF descargado correctamente: ${nombreLimpio}`);
    } catch (error) {
      const mensajeError =
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo generar el archivo PDF. Intenta nuevamente.';
      setErrorNotificacion(`Error al exportar PDF: ${mensajeError}`);
      mostrarToastPDF('error', `Error al exportar PDF: ${mensajeError}`);
    }
  };

  const handleDescargarDocumentoJSON = (doc: DocumentoCurricularCNEB) => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    try {
      const encontrado = buscarDocumentoCompletoPorId(doc.id);
      const docCompleto = encontrado?.documento || doc;
      if (!docCompleto || !docCompleto.tituloDocumento) {
        throw new Error('El documento no contiene datos válidos para exportar en JSON.');
      }
      const nombreBase = normalizarNombreArchivoPDF(
        docCompleto.nombreArchivoPDF,
        docCompleto
      ).replace(/\.pdf$/i, '.json');
      const blob = new Blob([JSON.stringify(docCompleto, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = nombreBase;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      mostrarToastPDF('exito', `JSON descargado correctamente: ${nombreBase}`);
    } catch (error) {
      const mensajeError =
        error instanceof Error && error.message
          ? error.message
          : 'No se pudo descargar el documento JSON.';
      mostrarToastPDF('error', `Error al descargar JSON: ${mensajeError}`);
    }
  };

  const handleAbrirDocumentoDesdeTarjeta = (
    mensajeId: string,
    doc: DocumentoCurricularCNEB,
    modoInicial: 'descargar' | 'formulario' | 'json' = 'descargar'
  ) => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    if (modoInicial === 'descargar') {
      handleExportarPDFDirecto(doc);
      return;
    }
    const encontrado = buscarDocumentoCompletoPorId(doc.id, mensajeId);
    if (encontrado?.proyecto.id) {
      setConversacionActivaId(encontrado.proyecto.id);
    }
    setDocumentoEnfocadoId(encontrado?.documento.id || doc.id);
    setAbrirViewerEnEdicion(modoInicial === 'formulario');
    setPanelDocumentoAbierto(true);
    setPanelDocumentoExpandido(true);
    setAsistenteAbierto(false);
    setVistaMovilActiva('documento');
  };

  /**
   * Guardar edición inline (contenido curricular o nombre de archivo PDF personalizado)
   * actualizando siempre el mismo registro en Neon PostgreSQL (sin duplicar).
   * Solo confirma éxito en la UI cuando el backend responde correctamente.
   */
  const handleGuardarDocumentoInline = async (
    mensajeId: string,
    docActualizado: DocumentoCurricularCNEB,
    options?: { sincronizarInstitucional?: boolean }
  ): Promise<ResultadoGuardadoDocumento> => {
    const encontrado = buscarDocumentoCompletoPorId(docActualizado.id, mensajeId);
    const proyectoObjetivo =
      encontrado?.proyecto ||
      historialRef.current.find((c) => c.id === conversacionActivaId) ||
      null;
    if (!proyectoObjetivo) {
      return {
        ok: false,
        error: 'No se encontró el proyecto propietario de este documento.',
      };
    }

    const documentoPrevio = encontrado?.documento;
    const idCanonico = documentoPrevio?.id || docActualizado.id;
    const sincronizarInstitucional = options?.sincronizarInstitucional !== false;

    const docFinal: DocumentoCurricularCNEB = sincronizarInstitucional
      ? {
          ...registrarEdicionesManuales(documentoPrevio, docActualizado),
          id: idCanonico,
          ...(docActualizado.nombreArchivoPDF
            ? { nombreArchivoPDF: docActualizado.nombreArchivoPDF }
            : {}),
        }
      : {
          ...(documentoPrevio || docActualizado),
          id: idCanonico,
          tituloDocumento: documentoPrevio?.tituloDocumento || docActualizado.tituloDocumento,
          nombreArchivoPDF: docActualizado.nombreArchivoPDF,
        };

    const fechaISO = new Date().toISOString();
    let proyectoEditado: ConversacionPlanificacion | null = null;
    const nextHistorial = historialRef.current.map((c) => {
      if (c.id !== proyectoObjetivo.id) return c;
      const mensajesSincronizados = c.mensajes.map((m) => {
        if (m.id === mensajeId || m.documento?.id === idCanonico) {
          return { ...m, documento: docFinal };
        }
        if (sincronizarInstitucional && m.documento) {
          return {
            ...m,
            documento: {
              ...m.documento,
              datosInformativos: {
                ...m.documento.datosInformativos,
                institucionEducativa: docFinal.datosInformativos.institucionEducativa,
                dre: docFinal.datosInformativos.dre,
                ugel: docFinal.datosInformativos.ugel,
                docenteResponsable: docFinal.datosInformativos.docenteResponsable,
                directorIE: docFinal.datosInformativos.directorIE,
              },
            },
          };
        }
        return m;
      });

      proyectoEditado = {
        ...c,
        fechaActualizacion: fechaISO,
        mensajes: mensajesSincronizados,
        ultimoDocumento:
          c.ultimoDocumento?.id === idCanonico ? docFinal : c.ultimoDocumento,
      };
      return proyectoEditado;
    });

    if (!proyectoEditado) {
      return {
        ok: false,
        error: 'No se pudo preparar la actualización del documento.',
      };
    }

    if (!sincronizarInstitucional) {
      setSyncStatus('saving');
      setSyncError(null);
      try {
        const res = await upsertDocumentRemote({
          clientDocumentId: idCanonico,
          projectId: proyectoObjetivo.id,
          documentType: docFinal.tipoDocumento,
          educationalLevel: normalizeLevel(
            docFinal.datosInformativos?.nivel || proyectoObjetivo.parametrosBase.nivel
          ),
          title: docFinal.tituloDocumento,
          content: docFinal,
          clientWorkspaceId: workspaceId || defaultWorkspaceId,
          createWorkspaceIfMissing: true,
          forceOverwrite: true,
        });
        docUpdatedAtMapRef.current[idCanonico] = res.document.updatedAt || null;
        setHistorial(nextHistorial);
        historialRef.current = nextHistorial;
        setSyncStatus('synced');
        setSyncError(null);
        return { ok: true, documento: docFinal };
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'No se pudo guardar el nombre del archivo PDF en tu cuenta.';
        setSyncStatus('error');
        setSyncError(msg);
        return { ok: false, error: msg };
      }
    }

    const res = await sincronizarProyectoCompleto({
      proyecto: proyectoEditado,
      nextHistorial,
      nextConversacionActivaId: proyectoObjetivo.id,
      nextDocumentoEnfocadoId: idCanonico,
      conflictStrategy: 'overwrite',
    });

    if (res.ok) {
      setHistorial(nextHistorial);
      historialRef.current = nextHistorial;
      return { ok: true, documento: docFinal };
    }

    return {
      ok: false,
      error:
        res.error ||
        'No se pudieron guardar los cambios en tu cuenta. Tus ediciones siguen aquí para reintentar.',
    };
  };

  // Calcular etiquetas de continuidad rápida para la barra inferior según la Rama Activa seleccionada
  const unidadActivaBarra =
    docRamaActiva?.unidadNumero ?? mensajeRamaActiva?.unidadNumero ?? 1;
  const sesionActivaBarra =
    docRamaActiva?.sesionNumero ?? mensajeRamaActiva?.sesionNumero ?? 1;

  const recomendacionActual =
    RECOMENDACIONES_CNEB_CARGA[indiceRecomendacionCarga % RECOMENDACIONES_CNEB_CARGA.length];

  useEffect(() => {
    if (
      !accionPendienteDesdePlanificaciones ||
      conversacionActivaId !== accionPendienteDesdePlanificaciones.proyectoId ||
      isGenerating ||
      bloqueoRetroalimentacionActivo
    ) return;

    const accion = accionPendienteDesdePlanificaciones;
    setAccionPendienteDesdePlanificaciones(null);
    if (accion.tipo === 'unidad') {
      void handleGenerarORegenerarUnidad(accion.unidadNumero);
    } else {
      void handleGenerarORegenerarSesion(accion.unidadNumero, accion.sesionNumero);
    }
  }, [
    accionPendienteDesdePlanificaciones,
    conversacionActivaId,
    isGenerating,
    bloqueoRetroalimentacionActivo,
  ]);

  return (
    <div className="h-dvh w-full flex bg-white text-slate-900 overflow-hidden font-sans relative">
      {/* Selector oculto de archivo .json para importar proyectos en cualquier vista */}
      <input
        ref={mainFileInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) {
            handleImportarProyectoJson(file);
          }
        }}
        className="hidden"
      />

      {modalGeneracionRama && isGenerating && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 backdrop-blur-sm px-4" role="dialog" aria-modal="true" aria-live="polite" aria-label="Generando documento curricular">
          <div className="w-full max-w-md rounded-2xl border border-[#DCE5F5] bg-white p-6 shadow-2xl">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#2457E8]/10 text-[#2457E8]">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <h2 className="text-center text-base font-bold text-[#101D49]">Generando documento</h2>
            <p className="mt-2 text-center text-sm leading-relaxed text-[#64748B]">
              {progresoGeneracionTexto || 'NEXUS está elaborando el documento y verificando su coherencia curricular.'}
            </p>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[#E8EDF7]"><div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-[#2457E8] to-[#5935D8]" /></div>
            <p className="mt-3 text-center text-[11px] text-[#94A3B8]">No cierres esta ventana mientras se completa la generación.</p>
          </div>
        </div>
      )}

      {/* TOAST FLOTANTE DE CONTROL DE BLOQUEO Y AVISO DE MULTITAREA */}
      {alertaMultitarea && (
        <div
          role="alert"
          className="fixed top-16 right-6 z-50 max-w-md bg-slate-900 text-white border border-slate-700 rounded-xl px-4 py-3 shadow-lg flex items-start gap-3 text-xs animate-in fade-in duration-150"
        >
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="flex-1 leading-relaxed font-medium">{alertaMultitarea}</div>
          <button
            type="button"
            onClick={() => setAlertaMultitarea(null)}
            className="text-slate-300 hover:text-white font-semibold shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      <NavigationDrawer
        abierto={menuGeneralAbierto}
        vistaActiva={vistaPrincipal}
        onCerrar={() => setMenuGeneralAbierto(false)}
        onIrAPlanificador={() => {
          setMenuGeneralAbierto(false);
          setVistaPrincipal('planificador');
          handleNuevaPlanificacion();
        }}
        onIrAMisPlanificaciones={() => {
          setMenuGeneralAbierto(false);
          setVistaPrincipal('mis-planificaciones');
        }}
        onIrAHistorialDocumentos={() => {
          setMenuGeneralAbierto(false);
          setVistaPrincipal('historial-documentos');
        }}
        onRetroalimentacion={() => {
          setMenuGeneralAbierto(false);
          setModalFeedbackAbierto(true);
        }}
        onSobreNexus={() => {
          setMenuGeneralAbierto(false);
          setSobreNexusAbierto(true);
        }}
        onConfiguracion={() => {
          setMenuGeneralAbierto(false);
          openProfileSettings();
        }}
      />

      {/* La navegación global usa el mismo menú en todas las vistas. */}

      {/* ÁREA PRINCIPAL CONVERSACIONAL */}
      <div className="flex-1 flex flex-col min-w-0 w-full h-full bg-[#F6F8FC]">
        {/* TOPBAR INSTITUCIONAL RESPONSIVE */}
        <header className="relative shrink-0 border-b border-[#E5EAF3] bg-white px-3 py-2 shadow-nexus-sm z-10 flex flex-wrap items-center justify-between gap-2 md:min-h-14 md:px-5 md:grid md:grid-cols-[1fr_auto_1fr] md:flex-nowrap md:items-center md:gap-2">
          <div className="order-1 md:order-none flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Botón para abrir/cerrar cajón de navegación */}
            <button
              type="button"
              onClick={() => {
                setMenuGeneralAbierto(true);
              }}
              aria-expanded={menuGeneralAbierto}
              aria-label="Abrir menú de navegación"
              className="inline-flex min-h-[40px] min-w-[40px] justify-center px-2.5 py-1.5 rounded-xl bg-[#F6F8FC] hover:bg-[#E5EAF3] text-[#101D49] text-xs font-semibold items-center gap-1.5 shrink-0 cursor-pointer shadow-2xs"
              title="Abrir menú de navegación"
            >
              <PanelLeft className="w-4 h-4 text-[#2457E8] shrink-0" />
              <span className="hidden sm:inline">Menú</span>
            </button>

            <div className="flex items-center shrink-0 pl-0.5 sm:pl-1">
              <NexusLogo size="md" onClick={() => { setVistaPrincipal('planificador'); handleNuevaPlanificacion(); }} />
            </div>
          </div>

          {vistaPrincipal !== 'historial-documentos' && (
          <nav
            aria-label="Navegación principal"
            className="order-3 md:order-none w-full md:w-auto grid grid-cols-2 md:flex items-center gap-1 rounded-xl bg-[#F6F8FC] p-1 border border-[#E5EAF3] shrink-0 md:justify-self-center"
          >
            <button
              type="button"
              onClick={handleNuevaPlanificacion}
              className={`min-h-[38px] md:min-h-0 px-2 sm:px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                vistaPrincipal === 'planificador' ? 'bg-white text-[#101D49] shadow-sm' : 'text-[#64748B] hover:text-[#101D49]'
              }`}
            >
              Planificador
            </button>
            <button
              type="button"
              onClick={() => setVistaPrincipal('mis-planificaciones')}
              className={`min-h-[38px] md:min-h-0 px-2 sm:px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                vistaPrincipal === 'mis-planificaciones' ? 'bg-white text-[#101D49] shadow-sm' : 'text-[#64748B] hover:text-[#101D49]'
              }`}
            >
              Mis planificaciones
            </button>
          </nav>
          )}

          <div className="order-2 md:order-none flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setModalFeedbackAbierto(true)}
              aria-label="Ayuda y retroalimentación"
              className="min-h-[40px] min-w-[40px] md:min-h-[36px] md:min-w-0 justify-center px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border bg-white text-[#101D49] border-[#E5EAF3] hover:border-[#2457E8]/40 hover:bg-[#F6F8FC] transition-all flex items-center gap-1.5 cursor-pointer shadow-nexus-sm whitespace-nowrap"
              title="Enviar retroalimentación"
            >
              <MessageSquarePlus className="w-4 h-4 md:w-3.5 md:h-3.5 text-[#2457E8] shrink-0" />
              <span className="hidden sm:inline">Ayuda / Feedback</span>
            </button>
            {/* Las acciones del proyecto se gestionan desde el documento activo. */}
          </div>
        </header>

        {/* PANEL DESPLEGABLE DE PARÁMETROS DEL PROYECTO ACTIVO */}
        {conversacionActiva && mostrarAjustesContexto && (
          <div className="border-b border-slate-200 bg-slate-50 px-6 py-4 shrink-0">
            <div className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Institución Educativa
                </label>
                <input
                  type="text"
                  value={institucion}
                  onChange={(e) =>
                    actualizarParametroProyectoActivo('institucion', e.target.value)
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">UGEL</label>
                <input
                  type="text"
                  value={ugel}
                  onChange={(e) =>
                    actualizarParametroProyectoActivo('ugel', e.target.value)
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-slate-900"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  Docente Responsable
                </label>
                <input
                  type="text"
                  value={docente}
                  onChange={(e) =>
                    actualizarParametroProyectoActivo('docente', e.target.value)
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-slate-900"
                />
              </div>
            </div>
          </div>
        )}

        {/* BANNER DE NOTIFICACIONES / ERRORES FORMATEADOS (503 / ALTA DEMANDA + DEBUG DE CLAVES) */}
        {errorNotificacion && (
          <div className="bg-red-50 border-b border-red-200 px-6 py-3 flex flex-col gap-2 text-xs text-red-900 shrink-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                <span className="font-semibold">{errorNotificacion}</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {lastFailedSyncActionRef.current && (
                  <button
                    type="button"
                    onClick={() => {
                      if (lastFailedSyncActionRef.current) {
                        void lastFailedSyncActionRef.current();
                      }
                    }}
                    className="rounded-md border border-red-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-100 cursor-pointer"
                  >
                    Reintentar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setErrorNotificacion(null);
                    setDebugErrorDetalle(null);
                  }}
                  className="text-red-700 hover:underline font-semibold shrink-0 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}

        {avisoExito && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-emerald-900 shrink-0">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{avisoExito}</span>
            </div>
          </div>
        )}

        {/* CONTENIDO CENTRAL: FORMULARIO DE NUEVO PROYECTO O WORKSPACE CONVERSACIONAL */}
        {(() => {
          const bannerMigracion =
            pendingConflicts.length > 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 space-y-2">
                <p className="font-semibold">
                  Se encontraron {pendingConflicts.length} documento(s) con diferencias entre este dispositivo y tu cuenta.
                </p>
                <div className="space-y-2">
                  {pendingConflicts.map((conf) => (
                    <div
                      key={conf.clientDocumentId}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-amber-200 bg-white p-2.5"
                    >
                      <span className="font-medium text-[#101D49] break-words min-w-0">
                        {conf.title}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isMigratingLocal}
                          onClick={() => void handleResolverConflictoLocal(conf.clientDocumentId, 'keep_remote')}
                          className="min-h-[34px] rounded-lg border border-[#DCE5F5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#101D49] hover:bg-[#F8FAFF] disabled:opacity-50 cursor-pointer"
                        >
                          Conservar en la nube
                        </button>
                        <button
                          type="button"
                          disabled={isMigratingLocal}
                          onClick={() => void handleResolverConflictoLocal(conf.clientDocumentId, 'overwrite')}
                          className="min-h-[34px] rounded-lg bg-[#2457E8] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                        >
                          Usar versión local
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : pendingLocalMigration ? (
              <div className="rounded-xl border border-[#C9DCFF] bg-[#EEF4FF] p-3 text-xs text-[#101D49] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold">
                    Encontramos {pendingLocalMigration.projects.length} proyecto(s) ({pendingLocalMigration.totalDocuments} documento(s)) guardados en este dispositivo.
                  </p>
                  <p className="text-[11px] text-[#475569]">
                    ¿Deseas importarlos a tu cuenta? Los datos originales del navegador no se eliminarán.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isMigratingLocal}
                    onClick={handlePosponerMigracionLocal}
                    className="min-h-[36px] rounded-lg border border-[#C9DCFF] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#475569] hover:bg-[#F8FAFF] disabled:opacity-50 cursor-pointer"
                  >
                    Más tarde
                  </button>
                  <button
                    type="button"
                    disabled={isMigratingLocal}
                    onClick={() => void handleImportarProyectosLocales()}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#2457E8] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-50 cursor-pointer"
                  >
                    {isMigratingLocal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isMigratingLocal ? 'Importando…' : 'Importar a mi cuenta'}</span>
                  </button>
                </div>
              </div>
            ) : null;

          if (vistaPrincipal === 'historial-documentos') {
            return <HistorialDocumentosPage />;
          }

          if (vistaPrincipal !== 'mis-planificaciones') {
            return bannerMigracion ? (
              <div className="px-4 sm:px-6 pt-2.5 shrink-0">{bannerMigracion}</div>
            ) : null;
          }

          return (
            <MisPlanificacionesPage
              historial={historial}
              syncStatus={syncStatus}
              syncError={syncError}
              onRetrySync={() => {
                if (lastFailedSyncActionRef.current) {
                  void lastFailedSyncActionRef.current();
                } else if (userId) {
                  void cargarEspacioDesdeCuenta(userId);
                }
              }}
              localMigrationBanner={bannerMigracion}
              onAbrirDocumento={(proyectoId, documentoId) => {
                const proyecto = historialRef.current.find((item) => item.id === proyectoId);
                const mensaje = proyecto?.mensajes.find((item) => item.documento?.id === documentoId);
                if (!proyecto || !mensaje?.documento) return;
                handleSeleccionarProyecto(proyectoId, documentoId);
                setDocumentoEnfocadoId(documentoId);
                setAbrirViewerEnEdicion(false);
                setPanelDocumentoAbierto(true);
                setPanelDocumentoExpandido(true);
                setAsistenteAbierto(false);
              }}
              onEliminarDocumento={handleEliminarDocumento}
              onGenerarUnidad={(proyectoId, unidadNumero) => {
                if (isGenerating || bloqueoRetroalimentacionActivo) {
                  if (isGenerating) mostrarAvisoBloqueoMultitarea();
                  else mostrarAvisoBloqueoRetroalimentacion();
                  return;
                }
                const proyecto = historialRef.current.find((item) => item.id === proyectoId);
                if (!proyecto) return;
                const esCuna =
                  proyecto.parametrosBase.tipoDocumento === 'PLANIFICACION_CONTEXTO' ||
                  /ciclo\s*i\b|cuna/i.test(String(proyecto.parametrosBase.grado || ''));
                if (esCuna) {
                  setNivel('Inicial');
                  setModalPlanificacionContextoAbierto(true);
                  return;
                }
                handleSeleccionarProyecto(proyectoId);
                void handleGenerarORegenerarUnidad(unidadNumero, undefined, undefined, proyecto);
              }}
              onGenerarSesion={(proyectoId, unidadNumero, sesionNumero) => {
                if (isGenerating || bloqueoRetroalimentacionActivo) {
                  if (isGenerating) mostrarAvisoBloqueoMultitarea();
                  else mostrarAvisoBloqueoRetroalimentacion();
                  return;
                }
                const proyecto = historialRef.current.find((item) => item.id === proyectoId);
                if (!proyecto) return;
                const esCuna =
                  proyecto.parametrosBase.tipoDocumento === 'PLANIFICACION_CONTEXTO' ||
                  /ciclo\s*i\b|cuna/i.test(String(proyecto.parametrosBase.grado || ''));
                if (esCuna) {
                  setNivel('Inicial');
                  setModalPlanificacionContextoAbierto(true);
                  return;
                }
                handleSeleccionarProyecto(proyectoId);
                void handleGenerarORegenerarSesion(unidadNumero, sesionNumero, undefined, undefined, proyecto);
              }}
              onNuevaPlanificacion={handleNuevaPlanificacion}
              onEnviarRetroalimentacion={() => setModalFeedbackAbierto(true)}
              onSobreNexus={() => setSobreNexusAbierto(true)}
            />
          );
        })()}
        {vistaPrincipal === 'planificador' && (!conversacionActiva ? (
          <main className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden px-4 sm:px-6 lg:px-8 py-4 sm:py-5 lg:py-3 flex items-center justify-center">
            <section className="w-full max-w-5xl mx-auto flex flex-col justify-center gap-5 sm:gap-6 lg:gap-5">
              <div className="text-center space-y-3 sm:space-y-4">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-semibold bg-[#2457E8]/10 text-[#2457E8] border border-[#2457E8]/20">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>PLANIFICADOR CURRICULAR · CNEB</span>
                </div>
                <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold text-[#101D49] font-display tracking-tight leading-[1.08]">
                  Planifica mejor,<br className="hidden sm:block" /> enseña mejor.
                </h1>
                <p className="text-sm sm:text-base text-[#64748B] max-w-2xl mx-auto leading-relaxed">
                  Genera documentos curriculares con inteligencia artificial para Educación Inicial, Primaria y Secundaria.
                </p>
               
              </div>

            
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 text-left items-stretch">
                <button type="button" onClick={handleAbrirConfiguradorPCA} disabled={isGenerating || bloqueoRetroalimentacionActivo} className="group flex h-full min-h-[220px] sm:min-h-[236px] flex-col items-start rounded-2xl border border-[#DCE5F5] bg-white p-5 sm:p-5 shadow-nexus-sm hover:-translate-y-1 hover:border-[#2457E8] hover:shadow-nexus-md transition-all disabled:opacity-50 disabled:hover:translate-y-0">
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#2457E8]/10 text-[#2457E8]"><Calendar className="h-5 w-5" /></span>
                  <span className="block min-h-6 text-sm sm:text-base font-bold text-[#101D49]">Planificación anual (PCA)</span>
                  <span className="mt-1 block min-h-[42px] text-xs leading-relaxed text-[#475569]">Organiza la planificación curricular anual de Inicial, Primaria o Secundaria.</span>
                  <span className="mt-auto pt-3 inline-flex items-center gap-1 text-xs font-bold text-[#2457E8]">Crear planificación anual <ArrowRight className="h-3.5 w-3.5" /></span>
                </button>
                <button type="button" onClick={handleAbrirConfiguradorUnidad} disabled={isGenerating || bloqueoRetroalimentacionActivo} className="group flex h-full min-h-[220px] sm:min-h-[236px] flex-col items-start rounded-2xl border border-[#DCE5F5] bg-white p-5 sm:p-5 shadow-nexus-sm hover:-translate-y-1 hover:border-[#00A9CF] hover:shadow-nexus-md transition-all disabled:opacity-50 disabled:hover:translate-y-0">
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#00A9CF]/10 text-[#0087A8]"><BookOpen className="h-5 w-5" /></span>
                  <span className="block min-h-6 text-sm sm:text-base font-bold text-[#101D49]">Unidad didáctica</span>
                  <span className="mt-1 block min-h-[42px] text-xs leading-relaxed text-[#475569]">Diseña unidades didácticas para Inicial, Primaria o Secundaria.</span>
                  <span className="mt-auto pt-3 inline-flex items-center gap-1 text-xs font-bold text-[#0087A8]">Crear unidad didáctica <ArrowRight className="h-3.5 w-3.5" /></span>
                </button>
                <button type="button" onClick={handleAbrirConfiguradorSesion} disabled={isGenerating || bloqueoRetroalimentacionActivo} className="group flex h-full min-h-[220px] sm:min-h-[236px] flex-col items-start rounded-2xl border border-[#DCE5F5] bg-white p-5 sm:p-5 shadow-nexus-sm hover:-translate-y-1 hover:border-[#7654E8] hover:shadow-nexus-md transition-all disabled:opacity-50 disabled:hover:translate-y-0">
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#7654E8]/10 text-[#7654E8]"><FileText className="h-5 w-5" /></span>
                  <span className="block min-h-6 text-sm sm:text-base font-bold text-[#101D49]">Sesión de aprendizaje</span>
                  <span className="mt-1 block min-h-[42px] text-xs leading-relaxed text-[#475569]">Prepara sesiones de aprendizaje para Inicial, Primaria o Secundaria.</span>
                  <span className="mt-auto pt-3 inline-flex items-center gap-1 text-xs font-bold text-[#7654E8]">Crear sesión de aprendizaje <ArrowRight className="h-3.5 w-3.5" /></span>
                </button>
                <button
                  type="button"
                  data-testid="card-planificacion-contexto"
                  onClick={() => {
                    if (isGenerating || bloqueoRetroalimentacionActivo) return;
                    setModalPlanificacionContextoAbierto(true);
                  }}
                  disabled={isGenerating || bloqueoRetroalimentacionActivo}
                  className="group flex h-full min-h-[220px] sm:min-h-[236px] flex-col items-start rounded-2xl border border-[#F2D7C4] bg-[#FFFCF9] p-5 sm:p-5 shadow-nexus-sm hover:-translate-y-1 hover:border-[#C45B20] hover:shadow-nexus-md transition-all disabled:opacity-50 disabled:hover:translate-y-0"
                >
                  <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#2457E8]/10 text-[#2457E8]"><Baby className="h-5 w-5" /></span>
                  <span className="mb-1 inline-flex rounded-full bg-[#FFF1E8] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[#9A4317]">Inicial · Cunas · Ciclo I</span>
                  <span className="block min-h-6 text-sm sm:text-base font-bold text-[#101D49]">Planificación de Contexto</span>
                  <span className="mt-1 block min-h-[42px] text-xs leading-relaxed text-[#475569]">Organiza ambientes, materiales, exploración, juego libre y momentos de cuidado para bebés y niños pequeños.</span>
                  <span className="mt-auto pt-3 inline-flex items-center gap-1 text-xs font-bold text-[#2457E8]">Crear contexto <ArrowRight className="h-3.5 w-3.5" /></span>
                </button>
              </div>
            </section>
          </main>
        ) : (
          /* WORKSPACE CONVERSACIONAL DE IA NEXUS (SPLIT-SCREEN CHAT + PANEL DOCUMENTAL) */
          <div ref={workspaceContainerRef} className="flex-1 flex overflow-hidden min-h-0 relative select-none">
            {/* ÁREA DE CHAT CONVERSACIONAL (Columna Izquierda / Principal) */}
            <div
              style={
                panelDocumentoAbierto && docRamaActiva && !panelDocumentoExpandido && asistenteAbierto
                  ? { width: `${100 - anchoPanelDoc}%` }
                  : undefined
              }
              className={`flex flex-col min-w-0 h-full overflow-hidden select-text transition-[width] duration-200 ${
                docRamaActiva ? 'hidden' : 'flex-1 w-full'
              }`}
            >
              {/* Flujo de Mensajes Conversacionales con Scroll Independiente */}
              <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6">
                <div className="max-w-3xl mx-auto space-y-5 pb-6">
                  {/* PANTALLA INICIAL DEL CHAT (Cuando aún no hay mensajes en el proyecto) */}
                  {conversacionActiva.mensajes.length === 0 && (
                    <div className="flex flex-col items-center justify-center text-center py-8 sm:py-12 px-2 space-y-6 max-w-2xl mx-auto my-auto animate-in fade-in duration-300">
                      <NexusLogo size="lg" />
                      <div className="space-y-1.5">
                        <h2 className="text-xl sm:text-2xl font-extrabold text-[#101D49] font-display">
                          Hola, soy NEXUS. ¿Qué vamos a planificar hoy?
                        </h2>
                        <p className="text-xs sm:text-sm text-[#64748B] max-w-lg mx-auto leading-relaxed">
                          Tu asistente inteligente para desarrollar planificaciones curriculares alineadas al CNEB.
                        </p>
                      </div>

                      {/* 4 Sugerencias de Primeros Pasos Conectadas a Funciones Reales */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPromptChatInput('Generar la Planificación Curricular Anual (PCA) completa para el año lectivo alineada al CNEB');
                          }}
                          className="p-3.5 rounded-xl bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] hover:border-[#2457E8]/40 shadow-nexus-sm transition-all text-left flex items-start gap-3 cursor-pointer group"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[#2457E8]/10 text-[#2457E8] flex items-center justify-center shrink-0 group-hover:bg-[#2457E8] group-hover:text-white transition-all shadow-2xs">
                            <FileText className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[#101D49] block group-hover:text-[#2457E8] transition-colors">
                              Crear planificación anual
                            </span>
                            <span className="text-[11px] text-[#64748B] leading-tight block mt-0.5">
                              Matriz PCA con 8 unidades didácticas y competencias.
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPromptChatInput('Generar la Unidad Didáctica 1 con situación significativa retadora y criterios formativos');
                          }}
                          className="p-3.5 rounded-xl bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] hover:border-[#00A9CF]/40 shadow-nexus-sm transition-all text-left flex items-start gap-3 cursor-pointer group"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[#00A9CF]/10 text-[#00A9CF] flex items-center justify-center shrink-0 group-hover:bg-[#00A9CF] group-hover:text-white transition-all shadow-2xs">
                            <FileSpreadsheet className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[#101D49] block group-hover:text-[#00A9CF] transition-colors">
                              Desarrollar una unidad didáctica
                            </span>
                            <span className="text-[11px] text-[#64748B] leading-tight block mt-0.5">
                              Situación significativa, retos y productos integradores.
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPromptChatInput('Generar la Sesión de Aprendizaje 1 con secuencia didáctica de inicio, desarrollo y cierre');
                          }}
                          className="p-3.5 rounded-xl bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] hover:border-[#5935D8]/40 shadow-nexus-sm transition-all text-left flex items-start gap-3 cursor-pointer group"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[#5935D8]/10 text-[#5935D8] flex items-center justify-center shrink-0 group-hover:bg-[#5935D8] group-hover:text-white transition-all shadow-2xs">
                            <BookOpen className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[#101D49] block group-hover:text-[#5935D8] transition-colors">
                              Generar una sesión de aprendizaje
                            </span>
                            <span className="text-[11px] text-[#64748B] leading-tight block mt-0.5">
                              Momentos pedagógicos, procesos cognitivos y recursos.
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPromptChatInput('Mejorar y profundizar los criterios de evaluación formativa y rúbrica del documento actual');
                          }}
                          className="p-3.5 rounded-xl bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] hover:border-[#2457E8]/40 shadow-nexus-sm transition-all text-left flex items-start gap-3 cursor-pointer group"
                        >
                          <div className="w-8 h-8 rounded-lg bg-[#2457E8]/10 text-[#2457E8] flex items-center justify-center shrink-0 group-hover:bg-[#2457E8] group-hover:text-white transition-all shadow-2xs">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[#101D49] block group-hover:text-[#2457E8] transition-colors">
                              Mejorar un documento curricular
                            </span>
                            <span className="text-[11px] text-[#64748B] leading-tight block mt-0.5">
                              Desempeños precisados y evaluación formativa continua.
                            </span>
                          </div>
                        </button>
                      </div>
                    </div>
                  )}

                  {conversacionActiva.mensajes.map((msg) => {
                    if (msg.rol === 'user') {
                      /* MENSAJE DEL DOCENTE: Burbuja elegante y alineada a la derecha */
                      return (
                        <div key={msg.id} className="flex justify-end items-start gap-2.5 animate-in fade-in duration-200">
                          <div className="max-w-2xl bg-gradient-to-br from-[#101D49] to-[#1e293b] text-white rounded-2xl rounded-tr-xs p-3.5 sm:p-4 shadow-nexus-sm border border-[#2457E8]/20 space-y-1">
                            <div className="flex items-center justify-between gap-3 text-[10px] text-slate-300/80 pb-1 border-b border-white/10">
                              <span className="font-bold tracking-wide uppercase flex items-center gap-1.5 text-[#00A9CF]">
                                <User className="w-3.5 h-3.5" />
                                <span>Docente</span>
                              </span>
                              {msg.fecha && <span>{msg.fecha}</span>}
                            </div>
                            <p className="text-xs sm:text-sm leading-relaxed text-slate-100 whitespace-pre-wrap">{msg.contenidoTexto}</p>
                          </div>
                        </div>
                      );
                    }

                    /* MENSAJE DEL ASISTENTE CON ARTEFACTO CURRICULAR */
                    if (msg.documento) {
                      return (
                        <TarjetaDocumentoRama
                          key={msg.id}
                          msg={msg}
                          doc={msg.documento}
                          estaEnfocado={documentoEnfocadoId === msg.documento.id}
                          arbolProyecto={arbolProyectoActivo}
                          cargandoIA={isGenerating || bloqueoRetroalimentacionActivo}
                          onIntentoAccionDuranteCarga={
                            bloqueoRetroalimentacionActivo
                              ? mostrarAvisoBloqueoRetroalimentacion
                              : mostrarAvisoBloqueoMultitarea
                          }
                          onAbrirEnPanel={handleAbrirDocumentoEnPanel}
                          onAbrirArbolMovil={() => setMenuGeneralAbierto(true)}
                          onAbrirModal={handleAbrirDocumentoDesdeTarjeta}
                          onNavegarADocumento={(docId) =>
                            handleNavegarARama(conversacionActiva.id, docId)
                          }
                          onGenerarORegenerarUnidad={handleGenerarORegenerarUnidad}
                          onGenerarORegenerarSesion={handleGenerarORegenerarSesion}
                          onRegenerarDocumentoActual={handleRegenerarDocumentoActual}
                        />
                      );
                    }

                    /* RESPUESTA CONVERSACIONAL DE NEXUS */
                    return (
                      <div key={msg.id} className="flex items-start gap-3 animate-in fade-in duration-200">
                        <div className="shrink-0 mt-1">
                          <NexusLogo size="sm" />
                        </div>
                        <div className="bg-white border border-[#E5EAF3] rounded-2xl px-4 py-3 text-xs sm:text-sm text-[#101D49] shadow-nexus-sm space-y-1 max-w-2xl">
                          <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#2457E8] uppercase tracking-wider">
                            <span>NEXUS · Asistente Curricular</span>
                          </div>
                          <p className="leading-relaxed whitespace-pre-wrap">{msg.contenidoTexto}</p>
                        </div>
                      </div>
                    );
                  })}

                  {/* PANTALLA DE CARGA INTERACTIVA CON RECOMENDACIONES CNEB ROTATIVAS */}
                  {isGenerating && (
                    <div className="flex items-start gap-3.5 animate-in fade-in duration-300">
                      <div className="shrink-0 mt-1">
                        <NexusLogo size="sm" />
                      </div>
                      <div className="flex-1 max-w-2xl bg-white border border-[#2457E8]/30 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-nexus-md ring-2 ring-[#2457E8]/10 overflow-hidden relative">
                        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#2457E8] via-[#00A9CF] to-[#5935D8] animate-pulse" />

                        <div className="flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-[#101D49]">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Loader2 className="w-4 h-4 animate-spin text-[#2457E8] shrink-0" />
                            <span className="truncate">
                              {progresoGeneracionTexto ||
                                'Elaborando documento curricular alineado al CNEB y sincronizando con el árbol...'}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-[#F6F8FC] border border-[#E5EAF3] text-[#64748B] shrink-0">
                            En proceso
                          </span>
                        </div>

                        <div className="p-3.5 rounded-xl bg-gradient-to-br from-[#2457E8]/5 to-[#5935D8]/5 border border-[#2457E8]/15 flex items-start gap-2.5 text-xs text-[#101D49] transition-all duration-300">
                          <Lightbulb className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#2457E8]">
                              Recomendación Pedagógica CNEB ({indiceRecomendacionCarga + 1}/
                              {RECOMENDACIONES_CNEB_CARGA.length})
                            </span>
                            <p className="leading-relaxed text-slate-700">{recomendacionActual}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={chatBottomRef} />
                </div>
              </div>

              {/* COMPOSER INTELIGENTE DE INTERACCIÓN CON IA (Fijo al fondo del Chat) */}
              <footer className="border-t border-[#E5EAF3] bg-white/95 backdrop-blur-sm px-3 sm:px-6 py-2.5 sm:py-3 shrink-0 shadow-lg">
                <div className="max-w-3xl mx-auto space-y-2">
                  {/* Indicador de Rama Activa + Botones de Continuidad Inmediata */}
                  {docRamaActiva && (
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#F6F8FC] border border-[#E5EAF3] rounded-xl text-xs">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setMenuGeneralAbierto(true)}
                          className="md:hidden px-2 py-0.5 rounded bg-white border border-[#E5EAF3] text-[#101D49] font-semibold flex items-center gap-1 shrink-0 cursor-pointer shadow-2xs"
                          title="Abrir árbol de proyectos"
                        >
                          <FolderOpen className="w-3 h-3 text-[#2457E8]" />
                          <span>Árbol</span>
                        </button>
                        <span className="w-2 h-2 rounded-full bg-[#2457E8] animate-pulse shrink-0" />
                        <span className="text-[#64748B] text-[11px] hidden sm:inline">Rama Activa:</span>
                        <span className="font-bold text-[#101D49] truncate font-mono text-[11px] sm:text-xs">
                          {mensajeRamaActiva?.etiquetaRama || docRamaActiva.tituloDocumento}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAbrirDocumentoEnPanel(docRamaActiva.id)}
                          className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold text-[#2457E8] hover:bg-[#2457E8]/10 cursor-pointer transition-colors"
                          title="Abrir este documento en el panel lateral"
                        >
                          <Eye className="w-3 h-3" />
                          <span className="hidden sm:inline">Ver en Panel</span>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {docRamaActiva.tipoDocumento === 'SESION' && (
                          <>
                            <button
                              type="button"
                              aria-disabled={isGenerating || bloqueoRetroalimentacionActivo}
                              onClick={() =>
                                handleGenerarORegenerarSesion(
                                  unidadActivaBarra,
                                  sesionActivaBarra + 1
                                )
                              }
                              className={`min-h-[30px] px-2.5 py-1 bg-[#101D49] hover:bg-[#1a2d70] text-white text-[11px] sm:text-xs font-bold rounded-lg transition-all flex items-center gap-1 shadow-2xs ${
                                isGenerating || bloqueoRetroalimentacionActivo
                                  ? 'opacity-50 cursor-not-allowed'
                                  : 'cursor-pointer active:scale-95'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5 text-[#00A9CF] shrink-0" />
                              <span className="sm:hidden">+ Sesión {sesionActivaBarra + 1}</span>
                              <span className="hidden sm:inline">
                                + Generar Sesión {sesionActivaBarra + 1}
                              </span>
                            </button>
                            {arbolProyectoActivo.pcaPrincipal && unidadActivaBarra < 8 && (
                              <button
                                type="button"
                                aria-disabled={isGenerating || bloqueoRetroalimentacionActivo}
                                onClick={() =>
                                  handleGenerarORegenerarUnidad(unidadActivaBarra + 1)
                                }
                                className={`min-h-[30px] px-2.5 py-1 bg-white hover:bg-[#F6F8FC] text-[#101D49] border border-[#E5EAF3] text-[11px] sm:text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 shadow-2xs ${
                                  isGenerating || bloqueoRetroalimentacionActivo
                                    ? 'opacity-50 cursor-not-allowed'
                                    : 'cursor-pointer'
                                }`}
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
                                <span className="sm:hidden">+ U{unidadActivaBarra + 1}</span>
                                <span className="hidden sm:inline">
                                  + Crear Unidad {unidadActivaBarra + 1}
                                </span>
                              </button>
                            )}
                          </>
                        )}

                        {docRamaActiva.tipoDocumento === 'UNIDAD' && (
                          <>
                            <button
                              type="button"
                              aria-disabled={isGenerating || bloqueoRetroalimentacionActivo}
                              onClick={() =>
                                handleGenerarORegenerarSesion(unidadActivaBarra, 1)
                              }
                              className={`min-h-[30px] px-2.5 py-1 bg-[#101D49] hover:bg-[#1a2d70] text-white text-[11px] sm:text-xs font-bold rounded-lg transition-all flex items-center gap-1 shadow-2xs ${
                                isGenerating || bloqueoRetroalimentacionActivo
                                  ? 'opacity-50 cursor-not-allowed'
                                  : 'cursor-pointer active:scale-95'
                              }`}
                            >
                              <BookOpen className="w-3.5 h-3.5 text-[#00A9CF] shrink-0" />
                              <span className="sm:hidden">+ Sesión 1 (U{unidadActivaBarra})</span>
                              <span className="hidden sm:inline">
                                + Generar Sesión 1 de la Unidad {unidadActivaBarra}
                              </span>
                            </button>
                            {arbolProyectoActivo.pcaPrincipal && unidadActivaBarra < 8 && (
                              <button
                                type="button"
                                aria-disabled={isGenerating || bloqueoRetroalimentacionActivo}
                                onClick={() =>
                                  handleGenerarORegenerarUnidad(unidadActivaBarra + 1)
                                }
                                className={`min-h-[30px] px-2.5 py-1 bg-white hover:bg-[#F6F8FC] text-[#101D49] border border-[#E5EAF3] text-[11px] sm:text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 shadow-2xs ${
                                  isGenerating || bloqueoRetroalimentacionActivo
                                    ? 'opacity-50 cursor-not-allowed'
                                    : 'cursor-pointer'
                                }`}
                              >
                                <FileSpreadsheet className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
                                <span className="sm:hidden">+ Unidad {unidadActivaBarra + 1}</span>
                                <span className="hidden sm:inline">
                                  + Generar Unidad {unidadActivaBarra + 1}
                                </span>
                              </button>
                            )}
                          </>
                        )}

                        {docRamaActiva.tipoDocumento === 'PCA' && (
                          <button
                            type="button"
                            aria-disabled={isGenerating || bloqueoRetroalimentacionActivo}
                            onClick={() => handleGenerarORegenerarUnidad(1)}
                            className={`min-h-[30px] px-3 py-1 bg-[#101D49] hover:bg-[#1a2d70] text-white text-[11px] sm:text-xs font-bold rounded-lg transition-all flex items-center gap-1 shadow-2xs ${
                              isGenerating || bloqueoRetroalimentacionActivo
                                ? 'opacity-50 cursor-not-allowed'
                                : 'cursor-pointer active:scale-95'
                            }`}
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5 text-[#00A9CF] shrink-0" />
                            <span>+ Generar Unidad Didáctica 1</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Sugerencias Rápidas de Instrucción Contextuales (Adaptables sin Scroll Horizontal) */}
                  {(() => {
                    const sugerenciasContextuales =
                      docRamaActiva?.tipoDocumento === 'PCA'
                        ? [
                            {
                              label: '+ Unidad Didáctica 1',
                              prompt: 'Generar la Unidad Didáctica 1 articulada con esta Matriz PCA',
                            },
                            {
                              label: '+ Ajustar competencias',
                              prompt: 'Ajustar la distribución de competencias, capacidades y estándares CNEB',
                            },
                            {
                              label: '+ Precisar desempeños',
                              prompt: 'Profundizar los desempeños precisados y evidencias de aprendizaje',
                            },
                            {
                              label: '+ Completar matriz',
                              prompt: 'Generar la Planificación Curricular Anual (PCA) completa para el año lectivo',
                            },
                          ]
                        : docRamaActiva?.tipoDocumento === 'UNIDAD'
                        ? [
                            {
                              label: '+ Sesión de Aprendizaje 1',
                              prompt: `Generar la Sesión de Aprendizaje 1 de la Unidad ${unidadActivaBarra || 1}`,
                            },
                            {
                              label: '+ Situación significativa',
                              prompt: 'Mejorar la situación significativa con un reto pedagógico más desafiante',
                            },
                            {
                              label: '+ Criterios formativos',
                              prompt: 'Precisar los criterios de evaluación formativa y productos integradores',
                            },
                            {
                              label: `+ Unidad ${Math.min(8, (unidadActivaBarra || 1) + 1)}`,
                              prompt: `Generar la Unidad Didáctica ${Math.min(8, (unidadActivaBarra || 1) + 1)} articulada al PCA`,
                            },
                          ]
                        : docRamaActiva?.tipoDocumento === 'SESION'
                        ? [
                            {
                              label: `+ Sesión ${sesionActivaBarra + 1}`,
                              prompt: `Generar la Sesión de Aprendizaje ${sesionActivaBarra + 1} de la Unidad ${unidadActivaBarra || 1}`,
                            },
                            {
                              label: '+ Momentos pedagógicos',
                              prompt: 'Detallar las actividades estratégicas de Inicio, Desarrollo y Cierre con procesos cognitivos',
                            },
                            {
                              label: '+ Rúbrica formativa',
                              prompt: 'Elaborar rúbrica de evaluación formativa con escala de logro (AD, A, B, C)',
                            },
                            {
                              label: '+ Atención diferenciada',
                              prompt: 'Incorporar adaptaciones pedagógicas para estudiantes con ritmos diversos de aprendizaje',
                            },
                          ]
                        : [
                            {
                              label: '+ Planificación anual',
                              prompt: 'Generar la Planificación Curricular Anual (PCA) completa para el año lectivo alineada al CNEB',
                            },
                            {
                              label: '+ Unidad didáctica',
                              prompt: 'Desarrollar una unidad didáctica con situación significativa retadora',
                            },
                            {
                              label: '+ Sesión de aprendizaje',
                              prompt: 'Generar una sesión de aprendizaje con secuencia didáctica completa',
                            },
                            {
                              label: '+ Criterios CNEB',
                              prompt: 'Mejorar y precisar los criterios de evaluación y desempeños',
                            },
                          ];

                    return (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] pb-0.5">
                        <span className="text-[#64748B] font-bold text-[10px] uppercase tracking-wider shrink-0 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-[#2457E8]" />
                          <span>Sugerencias:</span>
                        </span>
                        {sugerenciasContextuales.map((sug, sIdx) => (
                          <button
                            key={sIdx}
                            type="button"
                            disabled={isGenerating || bloqueoRetroalimentacionActivo}
                            onClick={() => setPromptChatInput(sug.prompt)}
                            className="px-2.5 py-1 rounded-lg bg-[#F6F8FC] hover:bg-[#2457E8]/10 text-slate-700 hover:text-[#2457E8] border border-[#E5EAF3] transition-colors shrink-0 cursor-pointer disabled:opacity-50 font-medium shadow-2xs"
                          >
                            {sug.label}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  {/* Input de Instrucción / Continuación Conversacional Sin Desbordamientos */}
                  <form onSubmit={handleEnviarMensajeChat} className="flex items-center gap-2 w-full min-w-0">
                    <div className="relative flex-1 min-w-0">
                      <input
                        type="text"
                        value={promptChatInput}
                        onChange={(e) => setPromptChatInput(e.target.value)}
                        disabled={isGenerating || bloqueoRetroalimentacionActivo}
                        placeholder={
                          bloqueoRetroalimentacionActivo
                            ? 'Completa la retroalimentación pendiente en el modal para seguir generando...'
                            : isGenerating
                            ? 'Generación en curso... espera unos segundos.'
                            : docRamaActiva?.tipoDocumento === 'SESION'
                            ? `Continuar desde ${
                                mensajeRamaActiva?.etiquetaRama || 'esta Sesión'
                              } (ej. "Generar Sesión ${
                                sesionActivaBarra + 1
                              }", "Añadir rúbrica de evaluación")...`
                            : docRamaActiva?.tipoDocumento === 'UNIDAD'
                            ? `Continuar desde Unidad ${unidadActivaBarra} (ej. "Generar Sesión 1", "Ajusta el reto")...`
                            : 'Escribe una instrucción (ej. "Genera la Unidad 3" o "Ajusta la situación significativa")...'
                        }
                        className="w-full min-h-[44px] sm:min-h-[46px] px-3.5 sm:px-4 py-2 bg-white border border-[#E5EAF3] rounded-xl text-xs sm:text-sm text-[#101D49] placeholder:text-[#64748B] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-nexus-sm"
                      />
                      <span className="hidden lg:block absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-[#64748B] pointer-events-none">
                        Enter ↵
                      </span>
                    </div>
                    <button
                      type="submit"
                      disabled={isGenerating || bloqueoRetroalimentacionActivo}
                      className="min-h-[44px] sm:min-h-[46px] px-4 sm:px-5 py-2 bg-gradient-to-r from-[#2457E8] via-[#101D49] to-[#5935D8] hover:from-[#1b46bf] hover:to-[#4323b5] disabled:opacity-50 text-white text-xs sm:text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow-nexus-sm active:scale-95"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span className="hidden xs:inline">Enviar</span>
                    </button>
                  </form>
                </div>
              </footer>
            </div>

            {/* La lectura documental se presenta exclusivamente en el modal unificado. */}

          </div>
        ))}
      </div>

      {/* VISOR UNIFICADO DE LECTURA Y EDICIÓN INLINE: independiente de ModalEditorCurricular. */}
      {panelDocumentoExpandido && panelDocumentoAbierto && docRamaActiva && conversacionActiva && (
        <PanelDocumentoCurricular
          abierto={true}
          expandido={true}
          modoModal={true}
          doc={docRamaActiva}
          mensajeId={mensajeRamaActiva?.id}
          arbolProyecto={arbolProyectoActivo}
          cargandoIA={isGenerating || bloqueoRetroalimentacionActivo}
          iniciarEnEdicion={abrirViewerEnEdicion}
          onEdicionIniciada={() => setAbrirViewerEnEdicion(false)}
          onCerrar={handleCerrarVisorDocumento}
          onToggleExpandir={handleCerrarVisorDocumento}
          onGuardarDocumento={handleGuardarDocumentoInline}
          onExportarPDF={handleExportarPDFDirecto}
          onDescargarJSON={handleDescargarDocumentoJSON}
          onNavegarADocumento={(docId) => {
            setDocumentoEnfocadoId(docId);
            setAbrirViewerEnEdicion(false);
            setPanelDocumentoAbierto(true);
            setPanelDocumentoExpandido(true);
          }}
          onGenerarORegenerarUnidad={handleGenerarORegenerarUnidad}
          onGenerarORegenerarSesion={handleGenerarORegenerarSesion}
          onRegenerarDocumentoActual={handleRegenerarDocumentoActual}
        />
      )}

      {/* Notificación flotante por encima del visor/editor para resultados de exportación PDF */}
      {toastModalPDF && (
        <div
          role={toastModalPDF.tipo === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-[110] max-w-md rounded-xl border px-4 py-3 text-xs font-semibold shadow-xl flex items-center gap-2.5 ${
            toastModalPDF.tipo === 'error'
              ? 'border-red-300 bg-red-50 text-red-900'
              : 'border-emerald-300 bg-emerald-50 text-emerald-900'
          }`}
        >
          {toastModalPDF.tipo === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-red-700" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          )}
          <span className="min-w-0 break-words">{toastModalPDF.mensaje}</span>
          <button
            type="button"
            onClick={() => setToastModalPDF(null)}
            className="ml-1 shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ASISTENTE PROGRESIVO DE CONFIGURACIÓN CURRICULAR (FASE 3.3) */}
      <ModalConfiguradorCurricular
        abierto={modalConfiguradorAbierto}
        nivel={nivel}
        setNivel={setNivel}
        onCambiarNivel={(nuevoNivel) => {
          // Mantener el mismo modal, el mismo tipo de documento y todos los datos generales;
          // actualizar únicamente nivel y opciones curriculares por defecto incompatibles.
          configuradorRequestSeqRef.current += 1;
          setErrorModalConfigurador(null);
          setNivel(nuevoNivel);
          if (nuevoNivel === 'Inicial') {
            setGrado('4 años de Inicial');
            setArea('Personal Social');
          } else if (nuevoNivel === 'Primaria') {
            setGrado('1.° de Primaria');
            setArea('Personal Social');
          } else {
            setGrado('1.° de Secundaria');
            setArea('Desarrollo Personal, Ciudadanía y Cívica');
          }
        }}
        onCerrar={() => {
          configuradorRequestSeqRef.current += 1;
          setModalConfiguradorAbierto(false);
          setContextoHeredadoModal(null);
          setErrorModalConfigurador(null);
        }}
        grado={grado}
        setGrado={setGrado}
        area={area}
        setArea={setArea}
        periodo={periodo}
        setPeriodo={setPeriodo}
        institucion={institucion}
        setInstitucion={setInstitucion}
        ugel={ugel}
        setUgel={setUgel}
        docente={docente}
        setDocente={setDocente}
        dre={dre}
        setDre={setDre}
        director={director}
        setDirector={setDirector}
        diagnostico={diagnostico}
        setDiagnostico={setDiagnostico}
        contexto={contexto}
        setContexto={setContexto}
        onSubmit={handleCrearNuevoProyectoPCA}
        onGenerarInicialJardin={handleGenerarDocumentoInicialJardin}
        onGenerarSecundaria={handleGenerarDocumentoSecundaria}
        contextoHeredado={contextoHeredadoModal}
        onConfirmarGeneracionHeredada={async ({ contexto: ctx, seleccionPrimaria, seleccionInicial }) => {
          const proyecto = historialRef.current.find((item) => item.id === ctx.proyectoId);
          setModalConfiguradorAbierto(false);
          setContextoHeredadoModal(null);
          if (!proyecto) return;
          if (ctx.modo === 'UNIDAD_DESDE_PCA') {
            await handleGenerarORegenerarUnidad(
              ctx.unidadNumero,
              undefined,
              undefined,
              proyecto,
              { seleccionPrimaria, seleccionInicial }
            );
          } else {
            await handleGenerarORegenerarSesion(
              ctx.unidadNumero,
              ctx.sesionNumero ?? 1,
              undefined,
              undefined,
              proyecto,
              { seleccionPrimaria, seleccionInicial }
            );
          }
        }}
        isGenerating={isGenerating}
        bloqueoRetroalimentacionActivo={bloqueoRetroalimentacionActivo}
        progresoGeneracionTexto={progresoGeneracionTexto}
        recomendacionActual={recomendacionActual}
        indiceRecomendacionCarga={indiceRecomendacionCarga}
        totalRecomendaciones={RECOMENDACIONES_CNEB_CARGA.length}
        tareaEnfoque={tareaEnfoqueModal}
        errorBackend={errorModalConfigurador}
        onLimpiarErrorBackend={() => {
          configuradorRequestSeqRef.current += 1;
          setErrorModalConfigurador(null);
        }}
        onLimpiarErrorCampoBackend={limpiarErrorCampoModalConfigurador}
      />

      {/* MODAL INDEPENDIENTE: PLANIFICACIÓN DE CONTEXTO — EDUCACIÓN INICIAL, CICLO I (CUNA) */}
      <ModalPlanificacionContextoInicial
        open={modalPlanificacionContextoAbierto}
        isGenerating={isGenerating}
        onClose={() => setModalPlanificacionContextoAbierto(false)}
        onSubmit={handleGenerarPlanificacionContexto}
      />

      {/* MODAL PARA SELECCIONAR PROYECTO O CREAR NUEVO PARA UNIDADES/SESIONES */}
      <ModalSeleccionProyectoRama
        abierto={Boolean(modalSeleccionRama)}
        tipoRama={modalSeleccionRama}
        historial={historial}
        onCerrar={() => setModalSeleccionRama(null)}
        onSeleccionarProyecto={(proyectoId) => {
          handleSeleccionarProyecto(proyectoId);
          setModalSeleccionRama(null);
        }}
        onCrearNuevoProyecto={() => {
          const tipo = modalSeleccionRama;
          setModalSeleccionRama(null);
          setContextoHeredadoModal(null);
          setTareaEnfoqueModal(tipo);
          setModalConfiguradorAbierto(true);
        }}
      />

      {/* ModalEditorCurricular ya no forma parte del flujo de lectura, edición o exportación. */}

      {sobreNexusAbierto && (
        <div role="dialog" aria-modal="true" aria-labelledby="sobre-nexus-titulo" className="fixed inset-0 z-[60] flex items-center justify-center bg-[#101D49]/40 p-4 backdrop-blur-sm">
          <section className="w-full max-w-md rounded-2xl border border-[#E5EAF3] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2457E8]">Planificación curricular inteligente</p>
                <h2 id="sobre-nexus-titulo" className="mt-1 text-xl font-bold text-[#101D49]">Sobre NEXUS</h2>
              </div>
              <button type="button" onClick={() => setSobreNexusAbierto(false)} aria-label="Cerrar" className="rounded-lg p-2 text-[#64748B] hover:bg-[#F6F8FC]"><X className="h-4 w-4" /></button>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-[#64748B]">NEXUS acompaña a los docentes en la elaboración, organización y edición de sus documentos de planificación curricular alineados al Currículo Nacional de la Educación Básica.</p>
            <p className="mt-3 rounded-xl bg-[#F6F8FC] p-3 text-xs leading-relaxed text-[#64748B]">La plataforma se encuentra en evolución continua. Tu retroalimentación nos ayuda a mejorar la experiencia y la calidad de los documentos generados.</p>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setSobreNexusAbierto(false)} className="rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]">Entendido</button>
            </div>
          </section>
        </div>
      )}

      {/* MODAL DE RETROALIMENTACIÓN DE LA VERSIÓN BETA */}
      <ModalRetroalimentacionBeta
        abierto={modalFeedbackAbierto}
        tipoDocumentoActivo={docRamaActiva?.tipoDocumento || 'PCA'}
        onCerrar={() => setModalFeedbackAbierto(false)}
      />

      {/* MODAL OBLIGATORIO DE RETROALIMENTACIÓN AL COMPLETAR 3 DOCUMENTOS GENERADOS */}
      <ModalRetroalimentacionObligatoria
        abierto={bloqueoRetroalimentacionActivo}
        documentosGeneradosCount={estadoFeedbackObligatorio.documentosGeneradosCount}
        formularioAbierto={estadoFeedbackObligatorio.formularioAbierto}
        tituloUltimoDocumento={
          docRamaActiva?.tituloDocumento ||
          conversacionActiva?.ultimoDocumento?.tituloDocumento
        }
        onAbrirFormulario={handleAbrirFormularioFeedback}
        onConfirmarRetroalimentacionEnviada={handleConfirmarRetroalimentacionObligatoria}
      />
    </div>
  );
}
