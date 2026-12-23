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
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { NexusLogo } from './NexusLogo';
import { AccionesSeccionEjemplo } from './AccionesSeccionEjemplo';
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
  isGenerating,
  bloqueoRetroalimentacionActivo,
  progresoGeneracionTexto,
  recomendacionActual,
  indiceRecomendacionCarga = 0,
  totalRecomendaciones = 6,
  tareaEnfoque = 'pca',
}) => {
  const [pasoActivo, setPasoActivo] = useState<1 | 2 | 3 | 4>(1);
  const [tipoLocal, setTipoLocal] = useState<'pca' | 'unidad' | 'sesion'>(tareaEnfoque || 'pca');
  const [erroresCampos, setErroresCampos] = useState<Record<string, string>>({});
  const [detallesDocumento, setDetallesDocumento] = useState({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
  const [competenciasSeleccionadas, setCompetenciasSeleccionadas] = useState<
    SeleccionCurricularPrimaria['competencies']
  >([]);
  const tipoActual = onCambiarTipoDocumento ? (tareaEnfoque || 'pca') : tipoLocal;
  const opcionesNivel = CONFIGURACION_NIVELES[nivel];
  const areaCatalogo = useMemo(
    () => (nivel === 'Primaria' ? obtenerAreaCurricular(area) : null),
    [area, nivel]
  );
  const gradoCanonico = useMemo(() => {
    if (nivel !== 'Primaria') return '';
    const match = grado.match(/\b([1-6])\s*[.°º]?\s*de\s*Primaria\b/i) || grado.match(/^\s*([1-6])[.°º]?\s*$/);
    return match ? `${match[1]}.º` : '';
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
    setDetallesDocumento({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
    setErroresCampos({});
    setDiagnostico('');
    setContexto('');
    setPeriodo('');
    setInstitucion('');
    setUgel('');
    setDocente('');
    setDre('');
    setDirector('');
  }, [abierto]);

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

  const ejemplosSeccion = useMemo(() => {
    const esSecundaria = nivel === 'Secundaria';
    const areaTexto = area?.trim() || (esSecundaria ? 'el área curricular' : 'Comunicación');
    const gradoTexto = grado?.trim() || (esSecundaria ? '1.° de Secundaria' : '4.° de Primaria');
    const sufijoNivel = esSecundaria ? 'estudiantes de secundaria' : 'estudiantes';

    return {
      periodo:
        tipoActual === 'pca'
          ? 'Año lectivo 2026: cuatro bimestres y ocho unidades didácticas.'
          : 'Año lectivo 2026',
      titulo:
        tipoActual === 'unidad'
          ? esSecundaria
            ? `Investigamos el uso sostenible del agua desde ${areaTexto}`
            : 'Cuidamos el agua y promovemos su uso responsable'
          : esSecundaria
            ? `Analizamos fuentes sobre el uso sostenible del agua (${gradoTexto})`
            : 'Leemos un texto informativo sobre el cuidado del agua',
      duracion: tipoActual === 'unidad' ? '3 semanas' : '90 minutos',
      situacionSignificativa:
        tipoActual === 'unidad'
          ? `En la comunidad se observa el uso ineficiente del agua en distintos espacios. Frente a esta situación, los ${sufijoNivel} de ${gradoTexto} investigarán cómo se utiliza el agua en su entorno y qué acciones sostenibles pueden promover. ¿Qué podemos hacer desde la escuela y el hogar para cuidar este recurso?`
          : `Los ${sufijoNivel} de ${gradoTexto} han identificado situaciones de desperdicio de agua en la escuela. Para comprender mejor el problema, analizarán una fuente pertinente en ${areaTexto} y recogerán ideas clave que fundamenten acciones de mejora.`,
      proposito:
        tipoActual === 'unidad'
          ? `Que los ${sufijoNivel} comprendan la importancia del agua en ${areaTexto}, analicen información de su entorno y propongan acciones comunicables para su uso responsable.`
          : `Analizar información relevante sobre el cuidado del agua en ${areaTexto} para sustentar conclusiones con evidencias.`,
      producto: esSecundaria
        ? 'Informe breve y campaña escolar con propuestas de uso sostenible del agua.'
        : 'Campaña escolar con afiches y compromisos para el uso responsable del agua.',
      criteriosEvaluacion:
        'Explica con información pertinente por qué es importante cuidar el agua; propone acciones viables y sustenta sus ideas con claridad.',
      evidencia: esSecundaria
        ? 'Organizador gráfico con evidencias de la fuente y sustentación oral de conclusiones.'
        : 'Ficha de comprensión resuelta y explicación oral de las ideas principales.',
      instrumento: esSecundaria ? 'Rúbrica analítica' : 'Lista de cotejo',
      recursos: esSecundaria
        ? 'Textos y fuentes estadísticas impresas, papelotes, fichas de análisis y recursos digitales del aula.'
        : 'Textos informativos, recibos de agua, papelotes, colores y fichas de observación.',
      institucion: 'I.E. N.° 1145 República de Colombia',
      ugel: 'UGEL 05 San Juan de Lurigancho',
      docente: 'Lic. María Elena Paredes Rengifo',
      dre: 'DRE Lima Metropolitana',
      director: 'Dr. Jorge Luis Mendoza Castro',
      diagnostico: `En la evaluación diagnóstica de ${areaTexto} (${gradoTexto}), los ${sufijoNivel} muestran avances en la comprensión de información explícita; sin embargo, requieren fortalecer la inferencia, la argumentación y la resolución de situaciones problemáticas. Se observa disposición para aprender mediante actividades colaborativas.`,
      contexto:
        'La institución educativa se encuentra en una comunidad con actividad comercial y espacios públicos compartidos. Se identifican oportunidades para desarrollar proyectos vinculados al cuidado del ambiente, el uso responsable del agua, la convivencia democrática y la participación de las familias.',
    };
  }, [nivel, grado, area, tipoActual]);

  const obtenerErroresPaso = (paso: 1 | 2 | 3 | 4): Array<{ campo: string; id: string; mensaje: string }> => {
    const lista: Array<{ campo: string; id: string; mensaje: string }> = [];
    if (paso === 1) {
      if (tipoActual !== 'pca') {
        if (!detallesDocumento.titulo.trim()) lista.push({ campo: 'titulo', id: 'cfg-titulo', mensaje: 'Ingresa un título para el documento.' });
        if (!detallesDocumento.duracion.trim()) lista.push({ campo: 'duracion', id: 'cfg-duracion', mensaje: 'Indica la duración estimada.' });
        if (!detallesDocumento.situacionSignificativa.trim()) lista.push({ campo: 'situacionSignificativa', id: 'cfg-situacion', mensaje: 'Describe la situación significativa o de aprendizaje.' });
        if (!detallesDocumento.proposito.trim()) lista.push({ campo: 'proposito', id: 'cfg-proposito', mensaje: 'Indica el propósito de aprendizaje.' });
        if (tipoActual === 'unidad' && !detallesDocumento.producto.trim()) {
          lista.push({ campo: 'producto', id: 'cfg-producto', mensaje: 'Indica el producto integrador de la unidad.' });
        }
        if (tipoActual === 'sesion') {
          if (!detallesDocumento.evidencia.trim()) lista.push({ campo: 'evidencia', id: 'cfg-evidencia', mensaje: 'Indica la evidencia observable.' });
          if (!detallesDocumento.instrumento.trim()) lista.push({ campo: 'instrumento', id: 'cfg-instrumento', mensaje: 'Indica el instrumento de evaluación.' });
        }
        if (!detallesDocumento.criteriosEvaluacion.trim()) lista.push({ campo: 'criteriosEvaluacion', id: 'cfg-criterios', mensaje: 'Define los criterios de evaluación.' });
        if (!detallesDocumento.recursos.trim()) lista.push({ campo: 'recursos', id: 'cfg-recursos', mensaje: 'Indica los recursos y materiales disponibles.' });
      }
      if (!grado.trim()) lista.push({ campo: 'grado', id: 'cfg-grado', mensaje: 'Selecciona un grado educativo.' });
      if (!area.trim()) lista.push({ campo: 'area', id: 'cfg-area', mensaje: 'Selecciona un área curricular.' });
      if (!periodo.trim()) lista.push({ campo: 'periodo', id: 'cfg-periodo', mensaje: 'Indica el periodo de planificación.' });
    } else if (paso === 2) {
      if (nivel === 'Primaria') {
        if (!areaCatalogo) {
          lista.push({ campo: 'competencias', id: 'cfg-competencias', mensaje: 'Selecciona un área válida del catálogo CNEB Primaria.' });
        } else if (competenciasSeleccionadas.length === 0) {
          lista.push({ campo: 'competencias', id: 'cfg-competencias', mensaje: 'Selecciona al menos una competencia del catálogo CNEB.' });
        } else if (competenciasSeleccionadas.some((c) => c.capacities.length === 0)) {
          lista.push({ campo: 'competencias', id: 'cfg-competencias', mensaje: 'Cada competencia seleccionada debe incluir al menos una capacidad.' });
        }
      }
    } else if (paso === 3) {
      if (!institucion.trim()) lista.push({ campo: 'institucion', id: 'cfg-institucion', mensaje: 'Ingresa el nombre de la Institución Educativa.' });
      if (!ugel.trim()) lista.push({ campo: 'ugel', id: 'cfg-ugel', mensaje: 'Ingresa la UGEL correspondiente.' });
      if (!docente.trim()) lista.push({ campo: 'docente', id: 'cfg-docente', mensaje: 'Ingresa el nombre del docente responsable.' });
      if (!dre.trim()) lista.push({ campo: 'dre', id: 'cfg-dre', mensaje: 'Ingresa la DRE correspondiente.' });
      if (!director.trim()) lista.push({ campo: 'director', id: 'cfg-director', mensaje: 'Ingresa el nombre del director(a) de la I.E.' });
    } else if (paso === 4) {
      if (diagnostico.trim().length < 20) {
        lista.push({ campo: 'diagnostico', id: 'cfg-diagnostico', mensaje: 'Describe el diagnóstico de aprendizajes (mínimo 20 caracteres).' });
      }
      if (contexto.trim().length < 20) {
        lista.push({ campo: 'contexto', id: 'cfg-contexto', mensaje: 'Describe el contexto escolar y local (mínimo 20 caracteres).' });
      }
    }
    return lista;
  };

  const validarYMostrarPaso = (paso: 1 | 2 | 3 | 4): boolean => {
    const lista = obtenerErroresPaso(paso);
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

  const claseBordeCampo = (campo: string, base: string) =>
    erroresCampos[campo]
      ? `${base} border-red-500 ring-1 ring-red-500/30 focus:border-red-500 focus:ring-red-500/20`
      : `${base} border-[#E5EAF3] focus:border-[#2457E8] focus:ring-[#2457E8]/20`;

  useEffect(() => {
    if (!abierto || nivel !== 'Primaria') return;
    if (!grado || !CONFIGURACION_NIVELES.Primaria.grados.includes(grado)) {
      setGrado(CONFIGURACION_NIVELES.Primaria.grados[0]);
    }
    if (areaCatalogo) {
      if (area !== areaCatalogo.nombre) {
        setArea(areaCatalogo.nombre);
      }
      return;
    }
    // Si quedó un área incompatible heredada de Inicial/Secundaria, reinicializar
    // de forma explícita al abrir el configurador de Primaria.
    setCompetenciasSeleccionadas([]);
    setArea(OPCIONES_AREAS_PRIMARIA[0].nombre);
  }, [abierto, nivel, area, grado, areaCatalogo, setArea, setGrado]);

  useEffect(() => {
    if (!abierto) {
      setPasoActivo(1);
      setCompetenciasSeleccionadas([]);
      setErroresCampos({});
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
    limpiarErrorCampo('competencias');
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
    setCompetenciasSeleccionadas((actual) => actual.map((item) =>
      item.competencyId !== competencyId ? item : {
        ...item,
        performances: item.performances.some((value) => value.text === performance.text)
          ? item.performances.filter((value) => value.text !== performance.text)
          : [...item.performances, performance],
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
    if (paso === 2) return competenciasSeleccionadas.length > 0;
    if (paso === 3) return [institucion, ugel, docente, dre, director].some((v) => v.trim().length > 0);
    return Boolean(diagnostico.trim() || contexto.trim());
  };

  const cargarEjemploPaso = (paso: 1 | 2 | 3 | 4) => {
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
      limpiarErroresCampos(['periodo', 'titulo', 'duracion', 'situacionSignificativa', 'proposito', 'producto', 'evidencia', 'instrumento', 'criteriosEvaluacion', 'recursos']);
    } else if (paso === 2) {
      if (nivel === 'Primaria' && areaCatalogo && gradoCanonico && areaCatalogo.competencias[0]) {
        const comp = areaCatalogo.competencias[0];
        const desempenos = obtenerDesempenosPorGrado(comp, gradoCanonico);
        setCompetenciasSeleccionadas([{
          catalogId: 'CNEB-PRIMARIA',
          catalogVersion: String(metadataCatalogo.version ?? 'unknown'),
          areaId: areaCatalogo.id,
          competencyId: String(comp.id),
          competencyName: comp.nombre,
          grade: gradoCanonico,
          capacities: [...obtenerCapacidades(comp)],
          performances: (desempenos?.registros ?? []).map((registro) => ({
            text: registro.texto,
            pdfPage: registro.pdfPage,
            sharedBySource: registro.compartidoPorFuente,
          })),
        }]);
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
      limpiarErroresCampos(['diagnostico', 'contexto']);
    }
  };

  const limpiarPaso = (paso: 1 | 2 | 3 | 4) => {
    if (paso === 1) {
      setPeriodo('');
      if (tipoActual !== 'pca') {
        setDetallesDocumento({ titulo: '', situacionSignificativa: '', proposito: '', duracion: '', producto: '', criteriosEvaluacion: '', evidencia: '', instrumento: '', recursos: '' });
      }
      limpiarErroresCampos(['periodo', 'titulo', 'duracion', 'situacionSignificativa', 'proposito', 'producto', 'evidencia', 'instrumento', 'criteriosEvaluacion', 'recursos']);
    } else if (paso === 2) {
      setCompetenciasSeleccionadas([]);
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
      limpiarErroresCampos(['diagnostico', 'contexto']);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    if (!validarYMostrarPaso(4)) {
      event.preventDefault();
      return;
    }
    if (nivel === 'Primaria' && (!seleccionCurricular || !seleccionValida)) {
      event.preventDefault();
      setPasoActivo(2);
      setErroresCampos({ competencias: 'Selecciona al menos una competencia y una capacidad en el catálogo CNEB Primaria.' });
      enfocarCampo('cfg-competencias');
      return;
    }
    onSubmit(event, seleccionCurricular, detallesDocumento);
  };

  if (!abierto) return null;

  const handleNext = () => {
    if (pasoActivo < 4 && validarYMostrarPaso(pasoActivo)) {
      setPasoActivo((prev) => (prev + 1) as 1 | 2 | 3 | 4);
    }
  };

  const handlePrev = () => {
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
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#2457E8]/10 text-[#2457E8] border border-[#2457E8]/20">
                  <Sparkles className="w-3 h-3 text-[#2457E8]" />
                  <span>Configuración Curricular CNEB</span>
                </span>
                {tipoActual === 'unidad' && (
                  <span className="text-[10px] font-semibold text-[#00A9CF] bg-[#00A9CF]/10 px-2 py-0.5 rounded-md">
                    Enfoque: Unidad Didáctica
                  </span>
                )}
                {tipoActual === 'sesion' && (
                  <span className="text-[10px] font-semibold text-[#5935D8] bg-[#5935D8]/10 px-2 py-0.5 rounded-md">
                    Enfoque: Sesión de Aprendizaje
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#101D49] font-display mt-0.5">
                {tipoActual === 'unidad' ? 'Crear Unidad Didáctica' : tipoActual === 'sesion' ? 'Crear Sesión de Aprendizaje' : 'Crear Planificación Curricular Anual'}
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
        <form noValidate onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 lg:p-6 space-y-4">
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
          ) : <>
          {/* SECCIÓN A: CONFIGURACIÓN CURRICULAR (PASO 1) */}
          {pasoActivo === 1 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              {/* Barra única de ejemplo y limpieza del paso completo */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                <p className="text-xs text-[#64748B]">
                  <strong className="font-semibold text-[#101D49]">Paso 1: Configuración curricular</strong>
                  {' · '}
                  Completa o prueba con un ejemplo solo los campos de este paso.
                </p>
                <AccionesSeccionEjemplo
                  key="acciones-cfg-paso-1"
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

              {/* Selector secundario de tipo de documento */}
              <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#101D49]">Tipo de documento</span>
                  <span className="text-[11px] text-[#64748B]">Puedes cambiarlo sin perder el nivel educativo seleccionado</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {([
                    { valor: 'pca', etiqueta: 'PCA', desc: 'Planificación Curricular Anual' },
                    { valor: 'unidad', etiqueta: 'Unidad Didáctica', desc: 'Unidad independiente del nivel' },
                    { valor: 'sesion', etiqueta: 'Sesión', desc: 'Sesión de aprendizaje independiente' },
                  ] as const).map((opt) => {
                    const activo = tipoActual === opt.valor;
                    return (
                      <button
                        key={opt.valor}
                        type="button"
                        disabled={isGenerating}
                        onClick={() => cambiarTipoDocumentoInterno(opt.valor)}
                        className={`rounded-xl border p-3 text-left transition cursor-pointer disabled:opacity-50 ${
                          activo
                            ? 'border-[#2457E8] bg-[#2457E8]/5 ring-1 ring-[#2457E8]/20'
                            : 'border-[#E5EAF3] bg-white hover:border-[#2457E8]/40'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#101D49]">{opt.etiqueta}</p>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Nota informativa de generación curricular progresiva */}
              <div className="p-3.5 rounded-xl bg-[#F8FAFF] border border-[#E8EEFA] flex items-start gap-2.5 text-xs text-[#101D49]">
                <FileText className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {tipoActual === 'unidad' ? 'Crea una Unidad Didáctica independiente. Selecciona el grado, área, competencias, capacidades y desempeños que desarrollarás.' : tipoActual === 'sesion' ? 'Crea una Sesión de Aprendizaje independiente. Define su propósito, selección curricular y contexto pedagógico sin necesitar una Unidad o PCA previo.' : 'Organiza la planificación curricular anual y distribuye los aprendizajes del año escolar en unidades didácticas.'}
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
                    <select id="cfg-nivel" value={nivel} disabled={isGenerating} onChange={(e) => {
                      const nuevo = e.target.value as NivelEducativoCNEB;
                      setCompetenciasSeleccionadas([]);
                      setErroresCampos({});
                      if (onCambiarNivel) {
                        const tipoEnum = tipoActual === 'unidad' ? 'UNIDAD' : tipoActual === 'sesion' ? 'SESION' : 'PCA';
                        onCambiarNivel(nuevo, tipoEnum);
                        return;
                      }
                      setNivel(nuevo);
                      setGrado(CONFIGURACION_NIVELES[nuevo].grados[0]);
                      setArea(CONFIGURACION_NIVELES[nuevo].areas[0]);
                    }} className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20">{OPCIONES_NIVEL.map((n) => <option key={n.valor} value={n.valor}>{n.etiqueta}</option>)}</select>
                  </div>
                  <div>
                    <label htmlFor="cfg-grado" className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                      <GraduationCap className="w-4 h-4 text-[#2457E8]" />
                      <span>Grado educativo *</span>
                    </label>
                    <select
                      id="cfg-grado"
                      value={grado}
                      disabled={isGenerating}
                      onChange={(e) => { setGrado(e.target.value); limpiarErrorCampo('grado'); }}
                      className={claseBordeCampo('grado', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 transition-all shadow-2xs')}
                    >
                      {opcionesNivel.grados.map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                    {erroresCampos.grado && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.grado}</p>}
                  </div>

                  <div>
                    <label htmlFor="cfg-area" className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#2457E8]" />
                      <span>Área Curricular Oficial CNEB *</span>
                    </label>
                    <select
                      id="cfg-area"
                      value={area}
                      disabled={isGenerating}
                      onChange={(e) => { setArea(e.target.value); limpiarErrorCampo('area'); }}
                      className={claseBordeCampo('area', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 transition-all shadow-2xs')}
                    >
                      {nivel === 'Primaria'
                        ? (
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
                        )
                        : opcionesNivel.areas.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                    {erroresCampos.area && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.area}</p>}
                  </div>

                  <div>
                    <label htmlFor="cfg-periodo" className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#2457E8]" />
                      <span>{tipoActual === 'pca' ? 'Periodo de Planificación *' : 'Periodo o año lectivo *'}</span>
                    </label>
                    <input
                      id="cfg-periodo"
                      type="text"
                      disabled={isGenerating}
                      value={periodo}
                      onChange={(e) => { setPeriodo(e.target.value); limpiarErrorCampo('periodo'); }}
                      placeholder="Año Lectivo 2026 (I al IV Bimestre — 8 Unidades)"
                      className={claseBordeCampo('periodo', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs sm:text-sm text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 transition-all shadow-2xs')}
                    />
                    {erroresCampos.periodo && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.periodo}</p>}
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
                      <input id="cfg-titulo" value={detallesDocumento.titulo} onChange={e => { setDetallesDocumento(v => ({...v, titulo: e.target.value})); limpiarErrorCampo('titulo'); }} placeholder={tipoActual === 'unidad' ? 'Ej. Cuidamos el agua de nuestra comunidad' : 'Ej. Leemos y comprendemos textos informativos'} className={claseBordeCampo('titulo', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                      {erroresCampos.titulo && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.titulo}</p>}
                    </div>
                    <div>
                      <label htmlFor="cfg-duracion" className="block text-xs font-bold text-[#101D49] mb-1">Duración *</label>
                      <input id="cfg-duracion" value={detallesDocumento.duracion} onChange={e => { setDetallesDocumento(v => ({...v, duracion: e.target.value})); limpiarErrorCampo('duracion'); }} placeholder={tipoActual === 'unidad' ? 'Ej. 3 semanas' : 'Ej. 90 minutos'} className={claseBordeCampo('duracion', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                      {erroresCampos.duracion && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.duracion}</p>}
                    </div>
                  </div>

                  {/* Situación significativa */}
                  <div>
                    <label htmlFor="cfg-situacion" className="block text-xs font-bold text-[#101D49] mb-1">{tipoActual === 'unidad' ? 'Situación significativa o problemática *' : 'Situación de aprendizaje *'}</label>
                    <textarea id="cfg-situacion" rows={3} value={detallesDocumento.situacionSignificativa} onChange={e => { setDetallesDocumento(v => ({...v, situacionSignificativa: e.target.value})); limpiarErrorCampo('situacionSignificativa'); }} placeholder="Describe el reto o situación contextualizada que abordarán los estudiantes." className={claseBordeCampo('situacionSignificativa', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                    {erroresCampos.situacionSignificativa && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.situacionSignificativa}</p>}
                  </div>

                  {/* Propósito de aprendizaje */}
                  <div>
                    <label htmlFor="cfg-proposito" className="block text-xs font-bold text-[#101D49] mb-1">Propósito de aprendizaje *</label>
                    <textarea id="cfg-proposito" rows={2} value={detallesDocumento.proposito} onChange={e => { setDetallesDocumento(v => ({...v, proposito: e.target.value})); limpiarErrorCampo('proposito'); }} placeholder="¿Qué aprenderán y para qué?" className={claseBordeCampo('proposito', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                    {erroresCampos.proposito && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.proposito}</p>}
                  </div>

                  {/* Criterios / Producto / Evidencias */}
                  {tipoActual === 'unidad' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="cfg-producto" className="block text-xs font-bold text-[#101D49] mb-1">Producto integrador *</label>
                        <input id="cfg-producto" value={detallesDocumento.producto} onChange={e => { setDetallesDocumento(v => ({...v, producto: e.target.value})); limpiarErrorCampo('producto'); }} placeholder="Producto o actuación final" className={claseBordeCampo('producto', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                        {erroresCampos.producto && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.producto}</p>}
                      </div>
                      <div>
                        <label htmlFor="cfg-criterios" className="block text-xs font-bold text-[#101D49] mb-1">Criterios de evaluación *</label>
                        <textarea id="cfg-criterios" rows={2} value={detallesDocumento.criteriosEvaluacion} onChange={e => { setDetallesDocumento(v => ({...v, criteriosEvaluacion: e.target.value})); limpiarErrorCampo('criteriosEvaluacion'); }} placeholder="Evidencias y criterios que se observarán" className={claseBordeCampo('criteriosEvaluacion', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                        {erroresCampos.criteriosEvaluacion && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.criteriosEvaluacion}</p>}
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-2.5">
                        <div>
                          <label htmlFor="cfg-evidencia" className="block text-xs font-bold text-[#101D49] mb-1">Evidencia de aprendizaje *</label>
                          <input id="cfg-evidencia" value={detallesDocumento.evidencia} onChange={e => { setDetallesDocumento(v => ({...v, evidencia: e.target.value})); limpiarErrorCampo('evidencia'); }} placeholder="Producción o actuación observable" className={claseBordeCampo('evidencia', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                          {erroresCampos.evidencia && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.evidencia}</p>}
                        </div>
                        <div>
                          <label htmlFor="cfg-instrumento" className="block text-xs font-bold text-[#101D49] mb-1">Instrumento de evaluación *</label>
                          <input id="cfg-instrumento" value={detallesDocumento.instrumento} onChange={e => { setDetallesDocumento(v => ({...v, instrumento: e.target.value})); limpiarErrorCampo('instrumento'); }} placeholder="Ej. Lista de cotejo" className={claseBordeCampo('instrumento', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                          {erroresCampos.instrumento && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.instrumento}</p>}
                        </div>
                      </div>
                      <div>
                        <label htmlFor="cfg-criterios" className="block text-xs font-bold text-[#101D49] mb-1">Criterios de evaluación *</label>
                        <textarea id="cfg-criterios" rows={4} value={detallesDocumento.criteriosEvaluacion} onChange={e => { setDetallesDocumento(v => ({...v, criteriosEvaluacion: e.target.value})); limpiarErrorCampo('criteriosEvaluacion'); }} placeholder="Criterios que orientarán la valoración de la evidencia" className={claseBordeCampo('criteriosEvaluacion', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                        {erroresCampos.criteriosEvaluacion && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.criteriosEvaluacion}</p>}
                      </div>
                    </div>
                  )}

                  {/* Recursos y materiales */}
                  <div>
                    <label htmlFor="cfg-recursos" className="block text-xs font-bold text-[#101D49] mb-1">Recursos y materiales *</label>
                    <input id="cfg-recursos" value={detallesDocumento.recursos} onChange={e => { setDetallesDocumento(v => ({...v, recursos: e.target.value})); limpiarErrorCampo('recursos'); }} placeholder="Materiales disponibles o necesarios" className={claseBordeCampo('recursos', 'w-full rounded-lg border bg-white p-2.5 text-xs text-[#101D49] focus:outline-none focus:ring-2')} />
                    {erroresCampos.recursos && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.recursos}</p>}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* PASO 2: ALINEACIÓN AL CNEB */}
          {pasoActivo === 2 && (
            <div className="space-y-3 animate-in fade-in duration-200">
              {nivel !== 'Primaria' ? <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 text-sm text-blue-900"><strong>Generación pedagógica para Educación {nivel}.</strong><p className="mt-2 text-xs leading-relaxed">Educación {nivel} no reutiliza el catálogo oficial de Primaria (<code>CNEB-PRIMARIA v3.8</code>). La planificación empleará únicamente el nivel, grado, área y contexto seleccionados hasta incorporar la auditoría oficial de {nivel}.</p><p className="mt-2 text-xs">Ciclo referencial: {obtenerCicloNivel(nivel, grado)}.</p></div> : <>

              {/* Barra única de ejemplo y limpieza del paso completo (solo catálogo real Primaria) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                <p className="text-xs text-[#64748B]">
                  <strong className="font-semibold text-[#101D49]">Paso 2: Alineación al CNEB</strong>
                  {' · '}
                  El ejemplo selecciona una competencia real del catálogo oficial.
                </p>
                <AccionesSeccionEjemplo
                  key="acciones-cfg-paso-2"
                  etiquetaSeccion="Paso 2: Alineación CNEB"
                  disabled={isGenerating || !areaCatalogo || !gradoCanonico || !areaCatalogo.competencias.length}
                  tieneContenido={tieneContenidoPaso(2)}
                  textoCargar="Cargar ejemplo del paso"
                  textoLimpiar="Limpiar paso"
                  textoConfirmar="¿Reemplazar el contenido de este paso?"
                  onCargarEjemplo={() => cargarEjemploPaso(2)}
                  onLimpiarSeccion={() => limpiarPaso(2)}
                />
              </div>

              <div className="rounded-xl bg-[#F8FAFF] border border-[#E8EEFA] px-3.5 py-3 flex items-start gap-2.5 text-xs text-[#101D49]">
                <BookOpen className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                <p className="leading-relaxed">Selecciona las competencias, capacidades y desempeños que realmente trabajarás. El contenido oficial completo se conserva para la generación curricular.</p>
              </div>
              {/* ALINEACIÓN CNEB: SELECCIÓN REAL DESDE EL CATÁLOGO */}
              <section
                id="cfg-competencias"
                tabIndex={-1}
                className={`space-y-3 rounded-xl border p-4 outline-none ${erroresCampos.competencias ? 'border-red-500 ring-1 ring-red-500/30 bg-red-50/20' : 'border-[#E5EAF3] bg-white'}`}
              >
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#101D49]">Alineación al CNEB *</h3>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      Selecciona las competencias y delimita las capacidades y desempeños que trabajará tu planificación.
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold text-[#2457E8] bg-[#2457E8]/10 rounded-full px-2.5 py-1">
                    {competenciasSeleccionadas.length} de {areaCatalogo?.competencias.length ?? 0} competencias
                  </span>
                </div>
                {erroresCampos.competencias && <p className="text-[11px] font-medium text-red-600">{erroresCampos.competencias}</p>}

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
              {/* Barra única de ejemplo y limpieza del paso completo */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                <p className="text-xs text-[#64748B]">
                  <strong className="font-semibold text-[#101D49]">Paso 3: Información institucional</strong>
                  {' · '}
                  Completa o prueba con un ejemplo solo los datos de este paso.
                </p>
                <AccionesSeccionEjemplo
                  key="acciones-cfg-paso-3"
                  etiquetaSeccion="Paso 3: Información institucional"
                  disabled={isGenerating}
                  tieneContenido={tieneContenidoPaso(3)}
                  textoCargar="Cargar ejemplo del paso"
                  textoLimpiar="Limpiar paso"
                  textoConfirmar="¿Reemplazar el contenido de este paso?"
                  onCargarEjemplo={() => cargarEjemploPaso(3)}
                  onLimpiarSeccion={() => limpiarPaso(3)}
                />
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8FAFF] border border-[#E8EEFA] flex items-start gap-2.5 text-xs text-[#101D49]">
                <Building2 className="w-4 h-4 text-[#00A9CF] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Estos datos se plasmarán automáticamente en los encabezados y pie de firmas
                  oficiales de la documentación pedagógica para su presentación ante la dirección o
                  UGEL.
                </p>
              </div>

              <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#101D49]">Datos de la institución educativa</h3>
                  <p className="text-[11px] text-[#64748B]">Todos los campos institucionales son obligatorios para los encabezados y firmas oficiales.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label htmlFor="cfg-institucion" className="block text-xs font-semibold text-[#101D49] mb-1">
                      Institución Educativa (I.E.) *
                    </label>
                    <input
                      id="cfg-institucion"
                      type="text"
                      disabled={isGenerating}
                      value={institucion}
                      onChange={(e) => { setInstitucion(e.target.value); limpiarErrorCampo('institucion'); }}
                      placeholder="I.E. N.° 1145 República de Colombia"
                      className={claseBordeCampo('institucion', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.institucion && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.institucion}</p>}
                  </div>
                  <div>
                    <label htmlFor="cfg-ugel" className="block text-xs font-semibold text-[#101D49] mb-1">UGEL *</label>
                    <input
                      id="cfg-ugel"
                      type="text"
                      disabled={isGenerating}
                      value={ugel}
                      onChange={(e) => { setUgel(e.target.value); limpiarErrorCampo('ugel'); }}
                      placeholder="UGEL 05 San Juan de Lurigancho"
                      className={claseBordeCampo('ugel', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.ugel && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.ugel}</p>}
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
                      onChange={(e) => { setDocente(e.target.value); limpiarErrorCampo('docente'); }}
                      placeholder="Lic. María Elena Paredes Rengifo"
                      className={claseBordeCampo('docente', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.docente && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.docente}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div>
                    <label htmlFor="cfg-dre" className="block text-xs font-semibold text-[#101D49] mb-1">
                      DRE (Dirección Regional de Educación) *
                    </label>
                    <input
                      id="cfg-dre"
                      type="text"
                      disabled={isGenerating}
                      value={dre}
                      onChange={(e) => { setDre(e.target.value); limpiarErrorCampo('dre'); }}
                      placeholder="DRE Lima Metropolitana"
                      className={claseBordeCampo('dre', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.dre && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.dre}</p>}
                  </div>
                  <div>
                    <label htmlFor="cfg-director" className="block text-xs font-semibold text-[#101D49] mb-1">
                      Director(a) de la I.E. *
                    </label>
                    <input
                      id="cfg-director"
                      type="text"
                      disabled={isGenerating}
                      value={director}
                      onChange={(e) => { setDirector(e.target.value); limpiarErrorCampo('director'); }}
                      placeholder="Dr. Jorge Luis Mendoza Castro"
                      className={claseBordeCampo('director', 'w-full px-3 py-2 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-1 disabled:opacity-60 shadow-2xs')}
                    />
                    {erroresCampos.director && <p className="mt-1 text-[11px] font-medium text-red-600">{erroresCampos.director}</p>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PASO 4: CONTEXTO PEDAGÓGICO */}
          {pasoActivo === 4 && (
            <div className="space-y-3 animate-in fade-in duration-200">
              {/* Barra única de ejemplo y limpieza del paso completo */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3.5 py-2.5">
                <p className="text-xs text-[#64748B]">
                  <strong className="font-semibold text-[#101D49]">Paso 4: Contexto pedagógico</strong>
                  {' · '}
                  Completa o prueba con un ejemplo solo los campos de este paso.
                </p>
                <AccionesSeccionEjemplo
                  key="acciones-cfg-paso-4"
                  etiquetaSeccion="Paso 4: Contexto pedagógico"
                  disabled={isGenerating}
                  tieneContenido={tieneContenidoPaso(4)}
                  textoCargar="Cargar ejemplo del paso"
                  textoLimpiar="Limpiar paso"
                  textoConfirmar="¿Reemplazar el contenido de este paso?"
                  onCargarEjemplo={() => cargarEjemploPaso(4)}
                  onLimpiarSeccion={() => limpiarPaso(4)}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Diagnóstico de aprendizajes */}
                <div className="space-y-2.5 rounded-xl border border-[#E5EAF3] bg-white p-3.5 sm:p-4">
                  <div>
                    <label htmlFor="cfg-diagnostico" className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                      Diagnóstico de Aprendizajes del Aula *
                    </label>
                    <span className="text-[10px] text-[#64748B]">SIAGIE / Evaluación Diagnóstica (mín. 20 caracteres)</span>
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
                    id="cfg-diagnostico"
                    rows={5}
                    disabled={isGenerating}
                    value={diagnostico}
                    onChange={(e) => { setDiagnostico(e.target.value); limpiarErrorCampo('diagnostico'); }}
                    placeholder="Ej.: En la evaluación diagnóstica, el 65% de estudiantes se encuentra en nivel de proceso en la competencia lectora; muestran gran entusiasmo por dinámicas participativas y requieren reforzar la inferencia textual..."
                    className={claseBordeCampo('diagnostico', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 leading-relaxed shadow-2xs')}
                  />
                  {erroresCampos.diagnostico && <p className="text-[11px] font-medium text-red-600">{erroresCampos.diagnostico}</p>}
                </div>

                {/* Contexto escolar y problemática */}
                <div className="space-y-2.5 rounded-xl border border-[#E5EAF3] bg-white p-3.5 sm:p-4">
                  <div>
                    <label htmlFor="cfg-contexto" className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                      Contexto Escolar y Problemática Local *
                    </label>
                    <span className="text-[10px] text-[#64748B]">Entorno Sociocultural (mín. 20 caracteres)</span>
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
                    id="cfg-contexto"
                    rows={5}
                    disabled={isGenerating}
                    value={contexto}
                    onChange={(e) => { setContexto(e.target.value); limpiarErrorCampo('contexto'); }}
                    placeholder="Ej.: La I.E. se ubica en una zona urbana con alta actividad comercial. En la comunidad se evidencia la necesidad de fortalecer hábitos de cuidado ambiental, reciclaje y convivencia armónica..."
                    className={claseBordeCampo('contexto', 'w-full px-3.5 py-2.5 bg-white border rounded-lg text-xs text-[#101D49] focus:outline-none focus:ring-2 disabled:opacity-60 leading-relaxed shadow-2xs')}
                  />
                  {erroresCampos.contexto && <p className="text-[11px] font-medium text-red-600">{erroresCampos.contexto}</p>}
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
                  disabled={isGenerating}
                  onClick={handleNext}
                  className="px-4 py-2.5 bg-[#F6F8FC] hover:bg-[#E5EAF3] border border-[#E5EAF3] rounded-lg text-xs font-semibold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <span>Siguiente paso</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              {pasoActivo === 4 && <button
                type="submit"
                disabled={isGenerating || bloqueoRetroalimentacionActivo}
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
                    <span>{tipoActual === 'unidad' ? 'Generar Unidad Didáctica' : tipoActual === 'sesion' ? 'Generar Sesión de Aprendizaje' : 'Generar Matriz PCA Anual'}</span>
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
