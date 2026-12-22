import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  FileText,
  GraduationCap,
  Lightbulb,
  Eraser,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { NexusLogo } from './NexusLogo';
import {
  obtenerAreaCurricular,
  obtenerCapacidades,
  obtenerDesempenosPorGrado,
  obtenerMetadataCatalogo,
  obtenerCicloDeGrado,
} from '../../../lib/cneb-catalog';
import type { NivelEducativoCNEB, SeleccionCurricularPrimaria } from '../../../lib/prompts';
import { CONFIGURACION_NIVELES, OPCIONES_AREAS_PRIMARIA, OPCIONES_NIVEL, obtenerCicloNivel } from '../../../lib/curriculum/niveles-educativos';

export interface ModalConfiguradorCurricularProps {
  abierto: boolean;
  onCerrar: () => void;
  // Estado de los parámetros curriculares
  nivel: NivelEducativoCNEB;
  setNivel: (nivel: NivelEducativoCNEB) => void;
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
  isGenerating: boolean;
  bloqueoRetroalimentacionActivo: boolean;
  progresoGeneracionTexto: string | null;
  recomendacionActual?: string;
  indiceRecomendacionCarga?: number;
  totalRecomendaciones?: number;
  // Contexto opcional según la tarjeta pulsada
  tareaEnfoque?: 'pca' | 'unidad' | 'sesion' | null;
}

export const ModalConfiguradorCurricular: React.FC<ModalConfiguradorCurricularProps> = ({
  abierto,
  onCerrar,
  nivel,
  setNivel,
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
  isGenerating,
  bloqueoRetroalimentacionActivo,
  progresoGeneracionTexto,
  recomendacionActual,
  indiceRecomendacionCarga = 0,
  totalRecomendaciones = 6,
  tareaEnfoque = 'pca',
}) => {
  const [pasoActivo, setPasoActivo] = useState<1 | 2 | 3 | 4>(1);
  const [detallesDocumento, setDetallesDocumento] = useState({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
  const [competenciasSeleccionadas, setCompetenciasSeleccionadas] = useState<
    SeleccionCurricularPrimaria['competencies']
  >([]);
  const opcionesNivel = CONFIGURACION_NIVELES[nivel];
  const areaCatalogo = useMemo(() => nivel === 'Primaria' ? obtenerAreaCurricular(area) : null, [area, nivel]);
  const gradoCanonico = useMemo(() => {
    const match = grado.match(/[1-6]/);
    return match ? `${match[0]}.º` : '';
  }, [grado]);
  const metadataCatalogo = obtenerMetadataCatalogo();

  // Cada documento comienza completamente en blanco. Los ejemplos se cargan
  // solo cuando el docente los solicita explícitamente.
  useEffect(() => {
    if (!abierto) return;
    setDetallesDocumento({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
    setDiagnostico('');
    setContexto('');
    setPeriodo('');
    setInstitucion('');
    setUgel('');
    setDocente('');
    setDre('');
    setDirector('');
  }, [abierto]);

  const cargarEjemplo = () => {
    setPeriodo(tareaEnfoque === 'pca'
      ? 'Año lectivo 2026: cuatro bimestres y ocho unidades didácticas.'
      : 'Año lectivo 2026');
    if (tareaEnfoque === 'pca') {
      setDiagnostico('En la evaluación diagnóstica, los estudiantes muestran avances en la comprensión de información explícita; sin embargo, requieren fortalecer la inferencia, la argumentación y la resolución de situaciones problemáticas. Se observa disposición para aprender mediante actividades colaborativas y recursos concretos.');
      setContexto('La institución educativa se encuentra en una comunidad con actividad comercial y espacios públicos compartidos. Se identifican oportunidades para desarrollar proyectos vinculados al cuidado del ambiente, el uso responsable del agua, la convivencia democrática y la participación de las familias.');
      return;
    }

    if (tareaEnfoque === 'unidad') {
      setDetallesDocumento({
        titulo: 'Cuidamos el agua y promovemos su uso responsable',
        situacionSignificativa: 'En la comunidad se observa que algunas familias desperdician agua y no siempre practican hábitos para su cuidado. Frente a esta situación, los estudiantes investigarán cómo se utiliza el agua en su entorno y qué acciones pueden promover para protegerla. ¿Qué podemos hacer desde la escuela y el hogar para cuidar este recurso?',
        proposito: 'Que los estudiantes comprendan la importancia del agua, analicen información de su entorno y propongan acciones comunicables para promover su uso responsable.',
        duracion: '3 semanas',
        producto: 'Campaña escolar con afiches y compromisos para el uso responsable del agua.',
        criteriosEvaluacion: 'Explica con información pertinente por qué es importante cuidar el agua; propone acciones viables y comunica sus propuestas con claridad.',
        evidencia: '', instrumento: '', recursos: 'Textos informativos, recibos de agua, papelotes, colores y fichas de observación.',
      });
      return;
    }

    setDetallesDocumento({
      titulo: 'Leemos un texto informativo sobre el cuidado del agua',
      situacionSignificativa: 'Los estudiantes han identificado situaciones de desperdicio de agua en la escuela. Para comprender mejor el problema, leerán un texto informativo y localizarán ideas relevantes que les permitan proponer acciones de cuidado.',
      proposito: 'Leer un texto informativo para identificar información explícita e inferir el propósito comunicativo, utilizando estrategias de comprensión.',
      duracion: '90 minutos',
      producto: '',
      criteriosEvaluacion: 'Identifica información explícita, deduce información a partir de indicios del texto y explica el propósito comunicativo con sustento.',
      evidencia: 'Ficha de comprensión lectora resuelta y explicación oral de las ideas principales.',
      instrumento: 'Lista de cotejo',
      recursos: 'Texto informativo impreso, resaltadores, pizarra y ficha de comprensión.',
    });
  };

  const limpiarCampos = () => {
    setDetallesDocumento({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
    setDiagnostico('');
    setContexto('');
    setPeriodo('');
    setInstitucion('');
    setUgel('');
    setDocente('');
    setDre('');
    setDirector('');
  };

  const cargarEjemploInstitucional = () => {
    setInstitucion('I.E. N.° 1145 República de Colombia');
    setUgel('UGEL 05 San Juan de Lurigancho');
    setDocente('Lic. María Elena Paredes Rengifo');
    setDre('DRE Lima Metropolitana');
    setDirector('Dr. Jorge Luis Mendoza Castro');
  };

  const cargarEjemploContexto = () => {
    setDiagnostico('En la evaluación diagnóstica, los estudiantes muestran avances en la comprensión de información explícita; sin embargo, requieren fortalecer la inferencia, la argumentación y la resolución de situaciones problemáticas. Se observa disposición para aprender mediante actividades colaborativas y recursos concretos.');
    setContexto('La institución educativa se encuentra en una comunidad con actividad comercial y espacios públicos compartidos. Se identifican oportunidades para desarrollar proyectos vinculados al cuidado del ambiente, el uso responsable del agua, la convivencia democrática y la participación de las familias.');
  };

  const validarPasoActual = () => {
    if (pasoActivo === 1) {
      const datosBase = Boolean(grado.trim() && area.trim() && periodo.trim());
      if (!datosBase) return false;
      if (tareaEnfoque === 'pca') return true;
      const d = detallesDocumento;
      const camposComunes = [d.titulo, d.duracion, d.situacionSignificativa, d.proposito, d.criteriosEvaluacion, d.recursos];
      const camposEspecificos = tareaEnfoque === 'unidad'
        ? [d.producto]
        : [d.evidencia, d.instrumento];
      return [...camposComunes, ...camposEspecificos].every((value) => value.trim().length > 0);
    }
    if (pasoActivo === 2) return nivel !== 'Primaria' || seleccionValida;
    if (pasoActivo === 3) return [institucion, ugel, docente, dre, director].every((value) => value.trim().length > 0);
    if (pasoActivo === 4) return diagnostico.trim().length >= 20 && contexto.trim().length >= 20;
    return false;
  };

  useEffect(() => {
    if (!abierto || nivel !== 'Primaria' || !areaCatalogo) return;
    if (area !== areaCatalogo.nombre) {
      setArea(areaCatalogo.nombre);
    }
  }, [abierto, nivel, area, areaCatalogo, setArea]);

  useEffect(() => {
    if (!abierto) {
      setPasoActivo(1);
      setCompetenciasSeleccionadas([]);
      setDetallesDocumento({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
      return;
    }
    if (!areaCatalogo || !gradoCanonico) {
      setCompetenciasSeleccionadas([]);
      return;
    }
    // La selección inicia vacía: el docente decide explícitamente qué competencias trabajar.
    setCompetenciasSeleccionadas([]);
  }, [abierto, area, grado, areaCatalogo, gradoCanonico]);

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

  const seleccionValida = nivel !== 'Primaria' || (
    competenciasSeleccionadas.length > 0 &&
    competenciasSeleccionadas.every((competencia) => competencia.capacities.length > 0));

  const alternarCompetencia = (competencyId: string) => {
    setCompetenciasSeleccionadas((actual) =>
      actual.some((item) => item.competencyId === competencyId)
        ? actual.filter((item) => item.competencyId !== competencyId)
        : (() => {
            const competencia = areaCatalogo?.competencias.find(
              (item) => String(item.id) === competencyId,
            );
            if (!areaCatalogo || !competencia) return actual;
            const desempenos = obtenerDesempenosPorGrado(competencia, gradoCanonico);
            return [...actual, {
              catalogId: 'CNEB-PRIMARIA' as const,
              catalogVersion: String(metadataCatalogo.version ?? 'unknown'),
              areaId: areaCatalogo.id,
              competencyId,
              competencyName: competencia.nombre,
              grade: gradoCanonico,
              capacities: [...obtenerCapacidades(competencia)],
              performances: (desempenos?.registros ?? []).map((registro) => ({
                text: registro.texto,
                pdfPage: registro.pdfPage,
                sharedBySource: registro.compartidoPorFuente,
              })),
            }];
          })(),
    );
  };

  const alternarCapacidad = (competencyId: string, capacity: string) => {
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
    setCompetenciasSeleccionadas((actual) => actual.map((item) =>
      item.competencyId !== competencyId ? item : {
        ...item,
        performances: item.performances.some((value) => value.text === performance.text)
          ? item.performances.filter((value) => value.text !== performance.text)
          : [...item.performances, performance],
      },
    ));
  };

  const handleSubmit = (event: React.FormEvent) => {
    if (nivel === 'Primaria' && (!seleccionCurricular || !seleccionValida)) {
      event.preventDefault();
      return;
    }
    onSubmit(event, seleccionCurricular, detallesDocumento);
  };

  if (!abierto) return null;

  const handleNext = () => {
    if (pasoActivo < 4 && validarPasoActual()) {
      setPasoActivo((prev) => (prev + 1) as 1 | 2 | 3 | 4);
    }
  };

  const handlePrev = () => {
    if (pasoActivo > 1) setPasoActivo((prev) => (prev - 1) as 1 | 2 | 3 | 4);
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
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#2457E8]/10 text-[#2457E8] border border-[#2457E8]/20">
                  <Sparkles className="w-3 h-3 text-[#2457E8]" />
                  <span>Configuración Curricular CNEB</span>
                </span>
                {tareaEnfoque === 'unidad' && (
                  <span className="text-[10px] font-semibold text-[#00A9CF] bg-[#00A9CF]/10 px-2 py-0.5 rounded-md">
                    Enfoque: Unidad Didáctica
                  </span>
                )}
                {tareaEnfoque === 'sesion' && (
                  <span className="text-[10px] font-semibold text-[#5935D8] bg-[#5935D8]/10 px-2 py-0.5 rounded-md">
                    Enfoque: Sesión de Aprendizaje
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#101D49] font-display mt-0.5">
                {tareaEnfoque === 'unidad' ? 'Crear Unidad Didáctica' : tareaEnfoque === 'sesion' ? 'Crear Sesión de Aprendizaje' : 'Crear Planificación Curricular Anual'}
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

        {/* Navegación de cuatro pasos */}
        <div className="px-3 sm:px-6 py-2 bg-white border-b border-[#E5EAF3] flex items-center justify-between gap-2 shrink-0">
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
        </div>

        {/* Contenido del Formulario Organizado en Secciones Progresivas */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 lg:p-6 space-y-4">
          {isGenerating ? (
            <section className="h-full min-h-[360px] grid grid-cols-1 lg:grid-cols-2 gap-6 items-center max-w-5xl mx-auto py-5" aria-live="polite">
              <div className="space-y-5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2457E8]">Generación con IA</p>
                  <h3 className="mt-2 text-xl sm:text-2xl font-extrabold leading-tight text-[#101D49]">{tareaEnfoque === 'unidad' ? 'Estamos preparando tu Unidad Didáctica' : tareaEnfoque === 'sesion' ? 'Estamos preparando tu Sesión de Aprendizaje' : 'Estamos preparando tu planificación anual'}</h3>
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
          ) : <>
          {/* SECCIÓN A: CONFIGURACIÓN CURRICULAR (PASO 1) */}
          {pasoActivo === 1 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              {/* Nota informativa de generación curricular progresiva */}
              <div className="p-3.5 rounded-xl bg-[#F8FAFF] border border-[#E8EEFA] flex items-start gap-2.5 text-xs text-[#101D49]">
                <FileText className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {tareaEnfoque === 'unidad' ? 'Crea una Unidad Didáctica independiente. Selecciona el grado, área, competencias, capacidades y desempeños que desarrollarás.' : tareaEnfoque === 'sesion' ? 'Crea una Sesión de Aprendizaje independiente. Define su propósito, selección curricular y contexto pedagógico sin necesitar una Unidad o PCA previo.' : 'Organiza la planificación curricular anual y distribuye los aprendizajes del año escolar en unidades didácticas.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button type="button" disabled={isGenerating} onClick={cargarEjemplo} className="inline-flex items-center gap-2 rounded-lg border border-[#2457E8]/25 bg-[#2457E8]/5 px-3 py-2 text-xs font-semibold text-[#2457E8] hover:bg-[#2457E8]/10 disabled:opacity-50">
                  <Lightbulb className="h-3.5 w-3.5" /> Cargar ejemplo
                </button>
                <button type="button" disabled={isGenerating} onClick={limpiarCampos} className="inline-flex items-center gap-2 rounded-lg border border-[#E5EAF3] bg-white px-3 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F6F8FC] disabled:opacity-50">
                  <Eraser className="h-3.5 w-3.5" /> Limpiar campos
                </button>
              </div>

              {tareaEnfoque !== 'pca' && (
                <section className="rounded-xl border border-[#DCE5F5] bg-white p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#101D49]">{tareaEnfoque === 'unidad' ? 'Diseño de la Unidad Didáctica' : 'Diseño de la Sesión de Aprendizaje'}</h3>
                    <p className="text-[11px] text-[#64748B] mt-1">Estos datos orientarán directamente la generación del documento.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="text-xs font-semibold text-[#101D49]">Título
                      <input required value={detallesDocumento.titulo} onChange={e => setDetallesDocumento(v => ({...v, titulo:e.target.value}))} placeholder={tareaEnfoque === 'unidad' ? 'Ej. Cuidamos el agua de nuestra comunidad' : 'Ej. Leemos y comprendemos textos informativos'} className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                    </label>
                    <label className="text-xs font-semibold text-[#101D49]">Duración
                      <input required value={detallesDocumento.duracion} onChange={e => setDetallesDocumento(v => ({...v, duracion:e.target.value}))} placeholder={tareaEnfoque === 'unidad' ? 'Ej. 3 semanas' : 'Ej. 90 minutos'} className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                    </label>
                    <label className="text-xs font-semibold text-[#101D49] sm:col-span-2">{tareaEnfoque === 'unidad' ? 'Situación significativa o problemática' : 'Situación de aprendizaje'}
                      <textarea required rows={3} value={detallesDocumento.situacionSignificativa} onChange={e => setDetallesDocumento(v => ({...v, situacionSignificativa:e.target.value}))} placeholder="Describe el reto o situación contextualizada que abordarán los estudiantes." className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                    </label>
                    <label className="text-xs font-semibold text-[#101D49] sm:col-span-2">Propósito de aprendizaje
                      <textarea required rows={2} value={detallesDocumento.proposito} onChange={e => setDetallesDocumento(v => ({...v, proposito:e.target.value}))} placeholder="¿Qué aprenderán y para qué?" className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                    </label>
                    {tareaEnfoque === 'unidad' ? <>
                      <label className="text-xs font-semibold text-[#101D49]">Producto integrador
                        <input value={detallesDocumento.producto} onChange={e => setDetallesDocumento(v => ({...v, producto:e.target.value}))} placeholder="Producto o actuación final" className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                      </label>
                      <label className="text-xs font-semibold text-[#101D49]">Evidencias y criterios
                        <textarea rows={2} value={detallesDocumento.criteriosEvaluacion} onChange={e => setDetallesDocumento(v => ({...v, criteriosEvaluacion:e.target.value}))} placeholder="Evidencias y criterios que se observarán" className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                      </label>
                    </> : <>
                      <label className="text-xs font-semibold text-[#101D49]">Evidencia de aprendizaje
                        <input required value={detallesDocumento.evidencia} onChange={e => setDetallesDocumento(v => ({...v, evidencia:e.target.value}))} placeholder="Producción o actuación observable" className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                      </label>
                      <label className="text-xs font-semibold text-[#101D49]">Instrumento de evaluación
                        <input value={detallesDocumento.instrumento} onChange={e => setDetallesDocumento(v => ({...v, instrumento:e.target.value}))} placeholder="Ej. Lista de cotejo" className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                      </label>
                    </>}
                    <label className="text-xs font-semibold text-[#101D49] sm:col-span-2">Recursos y materiales
                      <input value={detallesDocumento.recursos} onChange={e => setDetallesDocumento(v => ({...v, recursos:e.target.value}))} placeholder="Materiales disponibles o necesarios" className="mt-1 w-full rounded-lg border border-[#E5EAF3] p-2.5 font-normal" />
                    </label>
                  </div>
                </section>
              )}

              {/* Nivel, grado, área y periodo */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-1">
                <div><label className="block text-xs font-bold text-[#101D49] mb-1.5">Nivel educativo</label><select value={nivel} disabled={isGenerating} onChange={(e) => { const nuevo = e.target.value as NivelEducativoCNEB; setNivel(nuevo); setGrado(CONFIGURACION_NIVELES[nuevo].grados[0]); setArea(CONFIGURACION_NIVELES[nuevo].areas[0]); }} className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm">{OPCIONES_NIVEL.map((n) => <option key={n.valor} value={n.valor}>{n.etiqueta}</option>)}</select></div>
                <div>
                  <label className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 text-[#2457E8]" />
                    <span>{nivel === 'Inicial' ? 'Edad / aula' : 'Grado educativo'}</span>
                  </label>
                  <select
                    value={grado}
                    disabled={isGenerating}
                    onChange={(e) => setGrado(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-2xs"
                  >
                    {opcionesNivel.grados.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#2457E8]" />
                    <span>Área Curricular Oficial CNEB</span>
                  </label>
                  <select
                    value={area}
                    disabled={isGenerating}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-2xs"
                  >
                    {nivel === 'Primaria'
                      ? OPCIONES_AREAS_PRIMARIA.map((opcion) => (
                          <option key={opcion.id} value={opcion.nombre}>
                            {opcion.nombre}
                          </option>
                        ))
                      : opcionesNivel.areas.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#2457E8]" />
                    <span>{tareaEnfoque === 'pca' ? 'Periodo de Planificación' : 'Periodo o año lectivo'}</span>
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={periodo}
                    onChange={(e) => setPeriodo(e.target.value)}
                    placeholder="Año Lectivo 2026 (I al IV Bimestre — 8 Unidades)"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-2xs"
                  />
                </div>
              </div>


            </div>
          )}

          {/* PASO 2: ALINEACIÓN AL CNEB */}
          {pasoActivo === 2 && (
            <div className="space-y-3 animate-in fade-in duration-200">
              {nivel !== 'Primaria' ? <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 text-sm text-blue-900"><strong>Generación pedagógica general para Educación {nivel}.</strong><p className="mt-2 text-xs leading-relaxed">En esta versión puedes continuar sin seleccionar competencias del catálogo de Primaria. La IA utilizará el nivel, grado/edad, área y contexto que proporcionaste para elaborar el documento. La auditoría curricular se realizará en una etapa posterior.</p><p className="mt-2 text-xs">Ciclo referencial: {obtenerCicloNivel(nivel, grado)}.</p></div> : <>

              <div className="rounded-xl bg-[#F8FAFF] border border-[#E8EEFA] px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#101D49]">
                <BookOpen className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                <p className="leading-relaxed">Selecciona las competencias, capacidades y desempeños que realmente trabajarás. El contenido oficial completo se conserva para la generación curricular.</p>
              </div>
              {/* ALINEACIÓN CNEB: SELECCIÓN REAL DESDE EL CATÁLOGO */}
              <section className="space-y-3 border-t border-[#E5EAF3] pt-5">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#101D49]">Alineación al CNEB</h3>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Selecciona las competencias y delimita las capacidades y desempeños que trabajará tu planificación.
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold text-[#2457E8] bg-[#2457E8]/10 rounded-full px-2.5 py-1">
                    {competenciasSeleccionadas.length} de {areaCatalogo?.competencias.length ?? 0} competencias
                  </span>
                </div>

                {!areaCatalogo ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    El área seleccionada no está disponible en el catálogo CNEB Primaria v3.8. No se puede certificar la selección curricular.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Competencias</h4>
                        <span className="text-[10px] text-[#94A3B8]">{areaCatalogo.competencias.length} disponibles</span>
                      </div>
                      <div className="max-h-48 sm:max-h-56 lg:max-h-64 overflow-y-auto space-y-1 pr-1">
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

                    <div className="rounded-xl border border-[#E5EAF3] bg-white p-3 space-y-3">
                      <h4 className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">Capacidades y desempeños</h4>
                      {competenciasSeleccionadas.length === 0 ? (
                        <div className="rounded-lg bg-[#F8FAFC] p-5 text-center text-xs text-[#64748B]">
                          Selecciona una competencia para consultar sus capacidades y desempeños.
                        </div>
                      ) : (
                        <div className="max-h-48 sm:max-h-56 lg:max-h-64 overflow-y-auto space-y-3 pr-1">
                          {competenciasSeleccionadas.map((seleccion) => {
                            const competenciaFuente = areaCatalogo.competencias.find(
                              (item) => String(item.id) === seleccion.competencyId,
                            );
                            const resultadoDesempenos = competenciaFuente
                              ? obtenerDesempenosPorGrado(competenciaFuente, gradoCanonico)
                              : undefined;
                            return (
                              <div key={seleccion.competencyId} className="space-y-2">
                                <p className="text-xs font-bold text-[#101D49]">{seleccion.competencyName}</p>
                                <div className="space-y-1.5">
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
                                <div className="border-t border-[#EEF1F6] pt-2 space-y-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Desempeños del grado</p>
                                    <span className="text-[10px] text-[#94A3B8]">{seleccion.performances.length} seleccionados</span>
                                  </div>
                                  {resultadoDesempenos?.registros.length ? (
                                    resultadoDesempenos.registros.map((registro) => {
                                      const seleccionado = seleccion.performances.some((item) => item.text === registro.texto);
                                      const value = { text: registro.texto, pdfPage: registro.pdfPage, sharedBySource: registro.compartidoPorFuente };
                                      return (
                                        <div key={`${registro.pdfPage}-${registro.texto.slice(0, 40)}`} className="rounded-lg border border-[#EEF1F6] bg-[#FCFDFF] p-2">
                                          <div className="flex items-start gap-2">
                                            <input type="checkbox" checked={seleccionado} disabled={isGenerating} onChange={() => alternarDesempeno(seleccion.competencyId, value)} className="mt-1 h-3.5 w-3.5 accent-[#2457E8] shrink-0" />
                                            <div className="min-w-0 flex-1">
                                              <p className="text-[11px] leading-relaxed text-[#475569]">{registro.texto.length > 210 ? `${registro.texto.slice(0, 210).trim()}…` : registro.texto}</p>
                                              <details className="mt-1.5">
                                                <summary className="cursor-pointer text-[10px] font-semibold text-[#2457E8]">Ver más</summary>
                                                <p className="mt-2 rounded-md bg-white p-2 text-[11px] leading-relaxed text-[#334155]">{registro.texto}</p>
                                              </details>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })
                                  ) : (
                                    <p className="text-[10px] leading-relaxed text-amber-700 bg-amber-50 rounded-lg p-2">
                                      La fuente no ofrece un desempeño individualizado recuperable para {gradoCanonico}. No se inventarán desempeños oficiales.
                                    </p>
                                  )}
                                </div>
                                {competenciasSeleccionadas.length > 1 && <div className="border-b border-[#EEF1F6] pt-1" />}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <span className="text-[#64748B]">Catálogo CNEB Primaria v{metadataCatalogo.version} · Ciclo {obtenerCicloDeGrado(gradoCanonico) ?? '—'}</span>
                  <span className={seleccionValida ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                    {seleccionValida ? 'Selección curricular válida' : 'Selecciona al menos una competencia y sus capacidades'}
                  </span>
                </div>
              </section>
              </>}
            </div>
          )}

          {/* PASO 3: INFORMACIÓN INSTITUCIONAL */}
          {pasoActivo === 3 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="p-3.5 rounded-xl bg-[#F8FAFF] border border-[#E8EEFA] flex items-start gap-2.5 text-xs text-[#101D49]">
                <Building2 className="w-4 h-4 text-[#00A9CF] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Estos datos se plasmarán automáticamente en los encabezados y pie de firmas
                  oficiales de la documentación pedagógica para su presentación ante la dirección o
                  UGEL.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button type="button" disabled={isGenerating} onClick={cargarEjemploInstitucional} className="inline-flex items-center gap-2 rounded-lg border border-[#2457E8]/25 bg-[#2457E8]/5 px-3 py-2 text-xs font-semibold text-[#2457E8] hover:bg-[#2457E8]/10 disabled:opacity-50">
                  <Lightbulb className="h-3.5 w-3.5" /> Cargar ejemplo
                </button>
                <button type="button" disabled={isGenerating} onClick={() => { setInstitucion(''); setUgel(''); setDocente(''); setDre(''); setDirector(''); }} className="inline-flex items-center gap-2 rounded-lg border border-[#E5EAF3] bg-white px-3 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F6F8FC] disabled:opacity-50">
                  <Eraser className="h-3.5 w-3.5" /> Limpiar campos
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">
                    Institución Educativa (I.E.)
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={institucion}
                    onChange={(e) => setInstitucion(e.target.value)}
                    placeholder="I.E. N.° 1145 República de Colombia"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-lg text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">UGEL</label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={ugel}
                    onChange={(e) => setUgel(e.target.value)}
                    placeholder="UGEL 05 San Juan de Lurigancho"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-lg text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">
                    Docente Responsable
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={docente}
                    onChange={(e) => setDocente(e.target.value)}
                    placeholder="Lic. María Elena Paredes Rengifo"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-lg text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">
                    DRE (Dirección Regional de Educación)
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={dre}
                    onChange={(e) => setDre(e.target.value)}
                    placeholder="DRE Lima Metropolitana"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-lg text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">
                    Director(a) de la I.E.
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={director}
                    onChange={(e) => setDirector(e.target.value)}
                    placeholder="Dr. Jorge Luis Mendoza Castro"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-lg text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* PASO 4: CONTEXTO PEDAGÓGICO */}
          {pasoActivo === 4 && (
            <div className="space-y-3 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button type="button" disabled={isGenerating} onClick={cargarEjemploContexto} className="inline-flex items-center gap-2 rounded-lg border border-[#2457E8]/25 bg-[#2457E8]/5 px-3 py-2 text-xs font-semibold text-[#2457E8] hover:bg-[#2457E8]/10 disabled:opacity-50">
                  <Lightbulb className="h-3.5 w-3.5" /> Cargar ejemplo
                </button>
                <button type="button" disabled={isGenerating} onClick={() => { setDiagnostico(''); setContexto(''); }} className="inline-flex items-center gap-2 rounded-lg border border-[#E5EAF3] bg-white px-3 py-2 text-xs font-semibold text-[#64748B] hover:bg-[#F6F8FC] disabled:opacity-50">
                  <Eraser className="h-3.5 w-3.5" /> Limpiar campos
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Diagnóstico de aprendizajes */}
              <div className="space-y-2 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:p-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                    Diagnóstico de Aprendizajes del Aula
                  </label>
                  <span className="text-[10px] text-[#64748B]">SIAGIE / Evaluación Diagnóstica</span>
                </div>
                <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#EEF1F6] text-[11px] text-[#64748B] flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="text-[#101D49] font-semibold">Tip pedagógico CNEB:</strong>{' '}
                    Describe fortalezas, necesidades de aprendizaje y aspectos que requieren
                    acompañamiento para que la IA adapte los propósitos y retos.
                  </p>
                </div>
                <textarea
                  rows={5}
                  disabled={isGenerating}
                  value={diagnostico}
                  onChange={(e) => setDiagnostico(e.target.value)}
                  placeholder="Ej.: En la evaluación diagnóstica, el 65% de estudiantes se encuentra en nivel de proceso en la competencia lectora; muestran gran entusiasmo por dinámicas participativas y requieren reforzar la inferencia textual..."
                  className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 leading-relaxed shadow-2xs"
                />
              </div>

              {/* Contexto escolar y problemática */}
              <div className="space-y-2 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:p-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                    Contexto Escolar y Problemática Local
                  </label>
                  <span className="text-[10px] text-[#64748B]">Entorno Sociocultural</span>
                </div>
                <div className="p-3 rounded-lg bg-[#FAFBFD] border border-[#EEF1F6] text-[11px] text-[#64748B] flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-[#00A9CF] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="text-[#101D49] font-semibold">
                      Para la Situación Significativa:
                    </strong>{' '}
                    Indica vivencias del entorno (ej. hábitos de cuidado ambiental, reciclaje,
                    convivencia pacífica o fechas cívicas de la comunidad).
                  </p>
                </div>
                <textarea
                  rows={5}
                  disabled={isGenerating}
                  value={contexto}
                  onChange={(e) => setContexto(e.target.value)}
                  placeholder="Ej.: La I.E. se ubica en una zona urbana con alta actividad comercial. En la comunidad se evidencia la necesidad de fortalecer hábitos de cuidado ambiental, reciclaje y convivencia armónica..."
                  className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 leading-relaxed shadow-2xs"
                />
              </div>
            </div>
            </div>
          )}


          </>}
          {/* Footer de Acciones Progresivas */}
          {!isGenerating && <div className="pt-4 border-t border-[#E5EAF3] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {pasoActivo > 1 && (
                <button
                  type="button"
                  disabled={isGenerating}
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
                  disabled={isGenerating || !validarPasoActual()}
                  onClick={handleNext}
                  className="px-4 py-2.5 bg-[#F6F8FC] hover:bg-[#E5EAF3] border border-[#E5EAF3] rounded-lg text-xs font-semibold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Siguiente paso</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              {pasoActivo === 4 && <button
                type="submit"
                disabled={isGenerating || bloqueoRetroalimentacionActivo || !seleccionValida || !validarPasoActual()}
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
                    <span>{tareaEnfoque === 'unidad' ? 'Generar Unidad Didáctica' : tareaEnfoque === 'sesion' ? 'Generar Sesión de Aprendizaje' : 'Generar Matriz PCA Anual'}</span>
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
