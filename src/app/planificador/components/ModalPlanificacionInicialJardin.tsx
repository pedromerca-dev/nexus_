'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  Check,
  Eraser,
  FileText,
  Lightbulb,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { NexusLogo } from './NexusLogo';
import {
  getInicialCatalog,
  getInicialPerformanceAbsences,
  getInicialPerformancesByAge,
  getInicialTransversalCompetencies,
  type InicialAgeCycleII,
} from '../../../lib/catalogs/inicial/catalog.adapter';
import type {
  JardinPlanningInputV1,
  TipoDocumentoJardin,
} from '../../../lib/contracts/inicial/jardin-planning.types';
import {
  MAPA_CAMPO_A_PASO,
  MIN_CARACTERES_CONTEXTO,
  MIN_CARACTERES_DIAGNOSTICO,
  MIN_CARACTERES_PERIODO,
  type SnapshotValidacionPCA,
  evaluarMensajeErrorCampo,
  formatearEstadoMinimoCaracteres,
  mapearErroresBackendACampos,
  obtenerMensajeContexto,
  obtenerMensajeDiagnostico,
  obtenerMensajePeriodo,
} from '../../../lib/curriculum/validacion-campos-pca';
import {
  alternarId,
  convertirDesempenosInicialCicloII,
  deduplicarIds,
  filtrarDesempenosSeleccionados,
  type ItemDesempenoSeleccionable,
} from '../../../lib/curriculum/desempenos-seleccion';
import { ListaDesempenosSeleccionables } from './ListaDesempenosSeleccionables';

export interface ModalPlanificacionInicialJardinProps {
  abierto: boolean;
  onCerrar: () => void;
  tipoInicial?: TipoDocumentoJardin;
  isGenerating: boolean;
  onGenerar: (payload: JardinPlanningInputV1) => Promise<void> | void;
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

const EDADES_CICLO_II: InicialAgeCycleII[] = ['3 años', '4 años', '5 años'];
const PASOS = [
  { num: 1 as const, label: 'Configuración', sub: 'Tipo, edad y área' },
  { num: 2 as const, label: 'CNEB Inicial', sub: 'Competencias y edad' },
  { num: 3 as const, label: 'Institución', sub: 'Datos de la I.E.I.' },
  { num: 4 as const, label: 'Contexto', sub: 'Aula y necesidades' },
];

const INPUT_CLASS =
  'w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all';

export const ModalPlanificacionInicialJardin: React.FC<ModalPlanificacionInicialJardinProps> = ({
  abierto,
  onCerrar,
  tipoInicial = 'PCA',
  isGenerating,
  onGenerar,
  errorBackend = null,
  onLimpiarErrorBackend,
  onLimpiarErrorCampoBackend,
}) => {
  const catalog = useMemo(() => getInicialCatalog('II'), []);
  const transversales = useMemo(() => getInicialTransversalCompetencies(), []);

  const [paso, setPaso] = useState<1 | 2 | 3 | 4>(1);
  const [tipoDocumento, setTipoDocumento] = useState<TipoDocumentoJardin>(tipoInicial);
  const [edad, setEdad] = useState<InicialAgeCycleII>('4 años');
  const [areaId, setAreaId] = useState<string>(catalog.areas[0]?.id || 'PERSONAL_SOCIAL_II');
  const [periodo, setPeriodo] = useState<string>('');
  const [selectedCompIds, setSelectedCompIds] = useState<string[]>([]);
  const [capsByComp, setCapsByComp] = useState<Record<string, string[]>>({});
  const [perfsByComp, setPerfsByComp] = useState<Record<string, string[]>>({});
  const [selectedTransIds, setSelectedTransIds] = useState<string[]>([]);

  const [institucion, setInstitucion] = useState('');
  const [dre, setDre] = useState('');
  const [ugel, setUgel] = useState('');
  const [docente, setDocente] = useState('');
  const [director, setDirector] = useState('');

  const [contexto, setContexto] = useState('');
  const [necesidades, setNecesidades] = useState('');
  const [detalles, setDetalles] = useState({
    titulo: '',
    duracion: '',
    situacionSignificativa: '',
    proposito: '',
    producto: '',
    evidencia: '',
    instrumento: '',
    recursos: '',
  });
  const [erroresCampos, setErroresCampos] = useState<Record<string, string>>({});
  const [errorGeneralModal, setErrorGeneralModal] = useState<string | null>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingFocusIdRef = useRef<string | null>(null);
  const valoresLiveRef = useRef<SnapshotValidacionPCA>({
    diagnostico: necesidades,
    contexto,
    periodo,
  });
  valoresLiveRef.current = { diagnostico: necesidades, contexto, periodo };
  const ultimoErrorProcesadoRef = useRef<string | null>(null);

  const resetScrollPaso = useCallback(() => {
    contentScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const enfocarCampo = useCallback((elementId?: string) => {
    if (!elementId) return;
    pendingFocusIdRef.current = elementId;
    const intentarEnfocar = () => {
      const el = document.getElementById(elementId);
      if (!el || (contentScrollRef.current && !contentScrollRef.current.contains(el))) return false;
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
      setTimeout(() => {
        intentarEnfocar();
        pendingFocusIdRef.current = null;
      }, 60);
    });
  }, []);

  useEffect(() => {
    if (!abierto) return;
    // Cada apertura de creación inicia una configuración limpia.
    setTipoDocumento(tipoInicial);
    setPaso(1);
    setEdad('4 años');
    setAreaId(catalog.areas[0]?.id || 'PERSONAL_SOCIAL_II');
    setPeriodo('');
    setSelectedCompIds([]);
    setCapsByComp({});
    setPerfsByComp({});
    setSelectedTransIds([]);
    setInstitucion('');
    setDre('');
    setUgel('');
    setDocente('');
    setDirector('');
    setContexto('');
    setNecesidades('');
    setDetalles({
      titulo: '',
      duracion: '',
      situacionSignificativa: '',
      proposito: '',
      producto: '',
      evidencia: '',
      instrumento: '',
      recursos: '',
    });
    setErroresCampos({});
    pendingFocusIdRef.current = null;
  }, [abierto, tipoInicial, catalog.areas]);

  useLayoutEffect(() => {
    if (!abierto) return;
    if (pendingFocusIdRef.current) return;
    resetScrollPaso();
  }, [abierto, paso, isGenerating, resetScrollPaso]);

  useEffect(() => {
    if (!abierto || !errorBackend) {
      ultimoErrorProcesadoRef.current = null;
      setErrorGeneralModal(null);
      return;
    }
    const claveError =
      errorBackend.requestId !== undefined || errorBackend.timestamp !== undefined
        ? `${errorBackend.requestId ?? ''}:${errorBackend.timestamp ?? ''}`
        : JSON.stringify(errorBackend);
    if (ultimoErrorProcesadoRef.current === claveError) return;
    ultimoErrorProcesadoRef.current = claveError;

    const { campos, mensajeGeneral } = mapearErroresBackendACampos({
      error: errorBackend.mensaje,
      detalles: errorBackend.detalles,
      erroresCampos: errorBackend.erroresCampos,
      valoresActuales: valoresLiveRef.current,
      valoresEnviados: errorBackend.valoresEnviados,
    });
    const mapeados: Record<string, string> = {};
    for (const [k, v] of Object.entries(campos)) {
      mapeados[k === 'diagnostico' ? 'necesidades' : k] = v;
    }
    const claves = Object.keys(mapeados);
    if (claves.length > 0) {
      setErroresCampos((prev) => ({ ...prev, ...mapeados }));
      const primer = claves[0];
      const pasoObjetivo = MAPA_CAMPO_A_PASO[primer === 'necesidades' ? 'diagnostico' : primer];
      if (pasoObjetivo) setPaso(pasoObjetivo);
      const idObjetivo =
        primer === 'necesidades'
          ? 'jar-necesidades'
          : primer === 'contexto'
            ? 'jar-contexto'
            : primer === 'periodo'
              ? 'jar-periodo'
              : undefined;
      if (idObjetivo) enfocarCampo(idObjetivo);
    }
    const mensajeFinal =
      claves.length > 0
        ? mensajeGeneral
        : mensajeGeneral ||
          'No se pudo completar la validación o generación del documento. Revisa los datos e inténtalo nuevamente.';
    setErrorGeneralModal(mensajeFinal);
    if (!claves.length && mensajeFinal && contentScrollRef.current) {
      contentScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [abierto, errorBackend, enfocarCampo]);

  useEffect(() => {
    const pares: Array<[string, string]> = [
      ['necesidades', necesidades],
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
      onLimpiarErrorCampoBackend?.(campo === 'necesidades' ? 'diagnostico' : campo);
    }
  }, [necesidades, contexto, periodo, erroresCampos, onLimpiarErrorCampoBackend]);

  const areaActual = useMemo(
    () => catalog.areas.find((a) => a.id === areaId) || catalog.areas[0],
    [catalog.areas, areaId]
  );

  const competenciasDelArea = useMemo(
    () => catalog.competencies.filter((c) => c.areaId === areaActual?.id),
    [catalog.competencies, areaActual]
  );

  useEffect(() => {
    setSelectedCompIds([]);
    setCapsByComp({});
    setPerfsByComp({});
  }, [areaId, edad]);

  if (!abierto) return null;

  const obtenerItemsDesempenos = (compId: string) => {
    const comp = competenciasDelArea.find((c) => c.id === compId);
    if (!comp) return [];
    return convertirDesempenosInicialCicloII(
      getInicialPerformancesByAge(comp.id, edad),
      { competencyId: comp.id, competencyName: comp.name, age: edad }
    );
  };

  const toggleCompetencia = (compId: string) => {
    const comp = competenciasDelArea.find((c) => c.id === compId);
    if (!comp) return;
    setSelectedCompIds((prev) => {
      if (prev.includes(compId)) {
        setCapsByComp((curr) => {
          const next = { ...curr };
          delete next[compId];
          return next;
        });
        setPerfsByComp((curr) => {
          const next = { ...curr };
          delete next[compId];
          return next;
        });
        return prev.filter((id) => id !== compId);
      }
      setCapsByComp((curr) => ({
        ...curr,
        [compId]: comp.capacities.map((cap) => cap.name),
      }));
      const items = obtenerItemsDesempenos(compId);
      setPerfsByComp((curr) => ({
        ...curr,
        [compId]: deduplicarIds(items.map((item) => item.key)),
      }));
      return [...prev, compId];
    });
  };

  const toggleDesempeno = (compId: string, item: ItemDesempenoSeleccionable) => {
    limpiarErrorCampo('competencias');
    setPerfsByComp((curr) => ({
      ...curr,
      [compId]: alternarId(curr[compId] || [], item.key),
    }));
  };

  const seleccionarTodosDesempenos = (compId: string) => {
    limpiarErrorCampo('competencias');
    const items = obtenerItemsDesempenos(compId);
    setPerfsByComp((curr) => ({
      ...curr,
      [compId]: deduplicarIds(items.map((item) => item.key)),
    }));
  };

  const deseleccionarTodosDesempenos = (compId: string) => {
    setPerfsByComp((curr) => ({
      ...curr,
      [compId]: [],
    }));
  };

  const toggleCapacidad = (compId: string, capName: string) => {
    setCapsByComp((curr) => {
      const actual = curr[compId] || [];
      return {
        ...curr,
        [compId]: actual.includes(capName)
          ? actual.filter((n) => n !== capName)
          : [...actual, capName],
      };
    });
  };

  const toggleTransversal = (id: string) => {
    setSelectedTransIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const CAMPOS_POR_PASO: Record<1 | 2 | 3 | 4, string[]> = {
    1: ['area', 'periodo'],
    2: ['competencias'],
    3: ['institucion', 'docente'],
    4: ['contexto', 'necesidades'],
  };

  const limpiarErrorCampo = (campo: string, valorActual?: string) => {
    const errorPrevio = erroresCampos[campo];
    if (valorActual !== undefined && errorPrevio) {
      const sigueVigente = evaluarMensajeErrorCampo({
        campo,
        valor: valorActual,
        errorActual: errorPrevio,
      });
      if (sigueVigente) return;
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
    onLimpiarErrorCampoBackend?.(campo === 'necesidades' ? 'diagnostico' : campo);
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
      onLimpiarErrorCampoBackend?.(campo === 'necesidades' ? 'diagnostico' : campo);
    }
  };

  const cargarEjemplo = () => {
    const areaNombre = areaActual?.name || 'Personal Social';
    if (paso === 1) {
      if (!areaId && catalog.areas[0]?.id) {
        setAreaId(catalog.areas[0].id);
      }
      if (!edad) {
        setEdad('4 años');
      }
      setPeriodo(
        tipoDocumento === 'PCA'
          ? 'Año lectivo 2026: tres trimestres organizados por experiencias lúdicas.'
          : 'Año lectivo 2026 — II trimestre'
      );
    } else if (paso === 2) {
      const first = competenciasDelArea[0];
      if (first) {
        setSelectedCompIds([first.id]);
        setCapsByComp({ [first.id]: first.capacities.map((c) => c.name) });
        const items = obtenerItemsDesempenos(first.id);
        setPerfsByComp({ [first.id]: deduplicarIds(items.map((item) => item.key)) });
      }
    } else if (paso === 3) {
      setInstitucion('I.E.I. N.° 042 Semillitas de Luz');
      setDre('DRE Lima Metropolitana');
      setUgel('UGEL 05 San Juan de Lurigancho');
      setDocente('Lic. María Elena Paredes Rengifo');
      setDirector('Dr. Jorge Luis Mendoza Castro');
    } else {
      setContexto(
        `La I.E.I. atiende a familias del barrio que participan en actividades comunitarias. El aula de ${edad} cuenta con sectores de juego, biblioteca infantil y acceso al patio verde, lo que permite diseñar experiencias de ${areaNombre} articuladas con el juego libre y el acompañamiento cercano de las familias.`
      );
      setNecesidades(
        `En el aula de ${edad} (área ${areaNombre}) se observa gran interés por la exploración libre y el trabajo con materiales concretos. Se requiere fortalecer la expresión oral, los turnos al conversar, la autonomía en las rutinas diarias y la convivencia respetuosa durante el juego.`
      );
      setDetalles((prev) => ({
        ...prev,
        titulo:
          tipoDocumento === 'PCA'
            ? `Planificación Anual — ${areaNombre} (${edad})`
            : tipoDocumento === 'UNIDAD'
              ? `Exploramos y cuidamos nuestro jardín (${edad})`
              : `Exploramos hojas y semillas (${edad})`,
        duracion: tipoDocumento === 'PCA' ? 'Año lectivo' : tipoDocumento === 'UNIDAD' ? '3 semanas' : '45 minutos',
        situacionSignificativa: `Durante el juego en el patio, los niños y niñas de ${edad} descubren hojas y semillas de distintas formas y colores en experiencias vinculadas a ${areaNombre}.`,
        proposito: `Promover la exploración y expresión de los niños y niñas de ${edad} en ${areaNombre}, respetando sus ritmos.`,
        producto: tipoDocumento === 'UNIDAD' ? 'Galería de exploraciones y dibujos.' : '',
        evidencia: 'Registro de observaciones y producciones de los niños.',
        instrumento: 'Cuaderno de campo',
        recursos: 'Hojas, semillas, cestas, lupas plásticas y crayolas gruesas.',
      }));
    }
    limpiarErroresCampos(CAMPOS_POR_PASO[paso]);
  };

  const limpiarCampos = () => {
    if (paso === 1) {
      setEdad('4 años');
      setAreaId(catalog.areas[0]?.id || 'PERSONAL_SOCIAL_II');
      setPeriodo('');
    } else if (paso === 2) {
      setSelectedCompIds([]);
      setCapsByComp({});
      setPerfsByComp({});
      setSelectedTransIds([]);
    } else if (paso === 3) {
      setInstitucion('');
      setDre('');
      setUgel('');
      setDocente('');
      setDirector('');
    } else {
      setContexto('');
      setNecesidades('');
      setDetalles({
        titulo: '',
        duracion: '',
        situacionSignificativa: '',
        proposito: '',
        producto: '',
        evidencia: '',
        instrumento: '',
        recursos: '',
      });
    }
    limpiarErroresCampos(CAMPOS_POR_PASO[paso]);
  };

  const inputErrorCls = (campo: string, tieneErrorOverride?: boolean) =>
    (tieneErrorOverride ?? Boolean(erroresCampos[campo]))
      ? `${INPUT_CLASS} border-red-500 ring-1 ring-red-500/30 focus:border-red-500 focus:ring-red-500/20`
      : INPUT_CLASS;

  const validarPaso = (p: 1 | 2 | 3 | 4): { mapa: Record<string, string>; primerCampoId?: string } => {
    const mapa: Record<string, string> = {};
    let primerCampoId: string | undefined;
    const registrar = (campo: string, id: string, mensaje: string) => {
      if (!mapa[campo]) mapa[campo] = mensaje;
      if (!primerCampoId) primerCampoId = id;
    };

    if (p === 1) {
      if (!areaActual) {
        registrar('area', 'jar-area', 'Selecciona un área curricular de Ciclo II.');
      }
      if (periodo.trim().length < MIN_CARACTERES_PERIODO) {
        registrar('periodo', 'jar-periodo', obtenerMensajePeriodo(MIN_CARACTERES_PERIODO));
      }
    }
    if (p === 2) {
      if (selectedCompIds.length === 0) {
        registrar('competencias', 'jar-competencias', 'Selecciona al menos una competencia del área para continuar.');
      } else {
        for (const id of selectedCompIds) {
          if ((capsByComp[id] || []).length === 0) {
            const c = competenciasDelArea.find((x) => x.id === id);
            registrar('competencias', 'jar-competencias', `Selecciona al menos una capacidad para "${c?.name || id}".`);
            break;
          }
        }
      }
    }
    if (p === 3) {
      if (!institucion.trim()) {
        registrar('institucion', 'jar-institucion', 'Indica el nombre de la I.E.I.');
      }
      if (!docente.trim()) {
        registrar('docente', 'jar-docente', 'Indica el nombre de la docente responsable.');
      }
    }
    if (p === 4) {
      if (contexto.trim().length < MIN_CARACTERES_CONTEXTO) {
        registrar('contexto', 'jar-contexto', obtenerMensajeContexto('Inicial', MIN_CARACTERES_CONTEXTO));
      }
      if (necesidades.trim().length < MIN_CARACTERES_DIAGNOSTICO) {
        registrar('necesidades', 'jar-necesidades', obtenerMensajeDiagnostico('Inicial', MIN_CARACTERES_DIAGNOSTICO));
      }
    }
    return { mapa, primerCampoId };
  };

  const handleNext = () => {
    const res = validarPaso(paso);
    if (Object.keys(res.mapa).length > 0) {
      setErroresCampos(res.mapa);
      enfocarCampo(res.primerCampoId);
      return;
    }
    setErroresCampos({});
    setPaso((prev) => Math.min(4, prev + 1) as 1 | 2 | 3 | 4);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const p of [1, 2, 3, 4] as const) {
      const res = validarPaso(p);
      if (Object.keys(res.mapa).length > 0) {
        if (paso !== p) setPaso(p);
        setErroresCampos(res.mapa);
        enfocarCampo(res.primerCampoId);
        return;
      }
    }
    if (!areaActual) {
      setPaso(1);
      setErroresCampos({ area: 'Selecciona un área curricular de Ciclo II.' });
      enfocarCampo('jar-area');
      return;
    }
    setErroresCampos({});
    setErrorGeneralModal(null);
    ultimoErrorProcesadoRef.current = null;
    onLimpiarErrorBackend?.();

    const payload: JardinPlanningInputV1 = {
      tipoDocumento,
      nivel: 'Inicial',
      ciclo: 'II',
      servicio: 'Jardín',
      edad,
      areaId: areaActual.id,
      area: areaActual.name,
      periodo: periodo.trim(),
      contexto: contexto.trim(),
      necesidadesAprendizaje: necesidades.trim(),
      institucion: institucion.trim(),
      dre: dre.trim() || 'DRE correspondiente',
      ugel: ugel.trim() || 'UGEL correspondiente',
      docente: docente.trim(),
      director: director.trim() || 'Dirección de la I.E.I.',
      detallesDocumento: detalles,
      seleccionCurricularInicial: {
        catalogId: 'CNEB-INICIAL',
        catalogVersion: catalog.version,
        catalogStatus: catalog.status,
        cycle: 'II',
        service: 'Jardín',
        age: edad,
        areaId: areaActual.id,
        areaName: areaActual.name,
        competencies: selectedCompIds.map((compId) => {
          const comp = competenciasDelArea.find((c) => c.id === compId)!;
          const rawPerfs = getInicialPerformancesByAge(comp.id, edad);
          const items = convertirDesempenosInicialCicloII(rawPerfs, {
            competencyId: comp.id,
            competencyName: comp.name,
            age: edad,
          });
          const keysSeleccionadas = perfsByComp[compId];
          const perfsFiltrados = Array.isArray(keysSeleccionadas)
            ? filtrarDesempenosSeleccionados(items, keysSeleccionadas)
            : items;
          const abs = getInicialPerformanceAbsences(comp.id, edad);
          return {
            catalogId: 'CNEB-INICIAL',
            catalogVersion: catalog.version,
            cycle: 'II',
            areaId: areaActual.id,
            competencyId: comp.id,
            competencyName: comp.name,
            age: edad,
            capacities: capsByComp[compId] || comp.capacities.map((c) => c.name),
            standardText: comp.standard?.text ?? null,
            performances: perfsFiltrados.map((p) => ({
              text: p.text,
              ...(p.example ? { example: p.example } : {}),
              ...(p.printedPage ? { printedPage: p.printedPage } : {}),
              ...(p.pdfPage !== null && p.pdfPage !== undefined ? { pdfPage: p.pdfPage } : {}),
            })),
            ...(rawPerfs.length === 0 && abs[0]?.note ? { sourceAbsenceNote: abs[0].note } : {}),
          };
        }),
        transversalCompetencyIds: selectedTransIds,
      },
    };

    await onGenerar(payload);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs overflow-hidden animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating) onCerrar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-modal-jardin"
        className="bg-white rounded-2xl border border-[#E5EAF3] shadow-xl w-full max-w-6xl h-[min(94dvh,900px)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera unificada NEXUS */}
        <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#E5EAF3] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 shrink-0 hidden sm:block">
              <NexusLogo size="sm" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7654E8]">
                <Sparkles className="w-3.5 h-3.5 text-[#7654E8]" />
                <span>Jardín · Educación Inicial · Ciclo II</span>
              </span>
              <h2
                id="titulo-modal-jardin"
                className="text-base sm:text-lg font-extrabold text-[#101D49] font-display mt-0.5"
              >
                {tipoDocumento === 'PCA' ? 'Planificación anual' : tipoDocumento === 'UNIDAD' ? 'Unidad didáctica' : 'Sesión de aprendizaje'} · Jardín
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={onCerrar}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#101D49] hover:bg-[#F6F8FC] cursor-pointer disabled:opacity-40 shrink-0"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de pasos */}
        <div className="bg-white border-b border-[#E5EAF3] shrink-0">
          <div className="px-3 sm:px-6 py-2 grid grid-cols-4 gap-1 sm:gap-2">
            {PASOS.map((item) => {
              const activo = !isGenerating && paso === item.num;
              const completado = isGenerating || paso > item.num;
              const puedeIr = !isGenerating && item.num <= paso;
              return (
                <button
                  key={item.num}
                  type="button"
                  disabled={!puedeIr}
                  onClick={() => {
                    if (!puedeIr) return;
                    setErroresCampos({});
                    setPaso(item.num);
                  }}
                  className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    activo
                      ? 'bg-[#2457E8]/8 text-[#101D49]'
                      : completado
                        ? 'text-[#101D49] hover:bg-[#F8FAFD] cursor-pointer'
                        : 'text-[#94A3B8] cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      completado
                        ? 'bg-[#2457E8] text-white'
                        : activo
                          ? 'border-2 border-[#2457E8] text-[#2457E8]'
                          : 'border border-[#CBD5E1] text-[#94A3B8]'
                    }`}
                  >
                    {completado ? <Check className="h-3.5 w-3.5" /> : item.num}
                  </span>
                  <span className="min-w-0 hidden sm:block">
                    <span className="block text-xs font-bold truncate">{item.label}</span>
                    <span className="block text-[10px] text-[#64748B] truncate">{item.sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="h-0.5 bg-[#EEF2F8]">
            <div
              className="h-full bg-[#2457E8] transition-all duration-300"
              style={{ width: `${(paso / 4) * 100}%` }}
            />
          </div>
        </div>

        {/* Cuerpo */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div ref={contentScrollRef} className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
            {isGenerating ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
                <Loader2 className="h-10 w-10 animate-spin text-[#2457E8]" />
                <div>
                  <h3 className="text-base font-bold text-[#101D49]">
                    Elaborando {tipoDocumento} de Jardín ({edad})…
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B] max-w-md">
                    Alineando propósitos, juego libre, exploración e instrumentos de observación con el currículo de Educación Inicial.
                  </p>
                </div>
              </div>
            ) : (
              <>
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
                {Object.keys(erroresCampos).length > 0 && (
                  <div className="rounded-xl border border-red-200 bg-red-50/80 p-3 text-xs text-red-800 space-y-1">
                    {Object.entries(erroresCampos).map(([campo, err]) => (
                      <p key={campo} className="flex items-start gap-1.5">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{err}</span>
                      </p>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={cargarEjemplo}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2457E8]/25 bg-[#2457E8]/5 px-3 py-1.5 text-xs font-semibold text-[#2457E8] hover:bg-[#2457E8]/10 cursor-pointer"
                  >
                    <Lightbulb className="h-3.5 w-3.5" /> Cargar ejemplo del paso
                  </button>
                  <button
                    type="button"
                    onClick={limpiarCampos}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF3] bg-white px-3 py-1.5 text-xs font-semibold text-[#64748B] hover:bg-[#F6F8FC] cursor-pointer"
                  >
                    <Eraser className="h-3.5 w-3.5" /> Limpiar campos
                  </button>
                </div>

                {paso === 1 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-[#101D49] mb-1.5">
                          Edad del grupo (Ciclo II)
                        </label>
                        <select
                          value={edad}
                          onChange={(e) => setEdad(e.target.value as InicialAgeCycleII)}
                          className={INPUT_CLASS}
                        >
                          {EDADES_CICLO_II.map((ed) => (
                            <option key={ed} value={ed}>
                              {ed}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                          <BookOpen className="h-3.5 w-3.5 text-[#2457E8]" />
                          <span>Área curricular</span>
                        </label>
                        <select
                          id="jar-area"
                          value={areaId}
                          onChange={(e) => {
                            setAreaId(e.target.value);
                            limpiarErrorCampo('area');
                          }}
                          aria-invalid={Boolean(erroresCampos.area)}
                          aria-describedby={erroresCampos.area ? 'jar-area-error' : undefined}
                          className={inputErrorCls('area')}
                        >
                          {catalog.areas.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                        {erroresCampos.area && (
                          <p id="jar-area-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600 flex items-start gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{erroresCampos.area}</span>
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#2457E8]" />
                          <span>Periodo de planificación *</span>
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
                                id="jar-periodo"
                                type="text"
                                value={periodo}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setPeriodo(val);
                                  limpiarErrorCampo('periodo', val);
                                }}
                                aria-invalid={Boolean(errorPeriodoVisible)}
                                aria-describedby={errorPeriodoVisible ? 'jar-periodo-error' : undefined}
                                placeholder="Ej. Año Lectivo 2026 — II Bimestre"
                                className={inputErrorCls('periodo', Boolean(errorPeriodoVisible))}
                              />
                              {errorPeriodoVisible && (
                                <p id="jar-periodo-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600 flex items-start gap-1">
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                  <span>{errorPeriodoVisible}</span>
                                </p>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                )}

                {paso === 2 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                      <div
                        id="jar-competencias"
                        tabIndex={-1}
                        className={`rounded-xl border bg-white p-3.5 space-y-2 focus:outline-none ${
                          erroresCampos.competencias
                            ? 'border-red-500 ring-1 ring-red-500/30'
                            : 'border-[#E5EAF3]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                            Competencias — {areaActual?.name} (Ciclo II)
                          </h3>
                          <span className="text-[10px] font-semibold text-[#2457E8]">
                            {selectedCompIds.length} / {competenciasDelArea.length}
                          </span>
                        </div>
                        {erroresCampos.competencias && (
                          <p role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1.5">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{erroresCampos.competencias}</span>
                          </p>
                        )}
                        <div className="space-y-1.5">
                          {competenciasDelArea.map((comp) => {
                            const checked = selectedCompIds.includes(comp.id);
                            return (
                              <label
                                key={comp.id}
                                className={`flex items-start gap-2.5 rounded-lg p-2.5 cursor-pointer transition ${
                                  checked ? 'bg-[#2457E8]/6' : 'hover:bg-[#F8FAFC]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    toggleCompetencia(comp.id);
                                    limpiarErrorCampo('competencias');
                                  }}
                                  className="mt-0.5 h-4 w-4 accent-[#2457E8]"
                                />
                                <span className="min-w-0 text-xs font-medium text-[#101D49]">
                                  {comp.name}
                                </span>
                              </label>
                            );
                          })}
                        </div>

                        <div className="border-t border-[#E5EAF3] pt-3 mt-3 space-y-1.5">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                            Competencias transversales (opcional)
                          </p>
                          {transversales.map((t) => {
                            const checked = selectedTransIds.includes(t.id);
                            return (
                              <label
                                key={t.id}
                                className="flex items-start gap-2 rounded-lg p-2 text-xs hover:bg-[#F8FAFC] cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleTransversal(t.id)}
                                  className="mt-0.5 h-3.5 w-3.5 accent-[#7654E8]"
                                />
                                <span className="text-[#334155]">
                                  {t.name}
                                  {!t.standard?.text && (
                                    <span className="ml-1 text-[10px] text-amber-700">
                                      (estándar y desempeños aún no disponibles)
                                    </span>
                                  )}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-3">
                        <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                          Capacidades, estándar y desempeños ({edad})
                        </h3>
                        {selectedCompIds.length === 0 ? (
                          <p className="rounded-lg bg-[#F8FAFD] p-5 text-center text-xs text-[#64748B]">
                            Selecciona una competencia para ver sus capacidades, estándar del Ciclo II y desempeños de {edad}.
                          </p>
                        ) : (
                          selectedCompIds.map((compId) => {
                            const comp = competenciasDelArea.find((c) => c.id === compId)!;
                            const rawPerfs = getInicialPerformancesByAge(comp.id, edad);
                            const perfItems = convertirDesempenosInicialCicloII(rawPerfs, {
                              competencyId: comp.id,
                              competencyName: comp.name,
                              age: edad,
                            });
                            const selectedPerfKeys = perfsByComp[compId] || [];
                            const abs = getInicialPerformanceAbsences(comp.id, edad);
                            const selectedCaps = capsByComp[compId] || [];
                            return (
                              <div key={comp.id} className="space-y-3 border-b last:border-b-0 border-[#EEF2F8] pb-3.5 last:pb-0">
                                <p className="text-xs font-bold text-[#101D49]">{comp.name}</p>
                                <div className="space-y-1.5">
                                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades</p>
                                  {comp.capacities.map((cap) => (
                                    <label key={cap.id} className="flex items-start gap-2 text-[11px] text-[#475569] cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={selectedCaps.includes(cap.name)}
                                        onChange={() => {
                                          toggleCapacidad(comp.id, cap.name);
                                          limpiarErrorCampo('competencias');
                                        }}
                                        className="mt-0.5 h-3.5 w-3.5 accent-[#2457E8]"
                                      />
                                      <span>{cap.name}</span>
                                    </label>
                                  ))}
                                </div>
                                <div className="rounded-lg bg-[#F8FAFD] border border-[#E5EAF3] p-2.5 text-[11px] text-[#334155]">
                                  <span className="block font-bold text-[#101D49] mb-0.5">
                                    Estándar · Ciclo II
                                  </span>
                                  <p className="leading-relaxed">
                                    {comp.standard?.text || 'No disponible en el extracto local.'}
                                  </p>
                                </div>
                                <div className="border-t border-[#EEF2F8] pt-2.5">
                                  <ListaDesempenosSeleccionables
                                    items={perfItems}
                                    selectedKeys={selectedPerfKeys}
                                    onToggle={(item) => toggleDesempeno(comp.id, item)}
                                    onSelectAll={() => seleccionarTodosDesempenos(comp.id)}
                                    onClearAll={() => deseleccionarTodosDesempenos(comp.id)}
                                    disabled={isGenerating}
                                    tituloSeccion={`Desempeños · ${edad}`}
                                    mostrarCompetencia={false}
                                    emptyMessage={
                                      abs[0]?.note ||
                                      `No hay desempeños registrados en la fuente para ${edad}. No se inventará texto oficial.`
                                    }
                                  />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {paso === 3 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <label className="text-xs font-bold text-[#101D49] space-y-1">
                        <span>Institución / I.E.I. *</span>
                        <input
                          id="jar-institucion"
                          value={institucion}
                          onChange={(e) => {
                            setInstitucion(e.target.value);
                            limpiarErrorCampo('institucion');
                          }}
                          aria-invalid={Boolean(erroresCampos.institucion)}
                          aria-describedby={erroresCampos.institucion ? 'jar-institucion-error' : undefined}
                          className={inputErrorCls('institucion')}
                        />
                        {erroresCampos.institucion && (
                          <p id="jar-institucion-error" role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{erroresCampos.institucion}</span>
                          </p>
                        )}
                      </label>
                      <label className="text-xs font-bold text-[#101D49] space-y-1">
                        <span>DRE</span>
                        <input value={dre} onChange={(e) => setDre(e.target.value)} className={INPUT_CLASS} />
                      </label>
                      <label className="text-xs font-bold text-[#101D49] space-y-1">
                        <span>UGEL</span>
                        <input value={ugel} onChange={(e) => setUgel(e.target.value)} className={INPUT_CLASS} />
                      </label>
                      <label className="text-xs font-bold text-[#101D49] space-y-1">
                        <span>Docente responsable *</span>
                        <input
                          id="jar-docente"
                          value={docente}
                          onChange={(e) => {
                            setDocente(e.target.value);
                            limpiarErrorCampo('docente');
                          }}
                          aria-invalid={Boolean(erroresCampos.docente)}
                          aria-describedby={erroresCampos.docente ? 'jar-docente-error' : undefined}
                          className={inputErrorCls('docente')}
                        />
                        {erroresCampos.docente && (
                          <p id="jar-docente-error" role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{erroresCampos.docente}</span>
                          </p>
                        )}
                      </label>
                      <label className="text-xs font-bold text-[#101D49] space-y-1">
                        <span>Dirección</span>
                        <input value={director} onChange={(e) => setDirector(e.target.value)} className={INPUT_CLASS} />
                      </label>
                    </div>
                  </div>
                )}

                {paso === 4 && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {(() => {
                        const estadoCtx = formatearEstadoMinimoCaracteres(contexto, MIN_CARACTERES_CONTEXTO);
                        const errorContextoVisible = evaluarMensajeErrorCampo({
                          campo: 'contexto',
                          valor: contexto,
                          errorActual: erroresCampos.contexto,
                        });
                        const estadoNec = formatearEstadoMinimoCaracteres(necesidades, MIN_CARACTERES_DIAGNOSTICO);
                        const errorNecesidadesVisible = evaluarMensajeErrorCampo({
                          campo: 'necesidades',
                          valor: necesidades,
                          errorActual: erroresCampos.necesidades,
                        });
                        return (
                          <>
                            <label className="text-xs font-bold text-[#101D49] space-y-1">
                              <span>Contexto del aula y comunidad *</span>
                              <span className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-normal text-[#64748B]">
                                <span>Mín. {MIN_CARACTERES_CONTEXTO} caracteres, sin límite máximo</span>
                                <span className={`font-semibold tabular-nums ${estadoCtx.cumplido ? 'text-emerald-700' : errorContextoVisible ? 'text-red-600' : 'text-[#64748B]'}`}>
                                  {estadoCtx.texto}
                                </span>
                              </span>
                              <textarea
                                id="jar-contexto"
                                rows={4}
                                value={contexto}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setContexto(val);
                                  limpiarErrorCampo('contexto', val);
                                }}
                                aria-invalid={Boolean(errorContextoVisible)}
                                aria-describedby={errorContextoVisible ? 'jar-contexto-error' : undefined}
                                placeholder="Describe los sectores, intereses, características del patio y vínculo con las familias."
                                className={inputErrorCls('contexto', Boolean(errorContextoVisible))}
                              />
                              {errorContextoVisible && (
                                <p id="jar-contexto-error" role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1.5">
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                  <span>{errorContextoVisible}</span>
                                </p>
                              )}
                            </label>
                            <label className="text-xs font-bold text-[#101D49] space-y-1">
                              <span>Necesidades de aprendizaje observadas *</span>
                              <span className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-normal text-[#64748B]">
                                <span>Mín. {MIN_CARACTERES_DIAGNOSTICO} caracteres, sin límite máximo</span>
                                <span className={`font-semibold tabular-nums ${estadoNec.cumplido ? 'text-emerald-700' : errorNecesidadesVisible ? 'text-red-600' : 'text-[#64748B]'}`}>
                                  {estadoNec.texto}
                                </span>
                              </span>
                              <textarea
                                id="jar-necesidades"
                                rows={4}
                                value={necesidades}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setNecesidades(val);
                                  limpiarErrorCampo('necesidades', val);
                                }}
                                aria-invalid={Boolean(errorNecesidadesVisible)}
                                aria-describedby={errorNecesidadesVisible ? 'jar-necesidades-error' : undefined}
                                placeholder="¿Qué aspectos observas que requieren acompañamiento en el grupo?"
                                className={inputErrorCls('necesidades', Boolean(errorNecesidadesVisible))}
                              />
                              {errorNecesidadesVisible && (
                                <p id="jar-necesidades-error" role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1.5">
                                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                  <span>{errorNecesidadesVisible}</span>
                                </p>
                              )}
                            </label>
                          </>
                        );
                      })()}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="text-xs font-semibold text-[#101D49] space-y-1">
                        <span>Título (opcional)</span>
                        <input
                          value={detalles.titulo}
                          onChange={(e) => setDetalles((v) => ({ ...v, titulo: e.target.value }))}
                          className={INPUT_CLASS}
                        />
                      </label>
                      {tipoDocumento !== 'PCA' && (
                        <label className="text-xs font-semibold text-[#101D49] space-y-1">
                          <span>Duración {tipoDocumento === 'SESION' ? 'de la sesión' : 'de la unidad'} (opcional)</span>
                          <input
                            value={detalles.duracion}
                            onChange={(e) => setDetalles((v) => ({ ...v, duracion: e.target.value }))}
                            placeholder={tipoDocumento === 'SESION' ? '45 minutos' : '3 semanas'}
                            className={INPUT_CLASS}
                          />
                        </label>
                      )}
                      <label className="text-xs font-semibold text-[#101D49] space-y-1 sm:col-span-2">
                        <span>Recursos y materiales disponibles (opcional)</span>
                        <input
                          value={detalles.recursos}
                          onChange={(e) => setDetalles((v) => ({ ...v, recursos: e.target.value }))}
                          placeholder="Bloques de madera, cuentos, elementos naturales, sector del hogar..."
                          className={INPUT_CLASS}
                        />
                      </label>
                      {tipoDocumento !== 'PCA' && (
                        <>
                          <label className="text-xs font-semibold text-[#101D49] space-y-1 sm:col-span-2">
                            <span>Situación significativa (opcional)</span>
                            <textarea
                              rows={2}
                              value={detalles.situacionSignificativa}
                              onChange={(e) => setDetalles((v) => ({ ...v, situacionSignificativa: e.target.value }))}
                              className={INPUT_CLASS}
                            />
                          </label>
                          <label className="text-xs font-semibold text-[#101D49] space-y-1 sm:col-span-2">
                            <span>{tipoDocumento === 'UNIDAD' ? 'Producto o resultado esperado (opcional)' : 'Propósito específico de la sesión (opcional)'}</span>
                            <textarea
                              rows={2}
                              value={tipoDocumento === 'UNIDAD' ? detalles.producto : detalles.proposito}
                              onChange={(e) => setDetalles((v) => tipoDocumento === 'UNIDAD' ? ({ ...v, producto: e.target.value }) : ({ ...v, proposito: e.target.value }))}
                              className={INPUT_CLASS}
                            />
                          </label>
                          <label className="text-xs font-semibold text-[#101D49] space-y-1">
                            <span>Evidencia de aprendizaje (opcional)</span>
                            <input
                              value={detalles.evidencia}
                              onChange={(e) => setDetalles((v) => ({ ...v, evidencia: e.target.value }))}
                              className={INPUT_CLASS}
                            />
                          </label>
                          <label className="text-xs font-semibold text-[#101D49] space-y-1">
                            <span>Instrumento de observación (opcional)</span>
                            <input
                              value={detalles.instrumento}
                              onChange={(e) => setDetalles((v) => ({ ...v, instrumento: e.target.value }))}
                              className={INPUT_CLASS}
                            />
                          </label>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Pie unificado */}
          <footer className="px-4 sm:px-6 py-3 bg-[#F8FAFD] border-t border-[#E5EAF3] flex items-center justify-between gap-3 shrink-0">
            <span className="text-xs text-[#64748B]">Paso {paso} de 4</span>
            <div className="flex items-center gap-2">
              {paso > 1 && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setErroresCampos({});
                    setPaso((prev) => Math.max(1, prev - 1) as 1 | 2 | 3 | 4);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5F5] bg-white px-4 py-2 text-xs font-semibold text-[#101D49] hover:bg-[#F6F8FC] cursor-pointer disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Anterior
                </button>
              )}
              {paso < 4 ? (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#101D49] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1a2c6b] cursor-pointer disabled:opacity-40"
                >
                  Siguiente <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={isGenerating}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2457E8] via-[#101D49] to-[#5935D8] px-5 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer disabled:opacity-50"
                >
                  <FileText className="h-3.5 w-3.5 text-[#00A9CF]" /> Generar {tipoDocumento}
                </button>
              )}
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
};
