'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Baby,
  Check,
  FileText,
  Info,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { NexusLogo } from './NexusLogo';
import { AccionesSeccionEjemplo } from './AccionesSeccionEjemplo';
import { getInicialCicloICatalogStatus } from '../../../lib/catalogs/inicial/catalog.adapter';
import type { ContextCatalogReference, ContextPlanningInputInicialV1 } from '../../../lib/contracts/inicial/context-planning.types';
import {
  formatAgesMonthsLabel,
  validateContextPlanningPayload,
} from '../../../lib/contracts/inicial/context-planning.validator';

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
  const [errorGlobal, setErrorGlobal] = useState<string | null>(null);
  const [competenciaCnebId, setCompetenciaCnebId] = useState<string>('');
  const [capacidadesCnebIds, setCapacidadesCnebIds] = useState<string[]>([]);

  const catalog = useMemo(() => getInicialCicloICatalogStatus(), []);
  const competenciasCicloI = catalog.competencies || [];
  const competenciaCnebSeleccionada = useMemo(
    () => competenciasCicloI.find((item) => item.id === competenciaCnebId),
    [competenciasCicloI, competenciaCnebId]
  );

  const guardarReferenciasCneb = (competenciaId: string, capacidadIds: string[]) => {
    const competencia = competenciasCicloI.find((item) => item.id === competenciaId);
    if (!competencia) {
      updateField('referenciasCatalogoSeleccionadas', []);
      return;
    }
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
    ];
    updateField('referenciasCatalogoSeleccionadas', referencias);
  };

  const seleccionarCompetenciaCneb = (competenciaId: string) => {
    setCompetenciaCnebId(competenciaId);
    setCapacidadesCnebIds([]);
    guardarReferenciasCneb(competenciaId, []);
  };

  const alternarCapacidadCneb = (capacidadId: string) => {
    const next = capacidadesCnebIds.includes(capacidadId)
      ? capacidadesCnebIds.filter((id) => id !== capacidadId)
      : [...capacidadesCnebIds, capacidadId];
    setCapacidadesCnebIds(next);
    guardarReferenciasCneb(competenciaCnebId, next);
  };

  if (!open) return null;

  const limpiarErrorCampo = (campo: string) => {
    setErroresCampos((prev) => {
      if (!(campo in prev)) return prev;
      const next = { ...prev };
      delete next[campo];
      return next;
    });
    if (errorGlobal) setErrorGlobal(null);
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
    if (errorGlobal) setErrorGlobal(null);
  };

  const enfocarCampo = (elementId: string) => {
    requestAnimationFrame(() => {
      const el = document.getElementById(elementId);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (typeof (el as HTMLElement).focus === 'function') {
        (el as HTMLElement).focus({ preventScroll: true });
      }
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
        nuevaEdadMeses: 'Ingresa una edad válida en meses entre 0 y 36 (Ciclo I).',
      }));
      enfocarCampo('ctx-nueva-edad');
      return;
    }
    limpiarErrorCampo('nuevaEdadMeses');
    if (!form.edadesMeses.includes(num)) {
      updateField(
        'edadesMeses',
        [...form.edadesMeses, num].sort((a, b) => a - b)
      );
    }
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

  const updateFields = (patch: Partial<ContextPlanningInputInicialV1>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    limpiarErroresCampos(Object.keys(patch));
  };

  const tieneContenidoPaso = (p: 1 | 2 | 3 | 4): boolean => {
    if (p === 1) {
      return Boolean(
        form.institucionEducativa.trim() ||
          form.nombreGrupoAula.trim() ||
          (form.docente || '').trim() ||
          (form.periodo || '').trim() ||
          form.cantidadNinos !== undefined ||
          (form.fechaInicio || '').trim() ||
          (form.fechaFin || '').trim() ||
          (form.duracionReferencial || '').trim() ||
          form.edadesMeses.length > 0 ||
          form.caracteristicasGrupo.trim() ||
          (form.necesidadesParticulares || '').trim()
      );
    }
    if (p === 2) {
      return Boolean(
        form.interesesObservados.trim() ||
          form.necesidadesIdentificadas.trim() ||
          (form.accionesJuegoLibre || '').trim() ||
          (form.exploracionObjetosEspacios || '').trim() ||
          (form.interaccionesObservadas || '').trim() ||
          (form.situacionesMomentosCuidado || '').trim()
      );
    }
    if (p === 3) {
      return Boolean(
        competenciaCnebId ||
          (form.enfoqueIntencionalidad || '').trim() ||
          (form.propositosContextuales || []).length > 0
      );
    }
    return Boolean(
      form.espacioEducativo.trim() ||
        (form.organizacionYDisposicion || '').trim() ||
        form.materialesYObjetos.trim() ||
        (form.momentosCuidadoRelacionados || []).length > 0 ||
        (form.actividadAutonomaYJuegoLibre || '').trim() ||
        (form.acompanamientoAdulto || '').trim() ||
        (form.criteriosObservacion || '').trim() ||
        (form.evidenciasEInstrumentos || '').trim()
    );
  };

  const cargarEjemploPaso = (p: 1 | 2 | 3 | 4) => {
    if (p === 1) {
      updateFields({
        institucionEducativa: EJEMPLO_CICLO_I.institucionEducativa,
        nombreGrupoAula: EJEMPLO_CICLO_I.nombreGrupoAula,
        docente: EJEMPLO_CICLO_I.docente,
        periodo: EJEMPLO_CICLO_I.periodo,
        cantidadNinos: EJEMPLO_CICLO_I.cantidadNinos,
        fechaInicio: EJEMPLO_CICLO_I.fechaInicio,
        fechaFin: EJEMPLO_CICLO_I.fechaFin,
        duracionReferencial: EJEMPLO_CICLO_I.duracionReferencial,
        edadesMeses: [...EJEMPLO_CICLO_I.edadesMeses],
        caracteristicasGrupo: EJEMPLO_CICLO_I.caracteristicasGrupo,
        necesidadesParticulares: EJEMPLO_CICLO_I.necesidadesParticulares,
      });
      limpiarErroresCampos(['institucionEducativa', 'nombreGrupoAula', 'edadesMeses', 'nuevaEdadMeses', 'caracteristicasGrupo']);
    } else if (p === 2) {
      updateFields({
        interesesObservados: EJEMPLO_CICLO_I.interesesObservados,
        necesidadesIdentificadas: EJEMPLO_CICLO_I.necesidadesIdentificadas,
        accionesJuegoLibre: EJEMPLO_CICLO_I.accionesJuegoLibre,
        exploracionObjetosEspacios: EJEMPLO_CICLO_I.exploracionObjetosEspacios,
        interaccionesObservadas: EJEMPLO_CICLO_I.interaccionesObservadas,
        situacionesMomentosCuidado: EJEMPLO_CICLO_I.situacionesMomentosCuidado,
      });
      limpiarErroresCampos(['interesesObservados', 'necesidadesIdentificadas']);
    } else if (p === 3) {
      const primeraComp = competenciasCicloI[0];
      const capIds = primeraComp ? primeraComp.capacities.map((c) => c.id) : [];
      if (primeraComp) {
        setCompetenciaCnebId(primeraComp.id);
        setCapacidadesCnebIds(capIds);
        guardarReferenciasCneb(primeraComp.id, capIds);
      }
      updateFields({
        enfoqueIntencionalidad: EJEMPLO_CICLO_I.enfoqueIntencionalidad,
        propositosContextuales: [...(EJEMPLO_CICLO_I.propositosContextuales || [])],
      });
    } else if (p === 4) {
      updateFields({
        espacioEducativo: EJEMPLO_CICLO_I.espacioEducativo,
        organizacionYDisposicion: EJEMPLO_CICLO_I.organizacionYDisposicion,
        materialesYObjetos: EJEMPLO_CICLO_I.materialesYObjetos,
        momentosCuidadoRelacionados: [...(EJEMPLO_CICLO_I.momentosCuidadoRelacionados || [])],
        actividadAutonomaYJuegoLibre: EJEMPLO_CICLO_I.actividadAutonomaYJuegoLibre,
        acompanamientoAdulto: EJEMPLO_CICLO_I.acompanamientoAdulto,
        criteriosObservacion: EJEMPLO_CICLO_I.criteriosObservacion,
        evidenciasEInstrumentos: EJEMPLO_CICLO_I.evidenciasEInstrumentos,
      });
      limpiarErroresCampos(['espacioEducativo', 'materialesYObjetos']);
    }
  };

  const limpiarPaso = (p: 1 | 2 | 3 | 4) => {
    if (p === 1) {
      updateFields({
        institucionEducativa: '',
        nombreGrupoAula: '',
        docente: '',
        periodo: '',
        cantidadNinos: undefined,
        fechaInicio: '',
        fechaFin: '',
        duracionReferencial: '',
        edadesMeses: [],
        caracteristicasGrupo: '',
        necesidadesParticulares: '',
      });
      setNuevaEdadMeses('');
      limpiarErroresCampos(['institucionEducativa', 'nombreGrupoAula', 'edadesMeses', 'nuevaEdadMeses', 'caracteristicasGrupo']);
    } else if (p === 2) {
      updateFields({
        interesesObservados: '',
        necesidadesIdentificadas: '',
        accionesJuegoLibre: '',
        exploracionObjetosEspacios: '',
        interaccionesObservadas: '',
        situacionesMomentosCuidado: '',
      });
      limpiarErroresCampos(['interesesObservados', 'necesidadesIdentificadas']);
    } else if (p === 3) {
      setCompetenciaCnebId('');
      setCapacidadesCnebIds([]);
      setNuevoProposito('');
      updateFields({
        referenciasCatalogoSeleccionadas: [],
        enfoqueIntencionalidad: '',
        propositosContextuales: [],
      });
    } else if (p === 4) {
      updateFields({
        espacioEducativo: '',
        organizacionYDisposicion: '',
        materialesYObjetos: '',
        momentosCuidadoRelacionados: [],
        actividadAutonomaYJuegoLibre: '',
        acompanamientoAdulto: '',
        criteriosObservacion: '',
        evidenciasEInstrumentos: '',
      });
      limpiarErroresCampos(['espacioEducativo', 'materialesYObjetos']);
    }
  };

  const obtenerErroresPaso = (p: 1 | 2 | 3 | 4): Array<{ campo: string; id: string; mensaje: string }> => {
    const lista: Array<{ campo: string; id: string; mensaje: string }> = [];
    if (p === 1) {
      if (!form.institucionEducativa.trim()) {
        lista.push({ campo: 'institucionEducativa', id: 'ctx-institucion', mensaje: 'Ingresa el nombre de la institución educativa o servicio.' });
      }
      if (!form.nombreGrupoAula.trim()) {
        lista.push({ campo: 'nombreGrupoAula', id: 'ctx-grupo', mensaje: 'Ingresa el nombre del grupo o aula.' });
      }
      if (form.edadesMeses.length === 0) {
        lista.push({ campo: 'edadesMeses', id: 'ctx-edades', mensaje: 'Selecciona al menos una edad en meses (0 a 36).' });
      }
      if (!form.caracteristicasGrupo.trim()) {
        lista.push({ campo: 'caracteristicasGrupo', id: 'ctx-caracteristicas', mensaje: 'Describe brevemente las características generales del grupo.' });
      }
    } else if (p === 2) {
      if (!form.interesesObservados.trim()) {
        lista.push({ campo: 'interesesObservados', id: 'ctx-intereses', mensaje: 'Describe al menos un interés observado en el grupo.' });
      }
      if (!form.necesidadesIdentificadas.trim()) {
        lista.push({ campo: 'necesidadesIdentificadas', id: 'ctx-necesidades', mensaje: 'Describe las necesidades identificadas desde la observación.' });
      }
    } else if (p === 4) {
      if (!form.espacioEducativo.trim()) {
        lista.push({ campo: 'espacioEducativo', id: 'ctx-espacio', mensaje: 'Describe el espacio educativo a organizar.' });
      }
      if (!form.materialesYObjetos.trim()) {
        lista.push({ campo: 'materialesYObjetos', id: 'ctx-materiales', mensaje: 'Indica los materiales y objetos que dispondrás.' });
      }
    }
    return lista;
  };

  const validarYMostrarPaso = (p: 1 | 2 | 3 | 4): boolean => {
    const lista = obtenerErroresPaso(p);
    if (lista.length === 0) {
      setErroresCampos({});
      setErrorGlobal(null);
      return true;
    }
    const mapa: Record<string, string> = {};
    for (const item of lista) mapa[item.campo] = item.mensaje;
    setErroresCampos(mapa);
    setErrorGlobal(null);
    enfocarCampo(lista[0].id);
    return false;
  };

  const irSiguiente = () => {
    if (!validarYMostrarPaso(paso)) return;
    if (paso < 4) setPaso((paso + 1) as 1 | 2 | 3 | 4);
  };

  const manejarEnvio = async () => {
    for (const p of [1, 2, 3, 4] as const) {
      const lista = obtenerErroresPaso(p);
      if (lista.length > 0) {
        setPaso(p);
        const mapa: Record<string, string> = {};
        for (const item of lista) mapa[item.campo] = item.mensaje;
        setErroresCampos(mapa);
        setErrorGlobal(null);
        enfocarCampo(lista[0].id);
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
      setErrorGlobal(check.errores.join(' '));
      return;
    }
    setErroresCampos({});
    setErrorGlobal(null);
    await onSubmit(form);
  };

  const inputCls =
    'w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-2xs';
  const textareaCls = `${inputCls} leading-relaxed resize-y`;
  const labelCls = 'block text-xs font-semibold text-[#101D49] mb-1.5';
  const inputErrorCls = (campo: string, base: string) =>
    erroresCampos[campo]
      ? `${base} border-red-500 ring-1 ring-red-500/30 focus:border-red-500 focus:ring-red-500/20`
      : base;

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
              <p className="mt-0.5 text-xs text-[#64748B] leading-relaxed">
                Organiza ambientes, materiales y experiencias que favorecen la autonomía, exploración, juego libre y momentos de cuidado.
              </p>
              {!catalog.isReady && (
                <p className="mt-1.5 inline-flex items-start gap-1.5 text-[11px] text-[#64748B] leading-snug">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#94A3B8]" />
                  <span>
                    Alineación CNEB disponible con referencias preliminares. Los estándares y desempeños por edad se mostrarán como pendientes hasta completar su verificación oficial.
                  </span>
                </p>
              )}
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
                        setErrorGlobal(null);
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
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 lg:p-6 space-y-4">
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
              {/* Barra única de ejemplo y limpieza del paso completo */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                <p className="text-xs text-[#64748B]">
                  <strong className="font-semibold text-[#101D49]">
                    Paso {paso}: {PASOS[paso - 1].titulo}
                  </strong>
                  {' · '}
                  Completa o prueba con un ejemplo solo los campos de este paso.
                </p>
                <AccionesSeccionEjemplo
                  key={`acciones-ctx-paso-${paso}`}
                  etiquetaSeccion={`Paso ${paso}: ${PASOS[paso - 1].titulo}`}
                  disabled={isGenerating}
                  tieneContenido={tieneContenidoPaso(paso)}
                  textoCargar="Cargar ejemplo del paso"
                  textoLimpiar="Limpiar paso"
                  textoConfirmar="¿Reemplazar el contenido de este paso?"
                  onCargarEjemplo={() => cargarEjemploPaso(paso)}
                  onLimpiarSeccion={() => limpiarPaso(paso)}
                />
              </div>

              {errorGlobal && (
                <div className="rounded-xl border border-red-200 bg-red-50/80 p-3.5 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorGlobal}</span>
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
                        <label htmlFor="ctx-institucion" className={labelCls}>Institución educativa o servicio *</label>
                        <input
                          id="ctx-institucion"
                          type="text"
                          className={inputErrorCls('institucionEducativa', inputCls)}
                          placeholder="Ej. Cuna Jardín N.° 028 Los Peques"
                          value={form.institucionEducativa}
                          onChange={(e) => updateField('institucionEducativa', e.target.value)}
                        />
                        {erroresCampos.institucionEducativa && (
                          <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.institucionEducativa}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="ctx-grupo" className={labelCls}>Nombre del grupo o aula *</label>
                        <input
                          id="ctx-grupo"
                          type="text"
                          className={inputErrorCls('nombreGrupoAula', inputCls)}
                          placeholder="Ej. Sala Semillitas (Grupo Mixto)"
                          value={form.nombreGrupoAula}
                          onChange={(e) => updateField('nombreGrupoAula', e.target.value)}
                        />
                        {erroresCampos.nombreGrupoAula && (
                          <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.nombreGrupoAula}</p>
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
                    className={`rounded-xl border bg-white p-4 sm:p-5 space-y-3 outline-none ${
                      erroresCampos.edadesMeses
                        ? 'border-red-500 ring-1 ring-red-500/30'
                        : 'border-[#E5EAF3]'
                    }`}
                  >
                    <div>
                      <h3 className="text-sm font-bold text-[#101D49]">
                        Edades del grupo en meses (0 a 36) *
                      </h3>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        Selecciona una o varias edades para grupos homogéneos o mixtos.
                        {' '}
                        <span className="font-semibold text-[#2457E8]">
                          {form.edadesMeses.length > 0
                            ? formatAgesMonthsLabel(form.edadesMeses)
                            : 'Sin edades seleccionadas'}
                        </span>
                      </p>
                      {erroresCampos.edadesMeses && (
                        <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.edadesMeses}</p>
                      )}
                    </div>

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

                    <div className="space-y-1 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id="ctx-nueva-edad"
                          type="number"
                          min={0}
                          max={36}
                          className={`w-44 px-3 py-2 bg-white border rounded-lg text-xs sm:text-sm text-[#101D49] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 ${
                            erroresCampos.nuevaEdadMeses
                              ? 'border-red-500 ring-1 ring-red-500/30 focus:border-red-500 focus:ring-red-500/20'
                              : 'border-[#E5EAF3] focus:border-[#2457E8] focus:ring-[#2457E8]/20'
                          }`}
                          placeholder="Otra edad (0-36)"
                          value={nuevaEdadMeses}
                          onChange={(e) => {
                            setNuevaEdadMeses(e.target.value);
                            limpiarErrorCampo('nuevaEdadMeses');
                          }}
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
                      {erroresCampos.nuevaEdadMeses && (
                        <p className="text-[11px] font-medium text-red-600">{erroresCampos.nuevaEdadMeses}</p>
                      )}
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
                    <h3 className="text-sm font-bold text-[#101D49]">Caracterización del grupo</h3>
                    <div>
                      <label htmlFor="ctx-caracteristicas" className={labelCls}>Características generales del grupo *</label>
                      <textarea
                        id="ctx-caracteristicas"
                        rows={3}
                        className={inputErrorCls('caracteristicasGrupo', textareaCls)}
                        placeholder="Describe desplazamientos, formas de comunicación, ritmos y dinámicas generales observadas..."
                        value={form.caracteristicasGrupo}
                        onChange={(e) => updateField('caracteristicasGrupo', e.target.value)}
                      />
                      {erroresCampos.caracteristicasGrupo && (
                        <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.caracteristicasGrupo}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="ctx-nec-particulares" className={labelCls}>Necesidades particulares (opcional)</label>
                      <textarea
                        id="ctx-nec-particulares"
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
                      <label htmlFor="ctx-intereses" className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                        Intereses observados *
                      </label>
                      <p className="text-[11px] text-[#64748B]">
                        Objetos, texturas, sonidos, movimientos o acciones que sostienen su curiosidad.
                      </p>
                      <textarea
                        id="ctx-intereses"
                        rows={4}
                        className={inputErrorCls('interesesObservados', textareaCls)}
                        placeholder="¿Qué objetos, texturas, sonidos, movimientos o acciones atraen su curiosidad?"
                        value={form.interesesObservados}
                        onChange={(e) => updateField('interesesObservados', e.target.value)}
                      />
                      {erroresCampos.interesesObservados && (
                        <p className="text-[11px] font-medium text-red-600">{erroresCampos.interesesObservados}</p>
                      )}
                    </div>

                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-2.5">
                      <label htmlFor="ctx-necesidades" className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                        Necesidades identificadas *
                      </label>
                      <p className="text-[11px] text-[#64748B]">
                        Apoyos emocionales, motrices, comunicativos o de ambiente observados en el grupo.
                      </p>
                      <textarea
                        id="ctx-necesidades"
                        rows={4}
                        className={inputErrorCls('necesidadesIdentificadas', textareaCls)}
                        placeholder="¿Qué apoyos emocionales, motrices, comunicativos o de ambiente requiere el grupo?"
                        value={form.necesidadesIdentificadas}
                        onChange={(e) => updateField('necesidadesIdentificadas', e.target.value)}
                      />
                      {erroresCampos.necesidadesIdentificadas && (
                        <p className="text-[11px] font-medium text-red-600">{erroresCampos.necesidadesIdentificadas}</p>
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
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[#101D49]">ALINEACIÓN CNEB</h3>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          Educación Inicial · Ciclo I · Cuna. Selecciona referencias curriculares para relacionarlas con tus observaciones.
                        </p>
                      </div>
                      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold text-amber-800">
                        Catálogo en revisión
                      </span>
                    </div>

                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-[11px] leading-relaxed text-amber-900">
                      Las denominaciones y capacidades disponibles son referencias preliminares del catálogo. La extracción de estándares y desempeños por edad aún no está verificada. No se presentarán como contenido curricular validado ni se inventarán desempeños.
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
                      <div className="space-y-3">
                        <div className="rounded-lg border border-[#E5EAF3] bg-[#F8FAFD] p-3">
                          <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Competencia seleccionada</p>
                          <p className="mt-1 text-xs font-semibold text-[#101D49]">{competenciaCnebSeleccionada.name}</p>
                          <p className="mt-1 text-[10px] text-[#64748B]">
                            Área: {competenciaCnebSeleccionada.areaName} · Referencia: {competenciaCnebSeleccionada.sourceRef?.document || 'Programa Curricular de Educación Inicial'}
                          </p>
                        </div>

                        <div>
                          <p className={labelCls}>Capacidades relacionadas</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {competenciaCnebSeleccionada.capacities.map((capacidad) => (
                              <label
                                key={capacidad.id}
                                className="flex items-start gap-2 rounded-lg border border-[#E5EAF3] bg-white p-3 text-xs text-[#334155] cursor-pointer hover:border-[#2457E8]/40"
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

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="rounded-lg border border-dashed border-[#D7DFEC] p-3">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Estándar de ciclo</p>
                            <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
                              {competenciaCnebSeleccionada.standard?.text || 'Pendiente de extracción y verificación en la fuente oficial.'}
                            </p>
                          </div>
                          <div className="rounded-lg border border-dashed border-[#D7DFEC] p-3">
                            <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Desempeños por edad</p>
                            <p className="mt-1 text-[11px] leading-relaxed text-[#64748B]">
                              {competenciaCnebSeleccionada.performancesByAge?.length
                                ? `${competenciaCnebSeleccionada.performancesByAge.length} referencias disponibles; verificar antes de utilizarlas.`
                                : 'Pendientes de extracción y cotejo. No se asignan desempeños automáticamente.'}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="rounded-lg border border-dashed border-[#D7DFEC] bg-[#FAFBFE] px-3 py-3 text-xs text-[#64748B]">
                        Selecciona una competencia para consultar sus capacidades disponibles. La selección quedará registrada como referencia curricular en revisión.
                      </p>
                    )}

                    <p className="text-[10px] text-[#64748B]">
                      Referencias seleccionadas: {(form.referenciasCatalogoSeleccionadas || []).length}. Se enviarán al generador con el estado real del catálogo.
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
                        <label htmlFor="ctx-espacio" className={labelCls}>Espacio educativo a organizar *</label>
                        <input
                          id="ctx-espacio"
                          type="text"
                          className={inputErrorCls('espacioEducativo', inputCls)}
                          placeholder="Ej. Zona de movimiento libre y exploración en piso"
                          value={form.espacioEducativo}
                          onChange={(e) => updateField('espacioEducativo', e.target.value)}
                        />
                        {erroresCampos.espacioEducativo && (
                          <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.espacioEducativo}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="ctx-organizacion" className={labelCls}>Organización y disposición (opcional)</label>
                        <input
                          id="ctx-organizacion"
                          type="text"
                          className={inputCls}
                          placeholder="Ej. Colchonetas firmes, cestos bajos accesibles..."
                          value={form.organizacionYDisposicion || ''}
                          onChange={(e) => updateField('organizacionYDisposicion', e.target.value)}
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="ctx-materiales" className={labelCls}>Materiales y objetos *</label>
                      <textarea
                        id="ctx-materiales"
                        rows={2}
                        className={inputErrorCls('materialesYObjetos', textareaCls)}
                        placeholder="Materiales naturales, cotidianos, no estructurados, sensoriales o motrices seguros para la edad..."
                        value={form.materialesYObjetos}
                        onChange={(e) => updateField('materialesYObjetos', e.target.value)}
                      />
                      {erroresCampos.materialesYObjetos && (
                        <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.materialesYObjetos}</p>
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
                    setErrorGlobal(null);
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
