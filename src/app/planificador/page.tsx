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
  SesionSugeridaItem,
} from '../../lib/prompts';
import {
  descargarDocumentoCurricularPDF,
  generarNombreArchivoPorDefectoPDF,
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
  cargarEspacioTrabajo,
  descargarProyectoComoArchivoJSON,
  guardarEspacioTrabajo,
  importarProyectoDesdeJson,
  limpiarEspacioTrabajoActual,
  obtenerOCrearWorkspaceId,
} from '../../lib/workspace-storage';
import {
  EstadoRetroalimentacionObligatoria,
  GOOGLE_FORMS_FEEDBACK_URL,
  TEXTO_AVISO_VERSION_BETA,
  cargarEstadoAvisoBetaDescartado,
  cargarEstadoRetroalimentacionObligatoria,
  confirmarRetroalimentacionEnviada,
  estaGeneracionBloqueadaPorRetroalimentacion,
  guardarEstadoAvisoBetaDescartado,
  registrarAperturaFormularioRetroalimentacion,
  registrarDocumentoCurricularGenerado,
} from '../../lib/feedback-config';
import {
  ConversacionPlanificacion,
  MensajeChatCNEB,
  SidebarArbolProyectos,
  construirArbolDeRamas,
} from './components/SidebarArbolProyectos';
import { TarjetaDocumentoRama } from './components/TarjetaDocumentoRama';
import { PanelDocumentoCurricular } from './components/PanelDocumentoCurricular';
import { ModalEditorCurricular } from './components/ModalEditorCurricular';
import { ModalRetroalimentacionBeta } from './components/ModalRetroalimentacionBeta';
import { ModalRetroalimentacionObligatoria } from './components/ModalRetroalimentacionObligatoria';
import { ModalConfiguradorCurricular } from './components/ModalConfiguradorCurricular';
import { ModalSeleccionProyectoRama } from './components/ModalSeleccionProyectoRama';
import { NexusLogo } from './components/NexusLogo';
import { MisPlanificacionesPage } from './components/MisPlanificacionesPage';
import { NavigationDrawer } from './components/NavigationDrawer';

const MENSAJE_BLOQUEO_MULTITAREA =
  'Hay una generación en curso. Por favor espera unos segundos a que finalice para cambiar de proyecto o sección.';

const MENSAJE_BLOQUEO_RETROALIMENTACION =
  'Has generado 3 documentos curriculares. Por favor envía tu retroalimentación y pulsa «Ya envié mi retroalimentación» para continuar generando.';

const MENSAJE_ALTA_DEMANDA_503 =
  'Todos los proveedores de IA se encuentran saturados. Por favor, reintenta en unos segundos.';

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

function formatearGradoCorto(grado: string): string {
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
        etiquetaRama: 'PCA Anual (Matriz Maestra)',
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
  // Inicialización aislada por navegador desde localStorage (sin proyectos globales compartidos)
  const [estadoInicialWorkspace] = useState(() => cargarEspacioTrabajo());
  const [workspaceId, setWorkspaceId] = useState<string>(() =>
    estadoInicialWorkspace.workspaceId || obtenerOCrearWorkspaceId()
  );

  // 1. Estado del Sidebar (Escritorio vs Cajón Móvil), Beta y Retroalimentación
  const [sidebarAbierto, setSidebarAbierto] = useState<boolean>(false);
  const [sidebarMovilAbierto, setSidebarMovilAbierto] = useState<boolean>(false);
  const [vistaPrincipal, setVistaPrincipal] = useState<'planificador' | 'mis-planificaciones'>('planificador');
  const [sobreNexusAbierto, setSobreNexusAbierto] = useState(false);
  const [menuGeneralAbierto, setMenuGeneralAbierto] = useState(false);
  const [avisoBetaDescartado, setAvisoBetaDescartado] = useState<boolean>(() =>
    cargarEstadoAvisoBetaDescartado()
  );
  const [modalFeedbackAbierto, setModalFeedbackAbierto] = useState<boolean>(false);
  const [estadoFeedbackObligatorio, setEstadoFeedbackObligatorio] =
    useState<EstadoRetroalimentacionObligatoria>(() =>
      cargarEstadoRetroalimentacionObligatoria()
    );
  const bloqueoRetroalimentacionActivo = estaGeneracionBloqueadaPorRetroalimentacion(
    estadoFeedbackObligatorio
  );
  const [historial, setHistorial] = useState<ConversacionPlanificacion[]>(
    () => estadoInicialWorkspace.historial
  );
  const [conversacionActivaId, setConversacionActivaId] = useState<string | null>(
    () => estadoInicialWorkspace.conversacionActivaId
  );
  const [proyectosExpandidos, setProyectosExpandidos] = useState<Record<string, boolean>>(
    () => estadoInicialWorkspace.proyectosExpandidos
  );
  const [documentoEnfocadoId, setDocumentoEnfocadoId] = useState<string | null>(
    () => estadoInicialWorkspace.documentoEnfocadoId
  );

  // 2. Estado del Formulario Inicial y Parámetros del Proyecto PCA
  const [grado, setGrado] = useState<string>(
    () => estadoInicialWorkspace.parametrosFormulario.grado
  );
  const [area, setArea] = useState<string>(
    () => estadoInicialWorkspace.parametrosFormulario.area
  );
  const [periodo, setPeriodo] = useState<string>(
    () =>
      estadoInicialWorkspace.parametrosFormulario.periodo ||
      'Año Lectivo 2026 (I al IV Bimestre — 8 Unidades Didácticas)'
  );
  const [diagnostico, setDiagnostico] = useState<string>(
    () => estadoInicialWorkspace.parametrosFormulario.diagnostico
  );
  const [contexto, setContexto] = useState<string>(
    () => estadoInicialWorkspace.parametrosFormulario.contexto
  );
  const [institucion, setInstitucion] = useState<string>(
    () =>
      estadoInicialWorkspace.parametrosFormulario.institucion ||
      'I.E. N.° 1145 República de Colombia'
  );
  const [dre, setDre] = useState<string>(
    () => estadoInicialWorkspace.parametrosFormulario.dre || 'DRE Lima Metropolitana'
  );
  const [ugel, setUgel] = useState<string>(
    () =>
      estadoInicialWorkspace.parametrosFormulario.ugel ||
      'UGEL 05 San Juan de Lurigancho'
  );
  const [docente, setDocente] = useState<string>(
    () =>
      estadoInicialWorkspace.parametrosFormulario.docente ||
      'Lic. María Elena Paredes Rengifo'
  );
  const [director, setDirector] = useState<string>(
    () =>
      estadoInicialWorkspace.parametrosFormulario.director ||
      'Dr. Jorge Luis Mendoza Castro'
  );

  // 2.1. Estado del Asistente Progresivo de Configuración Curricular y Selección de Proyecto
  const [modalConfiguradorAbierto, setModalConfiguradorAbierto] = useState<boolean>(false);
  const [tareaEnfoqueModal, setTareaEnfoqueModal] = useState<'pca' | 'unidad' | 'sesion' | null>('pca');
  const [modalSeleccionRama, setModalSeleccionRama] = useState<'unidad' | 'sesion' | null>(null);

  // 3. Estado Conversacional, Carga Interactiva (isGenerating) y Control de Multitarea
  const [promptChatInput, setPromptChatInput] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progresoGeneracionTexto, setProgresoGeneracionTexto] = useState<string | null>(null);
  const [indiceRecomendacionCarga, setIndiceRecomendacionCarga] = useState<number>(0);
  const [alertaMultitarea, setAlertaMultitarea] = useState<string | null>(null);
  const [errorNotificacion, setErrorNotificacion] = useState<string | null>(null);
  const [debugErrorDetalle, setDebugErrorDetalle] = useState<string | null>(null);
  const [avisoExito, setAvisoExito] = useState<string | null>(null);
  const [mostrarAjustesContexto, setMostrarAjustesContexto] = useState<boolean>(false);

  // 4. Estado del Modal de Edición / Descarga PDF
  const [modalAbierto, setModalAbierto] = useState<boolean>(false);
  const [pestanaModal, setPestanaModal] = useState<'descargar' | 'formulario' | 'json'>(
    'descargar'
  );
  const [mensajeIdEnModal, setMensajeIdEnModal] = useState<string | null>(null);
  const [documentoBorrador, setDocumentoBorrador] = useState<DocumentoCurricularCNEB | null>(
    null
  );
  const [nombreArchivoPDF, setNombreArchivoPDF] = useState<string>('');
  const [jsonBorrador, setJsonBorrador] = useState<string>('');
  const [errorJsonBorrador, setErrorJsonBorrador] = useState<string | null>(null);
  const [avisoGuardadoExito, setAvisoGuardadoExito] = useState<string | null>(null);
  const [instruccionRegeneracionModal, setInstruccionRegeneracionModal] = useState<string>('');

  // 5. Estado del Panel de Documento Curricular (Canvas / Inspector de Artefacto)
  const [panelDocumentoAbierto, setPanelDocumentoAbierto] = useState<boolean>(true);
  const [panelDocumentoExpandido, setPanelDocumentoExpandido] = useState<boolean>(false);
  const [vistaMovilActiva, setVistaMovilActiva] = useState<'chat' | 'documento'>('chat');
  const [anchoPanelDoc, setAnchoPanelDoc] = useState<number>(50); // Porcentaje de 30% a 70%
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

  // Persistir automáticamente el espacio de trabajo completo en el localStorage de este navegador
  useEffect(() => {
    guardarEspacioTrabajo({
      workspaceId,
      conversacionActivaId,
      documentoEnfocadoId,
      proyectosExpandidos,
      parametrosFormulario: {
        tipoDocumento: 'PCA',
        nivel: 'Primaria',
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
      },
      historial,
    });
  }, [
    workspaceId,
    conversacionActivaId,
    documentoEnfocadoId,
    proyectosExpandidos,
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
    historial,
  ]);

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
    setPanelDocumentoAbierto(true);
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
    setConversacionActivaId(null);
    setDocumentoEnfocadoId(null);
    setPromptChatInput('');
    setErrorNotificacion(null);
  };

  const handleAbrirConfiguradorPCA = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    setTareaEnfoqueModal('pca');
    setModalConfiguradorAbierto(true);
  };

  const handleAbrirConfiguradorUnidad = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    if (historial.length > 0) {
      setModalSeleccionRama('unidad');
    } else {
      setTareaEnfoqueModal('unidad');
      setModalConfiguradorAbierto(true);
    }
  };

  const handleAbrirConfiguradorSesion = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    if (historial.length > 0) {
      setModalSeleccionRama('sesion');
    } else {
      setTareaEnfoqueModal('sesion');
      setModalConfiguradorAbierto(true);
    }
  };

  const handleEliminarProyecto = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    const filtrado = historial.filter((c) => c.id !== id);
    setHistorial(filtrado);
    if (conversacionActivaId === id) {
      const siguiente = filtrado.length > 0 ? filtrado[0] : null;
      setConversacionActivaId(siguiente ? siguiente.id : null);
      setDocumentoEnfocadoId(siguiente?.ultimoDocumento?.id || null);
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

    setHistorial((prev) =>
      prev.map((c) => {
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
        return {
          ...c,
          parametrosBase: nuevosParametros,
          mensajes: mensajesActualizados,
        };
      })
    );
  };

  /**
   * Limpia por completo el espacio de trabajo actual del navegador.
   */
  const handleLimpiarEspacioTrabajo = () => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    const estadoLimpio = limpiarEspacioTrabajoActual();
    setWorkspaceId(estadoLimpio.workspaceId);
    setHistorial(estadoLimpio.historial);
    setConversacionActivaId(estadoLimpio.conversacionActivaId);
    setDocumentoEnfocadoId(estadoLimpio.documentoEnfocadoId);
    setProyectosExpandidos(estadoLimpio.proyectosExpandidos);
    setGrado(estadoLimpio.parametrosFormulario.grado);
    setArea(estadoLimpio.parametrosFormulario.area);
    setPeriodo(
      estadoLimpio.parametrosFormulario.periodo ||
        'Año Lectivo 2026 (I al IV Bimestre — 8 Unidades Didácticas)'
    );
    setDiagnostico(estadoLimpio.parametrosFormulario.diagnostico);
    setContexto(estadoLimpio.parametrosFormulario.contexto);
    setInstitucion(
      estadoLimpio.parametrosFormulario.institucion ||
        'I.E. N.° 1145 República de Colombia'
    );
    setDre(estadoLimpio.parametrosFormulario.dre || 'DRE Lima Metropolitana');
    setUgel(
      estadoLimpio.parametrosFormulario.ugel || 'UGEL 05 San Juan de Lurigancho'
    );
    setDocente(
      estadoLimpio.parametrosFormulario.docente ||
        'Lic. María Elena Paredes Rengifo'
    );
    setDirector(
      estadoLimpio.parametrosFormulario.director ||
        'Dr. Jorge Luis Mendoza Castro'
    );
    setErrorNotificacion(null);
    setDebugErrorDetalle(null);
    setAvisoExito(
      'Espacio de trabajo local limpiado correctamente. Puedes crear un nuevo proyecto PCA o importar un archivo .json.'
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

      const proyectoImportado = resultado.proyecto;
      setHistorial((prev) => {
        const existe = prev.some((c) => c.id === proyectoImportado.id);
        if (existe) {
          return prev.map((c) =>
            c.id === proyectoImportado.id ? proyectoImportado : c
          );
        }
        return [proyectoImportado, ...prev];
      });

      setConversacionActivaId(proyectoImportado.id);
      setProyectosExpandidos((prev) => ({
        ...prev,
        [proyectoImportado.id]: true,
      }));
      setDocumentoEnfocadoId(proyectoImportado.ultimoDocumento?.id || null);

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

      setAvisoExito(
        resultado.reemplazoExistente
          ? `Proyecto "${proyectoImportado.tituloSidebar}" actualizado desde el archivo JSON.`
          : `Proyecto "${proyectoImportado.tituloSidebar}" importado y restaurado en tu espacio de trabajo.`
      );
      setTimeout(() => setAvisoExito(null), 4500);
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
      fechaActualizacion: 'Ejemplo demostrativo',
    };
    setHistorial((prev) => [demoLocal, ...prev]);
    setConversacionActivaId(demoLocal.id);
    setProyectosExpandidos((prev) => ({ ...prev, [demoLocal.id]: true }));
    setDocumentoEnfocadoId(demoLocal.ultimoDocumento?.id || null);
    setAvisoExito(
      'Proyecto demostrativo cargado en tu espacio de trabajo local.'
    );
    setTimeout(() => setAvisoExito(null), 3500);
  };

  /**
   * Llamada resiliente al endpoint /api/generar-documento con AbortController
   * y desbloqueo inmediato de `isGenerating` ante errores 503/429.
   */
  const invocarMotorCurricularAPI = async (
    payload: ParametrosPlanificacionCNEB
  ): Promise<DocumentoCurricularCNEB> => {
    const clientAbortController = new AbortController();
    const clientTimeoutId = setTimeout(() => {
      clientAbortController.abort();
    }, 160_000);

    try {
      const response = await fetch('/api/generar-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: clientAbortController.signal,
      });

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
        throw new Error(
          result.error ||
            result.message ||
            result.detalles?.join(' ') ||
            MENSAJE_ALTA_DEMANDA_503
        );
      }

      setDebugErrorDetalle(null);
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
    } finally {
      clearTimeout(clientTimeoutId);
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
  const handleCrearNuevoProyectoPCA = async (e: React.FormEvent, seleccionCurricular: ParametrosPlanificacionCNEB['seleccionCurricular']) => {
    e.preventDefault();
    if (bloqueoRetroalimentacionActivo) {
      mostrarAvisoBloqueoRetroalimentacion();
      return;
    }
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }

    setIsGenerating(true);
    setErrorNotificacion(null);
    setProgresoGeneracionTexto(
      'Diseñando la Matriz Maestra de tu PCA Anual con las 8 Unidades Didácticas...'
    );

    const payloadBase: ParametrosPlanificacionCNEB = {
      tipoDocumento: 'PCA',
      nivel: 'Primaria',
      grado,
      area,
      periodo,
      diagnostico:
        diagnostico.trim() ||
        'Los estudiantes requieren fortalecer competencias del área mediante actividades retadoras y trabajo colaborativo con materiales del Minedu.',
      contexto:
        contexto.trim() ||
        'Contexto escolar urbano-comunitario con participación activa de las familias y saberes locales.',
      institucion: institucion.trim() || 'I.E. N.° 1145 República de Colombia',
      dre: dre.trim() || 'DRE Lima Metropolitana',
      ugel: ugel.trim() || 'UGEL 05',
      docente: docente.trim() || 'Docente de Aula de Educación Primaria',
      director: director.trim() || 'Director(a) de la I.E.',
      ...(seleccionCurricular ? { seleccionCurricular } : {}),
    };

    try {
      const docPCA = await invocarMotorCurricularAPI(payloadBase);
      const nuevoProyectoId = `proj-pca-${Date.now()}`;
      const horaActual = new Date().toLocaleTimeString('es-PE', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const msgUsuario: MensajeChatCNEB = {
        id: `msg-u-${Date.now()}`,
        rol: 'user',
        contenidoTexto: `Generar Matriz Maestra de Planificación Curricular Anual (PCA) para ${grado} en el área de ${area}.`,
        fecha: `Hoy, ${horaActual}`,
      };

      const msgPCA: MensajeChatCNEB = {
        id: `msg-a-pca-${Date.now() + 1}`,
        rol: 'assistant',
        contenidoTexto: `Aquí tienes la Matriz Maestra de tu Planificación Curricular Anual (PCA) de ${area} para ${grado}, con el catálogo completo de las 8 Unidades Didácticas y sus Sesiones Sugeridas.`,
        fecha: `Hoy, ${horaActual}`,
        documento: docPCA,
        etiquetaRama: 'PCA Anual (Matriz Maestra)',
      };

      const nuevaConvInicial: ConversacionPlanificacion = {
        id: nuevoProyectoId,
        tituloSidebar: construirTituloProyectoPCA(grado, area),
        fechaActualizacion: `Hoy, ${horaActual}`,
        parametrosBase: payloadBase,
        mensajes: [msgUsuario, msgPCA],
        ultimoDocumento: docPCA,
      };

      setHistorial((prev) => [nuevaConvInicial, ...prev]);
      setConversacionActivaId(nuevoProyectoId);
      setProyectosExpandidos((prev) => ({ ...prev, [nuevoProyectoId]: true }));
      setDocumentoEnfocadoId(docPCA.id);
      setModalConfiguradorAbierto(false);

      registrarDocumentoNuevoConControlFeedback(docPCA);
    } catch (err) {
      setErrorNotificacion(
        err instanceof Error ? err.message : MENSAJE_ALTA_DEMANDA_503
      );
    } finally {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
    }
  };

  /**
   * Generar o Regenerar in-place una Unidad Didáctica específica (1 a 8)
   * usando la Matriz Maestra PCA y el contexto de unidades previas.
   */
  const handleGenerarORegenerarUnidad = async (
    unidadNumero: number,
    instruccionOpcional?: string,
    preservacion?: ContextoPreservacionDocumento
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

    setIsGenerating(true);
    setErrorNotificacion(null);
    setProgresoGeneracionTexto(
      `Desarrollando la Unidad Didáctica ${unidadNumero} con sus propósitos de aprendizaje y secuencia de sesiones...`
    );

    const { pcaDoc, unidadExistente, itemUnidadEnPCA, contextoContinuidadRama } =
      construirContextoContinuidadDeRama(conversacionActiva, unidadNumero);

    const esRegeneracion = Boolean(unidadExistente);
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
        c.id === conversacionActiva.id
          ? { ...c, mensajes: [...c.mensajes, msgUsuario] }
          : c
      )
    );

    try {
      const payloadDerivado: ParametrosPlanificacionCNEB = {
        ...conversacionActiva.parametrosBase,
        tipoDocumento: 'UNIDAD',
        unidadNumero,
        periodo: itemUnidadEnPCA
          ? `${itemUnidadEnPCA.faseOMomento} — Unidad Didáctica ${unidadNumero} (${itemUnidadEnPCA.duracion})`
          : `Unidad Didáctica ${unidadNumero} (4 a 5 semanas)`,
        sesionesSugeridasContexto: itemUnidadEnPCA?.sesionesSugeridas,
        contextoContinuidadRama,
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

      const nuevoDoc = await invocarMotorCurricularAPI(payloadDerivado);
      const { documento: docPreservado } = preservarEdicionesManuales(nuevoDoc, preservacion);
      const docFinal: DocumentoCurricularCNEB = {
        ...docPreservado,
        id: unidadExistente ? unidadExistente.id : nuevoDoc.id,
        unidadNumero,
      };

      setHistorial((prev) =>
        prev.map((c) => {
          if (c.id !== conversacionActiva.id) return c;

          if (esRegeneracion && unidadExistente) {
            const mensajesActualizados = c.mensajes.map((m) =>
              m.documento?.id === unidadExistente.id
                ? {
                    ...m,
                    contenidoTexto: `Aquí tienes la Unidad Didáctica ${unidadNumero} actualizada con los ajustes solicitados.`,
                    fecha: `Hoy, ${horaActual}`,
                    documento: docFinal,
                  }
                : m
            );
            return {
              ...c,
              fechaActualizacion: `Hoy, ${horaActual}`,
              mensajes: mensajesActualizados,
              ultimoDocumento: docFinal,
            };
          } else {
            const nuevoMsgAsistente: MensajeChatCNEB = {
              id: `msg-a-u${unidadNumero}-${Date.now()}`,
              rol: 'assistant',
              contenidoTexto: `Aquí tienes la Unidad Didáctica ${unidadNumero} articulada con tu Proyecto PCA. Cuando gustes, puedes continuar generando la Sesión 1 de esta unidad.`,
              fecha: `Hoy, ${horaActual}`,
              documento: docFinal,
              parentDocumentoId: pcaDoc?.id,
              etiquetaRama: `Unidad Didáctica ${unidadNumero}`,
              unidadNumero,
            };
            return {
              ...c,
              fechaActualizacion: `Hoy, ${horaActual}`,
              mensajes: [...c.mensajes, nuevoMsgAsistente],
              ultimoDocumento: docFinal,
            };
          }
        })
      );

      setDocumentoEnfocadoId(docFinal.id);
      if (!esRegeneracion) {
        registrarDocumentoNuevoConControlFeedback(docFinal);
      }
      setTimeout(() => {
        const el = document.getElementById(`doc-card-${docFinal.id}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      return true;
    } catch (err) {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
      setHistorial((prev) =>
        prev.map((c) =>
          c.id === conversacionActiva.id
            ? { ...c, mensajes: c.mensajes.filter((m) => m.id !== msgUsuarioId) }
            : c
        )
      );
      const msgError =
        err instanceof Error ? err.message : MENSAJE_ALTA_DEMANDA_503;
      setErrorNotificacion(msgError);
      return false;
    } finally {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
    }
  };

  /**
   * Generar o Regenerar in-place una Sesión de Aprendizaje X perteneciente a la Unidad N,
   * inyectando el contexto de la Unidad padre y las Sesiones previas (1..X-1).
   */
  const handleGenerarORegenerarSesion = async (
    unidadNumero: number,
    sesionNumero: number,
    instruccionOpcional?: string,
    preservacion?: ContextoPreservacionDocumento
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

    setIsGenerating(true);
    setErrorNotificacion(null);
    setProgresoGeneracionTexto(
      `Diseñando la Sesión de Aprendizaje ${sesionNumero} (Unidad ${unidadNumero}) con momentos de Inicio, Desarrollo y Cierre...`
    );

    const arbol = construirArbolDeRamas(conversacionActiva);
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
    } = construirContextoContinuidadDeRama(conversacionActiva, unidadNumero, sesionNumero);

    const esRegeneracion = Boolean(sesionExistente);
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
        c.id === conversacionActiva.id
          ? { ...c, mensajes: [...c.mensajes, msgUsuario] }
          : c
      )
    );

    try {
      const payloadDerivado: ParametrosPlanificacionCNEB = {
        ...conversacionActiva.parametrosBase,
        tipoDocumento: 'SESION',
        unidadNumero,
        sesionNumero,
        periodo: `Unidad ${unidadNumero} — Sesión ${sesionNumero} (${
          sesionSugeridaActual?.duracion || '90 minutos'
        })`,
        contextoContinuidadRama,
        matrizCurricularUnidadPadre,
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

      const nuevoDoc = await invocarMotorCurricularAPI(payloadDerivado);
      const { documento: docPreservado } = preservarEdicionesManuales(nuevoDoc, preservacion);
      const parentId = unidadExistente?.id || pcaDoc?.id;
      const docFinal: DocumentoCurricularCNEB = {
        ...docPreservado,
        id: sesionExistente ? sesionExistente.id : nuevoDoc.id,
        unidadNumero,
        sesionNumero,
      };

      setHistorial((prev) =>
        prev.map((c) => {
          if (c.id !== conversacionActiva.id) return c;

          if (esRegeneracion && sesionExistente) {
            const mensajesActualizados = c.mensajes.map((m) =>
              m.documento?.id === sesionExistente.id
                ? {
                    ...m,
                    contenidoTexto: `Aquí tienes la Sesión ${sesionNumero} de la Unidad Didáctica ${unidadNumero} actualizada según tus indicaciones.`,
                    fecha: `Hoy, ${horaActual}`,
                    documento: docFinal,
                  }
                : m
            );
            return {
              ...c,
              fechaActualizacion: `Hoy, ${horaActual}`,
              mensajes: mensajesActualizados,
              ultimoDocumento: docFinal,
            };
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
            return {
              ...c,
              fechaActualizacion: `Hoy, ${horaActual}`,
              mensajes: [...c.mensajes, nuevoMsgAsistente],
              ultimoDocumento: docFinal,
            };
          }
        })
      );

      setDocumentoEnfocadoId(docFinal.id);
      if (!esRegeneracion) {
        registrarDocumentoNuevoConControlFeedback(docFinal);
      }
      setTimeout(() => {
        const el = document.getElementById(`doc-card-${docFinal.id}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
      return true;
    } catch (err) {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
      setHistorial((prev) =>
        prev.map((c) =>
          c.id === conversacionActiva.id
            ? { ...c, mensajes: c.mensajes.filter((m) => m.id !== msgUsuarioId) }
            : c
        )
      );
      const msgError =
        err instanceof Error ? err.message : MENSAJE_ALTA_DEMANDA_503;
      setErrorNotificacion(msgError);
      return false;
    } finally {
      setIsGenerating(false);
      setProgresoGeneracionTexto(null);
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

      setHistorial((prev) =>
        prev.map((c) => {
          if (c.id !== conversacionActiva.id) return c;
          return {
            ...c,
            fechaActualizacion: `Hoy, ${horaActual}`,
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
        })
      );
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
  const abrirModalDocumento = (
    mensajeId: string,
    doc: DocumentoCurricularCNEB,
    modoInicial: 'descargar' | 'formulario' | 'json'
  ) => {
    if (isGenerating) {
      mostrarAvisoBloqueoMultitarea();
      return;
    }
    const copiaDoc = JSON.parse(JSON.stringify(doc)) as DocumentoCurricularCNEB;
    setMensajeIdEnModal(mensajeId);
    setDocumentoBorrador(copiaDoc);
    setNombreArchivoPDF(generarNombreArchivoPorDefectoPDF(copiaDoc));
    setJsonBorrador(JSON.stringify(copiaDoc, null, 2));
    setErrorJsonBorrador(null);
    setAvisoGuardadoExito(null);
    setInstruccionRegeneracionModal('');
    setPestanaModal(modoInicial);
    setModalAbierto(true);
  };

  /**
   * Guardar edición manual del modal y sincronizar datos institucionales en todas las ramas
   */
  const handleGuardarCambiosModal = (): DocumentoCurricularCNEB | null => {
    if (!documentoBorrador || !mensajeIdEnModal || !conversacionActivaId) return null;

    let docFinal = documentoBorrador;
    if (pestanaModal === 'json') {
      try {
        docFinal = JSON.parse(jsonBorrador) as DocumentoCurricularCNEB;
        setErrorJsonBorrador(null);
        setDocumentoBorrador(docFinal);
      } catch (e) {
        setErrorJsonBorrador(
          e instanceof Error ? e.message : 'El formato JSON ingresado no es válido.'
        );
        return null;
      }
    }

    const documentoPrevio = conversacionActiva?.mensajes.find(
      (mensaje) => mensaje.id === mensajeIdEnModal
    )?.documento;
    docFinal = registrarEdicionesManuales(documentoPrevio, docFinal);

    setHistorial((prev) =>
      prev.map((c) => {
        if (c.id !== conversacionActivaId) return c;
        const mensajesSincronizados = c.mensajes.map((m) => {
          if (m.id === mensajeIdEnModal) {
            return { ...m, documento: docFinal };
          }
          if (m.documento) {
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

        return {
          ...c,
          mensajes: mensajesSincronizados,
          ultimoDocumento:
            c.ultimoDocumento?.id === docFinal.id ? docFinal : c.ultimoDocumento,
        };
      })
    );

    setJsonBorrador(JSON.stringify(docFinal, null, 2));
    setAvisoGuardadoExito('Cambios guardados y sincronizados en las ramas del proyecto.');
    setTimeout(() => setAvisoGuardadoExito(null), 3000);
    return docFinal;
  };

  const handleConfirmarExportacionPDF = () => {
    const docActualizado = handleGuardarCambiosModal() || documentoBorrador;
    if (!docActualizado) return;
    const nombreLimpio = normalizarNombreArchivoPDF(nombreArchivoPDF, docActualizado);
    descargarDocumentoCurricularPDF(docActualizado, undefined, nombreLimpio);
    setModalAbierto(false);
  };

  const handleRegenerarEnMismaRamaModal = async () => {
    if (!documentoBorrador || !mensajeIdEnModal) return;
    const instruccion =
      instruccionRegeneracionModal.trim() ||
      'Profundizar las estrategias didácticas y criterios de evaluación manteniendo la coherencia del proyecto.';
    setModalAbierto(false);
    await handleRegenerarDocumentoActual(mensajeIdEnModal, documentoBorrador, instruccion);
  };

  // Calcular etiquetas de continuidad rápida para la barra inferior según la Rama Activa seleccionada
  const unidadActivaBarra =
    docRamaActiva?.unidadNumero ?? mensajeRamaActiva?.unidadNumero ?? 1;
  const sesionActivaBarra =
    docRamaActiva?.sesionNumero ?? mensajeRamaActiva?.sesionNumero ?? 1;

  const recomendacionActual =
    RECOMENDACIONES_CNEB_CARGA[indiceRecomendacionCarga % RECOMENDACIONES_CNEB_CARGA.length];

  return (
    <div className="h-screen w-full flex bg-white text-slate-900 overflow-hidden font-sans relative">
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
        onRetroalimentacion={() => {
          setMenuGeneralAbierto(false);
          setModalFeedbackAbierto(true);
        }}
        onSobreNexus={() => {
          setMenuGeneralAbierto(false);
          setSobreNexusAbierto(true);
        }}
      />

      {/* ÁRBOL DE PROYECTOS: COLAPSADO POR DEFECTO PARA PRIORIZAR EL CONTENIDO */}
      {vistaPrincipal === 'planificador' && <SidebarArbolProyectos
        abierto={sidebarAbierto}
        abiertoMovil={sidebarMovilAbierto}
        onCerrarMovil={() => setSidebarMovilAbierto(false)}
        onToggleColapsarEscritorio={() => setSidebarAbierto((prev) => !prev)}
        workspaceId={workspaceId}
        historial={historial}
        conversacionActivaId={conversacionActivaId}
        proyectosExpandidos={proyectosExpandidos}
        documentoEnfocadoId={documentoEnfocadoId}
        isGenerating={isGenerating}
        onIntentoAccionDuranteCarga={mostrarAvisoBloqueoMultitarea}
        onNuevaPlanificacion={handleNuevaPlanificacion}
        onSeleccionarProyecto={handleSeleccionarProyecto}
        onToggleExpandirProyecto={handleToggleExpandirProyecto}
        onNavegarARama={handleNavegarARama}
        onEliminarProyecto={handleEliminarProyecto}
        onExportarProyectoJson={(proyecto, e) => handleExportarProyectoJson(proyecto.id, e)}
        onSolicitarImportarJson={() => mainFileInputRef.current?.click()}
        onLimpiarEspacioTrabajo={handleLimpiarEspacioTrabajo}
        onAbrirRetroalimentacion={handleAbrirFormularioFeedback}
      />}

      {/* ÁREA PRINCIPAL CONVERSACIONAL */}
      <div className="flex-1 flex flex-col min-w-0 w-full h-full bg-[#F6F8FC]">
        {/* TOPBAR INSTITUCIONAL RESPONSIVE */}
        <header className="min-h-14 border-b border-[#E5EAF3] px-3 sm:px-5 py-2 flex items-center justify-between gap-3 shrink-0 bg-white z-10 shadow-nexus-sm">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            {/* Botón para abrir/cerrar cajón del árbol en móvil (<768px) */}
            <button
              type="button"
              onClick={() => {
                if (vistaPrincipal === 'mis-planificaciones') setMenuGeneralAbierto(true);
                else setSidebarMovilAbierto((prev) => !prev);
              }}
              aria-expanded={sidebarMovilAbierto}
              className={`md:hidden min-h-[38px] ${vistaPrincipal === 'mis-planificaciones' ? 'hidden' : 'flex'} px-2.5 py-1.5 rounded-xl bg-[#F6F8FC] hover:bg-[#E5EAF3] text-[#101D49] text-xs font-semibold items-center gap-1.5 shrink-0 cursor-pointer shadow-2xs`}
              title="Abrir o cerrar el árbol de proyectos PCA"
            >
              <PanelLeft className="w-4 h-4 text-[#2457E8]" />
              <span className="hidden xs:inline">Árbol</span>
            </button>

            {/* Botón para ocultar/mostrar panel lateral en escritorio (>=768px) */}
            <button
              type="button"
              onClick={() => {
                if (vistaPrincipal === 'mis-planificaciones') setMenuGeneralAbierto(true);
                else setSidebarAbierto((prev) => !prev);
              }}
              className={`hidden md:inline-flex p-2 rounded-xl ${vistaPrincipal === 'mis-planificaciones' ? 'hidden' : ''} text-slate-600 hover:text-[#101D49] hover:bg-[#F6F8FC] transition-colors cursor-pointer shrink-0 border border-transparent hover:border-[#E5EAF3]`}
              title={sidebarAbierto ? 'Contraer panel lateral' : 'Mostrar panel lateral'}
            >
              <PanelLeft className="w-4 h-4 text-[#2457E8]" />
            </button>

            {/* Logo en topbar cuando el sidebar está cerrado en escritorio */}
            {(!sidebarAbierto || vistaPrincipal === 'mis-planificaciones') && (
              <div className="flex items-center shrink-0 pr-2 border-r border-[#E5EAF3]">
                <NexusLogo size="sm" onClick={() => { setVistaPrincipal('planificador'); handleNuevaPlanificacion(); }} />
              </div>
            )}

            <div className="flex items-center gap-2 min-w-0 truncate">
              {vistaPrincipal === 'planificador' && (
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[#101D49] text-white tracking-wide shrink-0">
                  CNEB · PRIMARIA
                </span>
              )}
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[#2457E8]/10 text-[#2457E8] border border-[#2457E8]/20 shrink-0"
                title="Versión Beta en fase de prueba y mejora continua"
              >
                BETA
              </span>
              <h1 className="text-xs sm:text-sm font-bold text-[#101D49] truncate font-display">
                {vistaPrincipal === 'mis-planificaciones'
                  ? 'Mis planificaciones'
                  : conversacionActiva
                    ? conversacionActiva.tituloSidebar
                    : 'Planificador curricular'}
              </h1>
            </div>
          </div>

          <nav aria-label="Navegación principal" className="flex items-center gap-0.5 sm:gap-1 rounded-xl bg-[#F6F8FC] p-0.5 sm:p-1 border border-[#E5EAF3] shrink-0">
            <button type="button" onClick={() => setVistaPrincipal('planificador')} className={`px-2 sm:px-3 py-2 rounded-lg text-[10px] sm:text-xs font-semibold transition-colors ${vistaPrincipal === 'planificador' ? 'bg-white text-[#101D49] shadow-sm' : 'text-[#64748B] hover:text-[#101D49]'}`}>Planificador</button>
            <button type="button" onClick={() => setVistaPrincipal('mis-planificaciones')} className={`px-2 sm:px-3 py-2 rounded-lg text-[10px] sm:text-xs font-semibold transition-colors ${vistaPrincipal === 'mis-planificaciones' ? 'bg-white text-[#101D49] shadow-sm' : 'text-[#64748B] hover:text-[#101D49]'}`}>Mis planificaciones</button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button type="button" onClick={() => setModalFeedbackAbierto(true)} className="min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border bg-white text-[#101D49] border-[#E5EAF3] hover:border-[#2457E8]/40 hover:bg-[#F6F8FC] transition-all flex items-center gap-1.5 cursor-pointer shadow-nexus-sm" title="Enviar retroalimentación">
              <MessageSquarePlus className="w-3.5 h-3.5 text-[#2457E8]" /><span className="hidden sm:inline">Ayuda / Feedback</span>
            </button>
            {/* Acciones principales cuando hay un proyecto activo */}
            {conversacionActiva && (
              <>
                {/* Switcher móvil: Chat vs Documento */}
                {docRamaActiva && (
                  <div className="flex lg:hidden items-center bg-[#F6F8FC] border border-[#E5EAF3] rounded-xl p-0.5 text-xs font-bold shrink-0 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => setVistaMovilActiva('chat')}
                      className={`px-2.5 py-1 rounded-lg transition-all ${
                        vistaMovilActiva === 'chat'
                          ? 'bg-white text-[#101D49] shadow-xs'
                          : 'text-[#64748B] hover:text-[#101D49]'
                      }`}
                    >
                      Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => setVistaMovilActiva('documento')}
                      className={`px-2.5 py-1 rounded-lg transition-all ${
                        vistaMovilActiva === 'documento'
                          ? 'bg-[#2457E8] text-white shadow-xs'
                          : 'text-[#64748B] hover:text-[#101D49]'
                      }`}
                    >
                      Doc
                    </button>
                  </div>
                )}

                {/* Botón primario: "+ Nuevo Proyecto" */}
                <button
                  type="button"
                  onClick={handleNuevaPlanificacion}
                  disabled={isGenerating}
                  className="min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-[#2457E8] to-[#101D49] hover:from-[#1b46bf] hover:to-[#0c1638] text-white transition-all flex items-center gap-1.5 cursor-pointer shadow-nexus-sm disabled:opacity-50"
                  title="Crear un nuevo proyecto de planificación curricular"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Nuevo Proyecto</span>
                </button>

                {/* Botón rápido para abrir / ocultar panel de documento en escritorio */}
                {docRamaActiva && (
                  <button
                    type="button"
                    onClick={() => setPanelDocumentoAbierto((prev) => !prev)}
                    className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all hidden lg:flex items-center gap-1.5 cursor-pointer shadow-nexus-sm ${
                      panelDocumentoAbierto
                        ? 'bg-[#2457E8] text-white border-[#2457E8]'
                        : 'bg-white text-[#101D49] border-[#E5EAF3] hover:bg-[#F6F8FC]'
                    }`}
                    title={panelDocumentoAbierto ? 'Ocultar panel de documento' : 'Ver documento en panel lateral'}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{panelDocumentoAbierto ? 'Ocultar Doc' : 'Ver Doc'}</span>
                  </button>
                )}

                {/* Menú Desplegable de Acciones Secundarias (Opciones del Proyecto) */}
                <div className="relative" ref={menuOpcionesRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpcionesAbierto((prev) => !prev)}
                    aria-expanded={menuOpcionesAbierto}
                    className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all flex items-center gap-1.5 cursor-pointer shadow-nexus-sm ${
                      menuOpcionesAbierto
                        ? 'bg-[#101D49] text-white border-[#101D49]'
                        : 'bg-white text-[#101D49] border-[#E5EAF3] hover:bg-[#F6F8FC]'
                    }`}
                    title="Opciones y herramientas del proyecto"
                  >
                    <MoreVertical className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Opciones</span>
                    <ChevronDown className={`w-3 h-3 text-[#64748B] transition-transform ${menuOpcionesAbierto ? 'rotate-180 text-white' : ''}`} />
                  </button>

                  {menuOpcionesAbierto && (
                    <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-[#E5EAF3] rounded-2xl shadow-nexus-lg py-2 z-50 text-xs animate-in fade-in zoom-in-95 duration-150">
                      <div className="px-3.5 py-1.5 text-[10px] font-bold text-[#64748B] uppercase tracking-wider border-b border-[#E5EAF3]/70">
                        Opciones del Proyecto
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          setMenuOpcionesAbierto(false);
                          handleExportarProyectoJson(conversacionActiva.id, e);
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-slate-700 hover:text-[#101D49] hover:bg-[#F6F8FC] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4 text-[#2457E8] shrink-0" />
                        <div>
                          <span className="font-semibold block text-slate-900">Exportar proyecto (.json)</span>
                          <span className="text-[10px] text-[#64748B] block">Descarga copia de seguridad completa</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpcionesAbierto(false);
                          setMostrarAjustesContexto(!mostrarAjustesContexto);
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-slate-700 hover:text-[#101D49] hover:bg-[#F6F8FC] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <SlidersHorizontal className="w-4 h-4 text-[#5935D8] shrink-0" />
                        <div>
                          <span className="font-semibold block text-slate-900">
                            {mostrarAjustesContexto ? 'Ocultar Parámetros' : 'Parámetros del proyecto'}
                          </span>
                          <span className="text-[10px] text-[#64748B] block">I.E., UGEL, DRE y docente</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpcionesAbierto(false);
                          setModalFeedbackAbierto(true);
                        }}
                        className="w-full px-3.5 py-2.5 text-left text-slate-700 hover:text-[#101D49] hover:bg-[#F6F8FC] flex items-center gap-2.5 transition-colors cursor-pointer"
                      >
                        <MessageSquarePlus className="w-4 h-4 text-[#00A9CF] shrink-0" />
                        <div>
                          <span className="font-semibold block text-slate-900">Enviar retroalimentación</span>
                          <span className="text-[10px] text-[#64748B] block">Reportar sugerencia o mejora</span>
                        </div>
                      </button>

                      {/* Proporción de paneles en pantalla dividida */}
                      {docRamaActiva && panelDocumentoAbierto && !panelDocumentoExpandido && (
                        <div className="pt-2 mt-1 border-t border-[#E5EAF3]/70 px-3.5 pb-1">
                          <span className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1.5">
                            Proporción de Pantalla
                          </span>
                          <div className="grid grid-cols-3 gap-1 bg-[#F6F8FC] p-1 rounded-xl border border-[#E5EAF3] text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setAnchoPanelDoc(40);
                                setMenuOpcionesAbierto(false);
                              }}
                              className={`py-1 text-[11px] rounded-lg font-semibold transition-all cursor-pointer ${
                                anchoPanelDoc === 40 ? 'bg-white text-[#2457E8] shadow-2xs font-bold' : 'text-[#64748B] hover:text-[#101D49]'
                              }`}
                              title="Chat 60% / Documento 40%"
                            >
                              60:40
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAnchoPanelDoc(50);
                                setMenuOpcionesAbierto(false);
                              }}
                              className={`py-1 text-[11px] rounded-lg font-semibold transition-all cursor-pointer ${
                                anchoPanelDoc === 50 ? 'bg-white text-[#2457E8] shadow-2xs font-bold' : 'text-[#64748B] hover:text-[#101D49]'
                              }`}
                              title="50% Chat / 50% Documento"
                            >
                              50:50
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAnchoPanelDoc(60);
                                setMenuOpcionesAbierto(false);
                              }}
                              className={`py-1 text-[11px] rounded-lg font-semibold transition-all cursor-pointer ${
                                anchoPanelDoc === 60 ? 'bg-white text-[#2457E8] shadow-2xs font-bold' : 'text-[#64748B] hover:text-[#101D49]'
                              }`}
                              title="Chat 40% / Documento 60%"
                            >
                              40:60
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </header>

        {/* AVISO INFORMATIVO DESCARTABLE DE VERSIÓN BETA */}
        {!avisoBetaDescartado && (
          <div
            role="region"
            aria-label="Aviso de versión Beta"
            className="bg-amber-50/90 border-b border-amber-200 px-3 sm:px-6 py-2 flex items-start sm:items-center justify-between gap-3 text-[11px] sm:text-xs text-amber-950 shrink-0"
          >
            <p className="leading-snug flex-1 min-w-0">
              <span className="font-mono font-bold uppercase tracking-wider text-[#2457E8] mr-1.5">
                [BETA]
              </span>
              {TEXTO_AVISO_VERSION_BETA}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={GOOGLE_FORMS_FEEDBACK_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleAbrirFormularioFeedback}
                className="hidden sm:inline-flex text-[11px] font-semibold text-[#2457E8] hover:underline cursor-pointer"
              >
                Enviar retroalimentación
              </a>
              <button
                type="button"
                onClick={() => {
                  setAvisoBetaDescartado(true);
                  guardarEstadoAvisoBetaDescartado(true);
                }}
                className="min-h-[28px] px-2 py-0.5 rounded bg-white/80 hover:bg-white border border-amber-300 text-amber-950 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                title="Ocultar este aviso informativo"
              >
                <span>Entendido</span>
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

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
        {vistaPrincipal === 'mis-planificaciones' ? (
          <MisPlanificacionesPage
            historial={historial}
            onAbrirProyecto={(proyectoId) => {
              handleSeleccionarProyecto(proyectoId);
              setVistaPrincipal('planificador');
            }}
            onNuevaPlanificacion={() => {
              setVistaPrincipal('planificador');
              handleNuevaPlanificacion();
            }}
            onEnviarRetroalimentacion={() => setModalFeedbackAbierto(true)}
            onSobreNexus={() => setSobreNexusAbierto(true)}
          />
        ) : !conversacionActiva ? (
          <main className="flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-7">
            {/* INICIO LIMPIO: JERARQUÍA VISUAL SIMPLE Y ACCIONES PRINCIPALES */}
            <div className="w-full max-w-6xl mx-auto space-y-5 sm:space-y-7">
              {/* HERO PRINCIPAL: PROPUESTA DE VALOR + PLANIFICACIONES RECIENTES */}
              <section className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-5 lg:gap-8 items-center py-2 sm:py-4">
                <div className="space-y-4 text-center lg:text-left">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-semibold bg-[#2457E8]/10 text-[#2457E8] border border-[#2457E8]/20">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>PLANIFICADOR CURRICULAR · CNEB PRIMARIA</span>
                  </div>
                  <h1 className="text-3xl sm:text-4xl lg:text-[2.7rem] font-extrabold text-[#101D49] font-display tracking-tight leading-[1.08]">
                    Tu próxima unidad,<br className="hidden lg:block" /> lista para el aula.
                  </h1>
                  <p className="text-sm sm:text-base text-[#64748B] max-w-xl mx-auto lg:mx-0 leading-relaxed">
                    Genera planificaciones alineadas al Currículo Nacional de Educación Básica y continúa tu trabajo cuando lo necesites.
                  </p>
                  <div className="flex flex-wrap justify-center lg:justify-start gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleAbrirConfiguradorPCA}
                      disabled={isGenerating || bloqueoRetroalimentacionActivo}
                      className="min-h-11 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2457E8] to-[#7654E8] hover:brightness-105 text-white text-sm font-bold shadow-nexus-md inline-flex items-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Nueva planificación
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => mainFileInputRef.current?.click()}
                      disabled={isGenerating}
                      className="min-h-11 px-4 py-2.5 rounded-xl bg-white border border-[#E5EAF3] hover:border-[#2457E8]/40 text-[#475569] text-sm font-semibold inline-flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-[#2457E8]" />
                      Importar proyecto
                    </button>
                  </div>
                </div>

                <div className="w-full rounded-2xl border border-[#E5EAF3] bg-white shadow-nexus-sm p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#94A3B8]">Tu espacio de trabajo</p>
                      <h2 className="text-sm font-extrabold text-[#101D49] mt-1">Planificaciones recientes</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVistaPrincipal('mis-planificaciones')}
                      className="text-[11px] font-bold text-[#2457E8] hover:text-[#5935D8] inline-flex items-center gap-1 cursor-pointer"
                    >
                      Ver todas <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {historial.length > 0 ? (
                    <div className="space-y-2">
                      {[...historial]
                        .sort((a, b) => new Date(b.fechaActualizacion).getTime() - new Date(a.fechaActualizacion).getTime())
                        .slice(0, 3)
                        .map((proyecto) => {
                          const arbol = construirArbolDeRamas(proyecto);
                          const totalUnidades = arbol.unidades.length;
                          const totalSesiones = arbol.unidades.reduce((total, unidad) => total + unidad.sesionesHijas.length, 0);
                          const fecha = new Date(proyecto.fechaActualizacion);
                          const fechaTexto = Number.isNaN(fecha.getTime()) ? 'Fecha no disponible' : fecha.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
                          return (
                            <button
                              key={proyecto.id}
                              type="button"
                              onClick={() => handleSeleccionarProyecto(proyecto.id)}
                              className="w-full flex items-center gap-3 p-3 rounded-xl border border-transparent hover:border-[#DCE5F5] hover:bg-[#F8FAFF] text-left transition-all group cursor-pointer"
                            >
                              <span className="w-9 h-9 rounded-xl bg-[#2457E8]/10 text-[#2457E8] flex items-center justify-center shrink-0">
                                <FileText className="w-4 h-4" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-xs font-bold text-[#101D49] truncate group-hover:text-[#2457E8]">{proyecto.tituloSidebar}</span>
                                <span className="block text-[10px] text-[#64748B] mt-0.5 truncate">
                                  {proyecto.parametrosBase.grado} · {proyecto.parametrosBase.area} · {totalUnidades} unidades · {totalSesiones} sesiones
                                </span>
                              </span>
                              <span className="text-right shrink-0">
                                <span className="block text-[10px] font-semibold text-emerald-700">{arbol.pcaPrincipal ? 'Con PCA' : 'En proceso'}</span>
                                <span className="block text-[10px] text-[#94A3B8] mt-0.5">{fechaTexto}</span>
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#DCE5F5] bg-[#FAFBFE] px-4 py-6 text-center">
                      <span className="mx-auto mb-2 w-10 h-10 rounded-xl bg-[#2457E8]/10 text-[#2457E8] flex items-center justify-center">
                        <FolderOpen className="w-5 h-5" />
                      </span>
                      <p className="text-xs font-bold text-[#101D49]">Aún no tienes planificaciones</p>
                      <p className="text-[11px] text-[#64748B] mt-1">Crea tu primer proyecto curricular y aparecerá aquí.</p>
                    </div>
                  )}
                </div>
              </section>

              {/* ACCESOS DIRECTOS A LOS FLUJOS EXISTENTES: PCA, UNIDAD, SESIÓN E IMPORTACIÓN */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 w-full text-left">
                {/* Tarjeta 1: Planificación Curricular Anual (PCA) */}
                <div
                  onClick={handleAbrirConfiguradorPCA}
                  className="h-[225px] sm:h-[235px] p-4 sm:p-4.5 rounded-2xl bg-white border border-[#E5EAF3] shadow-nexus-sm hover:shadow-nexus-md hover:border-[#2457E8]/50 transition-all flex flex-col justify-between group cursor-pointer relative overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#2457E8]/10 border border-[#2457E8]/20 flex items-center justify-center text-[#2457E8] group-hover:bg-[#2457E8] group-hover:text-white transition-all shadow-2xs shrink-0">
                      <FileText className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#2457E8] bg-[#2457E8]/10 border border-[#2457E8]/20 px-2 py-0.5 rounded-full truncate">
                      Matriz Anual
                    </span>
                  </div>

                  <div className="my-auto pt-1">
                    <h2 className="text-xs sm:text-sm font-extrabold text-[#101D49] font-display group-hover:text-[#2457E8] transition-colors line-clamp-1">
                      Planificación Anual
                    </h2>
                    <p className="text-[11px] text-[#64748B] mt-1 leading-snug line-clamp-3">
                      Matriz Maestra para todo el año lectivo con 8 unidades didácticas y distribución de competencias CNEB.
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[#E5EAF3] flex items-center justify-between gap-1">
                    <span className="text-[10px] font-medium text-[#64748B] truncate">
                      Año 2026
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAbrirConfiguradorPCA();
                      }}
                      className="px-2.5 py-1 bg-[#2457E8] hover:bg-[#1b46bf] text-white text-[11px] font-bold rounded-lg transition-all inline-flex items-center gap-1 shadow-2xs group-hover:scale-102 shrink-0 cursor-pointer"
                    >
                      <span>Configurar PCA</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Tarjeta 2: Unidad Didáctica */}
                <div
                  onClick={handleAbrirConfiguradorUnidad}
                  className="h-[225px] sm:h-[235px] p-4 sm:p-4.5 rounded-2xl bg-white border border-[#E5EAF3] shadow-nexus-sm hover:shadow-nexus-md hover:border-[#00A9CF]/50 transition-all flex flex-col justify-between group cursor-pointer relative overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#00A9CF]/10 border border-[#00A9CF]/20 flex items-center justify-center text-[#00A9CF] group-hover:bg-[#00A9CF] group-hover:text-white transition-all shadow-2xs shrink-0">
                      <Layers className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#00A9CF] bg-[#00A9CF]/10 border border-[#00A9CF]/20 px-2 py-0.5 rounded-full truncate">
                      Unidad Didáctica
                    </span>
                  </div>

                  <div className="my-auto pt-1">
                    <h2 className="text-xs sm:text-sm font-extrabold text-[#101D49] font-display group-hover:text-[#00A9CF] transition-colors line-clamp-1">
                      Unidad Didáctica
                    </h2>
                    <p className="text-[11px] text-[#64748B] mt-1 leading-snug line-clamp-3">
                      Situación significativa contextualizada, retos pedagógicos, criterios de evaluación y secuencia de sesiones.
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[#E5EAF3] flex items-center justify-between gap-1">
                    <span className="text-[10px] font-medium text-[#64748B] truncate">
                      {historial.length > 0 ? `${historial.length} proyecto(s)` : 'Base PCA'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAbrirConfiguradorUnidad();
                      }}
                      className="px-2.5 py-1 bg-[#00A9CF] hover:bg-[#0092b3] text-white text-[11px] font-bold rounded-lg transition-all inline-flex items-center gap-1 shadow-2xs group-hover:scale-102 shrink-0 cursor-pointer"
                    >
                      <span>Planificar unidad</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Tarjeta 3: Sesión de Aprendizaje */}
                <div
                  onClick={handleAbrirConfiguradorSesion}
                  className="h-[225px] sm:h-[235px] p-4 sm:p-4.5 rounded-2xl bg-white border border-[#E5EAF3] shadow-nexus-sm hover:shadow-nexus-md hover:border-[#5935D8]/50 transition-all flex flex-col justify-between group cursor-pointer relative overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#5935D8]/10 border border-[#5935D8]/20 flex items-center justify-center text-[#5935D8] group-hover:bg-[#5935D8] group-hover:text-white transition-all shadow-2xs shrink-0">
                      <BookOpen className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#5935D8] bg-[#5935D8]/10 border border-[#5935D8]/20 px-2 py-0.5 rounded-full truncate">
                      Sesión de Clase
                    </span>
                  </div>

                  <div className="my-auto pt-1">
                    <h2 className="text-xs sm:text-sm font-extrabold text-[#101D49] font-display group-hover:text-[#5935D8] transition-colors line-clamp-1">
                      Sesión de Aprendizaje
                    </h2>
                    <p className="text-[11px] text-[#64748B] mt-1 leading-snug line-clamp-3">
                      Secuencias didácticas completas (Inicio, Desarrollo y Cierre) con procesos cognitivos y evaluación formativa.
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[#E5EAF3] flex items-center justify-between gap-1">
                    <span className="text-[10px] font-medium text-[#64748B] truncate">
                      {historial.length > 0 ? `${historial.length} proyecto(s)` : 'Base PCA'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAbrirConfiguradorSesion();
                      }}
                      className="px-2.5 py-1 bg-[#5935D8] hover:bg-[#4323b5] text-white text-[11px] font-bold rounded-lg transition-all inline-flex items-center gap-1 shadow-2xs group-hover:scale-102 shrink-0 cursor-pointer"
                    >
                      <span>Diseñar sesión</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Tarjeta 4: Mejorar una planificación existente */}
                <div
                  onClick={() => mainFileInputRef.current?.click()}
                  className="h-[225px] sm:h-[235px] p-4 sm:p-4.5 rounded-2xl bg-white border border-[#E5EAF3] shadow-nexus-sm hover:shadow-nexus-md hover:border-[#101D49]/50 transition-all flex flex-col justify-between group cursor-pointer relative overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#101D49]/10 border border-[#101D49]/20 flex items-center justify-center text-[#101D49] group-hover:bg-[#101D49] group-hover:text-white transition-all shadow-2xs shrink-0">
                      <Sparkles className="w-4.5 h-4.5" />
                    </div>
                    <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#101D49] bg-[#101D49]/10 border border-[#101D49]/20 px-2 py-0.5 rounded-full truncate">
                      Auditoría
                    </span>
                  </div>

                  <div className="my-auto pt-1">
                    <h2 className="text-xs sm:text-sm font-extrabold text-[#101D49] font-display group-hover:text-[#2457E8] transition-colors line-clamp-1">
                      Mejorar planificación
                    </h2>
                    <p className="text-[11px] text-[#64748B] mt-1 leading-snug line-clamp-3">
                      Importa un archivo .json de un proyecto previo para auditarlo, continuar su edición o expandirlo con IA.
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[#E5EAF3] flex items-center justify-between gap-1">
                    <span className="text-[10px] font-medium text-[#64748B] truncate">
                      JSON CNEB
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        mainFileInputRef.current?.click();
                      }}
                      className="px-2.5 py-1 bg-[#101D49] hover:bg-[#1a2d70] text-white text-[11px] font-bold rounded-lg transition-all inline-flex items-center gap-1 shadow-2xs group-hover:scale-102 shrink-0 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>Importar doc</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Acciones Secundarias con Menor Protagonismo Visual */}
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => mainFileInputRef.current?.click()}
                  className="px-3.5 py-1.5 bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] hover:border-[#2457E8]/40 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#101D49] flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 shadow-2xs"
                >
                  <Upload className="w-3.5 h-3.5 text-[#2457E8]" />
                  <span>Importar proyecto JSON</span>
                </button>
                {historial.length === 0 && (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={handleCargarProyectoDemostrativo}
                    className="px-3.5 py-1.5 bg-transparent hover:bg-[#E5EAF3]/60 border border-[#E5EAF3] rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#101D49] transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#2457E8]" />
                    <span>Cargar proyecto de ejemplo</span>
                  </button>
                )}
              </div>

              {/* Burbuja de carga interactiva con recomendaciones CNEB durante creación inicial */}
              {isGenerating && (
                <div className="bg-white border border-[#E5EAF3] rounded-2xl p-4 shadow-nexus-sm space-y-2.5">
                  <div className="flex items-center gap-3 text-xs font-semibold text-[#101D49]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#2457E8] shrink-0" />
                    <span>
                      {progresoGeneracionTexto ||
                        'Elaborando tu planificación curricular alineada al CNEB...'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#2457E8]/5 border border-[#2457E8]/20 flex items-start gap-2.5 text-xs text-[#101D49] transition-all duration-300">
                    <Lightbulb className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-[#2457E8]">
                        Recomendación Pedagógica CNEB ({indiceRecomendacionCarga + 1}/
                        {RECOMENDACIONES_CNEB_CARGA.length})
                      </span>
                      <p className="leading-relaxed text-xs">{recomendacionActual}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </main>
        ) : (
          /* WORKSPACE CONVERSACIONAL DE IA NEXUS (SPLIT-SCREEN CHAT + PANEL DOCUMENTAL) */
          <div ref={workspaceContainerRef} className="flex-1 flex overflow-hidden min-h-0 relative select-none">
            {/* ÁREA DE CHAT CONVERSACIONAL (Columna Izquierda / Principal) */}
            <div
              style={
                panelDocumentoAbierto && docRamaActiva && !panelDocumentoExpandido
                  ? { width: `${100 - anchoPanelDoc}%` }
                  : undefined
              }
              className={`flex flex-col min-w-0 h-full overflow-hidden select-text transition-[width] duration-75 ${
                !panelDocumentoAbierto || !docRamaActiva ? 'flex-1 w-full' : 'shrink-0'
              } ${
                vistaMovilActiva === 'documento' ? 'hidden lg:flex' : 'flex w-full lg:w-auto'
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
                          onAbrirArbolMovil={() => setSidebarMovilAbierto(true)}
                          onAbrirModal={abrirModalDocumento}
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
                          onClick={() => setSidebarMovilAbierto(true)}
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
                            {unidadActivaBarra < 8 && (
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
                            {unidadActivaBarra < 8 && (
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

            {/* DIVIDER RESIZER ARRASTRABLE ENTRE CHAT Y DOCUMENTO (Táctil y Mouse) */}
            {docRamaActiva && panelDocumentoAbierto && !panelDocumentoExpandido && (
              <div
                onMouseDown={(e) => {
                  e.preventDefault();
                  setIsDraggingSplitter(true);
                }}
                onTouchStart={() => setIsDraggingSplitter(true)}
                onDoubleClick={() => setAnchoPanelDoc(50)}
                title="Arrastra para ajustar proporción (28% a 72%) · Doble clic para 50:50"
                className={`hidden lg:flex w-2.5 hover:w-3.5 bg-[#E5EAF3] hover:bg-[#2457E8]/40 cursor-col-resize shrink-0 transition-all items-center justify-center relative group z-20 select-none ${
                  isDraggingSplitter ? 'bg-[#2457E8] w-3.5 shadow-md ring-2 ring-[#2457E8]/20' : ''
                }`}
              >
                <div className="w-1 h-12 bg-slate-400 group-hover:bg-[#2457E8] group-hover:h-16 rounded-full transition-all flex flex-col items-center justify-center gap-1">
                  <div className="w-0.5 h-0.5 rounded-full bg-white opacity-80" />
                  <div className="w-0.5 h-0.5 rounded-full bg-white opacity-80" />
                  <div className="w-0.5 h-0.5 rounded-full bg-white opacity-80" />
                </div>
              </div>
            )}

            {/* PANEL DE DOCUMENTO (Canvas / Inspector de Artefacto - Columna Derecha) */}
            {docRamaActiva && (
              <div
                style={
                  !panelDocumentoExpandido
                    ? { width: `${anchoPanelDoc}%` }
                    : undefined
                }
                className={`h-full select-text transition-[width] duration-75 ${
                  panelDocumentoExpandido
                    ? 'fixed inset-0 z-50 w-full'
                    : vistaMovilActiva === 'documento'
                    ? 'flex w-full'
                    : panelDocumentoAbierto
                    ? 'hidden lg:flex shrink-0'
                    : 'hidden'
                }`}
              >
                <PanelDocumentoCurricular
                  abierto={panelDocumentoAbierto || vistaMovilActiva === 'documento'}
                  expandido={panelDocumentoExpandido}
                  doc={docRamaActiva}
                  mensajeId={mensajeRamaActiva?.id}
                  arbolProyecto={arbolProyectoActivo}
                  cargandoIA={isGenerating || bloqueoRetroalimentacionActivo}
                  onCerrar={() => {
                    setPanelDocumentoAbierto(false);
                    setVistaMovilActiva('chat');
                  }}
                  onToggleExpandir={() => setPanelDocumentoExpandido((prev) => !prev)}
                  onAbrirModal={abrirModalDocumento}
                  onNavegarADocumento={(docId) =>
                    handleNavegarARama(conversacionActiva.id, docId)
                  }
                  onGenerarORegenerarUnidad={handleGenerarORegenerarUnidad}
                  onGenerarORegenerarSesion={handleGenerarORegenerarSesion}
                  onRegenerarDocumentoActual={handleRegenerarDocumentoActual}
                />
              </div>
            )}

            {/* BOTÓN FLOTANTE PARA REABRIR PANEL DOCUMENTAL SI ESTÁ OCULTO */}
            {!panelDocumentoAbierto && docRamaActiva && (
              <button
                type="button"
                onClick={() => setPanelDocumentoAbierto(true)}
                className="hidden lg:flex fixed right-4 bottom-24 z-30 px-3.5 py-2 bg-[#101D49] hover:bg-[#1a2d70] text-white text-xs font-bold rounded-xl shadow-nexus-md border border-[#2457E8]/30 items-center gap-2 cursor-pointer transition-all hover:scale-105"
                title="Abrir panel de documento"
              >
                <FileText className="w-4 h-4 text-[#00A9CF]" />
                <span>Ver Documento</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* ASISTENTE PROGRESIVO DE CONFIGURACIÓN CURRICULAR (FASE 3.3) */}
      <ModalConfiguradorCurricular
        abierto={modalConfiguradorAbierto}
        onCerrar={() => setModalConfiguradorAbierto(false)}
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
        isGenerating={isGenerating}
        bloqueoRetroalimentacionActivo={bloqueoRetroalimentacionActivo}
        progresoGeneracionTexto={progresoGeneracionTexto}
        recomendacionActual={recomendacionActual}
        indiceRecomendacionCarga={indiceRecomendacionCarga}
        totalRecomendaciones={RECOMENDACIONES_CNEB_CARGA.length}
        tareaEnfoque={tareaEnfoqueModal}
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
          setTareaEnfoqueModal(tipo);
          setModalConfiguradorAbierto(true);
        }}
      />

      {/* MODAL DE DESCARGA PDF PERSONALIZADA Y EDICIÓN SINCRONIZADA */}
      <ModalEditorCurricular
        abierto={modalAbierto}
        documentoBorrador={documentoBorrador}
        setDocumentoBorrador={setDocumentoBorrador}
        pestanaModal={pestanaModal}
        setPestanaModal={setPestanaModal}
        nombreArchivoPDF={nombreArchivoPDF}
        setNombreArchivoPDF={setNombreArchivoPDF}
        jsonBorrador={jsonBorrador}
        setJsonBorrador={setJsonBorrador}
        errorJsonBorrador={errorJsonBorrador}
        avisoGuardadoExito={avisoGuardadoExito}
        instruccionRegeneracionModal={instruccionRegeneracionModal}
        setInstruccionRegeneracionModal={setInstruccionRegeneracionModal}
        cargandoIA={isGenerating || bloqueoRetroalimentacionActivo}
        onCerrar={() => setModalAbierto(false)}
        onGuardarCambios={handleGuardarCambiosModal}
        onConfirmarExportacionPDF={handleConfirmarExportacionPDF}
        onRegenerarEnMismaRama={handleRegenerarEnMismaRamaModal}
      />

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
