'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  Check,
  FileText,
  Info,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { NexusLogo } from './NexusLogo';
import { AccionesSeccionEjemplo } from './AccionesSeccionEjemplo';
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

export interface ModalPlanificacionInicialJardinProps {
  abierto: boolean;
  onCerrar: () => void;
  tipoInicial?: TipoDocumentoJardin;
  isGenerating: boolean;
  onGenerar: (payload: JardinPlanningInputV1) => Promise<void> | void;
  onCambiarNivel?: (destino: 'Primaria' | 'Secundaria', tipoActual: TipoDocumentoJardin) => void;
  onCambiarTipoDocumento?: (nuevoTipo: TipoDocumentoJardin) => void;
}

const EDADES_CICLO_II: InicialAgeCycleII[] = ['3 años', '4 años', '5 años'];
const TIPOS_DOC: Array<{ valor: TipoDocumentoJardin; etiqueta: string; descripcion: string }> = [
  { valor: 'PCA', etiqueta: 'PCA', descripcion: 'Planificación Curricular Anual' },
  { valor: 'UNIDAD', etiqueta: 'Unidad Didáctica', descripcion: 'Proyecto o unidad independiente' },
  { valor: 'SESION', etiqueta: 'Sesión', descripcion: 'Actividad diaria independiente' },
];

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
  onCambiarNivel,
  onCambiarTipoDocumento,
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

  useEffect(() => {
    if (abierto) {
      setTipoDocumento(tipoInicial);
      setPaso(1);
      setErroresCampos({});
    }
  }, [abierto, tipoInicial]);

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
  }, [areaId, edad]);

  const ejemplosJardin = useMemo(() => {
    const areaNombre = areaActual?.name || 'Personal Social';
    return {
      periodo:
        tipoDocumento === 'PCA'
          ? 'Año Lectivo 2026 (Flexible por proyectos y juego libre)'
          : 'Año Lectivo 2026',
      institucion: 'I.E.I. N.° 042 Semillitas de Luz',
      dre: 'DRE Lima Metropolitana',
      ugel: 'UGEL 05 San Juan de Lurigancho',
      docente: 'Prof. Ana Lucía Quispe Paredes',
      director: 'Lic. Rosa Elena Vargas Soto',
      contexto: `Aula de Jardín (${edad}) con niños y niñas alegres y curiosos, con acceso a patio con plantas, biblioteca infantil y sectores de juego simbólico, construcción y arte. Las familias participan activamente.`,
      necesidades: `Fortalecer la expresión oral en asamblea, la autorregulación emocional en el juego compartido y la exploración autónoma de materiales vinculados a ${areaNombre} (${edad}).`,
      titulo:
        tipoDocumento === 'PCA'
          ? `Planificación Anual — ${areaNombre} (${edad})`
          : tipoDocumento === 'UNIDAD'
            ? `Exploramos y cuidamos nuestro entorno (${edad})`
            : `Jugamos a clasificar hojas y semillas del patio (${edad})`,
      duracion: tipoDocumento === 'PCA' ? 'Año lectivo' : tipoDocumento === 'UNIDAD' ? '3 semanas' : '45 minutos',
      recursos: 'Hojas secas, cestas de mimbre, lupas plásticas, bloques de madera, crayolas gruesas.',
    };
  }, [tipoDocumento, areaActual?.name, edad]);

  if (!abierto) return null;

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

  const claseBordeCampo = (campo: string) =>
    erroresCampos[campo]
      ? `${INPUT_CLASS} border-red-500 ring-1 ring-red-500/30 focus:border-red-500 focus:ring-red-500/20`
      : INPUT_CLASS;

  const cambiarTipoDocumentoJardin = (nuevoTipo: TipoDocumentoJardin) => {
    if (nuevoTipo === tipoDocumento) return;
    setTipoDocumento(nuevoTipo);
    onCambiarTipoDocumento?.(nuevoTipo);
    setDetalles((prev) => ({
      ...prev,
      producto: nuevoTipo === 'UNIDAD' ? prev.producto : '',
      evidencia: nuevoTipo === 'SESION' ? prev.evidencia : '',
      instrumento: nuevoTipo === 'SESION' ? prev.instrumento : '',
    }));
    setErroresCampos({});
  };

  const toggleCompetencia = (compId: string) => {
    const comp = competenciasDelArea.find((c) => c.id === compId);
    if (!comp) return;
    limpiarErrorCampo('competencias');
    setSelectedCompIds((prev) => {
      if (prev.includes(compId)) {
        setCapsByComp((curr) => {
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
      return [...prev, compId];
    });
  };

  const toggleCapacidad = (compId: string, capName: string) => {
    limpiarErrorCampo('competencias');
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

  const tieneContenidoPaso = (p: 1 | 2 | 3 | 4): boolean => {
    if (p === 1) return Boolean(periodo.trim());
    if (p === 2) return selectedCompIds.length > 0 || selectedTransIds.length > 0;
    if (p === 3) return [institucion, dre, ugel, docente, director].some((v) => v.trim().length > 0);
    return Boolean(
      contexto.trim() ||
        necesidades.trim() ||
        detalles.titulo.trim() ||
        detalles.duracion.trim() ||
        detalles.recursos.trim()
    );
  };

  const cargarEjemploPaso = (p: 1 | 2 | 3 | 4) => {
    if (p === 1) {
      setPeriodo(ejemplosJardin.periodo);
      limpiarErrorCampo('periodo');
    } else if (p === 2) {
      const primera = competenciasDelArea[0];
      if (primera) {
        setSelectedCompIds([primera.id]);
        setCapsByComp({ [primera.id]: primera.capacities.map((cap) => cap.name) });
        limpiarErrorCampo('competencias');
      }
    } else if (p === 3) {
      setInstitucion(ejemplosJardin.institucion);
      setDre(ejemplosJardin.dre);
      setUgel(ejemplosJardin.ugel);
      setDocente(ejemplosJardin.docente);
      setDirector(ejemplosJardin.director);
      limpiarErroresCampos(['institucion', 'docente']);
    } else if (p === 4) {
      setContexto(ejemplosJardin.contexto);
      setNecesidades(ejemplosJardin.necesidades);
      setDetalles((v) => ({
        ...v,
        titulo: ejemplosJardin.titulo,
        duracion: ejemplosJardin.duracion,
        recursos: ejemplosJardin.recursos,
      }));
      limpiarErroresCampos(['contexto', 'necesidades']);
    }
  };

  const limpiarPaso = (p: 1 | 2 | 3 | 4) => {
    if (p === 1) {
      setPeriodo('');
      limpiarErrorCampo('periodo');
    } else if (p === 2) {
      setSelectedCompIds([]);
      setCapsByComp({});
      setSelectedTransIds([]);
      limpiarErrorCampo('competencias');
    } else if (p === 3) {
      setInstitucion('');
      setDre('');
      setUgel('');
      setDocente('');
      setDirector('');
      limpiarErroresCampos(['institucion', 'docente']);
    } else if (p === 4) {
      setContexto('');
      setNecesidades('');
      setDetalles((v) => ({ ...v, titulo: '', duracion: '', recursos: '' }));
      limpiarErroresCampos(['contexto', 'necesidades']);
    }
  };

  const obtenerErroresPaso = (p: 1 | 2 | 3 | 4): Array<{ campo: string; id: string; mensaje: string }> => {
    const lista: Array<{ campo: string; id: string; mensaje: string }> = [];
    if (p === 1) {
      if (!areaActual) lista.push({ campo: 'areaId', id: 'jardin-area', mensaje: 'Selecciona un área curricular de Ciclo II.' });
      if (!periodo.trim() || periodo.trim().length < 3) {
        lista.push({ campo: 'periodo', id: 'jardin-periodo', mensaje: 'Indica el periodo de planificación (mínimo 3 caracteres).' });
      }
    } else if (p === 2) {
      if (selectedCompIds.length === 0) {
        lista.push({ campo: 'competencias', id: 'jardin-competencias', mensaje: 'Selecciona al menos una competencia del área para continuar.' });
      } else {
        for (const id of selectedCompIds) {
          if ((capsByComp[id] || []).length === 0) {
            const c = competenciasDelArea.find((x) => x.id === id);
            lista.push({ campo: 'competencias', id: 'jardin-competencias', mensaje: `Selecciona al menos una capacidad para "${c?.name || id}".` });
            break;
          }
        }
      }
    } else if (p === 3) {
      if (!institucion.trim()) lista.push({ campo: 'institucion', id: 'jardin-institucion', mensaje: 'Indica el nombre de la I.E.I.' });
      if (!docente.trim()) lista.push({ campo: 'docente', id: 'jardin-docente', mensaje: 'Indica el nombre de la docente responsable.' });
    } else if (p === 4) {
      if (contexto.trim().length < 15) {
        lista.push({ campo: 'contexto', id: 'jardin-contexto', mensaje: 'Describe el contexto del aula (mínimo 15 caracteres).' });
      }
      if (necesidades.trim().length < 15) {
        lista.push({ campo: 'necesidades', id: 'jardin-necesidades', mensaje: 'Describe las necesidades de aprendizaje (mínimo 15 caracteres).' });
      }
    }
    return lista;
  };

  const validarYMostrarPaso = (p: 1 | 2 | 3 | 4): boolean => {
    const lista = obtenerErroresPaso(p);
    if (lista.length === 0) {
      setErroresCampos({});
      return true;
    }
    const mapa: Record<string, string> = {};
    for (const item of lista) mapa[item.campo] = item.mensaje;
    setErroresCampos(mapa);
    enfocarCampo(lista[0].id);
    return false;
  };

  const handleNext = () => {
    if (!validarYMostrarPaso(paso)) return;
    setPaso((prev) => Math.min(4, prev + 1) as 1 | 2 | 3 | 4);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const p of [1, 2, 3, 4] as const) {
      const lista = obtenerErroresPaso(p);
      if (lista.length > 0) {
        setPaso(p);
        const mapa: Record<string, string> = {};
        for (const item of lista) mapa[item.campo] = item.mensaje;
        setErroresCampos(mapa);
        enfocarCampo(lista[0].id);
        return;
      }
    }
    if (!areaActual) return;
    setErroresCampos({});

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
          const perfs = getInicialPerformancesByAge(comp.id, edad);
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
            performances: perfs.map((p) => ({
              text: p.text,
              ...(p.example ? { example: p.example } : {}),
              ...(p.printedPage ? { printedPage: p.printedPage } : {}),
              ...(p.pdfPage !== undefined ? { pdfPage: p.pdfPage } : {}),
            })),
            ...(perfs.length === 0 && abs[0]?.note ? { sourceAbsenceNote: abs[0].note } : {}),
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
                Configurador Curricular — Jardín (3, 4 y 5 años)
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] leading-relaxed">
                Crea de forma independiente tu PCA, Unidad Didáctica o Sesión de Aprendizaje usando exclusivamente el catálogo CNEB-INICIAL Ciclo II.
              </p>
              <p className="mt-1 inline-flex items-start gap-1.5 text-[11px] text-[#64748B]">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#94A3B8]" />
                <span>
                  Catálogo {catalog.catalogId} v{catalog.version} ({catalog.status}): los textos provienen del extracto oficial MINEDU (2017) y se conservan las ausencias oficiales sin fallback a Primaria.
                </span>
              </p>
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
                  onClick={() => puedeIr && setPaso(item.num)}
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
        <form noValidate onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
            {isGenerating ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-4">
                <Loader2 className="h-10 w-10 animate-spin text-[#2457E8]" />
                <div>
                  <h3 className="text-base font-bold text-[#101D49]">
                    Elaborando {tipoDocumento} de Jardín ({edad})…
                  </h3>
                  <p className="mt-1 text-xs text-[#64748B] max-w-md">
                    Alineando propósitos, juego libre, exploración e instrumentos de observación con CNEB-INICIAL Ciclo II.
                  </p>
                </div>
              </div>
            ) : (
              <>
                {paso === 1 && (
                  <div className="space-y-4">
                    {/* Barra única de ejemplo y limpieza del paso completo */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                      <p className="text-xs text-[#64748B]">
                        <strong className="font-semibold text-[#101D49]">Paso 1: Configuración</strong>
                        {' · '}
                        Completa o prueba con un ejemplo solo los campos de este paso.
                      </p>
                      <AccionesSeccionEjemplo
                        key="acciones-jardin-paso-1"
                        etiquetaSeccion="Paso 1: Configuración"
                        disabled={isGenerating}
                        tieneContenido={tieneContenidoPaso(1)}
                        textoCargar="Cargar ejemplo del paso"
                        textoLimpiar="Limpiar paso"
                        textoConfirmar="¿Reemplazar el contenido de este paso?"
                        onCargarEjemplo={() => cargarEjemploPaso(1)}
                        onLimpiarSeccion={() => limpiarPaso(1)}
                      />
                    </div>

                    {/* Selector estandarizado de Nivel (estrictamente 3 opciones) */}
                    <div className="rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#101D49]">Nivel educativo</span>
                        <div className="inline-flex items-center rounded-lg border border-[#DCE5F5] bg-white p-0.5">
                          <span className="rounded-md bg-[#2457E8] px-3 py-1 text-[11px] font-semibold text-white">
                            Inicial
                          </span>
                          {onCambiarNivel && (
                            <>
                              <button
                                type="button"
                                onClick={() => onCambiarNivel('Primaria', tipoDocumento)}
                                className="rounded-md px-3 py-1 text-[11px] font-semibold text-[#64748B] hover:text-[#101D49] cursor-pointer"
                              >
                                Primaria
                              </button>
                              <button
                                type="button"
                                onClick={() => onCambiarNivel('Secundaria', tipoDocumento)}
                                className="rounded-md px-3 py-1 text-[11px] font-semibold text-[#64748B] hover:text-[#101D49] cursor-pointer"
                              >
                                Secundaria
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-[#101D49] mb-2">
                        Tipo de documento (creación independiente)
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {TIPOS_DOC.map((t) => {
                          const activo = tipoDocumento === t.valor;
                          return (
                            <button
                              key={t.valor}
                              type="button"
                              onClick={() => cambiarTipoDocumentoJardin(t.valor)}
                              className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                                activo
                                  ? 'border-[#2457E8] bg-[#2457E8]/5 ring-1 ring-[#2457E8]/20'
                                  : 'border-[#E5EAF3] bg-white hover:border-[#2457E8]/40'
                              }`}
                            >
                              <p className="text-xs font-bold text-[#101D49]">{t.etiqueta}</p>
                              <p className="mt-0.5 text-[11px] text-[#64748B]">{t.descripcion}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-3">
                      <span className="text-xs font-bold text-[#101D49] block">Edad, área y periodo</span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div>
                          <label htmlFor="jardin-edad" className="block text-xs font-bold text-[#101D49] mb-1.5">
                            Edad del grupo (Ciclo II)
                          </label>
                          <select
                            id="jardin-edad"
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
                          <label htmlFor="jardin-area" className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                            <BookOpen className="h-3.5 w-3.5 text-[#2457E8]" />
                            <span>Área curricular CNEB-INICIAL *</span>
                          </label>
                          <select
                            id="jardin-area"
                            value={areaId}
                            onChange={(e) => {
                              setAreaId(e.target.value);
                              limpiarErrorCampo('areaId');
                            }}
                            className={claseBordeCampo('areaId')}
                          >
                            {catalog.areas.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                          {erroresCampos.areaId && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.areaId}</p>}
                        </div>

                        <div>
                          <label htmlFor="jardin-periodo" className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-[#2457E8]" />
                            <span>Periodo de planificación *</span>
                          </label>
                          <input
                            id="jardin-periodo"
                            type="text"
                            value={periodo}
                            onChange={(e) => {
                              setPeriodo(e.target.value);
                              limpiarErrorCampo('periodo');
                            }}
                            placeholder="Ej. Año Lectivo 2026 — II Bimestre"
                            className={claseBordeCampo('periodo')}
                          />
                          {erroresCampos.periodo && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.periodo}</p>}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {paso === 2 && (
                  <div className="space-y-4">
                    {/* Barra única de ejemplo y limpieza del paso completo */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                      <p className="text-xs text-[#64748B]">
                        <strong className="font-semibold text-[#101D49]">Paso 2: CNEB Inicial</strong>
                        {' · '}
                        El ejemplo selecciona la primera competencia real del área.
                      </p>
                      <AccionesSeccionEjemplo
                        key="acciones-jardin-paso-2"
                        etiquetaSeccion="Paso 2: CNEB Inicial"
                        disabled={isGenerating || competenciasDelArea.length === 0}
                        tieneContenido={tieneContenidoPaso(2)}
                        textoCargar="Cargar ejemplo del paso"
                        textoLimpiar="Limpiar paso"
                        textoConfirmar="¿Reemplazar el contenido de este paso?"
                        onCargarEjemplo={() => cargarEjemploPaso(2)}
                        onLimpiarSeccion={() => limpiarPaso(2)}
                      />
                    </div>

                    {erroresCampos.competencias && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-700">
                        {erroresCampos.competencias}
                      </p>
                    )}

                    <div
                      id="jardin-competencias"
                      tabIndex={-1}
                      className={`grid grid-cols-1 lg:grid-cols-2 gap-3.5 rounded-xl outline-none ${erroresCampos.competencias ? 'ring-1 ring-red-400 p-1' : ''}`}
                    >
                      <div className="rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <h3 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                            Competencias — {areaActual?.name} (Ciclo II) *
                          </h3>
                          <span className="text-[10px] font-semibold text-[#2457E8]">
                            {selectedCompIds.length} / {competenciasDelArea.length}
                          </span>
                        </div>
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
                                  onChange={() => toggleCompetencia(comp.id)}
                                  className="mt-0.5 h-4 w-4 accent-[#2457E8]"
                                />
                                <span className="min-w-0">
                                  <span className="block text-xs font-medium text-[#101D49]">
                                    {comp.name}
                                  </span>
                                  <span className="block text-[10px] text-[#64748B]">
                                    p. {comp.sourceRef.printedPage} / PDF {comp.sourceRef.pdfPage ?? 's/d'}
                                  </span>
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
                                    <span className="ml-1 text-[10px] text-[#64748B]">
                                      (estándar/desempeños pendientes &gt; PDF p. 210)
                                    </span>
                                  )}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      <div className="rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-3 max-h-[420px] overflow-y-auto">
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
                            const perfs = getInicialPerformancesByAge(comp.id, edad);
                            const abs = getInicialPerformanceAbsences(comp.id, edad);
                            const selectedCaps = capsByComp[compId] || [];
                            return (
                              <div key={comp.id} className="space-y-2 border-b last:border-b-0 border-[#EEF2F8] pb-3">
                                <p className="text-xs font-bold text-[#101D49]">{comp.name}</p>
                                <div className="space-y-1">
                                  {comp.capacities.map((cap) => (
                                    <label key={cap.id} className="flex items-start gap-2 text-[11px] text-[#475569] cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={selectedCaps.includes(cap.name)}
                                        onChange={() => toggleCapacidad(comp.id, cap.name)}
                                        className="mt-0.5 h-3.5 w-3.5 accent-[#2457E8]"
                                      />
                                      <span>{cap.name}</span>
                                    </label>
                                  ))}
                                </div>
                                <div className="rounded-lg bg-[#F8FAFD] border border-[#E5EAF3] p-2.5 text-[11px] text-[#334155]">
                                  <span className="block font-bold text-[#101D49] mb-0.5">
                                    Estándar de aprendizaje — Ciclo II
                                  </span>
                                  <p className="leading-relaxed">
                                    {comp.standard?.text || 'No disponible en el extracto local.'}
                                  </p>
                                </div>
                                <div className="space-y-1.5">
                                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">
                                    Desempeños de {edad} (ejemplos separados)
                                  </p>
                                  {perfs.length > 0 ? (
                                    perfs.map((perf, i) => (
                                      <div key={i} className="rounded-lg border border-[#EEF2F8] bg-[#FCFDFF] p-2 text-[11px] text-[#334155] space-y-1">
                                        <p className="leading-relaxed">{perf.text}</p>
                                        {perf.example && (
                                          <p className="text-[10.5px] italic text-[#64748B] border-l-2 border-[#CBD5E1] pl-2">
                                            Ejemplo de la fuente: {perf.example}
                                          </p>
                                        )}
                                      </div>
                                    ))
                                  ) : (
                                    <p className="rounded-lg bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-900">
                                      {abs[0]?.note || `No hay desempeño registrado en la fuente para ${edad}. No se inventará texto oficial.`}
                                    </p>
                                  )}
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
                    {/* Barra única de ejemplo y limpieza del paso completo */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                      <p className="text-xs text-[#64748B]">
                        <strong className="font-semibold text-[#101D49]">Paso 3: Institución</strong>
                        {' · '}
                        Completa o prueba con un ejemplo solo los datos de este paso.
                      </p>
                      <AccionesSeccionEjemplo
                        key="acciones-jardin-paso-3"
                        etiquetaSeccion="Paso 3: Institución"
                        disabled={isGenerating}
                        tieneContenido={tieneContenidoPaso(3)}
                        textoCargar="Cargar ejemplo del paso"
                        textoLimpiar="Limpiar paso"
                        textoConfirmar="¿Reemplazar el contenido de este paso?"
                        onCargarEjemplo={() => cargarEjemploPaso(3)}
                        onLimpiarSeccion={() => limpiarPaso(3)}
                      />
                    </div>

                    <div className="rounded-xl bg-[#F8FAFD] border border-[#E5EAF3] p-3.5 flex items-start gap-2.5 text-xs text-[#101D49]">
                      <Building2 className="h-4 w-4 text-[#00A9CF] shrink-0 mt-0.5" />
                      <p>Estos datos se incluyen en los encabezados y firmas de la planificación de Jardín.</p>
                    </div>
                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-3.5">
                      <span className="text-xs font-bold text-[#101D49] block">Datos de la I.E.I.</span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div>
                          <label htmlFor="jardin-institucion" className="block text-xs font-bold text-[#101D49] mb-1">Institución / I.E.I. *</label>
                          <input
                            id="jardin-institucion"
                            value={institucion}
                            onChange={(e) => { setInstitucion(e.target.value); limpiarErrorCampo('institucion'); }}
                            className={claseBordeCampo('institucion')}
                          />
                          {erroresCampos.institucion && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.institucion}</p>}
                        </div>
                        <div>
                          <label htmlFor="jardin-dre" className="block text-xs font-bold text-[#101D49] mb-1">DRE (opcional)</label>
                          <input id="jardin-dre" value={dre} onChange={(e) => setDre(e.target.value)} className={INPUT_CLASS} />
                        </div>
                        <div>
                          <label htmlFor="jardin-ugel" className="block text-xs font-bold text-[#101D49] mb-1">UGEL (opcional)</label>
                          <input id="jardin-ugel" value={ugel} onChange={(e) => setUgel(e.target.value)} className={INPUT_CLASS} />
                        </div>
                        <div>
                          <label htmlFor="jardin-docente" className="block text-xs font-bold text-[#101D49] mb-1">Docente responsable *</label>
                          <input
                            id="jardin-docente"
                            value={docente}
                            onChange={(e) => { setDocente(e.target.value); limpiarErrorCampo('docente'); }}
                            className={claseBordeCampo('docente')}
                          />
                          {erroresCampos.docente && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.docente}</p>}
                        </div>
                        <div>
                          <label htmlFor="jardin-director" className="block text-xs font-bold text-[#101D49] mb-1">Dirección (opcional)</label>
                          <input id="jardin-director" value={director} onChange={(e) => setDirector(e.target.value)} className={INPUT_CLASS} />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {paso === 4 && (
                  <div className="space-y-4">
                    {/* Barra única de ejemplo y limpieza del paso completo */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                      <p className="text-xs text-[#64748B]">
                        <strong className="font-semibold text-[#101D49]">Paso 4: Contexto</strong>
                        {' · '}
                        Completa o prueba con un ejemplo solo los datos de este paso.
                      </p>
                      <AccionesSeccionEjemplo
                        key="acciones-jardin-paso-4"
                        etiquetaSeccion="Paso 4: Contexto"
                        disabled={isGenerating}
                        tieneContenido={tieneContenidoPaso(4)}
                        textoCargar="Cargar ejemplo del paso"
                        textoLimpiar="Limpiar paso"
                        textoConfirmar="¿Reemplazar el contenido de este paso?"
                        onCargarEjemplo={() => cargarEjemploPaso(4)}
                        onLimpiarSeccion={() => limpiarPaso(4)}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-2">
                        <label htmlFor="jardin-contexto" className="text-xs font-bold text-[#101D49] block">Contexto del aula y comunidad *</label>
                        <textarea
                          id="jardin-contexto"
                          rows={4}
                          value={contexto}
                          onChange={(e) => { setContexto(e.target.value); limpiarErrorCampo('contexto'); }}
                          placeholder="Describe los sectores, intereses, características del patio y vínculo con las familias (mínimo 15 caracteres)."
                          className={claseBordeCampo('contexto')}
                        />
                        {erroresCampos.contexto && <p className="text-[11px] font-medium text-red-600">{erroresCampos.contexto}</p>}
                      </div>

                      <div className="rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-2">
                        <label htmlFor="jardin-necesidades" className="text-xs font-bold text-[#101D49] block">Necesidades de aprendizaje observadas *</label>
                        <textarea
                          id="jardin-necesidades"
                          rows={4}
                          value={necesidades}
                          onChange={(e) => { setNecesidades(e.target.value); limpiarErrorCampo('necesidades'); }}
                          placeholder="¿Qué aspectos observas que requieren acompañamiento en el grupo? (mínimo 15 caracteres)."
                          className={claseBordeCampo('necesidades')}
                        />
                        {erroresCampos.necesidades && <p className="text-[11px] font-medium text-red-600">{erroresCampos.necesidades}</p>}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-2.5">
                      <span className="text-xs font-bold text-[#101D49] block">Título y duración referencial (opcional)</span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="text-xs font-semibold text-[#101D49] space-y-1">
                          <span>Título</span>
                          <input
                            value={detalles.titulo}
                            onChange={(e) => setDetalles((v) => ({ ...v, titulo: e.target.value }))}
                            className={INPUT_CLASS}
                          />
                        </label>
                        <label className="text-xs font-semibold text-[#101D49] space-y-1">
                          <span>Duración referencial</span>
                          <input
                            value={detalles.duracion}
                            onChange={(e) => setDetalles((v) => ({ ...v, duracion: e.target.value }))}
                            placeholder={tipoDocumento === 'SESION' ? '45 minutos' : tipoDocumento === 'UNIDAD' ? '3 semanas' : 'Año lectivo'}
                            className={INPUT_CLASS}
                          />
                        </label>
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-3.5 space-y-2">
                      <label htmlFor="jardin-recursos" className="text-xs font-bold text-[#101D49] block">Recursos y materiales disponibles (opcional)</label>
                      <input
                        id="jardin-recursos"
                        value={detalles.recursos}
                        onChange={(e) => setDetalles((v) => ({ ...v, recursos: e.target.value }))}
                        placeholder="Bloques de madera, cuentos, elementos naturales, sector del hogar..."
                        className={INPUT_CLASS}
                      />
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
