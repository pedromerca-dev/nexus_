import {
  buildSecundariaContextoCurricular,
  getSecundariaCatalogRefMeta,
  getSecundariaCompetencyById,
} from '../catalogs/secundaria/catalog.adapter.ts';
import type { SecundariaPlanningInputV1 } from '../contracts/secundaria/secundaria-planning.types.ts';
import type {
  DocumentoCurricularCNEB,
  PropositoAprendizajeItem,
  SecuenciaDidacticaItem,
} from '../prompts.ts';

export const SYSTEM_INSTRUCTION_SECUNDARIA = `Eres un especialista pedagógico en Educación Secundaria del Perú (Ciclo VI: 1.° y 2.° grado; Ciclo VII: 3.°, 4.° y 5.° grado), alineado al Programa Curricular de Educación Secundaria (R.M. N.° 649-2016-MINEDU).

REGLAS OBLIGATORIAS:
1. Lenguaje técnico-pedagógico riguroso, claro y acorde al desarrollo cognitivo, socioemocional y ético de adolescentes de Educación Secundaria.
2. Enfoque por competencias, pensamiento crítico, indagación, resolución de problemas complejos, argumentación basada en evidencias y autonomía progresiva.
3. Evaluación formativa mediante criterios observables, evidencias complejas, listas de cotejo, rúbricas y retroalimentación reflexiva.
4. Respeta estrictamente la separación entre Ciclo VI (1.° y 2.° de Secundaria) y Ciclo VII (3.°, 4.° y 5.° de Secundaria).
5. Utiliza EXCLUSIVAMENTE el catálogo CNEB-SECUNDARIA proporcionado en el prompt. NUNCA uses competencias, estándares, ciclos ni referencias de Educación Primaria (Ciclos III, IV, V) ni Educación Inicial (Ciclos I, II).
6. Si una capacidad, estándar o desempeño oficial no se encuentra cargado en la fuente proporcionada, NO lo inventes ni lo atribuyas textualmente al MINEDU; identifícalo explícitamente como propuesta pedagógica contextual del docente.
7. Responde ÚNICAMENTE con un objeto JSON válido que cumpla la estructura DocumentoCurricularCNEB.`;

export function buildSecundariaPrompt(input: SecundariaPlanningInputV1): {
  prompt: string;
  advertencias: string[];
} {
  const { contextText, warnings } = buildSecundariaContextoCurricular({
    cycle: input.ciclo,
    areaIdOrName: input.areaId,
    grade: input.gradoNumero,
    competencies: input.seleccionCurricularSecundaria.competencies.map((c) => ({
      competencyId: c.competencyId,
      capacities: c.capacities,
    })),
    transversalCompetencyIds: input.seleccionCurricularSecundaria.transversalCompetencyIds,
  });

  const tipoLabel =
    input.tipoDocumento === 'PCA'
      ? `PLANIFICACIÓN CURRICULAR ANUAL (PCA) DE EDUCACIÓN SECUNDARIA — CICLO ${input.ciclo}`
      : input.tipoDocumento === 'UNIDAD'
        ? `UNIDAD DIDÁCTICA DE EDUCACIÓN SECUNDARIA — CICLO ${input.ciclo}`
        : `SESIÓN DE APRENDIZAJE DE EDUCACIÓN SECUNDARIA — CICLO ${input.ciclo}`;

  const d = input.detallesDocumento || {};
  const secuenciaInstruccion =
    input.tipoDocumento === 'PCA'
      ? 'Organiza en secuenciaDidactica 6 a 8 unidades didácticas anuales coherentes con el área y grado. Cada unidad debe incluir sesionesSugeridas con títulos breves, propósitos y duración (90 minutos).'
      : input.tipoDocumento === 'UNIDAD'
        ? 'Organiza en secuenciaDidactica una secuencia articulada de 4 a 8 sesiones de aprendizaje orientadas al reto y producto integrador de la unidad.'
        : 'Organiza en secuenciaDidactica los momentos pedagógicos propios de Secundaria: 1) Inicio (motivación, saberes previos, conflicto cognitivo y propósito), 2) Desarrollo (gestión y acompañamiento, análisis, práctica y construcción), 3) Cierre (socialización, evaluación formativa y metacognición).';

  const prompt = `Elabora una ${tipoLabel} completa y coherente en formato JSON válido.

DATOS DE LA PLANIFICACIÓN:
- Tipo de documento: ${input.tipoDocumento} (${input.parentDocumentoId ? `articulado con documento de origen ${input.parentDocumentoId}` : 'creación independiente; no requiere documento previo'}).
- Nivel: Educación Secundaria | Ciclo: Ciclo ${input.ciclo} | Grado: ${input.grado}
- Área curricular: ${input.area}
- Periodo: ${input.periodo}
- Institución Educativa: ${input.institucion} | DRE: ${input.dre} | UGEL: ${input.ugel}
- Docente responsable: ${input.docente} | Dirección: ${input.director}
- Contexto escolar y comunitario: ${input.contexto}
- Necesidades de aprendizaje identificadas: ${input.necesidadesAprendizaje}
${input.unidadNumero ? `- Unidad Didáctica N.°: ${input.unidadNumero}` : ''}
${input.sesionNumero ? `- Sesión de Aprendizaje N.°: ${input.sesionNumero}` : ''}
${d.titulo ? `- Título sugerido: ${d.titulo}` : ''}
${d.duracion ? `- Duración estimada: ${d.duracion}` : ''}
${d.situacionSignificativa ? `- Situación significativa: ${d.situacionSignificativa}` : ''}
${d.proposito ? `- Propósito: ${d.proposito}` : ''}
${d.producto ? `- Producto / actuación integradora: ${d.producto}` : ''}
${d.evidencia ? `- Evidencia de aprendizaje: ${d.evidencia}` : ''}
${d.instrumento ? `- Instrumento de evaluación: ${d.instrumento}` : ''}
${d.recursos ? `- Recursos y materiales: ${d.recursos}` : ''}
${input.contextoContinuidadRama ? `\nCONTINUIDAD PEDAGÓGICA Y ARTICULACIÓN:\n${input.contextoContinuidadRama}` : ''}
${input.instruccionRegeneracion ? `- Instrucción específica de mejora/regeneración (respetar ediciones previas): ${input.instruccionRegeneracion}` : ''}

${contextText}

${secuenciaInstruccion}

FORMATO JSON EXACTO (devuelve únicamente JSON sin bloques markdown):
{
  "tituloDocumento": "string",
  "codigoNormativo": "CNEB-SECUNDARIA · Ciclo ${input.ciclo} (R.M. N.° 649-2016-MINEDU)",
  "datosInformativos": {
    "dre": "${input.dre}",
    "ugel": "${input.ugel}",
    "institucionEducativa": "${input.institucion}",
    "nivel": "Educación Secundaria",
    "ciclo": "Ciclo ${input.ciclo}",
    "gradoYSeccion": "${input.grado}",
    "areaCurricular": "${input.area}",
    "periodoLectivo": "${input.periodo}",
    "duracionEstimada": "string",
    "docenteResponsable": "${input.docente}",
    "directorIE": "${input.director}"
  },
  "descripcionGeneralYCaracterizacion": "string (características adolescentes, contexto e intereses de ${input.grado})",
  "situacionSignificativa": {
    "contextoReal": "string",
    "retoPedagogico": "string (desafío cognitivo y ético relevante para adolescentes de ${input.grado})",
    "productoIntegrador": "string"
  },
  "propositosAprendizaje": [
    {
      "competencia": "string (nombre exacto de CNEB-SECUNDARIA)",
      "capacidades": ["string (exactamente las capacidades seleccionadas o marcadas como pendientes)"],
      "estandarCiclo": "string (estándar del Ciclo ${input.ciclo} si está cargado; si no, declarar explícitamente que está pendiente de carga documental)",
      "desempenosPrecisados": ["string (desempeños oficiales si están cargados; si no, identificarlos como criterio pedagógico contextual)"],
      "criteriosEvaluacion": ["string"],
      "evidenciaAprendizaje": "string",
      "instrumentoEvaluacion": "string (ej. Rúbrica analítica / Lista de cotejo / Escala de valoración)"
    }
  ],
  "competenciasTransversales": [
    {
      "competencia": "string",
      "capacidad": "string",
      "desempenoContextualizado": "string"
    }
  ],
  "enfoquesTransversales": [
    { "enfoque": "string", "valor": "string", "actitudesObservables": "string" }
  ],
  "secuenciaDidactica": [
    {
      "numero": "string",
      "titulo": "string",
      "duracion": "string",
      "faseOMomento": "string",
      "proposito": "string",
      "actividadesEstrategicas": ["string"],
      "recursosEducativos": ["string"],
      "productoOEvidencia": "string",
      "sesionesSugeridas": [{ "numero": "Sesión 1", "titulo": "string", "proposito": "string", "duracion": "90 minutos" }]
    }
  ],
  "orientacionesEvaluacion": [
    {
      "tipoEvaluacion": "Diagnóstica | Formativa | Sumativa",
      "orientacionPedagogica": "string",
      "tecnicasEInstrumentos": "string"
    }
  ],
  "materialesYBibliografia": {
    "paraElDocente": ["Programa Curricular de Educación Secundaria — MINEDU (2016), R.M. N.° 649-2016-MINEDU", "string"],
    "paraElEstudiante": ["string"]
  }
}`;

  return { prompt, advertencias: warnings };
}

/**
 * Contingencia local exclusiva de Educación Secundaria (Ciclos VI y VII).
 * Nunca utiliza competencias, estándares, ciclos ni materiales de Primaria o Inicial.
 */
export function construirContingenciaSecundaria(input: SecundariaPlanningInputV1): DocumentoCurricularCNEB {
  const meta = getSecundariaCatalogRefMeta();
  const d = input.detallesDocumento || {};

  const propositosAprendizaje: PropositoAprendizajeItem[] = input.seleccionCurricularSecundaria.competencies.map((comp) => ({
    competencia: comp.competencyName,
    capacidades:
      comp.capacities.length > 0
        ? comp.capacities
        : [`[Propuesta pedagógica contextual — capacidades oficiales pendientes de carga documental para ${comp.competencyName}]`],
    estandarCiclo:
      comp.standardText ||
      `Estándar del Ciclo ${input.ciclo} pendiente de carga documental en CNEB-SECUNDARIA. No se inventa ni copia texto normativo de otro nivel.`,
    desempenosPrecisados:
      comp.performances.length > 0
        ? comp.performances.map((p) => p.text)
        : [
            `[Propuesta pedagógica contextual — desempeño oficial pendiente de carga para ${input.grado}] Evidencia análisis, argumentación o actuación acorde a ${comp.competencyName} en situaciones propias del entorno.`,
          ],
    criteriosEvaluacion: [
      `Sustenta ideas, procedimientos o actuaciones vinculadas con ${comp.competencyName} usando evidencias pertinentes al ${input.grado}.`,
      `Reflexiona sobre sus avances y dificultades en relación con el propósito de aprendizaje de ${input.area}.`,
    ],
    evidenciaAprendizaje:
      d.evidencia || `Producción escrita, exposición argumentada o resolución práctica propia de ${input.area} (${input.grado}).`,
    instrumentoEvaluacion: d.instrumento || 'Rúbrica analítica y lista de cotejo',
  }));

  const competenciasTransversales = input.seleccionCurricularSecundaria.transversalCompetencyIds
    .map((id) => getSecundariaCompetencyById(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((t) => ({
      competencia: t.name,
      capacidad: t.capacities[0]?.name || 'Capacidad transversal contextualizada (texto oficial pendiente de carga)',
      desempenoContextualizado:
        t.performancesByGrade[String(input.gradoNumero)]?.[0]?.text ||
        `Orientación contextual para ${input.grado}: gestiona recursos o metas de aprendizaje con autonomía progresiva.`,
    }));

  const secuenciaDidactica: SecuenciaDidacticaItem[] =
    input.tipoDocumento === 'PCA'
      ? [
          {
            numero: 'Unidad 1',
            titulo: `Diagnóstico y desafíos iniciales en ${input.area}`,
            duracion: '4 semanas',
            faseOMomento: 'I Bimestre',
            proposito: `Identificar saberes previos y necesidades de aprendizaje de ${input.grado} frente a situaciones del entorno escolar y comunitario.`,
            actividadesEstrategicas: [
              'Evaluación diagnóstica contextualizada y socialización de propósitos del periodo.',
              'Análisis de casos reales y construcción de acuerdos de trabajo colaborativo.',
            ],
            recursosEducativos: ['Fuentes de consulta seleccionadas', 'Guías de trabajo del área', 'Cuaderno de trabajo'],
            productoOEvidencia: 'Organizador diagnóstico y compromiso de metas de aprendizaje.',
            sesionesSugeridas: [
              { numero: 'Sesión 1', titulo: 'Analizamos el punto de partida del grupo', proposito: 'Reconocer saberes previos y expectativas.', duracion: '90 minutos' },
              { numero: 'Sesión 2', titulo: 'Planteamos el reto de la unidad', proposito: 'Comprender la situación significativa y criterios de evaluación.', duracion: '90 minutos' },
            ],
          },
          {
            numero: 'Unidad 2',
            titulo: `Investigación y análisis crítico en ${input.area}`,
            duracion: '5 semanas',
            faseOMomento: 'II Bimestre',
            proposito: 'Profundizar en el análisis de información, argumentación y resolución de problemas propios del área.',
            actividadesEstrategicas: [
              'Indagación en fuentes confiables y contrastación de perspectivas.',
              'Trabajo cooperativo con retroalimentación formativa entre pares.',
            ],
            recursosEducativos: ['Lecturas y datos contextualizados', 'Fichas de análisis', 'Material de laboratorio o consulta según área'],
            productoOEvidencia: 'Informe breve, ensayo o prototipo fundamentado.',
            sesionesSugeridas: [
              { numero: 'Sesión 1', titulo: 'Contrastamos fuentes y evidencias', proposito: 'Evaluar la pertinencia de la información.', duracion: '90 minutos' },
              { numero: 'Sesión 2', titulo: 'Elaboramos argumentos sustentados', proposito: 'Estructurar una postura o solución fundamentada.', duracion: '90 minutos' },
            ],
          },
          {
            numero: 'Unidad 3',
            titulo: `Propuestas de mejora y acción en comunidad`,
            duracion: '5 semanas',
            faseOMomento: 'III Bimestre',
            proposito: 'Aplicar los aprendizajes del área para diseñar alternativas pertinentes a problemáticas locales o globales.',
            actividadesEstrategicas: [
              'Diseño colaborativo de propuestas con criterios claros de viabilidad.',
              'Revisión y ajuste iterativo a partir de la evaluación formativa.',
            ],
            recursosEducativos: ['Rúbricas de coevaluación', 'Recursos digitales o impresos del aula'],
            productoOEvidencia: 'Propuesta de solución o presentación pública fundamentada.',
            sesionesSugeridas: [
              { numero: 'Sesión 1', titulo: 'Diseñamos nuestra alternativa de solución', proposito: 'Integrar criterios técnicos y éticos.', duracion: '90 minutos' },
              { numero: 'Sesión 2', titulo: 'Mejoramos nuestra propuesta con retroalimentación', proposito: 'Aplicar mejoras basadas en criterios.', duracion: '90 minutos' },
            ],
          },
          {
            numero: 'Unidad 4',
            titulo: `Síntesis, socialización y evaluación anual`,
            duracion: '4 semanas',
            faseOMomento: 'IV Bimestre',
            proposito: 'Consolidar los aprendizajes del ciclo y reflexionar sobre el progreso alcanzado durante el periodo.',
            actividadesEstrategicas: [
              'Exposición de productos integradores y diálogo reflexivo.',
              'Autoevaluación de metas y proyección hacia el siguiente grado.',
            ],
            recursosEducativos: ['Portafolio de evidencias', 'Instrumentos de autoevaluación y rúbrica final'],
            productoOEvidencia: 'Portafolio integrador y balance metacognitivo anual.',
            sesionesSugeridas: [
              { numero: 'Sesión 1', titulo: 'Presentamos nuestras evidencias del año', proposito: 'Comunicar resultados con claridad y rigor.', duracion: '90 minutos' },
              { numero: 'Sesión 2', titulo: 'Reflexionamos sobre nuestro progreso', proposito: 'Establecer metas de mejora personal.', duracion: '90 minutos' },
            ],
          },
        ]
      : input.tipoDocumento === 'UNIDAD'
        ? [
            {
              numero: 'Sesión 1',
              titulo: 'Exploración del reto y saberes previos',
              duracion: '90 minutos',
              faseOMomento: 'Inicio de la unidad',
              proposito: 'Comprender la situación significativa, el reto y los criterios de evaluación.',
              actividadesEstrategicas: [
                'Presentar un caso, fuente o problemática contextualizada del entorno estudiantil.',
                'Formular preguntas guía y recoger hipótesis o posturas iniciales.',
              ],
              recursosEducativos: ['Caso o lectura disparadora', 'Pizarra y papelotes', 'Lista de cotejo diagnóstica'],
              productoOEvidencia: 'Mapa de preguntas e ideas iniciales del equipo.',
            },
            {
              numero: 'Sesión 2',
              titulo: 'Análisis de fuentes, conceptos y procedimientos',
              duracion: '90 minutos',
              faseOMomento: 'Desarrollo',
              proposito: `Profundizar en los aprendizajes clave de ${input.area} requeridos para responder al reto.`,
              actividadesEstrategicas: [
                'Trabajo en equipos para analizar información, resolver situaciones o experimentar según el área.',
                'Monitoreo docente y retroalimentación oportuna frente a errores recurrentes.',
              ],
              recursosEducativos: ['Fichas de trabajo', 'Fuentes documentales o datos locales'],
              productoOEvidencia: 'Evidencia parcial revisada con criterios formativos.',
            },
            {
              numero: 'Sesión 3',
              titulo: 'Construcción del producto integrador',
              duracion: '90 minutos',
              faseOMomento: 'Desarrollo y aplicación',
              proposito: 'Integrar los hallazgos en una producción fundamentada y pertinente al contexto.',
              actividadesEstrategicas: [
                'Elaboración del producto o actuación con apoyo de la rúbrica de evaluación.',
                'Coevaluación estructurada para incorporar mejoras antes de la presentación.',
              ],
              recursosEducativos: ['Rúbrica analítica', 'Materiales específicos del producto'],
              productoOEvidencia: 'Versión ajustada del producto integrador.',
            },
            {
              numero: 'Sesión 4',
              titulo: 'Socialización y metacognición',
              duracion: '90 minutos',
              faseOMomento: 'Cierre de la unidad',
              proposito: 'Comunicar resultados y evaluar el proceso de aprendizaje.',
              actividadesEstrategicas: [
                'Presentación oral, panel o galería de productos integradores.',
                'Reflexión metacognitiva sobre estrategias eficaces y aspectos por fortalecer.',
              ],
              recursosEducativos: ['Instrumento de autoevaluación', 'Portafolio estudiantil'],
              productoOEvidencia: 'Producto final sustentado y ficha de reflexión.',
            },
          ]
        : [
            {
              numero: 'Momento 1',
              titulo: 'Inicio — Motivación, saberes previos y propósito',
              duracion: '15 minutos',
              faseOMomento: 'Inicio',
              proposito: 'Activar el interés, recoger saberes previos y plantear el propósito y criterios de la sesión.',
              actividadesEstrategicas: [
                'Presentación de una situación retadora vinculada al contexto adolescente.',
                'Preguntas de conflicto cognitivo y socialización clara del propósito y evidencia esperada.',
              ],
              recursosEducativos: ['Recurso visual, caso breve o pregunta detonante', 'Pizarra'],
              productoOEvidencia: 'Intervenciones orales o anotaciones iniciales.',
            },
            {
              numero: 'Momento 2',
              titulo: 'Desarrollo — Gestión y acompañamiento del aprendizaje',
              duracion: '60 minutos',
              faseOMomento: 'Desarrollo',
              proposito: d.proposito || `Promover la construcción crítica y autónoma de aprendizajes de ${input.area} en ${input.grado}.`,
              actividadesEstrategicas: [
                'Análisis guiado de fuentes, situaciones o problemas propios del área.',
                'Trabajo colaborativo e individual con monitoreo cercano y retroalimentación reflexiva.',
                'Consolidación de hallazgos en la evidencia de aprendizaje definida.',
              ],
              recursosEducativos: d.recursos ? [d.recursos] : ['Fichas de trabajo', 'Fuentes de consulta del área'],
              productoOEvidencia: d.evidencia || 'Evidencia elaborada y revisada según criterios de evaluación.',
            },
            {
              numero: 'Momento 3',
              titulo: 'Cierre — Evaluación formativa y metacognición',
              duracion: '15 minutos',
              faseOMomento: 'Cierre',
              proposito: 'Sintetizar lo aprendido y reflexionar sobre las estrategias empleadas.',
              actividadesEstrategicas: [
                'Socialización breve de conclusiones o productos parciales.',
                'Preguntas de metacognición: ¿qué aprendí?, ¿cómo lo sustenté?, ¿qué debo mejorar?',
              ],
              recursosEducativos: ['Lista de cotejo o rúbrica', 'Cuaderno de trabajo'],
              productoOEvidencia: 'Síntesis final y autoevaluación breve.',
            },
          ];

  return {
    id: `doc-sec-${input.ciclo.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fechaGeneracion: new Date().toISOString(),
    tipoDocumento: input.tipoDocumento,
    nivelEducativo: 'Secundaria',
    ...(input.unidadNumero ? { unidadNumero: input.unidadNumero } : {}),
    ...(input.sesionNumero ? { sesionNumero: input.sesionNumero } : {}),
    ...(input.parentDocumentoId ? { parentDocumentoId: input.parentDocumentoId } : {}),
    ...(input.pcaOrigenId ? { pcaOrigenId: input.pcaOrigenId } : {}),
    codigoNormativo: `CNEB-SECUNDARIA v${meta.catalogVersion} · Ciclo ${input.ciclo} (${meta.normativa})`,
    tituloDocumento:
      d.titulo ||
      `${input.tipoDocumento === 'PCA' ? 'Planificación Curricular Anual' : input.tipoDocumento === 'UNIDAD' ? 'Unidad Didáctica' : 'Sesión de Aprendizaje'} — ${input.area} (${input.grado})`,
    datosInformativos: {
      dre: input.dre,
      ugel: input.ugel,
      institucionEducativa: input.institucion,
      nivel: 'Educación Secundaria',
      ciclo: `Ciclo ${input.ciclo}`,
      gradoYSeccion: input.grado,
      areaCurricular: input.area,
      periodoLectivo: input.periodo,
      duracionEstimada:
        d.duracion ||
        (input.tipoDocumento === 'PCA' ? 'Año lectivo' : input.tipoDocumento === 'UNIDAD' ? '4 a 5 semanas' : '90 minutos'),
      docenteResponsable: input.docente,
      directorIE: input.director,
    },
    descripcionGeneralYCaracterizacion: `Planificación elaborada para ${input.grado} (Educación Secundaria — Ciclo ${input.ciclo}), área de ${input.area}. Contexto: ${input.contexto}. Necesidades de aprendizaje: ${input.necesidadesAprendizaje}. Se promueve el pensamiento crítico, el trabajo colaborativo, la argumentación con evidencias y la evaluación formativa.`,
    situacionSignificativa: {
      contextoReal: d.situacionSignificativa || input.contexto,
      retoPedagogico: `¿De qué manera los aprendizajes de ${input.area} nos permiten analizar y responder de forma fundamentada a los desafíos de nuestro entorno en ${input.grado}?`,
      productoIntegrador: d.producto || `Producción o actuación integradora propia del área de ${input.area} evaluada con criterios observables.`,
    },
    propositosAprendizaje,
    competenciasTransversales,
    enfoquesTransversales: [
      {
        enfoque: 'Enfoque de Derechos',
        valor: 'Diálogo y concertación',
        actitudesObservables: 'Los estudiantes deliberan y argumentan sus posturas respetando la dignidad y derechos de sus pares.',
      },
      {
        enfoque: 'Enfoque Búsqueda de la Excelencia',
        valor: 'Superación personal',
        actitudesObservables: 'Asumen metas retadoras, evalúan sus avances con autonomía y mejoran sus producciones.',
      },
    ],
    secuenciaDidactica,
    orientacionesEvaluacion: [
      {
        tipoEvaluacion: 'Diagnóstica',
        orientacionPedagogica: 'Identificación de saberes previos y necesidades frente al propósito de aprendizaje.',
        tecnicasEInstrumentos: 'Análisis de casos, preguntas abiertas y lista de cotejo diagnóstica.',
      },
      {
        tipoEvaluacion: 'Formativa',
        orientacionPedagogica: 'Acompañamiento continuo con criterios explícitos y retroalimentación reflexiva para la mejora.',
        tecnicasEInstrumentos: d.instrumento || 'Rúbrica analítica, escala de valoración y coevaluación.',
      },
    ],
    materialesYBibliografia: {
      paraElDocente: [
        'Programa Curricular de Educación Secundaria — MINEDU (2016), R.M. N.° 649-2016-MINEDU.',
        'Currículo Nacional de la Educación Básica — MINEDU (2016), R.M. N.° 281-2016-MINEDU.',
      ],
      paraElEstudiante: [
        'Textos y cuadernos de trabajo del área de Educación Secundaria.',
        ...(d.recursos ? [d.recursos] : []),
      ],
    },
    seleccionCurricularSecundaria: input.seleccionCurricularSecundaria,
  };
}
