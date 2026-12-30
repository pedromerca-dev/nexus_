import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Edit3,
  FileText,
  GraduationCap,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { NexusLogo } from './NexusLogo';
import { AccionesSeccionEjemplo } from './AccionesSeccionEjemplo';
import { ListaDesempenosSeleccionables } from './ListaDesempenosSeleccionables';
import {
  alternarId,
  convertirDesempenosInicialCicloII,
  convertirDesempenosSecundaria,
  deduplicarIds,
  desglosarDesempenosPrimaria,
  filtrarDesempenosSeleccionados,
  type ItemDesempenoSeleccionable,
} from '../../../lib/curriculum/desempenos-seleccion';
import {
  obtenerAreaCurricular,
  obtenerCapacidades,
  obtenerDesempenosPorGrado,
  obtenerMetadataCatalogo,
  obtenerCicloDeGrado,
} from '../../../lib/cneb-catalog';
import type {
  NivelEducativoCNEB,
  SeleccionCurricularInicialCicloII,
  SeleccionCurricularPrimaria,
} from '../../../lib/prompts';
import {
  type ContextoHeredadoConfigurador,
  normalizarGradoCanonicoPrimaria,
  sanitizarNotaPedagogica,
} from '../../../lib/curriculum/herencia-curricular';
import { CONFIGURACION_NIVELES, OPCIONES_AREAS_PRIMARIA, OPCIONES_NIVEL, obtenerCicloNivel } from '../../../lib/curriculum/niveles-educativos';
import {
  MAPA_CAMPO_A_ELEMENT_ID,
  MAPA_CAMPO_A_PASO,
  MIN_CARACTERES_CONTEXTO,
  MIN_CARACTERES_DIAGNOSTICO,
  type SnapshotValidacionPCA,
  evaluarMensajeErrorCampo,
  formatearEstadoMinimoCaracteres,
  generarEjemploPasoConfigurador,
  mapearErroresBackendACampos,
  validarPasoConfigurador,
} from '../../../lib/curriculum/validacion-campos-pca';
import {
  getInicialCatalog,
  getInicialPerformanceAbsences,
  getInicialPerformancesByAge,
  getInicialTransversalCompetencies,
  normalizeInicialCycleIIAge,
  type InicialAgeCycleII,
} from '../../../lib/catalogs/inicial/catalog.adapter';
import type { JardinPlanningInputV1 } from '../../../lib/contracts/inicial/jardin-planning.types';
import {
  getSecundariaAreas,
  getSecundariaCatalogRefMeta,
  getSecundariaCompetenciesByArea,
  getSecundariaCycleForGrade,
  getSecundariaPerformancesByGrade,
  getSecundariaTransversalCompetencies,
  normalizeSecundariaGradeLabel,
  normalizeSecundariaGradeNumber,
} from '../../../lib/catalogs/secundaria/catalog.adapter';
import type {
  SecundariaPlanningInputV1,
  SeleccionCurricularSecundaria,
} from '../../../lib/contracts/secundaria/secundaria-planning.types';

export interface ModalConfiguradorCurricularProps {
  abierto: boolean;
  onCerrar: () => void;
  // Estado de los parámetros curriculares
  nivel: NivelEducativoCNEB;
  setNivel: (nivel: NivelEducativoCNEB) => void;
  onCambiarNivel?: (nuevoNivel: NivelEducativoCNEB, tipoActual: 'PCA' | 'UNIDAD' | 'SESION') => void;
  onCambiarTipoDocumento?: (nuevoTipo: 'pca' | 'unidad' | 'sesion') => void;
  grado: string;
  setGrado: (g: string) => void;
  area: string;
  setArea: (a: string) => void;
  periodo: string;
  setPeriodo: (p: string) => void;
  institucion: string;
  setInstitucion: (i: string) => void;
  ugel: string;
  setUgel: (u: string) => void;
  docente: string;
  setDocente: (d: string) => void;
  dre: string;
  setDre: (d: string) => void;
  director: string;
  setDirector: (dir: string) => void;
  diagnostico: string;
  setDiagnostico: (diag: string) => void;
  contexto: string;
  setContexto: (ctx: string) => void;
  // Ejecución de la generación
  onSubmit: (e: React.FormEvent, seleccionCurricular: SeleccionCurricularPrimaria | null, detallesDocumento: NonNullable<import('../../../lib/prompts').ParametrosPlanificacionCNEB['detallesDocumento']>) => void;
  onGenerarInicialJardin?: (payload: JardinPlanningInputV1) => Promise<void> | void;
  onGenerarSecundaria?: (payload: SecundariaPlanningInputV1) => Promise<void> | void;
  isGenerating: boolean;
  bloqueoRetroalimentacionActivo: boolean;
  progresoGeneracionTexto: string | null;
  recomendacionActual?: string;
  indiceRecomendacionCarga?: number;
  totalRecomendaciones?: number;
  // Contexto opcional según la tarjeta pulsada
  tareaEnfoque?: 'pca' | 'unidad' | 'sesion' | null;
  // Contexto heredado para Unidad desde PCA o Sesión desde Unidad (sin repetir datos generales)
  contextoHeredado?: ContextoHeredadoConfigurador | null;
  onConfirmarGeneracionHeredada?: (opciones: {
    contexto: ContextoHeredadoConfigurador;
    seleccionPrimaria: SeleccionCurricularPrimaria | null;
    seleccionInicial: SeleccionCurricularInicialCicloII | null;
  }) => Promise<void> | void;
  // Error de validación o generación devuelto por backend (visible dentro del modal sin cerrarlo)
  errorBackend?: {
    mensaje?: string | null;
    detalles?: string[];
    erroresCampos?: Record<string, string>;
    timestamp?: number;
    requestId?: number;
    valoresEnviados?: SnapshotValidacionPCA;
  } | null;
  onLimpiarErrorBackend?: () => void;
  onLimpiarErrorCampoBackend?: (campo: string) => void;
}

export const ModalConfiguradorCurricular: React.FC<ModalConfiguradorCurricularProps> = ({
  abierto,
  onCerrar,
  nivel,
  setNivel,
  onCambiarNivel,
  onCambiarTipoDocumento,
  grado,
  setGrado,
  area,
  setArea,
  periodo,
  setPeriodo,
  institucion,
  setInstitucion,
  ugel,
  setUgel,
  docente,
  setDocente,
  dre,
  setDre,
  director,
  setDirector,
  diagnostico,
  setDiagnostico,
  contexto,
  setContexto,
  onSubmit,
  onGenerarInicialJardin,
  onGenerarSecundaria,
  isGenerating,
  bloqueoRetroalimentacionActivo,
  progresoGeneracionTexto,
  recomendacionActual,
  indiceRecomendacionCarga = 0,
  totalRecomendaciones = 6,
  tareaEnfoque = 'pca',
  contextoHeredado = null,
  onConfirmarGeneracionHeredada,
  errorBackend = null,
  onLimpiarErrorBackend,
  onLimpiarErrorCampoBackend,
}) => {
  const modoHeredado = Boolean(contextoHeredado);
  const esSesionDesdeUnidad = contextoHeredado?.modo === 'SESION_DESDE_UNIDAD';
  const esUnidadDesdePCA = contextoHeredado?.modo === 'UNIDAD_DESDE_PCA';
  const [pasoActivo, setPasoActivo] = useState<1 | 2 | 3 | 4>(contextoHeredado ? 2 : 1);
  const [tipoLocal, setTipoLocal] = useState<'pca' | 'unidad' | 'sesion'>(tareaEnfoque || 'pca');
  const [erroresCampos, setErroresCampos] = useState<Record<string, string>>({});
  const [errorGeneralModal, setErrorGeneralModal] = useState<string | null>(null);
  const valoresLiveRef = useRef<SnapshotValidacionPCA>({ diagnostico, contexto, periodo });
  valoresLiveRef.current = { diagnostico, contexto, periodo };
  const ultimoErrorProcesadoRef = useRef<string | null>(null);
  const [detallesDocumento, setDetallesDocumento] = useState({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
  const [competenciasSeleccionadas, setCompetenciasSeleccionadas] = useState<
    SeleccionCurricularPrimaria['competencies']
  >([]);
  const [selectedInicialCompIds, setSelectedInicialCompIds] = useState<string[]>([]);
  const [capsInicialByComp, setCapsInicialByComp] = useState<Record<string, string[]>>({});
  const [perfsInicialByComp, setPerfsInicialByComp] = useState<Record<string, string[]>>({});
  const [selectedInicialTransIds, setSelectedInicialTransIds] = useState<string[]>([]);
  const [selectedSecundariaCompIds, setSelectedSecundariaCompIds] = useState<string[]>([]);
  const [capsSecundariaByComp, setCapsSecundariaByComp] = useState<Record<string, string[]>>({});
  const [perfsSecundariaByComp, setPerfsSecundariaByComp] = useState<Record<string, string[]>>({});
  const [selectedSecundariaTransIds, setSelectedSecundariaTransIds] = useState<string[]>([]);
  const [editandoAlineacionHeredada, setEditandoAlineacionHeredada] = useState(false);
  const [cambiandoNivel, setCambiandoNivel] = useState(false);
  const [ejemplosCargadosNivel, setEjemplosCargadosNivel] = useState<{
    paso1?: NivelEducativoCNEB;
    periodo?: NivelEducativoCNEB;
    paso4?: NivelEducativoCNEB;
  }>({});
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const herenciaHidratadaRef = useRef<string | null>(null);

  const tipoActual = contextoHeredado
    ? (esUnidadDesdePCA ? 'unidad' : 'sesion')
    : onCambiarTipoDocumento
      ? (tareaEnfoque || 'pca')
      : tipoLocal;
  const opcionesNivel = CONFIGURACION_NIVELES[nivel];
  const inicialCatalog = useMemo(() => getInicialCatalog('II'), []);
  const inicialTransversales = useMemo(() => getInicialTransversalCompetencies(), []);
  const edadInicial: InicialAgeCycleII = useMemo(
    () => (nivel === 'Inicial' ? normalizeInicialCycleIIAge(grado) || '4 años' : '4 años'),
    [nivel, grado]
  );
  const areaInicialActual = useMemo(() => {
    if (nivel !== 'Inicial') return null;
    const norm = area.trim().toLocaleLowerCase('es');
    return (
      inicialCatalog.areas.find(
        (item) =>
          item.id === area ||
          item.name.toLocaleLowerCase('es') === norm
      ) || null
    );
  }, [nivel, area, inicialCatalog.areas]);
  const competenciasInicialArea = useMemo(
    () =>
      areaInicialActual
        ? inicialCatalog.competencies.filter((comp) => comp.areaId === areaInicialActual.id)
        : [],
    [inicialCatalog.competencies, areaInicialActual]
  );
  const secundariaAreas = useMemo(() => getSecundariaAreas(), []);
  const secundariaMeta = useMemo(() => getSecundariaCatalogRefMeta(), []);
  const secundariaTransversals = useMemo(() => getSecundariaTransversalCompetencies(), []);
  const gradoSecundariaNum = useMemo(
    () => (nivel === 'Secundaria' ? normalizeSecundariaGradeNumber(grado) || 1 : 1),
    [nivel, grado]
  );
  const gradoSecundariaLabel = useMemo(
    () => normalizeSecundariaGradeLabel(gradoSecundariaNum) || '1.° de Secundaria',
    [gradoSecundariaNum]
  );
  const cicloSecundaria = useMemo(
    () => getSecundariaCycleForGrade(gradoSecundariaNum) || 'VI',
    [gradoSecundariaNum]
  );
  const areaSecundariaActual = useMemo(() => {
    if (nivel !== 'Secundaria') return null;
    const norm = area.trim().toLocaleLowerCase('es');
    return (
      secundariaAreas.find(
        (item) =>
          item.id === area ||
          item.name.toLocaleLowerCase('es') === norm
      ) || null
    );
  }, [nivel, area, secundariaAreas]);
  const competenciasSecundariaArea = useMemo(
    () => (areaSecundariaActual ? getSecundariaCompetenciesByArea(areaSecundariaActual.id) : []),
    [areaSecundariaActual]
  );
  const areaCatalogo = useMemo(
    () => (nivel === 'Primaria' ? obtenerAreaCurricular(area) : null),
    [area, nivel]
  );
  const gradoCanonico = useMemo(() => {
    if (nivel !== 'Primaria') return '';
    return normalizarGradoCanonicoPrimaria(grado);
  }, [grado, nivel]);
  const metadataCatalogo = obtenerMetadataCatalogo();

  // Cada documento comienza completamente en blanco. Los ejemplos se cargan
  // solo cuando el docente los solicita explícitamente.
  useEffect(() => {
    if (!abierto) return;
    setTipoLocal(tareaEnfoque || 'pca');
  }, [abierto, tareaEnfoque]);

  useEffect(() => {
    if (!abierto) return;
    if (contextoHeredado) {
      const claveHerencia = `${contextoHeredado.modo}:${contextoHeredado.proyectoId}:U${contextoHeredado.unidadNumero}:S${contextoHeredado.sesionNumero ?? 0}:${contextoHeredado.parentDocumentoId ?? ''}`;
      if (herenciaHidratadaRef.current === claveHerencia) return;
      herenciaHidratadaRef.current = claveHerencia;
      setPasoActivo(2);
      setErroresCampos({});
      setCambiandoNivel(false);
      setEjemplosCargadosNivel({});
      setEditandoAlineacionHeredada(false);
      setCompetenciasSeleccionadas(
        contextoHeredado.nivel === 'Primaria' && contextoHeredado.seleccionPrimaria
          ? contextoHeredado.seleccionPrimaria.competencies.map((c) => ({
              ...c,
              capacities: [...c.capacities],
              performances: [...c.performances],
            }))
          : []
      );
      if (contextoHeredado.nivel === 'Inicial' && contextoHeredado.seleccionInicial) {
        const selIni = contextoHeredado.seleccionInicial;
        setSelectedInicialCompIds(selIni.competencies.map((c) => c.competencyId));
        const mapaCaps: Record<string, string[]> = {};
        for (const comp of selIni.competencies) {
          mapaCaps[comp.competencyId] = [...comp.capacities];
        }
        setCapsInicialByComp(mapaCaps);
        setSelectedInicialTransIds([...(selIni.transversalCompetencyIds || [])]);
      } else {
        setSelectedInicialCompIds([]);
        setCapsInicialByComp({});
        setSelectedInicialTransIds([]);
      }
      return;
    }
    herenciaHidratadaRef.current = null;
    setEditandoAlineacionHeredada(false);
    setDetallesDocumento({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
    setErroresCampos({});
    setEjemplosCargadosNivel({});
    setCambiandoNivel(false);
    setDiagnostico('');
    setContexto('');
    setPeriodo('');
    setInstitucion('');
    setUgel('');
    setDocente('');
    setDre('');
    setDirector('');
  }, [abierto, contextoHeredado]);

  const formScrollRef = useRef<HTMLFormElement | null>(null);
  const pendingFocusIdRef = useRef<string | null>(null);

  const resetScrollPaso = useCallback(() => {
    formScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  useLayoutEffect(() => {
    if (!abierto) return;
    if (pendingFocusIdRef.current) return;
    resetScrollPaso();
  }, [abierto, pasoActivo, isGenerating, cambiandoNivel, resetScrollPaso]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const gradoActivoValido = useMemo(() => {
    if (nivel === 'Inicial') {
      return normalizeInicialCycleIIAge(grado) ? grado : '4 años de Inicial';
    }
    if (nivel === 'Primaria') {
      return CONFIGURACION_NIVELES.Primaria.grados.includes(grado) || Boolean(gradoCanonico)
        ? grado
        : '';
    }
    return CONFIGURACION_NIVELES.Secundaria.grados.includes(grado) ? grado : '';
  }, [nivel, grado, gradoCanonico]);

  const areaActivaValida = useMemo(() => {
    if (nivel === 'Inicial') return areaInicialActual?.name || '';
    if (nivel === 'Primaria') return areaCatalogo?.nombre || '';
    return areaSecundariaActual?.name || '';
  }, [nivel, areaInicialActual, areaCatalogo, areaSecundariaActual]);

  const cicloActivoTexto = useMemo(
    () => obtenerCicloNivel(nivel, gradoActivoValido || grado),
    [nivel, gradoActivoValido, grado],
  );

  const etiquetaNivelCabecera =
    nivel === 'Inicial'
      ? 'Educación Inicial · Ciclo II'
      : nivel === 'Primaria'
        ? 'Educación Primaria'
        : 'Educación Secundaria';

  const placeholdersNivel = useMemo(() => {
    if (nivel === 'Inicial') {
      return {
        periodo: 'Ej. Año lectivo 2026',
        titulo: tipoActual === 'unidad' ? 'Ej. Exploramos y cuidamos nuestro jardín' : 'Ej. Descubrimos hojas y semillas del patio',
        duracion: tipoActual === 'unidad' ? 'Ej. 2 o 3 semanas' : 'Ej. 45 minutos',
        situacion: 'Describe la vivencia, juego o exploración cotidiana de los niños y niñas.',
        proposito: '¿Qué aprendizaje o descubrimiento acompañaremos respetando sus ritmos?',
        producto: 'Ej. Galería de exploraciones y producciones de los niños',
        evidencia: 'Ej. Registro de observaciones y producciones infantiles',
        instrumento: 'Ej. Cuaderno de campo',
        criterios: 'Ej. Participa con curiosidad y expresa sus hallazgos con gestos o palabras.',
        recursos: 'Ej. Materiales concretos, cestas, hojas, crayolas gruesas',
        diagnostico: 'Ej. En el aula se observa interés por el juego simbólico y la exploración libre; requieren acompañamiento para expresar emociones y compartir materiales...',
        contexto: 'Ej. Aula de Jardín con sectores de juego y acceso a patio; familias participativas en rutinas de cuidado y alimentación saludable...',
      };
    }
    if (nivel === 'Secundaria') {
      return {
        periodo: tipoActual === 'pca' ? 'Ej. Año lectivo 2026 (I al IV Bimestre)' : 'Ej. Año lectivo 2026',
        titulo: tipoActual === 'unidad' ? 'Ej. Analizamos el uso sostenible del agua en la comunidad' : 'Ej. Contrastamos fuentes sobre el uso sostenible del agua',
        duracion: tipoActual === 'unidad' ? 'Ej. 4 semanas' : 'Ej. 90 minutos',
        situacion: 'Describe el problema o reto auténtico que abordarán los estudiantes de secundaria.',
        proposito: '¿Qué competencia o aprendizaje movilizarán y con qué finalidad?',
        producto: 'Ej. Informe argumentativo o propuesta escolar sustentada',
        evidencia: 'Ej. Organizador de análisis de fuentes y sustentación oral',
        instrumento: 'Ej. Rúbrica analítica',
        criterios: 'Ej. Sustenta ideas con evidencias verificables y argumentación coherente.',
        recursos: 'Ej. Fuentes documentales, datos estadísticos, fichas de análisis',
        diagnostico: 'Ej. En la evaluación diagnóstica del área, los estudiantes identifican ideas explícitas pero requieren fortalecer la argumentación crítica y el trabajo autónomo...',
        contexto: 'Ej. La I.E. se ubica en una comunidad con retos ambientales y ciudadanos; los estudiantes muestran interés por proyectos de investigación y debate...',
      };
    }
    return {
      periodo: tipoActual === 'pca' ? 'Ej. Año Lectivo 2026 (I al IV Bimestre — 8 Unidades)' : 'Ej. Año lectivo 2026',
      titulo: tipoActual === 'unidad' ? 'Ej. Cuidamos el agua de nuestra comunidad' : 'Ej. Leemos y comprendemos textos informativos',
      duracion: tipoActual === 'unidad' ? 'Ej. 3 semanas' : 'Ej. 90 minutos',
      situacion: 'Describe el reto o situación contextualizada que abordarán los estudiantes.',
      proposito: '¿Qué aprenderán y para qué?',
      producto: 'Ej. Afiche y compromisos para el cuidado del agua',
      evidencia: 'Ej. Ficha de comprensión resuelta y explicación oral',
      instrumento: 'Ej. Lista de cotejo',
      criterios: 'Ej. Explica ideas principales y propone acciones pertinentes.',
      recursos: 'Ej. Textos informativos, papelotes, colores, fichas de observación',
      diagnostico: 'Ej. En la evaluación diagnóstica, los estudiantes muestran avances en comprensión literal y requieren reforzar la inferencia textual y resolución de problemas...',
      contexto: 'Ej. La I.E. se ubica en una zona con alta actividad comercial donde se requiere fortalecer hábitos de cuidado ambiental, reciclaje y convivencia armónica...',
    };
  }, [nivel, tipoActual]);

  const handleCambiarNivel = (nuevo: NivelEducativoCNEB) => {
    if (nuevo === nivel || isGenerating || cambiandoNivel) return;
    setCambiandoNivel(true);
    // Limpiar de inmediato selecciones, errores y resúmenes del nivel anterior
    setCompetenciasSeleccionadas([]);
    setSelectedInicialCompIds([]);
    setCapsInicialByComp({});
    setPerfsInicialByComp({});
    setSelectedInicialTransIds([]);
    setSelectedSecundariaCompIds([]);
    setCapsSecundariaByComp({});
    setPerfsSecundariaByComp({});
    setSelectedSecundariaTransIds([]);
    setErroresCampos({});

    // Limpiar ejemplos cargados previamente para evitar fuga entre niveles;
    // los textos escritos manualmente por el docente se conservan.
    if (ejemplosCargadosNivel.paso1 && ejemplosCargadosNivel.paso1 !== nuevo) {
      setDetallesDocumento({
        titulo: '',
        situacionSignificativa: '',
        proposito: '',
        duracion: '',
        producto: '',
        criteriosEvaluacion: '',
        evidencia: '',
        instrumento: '',
        recursos: '',
      });
    }
    if (ejemplosCargadosNivel.periodo && ejemplosCargadosNivel.periodo !== nuevo) {
      setPeriodo('');
    }
    if (ejemplosCargadosNivel.paso4 && ejemplosCargadosNivel.paso4 !== nuevo) {
      setDiagnostico('');
      setContexto('');
    }
    setEjemplosCargadosNivel({});

    if (onCambiarNivel) {
      const tipoEnum = tipoActual === 'unidad' ? 'UNIDAD' : tipoActual === 'sesion' ? 'SESION' : 'PCA';
      onCambiarNivel(nuevo, tipoEnum);
    } else {
      setNivel(nuevo);
      if (nuevo === 'Inicial') {
        setGrado('4 años de Inicial');
        setArea(inicialCatalog.areas[0]?.name || 'Personal Social');
      } else if (nuevo === 'Primaria') {
        setGrado(CONFIGURACION_NIVELES.Primaria.grados[0]);
        setArea(OPCIONES_AREAS_PRIMARIA[0].nombre);
      } else {
        setGrado(CONFIGURACION_NIVELES.Secundaria.grados[0]);
        setArea(secundariaAreas[0]?.name || CONFIGURACION_NIVELES.Secundaria.areas[0]);
      }
    }

    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = setTimeout(() => {
      setCambiandoNivel(false);
      transitionTimerRef.current = null;
    }, 180);
  };

  const limpiarErrorCampo = (campo: string, valorActual?: string) => {
    const errorPrevio = erroresCampos[campo];
    if (valorActual !== undefined && errorPrevio) {
      const sigueVigente = evaluarMensajeErrorCampo({
        campo,
        valor: valorActual,
        errorActual: errorPrevio,
      });
      if (sigueVigente) {
        return;
      }
    }
    setErroresCampos((prev) => {
      if (!(campo in prev)) return prev;
      if (
        valorActual !== undefined &&
        evaluarMensajeErrorCampo({ campo, valor: valorActual, errorActual: prev[campo] })
      ) {
        return prev;
      }
      const next = { ...prev };
      delete next[campo];
      return next;
    });
    onLimpiarErrorCampoBackend?.(campo);
  };

  const limpiarErroresCampos = (campos: string[]) => {
    setErroresCampos((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const campo of campos) {
        if (campo in next) {
          delete next[campo];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    for (const campo of campos) {
      onLimpiarErrorCampoBackend?.(campo);
    }
  };

  const enfocarCampo = useCallback((elementId: string) => {
    const intentarEnfocar = () => {
      const el = document.getElementById(elementId);
      if (!el || (formScrollRef.current && !formScrollRef.current.contains(el))) return false;
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (typeof (el as HTMLElement).focus === 'function') {
        (el as HTMLElement).focus({ preventScroll: true });
      }
      return true;
    };
    requestAnimationFrame(() => {
      if (intentarEnfocar()) {
        pendingFocusIdRef.current = null;
        return;
      }
      // Si el paso acaba de cambiar, reintentar tras el render del nuevo paso.
      setTimeout(() => {
        intentarEnfocar();
        pendingFocusIdRef.current = null;
      }, 60);
    });
  }, []);

  const cambiarTipoDocumentoInterno = (nuevoTipo: 'pca' | 'unidad' | 'sesion') => {
    if (nuevoTipo === tipoActual) return;
    if (onCambiarTipoDocumento) {
      onCambiarTipoDocumento(nuevoTipo);
    } else {
      setTipoLocal(nuevoTipo);
    }
    setDetallesDocumento((prev) => {
      if (nuevoTipo === 'pca') {
        return { titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' };
      }
      if (nuevoTipo === 'unidad') {
        return { ...prev, evidencia: '', instrumento: '' };
      }
      return { ...prev, producto: '' };
    });
    setErroresCampos({});
  };

  const ejemplosSeccion = useMemo(
    () =>
      generarEjemploPasoConfigurador({
        nivel,
        grado,
        area,
        tipoActual,
        edadInicial,
      }),
    [nivel, grado, area, tipoActual, edadInicial]
  );

  const obtenerErroresPaso = (paso: 1 | 2 | 3 | 4) =>
    validarPasoConfigurador({
      paso,
      tipoActual,
      nivel,
      grado,
      area,
      periodo,
      detallesDocumento,
      areaValidaPaso2:
        nivel === 'Primaria'
          ? Boolean(areaCatalogo)
          : nivel === 'Inicial'
            ? Boolean(areaInicialActual)
            : Boolean(areaSecundariaActual),
      competenciasAreaCount:
        nivel === 'Primaria'
          ? competenciasSeleccionadas.length
          : nivel === 'Inicial'
            ? selectedInicialCompIds.length
            : selectedSecundariaCompIds.length,
      todasConCapacidad:
        nivel === 'Primaria'
          ? competenciasSeleccionadas.every((c) => c.capacities.length > 0)
          : nivel === 'Inicial'
            ? selectedInicialCompIds.every((id) => (capsInicialByComp[id] || []).length > 0)
            : selectedSecundariaCompIds.every((id) => {
                const comp = competenciasSecundariaArea.find((c) => c.id === id);
                return !comp || comp.capacities.length === 0 || (capsSecundariaByComp[id] || []).length > 0;
              }),
      institucion,
      docente,
      ugel,
      dre,
      director,
      diagnostico,
      contexto,
    });

  const validarYMostrarPaso = (paso: 1 | 2 | 3 | 4): boolean => {
    const lista = obtenerErroresPaso(paso);
    if (lista.length === 0) {
      setErroresCampos({});
      return true;
    }
    const mapa: Record<string, string> = {};
    for (const item of lista) mapa[item.campo] = item.mensaje;
    setErroresCampos(mapa);
    pendingFocusIdRef.current = lista[0].id;
    enfocarCampo(lista[0].id);
    return false;
  };

  const claseBordeCampo = (campo: string, base: string, tieneErrorOverride?: boolean) =>
    (tieneErrorOverride ?? Boolean(erroresCampos[campo]))
      ? `${base} border-red-500 ring-1 ring-red-500/30 focus:border-red-500 focus:ring-red-500/20`
      : `${base} border-[#E5EAF3] focus:border-[#2457E8] focus:ring-[#2457E8]/20`;

  useEffect(() => {
    if (!abierto) return;
    if (nivel === 'Primaria') {
      const gradoOk = CONFIGURACION_NIVELES.Primaria.grados.includes(grado) || Boolean(gradoCanonico);
      if (!gradoOk) {
        setGrado(CONFIGURACION_NIVELES.Primaria.grados[0]);
      }
      if (areaCatalogo) {
        if (area !== areaCatalogo.nombre) {
          setArea(areaCatalogo.nombre);
        }
        return;
      }
      setCompetenciasSeleccionadas([]);
      setArea(OPCIONES_AREAS_PRIMARIA[0].nombre);
      return;
    }
    if (nivel === 'Inicial') {
      if (!normalizeInicialCycleIIAge(grado)) {
        setGrado('4 años de Inicial');
      }
      if (!areaInicialActual && inicialCatalog.areas[0]) {
        setSelectedInicialCompIds([]);
        setCapsInicialByComp({});
        setPerfsInicialByComp({});
        setArea(inicialCatalog.areas[0].name);
      } else if (areaInicialActual && area !== areaInicialActual.name) {
        setArea(areaInicialActual.name);
      }
      return;
    }
    if (nivel === 'Secundaria') {
      if (!CONFIGURACION_NIVELES.Secundaria.grados.includes(grado)) {
        setGrado(CONFIGURACION_NIVELES.Secundaria.grados[0]);
      }
      if (!areaSecundariaActual && secundariaAreas[0]) {
        setSelectedSecundariaCompIds([]);
        setCapsSecundariaByComp({});
        setPerfsSecundariaByComp({});
        setArea(secundariaAreas[0].name);
      } else if (areaSecundariaActual && area !== areaSecundariaActual.name) {
        setArea(areaSecundariaActual.name);
      }
    }
  }, [
    abierto,
    nivel,
    area,
    grado,
    gradoCanonico,
    areaCatalogo,
    areaInicialActual,
    areaSecundariaActual,
    inicialCatalog.areas,
    setArea,
    setGrado,
  ]);

  useEffect(() => {
    if (!abierto) {
      if (transitionTimerRef.current) {
        clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      herenciaHidratadaRef.current = null;
      setEditandoAlineacionHeredada(false);
      setCambiandoNivel(false);
      setEjemplosCargadosNivel({});
      setPasoActivo(1);
      setCompetenciasSeleccionadas([]);
      setSelectedInicialCompIds([]);
      setCapsInicialByComp({});
      setPerfsInicialByComp({});
      setSelectedInicialTransIds([]);
      setSelectedSecundariaCompIds([]);
      setCapsSecundariaByComp({});
      setPerfsSecundariaByComp({});
      setSelectedSecundariaTransIds([]);
      setErroresCampos({});
      setErrorGeneralModal(null);
      pendingFocusIdRef.current = null;
      setDetallesDocumento({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
      return;
    }
    if (contextoHeredado) return;
    setCompetenciasSeleccionadas([]);
    setSelectedInicialCompIds([]);
    setCapsInicialByComp({});
    setPerfsInicialByComp({});
    setSelectedInicialTransIds([]);
    setSelectedSecundariaCompIds([]);
    setCapsSecundariaByComp({});
    setPerfsSecundariaByComp({});
    setSelectedSecundariaTransIds([]);
    setErroresCampos({});
    setErrorGeneralModal(null);
  }, [abierto, nivel, contextoHeredado]);

  // Reflejar errores devueltos por el backend dentro del propio modal (sin cerrarlo),
  // descartando respuestas obsoletas o errores de campos ya editados/válidos.
  useEffect(() => {
    if (!abierto) {
      ultimoErrorProcesadoRef.current = null;
      return;
    }
    if (!errorBackend) {
      ultimoErrorProcesadoRef.current = null;
      setErrorGeneralModal(null);
      return;
    }
    const claveError =
      errorBackend.requestId !== undefined || errorBackend.timestamp !== undefined
        ? `${errorBackend.requestId ?? ''}:${errorBackend.timestamp ?? ''}`
        : JSON.stringify(errorBackend);
    if (ultimoErrorProcesadoRef.current === claveError) {
      return;
    }
    ultimoErrorProcesadoRef.current = claveError;

    const { campos, mensajeGeneral } = mapearErroresBackendACampos({
      error: errorBackend.mensaje,
      detalles: errorBackend.detalles,
      erroresCampos: errorBackend.erroresCampos,
      valoresActuales: valoresLiveRef.current,
      valoresEnviados: errorBackend.valoresEnviados,
    });
    const claves = Object.keys(campos);
    if (claves.length > 0) {
      setErroresCampos((prev) => ({ ...prev, ...campos }));
      const primerCampo = claves[0];
      const pasoObjetivo = MAPA_CAMPO_A_PASO[primerCampo];
      const elementId = MAPA_CAMPO_A_ELEMENT_ID[primerCampo];
      if (elementId) {
        pendingFocusIdRef.current = elementId;
      }
      if (!modoHeredado && pasoObjetivo) {
        setPasoActivo((prev) => (prev === pasoObjetivo ? prev : pasoObjetivo));
      }
      if (elementId) {
        enfocarCampo(elementId);
      }
    }
    const mensajeFinal =
      claves.length > 0
        ? mensajeGeneral
        : mensajeGeneral ||
          'No se pudo completar la validación o generación del documento. Revisa los datos e inténtalo nuevamente.';
    setErrorGeneralModal(mensajeFinal);
    if (!claves.length && mensajeFinal && formScrollRef.current) {
      formScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [abierto, errorBackend, modoHeredado, enfocarCampo]);

  // Reconciliar errores de longitud mínima frente al valor vivo de cada campo sin afectar otros.
  useEffect(() => {
    const pares: Array<[string, string]> = [
      ['diagnostico', diagnostico],
      ['contexto', contexto],
      ['periodo', periodo],
    ];
    const limpiar: string[] = [];
    for (const [campo, valor] of pares) {
      const errorActual = erroresCampos[campo];
      if (errorActual && !evaluarMensajeErrorCampo({ campo, valor, errorActual })) {
        limpiar.push(campo);
      }
    }
    if (limpiar.length === 0) return;
    setErroresCampos((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const campo of limpiar) {
        if (campo in next) {
          delete next[campo];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    for (const campo of limpiar) {
      onLimpiarErrorCampoBackend?.(campo);
    }
  }, [diagnostico, contexto, periodo, erroresCampos, onLimpiarErrorCampoBackend]);

  useEffect(() => {
    if (!abierto || nivel !== 'Primaria' || contextoHeredado) return;
    setCompetenciasSeleccionadas([]);
  }, [abierto, nivel, area, grado, contextoHeredado]);

  useEffect(() => {
    if (!abierto || nivel !== 'Inicial' || contextoHeredado) return;
    setSelectedInicialCompIds([]);
    setCapsInicialByComp({});
    setPerfsInicialByComp({});
  }, [abierto, nivel, areaInicialActual?.id, edadInicial, contextoHeredado]);

  useEffect(() => {
    if (!abierto || nivel !== 'Secundaria' || contextoHeredado) return;
    setSelectedSecundariaCompIds([]);
    setCapsSecundariaByComp({});
    setPerfsSecundariaByComp({});
  }, [abierto, nivel, areaSecundariaActual?.id, gradoSecundariaNum, contextoHeredado]);

  const seleccionCurricular: SeleccionCurricularPrimaria | null =
    nivel === 'Primaria' && areaCatalogo && gradoCanonico
      ? {
          catalogId: 'CNEB-PRIMARIA',
          catalogVersion: String(metadataCatalogo.version ?? 'unknown'),
          areaId: areaCatalogo.id,
          areaName: areaCatalogo.nombre,
          grade: gradoCanonico,
          competencies: competenciasSeleccionadas,
        }
      : null;

  const seleccionInicialValida =
    Boolean(areaInicialActual) &&
    selectedInicialCompIds.length > 0 &&
    selectedInicialCompIds.every((id) => (capsInicialByComp[id] || []).length > 0);

  const seleccionSecundariaValida =
    Boolean(areaSecundariaActual) &&
    selectedSecundariaCompIds.length > 0 &&
    selectedSecundariaCompIds.every((id) => {
      const comp = competenciasSecundariaArea.find((c) => c.id === id);
      return !comp || comp.capacities.length === 0 || (capsSecundariaByComp[id] || []).length > 0;
    });

  const seleccionValida =
    nivel === 'Primaria'
      ? competenciasSeleccionadas.length > 0 &&
        competenciasSeleccionadas.every((competencia) => competencia.capacities.length > 0)
      : nivel === 'Inicial'
        ? seleccionInicialValida
        : seleccionSecundariaValida;

  const tieneAlineacionHeredadaDefinida =
    nivel === 'Primaria'
      ? Boolean(contextoHeredado?.seleccionPrimaria?.competencies.length)
      : nivel === 'Inicial'
        ? Boolean(contextoHeredado?.seleccionInicial?.competencies.length)
        : false;

  const mostrarResumenHeredadoSesion =
    esSesionDesdeUnidad && tieneAlineacionHeredadaDefinida && !editandoAlineacionHeredada;

  const restaurarAlineacionHeredada = () => {
    if (!contextoHeredado) return;
    limpiarErrorCampo('competencias');
    if (contextoHeredado.nivel === 'Primaria' && contextoHeredado.seleccionPrimaria) {
      setCompetenciasSeleccionadas(
        contextoHeredado.seleccionPrimaria.competencies.map((c) => ({
          ...c,
          capacities: [...c.capacities],
          performances: [...c.performances],
        }))
      );
    } else if (contextoHeredado.nivel === 'Inicial' && contextoHeredado.seleccionInicial) {
      const selIni = contextoHeredado.seleccionInicial;
      setSelectedInicialCompIds(selIni.competencies.map((c) => c.competencyId));
      const mapaCaps: Record<string, string[]> = {};
      const mapaPerfs: Record<string, string[]> = {};
      for (const comp of selIni.competencies) {
        mapaCaps[comp.competencyId] = [...comp.capacities];
        const items = convertirDesempenosInicialCicloII(
          getInicialPerformancesByAge(comp.competencyId, edadInicial),
          {
            competencyId: comp.competencyId,
            competencyName: comp.competencyName,
            age: edadInicial,
          }
        );
        const textosHeredados = new Set(comp.performances.map((p) => p.text.trim()));
        mapaPerfs[comp.competencyId] = items
          .filter((item) => textosHeredados.has(item.text.trim()))
          .map((item) => item.key);
      }
      setCapsInicialByComp(mapaCaps);
      setPerfsInicialByComp(mapaPerfs);
      setSelectedInicialTransIds([...(selIni.transversalCompetencyIds || [])]);
    }
    setEditandoAlineacionHeredada(false);
  };

  const construirSeleccionInicialActual = (): SeleccionCurricularInicialCicloII | null => {
    if (nivel !== 'Inicial' || !areaInicialActual) return null;
    return {
      catalogId: 'CNEB-INICIAL',
      catalogVersion: inicialCatalog.version,
      catalogStatus: inicialCatalog.status,
      cycle: 'II',
      service: 'Jardín',
      age: edadInicial,
      areaId: areaInicialActual.id,
      areaName: areaInicialActual.name,
      competencies: selectedInicialCompIds
        .map((compId) => {
          const comp = competenciasInicialArea.find((c) => c.id === compId);
          if (!comp) return null;
          const rawPerfs = getInicialPerformancesByAge(comp.id, edadInicial);
          const items = convertirDesempenosInicialCicloII(rawPerfs, {
            competencyId: comp.id,
            competencyName: comp.name,
            age: edadInicial,
          });
          const keysSeleccionadas = perfsInicialByComp[compId];
          const perfsFiltrados = Array.isArray(keysSeleccionadas)
            ? filtrarDesempenosSeleccionados(items, keysSeleccionadas)
            : items;
          const abs = getInicialPerformanceAbsences(comp.id, edadInicial);
          return {
            catalogId: 'CNEB-INICIAL' as const,
            catalogVersion: inicialCatalog.version,
            cycle: 'II' as const,
            areaId: areaInicialActual.id,
            competencyId: comp.id,
            competencyName: comp.name,
            age: edadInicial,
            capacities: capsInicialByComp[compId] || comp.capacities.map((c) => c.name),
            standardText: comp.standard?.text ?? null,
            performances: perfsFiltrados.map((p) => ({
              text: p.text,
              ...(p.example ? { example: p.example } : {}),
              ...(p.printedPage ? { printedPage: p.printedPage } : {}),
              ...(p.pdfPage !== null && p.pdfPage !== undefined ? { pdfPage: p.pdfPage } : {}),
            })),
            ...(rawPerfs.length === 0 && abs[0]?.note ? { sourceAbsenceNote: abs[0].note } : {}),
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
      transversalCompetencyIds: selectedInicialTransIds,
    };
  };

  const construirSeleccionSecundariaActual = (): SeleccionCurricularSecundaria | null => {
    if (nivel !== 'Secundaria' || !areaSecundariaActual) return null;
    return {
      catalogId: 'CNEB-SECUNDARIA',
      catalogVersion: secundariaMeta.catalogVersion,
      catalogStatus: secundariaMeta.status,
      operationalStatus: secundariaMeta.operationalStatus,
      documentaryAuditStatus: secundariaMeta.documentaryAuditStatus,
      cycle: cicloSecundaria,
      grade: gradoSecundariaLabel,
      gradeNumber: gradoSecundariaNum,
      areaId: areaSecundariaActual.id,
      areaName: areaSecundariaActual.name,
      competencies: selectedSecundariaCompIds
        .map((compId) => {
          const comp = competenciasSecundariaArea.find((c) => c.id === compId);
          if (!comp) return null;
          const rawPerfs = getSecundariaPerformancesByGrade(comp.id, gradoSecundariaNum);
          const items = convertirDesempenosSecundaria(rawPerfs, {
            competencyId: comp.id,
            competencyName: comp.name,
            grade: gradoSecundariaLabel,
          });
          const keysSeleccionadas = perfsSecundariaByComp[compId];
          const perfsFiltrados = Array.isArray(keysSeleccionadas)
            ? filtrarDesempenosSeleccionados(items, keysSeleccionadas)
            : items;
          const std = comp.standardsByCycle[cicloSecundaria];
          return {
            catalogId: 'CNEB-SECUNDARIA' as const,
            catalogVersion: secundariaMeta.catalogVersion,
            cycle: cicloSecundaria,
            areaId: areaSecundariaActual.id,
            competencyId: comp.id,
            competencyName: comp.name,
            grade: gradoSecundariaLabel,
            gradeNumber: gradoSecundariaNum,
            capacities:
              comp.capacities.length > 0
                ? capsSecundariaByComp[compId] || comp.capacities.map((c) => c.name)
                : [],
            standardText: std?.description ?? null,
            performances: perfsFiltrados.map((p) => ({
              ...(p.id ? { id: p.id } : {}),
              text: p.text,
              ...(p.example ? { example: p.example } : {}),
              ...(p.examples ? { examples: p.examples } : {}),
              ...(p.note ? { note: p.note } : {}),
              ...(typeof p.printedPage === 'number' ? { printedPage: p.printedPage } : {}),
              ...(typeof p.pdfPage === 'number' ? { pdfPage: p.pdfPage } : {}),
            })),
            ...(!std || rawPerfs.length === 0
              ? {
                  sourceAbsenceNote: `Detalle curricular oficial pendiente de incorporación para ${gradoSecundariaLabel} (Ciclo ${cicloSecundaria}).`,
                }
              : {}),
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item)),
      transversalCompetencyIds: selectedSecundariaTransIds,
    };
  };

  const obtenerItemsDesempenosSecundaria = (compId: string): ItemDesempenoSeleccionable[] => {
    const comp = competenciasSecundariaArea.find((c) => c.id === compId);
    if (!comp) return [];
    return convertirDesempenosSecundaria(
      getSecundariaPerformancesByGrade(comp.id, gradoSecundariaNum),
      { competencyId: comp.id, competencyName: comp.name, grade: gradoSecundariaLabel }
    );
  };

  const obtenerItemsDesempenosInicial = (compId: string): ItemDesempenoSeleccionable[] => {
    const comp = competenciasInicialArea.find((c) => c.id === compId);
    if (!comp) return [];
    return convertirDesempenosInicialCicloII(
      getInicialPerformancesByAge(comp.id, edadInicial),
      { competencyId: comp.id, competencyName: comp.name, age: edadInicial }
    );
  };

  const obtenerItemsDesempenosPrimaria = (competencyId: string): ItemDesempenoSeleccionable[] => {
    const competencia = areaCatalogo?.competencias.find((item) => String(item.id) === competencyId);
    if (!competencia || !gradoCanonico) return [];
    const desempenos = obtenerDesempenosPorGrado(competencia, gradoCanonico);
    return desglosarDesempenosPrimaria(desempenos?.registros ?? [], {
      competencyId,
      competencyName: competencia.nombre,
      grade: gradoCanonico,
    });
  };

  const toggleSecundariaCompetencia = (compId: string) => {
    limpiarErrorCampo('competencias');
    const comp = competenciasSecundariaArea.find((c) => c.id === compId);
    if (!comp) return;
    setSelectedSecundariaCompIds((prev) => {
      if (prev.includes(compId)) {
        setCapsSecundariaByComp((curr) => {
          const next = { ...curr };
          delete next[compId];
          return next;
        });
        setPerfsSecundariaByComp((curr) => {
          const next = { ...curr };
          delete next[compId];
          return next;
        });
        return prev.filter((id) => id !== compId);
      }
      if (comp.capacities.length > 0) {
        setCapsSecundariaByComp((curr) => ({
          ...curr,
          [compId]: comp.capacities.map((cap) => cap.name),
        }));
      }
      const items = obtenerItemsDesempenosSecundaria(compId);
      setPerfsSecundariaByComp((curr) => ({
        ...curr,
        [compId]: deduplicarIds(items.map((item) => item.key)),
      }));
      return [...prev, compId];
    });
  };

  const toggleSecundariaDesempeno = (compId: string, item: ItemDesempenoSeleccionable) => {
    limpiarErrorCampo('competencias');
    setPerfsSecundariaByComp((prev) => ({
      ...prev,
      [compId]: alternarId(prev[compId] || [], item.key),
    }));
  };

  const seleccionarTodosSecundariaDesempenos = (compId: string) => {
    limpiarErrorCampo('competencias');
    const items = obtenerItemsDesempenosSecundaria(compId);
    setPerfsSecundariaByComp((prev) => ({
      ...prev,
      [compId]: deduplicarIds(items.map((item) => item.key)),
    }));
  };

  const deseleccionarTodosSecundariaDesempenos = (compId: string) => {
    setPerfsSecundariaByComp((prev) => ({
      ...prev,
      [compId]: [],
    }));
  };

  const toggleSecundariaCapacidad = (compId: string, capName: string) => {
    limpiarErrorCampo('competencias');
    setCapsSecundariaByComp((prev) => {
      const current = prev[compId] || [];
      const next = current.includes(capName)
        ? current.filter((c) => c !== capName)
        : [...current, capName];
      return { ...prev, [compId]: next };
    });
  };

  const toggleSecundariaTransversal = (transId: string) => {
    setSelectedSecundariaTransIds((prev) =>
      prev.includes(transId) ? prev.filter((id) => id !== transId) : [...prev, transId]
    );
  };

  const toggleInicialCompetencia = (compId: string) => {
    limpiarErrorCampo('competencias');
    const comp = competenciasInicialArea.find((c) => c.id === compId);
    if (!comp) return;
    setSelectedInicialCompIds((prev) => {
      if (prev.includes(compId)) {
        setCapsInicialByComp((curr) => {
          const next = { ...curr };
          delete next[compId];
          return next;
        });
        setPerfsInicialByComp((curr) => {
          const next = { ...curr };
          delete next[compId];
          return next;
        });
        return prev.filter((id) => id !== compId);
      }
      setCapsInicialByComp((curr) => ({
        ...curr,
        [compId]: comp.capacities.map((cap) => cap.name),
      }));
      const items = obtenerItemsDesempenosInicial(compId);
      setPerfsInicialByComp((curr) => ({
        ...curr,
        [compId]: deduplicarIds(items.map((item) => item.key)),
      }));
      return [...prev, compId];
    });
  };

  const toggleInicialDesempeno = (compId: string, item: ItemDesempenoSeleccionable) => {
    limpiarErrorCampo('competencias');
    setPerfsInicialByComp((curr) => ({
      ...curr,
      [compId]: alternarId(curr[compId] || [], item.key),
    }));
  };

  const seleccionarTodosInicialDesempenos = (compId: string) => {
    limpiarErrorCampo('competencias');
    const items = obtenerItemsDesempenosInicial(compId);
    setPerfsInicialByComp((curr) => ({
      ...curr,
      [compId]: deduplicarIds(items.map((item) => item.key)),
    }));
  };

  const deseleccionarTodosInicialDesempenos = (compId: string) => {
    setPerfsInicialByComp((curr) => ({
      ...curr,
      [compId]: [],
    }));
  };

  const toggleInicialCapacidad = (compId: string, capName: string) => {
    limpiarErrorCampo('competencias');
    setCapsInicialByComp((curr) => {
      const actual = curr[compId] || [];
      return {
        ...curr,
        [compId]: actual.includes(capName)
          ? actual.filter((n) => n !== capName)
          : [...actual, capName],
      };
    });
  };

  const toggleInicialTransversal = (id: string) => {
    setSelectedInicialTransIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const alternarCompetencia = (competencyId: string) => {
    limpiarErrorCampo('competencias');
    setCompetenciasSeleccionadas((actual) =>
      actual.some((item) => item.competencyId === competencyId)
        ? actual.filter((item) => item.competencyId !== competencyId)
        : (() => {
            const competencia = areaCatalogo?.competencias.find(
              (item) => String(item.id) === competencyId,
            );
            if (!areaCatalogo || !competencia) return actual;
            const items = obtenerItemsDesempenosPrimaria(competencyId);
            return [...actual, {
              catalogId: 'CNEB-PRIMARIA' as const,
              catalogVersion: String(metadataCatalogo.version ?? 'unknown'),
              areaId: areaCatalogo.id,
              competencyId,
              competencyName: competencia.nombre,
              grade: gradoCanonico,
              capacities: [...obtenerCapacidades(competencia)],
              performances: items.map((item) => ({
                text: item.text,
                pdfPage: item.pdfPage ?? 0,
                sharedBySource: Boolean(item.sharedBySource),
              })),
            }];
          })(),
    );
  };

  const alternarCapacidad = (competencyId: string, capacity: string) => {
    limpiarErrorCampo('competencias');
    setCompetenciasSeleccionadas((actual) => actual.map((item) =>
      item.competencyId !== competencyId ? item : {
        ...item,
        capacities: item.capacities.includes(capacity)
          ? item.capacities.filter((value) => value !== capacity)
          : [...item.capacities, capacity],
      },
    ));
  };

  const alternarDesempeno = (
    competencyId: string,
    performance: SeleccionCurricularPrimaria['competencies'][number]['performances'][number],
  ) => {
    limpiarErrorCampo('competencias');
    setCompetenciasSeleccionadas((actual) => actual.map((item) =>
      item.competencyId !== competencyId ? item : {
        ...item,
        performances: item.performances.some((value) => value.text === performance.text)
          ? item.performances.filter((value) => value.text !== performance.text)
          : [...item.performances, performance],
      },
    ));
  };

  const seleccionarTodosPrimariaDesempenos = (competencyId: string) => {
    limpiarErrorCampo('competencias');
    const items = obtenerItemsDesempenosPrimaria(competencyId);
    setCompetenciasSeleccionadas((actual) => actual.map((item) =>
      item.competencyId !== competencyId ? item : {
        ...item,
        performances: items.map((perf) => ({
          text: perf.text,
          pdfPage: perf.pdfPage ?? 0,
          sharedBySource: Boolean(perf.sharedBySource),
        })),
      },
    ));
  };

  const deseleccionarTodosPrimariaDesempenos = (competencyId: string) => {
    setCompetenciasSeleccionadas((actual) => actual.map((item) =>
      item.competencyId !== competencyId ? item : {
        ...item,
        performances: [],
      },
    ));
  };

  const tieneContenidoPaso = (paso: 1 | 2 | 3 | 4): boolean => {
    if (paso === 1) {
      if (periodo.trim()) return true;
      if (tipoActual === 'pca') return false;
      const d = detallesDocumento;
      const campos = [d.titulo, d.duracion, d.situacionSignificativa, d.proposito, d.criteriosEvaluacion, d.recursos];
      if (tipoActual === 'unidad') campos.push(d.producto);
      else campos.push(d.evidencia, d.instrumento);
      return campos.some((v) => v.trim().length > 0);
    }
    if (paso === 2) {
      if (nivel === 'Primaria') return competenciasSeleccionadas.length > 0;
      if (nivel === 'Inicial') return selectedInicialCompIds.length > 0 || selectedInicialTransIds.length > 0;
      if (nivel === 'Secundaria') return selectedSecundariaCompIds.length > 0 || selectedSecundariaTransIds.length > 0;
      return false;
    }
    if (paso === 3) return [institucion, ugel, docente, dre, director].some((v) => v.trim().length > 0);
    return Boolean(diagnostico.trim() || contexto.trim());
  };

  const cargarEjemploPaso = (paso: 1 | 2 | 3 | 4) => {
    if (cambiandoNivel) return;
    if (paso === 1) {
      setPeriodo(ejemplosSeccion.periodo);
      if (tipoActual !== 'pca') {
        setDetallesDocumento((v) => ({
          ...v,
          titulo: ejemplosSeccion.titulo,
          duracion: ejemplosSeccion.duracion,
          situacionSignificativa: ejemplosSeccion.situacionSignificativa,
          proposito: ejemplosSeccion.proposito,
          criteriosEvaluacion: ejemplosSeccion.criteriosEvaluacion,
          recursos: ejemplosSeccion.recursos,
          producto: tipoActual === 'unidad' ? ejemplosSeccion.producto : '',
          evidencia: tipoActual === 'sesion' ? ejemplosSeccion.evidencia : '',
          instrumento: tipoActual === 'sesion' ? ejemplosSeccion.instrumento : '',
        }));
      }
      setEjemplosCargadosNivel((prev) => ({
        ...prev,
        periodo: nivel,
        ...(tipoActual !== 'pca' ? { paso1: nivel } : {}),
      }));
      limpiarErroresCampos(['periodo', 'titulo', 'duracion', 'situacionSignificativa', 'proposito', 'producto', 'evidencia', 'instrumento', 'criteriosEvaluacion', 'recursos']);
    } else if (paso === 2) {
      if (nivel === 'Primaria' && areaCatalogo && gradoCanonico && areaCatalogo.competencias[0]) {
        const comp = areaCatalogo.competencias[0];
        const compId = String(comp.id);
        const items = obtenerItemsDesempenosPrimaria(compId);
        setCompetenciasSeleccionadas([{
          catalogId: 'CNEB-PRIMARIA',
          catalogVersion: String(metadataCatalogo.version ?? 'unknown'),
          areaId: areaCatalogo.id,
          competencyId: compId,
          competencyName: comp.nombre,
          grade: gradoCanonico,
          capacities: [...obtenerCapacidades(comp)],
          performances: items.map((item) => ({
            text: item.text,
            pdfPage: item.pdfPage ?? 0,
            sharedBySource: Boolean(item.sharedBySource),
          })),
        }]);
        limpiarErrorCampo('competencias');
      } else if (nivel === 'Inicial' && competenciasInicialArea[0]) {
        const first = competenciasInicialArea[0];
        const items = obtenerItemsDesempenosInicial(first.id);
        setSelectedInicialCompIds([first.id]);
        setCapsInicialByComp({ [first.id]: first.capacities.map((c) => c.name) });
        setPerfsInicialByComp({ [first.id]: deduplicarIds(items.map((item) => item.key)) });
        limpiarErrorCampo('competencias');
      } else if (nivel === 'Secundaria' && competenciasSecundariaArea[0]) {
        const first = competenciasSecundariaArea[0];
        const items = obtenerItemsDesempenosSecundaria(first.id);
        setSelectedSecundariaCompIds([first.id]);
        if (first.capacities.length > 0) {
          setCapsSecundariaByComp({ [first.id]: first.capacities.map((c) => c.name) });
        }
        setPerfsSecundariaByComp({ [first.id]: deduplicarIds(items.map((item) => item.key)) });
        limpiarErrorCampo('competencias');
      }
    } else if (paso === 3) {
      setInstitucion(ejemplosSeccion.institucion);
      setUgel(ejemplosSeccion.ugel);
      setDocente(ejemplosSeccion.docente);
      setDre(ejemplosSeccion.dre);
      setDirector(ejemplosSeccion.director);
      limpiarErroresCampos(['institucion', 'ugel', 'docente', 'dre', 'director']);
    } else if (paso === 4) {
      setDiagnostico(ejemplosSeccion.diagnostico);
      setContexto(ejemplosSeccion.contexto);
      setEjemplosCargadosNivel((prev) => ({ ...prev, paso4: nivel }));
      limpiarErroresCampos(['diagnostico', 'contexto']);
    }
  };

  const limpiarPaso = (paso: 1 | 2 | 3 | 4) => {
    if (paso === 1) {
      setPeriodo('');
      if (tipoActual !== 'pca') {
        setDetallesDocumento({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
      }
      setEjemplosCargadosNivel((prev) => ({ ...prev, periodo: undefined, paso1: undefined }));
      limpiarErroresCampos(['periodo', 'titulo', 'duracion', 'situacionSignificativa', 'proposito', 'producto', 'evidencia', 'instrumento', 'criteriosEvaluacion', 'recursos']);
    } else if (paso === 2) {
      setCompetenciasSeleccionadas([]);
      setSelectedInicialCompIds([]);
      setCapsInicialByComp({});
      setPerfsInicialByComp({});
      setSelectedInicialTransIds([]);
      setSelectedSecundariaCompIds([]);
      setCapsSecundariaByComp({});
      setPerfsSecundariaByComp({});
      setSelectedSecundariaTransIds([]);
      limpiarErrorCampo('competencias');
    } else if (paso === 3) {
      setInstitucion('');
      setUgel('');
      setDocente('');
      setDre('');
      setDirector('');
      limpiarErroresCampos(['institucion', 'ugel', 'docente', 'dre', 'director']);
    } else if (paso === 4) {
      setDiagnostico('');
      setContexto('');
      setEjemplosCargadosNivel((prev) => ({ ...prev, paso4: undefined }));
      limpiarErroresCampos(['diagnostico', 'contexto']);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (cambiandoNivel || isGenerating) return;
    setErrorGeneralModal(null);
    ultimoErrorProcesadoRef.current = null;
    onLimpiarErrorBackend?.();

    if (contextoHeredado && onConfirmarGeneracionHeredada) {
      if (!mostrarResumenHeredadoSesion) {
        const errs2 = obtenerErroresPaso(2);
        if (errs2.length > 0) {
          setPasoActivo(2);
          validarYMostrarPaso(2);
          return;
        }
      }
      const seleccionPrimFinal =
        nivel === 'Primaria'
          ? mostrarResumenHeredadoSesion
            ? contextoHeredado.seleccionPrimaria ?? seleccionCurricular
            : seleccionCurricular
          : null;
      const seleccionIniFinal =
        nivel === 'Inicial'
          ? mostrarResumenHeredadoSesion
            ? contextoHeredado.seleccionInicial ?? construirSeleccionInicialActual()
            : construirSeleccionInicialActual()
          : null;
      void onConfirmarGeneracionHeredada({
        contexto: contextoHeredado,
        seleccionPrimaria: seleccionPrimFinal,
        seleccionInicial: seleccionIniFinal,
      });
      return;
    }

    const errs1 = obtenerErroresPaso(1);
    if (errs1.length > 0) {
      setPasoActivo(1);
      validarYMostrarPaso(1);
      return;
    }
    const errs2 = obtenerErroresPaso(2);
    if (errs2.length > 0) {
      setPasoActivo(2);
      validarYMostrarPaso(2);
      return;
    }
    const errs3 = obtenerErroresPaso(3);
    if (errs3.length > 0) {
      setPasoActivo(3);
      validarYMostrarPaso(3);
      return;
    }
    if (!validarYMostrarPaso(4)) {
      return;
    }

    if (nivel === 'Inicial') {
      const seleccionInicialFinal = construirSeleccionInicialActual();
      if (!areaInicialActual || !seleccionInicialValida || !seleccionInicialFinal) {
        setPasoActivo(2);
        setErroresCampos({ competencias: 'Selecciona al menos una competencia de área y una capacidad.' });
        enfocarCampo('cfg-competencias');
        return;
      }
      if (!onGenerarInicialJardin) {
        setErrorGeneralModal('No se pudo iniciar la generación de Educación Inicial. Inténtalo nuevamente.');
        formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const tipoEnum = tipoActual === 'unidad' ? 'UNIDAD' : tipoActual === 'sesion' ? 'SESION' : 'PCA';
      const payloadJardin: JardinPlanningInputV1 = {
        tipoDocumento: tipoEnum,
        nivel: 'Inicial',
        ciclo: 'II',
        servicio: 'Jardín',
        edad: edadInicial,
        areaId: areaInicialActual.id,
        area: areaInicialActual.name,
        periodo: periodo.trim(),
        contexto: contexto.trim(),
        necesidadesAprendizaje: diagnostico.trim(),
        institucion: institucion.trim(),
        dre: dre.trim() || 'DRE correspondiente',
        ugel: ugel.trim() || 'UGEL correspondiente',
        docente: docente.trim(),
        director: director.trim() || 'Dirección de la I.E.I.',
        detallesDocumento,
        seleccionCurricularInicial: seleccionInicialFinal,
      };
      void onGenerarInicialJardin(payloadJardin);
      return;
    }

    if (nivel === 'Secundaria') {
      const seleccionSecFinal = construirSeleccionSecundariaActual();
      if (!areaSecundariaActual || !seleccionSecundariaValida || !seleccionSecFinal) {
        setPasoActivo(2);
        setErroresCampos({ competencias: 'Selecciona al menos una competencia del área curricular.' });
        enfocarCampo('cfg-competencias');
        return;
      }
      if (!onGenerarSecundaria) {
        setErrorGeneralModal('No se pudo iniciar la generación de Educación Secundaria. Inténtalo nuevamente.');
        formScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      const tipoEnum = tipoActual === 'unidad' ? 'UNIDAD' : tipoActual === 'sesion' ? 'SESION' : 'PCA';
      const payloadSec: SecundariaPlanningInputV1 = {
        tipoDocumento: tipoEnum,
        nivel: 'Secundaria',
        ciclo: cicloSecundaria,
        grado: gradoSecundariaLabel,
        gradoNumero: gradoSecundariaNum,
        areaId: areaSecundariaActual.id,
        area: areaSecundariaActual.name,
        periodo: periodo.trim(),
        contexto: contexto.trim(),
        necesidadesAprendizaje: diagnostico.trim(),
        institucion: institucion.trim(),
        dre: dre.trim() || 'DRE correspondiente',
        ugel: ugel.trim() || 'UGEL correspondiente',
        docente: docente.trim(),
        director: director.trim() || 'Dirección de la I.E.',
        detallesDocumento,
        seleccionCurricularSecundaria: seleccionSecFinal,
      };
      void onGenerarSecundaria(payloadSec);
      return;
    }

    if (nivel === 'Primaria' && (!seleccionCurricular || !seleccionValida)) {
      setPasoActivo(2);
      setErroresCampos({ competencias: 'Selecciona al menos una competencia de área y una capacidad.' });
      enfocarCampo('cfg-competencias');
      return;
    }
    onSubmit(event, seleccionCurricular, detallesDocumento);
  };

  if (!abierto) return null;

  const handleNext = () => {
    if (cambiandoNivel || isGenerating) return;
    if (pasoActivo < 4 && validarYMostrarPaso(pasoActivo)) {
      setPasoActivo((prev) => (prev + 1) as 1 | 2 | 3 | 4);
    }
  };

  const handlePrev = () => {
    if (cambiandoNivel || isGenerating) return;
    if (pasoActivo > 1) {
      setErroresCampos({});
      setPasoActivo((prev) => (prev - 1) as 1 | 2 | 3 | 4);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs overflow-hidden animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating) onCerrar();
      }}
    >
      <div
        className="bg-white rounded-2xl border border-[#E5EAF3] shadow-xl w-full max-w-6xl h-[min(94dvh,900px)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera del Asistente */}
        <div className="px-4 sm:px-6 py-3 bg-white border-b border-[#E5EAF3] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <NexusLogo size="sm" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#2457E8]/10 text-[#2457E8] border border-[#2457E8]/20">
                  <Sparkles className="w-3 h-3 text-[#2457E8]" />
                  <span>{etiquetaNivelCabecera}</span>
                </span>
                {tipoActual === 'unidad' && (
                  <span className="text-[10px] font-semibold text-[#00A9CF] bg-[#00A9CF]/10 px-2 py-0.5 rounded-md">
                    Unidad Didáctica
                  </span>
                )}
                {tipoActual === 'sesion' && (
                  <span className="text-[10px] font-semibold text-[#5935D8] bg-[#5935D8]/10 px-2 py-0.5 rounded-md">
                    Sesión de Aprendizaje
                  </span>
                )}
                {tipoActual === 'pca' && (
                  <span className="text-[10px] font-semibold text-[#2457E8] bg-[#2457E8]/10 px-2 py-0.5 rounded-md">
                    Planificación Anual
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#101D49] font-display mt-0.5">
                {contextoHeredado
                  ? esUnidadDesdePCA
                    ? `Generar Unidad Didáctica ${contextoHeredado.unidadNumero}`
                    : `Generar Sesión de Aprendizaje ${contextoHeredado.sesionNumero ?? 1}`
                  : tipoActual === 'unidad'
                    ? 'Crear Unidad Didáctica'
                    : tipoActual === 'sesion'
                      ? 'Crear Sesión de Aprendizaje'
                      : 'Crear Planificación Curricular Anual'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={onCerrar}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#101D49] hover:bg-[#F6F8FC] transition-colors cursor-pointer disabled:opacity-40"
            title="Cerrar configurador"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navegación de pasos (en modo heredado solo se muestra alineación sin repetir datos generales) */}
        <div className="px-3 sm:px-6 py-2 bg-white border-b border-[#E5EAF3] flex items-center justify-between gap-2 shrink-0">
          {modoHeredado && contextoHeredado ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full text-[11px]">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#475569]">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {esUnidadDesdePCA ? 'Datos heredados de la PCA' : 'Datos heredados de la Unidad'}
                  </span>
                </span>
                <span className="text-[#CBD5E1]">|</span>
                <span><strong className="text-[#101D49]">{contextoHeredado.area}</strong></span>
                <span>·</span>
                <span>{contextoHeredado.grado.replace(/\s+de\s+Inicial$/i, '')}</span>
                <span>·</span>
                <span className="truncate max-w-[260px]">{contextoHeredado.tituloOrigen}</span>
              </div>
              <span className="hidden sm:inline text-[#64748B]">
                {mostrarResumenHeredadoSesion ? 'Alineación lista' : 'Ajusta las competencias'}
              </span>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-5 gap-1 sm:gap-2 w-full">
                {[{n:1,label:'Configuración'},{n:2,label:'Alineación CNEB'},{n:3,label:'Institución'},{n:4,label:'Contexto'},{n:5,label:'Generación'}].map((paso) => {
                  const activo = isGenerating ? paso.n === 5 : paso.n === pasoActivo;
                  const completado = isGenerating && paso.n < 5;
                  return (
                    <div key={paso.n} className={`min-w-0 flex items-center justify-center sm:justify-start gap-1.5 px-1.5 sm:px-2.5 py-2 rounded-lg text-[10px] sm:text-xs font-semibold ${activo ? 'bg-[#2457E8]/8 text-[#2457E8] border border-[#2457E8]/25' : 'text-[#64748B]'}`}>
                      <span className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center text-[10px] font-extrabold ${activo ? 'bg-[#2457E8] text-white' : completado ? 'bg-emerald-100 text-emerald-700' : 'bg-[#E5EAF3] text-[#64748B]'}`}>{completado ? '✓' : paso.n}</span>
                      <span className="hidden sm:inline truncate">{paso.label}</span>
                    </div>
                  );
                })}
              </div>
              <span className="hidden md:block text-[11px] text-[#64748B] whitespace-nowrap">{isGenerating ? 'Paso 5 de 5' : `Paso ${pasoActivo} de 5`}</span>
            </>
          )}
        </div>

        {/* Contenido del Formulario Organizado en Secciones Progresivas */}
        <form ref={formScrollRef} noValidate onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 lg:p-6 space-y-4">
          {isGenerating ? (
            <section className="h-full min-h-[360px] grid grid-cols-1 lg:grid-cols-2 gap-6 items-center max-w-5xl mx-auto py-5" aria-live="polite">
              <div className="space-y-5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2457E8]">Generación con IA</p>
                  <h3 className="mt-2 text-xl sm:text-2xl font-extrabold leading-tight text-[#101D49]">{tipoActual === 'unidad' ? 'Estamos preparando tu Unidad Didáctica' : tipoActual === 'sesion' ? 'Estamos preparando tu Sesión de Aprendizaje' : 'Estamos preparando tu planificación anual'}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">Estamos organizando la información institucional, el contexto pedagógico y la selección curricular para construir tu documento.</p>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#E8EDF7]"><div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#2457E8] to-[#7654E8] animate-pulse" /></div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#2457E8]"><Loader2 className="h-4 w-4 animate-spin" />{progresoGeneracionTexto || 'Generando documento...'}</div>
                {recomendacionActual && <p className="rounded-xl border border-[#E5EAF3] bg-[#F8FAFF] p-3 text-xs leading-relaxed text-[#64748B]">{recomendacionActual}</p>}
              </div>
              <div className="rounded-2xl border border-[#DCE5F5] bg-white p-5 shadow-sm">
                <div className="mb-4 h-3 w-2/3 rounded bg-[#E8EDF7]" />
                <div className="mb-6 h-2 w-1/2 rounded bg-[#EEF2F8]" />
                {['Caracterización y diagnóstico','Propósitos de aprendizaje','Competencias y capacidades','Organización anual','Evaluación formativa'].map((label) => <div key={label} className="mb-4 space-y-2"><p className="text-[9px] font-bold uppercase tracking-wide text-[#64748B]">{label}</p><div className="h-2 w-full rounded bg-[#E8EDF7]"/><div className="h-2 w-4/5 rounded bg-[#EEF2F8]"/></div>)}
              </div>
            </section>
          ) : cambiandoNivel ? (
            <div className="min-h-[260px] flex flex-col items-center justify-center gap-3 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] p-8 text-center" aria-live="polite">
              <Loader2 className="h-6 w-6 animate-spin text-[#2457E8]" />
              <div className="space-y-1">
                <p className="text-sm font-bold text-[#101D49]">Actualizando catálogo curricular…</p>
                <p className="text-xs text-[#64748B]">
                  Cargando estructura oficial y campos pedagógicos de {etiquetaNivelCabecera}.
                </p>
              </div>
            </div>
          ) : <>
          {errorGeneralModal && (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-3 text-xs text-red-900 flex items-start justify-between gap-2.5 shadow-2xs"
            >
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <p className="font-medium leading-relaxed break-words">{errorGeneralModal}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorGeneralModal(null);
                  onLimpiarErrorBackend?.();
                }}
                className="p-0.5 text-red-600 hover:text-red-800 shrink-0 cursor-pointer"
                aria-label="Cerrar mensaje de error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {/* SECCIÓN A: CONFIGURACIÓN CURRICULAR (PASO 1) */}
          {pasoActivo === 1 && (
            <div key={`step-1-${nivel}-${tipoActual}`} className="space-y-4 animate-in fade-in duration-200">
              {/* Barra única de ejemplo y limpieza del paso completo */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                <p className="text-xs text-[#64748B]">
                  <strong className="font-semibold text-[#101D49]">Paso 1: Configuración curricular</strong>
                  {' · '}
                  Completa o prueba con un ejemplo solo los campos de este paso.
                </p>
                <AccionesSeccionEjemplo
                  key={`acciones-cfg-paso-1-${nivel}-${tipoActual}`}
                  etiquetaSeccion="Paso 1: Configuración"
                  disabled={isGenerating || cambiandoNivel}
                  tieneContenido={tieneContenidoPaso(1)}
                  textoCargar="Cargar ejemplo del paso"
                  textoLimpiar="Limpiar paso"
                  textoConfirmar="¿Reemplazar el contenido de este paso?"
                  onCargarEjemplo={() => cargarEjemploPaso(1)}
                  onLimpiarSeccion={() => limpiarPaso(1)}
                />
              </div>

              {/* Nota informativa de generación curricular progresiva */}
              <div className="p-3.5 rounded-xl bg-[#F8FAFF] border border-[#E8EEFA] flex items-start gap-2.5 text-xs text-[#101D49]">
                <FileText className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {tipoActual === 'unidad'
                    ? nivel === 'Inicial'
                      ? 'Crea una Unidad Didáctica independiente para Jardín (Ciclo II). Selecciona edad, área, competencias y capacidades del currículo oficial.'
                      : `Crea una Unidad Didáctica independiente de Educación ${nivel}. Selecciona el grado, área y contexto que desarrollarás.`
                    : tipoActual === 'sesion'
                      ? nivel === 'Inicial'
                        ? 'Crea una Sesión de Aprendizaje independiente para Jardín (Ciclo II). Define su propósito, selección curricular y contexto pedagógico.'
                        : `Crea una Sesión de Aprendizaje independiente de Educación ${nivel}. Define su propósito, selección curricular y contexto pedagógico.`
                      : nivel === 'Inicial'
                        ? 'Organiza la planificación curricular anual de Jardín (Ciclo II) y distribuye los aprendizajes del año escolar.'
                        : `Organiza la planificación curricular anual de Educación ${nivel} y distribuye los aprendizajes del año escolar en unidades didácticas.`}
                </p>
              </div>

              {/* Nivel, grado, área y periodo */}
              <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-bold text-[#101D49]">Nivel, grado, área y periodo</h3>
                  <p className="text-[11px] text-[#64748B]">Al cambiar de nivel se actualizarán las opciones curriculares correspondientes.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                  <div>
                    <label htmlFor="cfg-nivel" className="block text-xs font-bold text-[#101D49] mb-1.5">Nivel educativo</label>
                    <select id="cfg-nivel" value={nivel} disabled={isGenerating || cambiandoNivel} onChange={(e) => {
                      handleCambiarNivel(e.target.value as NivelEducativoCNEB);
                    }} className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60">{OPCIONES_NIVEL.map((n) => <option key={n.valor} value={n.valor}>{n.etiqueta}</option>)}</select>
                  </div>
                  <div>
                    <label htmlFor="cfg-grado" className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-[#2457E8]" />
                      <span>{nivel === 'Inicial' ? 'Edad (Ciclo II) *' : 'Grado educativo *'}</span>
                    </label>
                    <select
                      key={`cfg-grado-${nivel}`}
                      id="cfg-grado"
                      value={gradoActivoValido}
                      disabled={isGenerating || cambiandoNivel}
                      aria-invalid={Boolean(erroresCampos.grado)}
                      aria-describedby={erroresCampos.grado ? 'cfg-grado-error' : undefined}
                      onChange={(e) => { setGrado(e.target.value); limpiarErrorCampo('grado'); }}
                      className={claseBordeCampo('grado', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 transition-all shadow-2xs')}
                    >
                      {nivel === 'Inicial'
                        ? opcionesNivel.grados.map((g) => (
                            <option key={g} value={g}>
                              {g.replace(/\s+de\s+Inicial$/i, '')}
                            </option>
                          ))
                        : opcionesNivel.grados.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                    {erroresCampos.grado && <p id="cfg-grado-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.grado}</p>}
                  </div>

                  <div>
                    <label htmlFor="cfg-area" className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#2457E8]" />
                      <span>Área curricular *</span>
                    </label>
                    <select
                      key={`cfg-area-${nivel}`}
                      id="cfg-area"
                      value={areaActivaValida}
                      disabled={isGenerating || cambiandoNivel}
                      aria-invalid={Boolean(erroresCampos.area)}
                      aria-describedby={erroresCampos.area ? 'cfg-area-error' : undefined}
                      onChange={(e) => {
                        const nuevaArea = e.target.value;
                        if (nivel === 'Secundaria') {
                          setSelectedSecundariaCompIds([]);
                          setCapsSecundariaByComp({});
                        }
                        setArea(nuevaArea);
                        limpiarErrorCampo('area');
                      }}
                      className={claseBordeCampo('area', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 transition-all shadow-2xs')}
                    >
                      {nivel === 'Primaria' ? (
                        <>
                          {!areaCatalogo && (
                            <option value="">Selecciona un área de Primaria…</option>
                          )}
                          {OPCIONES_AREAS_PRIMARIA.map((opcion) => (
                            <option key={opcion.id} value={opcion.nombre}>
                              {opcion.nombre}
                            </option>
                          ))}
                        </>
                      ) : nivel === 'Inicial' ? (
                        inicialCatalog.areas.map((opcion) => (
                          <option key={opcion.id} value={opcion.name}>
                            {opcion.name}
                          </option>
                        ))
                      ) : (
                        secundariaAreas.map((opcion) => (
                          <option key={opcion.id} value={opcion.name}>
                            {opcion.name}
                          </option>
                        ))
                      )}
                    </select>
                    {erroresCampos.area && <p id="cfg-area-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.area}</p>}
                  </div>

                  <div>
                    <label htmlFor="cfg-periodo" className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#2457E8]" />
                      <span>{tipoActual === 'pca' ? 'Periodo de Planificación *' : 'Periodo o año lectivo *'}</span>
                    </label>
                    {(() => {
                      const errorPeriodoVisible = evaluarMensajeErrorCampo({
                        campo: 'periodo',
                        valor: periodo,
                        errorActual: erroresCampos.periodo,
                      });
                      return (
                        <>
                          <input
                            id="cfg-periodo"
                            type="text"
                            disabled={isGenerating || cambiandoNivel}
                            value={periodo}
                            aria-invalid={Boolean(errorPeriodoVisible)}
                            aria-describedby={errorPeriodoVisible ? 'cfg-periodo-error' : undefined}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPeriodo(val);
                              setEjemplosCargadosNivel((prev) => ({ ...prev, periodo: undefined }));
                              limpiarErrorCampo('periodo', val);
                            }}
                            placeholder={placeholdersNivel.periodo}
                            className={claseBordeCampo('periodo', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 transition-all shadow-2xs', Boolean(errorPeriodoVisible))}
                          />
                          {errorPeriodoVisible && <p id="cfg-periodo-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{errorPeriodoVisible}</p>}
                        </>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {tipoActual !== 'pca' && (
                <section className="rounded-xl border border-[#DCE5F5] bg-white p-4 space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-[#101D49]">{tipoActual === 'unidad' ? 'Diseño de la Unidad Didáctica' : 'Diseño de la Sesión de Aprendizaje'}</h3>
                    <p className="text-[11px] text-[#64748B] mt-1">Estos datos orientarán directamente la generación del documento.</p>
                  </div>

                  {/* Título y duración */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="cfg-titulo" className="block text-xs font-bold text-[#101D49] mb-1">Título *</label>
                      <input id="cfg-titulo" value={detallesDocumento.titulo} aria-invalid={Boolean(erroresCampos.titulo)} aria-describedby={erroresCampos.titulo ? 'cfg-titulo-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, titulo: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('titulo'); }} placeholder={placeholdersNivel.titulo} className={claseBordeCampo('titulo', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                      {erroresCampos.titulo && <p id="cfg-titulo-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.titulo}</p>}
                    </div>
                    <div>
                      <label htmlFor="cfg-duracion" className="block text-xs font-bold text-[#101D49] mb-1">Duración *</label>
                      <input id="cfg-duracion" value={detallesDocumento.duracion} aria-invalid={Boolean(erroresCampos.duracion)} aria-describedby={erroresCampos.duracion ? 'cfg-duracion-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, duracion: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('duracion'); }} placeholder={placeholdersNivel.duracion} className={claseBordeCampo('duracion', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                      {erroresCampos.duracion && <p id="cfg-duracion-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.duracion}</p>}
                    </div>
                  </div>

                  {/* Situación significativa */}
                  <div>
                    <label htmlFor="cfg-situacion" className="block text-xs font-bold text-[#101D49] mb-1">{tipoActual === 'unidad' ? 'Situación significativa o problemática *' : 'Situación de aprendizaje *'}</label>
                    <textarea id="cfg-situacion" rows={3} value={detallesDocumento.situacionSignificativa} aria-invalid={Boolean(erroresCampos.situacionSignificativa)} aria-describedby={erroresCampos.situacionSignificativa ? 'cfg-situacion-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, situacionSignificativa: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('situacionSignificativa'); }} placeholder={placeholdersNivel.situacion} className={claseBordeCampo('situacionSignificativa', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                    {erroresCampos.situacionSignificativa && <p id="cfg-situacion-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.situacionSignificativa}</p>}
                  </div>

                  {/* Propósito de aprendizaje */}
                  <div>
                    <label htmlFor="cfg-proposito" className="block text-xs font-bold text-[#101D49] mb-1">Propósito de aprendizaje *</label>
                    <textarea id="cfg-proposito" rows={2} value={detallesDocumento.proposito} aria-invalid={Boolean(erroresCampos.proposito)} aria-describedby={erroresCampos.proposito ? 'cfg-proposito-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, proposito: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('proposito'); }} placeholder={placeholdersNivel.proposito} className={claseBordeCampo('proposito', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                    {erroresCampos.proposito && <p id="cfg-proposito-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.proposito}</p>}
                  </div>

                  {/* Criterios / Producto / Evidencias */}
                  {tipoActual === 'unidad' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="cfg-producto" className="block text-xs font-bold text-[#101D49] mb-1">Producto integrador *</label>
                        <input id="cfg-producto" value={detallesDocumento.producto} aria-invalid={Boolean(erroresCampos.producto)} aria-describedby={erroresCampos.producto ? 'cfg-producto-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, producto: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('producto'); }} placeholder={placeholdersNivel.producto} className={claseBordeCampo('producto', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                        {erroresCampos.producto && <p id="cfg-producto-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.producto}</p>}
                      </div>
                      <div>
                        <label htmlFor="cfg-criterios" className="block text-xs font-bold text-[#101D49] mb-1">Criterios de evaluación *</label>
                        <textarea id="cfg-criterios" rows={2} value={detallesDocumento.criteriosEvaluacion} aria-invalid={Boolean(erroresCampos.criteriosEvaluacion)} aria-describedby={erroresCampos.criteriosEvaluacion ? 'cfg-criterios-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, criteriosEvaluacion: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('criteriosEvaluacion'); }} placeholder={placeholdersNivel.criterios} className={claseBordeCampo('criteriosEvaluacion', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                        {erroresCampos.criteriosEvaluacion && <p id="cfg-criterios-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.criteriosEvaluacion}</p>}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-2.5">
                        <div>
                          <label htmlFor="cfg-evidencia" className="block text-xs font-bold text-[#101D49] mb-1">Evidencia de aprendizaje *</label>
                          <input id="cfg-evidencia" value={detallesDocumento.evidencia} aria-invalid={Boolean(erroresCampos.evidencia)} aria-describedby={erroresCampos.evidencia ? 'cfg-evidencia-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, evidencia: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('evidencia'); }} placeholder={placeholdersNivel.evidencia} className={claseBordeCampo('evidencia', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                          {erroresCampos.evidencia && <p id="cfg-evidencia-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.evidencia}</p>}
                        </div>
                        <div>
                          <label htmlFor="cfg-instrumento" className="block text-xs font-bold text-[#101D49] mb-1">Instrumento de evaluación *</label>
                          <input id="cfg-instrumento" value={detallesDocumento.instrumento} aria-invalid={Boolean(erroresCampos.instrumento)} aria-describedby={erroresCampos.instrumento ? 'cfg-instrumento-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, instrumento: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('instrumento'); }} placeholder={placeholdersNivel.instrumento} className={claseBordeCampo('instrumento', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                          {erroresCampos.instrumento && <p id="cfg-instrumento-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.instrumento}</p>}
                        </div>
                      </div>
                      <div>
                        <label htmlFor="cfg-criterios" className="block text-xs font-bold text-[#101D49] mb-1">Criterios de evaluación *</label>
                        <textarea id="cfg-criterios" rows={4} value={detallesDocumento.criteriosEvaluacion} aria-invalid={Boolean(erroresCampos.criteriosEvaluacion)} aria-describedby={erroresCampos.criteriosEvaluacion ? 'cfg-criterios-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, criteriosEvaluacion: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('criteriosEvaluacion'); }} placeholder={placeholdersNivel.criterios} className={claseBordeCampo('criteriosEvaluacion', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                        {erroresCampos.criteriosEvaluacion && <p id="cfg-criterios-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.criteriosEvaluacion}</p>}
                      </div>
                    </div>
                  )}

                  {/* Recursos y materiales */}
                  <div>
                    <label htmlFor="cfg-recursos" className="block text-xs font-bold text-[#101D49] mb-1">Recursos y materiales *</label>
                    <input id="cfg-recursos" value={detallesDocumento.recursos} aria-invalid={Boolean(erroresCampos.recursos)} aria-describedby={erroresCampos.recursos ? 'cfg-recursos-error' : undefined} onChange={e => { setDetallesDocumento(v => ({...v, recursos: e.target.value})); setEjemplosCargadosNivel(prev => ({ ...prev, paso1: undefined })); limpiarErrorCampo('recursos'); }} placeholder={placeholdersNivel.recursos} className={claseBordeCampo('recursos', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                    {erroresCampos.recursos && <p id="cfg-recursos-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.recursos}</p>}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* PASO 2: ALINEACIÓN AL CNEB */}
          {pasoActivo === 2 && (
            <div key={`step-2-${nivel}-${tipoActual}-${areaActivaValida}-${mostrarResumenHeredadoSesion ? 'resumen' : 'editar'}`} className="space-y-3 animate-in fade-in duration-200">
              {mostrarResumenHeredadoSesion && contextoHeredado ? (
                <section className="rounded-xl border border-[#DCE5F5] bg-white p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                        Alineación curricular heredada
                      </p>
                      <h3 className="mt-0.5 text-sm sm:text-base font-extrabold text-[#101D49]">
                        Recuperada de Unidad {contextoHeredado.unidadNumero}: {contextoHeredado.tituloOrigen}
                      </h3>
                      <p className="mt-1 text-xs text-[#64748B]">
                        Se utilizarán automáticamente el área, las competencias, capacidades y desempeños de la Unidad. Solo necesitas modificarla si deseas un enfoque distinto para esta sesión.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isGenerating}
                      onClick={() => setEditandoAlineacionHeredada(true)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-[#DCE5F5] bg-[#F8FAFF] px-3 py-2 text-xs font-semibold text-[#2457E8] hover:bg-[#EEF4FF] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Cambiar alineación curricular</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-lg border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5 text-xs">
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Nivel y ciclo</span>
                      <span className="font-semibold text-[#101D49]">{etiquetaNivelCabecera} · {cicloActivoTexto}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-[#64748B]">
                        {nivel === 'Inicial' ? 'Edad' : 'Grado'}
                      </span>
                      <span className="font-semibold text-[#101D49]">{contextoHeredado.grado.replace(/\s+de\s+Inicial$/i, '')}</span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Área curricular</span>
                      <span className="font-semibold text-[#101D49]">{contextoHeredado.area}</span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {nivel === 'Inicial' && contextoHeredado.seleccionInicial ? (
                      contextoHeredado.seleccionInicial.competencies.map((comp) => (
                        <div key={comp.competencyId} className="rounded-xl border border-[#E5EAF3] bg-[#FCFDFF] p-3.5 space-y-2">
                          <p className="text-xs font-bold text-[#101D49]">{comp.competencyName}</p>
                          <div className="space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades ({comp.capacities.length})</p>
                            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#475569]">
                              {comp.capacities.map((cap) => <li key={cap}>{cap}</li>)}
                            </ul>
                          </div>
                          {comp.performances.length > 0 ? (
                            <p className="text-[11px] text-[#64748B]">
                              Desempeños heredados para {comp.age}: <strong className="text-[#101D49]">{comp.performances.length}</strong>
                            </p>
                          ) : (
                            <p className="text-[11px] text-amber-700">
                              Sin desempeños disponibles para {comp.age} en esta competencia.
                            </p>
                          )}
                        </div>
                      ))
                    ) : nivel === 'Primaria' && contextoHeredado.seleccionPrimaria ? (
                      contextoHeredado.seleccionPrimaria.competencies.map((comp) => (
                        <div key={comp.competencyId} className="rounded-xl border border-[#E5EAF3] bg-[#FCFDFF] p-3.5 space-y-2">
                          <p className="text-xs font-bold text-[#101D49]">{comp.competencyName}</p>
                          <div className="space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades ({comp.capacities.length})</p>
                            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#475569]">
                              {comp.capacities.map((cap) => <li key={cap}>{cap}</li>)}
                            </ul>
                          </div>
                          <p className="text-[11px] text-[#64748B]">
                            Desempeños heredados para {comp.grade}: <strong className="text-[#101D49]">{comp.performances.length}</strong>
                          </p>
                        </div>
                      ))
                    ) : null}
                  </div>
                </section>
              ) : (
                <>
                  {esSesionDesdeUnidad && editandoAlineacionHeredada && tieneAlineacionHeredadaDefinida && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-3.5 py-2.5 text-xs">
                      <span className="text-[#475569]">
                        Estás personalizando la alineación curricular de esta sesión respecto a la Unidad {contextoHeredado?.unidadNumero}.
                      </span>
                      <button
                        type="button"
                        onClick={restaurarAlineacionHeredada}
                        className="inline-flex items-center gap-1 font-semibold text-[#2457E8] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Usar alineación de la Unidad</span>
                      </button>
                    </div>
                  )}
                  {esUnidadDesdePCA && (
                    <div className="rounded-xl border border-[#E8EEFA] bg-[#F8FAFF] px-3.5 py-2.5 text-xs text-[#101D49]">
                      Ajusta las competencias y capacidades específicas para la <strong>Unidad Didáctica {contextoHeredado?.unidadNumero}</strong>. Los datos generales, institucionales y de contexto se heredan automáticamente de la PCA.
                    </div>
                  )}
                  {nivel === 'Secundaria' ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2">
                    <p className="text-xs font-semibold text-[#101D49]">
                      Secundaria · Ciclo {cicloSecundaria} · {gradoSecundariaLabel}
                    </p>
                    {!modoHeredado && (
                      <AccionesSeccionEjemplo
                        key={`acciones-cfg-paso-2-secundaria-${tipoActual}`}
                        etiquetaSeccion="Paso 2: Secundaria"
                        disabled={isGenerating || cambiandoNivel || !competenciasSecundariaArea.length}
                        tieneContenido={tieneContenidoPaso(2)}
                        textoCargar="Cargar ejemplo del paso"
                        textoLimpiar="Limpiar paso"
                        textoConfirmar="¿Reemplazar el contenido de este paso?"
                        onCargarEjemplo={() => cargarEjemploPaso(2)}
                        onLimpiarSeccion={() => limpiarPaso(2)}
                      />
                    )}
                  </div>

                  <section
                    id="cfg-competencias"
                    tabIndex={-1}
                    className={`space-y-3 rounded-xl border p-4 outline-none ${erroresCampos.competencias ? 'border-red-500 ring-1 ring-red-500/30 bg-red-50/20' : 'border-[#E5EAF3] bg-white'}`}
                  >
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#101D49]">{areaSecundariaActual?.name || area} *</h3>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          Elige las competencias, capacidades y desempeños de {gradoSecundariaLabel}.
                        </p>
                      </div>
                      <span className="text-[10.5px] font-semibold text-[#2457E8] bg-[#2457E8]/10 rounded-full px-2.5 py-1">
                        {selectedSecundariaCompIds.length} de {competenciasSecundariaArea.length} competencias
                      </span>
                    </div>
                    {erroresCampos.competencias && (
                      <p role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{erroresCampos.competencias}</span>
                      </p>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                      <div className="lg:col-span-5 rounded-xl border border-[#E5EAF3] bg-white p-3 space-y-2 h-fit">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Competencias</h4>
                          <span className="text-[10px] text-[#94A3B8]">{competenciasSecundariaArea.length} disponibles</span>
                        </div>
                        <div className="space-y-1">
                          {competenciasSecundariaArea.map((comp) => {
                            const checked = selectedSecundariaCompIds.includes(comp.id);
                            return (
                              <label key={comp.id} className={`flex items-start gap-2.5 rounded-lg p-2.5 cursor-pointer transition-colors ${checked ? 'bg-[#2457E8]/[0.06]' : 'hover:bg-[#F8FAFC]'}`}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={isGenerating}
                                  onChange={() => toggleSecundariaCompetencia(comp.id)}
                                  className="mt-0.5 h-4 w-4 accent-[#2457E8]"
                                />
                                <span className="text-xs leading-relaxed text-[#263653]">{comp.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="lg:col-span-7 rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-3">
                        <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades y desempeños ({gradoSecundariaLabel})</h4>
                        {selectedSecundariaCompIds.length === 0 ? (
                          <p className="rounded-lg bg-[#F8FAFC] p-5 text-center text-xs text-[#64748B]">
                            Selecciona una competencia para elegir sus capacidades y desempeños de {gradoSecundariaLabel}.
                          </p>
                        ) : (
                          <div className="space-y-4">
                            {selectedSecundariaCompIds.map((compId) => {
                              const comp = competenciasSecundariaArea.find((c) => c.id === compId);
                              if (!comp) return null;
                              const std = comp.standardsByCycle[cicloSecundaria];
                              const perfItems = obtenerItemsDesempenosSecundaria(compId);
                              const selectedCaps = capsSecundariaByComp[compId] || [];
                              const selectedPerfKeys = perfsSecundariaByComp[compId] || [];
                              return (
                                <div key={comp.id} className="rounded-lg border border-[#E5EAF3] bg-[#FCFDFF] p-3 space-y-3">
                                  <p className="text-xs font-bold text-[#101D49]">{comp.name}</p>
                                  {comp.capacities.length > 0 ? (
                                    <div className="space-y-1.5">
                                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades</p>
                                      {comp.capacities.map((cap) => {
                                        const capChecked = selectedCaps.includes(cap.name);
                                        return (
                                          <label key={cap.id} className="flex items-start gap-2 text-[11px] text-[#334155] cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={capChecked}
                                              disabled={isGenerating}
                                              onChange={() => toggleSecundariaCapacidad(comp.id, cap.name)}
                                              className="mt-0.5 h-3.5 w-3.5 accent-[#2457E8]"
                                            />
                                            <span>{cap.name}</span>
                                          </label>
                                        );
                                      })}
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
                                      Capacidades detalladas aún no disponibles en la guía interactiva; puedes continuar y ajustarlas en el documento generado.
                                    </p>
                                  )}
                                  {std && (
                                    <details className="text-[11px] text-[#475569]">
                                      <summary className="cursor-pointer font-semibold text-[#2457E8]">Ver estándar · Ciclo {cicloSecundaria}</summary>
                                      <p className="mt-1.5 leading-relaxed">{std.description}</p>
                                    </details>
                                  )}
                                  <div className="border-t border-[#EEF1F6] pt-2.5">
                                    <ListaDesempenosSeleccionables
                                      items={perfItems}
                                      selectedKeys={selectedPerfKeys}
                                      onToggle={(item) => toggleSecundariaDesempeno(comp.id, item)}
                                      onSelectAll={() => seleccionarTodosSecundariaDesempenos(comp.id)}
                                      onClearAll={() => deseleccionarTodosSecundariaDesempenos(comp.id)}
                                      disabled={isGenerating}
                                      tituloSeccion={`Desempeños · ${gradoSecundariaLabel}`}
                                      mostrarCompetencia={false}
                                      emptyMessage={`No hay desempeños literales disponibles para ${gradoSecundariaLabel} en esta competencia.`}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E5EAF3] bg-[#F8FAFC] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Competencias transversales (opcional)</h4>
                        <span className="text-[10px] text-[#94A3B8]">{selectedSecundariaTransIds.length} de {secundariaTransversals.length}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {secundariaTransversals.map((t) => {
                          const checked = selectedSecundariaTransIds.includes(t.id);
                          return (
                            <label key={t.id} className={`flex items-start gap-2 rounded-lg border p-2.5 cursor-pointer text-xs transition-colors ${checked ? 'border-[#2457E8]/40 bg-[#2457E8]/[0.05]' : 'border-[#E5EAF3] bg-white hover:bg-[#F1F5F9]'}`}>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={isGenerating}
                                onChange={() => toggleSecundariaTransversal(t.id)}
                                className="mt-0.5 h-4 w-4 accent-[#2457E8]"
                              />
                              <span className="text-[#263653] leading-snug">{t.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </section>
                </>
              ) : nivel === 'Inicial' ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2">
                    <p className="text-xs font-semibold text-[#101D49]">
                      Inicial · Ciclo II · {edadInicial}
                    </p>
                    {!modoHeredado && (
                      <AccionesSeccionEjemplo
                        key={`acciones-cfg-paso-2-inicial-${tipoActual}`}
                        etiquetaSeccion="Paso 2: CNEB Inicial"
                        disabled={isGenerating || cambiandoNivel || !competenciasInicialArea.length}
                        tieneContenido={tieneContenidoPaso(2)}
                        textoCargar="Cargar ejemplo del paso"
                        textoLimpiar="Limpiar paso"
                        textoConfirmar="¿Reemplazar el contenido de este paso?"
                        onCargarEjemplo={() => cargarEjemploPaso(2)}
                        onLimpiarSeccion={() => limpiarPaso(2)}
                      />
                    )}
                  </div>

                  <section
                    id="cfg-competencias"
                    tabIndex={-1}
                    className={`space-y-3 rounded-xl border p-4 outline-none ${erroresCampos.competencias ? 'border-red-500 ring-1 ring-red-500/30 bg-red-50/20' : 'border-[#E5EAF3] bg-white'}`}
                  >
                    <div className="flex flex-wrap items-end justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#101D49]">{areaInicialActual?.name || area} *</h3>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          Elige las competencias, capacidades y desempeños de {edadInicial}.
                        </p>
                      </div>
                      <span className="text-[10.5px] font-semibold text-[#2457E8] bg-[#2457E8]/10 rounded-full px-2.5 py-1">
                        {selectedInicialCompIds.length} de {competenciasInicialArea.length} competencias
                      </span>
                    </div>
                    {erroresCampos.competencias && (
                      <p role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{erroresCampos.competencias}</span>
                      </p>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                      <div className="lg:col-span-5 rounded-xl border border-[#E5EAF3] bg-white p-3 space-y-2 h-fit">
                        <div className="flex items-center justify-between">
                          <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Competencias</h4>
                          <span className="text-[10px] text-[#94A3B8]">{competenciasInicialArea.length} disponibles</span>
                        </div>
                        <div className="space-y-1">
                          {competenciasInicialArea.map((comp) => {
                            const checked = selectedInicialCompIds.includes(comp.id);
                            return (
                              <label key={comp.id} className={`flex items-start gap-2.5 rounded-lg p-2.5 cursor-pointer transition-colors ${checked ? 'bg-[#2457E8]/[0.06]' : 'hover:bg-[#F8FAFC]'}`}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={isGenerating}
                                  onChange={() => toggleInicialCompetencia(comp.id)}
                                  className="mt-0.5 h-4 w-4 accent-[#2457E8]"
                                />
                                <span className="text-xs leading-relaxed text-[#263653]">{comp.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="lg:col-span-7 rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-3">
                        <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades y desempeños ({edadInicial})</h4>
                        {selectedInicialCompIds.length === 0 ? (
                          <div className="rounded-lg bg-[#F8FAFC] p-5 text-center text-xs text-[#64748B]">
                            Selecciona una competencia para elegir sus capacidades y desempeños de {edadInicial}.
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {selectedInicialCompIds.map((compId) => {
                              const comp = competenciasInicialArea.find((c) => c.id === compId);
                              if (!comp) return null;
                              const perfItems = obtenerItemsDesempenosInicial(compId);
                              const abs = getInicialPerformanceAbsences(comp.id, edadInicial);
                              const selectedCaps = capsInicialByComp[compId] || [];
                              const selectedPerfKeys = perfsInicialByComp[compId] || [];
                              const notaAusencia = sanitizarNotaPedagogica(abs[0]?.note);
                              return (
                                <div key={comp.id} className="space-y-3 border-b border-[#EEF1F6] pb-3.5 last:border-b-0 last:pb-0">
                                  <p className="text-xs font-bold text-[#101D49]">{comp.name}</p>
                                  <div className="space-y-1.5">
                                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades</p>
                                    {comp.capacities.map((cap) => (
                                      <label key={cap.id} className="flex items-start gap-2 text-[11px] text-[#475569] cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={selectedCaps.includes(cap.name)}
                                          disabled={isGenerating}
                                          onChange={() => toggleInicialCapacidad(comp.id, cap.name)}
                                          className="mt-0.5 h-3.5 w-3.5 accent-[#2457E8]"
                                        />
                                        <span>{cap.name}</span>
                                      </label>
                                    ))}
                                  </div>
                                  {comp.standard?.text ? (
                                    <details className="text-[11px] text-[#475569]">
                                      <summary className="cursor-pointer font-semibold text-[#2457E8]">Ver estándar · Ciclo II</summary>
                                      <p className="mt-1.5 leading-relaxed">{comp.standard.text}</p>
                                    </details>
                                  ) : (
                                    <p className="rounded-lg bg-amber-50 p-2 text-[10.5px] text-amber-800">
                                      Estándar aún no disponible para esta competencia.
                                    </p>
                                  )}
                                  <div className="border-t border-[#EEF1F6] pt-2.5">
                                    <ListaDesempenosSeleccionables
                                      items={perfItems}
                                      selectedKeys={selectedPerfKeys}
                                      onToggle={(item) => toggleInicialDesempeno(comp.id, item)}
                                      onSelectAll={() => seleccionarTodosInicialDesempenos(comp.id)}
                                      onClearAll={() => deseleccionarTodosInicialDesempenos(comp.id)}
                                      disabled={isGenerating}
                                      tituloSeccion={`Desempeños · ${edadInicial}`}
                                      mostrarCompetencia={false}
                                      emptyMessage={
                                        notaAusencia ||
                                        `No hay desempeños registrados para ${edadInicial} en esta competencia.`
                                      }
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>

                    {inicialTransversales.length > 0 && (
                      <div className="border-t border-[#EEF1F6] pt-3 space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Competencias transversales (opcional)</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {inicialTransversales.map((tr) => {
                            const checked = selectedInicialTransIds.includes(tr.id);
                            const perfsEdad = getInicialPerformancesByAge(tr.id, edadInicial);
                            const sinDesempenoEdad = checked && perfsEdad.length === 0;
                            return (
                              <label key={tr.id} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] cursor-pointer transition-colors ${checked ? 'border-[#2457E8]/40 bg-[#2457E8]/[0.05] text-[#101D49]' : 'border-[#E5EAF3] bg-white text-[#475569]'}`}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={isGenerating || cambiandoNivel}
                                  onChange={() => toggleInicialTransversal(tr.id)}
                                  className="mt-0.5 h-3.5 w-3.5 accent-[#2457E8]"
                                />
                                <span className="min-w-0">
                                  <span className="block">{tr.name}</span>
                                  {sinDesempenoEdad && (
                                    <span className="block text-[10px] text-[#64748B] mt-0.5 leading-relaxed">
                                      Sin desempeño oficial publicado para {edadInicial}; se emplea solo el estándar del Ciclo II.
                                    </span>
                                  )}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 text-[10.5px]">
                      <span className={seleccionInicialValida ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                        {seleccionInicialValida ? 'Selección curricular lista' : 'Selecciona al menos una competencia y sus capacidades'}
                      </span>
                    </div>
                  </section>
                </>
              ) : <>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2">
                <p className="text-xs font-semibold text-[#101D49]">
                  Primaria · Ciclo {obtenerCicloDeGrado(gradoCanonico) ?? '—'} · {gradoCanonico}
                </p>
                <AccionesSeccionEjemplo
                  key={`acciones-cfg-paso-2-primaria-${tipoActual}`}
                  etiquetaSeccion="Paso 2: Alineación CNEB"
                  disabled={isGenerating || cambiandoNivel || !areaCatalogo || !gradoCanonico || !areaCatalogo.competencias.length}
                  tieneContenido={tieneContenidoPaso(2)}
                  textoCargar="Cargar ejemplo del paso"
                  textoLimpiar="Limpiar paso"
                  textoConfirmar="¿Reemplazar el contenido de este paso?"
                  onCargarEjemplo={() => cargarEjemploPaso(2)}
                  onLimpiarSeccion={() => limpiarPaso(2)}
                />
              </div>

              {/* ALINEACIÓN CNEB: SELECCIÓN REAL DESDE EL CATÁLOGO */}
              <section
                id="cfg-competencias"
                tabIndex={-1}
                className={`space-y-3 rounded-xl border p-4 outline-none ${erroresCampos.competencias ? 'border-red-500 ring-1 ring-red-500/30 bg-red-50/20' : 'border-[#E5EAF3] bg-white'}`}
              >
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#101D49]">{areaCatalogo?.nombre || area} *</h3>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Elige las competencias, capacidades y desempeños de {gradoCanonico}.
                    </p>
                  </div>
                  <span className="text-[10.5px] font-semibold text-[#2457E8] bg-[#2457E8]/10 rounded-full px-2.5 py-1">
                    {competenciasSeleccionadas.length} de {areaCatalogo?.competencias.length ?? 0} competencias
                  </span>
                </div>
                {erroresCampos.competencias && <p id="cfg-competencias-error" role="alert" className="text-[11px] font-medium text-red-600">{erroresCampos.competencias}</p>}

                {!areaCatalogo ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    El área seleccionada no está disponible en el currículo de Primaria. No se puede completar la selección curricular.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                    <div className="lg:col-span-5 rounded-xl border border-[#E5EAF3] bg-white p-3 space-y-2 h-fit">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Competencias</h4>
                        <span className="text-[10px] text-[#94A3B8]">{areaCatalogo.competencias.length} disponibles</span>
                      </div>
                      <div className="space-y-1">
                        {areaCatalogo.competencias.map((competencia) => {
                          const checked = competenciasSeleccionadas.some(
                            (item) => item.competencyId === String(competencia.id),
                          );
                          return (
                            <label key={String(competencia.id)} className={`flex items-start gap-2.5 rounded-lg p-2.5 cursor-pointer transition-colors ${checked ? 'bg-[#2457E8]/[0.06]' : 'hover:bg-[#F8FAFC]'}`}>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={isGenerating}
                                onChange={() => alternarCompetencia(String(competencia.id))}
                                className="mt-0.5 h-4 w-4 accent-[#2457E8]"
                              />
                              <span className="text-xs leading-relaxed text-[#263653]">{competencia.nombre}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-7 rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-3">
                      <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades y desempeños ({gradoCanonico})</h4>
                      {competenciasSeleccionadas.length === 0 ? (
                        <div className="rounded-lg bg-[#F8FAFC] p-5 text-center text-xs text-[#64748B]">
                          Selecciona una competencia para elegir sus capacidades y desempeños de {gradoCanonico}.
                        </div>
                      ) : (
                        <div className="space-y-4">
                          {competenciasSeleccionadas.map((seleccion) => {
                            const competenciaFuente = areaCatalogo.competencias.find(
                              (item) => String(item.id) === seleccion.competencyId,
                            );
                            const perfItems = obtenerItemsDesempenosPrimaria(seleccion.competencyId);
                            const textosSeleccionados = new Set(
                              seleccion.performances.map((item) => item.text),
                            );
                            const selectedPerfKeys = perfItems
                              .filter((item) => textosSeleccionados.has(item.text))
                              .map((item) => item.key);
                            return (
                              <div key={seleccion.competencyId} className="space-y-3 border-b border-[#EEF1F6] pb-3.5 last:border-b-0 last:pb-0">
                                <p className="text-xs font-bold text-[#101D49]">{seleccion.competencyName}</p>
                                <div className="space-y-1.5">
                                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades</p>
                                  {(competenciaFuente ? obtenerCapacidades(competenciaFuente) : []).map((capacidad) => (
                                    <label key={capacidad} className="flex items-start gap-2 text-[11px] text-[#475569] cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={seleccion.capacities.includes(capacidad)}
                                        disabled={isGenerating}
                                        onChange={() => alternarCapacidad(seleccion.competencyId, capacidad)}
                                        className="mt-0.5 h-3.5 w-3.5 accent-[#2457E8]"
                                      />
                                      <span>{capacidad}</span>
                                    </label>
                                  ))}
                                </div>
                                <div className="border-t border-[#EEF1F6] pt-2.5">
                                  <ListaDesempenosSeleccionables
                                    items={perfItems}
                                    selectedKeys={selectedPerfKeys}
                                    onToggle={(item) =>
                                      alternarDesempeno(seleccion.competencyId, {
                                        text: item.text,
                                        pdfPage: item.pdfPage ?? 0,
                                        sharedBySource: Boolean(item.sharedBySource),
                                      })
                                    }
                                    onSelectAll={() =>
                                      seleccionarTodosPrimariaDesempenos(seleccion.competencyId)
                                    }
                                    onClearAll={() =>
                                      deseleccionarTodosPrimariaDesempenos(seleccion.competencyId)
                                    }
                                    disabled={isGenerating}
                                    tituloSeccion={`Desempeños · ${gradoCanonico}`}
                                    mostrarCompetencia={false}
                                    emptyMessage={`La fuente no ofrece un desempeño individualizado recuperable para ${gradoCanonico}.`}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 text-[10.5px]">
                  <span className={seleccionValida ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    {seleccionValida ? 'Selección curricular lista' : 'Selecciona al menos una competencia y sus capacidades'}
                  </span>
                </div>
              </section>
              </>}
                </>
              )}
            </div>
          )}

          {/* PASO 3: INFORMACIÓN INSTITUCIONAL */}
          {pasoActivo === 3 && (
            <div key={`step-3-${nivel}-${tipoActual}`} className="space-y-4 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2">
                <p className="text-xs font-semibold text-[#101D49]">
                  Paso 3: Información institucional
                </p>
                <AccionesSeccionEjemplo
                  key={`acciones-cfg-paso-3-${nivel}-${tipoActual}`}
                  etiquetaSeccion="Paso 3: Información institucional"
                  disabled={isGenerating || cambiandoNivel}
                  tieneContenido={tieneContenidoPaso(3)}
                  textoCargar="Cargar ejemplo del paso"
                  textoLimpiar="Limpiar paso"
                  textoConfirmar="¿Reemplazar el contenido de este paso?"
                  onCargarEjemplo={() => cargarEjemploPaso(3)}
                  onLimpiarSeccion={() => limpiarPaso(3)}
                />
              </div>

              <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#101D49]">Datos de la institución educativa</h3>
                  <p className="text-[11px] text-[#64748B]">
                    {nivel === 'Inicial'
                      ? 'Institución y docente son obligatorios; DRE, UGEL y dirección son opcionales para Jardín.'
                      : 'Todos los campos institucionales son obligatorios para los encabezados y firmas oficiales.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label htmlFor="cfg-institucion" className="block text-xs font-semibold text-[#101D49] mb-1">
                      {nivel === 'Inicial' ? 'Institución Educativa Inicial (I.E.I.) *' : 'Institución Educativa (I.E.) *'}
                    </label>
                    <input
                      id="cfg-institucion"
                      type="text"
                      disabled={isGenerating}
                      value={institucion}
                      aria-invalid={Boolean(erroresCampos.institucion)}
                      aria-describedby={erroresCampos.institucion ? 'cfg-institucion-error' : undefined}
                      onChange={(e) => { setInstitucion(e.target.value); limpiarErrorCampo('institucion'); }}
                      placeholder={nivel === 'Inicial' ? 'I.E.I. N.° 042 Semillitas de Luz' : 'I.E. N.° 1145 República de Colombia'}
                      className={claseBordeCampo('institucion', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.institucion && <p id="cfg-institucion-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.institucion}</p>}
                  </div>
                  <div>
                    <label htmlFor="cfg-ugel" className="block text-xs font-semibold text-[#101D49] mb-1">{nivel === 'Inicial' ? 'UGEL (opcional)' : 'UGEL *'}</label>
                    <input
                      id="cfg-ugel"
                      type="text"
                      disabled={isGenerating}
                      value={ugel}
                      aria-invalid={Boolean(erroresCampos.ugel)}
                      aria-describedby={erroresCampos.ugel ? 'cfg-ugel-error' : undefined}
                      onChange={(e) => { setUgel(e.target.value); limpiarErrorCampo('ugel'); }}
                      placeholder="UGEL 05 San Juan de Lurigancho"
                      className={claseBordeCampo('ugel', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.ugel && <p id="cfg-ugel-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.ugel}</p>}
                  </div>
                  <div>
                    <label htmlFor="cfg-docente" className="block text-xs font-semibold text-[#101D49] mb-1">
                      Docente Responsable *
                    </label>
                    <input
                      id="cfg-docente"
                      type="text"
                      disabled={isGenerating}
                      value={docente}
                      aria-invalid={Boolean(erroresCampos.docente)}
                      aria-describedby={erroresCampos.docente ? 'cfg-docente-error' : undefined}
                      onChange={(e) => { setDocente(e.target.value); limpiarErrorCampo('docente'); }}
                      placeholder="Lic. María Elena Paredes Rengifo"
                      className={claseBordeCampo('docente', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.docente && <p id="cfg-docente-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.docente}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div>
                    <label htmlFor="cfg-dre" className="block text-xs font-semibold text-[#101D49] mb-1">
                      {nivel === 'Inicial' ? 'DRE (opcional)' : 'DRE (Dirección Regional de Educación) *'}
                    </label>
                    <input
                      id="cfg-dre"
                      type="text"
                      disabled={isGenerating}
                      value={dre}
                      aria-invalid={Boolean(erroresCampos.dre)}
                      aria-describedby={erroresCampos.dre ? 'cfg-dre-error' : undefined}
                      onChange={(e) => { setDre(e.target.value); limpiarErrorCampo('dre'); }}
                      placeholder="DRE Lima Metropolitana"
                      className={claseBordeCampo('dre', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.dre && <p id="cfg-dre-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.dre}</p>}
                  </div>
                  <div>
                    <label htmlFor="cfg-director" className="block text-xs font-semibold text-[#101D49] mb-1">
                      {nivel === 'Inicial' ? 'Director(a) de la I.E.I. (opcional)' : 'Director(a) de la I.E. *'}
                    </label>
                    <input
                      id="cfg-director"
                      type="text"
                      disabled={isGenerating}
                      value={director}
                      aria-invalid={Boolean(erroresCampos.director)}
                      aria-describedby={erroresCampos.director ? 'cfg-director-error' : undefined}
                      onChange={(e) => { setDirector(e.target.value); limpiarErrorCampo('director'); }}
                      placeholder="Dr. Jorge Luis Mendoza Castro"
                      className={claseBordeCampo('director', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.director && <p id="cfg-director-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.director}</p>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PASO 4: CONTEXTO PEDAGÓGICO */}
          {pasoActivo === 4 && (
            <div key={`step-4-${nivel}-${tipoActual}`} className="space-y-3 animate-in fade-in duration-200">
              {/* Barra única de ejemplo y limpieza del paso completo */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                <p className="text-xs text-[#64748B]">
                  <strong className="font-semibold text-[#101D49]">Paso 4: Contexto pedagógico</strong>
                  {' · '}
                  Completa o prueba con un ejemplo solo los campos de este paso.
                </p>
                <AccionesSeccionEjemplo
                  key={`acciones-cfg-paso-4-${nivel}-${tipoActual}`}
                  etiquetaSeccion="Paso 4: Contexto pedagógico"
                  disabled={isGenerating || cambiandoNivel}
                  tieneContenido={tieneContenidoPaso(4)}
                  textoCargar="Cargar ejemplo del paso"
                  textoLimpiar="Limpiar paso"
                  textoConfirmar="¿Reemplazar el contenido de este paso?"
                  onCargarEjemplo={() => cargarEjemploPaso(4)}
                  onLimpiarSeccion={() => limpiarPaso(4)}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {(() => {
                  const estadoDiag = formatearEstadoMinimoCaracteres(diagnostico, MIN_CARACTERES_DIAGNOSTICO);
                  const errorDiagnosticoVisible = evaluarMensajeErrorCampo({
                    campo: 'diagnostico',
                    valor: diagnostico,
                    errorActual: erroresCampos.diagnostico,
                  });
                  const estadoCtx = formatearEstadoMinimoCaracteres(contexto, MIN_CARACTERES_CONTEXTO);
                  const errorContextoVisible = evaluarMensajeErrorCampo({
                    campo: 'contexto',
                    valor: contexto,
                    errorActual: erroresCampos.contexto,
                  });
                  return (
                    <>
                      {/* Diagnóstico de aprendizajes */}
                      <div className="space-y-2.5 rounded-xl border border-[#E5EAF3] bg-white p-3.5 sm:p-4">
                        <div>
                          <label htmlFor="cfg-diagnostico" className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                            {nivel === 'Inicial' ? 'Necesidades de Aprendizaje del Aula *' : 'Diagnóstico de Aprendizajes del Aula *'}
                          </label>
                          <div className="flex flex-wrap items-center justify-between gap-2 mt-0.5">
                            <span className="text-[10px] text-[#64748B]">
                              {nivel === 'Inicial'
                                ? `Observación del grupo (mín. ${MIN_CARACTERES_DIAGNOSTICO} caracteres, sin límite máximo)`
                                : `SIAGIE / Evaluación Diagnóstica (mín. ${MIN_CARACTERES_DIAGNOSTICO} caracteres, sin límite máximo)`}
                            </span>
                            <span
                              className={`text-[10px] font-semibold tabular-nums ${
                                estadoDiag.cumplido
                                  ? 'text-emerald-700'
                                  : errorDiagnosticoVisible
                                    ? 'text-red-600'
                                    : 'text-[#64748B]'
                              }`}
                            >
                              {estadoDiag.texto}
                            </span>
                          </div>
                        </div>
                        <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#EEF1F6] text-[11px] text-[#64748B] flex items-start gap-2">
                          <Lightbulb className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                          <p className="leading-relaxed">
                            <strong className="text-[#101D49] font-semibold">Tip pedagógico CNEB:</strong>{' '}
                            {nivel === 'Inicial'
                              ? 'Describe intereses de juego, ritmos, autonomía y necesidades observadas en el grupo de Jardín.'
                              : 'Describe fortalezas, necesidades de aprendizaje y aspectos que requieren acompañamiento para adaptar los propósitos y retos.'}
                          </p>
                        </div>
                        <textarea
                          id="cfg-diagnostico"
                          rows={5}
                          disabled={isGenerating || cambiandoNivel}
                          value={diagnostico}
                          aria-invalid={Boolean(errorDiagnosticoVisible)}
                          aria-describedby={errorDiagnosticoVisible ? 'cfg-diagnostico-error' : undefined}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDiagnostico(val);
                            setEjemplosCargadosNivel((prev) => ({ ...prev, paso4: undefined }));
                            limpiarErrorCampo('diagnostico', val);
                          }}
                          placeholder={placeholdersNivel.diagnostico}
                          className={claseBordeCampo('diagnostico', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 leading-relaxed shadow-2xs', Boolean(errorDiagnosticoVisible))}
                        />
                        {errorDiagnosticoVisible && (
                          <p id="cfg-diagnostico-error" role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{errorDiagnosticoVisible}</span>
                          </p>
                        )}
                      </div>

                      {/* Contexto escolar y problemática */}
                      <div className="space-y-2.5 rounded-xl border border-[#E5EAF3] bg-white p-3.5 sm:p-4">
                        <div>
                          <label htmlFor="cfg-contexto" className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                            {nivel === 'Inicial' ? 'Contexto del Aula y Familias *' : 'Contexto Escolar y Problemática Local *'}
                          </label>
                          <div className="flex flex-wrap items-center justify-between gap-2 mt-0.5">
                            <span className="text-[10px] text-[#64748B]">
                              Entorno Sociocultural (mín. {MIN_CARACTERES_CONTEXTO} caracteres, sin límite máximo)
                            </span>
                            <span
                              className={`text-[10px] font-semibold tabular-nums ${
                                estadoCtx.cumplido
                                  ? 'text-emerald-700'
                                  : errorContextoVisible
                                    ? 'text-red-600'
                                    : 'text-[#64748B]'
                              }`}
                            >
                              {estadoCtx.texto}
                            </span>
                          </div>
                        </div>
                        <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#EEF1F6] text-[11px] text-[#64748B] flex items-start gap-2">
                          <Lightbulb className="w-4 h-4 text-[#00A9CF] shrink-0 mt-0.5" />
                          <p className="leading-relaxed">
                            <strong className="text-[#101D49] font-semibold">
                              {nivel === 'Inicial' ? 'Para contextualizar la experiencia:' : 'Para la Situación Significativa:'}
                            </strong>{' '}
                            {nivel === 'Inicial'
                              ? 'Indica espacios de juego, materiales disponibles, rutinas del aula y participación de las familias.'
                              : 'Indica vivencias del entorno (ej. cuidado ambiental, reciclaje, convivencia pacífica o fechas cívicas de la comunidad).'}
                          </p>
                        </div>
                        <textarea
                          id="cfg-contexto"
                          rows={5}
                          disabled={isGenerating || cambiandoNivel}
                          value={contexto}
                          aria-invalid={Boolean(errorContextoVisible)}
                          aria-describedby={errorContextoVisible ? 'cfg-contexto-error' : undefined}
                          onChange={(e) => {
                            const val = e.target.value;
                            setContexto(val);
                            setEjemplosCargadosNivel((prev) => ({ ...prev, paso4: undefined }));
                            limpiarErrorCampo('contexto', val);
                          }}
                          placeholder={placeholdersNivel.contexto}
                          className={claseBordeCampo('contexto', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 leading-relaxed shadow-2xs', Boolean(errorContextoVisible))}
                        />
                        {errorContextoVisible && (
                          <p id="cfg-contexto-error" role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{errorContextoVisible}</span>
                          </p>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          </>}
          {/* Footer de Acciones Progresivas */}
          {!isGenerating && <div className="pt-4 border-t border-[#E5EAF3] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {modoHeredado ? (
                <button
                  type="button"
                  disabled={isGenerating || cambiandoNivel}
                  onClick={onCerrar}
                  className="px-4 py-2.5 bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] rounded-lg text-xs font-semibold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <span>Cancelar</span>
                </button>
              ) : (
                <>
                  {pasoActivo > 1 && (
                    <button
                      type="button"
                      disabled={isGenerating || cambiandoNivel}
                      onClick={handlePrev}
                      className="px-4 py-2.5 bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] rounded-lg text-xs font-semibold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Anterior</span>
                    </button>
                  )}

                  {pasoActivo < 4 && (
                    <button
                      type="button"
                      disabled={isGenerating || cambiandoNivel}
                      onClick={handleNext}
                      className="px-4 py-2.5 bg-[#F6F8FC] hover:bg-[#E5EAF3] border border-[#E5EAF3] rounded-lg text-xs font-semibold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <span>Siguiente paso</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              {(modoHeredado || pasoActivo === 4) && <button
                type="submit"
                disabled={isGenerating || cambiandoNivel || bloqueoRetroalimentacionActivo}
                className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-[#2457E8] via-[#101D49] to-[#5935D8] hover:from-[#1b46bf] hover:to-[#4323b5] text-white text-xs sm:text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-nexus-md hover:shadow-nexus-lg cursor-pointer disabled:opacity-50 active:scale-95"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generando...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4 text-[#00A9CF]" />
                    <span>
                      {contextoHeredado
                        ? esUnidadDesdePCA
                          ? `Generar Unidad ${contextoHeredado.unidadNumero}`
                          : `Generar Sesión ${contextoHeredado.sesionNumero ?? 1}`
                        : tipoActual === 'unidad'
                          ? 'Generar Unidad Didáctica'
                          : tipoActual === 'sesion'
                            ? 'Generar Sesión de Aprendizaje'
                            : 'Generar Matriz PCA Anual'}
                    </span>
                  </>
                )}
              </button>}
            </div>
          </div>}
        </form>
      </div>
    </div>
  );
};
