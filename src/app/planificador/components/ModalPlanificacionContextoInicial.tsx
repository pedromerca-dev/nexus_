'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Baby,
  Check,
  Eraser,
  FileText,
  Info,
  Lightbulb,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { NexusLogo } from './NexusLogo';
import { getInicialCicloICatalogStatus } from '../../../lib/catalogs/inicial/catalog.adapter';
import type { ContextCatalogReference, ContextPlanningInputInicialV1 } from '../../../lib/contracts/inicial/context-planning.types';
import {
  formatAgesMonthsLabel,
  validateContextPlanningPayload,
} from '../../../lib/contracts/inicial/context-planning.validator';
import {
  alternarId,
  deduplicarIds,
  filtrarDesempenosInicialCicloIPorEdades,
  type ItemDesempenoSeleccionable,
} from '../../../lib/curriculum/desempenos-seleccion';
import { ListaDesempenosSeleccionables } from './ListaDesempenosSeleccionables';

interface ModalPlanificacionContextoInicialProps {
  open: boolean;
  isGenerating: boolean;
  onClose: () => void;
  onSubmit: (payload: ContextPlanningInputInicialV1) => Promise<void> | void;
}

const MOMENTOS_CUIDADO_OPCIONES = [
  'Alimentación',
  'Higiene y cambio de pañal',
  'Descanso y sueño',
  'Vestido',
  'Acogida y despedida',
  'Otro momento de cuidado',
] as const;

const EDADES_SUGERIDAS_MESES = [6, 9, 12, 15, 18, 24, 30, 36];

const EJEMPLO_CICLO_I: ContextPlanningInputInicialV1 = {
  institucionEducativa: 'Cuna Jardín N.° 028 Los Peques del Valle',
  nombreGrupoAula: 'Sala Semillitas (Grupo Mixto)',
  docente: 'Lic. Carmen Rosa Salazar Torres',
  periodo: 'Mes de observación — Ciclo I',
  fechaInicio: '2026-04-06',
  fechaFin: '2026-04-24',
  duracionReferencial: '3 semanas (flexible según observación continua)',
  edadesMeses: [9, 12, 18, 24],
  cantidadNinos: 10,
  caracteristicasGrupo:
    'Grupo mixto de bebés en etapa de gateo y primeros pasos junto con niños de 18 a 24 meses que ya caminan con seguridad, exploran objetos por iniciativa propia y se comunican mediante gestos, vocalizaciones y palabras sueltas.',
  necesidadesParticulares:
    'Dos niños ingresaron recientemente y requieren tiempos de adaptación suaves y mayor cercanía afectiva durante la despedida y el descanso.',
  interesesObservados:
    'Se interesan mucho por meter y sacar objetos de recipientes, apilar envases cotidianos, explorar telas livianas y escuchar sonidos suaves al golpear objetos de madera.',
  accionesJuegoLibre:
    'Los más pequeños gatean hacia cestos bajos para sacar pañuelos y pelotas de tela; los mayores trasladan envases de un rincón a otro y ensayan pequeños equilibrios.',
  exploracionObjetosEspacios:
    'Buscan abrir y cerrar cajas, explorar superficies con distintas texturas y observar su imagen en el espejo bajo de pared.',
  necesidadesIdentificadas:
    'Contar con superficies despejadas y seguras para desplazarse sin tropiezos, materiales accesibles y variados según su edad en meses, y anticipación pausada en los cambios de cuidado.',
  interaccionesObservadas:
    'Buscan la mirada del adulto cuando descubren algo nuevo y empiezan a imitar gestos simples entre pares (saludar, ofrecer un objeto).',
  situacionesMomentosCuidado:
    'Durante el cambio de pañal y la alimentación responden con mayor calma cuando se les avisa con voz tranquila qué va a suceder y se les ofrece tiempo para cooperar.',
  enfoqueIntencionalidad:
    'Acompañar la autonomía, la seguridad afectiva y la exploración sensorial y motriz libre, respetando el ritmo individual de cada bebé y niño pequeño.',
  propositosContextuales: [
    'Brindar oportunidades de exploración libre y movimiento autónomo en un ambiente seguro y organizado según las distintas edades en meses.',
    'Fortalecer el vínculo de confianza y la comunicación afectiva durante los momentos de cuidado cotidiano.',
  ],
  espacioEducativo: 'Zona de movimiento libre y exploración sensorial en piso cálido',
  materialesYObjetos:
    'Cestos bajos con cucharas de madera, envases plásticos sin tapa con bordes lisos, telas de algodón, pelotas blandas, bloques de madera livianos y espejo irrompible a nivel del piso.',
  organizacionYDisposicion:
    'Colchonetas firmes delimitadas en una zona tranquila, cestos separados con pocos objetos bien agrupados para evitar sobreestimulación y un espacio despejado de circulación central.',
  momentosCuidadoRelacionados: [
    'Alimentación',
    'Higiene y cambio de pañal',
    'Descanso y sueño',
    'Acogida y despedida',
  ],
  actividadAutonomaYJuegoLibre:
    'Tiempo diario protegido sin consignas directivas: cada niño elige libremente qué material tomar, cómo desplazarse y cuándo pausar u observar.',
  acompanamientoAdulto:
    'Ubicación a la altura de los niños, observación atenta antes de intervenir, verbalización serena de lo que ocurre y disponibilidad como base segura.',
  criteriosObservacion:
    'Iniciativa espontánea al elegir y explorar materiales; señales de bienestar y comodidad postural; cooperación gradual cuando se anticipan los momentos de cuidado.',
  evidenciasEInstrumentos:
    'Registro anecdótico semanal, cuaderno de observación de cuidados diarios y portafolio de registros descriptivos por niño.',
};

function createEmptyForm(): ContextPlanningInputInicialV1 {
  return {
    institucionEducativa: '',
    nombreGrupoAula: '',
    docente: '',
    periodo: '',
    fechaInicio: '',
    fechaFin: '',
    duracionReferencial: '',
    edadesMeses: [12, 18],
    cantidadNinos: undefined,
    caracteristicasGrupo: '',
    necesidadesParticulares: '',
    interesesObservados: '',
    accionesJuegoLibre: '',
    exploracionObjetosEspacios: '',
    necesidadesIdentificadas: '',
    interaccionesObservadas: '',
    situacionesMomentosCuidado: '',
    enfoqueIntencionalidad: '',
    propositosContextuales: [],
    espacioEducativo: '',
    materialesYObjetos: '',
    organizacionYDisposicion: '',
    momentosCuidadoRelacionados: [
      'Alimentación',
      'Higiene y cambio de pañal',
      'Descanso y sueño',
    ],
    actividadAutonomaYJuegoLibre: '',
    acompanamientoAdulto: '',
    criteriosObservacion: '',
    evidenciasEInstrumentos: '',
  };
}

const PASOS = [
  { num: 1, titulo: 'Características del grupo', corto: 'Grupo' },
  { num: 2, titulo: 'Observación pedagógica', corto: 'Observación' },
  { num: 3, titulo: 'Propósitos de aprendizaje', corto: 'Propósitos' },
  { num: 4, titulo: 'Organización del contexto', corto: 'Contexto' },
] as const;

export function ModalPlanificacionContextoInicial({
  open,
  isGenerating,
  onClose,
  onSubmit,
}: ModalPlanificacionContextoInicialProps) {
  const [paso, setPaso] = useState<1 | 2 | 3 | 4>(1);
  const [form, setForm] = useState<ContextPlanningInputInicialV1>(createEmptyForm);
  const [nuevaEdadMeses, setNuevaEdadMeses] = useState<string>('');
  const [nuevoProposito, setNuevoProposito] = useState<string>('');
  const [erroresCampos, setErroresCampos] = useState<Record<string, string>>({});
  const [erroresGenerales, setErroresGenerales] = useState<string[]>([]);
  const [competenciaCnebId, setCompetenciaCnebId] = useState<string>('');
  const [capacidadesCnebIds, setCapacidadesCnebIds] = useState<string[]>([]);
  const [desempenosCnebIds, setDesempenosCnebIds] = useState<string[]>([]);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);
  const pendingFocusIdRef = useRef<string | null>(null);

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
    if (!open) return;
    setPaso(1);
    setForm(createEmptyForm());
    setNuevaEdadMeses('');
    setNuevoProposito('');
    setErroresCampos({});
    setErroresGenerales([]);
    pendingFocusIdRef.current = null;
    setCompetenciaCnebId('');
    setCapacidadesCnebIds([]);
    setDesempenosCnebIds([]);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    if (pendingFocusIdRef.current) return;
    resetScrollPaso();
  }, [open, paso, isGenerating, resetScrollPaso]);

  const catalog = useMemo(() => getInicialCicloICatalogStatus(), []);
  const competenciasCicloI = catalog.competencies || [];
  const competenciaCnebSeleccionada = useMemo(
    () => competenciasCicloI.find((item) => item.id === competenciaCnebId),
    [competenciasCicloI, competenciaCnebId]
  );

  const desempenosCicloIFiltrados = useMemo(() => {
    if (!competenciaCnebSeleccionada) return [];
    return filtrarDesempenosInicialCicloIPorEdades(
      competenciaCnebSeleccionada.performancesByAge || [],
      form.edadesMeses,
      {
        competencyId: competenciaCnebSeleccionada.id,
        competencyName: competenciaCnebSeleccionada.name,
      }
    );
  }, [competenciaCnebSeleccionada, form.edadesMeses]);

  const guardarReferenciasCneb = (
    competenciaId: string,
    capacidadIds: string[],
    desempenoIds: string[],
    edadesBase: number[] = form.edadesMeses
  ) => {
    const competencia = competenciasCicloI.find((item) => item.id === competenciaId);
    if (!competencia) {
      updateField('referenciasCatalogoSeleccionadas', []);
      return;
    }
    const perfsCompatibles = filtrarDesempenosInicialCicloIPorEdades(
      competencia.performancesByAge || [],
      edadesBase,
      { competencyId: competencia.id, competencyName: competencia.name }
    );
    const seleccionPerfsSet = new Set(desempenoIds);
    const referencias: ContextCatalogReference[] = [
      {
        catalogId: 'CNEB-INICIAL',
        catalogVersion: catalog.version,
        status: catalog.status,
        itemId: competencia.id,
        itemType: 'competency',
        label: competencia.name,
      },
      ...competencia.capacities
        .filter((capacidad) => capacidadIds.includes(capacidad.id))
        .map((capacidad) => ({
          catalogId: 'CNEB-INICIAL' as const,
          catalogVersion: catalog.version,
          status: catalog.status,
          itemId: capacidad.id,
          itemType: 'capacity' as const,
          label: capacidad.name,
        })),
      ...perfsCompatibles
        .filter((perf) => seleccionPerfsSet.has(perf.key))
        .map((perf) => ({
          catalogId: 'CNEB-INICIAL' as const,
          catalogVersion: catalog.version,
          status: catalog.status,
          itemId: perf.id || perf.key,
          itemType: 'performance' as const,
          label: `${competencia.name} (${perf.ageOrGradeLabel || 'Ciclo I'})`,
          officialText: perf.text,
        })),
    ];
    updateField('referenciasCatalogoSeleccionadas', referencias);
  };

  useEffect(() => {
    if (!open || !competenciaCnebId) return;
    const permitidos = new Set(desempenosCicloIFiltrados.map((item) => item.key));
    const podados = desempenosCnebIds.filter((id) => permitidos.has(id));
    if (podados.length !== desempenosCnebIds.length) {
      setDesempenosCnebIds(podados);
      guardarReferenciasCneb(competenciaCnebId, capacidadesCnebIds, podados, form.edadesMeses);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, competenciaCnebId, desempenosCicloIFiltrados, form.edadesMeses]);

  const seleccionarCompetenciaCneb = (competenciaId: string) => {
    setCompetenciaCnebId(competenciaId);
    setCapacidadesCnebIds([]);
    setDesempenosCnebIds([]);
    guardarReferenciasCneb(competenciaId, [], []);
  };

  const alternarCapacidadCneb = (capacidadId: string) => {
    const next = capacidadesCnebIds.includes(capacidadId)
      ? capacidadesCnebIds.filter((id) => id !== capacidadId)
      : [...capacidadesCnebIds, capacidadId];
    setCapacidadesCnebIds(next);
    guardarReferenciasCneb(competenciaCnebId, next, desempenosCnebIds);
  };

  const alternarDesempenoCneb = (item: ItemDesempenoSeleccionable) => {
    const next = alternarId(desempenosCnebIds, item.key);
    setDesempenosCnebIds(next);
    guardarReferenciasCneb(competenciaCnebId, capacidadesCnebIds, next);
  };

  const seleccionarTodosDesempenosCneb = () => {
    const next = deduplicarIds(desempenosCicloIFiltrados.map((item) => item.key));
    setDesempenosCnebIds(next);
    guardarReferenciasCneb(competenciaCnebId, capacidadesCnebIds, next);
  };

  const deseleccionarTodosDesempenosCneb = () => {
    setDesempenosCnebIds([]);
    guardarReferenciasCneb(competenciaCnebId, capacidadesCnebIds, []);
  };

  if (!open) return null;

  const limpiarErrorCampo = (campo: string) => {
    setErroresCampos((prev) => {
      if (!(campo in prev)) return prev;
      const next = { ...prev };
      delete next[campo];
      return next;
    });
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
  };

  const updateField = <K extends keyof ContextPlanningInputInicialV1>(
    key: K,
    value: ContextPlanningInputInicialV1[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    limpiarErrorCampo(String(key));
  };

  const toggleEdadMes = (mes: number) => {
    setForm((prev) => {
      const exists = prev.edadesMeses.includes(mes);
      const next = exists
        ? prev.edadesMeses.filter((m) => m !== mes)
        : [...prev.edadesMeses, mes].sort((a, b) => a - b);
      return { ...prev, edadesMeses: next };
    });
    limpiarErrorCampo('edadesMeses');
  };

  const agregarEdadPersonalizada = () => {
    const num = Math.round(Number(nuevaEdadMeses));
    if (!Number.isFinite(num) || num < 0 || num > 36) {
      setErroresCampos((prev) => ({
        ...prev,
        edadesMeses: 'Ingresa una edad válida en meses entre 0 y 36 (Ciclo I).',
      }));
      enfocarCampo('ctx-nueva-edad');
      return;
    }
    if (!form.edadesMeses.includes(num)) {
      updateField(
        'edadesMeses',
        [...form.edadesMeses, num].sort((a, b) => a - b)
      );
    }
    limpiarErrorCampo('edadesMeses');
    setNuevaEdadMeses('');
  };

  const toggleMomentoCuidado = (momento: string) => {
    const actual = form.momentosCuidadoRelacionados || [];
    const next = actual.includes(momento)
      ? actual.filter((m) => m !== momento)
      : [...actual, momento];
    updateField('momentosCuidadoRelacionados', next);
  };

  const agregarPropositoContextual = () => {
    const clean = nuevoProposito.trim();
    if (!clean) return;
    updateField('propositosContextuales', [...(form.propositosContextuales || []), clean]);
    setNuevoProposito('');
  };

  const quitarPropositoContextual = (index: number) => {
    updateField(
      'propositosContextuales',
      (form.propositosContextuales || []).filter((_, i) => i !== index)
    );
  };

  const cargarEjemplo = () => {
    if (paso === 1) {
      setForm((prev) => ({
        ...prev,
        institucionEducativa: EJEMPLO_CICLO_I.institucionEducativa,
        nombreGrupoAula: EJEMPLO_CICLO_I.nombreGrupoAula,
        docente: EJEMPLO_CICLO_I.docente,
        periodo: EJEMPLO_CICLO_I.periodo,
        edadesMeses: [...EJEMPLO_CICLO_I.edadesMeses],
        cantidadNinos: EJEMPLO_CICLO_I.cantidadNinos,
        caracteristicasGrupo: EJEMPLO_CICLO_I.caracteristicasGrupo,
      }));
    } else if (paso === 2) {
      setForm((prev) => ({
        ...prev,
        interesesObservados: EJEMPLO_CICLO_I.interesesObservados,
        accionesJuegoLibre: EJEMPLO_CICLO_I.accionesJuegoLibre,
        exploracionObjetosEspacios: EJEMPLO_CICLO_I.exploracionObjetosEspacios,
        necesidadesIdentificadas: EJEMPLO_CICLO_I.necesidadesIdentificadas,
        interaccionesObservadas: EJEMPLO_CICLO_I.interaccionesObservadas,
        situacionesMomentosCuidado: EJEMPLO_CICLO_I.situacionesMomentosCuidado,
      }));
    } else if (paso === 3) {
      setForm((prev) => ({
        ...prev,
        enfoqueIntencionalidad: EJEMPLO_CICLO_I.enfoqueIntencionalidad,
        propositosContextuales: [...(EJEMPLO_CICLO_I.propositosContextuales || [])],
      }));
    } else {
      setForm((prev) => ({
        ...prev,
        espacioEducativo: EJEMPLO_CICLO_I.espacioEducativo,
        materialesYObjetos: EJEMPLO_CICLO_I.materialesYObjetos,
        organizacionYDisposicion: EJEMPLO_CICLO_I.organizacionYDisposicion,
        momentosCuidadoRelacionados: [...(EJEMPLO_CICLO_I.momentosCuidadoRelacionados || [])],
        actividadAutonomaYJuegoLibre: EJEMPLO_CICLO_I.actividadAutonomaYJuegoLibre,
        acompanamientoAdulto: EJEMPLO_CICLO_I.acompanamientoAdulto,
      }));
    }
    limpiarErroresCampos(
      paso === 1
        ? ['institucionEducativa', 'nombreGrupoAula', 'edadesMeses', 'caracteristicasGrupo']
        : paso === 2
          ? ['interesesObservados', 'necesidadesIdentificadas']
          : paso === 4
            ? ['espacioEducativo', 'materialesYObjetos']
            : []
    );
    setErroresGenerales([]);
  };

  const limpiarCampos = () => {
    const empty = createEmptyForm();
    const keysByStep: Record<number, (keyof ContextPlanningInputInicialV1)[]> = {
      1: ['institucionEducativa', 'nombreGrupoAula', 'docente', 'periodo', 'edadesMeses', 'cantidadNinos', 'caracteristicasGrupo'],
      2: ['interesesObservados', 'accionesJuegoLibre', 'exploracionObjetosEspacios', 'necesidadesIdentificadas', 'interaccionesObservadas', 'situacionesMomentosCuidado'],
      3: ['enfoqueIntencionalidad', 'propositosContextuales', 'referenciasCatalogoSeleccionadas'],
      4: ['espacioEducativo', 'materialesYObjetos', 'organizacionYDisposicion', 'momentosCuidadoRelacionados', 'actividadAutonomaYJuegoLibre', 'acompanamientoAdulto'],
    };
    const keys = keysByStep[paso] || [];
    setForm((prev) => {
      const next = { ...prev };
      keys.forEach((key) => { (next as any)[key] = (empty as any)[key]; });
      return next;
    });
    if (paso === 3) {
      setCompetenciaCnebId('');
      setCapacidadesCnebIds([]);
      setDesempenosCnebIds([]);
    }
    setNuevaEdadMeses('');
    setNuevoProposito('');
    limpiarErroresCampos(keys.map(String));
    setErroresGenerales([]);
  };

  const validarPasoActual = (p: 1 | 2 | 3 | 4): { mapa: Record<string, string>; primerCampoId?: string } => {
    const mapa: Record<string, string> = {};
    let primerCampoId: string | undefined;
    const registrar = (campo: string, id: string, mensaje: string) => {
      if (!mapa[campo]) mapa[campo] = mensaje;
      if (!primerCampoId) primerCampoId = id;
    };

    if (p === 1) {
      if (!form.institucionEducativa.trim()) {
        registrar('institucionEducativa', 'ctx-institucion', 'Ingresa el nombre de la institución educativa o servicio.');
      }
      if (!form.nombreGrupoAula.trim()) {
        registrar('nombreGrupoAula', 'ctx-grupo', 'Ingresa el nombre del grupo o aula.');
      }
      if (form.edadesMeses.length === 0) {
        registrar('edadesMeses', 'ctx-edades', 'Selecciona al menos una edad en meses (0 a 36).');
      }
      if (!form.caracteristicasGrupo.trim()) {
        registrar('caracteristicasGrupo', 'ctx-caracteristicas', 'Describe brevemente las características generales del grupo.');
      }
    } else if (p === 2) {
      if (!form.interesesObservados.trim()) {
        registrar('interesesObservados', 'ctx-intereses', 'Describe al menos un interés observado en el grupo.');
      }
      if (!form.necesidadesIdentificadas.trim()) {
        registrar('necesidadesIdentificadas', 'ctx-necesidades', 'Describe las necesidades identificadas desde la observación.');
      }
    } else if (p === 4) {
      if (!form.espacioEducativo.trim()) {
        registrar('espacioEducativo', 'ctx-espacio', 'Describe el espacio educativo a organizar.');
      }
      if (!form.materialesYObjetos.trim()) {
        registrar('materialesYObjetos', 'ctx-materiales', 'Indica los materiales y objetos que dispondrás.');
      }
    }
    return { mapa, primerCampoId };
  };

  const irSiguiente = () => {
    const res = validarPasoActual(paso);
    if (Object.keys(res.mapa).length > 0) {
      setErroresCampos(res.mapa);
      setErroresGenerales([]);
      enfocarCampo(res.primerCampoId);
      return;
    }
    setErroresCampos({});
    setErroresGenerales([]);
    if (paso < 4) setPaso((paso + 1) as 1 | 2 | 3 | 4);
  };

  const manejarEnvio = async () => {
    for (const p of [1, 2, 4] as const) {
      const res = validarPasoActual(p);
      if (Object.keys(res.mapa).length > 0) {
        if (paso !== p) setPaso(p);
        setErroresCampos(res.mapa);
        setErroresGenerales([]);
        enfocarCampo(res.primerCampoId);
        return;
      }
    }
    const check = validateContextPlanningPayload({
      tipoDocumento: 'PLANIFICACION_CONTEXTO',
      nivelEducativo: 'Inicial',
      ciclo: 'I',
      ...form,
    });
    if (!check.valido) {
      setErroresGenerales(check.errores);
      resetScrollPaso();
      return;
    }
    setErroresCampos({});
    setErroresGenerales([]);
    await onSubmit(form);
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-2xs';
  const inputErrorCls = (campo: string, base: string) =>
    erroresCampos[campo]
      ? `${base} border-red-500 ring-1 ring-red-500/30 focus:border-red-500 focus:ring-red-500/20`
      : base;
  const textareaCls = `${inputCls} leading-relaxed resize-y`;
  const labelCls = 'block text-xs font-semibold text-[#101D49] mb-1.5';

  const progresoPct = (paso / PASOS.length) * 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs overflow-hidden animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-contexto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl border border-[#E5EAF3] shadow-xl w-full max-w-6xl h-[min(94dvh,900px)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera unificada con ModalConfiguradorCurricular */}
        <div className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#E5EAF3] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 shrink-0 hidden sm:block">
              <NexusLogo size="sm" />
            </div>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2457E8]/10 text-[#2457E8] sm:hidden">
              <Baby className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#2457E8]">
                  <Baby className="w-3.5 h-3.5 text-[#2457E8]" />
                  <span>Cunas · Educación Inicial · Ciclo I</span>
                </span>
              </div>
              <h2
                id="titulo-modal-contexto"
                className="text-base sm:text-lg font-extrabold text-[#101D49] font-display mt-0.5"
              >
                Planificación de Contexto
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={onClose}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#101D49] hover:bg-[#F6F8FC] transition-colors cursor-pointer disabled:opacity-40 shrink-0"
            title="Cerrar configurador"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navegación horizontal de pasos coherente con el configurador PCA */}
        <div className="bg-white border-b border-[#E5EAF3] shrink-0">
          <div className="px-3 sm:px-6 py-2 flex items-center justify-between gap-3">
            <div className="grid grid-cols-4 gap-1 sm:gap-2 w-full">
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
                      if (puedeIr) {
                        setErroresCampos({});
                        setErroresGenerales([]);
                        setPaso(item.num);
                      }
                    }}
                    className={`min-w-0 flex items-center justify-center sm:justify-start gap-1.5 px-1.5 sm:px-3 py-2 rounded-lg text-[10px] sm:text-xs font-semibold transition-colors ${
                      activo
                        ? 'bg-[#2457E8]/8 text-[#2457E8] border border-[#2457E8]/25'
                        : completado
                        ? 'text-[#101D49] hover:bg-[#F6F8FC] cursor-pointer'
                        : 'text-[#64748B] cursor-default'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                        activo
                          ? 'bg-[#2457E8] text-white'
                          : completado
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-[#E5EAF3] text-[#64748B]'
                      }`}
                    >
                      {completado ? <Check className="h-3 w-3" /> : item.num}
                    </span>
                    <span className="hidden sm:inline truncate">{item.corto}</span>
                  </button>
                );
              })}
            </div>
            <span className="hidden md:block text-[11px] text-[#64748B] whitespace-nowrap">
              {isGenerating ? 'Generando…' : `Paso ${paso} de 4`}
            </span>
          </div>
          <div className="h-0.5 w-full bg-[#EEF2F8]">
            <div
              className="h-full bg-[#2457E8] transition-all duration-300"
              style={{ width: `${isGenerating ? 100 : progresoPct}%` }}
            />
          </div>
        </div>

        {/* Contenido principal */}
        <div ref={contentScrollRef} className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 lg:p-6 space-y-4">
          {isGenerating ? (
            <section
              className="h-full min-h-[340px] grid grid-cols-1 lg:grid-cols-2 gap-6 items-center max-w-5xl mx-auto py-5"
              aria-live="polite"
            >
              <div className="space-y-5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2457E8]">
                    Generación con IA
                  </p>
                  <h3 className="mt-2 text-xl sm:text-2xl font-extrabold leading-tight text-[#101D49]">
                    Estamos preparando tu Planificación de Contexto
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
                    Organizamos la caracterización del grupo, las observaciones registradas, los espacios, materiales y momentos de cuidado para Ciclo I (Cuna).
                  </p>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#E8EDF7]">
                  <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#2457E8] to-[#7654E8] animate-pulse" />
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold text-[#2457E8]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Generando documento pedagógico...</span>
                </div>
              </div>
              <div className="rounded-2xl border border-[#DCE5F5] bg-white p-5 shadow-sm">
                <div className="mb-4 h-3 w-2/3 rounded bg-[#E8EDF7]" />
                <div className="mb-6 h-2 w-1/2 rounded bg-[#EEF2F8]" />
                {[
                  'Caracterización del grupo',
                  'Observación pedagógica',
                  'Propósitos contextuales',
                  'Espacios y materiales',
                  'Momentos de cuidado y juego libre',
                ].map((label) => (
                  <div key={label} className="mb-4 space-y-2">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-[#64748B]">
                      {label}
                    </p>
                    <div className="h-2 w-full rounded bg-[#E8EDF7]" />
                    <div className="h-2 w-4/5 rounded bg-[#EEF2F8]" />
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <div className="max-w-5xl mx-auto space-y-4">
              {/* Barra de acciones rápidas idéntica al configurador PCA */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#64748B]">
                  <strong className="font-semibold text-[#101D49]">
                    Paso {paso}: {PASOS[paso - 1].titulo}
                  </strong>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={cargarEjemplo}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#2457E8]/25 bg-[#2457E8]/5 px-3 py-2 text-xs font-semibold text-[#2457E8] hover:bg-[#2457E8]/10 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Lightbulb className="h-3.5 w-3.5" />
                    Cargar ejemplo del paso
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={limpiarCampos}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E5EAF3] bg-white px-3 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F6F8FC] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Limpiar campos
                  </button>
                </div>
              </div>

              {(erroresGenerales.length > 0 || Object.keys(erroresCampos).length > 0) && (
                <div className="rounded-xl border border-red-200 bg-red-50/80 p-3.5 text-xs text-red-800">
                  <div className="flex items-center gap-2 font-semibold mb-1">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    Revisa los siguientes campos antes de continuar:
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 leading-relaxed">
                    {erroresGenerales.map((err, i) => (
                      <li key={`gen-${i}`}>{err}</li>
                    ))}
                    {Object.entries(erroresCampos).map(([campo, err]) => (
                      <li key={campo}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* PASO 1: CARACTERÍSTICAS DEL GRUPO */}
              {paso === 1 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <section className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#101D49]">Datos de identificación</h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Identifica el servicio educativo, el grupo o aula y el periodo referencial de observación.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className={labelCls}>Institución educativa o servicio *</label>
                        <input
                          id="ctx-institucion"
                          type="text"
                          className={inputErrorCls('institucionEducativa', inputCls)}
                          aria-invalid={Boolean(erroresCampos.institucionEducativa)}
                          aria-describedby={erroresCampos.institucionEducativa ? 'ctx-institucion-error' : undefined}
                          placeholder="Ej. Cuna Jardín N.° 028 Los Peques"
                          value={form.institucionEducativa}
                          onChange={(e) => updateField('institucionEducativa', e.target.value)}
                        />
                        {erroresCampos.institucionEducativa && (
                          <p id="ctx-institucion-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600 flex items-start gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{erroresCampos.institucionEducativa}</span>
                          </p>
                        )}
                      </div>
                      <div>
                        <label className={labelCls}>Nombre del grupo o aula *</label>
                        <input
                          id="ctx-grupo"
                          type="text"
                          className={inputErrorCls('nombreGrupoAula', inputCls)}
                          aria-invalid={Boolean(erroresCampos.nombreGrupoAula)}
                          aria-describedby={erroresCampos.nombreGrupoAula ? 'ctx-grupo-error' : undefined}
                          placeholder="Ej. Sala Semillitas (Grupo Mixto)"
                          value={form.nombreGrupoAula}
                          onChange={(e) => updateField('nombreGrupoAula', e.target.value)}
                        />
                        {erroresCampos.nombreGrupoAula && (
                          <p id="ctx-grupo-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600 flex items-start gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{erroresCampos.nombreGrupoAula}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className={labelCls}>Docente / cuidadora (opcional)</label>
                        <input
                          type="text"
                          className={inputCls}
                          placeholder="Ej. Lic. Carmen Salazar"
                          value={form.docente || ''}
                          onChange={(e) => updateField('docente', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Periodo (opcional)</label>
                        <input
                          type="text"
                          className={inputCls}
                          placeholder="Ej. Abril 2026"
                          value={form.periodo || ''}
                          onChange={(e) => updateField('periodo', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Cantidad de niños (opcional)</label>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          className={inputCls}
                          placeholder="Ej. 10"
                          value={form.cantidadNinos ?? ''}
                          onChange={(e) =>
                            updateField(
                              'cantidadNinos',
                              e.target.value === '' ? undefined : Number(e.target.value)
                            )
                          }
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className={labelCls}>Fecha de inicio (opcional)</label>
                        <input
                          type="date"
                          className={inputCls}
                          value={form.fechaInicio || ''}
                          onChange={(e) => updateField('fechaInicio', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Fecha de fin (opcional)</label>
                        <input
                          type="date"
                          className={inputCls}
                          value={form.fechaFin || ''}
                          onChange={(e) => updateField('fechaFin', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Duración referencial (opcional)</label>
                        <input
                          type="text"
                          className={inputCls}
                          placeholder="Ej. 3 semanas (flexible)"
                          value={form.duracionReferencial || ''}
                          onChange={(e) => updateField('duracionReferencial', e.target.value)}
                        />
                      </div>
                    </div>
                  </section>

                  <section
                    id="ctx-edades"
                    tabIndex={-1}
                    className={`rounded-xl border bg-white p-4 sm:p-5 space-y-3 focus:outline-none ${
                      erroresCampos.edadesMeses
                        ? 'border-red-500 ring-1 ring-red-500/30'
                        : 'border-[#E5EAF3]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#101D49]">
                          Edades del grupo en meses (0 a 36) *
                        </h3>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          Selecciona una o varias edades para grupos homogéneos o mixtos.
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-[#2457E8]">
                        {form.edadesMeses.length > 0
                          ? formatAgesMonthsLabel(form.edadesMeses)
                          : 'Sin edades seleccionadas'}
                      </span>
                    </div>
                    {erroresCampos.edadesMeses && (
                      <p role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{erroresCampos.edadesMeses}</span>
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {EDADES_SUGERIDAS_MESES.map((m) => {
                        const selected = form.edadesMeses.includes(m);
                        return (
                          <button
                            key={m}
                            type="button"
                            onClick={() => toggleEdadMes(m)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition border cursor-pointer ${
                              selected
                                ? 'border-[#2457E8] bg-[#2457E8]/8 text-[#2457E8]'
                                : 'border-[#E5EAF3] bg-white text-[#475569] hover:border-[#2457E8]/40 hover:bg-[#F8FAFF]'
                            }`}
                          >
                            {m} meses
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        id="ctx-nueva-edad"
                        type="number"
                        min={0}
                        max={36}
                        className="w-44 px-3 py-2 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20"
                        placeholder="Otra edad (0-36)"
                        value={nuevaEdadMeses}
                        onChange={(e) => setNuevaEdadMeses(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            agregarEdadPersonalizada();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={agregarEdadPersonalizada}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5EAF3] bg-[#F6F8FC] px-3 py-2 text-xs font-semibold text-[#101D49] hover:bg-[#E5EAF3] transition-colors cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Agregar edad
                      </button>
                    </div>

                    {form.edadesMeses.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#EEF2F8]">
                        {form.edadesMeses.map((m) => (
                          <span
                            key={`chip-${m}`}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#101D49] px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            {m} m
                            <button
                              type="button"
                              onClick={() => toggleEdadMes(m)}
                              className="opacity-80 hover:opacity-100 cursor-pointer"
                              aria-label={`Quitar ${m} meses`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-3.5">
                    <div>
                      <label className={labelCls}>Características generales del grupo *</label>
                      <textarea
                        id="ctx-caracteristicas"
                        rows={3}
                        className={inputErrorCls('caracteristicasGrupo', textareaCls)}
                        aria-invalid={Boolean(erroresCampos.caracteristicasGrupo)}
                        aria-describedby={erroresCampos.caracteristicasGrupo ? 'ctx-caracteristicas-error' : undefined}
                        placeholder="Describe desplazamientos, formas de comunicación, ritmos y dinámicas generales observadas..."
                        value={form.caracteristicasGrupo}
                        onChange={(e) => updateField('caracteristicasGrupo', e.target.value)}
                      />
                      {erroresCampos.caracteristicasGrupo && (
                        <p id="ctx-caracteristicas-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600 flex items-start gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{erroresCampos.caracteristicasGrupo}</span>
                        </p>
                      )}
                    </div>
                    <div>
                      <label className={labelCls}>Necesidades particulares (opcional)</label>
                      <textarea
                        rows={2}
                        className={textareaCls}
                        placeholder="Ej. procesos de adaptación, apoyos posturales, rutinas familiares relevantes..."
                        value={form.necesidadesParticulares || ''}
                        onChange={(e) => updateField('necesidadesParticulares', e.target.value)}
                      />
                    </div>
                  </section>
                </div>
              )}

              {/* PASO 2: OBSERVACIÓN PEDAGÓGICA */}
              {paso === 2 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-2.5">
                      <label className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                        Intereses observados *
                      </label>
                      <p className="text-[11px] text-[#64748B]">
                        Objetos, texturas, sonidos, movimientos o acciones que sostienen su curiosidad.
                      </p>
                      <textarea
                        id="ctx-intereses"
                        rows={4}
                        className={inputErrorCls('interesesObservados', textareaCls)}
                        aria-invalid={Boolean(erroresCampos.interesesObservados)}
                        aria-describedby={erroresCampos.interesesObservados ? 'ctx-intereses-error' : undefined}
                        placeholder="¿Qué objetos, texturas, sonidos, movimientos o acciones atraen su curiosidad?"
                        value={form.interesesObservados}
                        onChange={(e) => updateField('interesesObservados', e.target.value)}
                      />
                      {erroresCampos.interesesObservados && (
                        <p id="ctx-intereses-error" role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{erroresCampos.interesesObservados}</span>
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-2.5">
                      <label className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                        Necesidades identificadas *
                      </label>
                      <p className="text-[11px] text-[#64748B]">
                        Apoyos emocionales, motrices, comunicativos o de ambiente observados en el grupo.
                      </p>
                      <textarea
                        id="ctx-necesidades"
                        rows={4}
                        className={inputErrorCls('necesidadesIdentificadas', textareaCls)}
                        aria-invalid={Boolean(erroresCampos.necesidadesIdentificadas)}
                        aria-describedby={erroresCampos.necesidadesIdentificadas ? 'ctx-necesidades-error' : undefined}
                        placeholder="¿Qué apoyos emocionales, motrices, comunicativos o de ambiente requiere el grupo?"
                        value={form.necesidadesIdentificadas}
                        onChange={(e) => updateField('necesidadesIdentificadas', e.target.value)}
                      />
                      {erroresCampos.necesidadesIdentificadas && (
                        <p id="ctx-necesidades-error" role="alert" className="text-[11px] font-medium text-red-600 flex items-start gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{erroresCampos.necesidadesIdentificadas}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <section className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#101D49]">
                        Registro ampliado de observación (opcional)
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Estos detalles ayudan a precisar la organización del espacio y los momentos de cuidado.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className={labelCls}>Acciones en juego libre</label>
                        <textarea
                          rows={3}
                          className={textareaCls}
                          placeholder="Ej. meter y sacar, trasladar, trepar, balancearse..."
                          value={form.accionesJuegoLibre || ''}
                          onChange={(e) => updateField('accionesJuegoLibre', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Exploración de objetos y espacios</label>
                        <textarea
                          rows={3}
                          className={textareaCls}
                          placeholder="¿Cómo usan el espacio y qué objetos prefieren?"
                          value={form.exploracionObjetosEspacios || ''}
                          onChange={(e) => updateField('exploracionObjetosEspacios', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Interacciones observadas</label>
                        <textarea
                          rows={3}
                          className={textareaCls}
                          placeholder="Vínculo con adultos, miradas, gestos o encuentros entre pares..."
                          value={form.interaccionesObservadas || ''}
                          onChange={(e) => updateField('interaccionesObservadas', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Situaciones en momentos de cuidado</label>
                        <textarea
                          rows={3}
                          className={textareaCls}
                          placeholder="Reacciones en alimentación, cambio de pañal, descanso o acogida..."
                          value={form.situacionesMomentosCuidado || ''}
                          onChange={(e) => updateField('situacionesMomentosCuidado', e.target.value)}
                        />
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* PASO 3: PROPÓSITOS DE APRENDIZAJE */}
              {paso === 3 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <section className="rounded-xl border border-[#2457E8]/20 bg-white p-4 sm:p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#101D49]">Alineación CNEB · Ciclo I</h3>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        Selecciona una competencia y los desempeños correspondientes a las edades elegidas ({formatAgesMonthsLabel(form.edadesMeses)}).
                      </p>
                    </div>

                    <div>
                      <label className={labelCls}>Competencia del Ciclo I</label>
                      <select
                        className={inputCls}
                        value={competenciaCnebId}
                        onChange={(e) => seleccionarCompetenciaCneb(e.target.value)}
                      >
                        <option value="">Selecciona una competencia</option>
                        {competenciasCicloI.map((competencia) => (
                          <option key={competencia.id} value={competencia.id}>
                            {competencia.areaName} · {competencia.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {competenciaCnebSeleccionada ? (
                      <div className="space-y-3.5">
                        <div className="rounded-lg border border-[#E5EAF3] bg-[#F8FAFD] p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">
                            {competenciaCnebSeleccionada.areaName}
                          </p>
                          <p className="mt-0.5 text-xs font-semibold text-[#101D49]">
                            {competenciaCnebSeleccionada.name}
                          </p>
                        </div>

                        <div>
                          <p className={labelCls}>Capacidades</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {competenciaCnebSeleccionada.capacities.map((capacidad) => (
                              <label
                                key={capacidad.id}
                                className="flex items-start gap-2 rounded-lg border border-[#E5EAF3] bg-white p-2.5 text-xs text-[#334155] cursor-pointer hover:border-[#2457E8]/40"
                              >
                                <input
                                  type="checkbox"
                                  className="mt-0.5 accent-[#2457E8]"
                                  checked={capacidadesCnebIds.includes(capacidad.id)}
                                  onChange={() => alternarCapacidadCneb(capacidad.id)}
                                />
                                <span>{capacidad.name}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        {competenciaCnebSeleccionada.standard?.text && (
                          <div className="rounded-lg border border-[#E5EAF3] bg-[#F8FAFD] p-3">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">
                              Estándar · Ciclo I
                            </p>
                            <p className="mt-1 text-[11px] leading-relaxed text-[#475569]">
                              {competenciaCnebSeleccionada.standard.text}
                            </p>
                          </div>
                        )}

                        <div className="border-t border-[#EEF1F6] pt-3">
                          <ListaDesempenosSeleccionables
                            items={desempenosCicloIFiltrados}
                            selectedKeys={desempenosCnebIds}
                            onToggle={alternarDesempenoCneb}
                            onSelectAll={seleccionarTodosDesempenosCneb}
                            onClearAll={deseleccionarTodosDesempenosCneb}
                            disabled={isGenerating}
                            tituloSeccion={`Desempeños por edad (${formatAgesMonthsLabel(form.edadesMeses)})`}
                            mostrarCompetencia={false}
                            mostrarEtiquetaEdadOGrado={form.edadesMeses.length > 1}
                            emptyMessage={
                              form.edadesMeses.length === 0
                                ? 'Selecciona al menos una edad en meses en el Paso 1 para ver los desempeños correspondientes.'
                                : 'No hay desempeños literales para las edades seleccionadas (el CNEB Ciclo I publica hitos en 9, 18, 24 y 36 meses).'
                            }
                          />
                        </div>
                      </div>
                    ) : (
                      <p className="rounded-lg border border-dashed border-[#D7DFEC] bg-[#FAFBFE] px-3 py-3 text-xs text-[#64748B]">
                        Selecciona una competencia para elegir sus capacidades y desempeños.
                      </p>
                    )}

                    <p className="text-[10.5px] text-[#64748B]">
                      Referencias vinculadas: <strong className="text-[#101D49]">{(form.referenciasCatalogoSeleccionadas || []).length}</strong>
                    </p>
                  </section>

                  <section className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#101D49]">
                        Enfoque o intencionalidad pedagógica (opcional)
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Define el sentido formativo que orientará la observación y el acompañamiento del grupo.
                      </p>
                    </div>
                    <textarea
                      rows={3}
                      className={textareaCls}
                      placeholder="Ej. Acompañar la autonomía, seguridad afectiva y exploración sensorial libre desde la iniciativa de cada niño..."
                      value={form.enfoqueIntencionalidad || ''}
                      onChange={(e) => updateField('enfoqueIntencionalidad', e.target.value)}
                    />
                  </section>

                  <section className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#101D49]">
                        Propósitos de observación contextual (opcional)
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Registra propósitos basados en la observación real de tu grupo. Si dejas esta lista vacía, se redactarán automáticamente a partir del paso 2.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        className={inputCls}
                        placeholder="Ej. Favorecer la exploración libre de objetos cotidianos con seguridad..."
                        value={nuevoProposito}
                        onChange={(e) => setNuevoProposito(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            agregarPropositoContextual();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={agregarPropositoContextual}
                        className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#2457E8]/25 bg-[#2457E8]/5 px-4 py-2.5 text-xs font-semibold text-[#2457E8] hover:bg-[#2457E8]/10 transition-colors cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Añadir propósito
                      </button>
                    </div>

                    {(form.propositosContextuales || []).length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[#D7DFEC] bg-[#FAFBFE] px-4 py-3 text-xs text-[#64748B]">
                        Aún no has agregado propósitos manuales. Se elaborarán a partir de los intereses y necesidades registrados en el paso de Observación.
                      </div>
                    ) : (
                      <ul className="space-y-2 pt-1">
                        {(form.propositosContextuales || []).map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start justify-between gap-3 rounded-lg border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5 text-xs sm:text-sm text-[#101D49]"
                          >
                            <span className="leading-relaxed">{item}</span>
                            <button
                              type="button"
                              onClick={() => quitarPropositoContextual(idx)}
                              className="shrink-0 p-1 rounded-md text-[#64748B] hover:bg-white hover:text-red-600 transition-colors cursor-pointer"
                              aria-label="Eliminar propósito"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              )}

              {/* PASO 4: ORGANIZACIÓN DEL CONTEXTO */}
              {paso === 4 && (
                <div className="space-y-4 animate-in fade-in duration-200">
                  <section className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#101D49]">
                        Espacio educativo y materiales
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Describe el ambiente, la disposición y los objetos seguros que invitarán a explorar.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className={labelCls}>Espacio educativo a organizar *</label>
                        <input
                          id="ctx-espacio"
                          type="text"
                          className={inputErrorCls('espacioEducativo', inputCls)}
                          aria-invalid={Boolean(erroresCampos.espacioEducativo)}
                          aria-describedby={erroresCampos.espacioEducativo ? 'ctx-espacio-error' : undefined}
                          placeholder="Ej. Zona de movimiento libre y exploración en piso"
                          value={form.espacioEducativo}
                          onChange={(e) => updateField('espacioEducativo', e.target.value)}
                        />
                        {erroresCampos.espacioEducativo && (
                          <p id="ctx-espacio-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600 flex items-start gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{erroresCampos.espacioEducativo}</span>
                          </p>
                        )}
                      </div>
                      <div>
                        <label className={labelCls}>Organización y disposición (opcional)</label>
                        <input
                          type="text"
                          className={inputCls}
                          placeholder="Ej. Colchonetas firmes, cestos bajos accesibles..."
                          value={form.organizacionYDisposicion || ''}
                          onChange={(e) => updateField('organizacionYDisposicion', e.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Materiales y objetos *</label>
                      <textarea
                        id="ctx-materiales"
                        rows={2}
                        className={inputErrorCls('materialesYObjetos', textareaCls)}
                        aria-invalid={Boolean(erroresCampos.materialesYObjetos)}
                        aria-describedby={erroresCampos.materialesYObjetos ? 'ctx-materiales-error' : undefined}
                        placeholder="Materiales naturales, cotidianos, no estructurados, sensoriales o motrices seguros para la edad..."
                        value={form.materialesYObjetos}
                        onChange={(e) => updateField('materialesYObjetos', e.target.value)}
                      />
                      {erroresCampos.materialesYObjetos && (
                        <p id="ctx-materiales-error" role="alert" className="mt-1 text-[11px] font-medium text-red-600 flex items-start gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{erroresCampos.materialesYObjetos}</span>
                        </p>
                      )}
                    </div>
                  </section>

                  <section className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#101D49]">
                        Momentos de cuidado, acompañamiento y seguimiento
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Selecciona los momentos de cuidado vinculados y precisa cómo observarás la experiencia.
                      </p>
                    </div>
                    <div>
                      <label className={labelCls}>Momentos de cuidado relacionados (opcional)</label>
                      <div className="flex flex-wrap gap-2">
                        {MOMENTOS_CUIDADO_OPCIONES.map((momento) => {
                          const activo = (form.momentosCuidadoRelacionados || []).includes(momento);
                          return (
                            <button
                              key={momento}
                              type="button"
                              onClick={() => toggleMomentoCuidado(momento)}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                activo
                                  ? 'border-[#2457E8] bg-[#2457E8]/8 text-[#2457E8]'
                                  : 'border-[#E5EAF3] bg-white text-[#475569] hover:border-[#2457E8]/40 hover:bg-[#F8FAFF]'
                              }`}
                            >
                              {momento}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className={labelCls}>Actividad autónoma y juego libre (opcional)</label>
                        <textarea
                          rows={2}
                          className={textareaCls}
                          placeholder="Cómo se resguarda la iniciativa espontánea y el ritmo propio..."
                          value={form.actividadAutonomaYJuegoLibre || ''}
                          onChange={(e) => updateField('actividadAutonomaYJuegoLibre', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Acompañamiento del adulto (opcional)</label>
                        <textarea
                          rows={2}
                          className={textareaCls}
                          placeholder="Observación atenta, disponibilidad, anticipación y calma..."
                          value={form.acompanamientoAdulto || ''}
                          onChange={(e) => updateField('acompanamientoAdulto', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Criterios de observación (opcional)</label>
                        <textarea
                          rows={2}
                          className={textareaCls}
                          placeholder="Qué señales respetuosas observarás durante la experiencia..."
                          value={form.criteriosObservacion || ''}
                          onChange={(e) => updateField('criteriosObservacion', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Evidencias e instrumentos (opcional)</label>
                        <textarea
                          rows={2}
                          className={textareaCls}
                          placeholder="Ej. registro anecdótico, cuaderno de observación..."
                          value={form.evidenciasEInstrumentos || ''}
                          onChange={(e) => updateField('evidenciasEInstrumentos', e.target.value)}
                        />
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pie unificado con ModalConfiguradorCurricular */}
        {!isGenerating && (
          <div className="px-4 sm:px-6 py-3.5 border-t border-[#E5EAF3] bg-white flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {paso > 1 && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => {
                    setErroresCampos({});
                    setErroresGenerales([]);
                    setPaso((paso - 1) as 1 | 2 | 3 | 4);
                  }}
                  className="px-4 py-2.5 bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] rounded-lg text-xs font-semibold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
              )}

              {paso < 4 && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={irSiguiente}
                  className="px-4 py-2.5 bg-[#F6F8FC] hover:bg-[#E5EAF3] border border-[#E5EAF3] rounded-lg text-xs font-semibold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <span>Siguiente</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 w-full sm:w-auto">
              <span className="text-[11px] text-[#64748B] whitespace-nowrap">
                Paso <strong className="text-[#101D49]">{paso}</strong> de 4
              </span>
              {paso === 4 && (
                <button
                  type="button"
                  onClick={manejarEnvio}
                  disabled={isGenerating}
                  className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-[#2457E8] via-[#101D49] to-[#5935D8] hover:from-[#1b46bf] hover:to-[#4323b5] text-white text-xs sm:text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-nexus-md hover:shadow-nexus-lg cursor-pointer disabled:opacity-50 active:scale-95"
                >
                  <FileText className="w-4 h-4 text-[#00A9CF]" />
                  <span>Generar planificación</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
