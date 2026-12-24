import {
  buildInicialContextoCurricular,
  getInicialCatalogRefMeta,
  getInicialCompetencyById,
} from '../catalogs/inicial/catalog.adapter.ts';
import type { JardinPlanningInputV1 } from '../contracts/inicial/jardin-planning.types.ts';
import type { DocumentoCurricularCNEB, PropositoAprendizajeItem, SecuenciaDidacticaItem } from '../prompts.ts';

export const SYSTEM_INSTRUCTION_INICIAL_CICLO_II = `Eres un especialista pedagógico en Educación Inicial — Ciclo II (Jardín, 3, 4 y 5 años) del Perú, alineado al Programa Curricular de Educación Inicial (R.M. N.° 281-2016-ED / R.M. N.° 159-2017-ED).

REGLAS OBLIGATORIAS:
1. Lenguaje claro, cálido, respetuoso y adecuado al desarrollo de niñas y niños de la edad seleccionada (3, 4 o 5 años).
2. Enfoque lúdico y vivencial: aprendizaje mediante el juego libre en sectores, la exploración sensorial, el movimiento, la actividad autónoma y las interacciones significativas con pares y adultos.
3. Evaluación formativa basada en la observación atenta, registro anecdótico, cuaderno de campo, portafolio o lista de cotejo contextualizada. Evidencias acordes al desarrollo infantil (producciones libres, juego, expresión oral/corporal, hipótesis escritas no convencionales).
4. Respeto absoluto por los ritmos y características individuales de cada niño y niña.
5. Utiliza EXCLUSIVAMENTE el catálogo CNEB-INICIAL Ciclo II proporcionado en el prompt. NUNCA uses competencias, estándares, materiales (ej. Material Base Diez, Regletas de Cuisenaire) ni normas de Educación Primaria (R.M. N.° 649).
6. Si un estándar o desempeño oficial no está disponible en la fuente para la edad solicitada, NO lo inventes ni lo atribuyas al MINEDU; declara explícitamente esa ausencia o señala la propuesta docente como orientación contextual.
7. Responde ÚNICAMENTE con un objeto JSON válido que cumpla la estructura DocumentoCurricularCNEB solicitada.`;

export function buildInicialJardinPrompt(input: JardinPlanningInputV1): { prompt: string; advertencias: string[] } {
  const { contextText, warnings } = buildInicialContextoCurricular({
    cycle: 'II',
    areaIdOrName: input.areaId,
    age: input.edad,
    competencies: input.seleccionCurricularInicial.competencies.map((c) => ({
      competencyId: c.competencyId,
      capacities: c.capacities,
    })),
    transversalCompetencyIds: input.seleccionCurricularInicial.transversalCompetencyIds,
  });

  const tipoLabel =
    input.tipoDocumento === 'PCA'
      ? 'PLANIFICACIÓN CURRICULAR ANUAL (PCA) DE EDUCACIÓN INICIAL — CICLO II (JARDÍN)'
      : input.tipoDocumento === 'UNIDAD'
        ? 'UNIDAD DIDÁCTICA / PROYECTO DE APRENDIZAJE DE EDUCACIÓN INICIAL — CICLO II (JARDÍN)'
        : 'SESIÓN / ACTIVIDAD DE APRENDIZAJE DE EDUCACIÓN INICIAL — CICLO II (JARDÍN)';

  const d = input.detallesDocumento || {};

  const secuenciaInstruccion =
    input.tipoDocumento === 'PCA'
      ? 'Organiza en secuenciaDidactica 6 a 8 unidades o proyectos de aprendizaje anuales apropiados para Jardín (incluyendo periodo de adaptación, juego libre en sectores, exploración del entorno, expresión artística y convivencia). Cada item debe incluir sesionesSugeridas con títulos breves acordes a la edad.'
      : input.tipoDocumento === 'UNIDAD'
        ? 'Organiza en secuenciaDidactica una secuencia de 5 a 8 actividades o sesiones articuladas alrededor de la situación significativa, priorizando el juego, la exploración y la expresión libre de los niños y niñas.'
        : 'Organiza en secuenciaDidactica los momentos pedagógicos propios de Inicial: 1) Inicio / Asamblea o motivación lúdica, 2) Desarrollo / Exploración, juego e interacción significativa, 3) Cierre / Socialización, recuento y metacognición breve acorde a la edad.';

  const prompt = `Elabora una ${tipoLabel} completa y coherente en formato JSON válido.

DATOS DE LA PLANIFICACIÓN:
- Tipo de documento: ${input.tipoDocumento} (${input.parentDocumentoId ? `articulado con documento de origen ${input.parentDocumentoId}` : 'generación independiente; no requiere otro documento previo'}).
- Nivel: Educación Inicial | Ciclo: II (Jardín) | Edad: ${input.edad}
- Área curricular: ${input.area}
- Periodo: ${input.periodo}
- Institución / Servicio: ${input.institucion} | DRE: ${input.dre} | UGEL: ${input.ugel}
- Docente responsable: ${input.docente} | Dirección: ${input.director}
- Contexto del aula y comunidad: ${input.contexto}
- Necesidades de aprendizaje observadas: ${input.necesidadesAprendizaje}
${input.unidadNumero ? `- Unidad Didáctica N.°: ${input.unidadNumero}` : ''}
${input.sesionNumero ? `- Sesión / Actividad N.°: ${input.sesionNumero}` : ''}
${d.titulo ? `- Título sugerido: ${d.titulo}` : ''}
${d.duracion ? `- Duración estimada: ${d.duracion}` : ''}
${d.situacionSignificativa ? `- Situación significativa: ${d.situacionSignificativa}` : ''}
${d.proposito ? `- Propósito: ${d.proposito}` : ''}
${d.producto ? `- Producto / actuación integradora: ${d.producto}` : ''}
${d.evidencia ? `- Evidencia observable: ${d.evidencia}` : ''}
${d.instrumento ? `- Instrumento de observación/evaluación: ${d.instrumento}` : ''}
${d.recursos ? `- Recursos y materiales del aula: ${d.recursos}` : ''}
${input.contextoContinuidadRama ? `\nCONTINUIDAD PEDAGÓGICA Y ARTICULACIÓN CON DOCUMENTOS PREVIOS:\n${input.contextoContinuidadRama}` : ''}
${input.instruccionRegeneracion ? `- Instrucción específica de mejora/regeneración (respetar ediciones manuales previas): ${input.instruccionRegeneracion}` : ''}

${contextText}

${secuenciaInstruccion}

FORMATO JSON EXACTO (devuelve únicamente JSON sin bloques markdown):
{
  "tituloDocumento": "string",
  "codigoNormativo": "CNEB-INICIAL · Ciclo II (R.M. N.° 281-2016-ED / R.M. N.° 159-2017-ED)",
  "datosInformativos": {
    "dre": "${input.dre}",
    "ugel": "${input.ugel}",
    "institucionEducativa": "${input.institucion}",
    "nivel": "Educación Inicial",
    "ciclo": "Ciclo II",
    "gradoYSeccion": "${input.edad}",
    "areaCurricular": "${input.area}",
    "periodoLectivo": "${input.periodo}",
    "duracionEstimada": "string",
    "docenteResponsable": "${input.docente}",
    "directorIE": "${input.director}"
  },
  "descripcionGeneralYCaracterizacion": "string (ritmos, características evolutivas e intereses del grupo de ${input.edad})",
  "situacionSignificativa": {
    "contextoReal": "string",
    "retoPedagogico": "string (pregunta o desafío lúdico comprensible para ${input.edad})",
    "productoIntegrador": "string (actuación o producción infantil flexible y no homogénea)"
  },
  "propositosAprendizaje": [
    {
      "competencia": "string (nombre exacto de CNEB-INICIAL)",
      "capacidades": ["string (exactamente las capacidades seleccionadas)"],
      "estandarCiclo": "string (usar el estándar oficial provisto; si no existe en la fuente, indicarlo explícitamente)",
      "desempenosPrecisados": ["string (basados en los desempeños oficiales provistos para ${input.edad}; si no hay registro oficial, indicarlo como criterio pedagógico propuesto por el docente)"],
      "criteriosEvaluacion": ["string (observables en la acción y juego)"],
      "evidenciaAprendizaje": "string",
      "instrumentoEvaluacion": "string (ej. Registro de observación / Cuaderno de campo / Lista de cotejo)"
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
      "recursosEducativos": ["string (materiales concretos, naturales y de sectores de Inicial)"],
      "productoOEvidencia": "string",
      "sesionesSugeridas": [{ "numero": "Actividad 1", "titulo": "string", "proposito": "string", "duracion": "45 minutos" }]
    }
  ],
  "orientacionesEvaluacion": [
    {
      "tipoEvaluacion": "Diagnóstica | Formativa | Sumativa",
      "orientacionPedagogica": "string (observación y acompañamiento respetuoso del proceso infantil)",
      "tecnicasEInstrumentos": "string"
    }
  ],
  "materialesYBibliografia": {
    "paraElDocente": ["Programa Curricular de Educación Inicial — MINEDU (2017)", "string"],
    "paraElEstudiante": ["string (materiales manipulativos, cuentos, bloques de madera, elementos naturales seguros)"]
  }
}`;

  return { prompt, advertencias: warnings };
}

/**
 * Contingencia local exclusiva de Educación Inicial — Ciclo II (Jardín).
 * Nunca utiliza referencias, competencias ni materiales de Educación Primaria.
 */
export function construirContingenciaInicialJardin(input: JardinPlanningInputV1): DocumentoCurricularCNEB {
  const meta = getInicialCatalogRefMeta();
  const d = input.detallesDocumento || {};

  const propositosAprendizaje: PropositoAprendizajeItem[] = input.seleccionCurricularInicial.competencies.map((comp) => ({
    competencia: comp.competencyName,
    capacidades: comp.capacities,
    estandarCiclo:
      comp.standardText ||
      'Estándar pendiente de verificación en la fuente oficial CNEB-INICIAL. No se inventa texto normativo.',
    desempenosPrecisados:
      comp.performances.length > 0
        ? comp.performances.map((p) => p.text)
        : [
            `[Propuesta pedagógica contextual — sin desempeño oficial disponible para ${input.edad}] Acompaña y observa las acciones espontáneas, juegos e intereses del niño o niña vinculados con ${comp.competencyName}.`,
          ],
    criteriosEvaluacion: [
      `Participa desde su iniciativa y ritmo propio en experiencias lúdicas vinculadas con ${comp.competencyName.toLowerCase()}.`,
      'Expresa sus descubrimientos, emociones o ideas mediante gestos, palabras, movimiento o representaciones libres.',
    ],
    evidenciaAprendizaje:
      d.evidencia ||
      `Registro de observación y producciones espontáneas de los niños y niñas de ${input.edad} durante la exploración y el juego.`,
    instrumentoEvaluacion: d.instrumento || 'Cuaderno de campo y lista de cotejo de observación',
  }));

  const competenciasTransversales = input.seleccionCurricularInicial.transversalCompetencyIds
    .map((id) => getInicialCompetencyById(id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((t) => ({
      competencia: t.name,
      capacidad: t.capacities[0]?.name || 'Participación autónoma contextualizada',
      desempenoContextualizado:
        t.performancesByAge?.find((p) => p.age === input.edad)?.text ||
        `Orientación contextual sin desempeño oficial transcrito para ${input.edad}: acompaña el uso guiado o la iniciativa progresiva de los niños y niñas.`,
    }));

  const secuenciaDidactica: SecuenciaDidacticaItem[] =
    input.tipoDocumento === 'PCA'
      ? [
          {
            numero: 'Proyecto 1',
            titulo: 'Nos reencontramos, jugamos y exploramos nuestra aula',
            duracion: '4 semanas',
            faseOMomento: 'I Bimestre — Adaptación y vínculos',
            proposito: 'Fortalecer el vínculo afectivo, la confianza en los sectores de juego y los acuerdos sencillos de convivencia.',
            actividadesEstrategicas: [
              'Asamblea de bienvenida con canciones, títeres y exploración libre de los sectores del aula.',
              'Acuerdos visuales construidos con imágenes y participación de los niños y niñas.',
            ],
            recursosEducativos: ['Cuentos ilustrados', 'Bloques de madera', 'Telas suaves', 'Sector del hogar'],
            productoOEvidencia: 'Mural colectivo de juegos y acuerdos visuales del aula.',
            sesionesSugeridas: [
              { numero: 'Actividad 1', titulo: 'Recorremos y descubrimos los sectores', proposito: 'Explorar espacios de juego con seguridad.', duracion: '45 minutos' },
              { numero: 'Actividad 2', titulo: 'Elegimos cómo cuidarnos en el aula', proposito: 'Acordar rutinas sencillas con apoyo visual.', duracion: '45 minutos' },
            ],
          },
          {
            numero: 'Proyecto 2',
            titulo: 'Exploramos nuestro entorno y descubrimos con los sentidos',
            duracion: '4 semanas',
            faseOMomento: 'II Bimestre — Exploración e indagación infantil',
            proposito: `Despertar la curiosidad natural de los niños y niñas de ${input.edad} mediante experiencias sensoriales y juego al aire libre.`,
            actividadesEstrategicas: [
              'Caminata de observación en el patio para recolectar hojas, piedras y elementos naturales seguros.',
              'Clasificación libre, juego simbólico y conversación en círculo sobre lo observado.',
            ],
            recursosEducativos: ['Elementos naturales seguros', 'Lupas plásticas', 'Cestas de mimbre', 'Plastilina casera'],
            productoOEvidencia: 'Mesa de exploración y galería de dibujos o registros infantiles.',
            sesionesSugeridas: [
              { numero: 'Actividad 1', titulo: 'Tesoros de la naturaleza', proposito: 'Manipular y comparar objetos naturales según sus características.', duracion: '45 minutos' },
              { numero: 'Actividad 2', titulo: 'Creamos con texturas y formas', proposito: 'Expresar impresiones a través de lenguajes artísticos.', duracion: '45 minutos' },
            ],
          },
          {
            numero: 'Proyecto 3',
            titulo: 'Cuidamos nuestra comunidad y celebramos lo que aprendimos',
            duracion: '4 semanas',
            faseOMomento: 'III y IV Bimestre — Convivencia y expresión',
            proposito: 'Promover hábitos de cuidado, juego cooperativo y expresión creativa involucrando a las familias.',
            actividadesEstrategicas: [
              'Juego de roles comunitario y relatos compartidos con las familias.',
              'Exposición abierta de producciones libres elaboradas a lo largo del periodo.',
            ],
            recursosEducativos: ['Material reciclado limpio', 'Témperas no tóxicas', 'Instrumentos de percusión simple'],
            productoOEvidencia: 'Encuentro lúdico y portafolio infantil compartido con las familias.',
            sesionesSugeridas: [
              { numero: 'Actividad 1', titulo: 'Jugamos a cuidar nuestros espacios', proposito: 'Asumir pequeñas responsabilidades con acompañamiento.', duracion: '45 minutos' },
              { numero: 'Actividad 2', titulo: 'Compartimos nuestras creaciones', proposito: 'Comunicar oralmente o con gestos lo que disfrutamos aprender.', duracion: '45 minutos' },
            ],
          },
        ]
      : input.tipoDocumento === 'UNIDAD'
        ? [
            {
              numero: 'Actividad 1',
              titulo: 'Asamblea de descubrimiento y recojo de ideas previas',
              duracion: '45 minutos',
              faseOMomento: 'Inicio del proyecto/unidad',
              proposito: 'Escuchar intereses, preguntas e ideas espontáneas de los niños y niñas frente al reto lúdico.',
              actividadesEstrategicas: [
                'Presentar un objeto sorpresa o cuento breve vinculado al contexto.',
                'Registrar en un papelote las preguntas y dibujos libres del grupo.',
              ],
              recursosEducativos: ['Caja sorpresa', 'Cuento ilustrado', 'Papelotes y crayolas gruesas'],
              productoOEvidencia: 'Mapa visual de ideas e intereses del grupo.',
            },
            {
              numero: 'Actividad 2',
              titulo: 'Exploración libre y juego en sectores',
              duracion: '60 minutos',
              faseOMomento: 'Desarrollo vivencial',
              proposito: 'Favorecer la actividad autónoma, la manipulación de materiales concretos y las interacciones respetuosas.',
              actividadesEstrategicas: [
                'Acompañar el juego en los sectores observando iniciativas y haciendo preguntas abiertas.',
                'Invitar a los niños y niñas a compartir sus hallazgos al finalizar el tiempo de juego.',
              ],
              recursosEducativos: ['Bloques de madera', 'Materiales naturales seguros', 'Elementos del sector hogar'],
              productoOEvidencia: 'Registro anecdótico de interacciones y descubrimientos.',
            },
            {
              numero: 'Actividad 3',
              titulo: 'Expresamos y compartimos lo vivido',
              duracion: '45 minutos',
              faseOMomento: 'Cierre y socialización',
              proposito: 'Representar libremente lo experimentado respetando la diversidad de formas de expresión infantil.',
              actividadesEstrategicas: [
                'Ofrecer diversos materiales (papel, arcilla, témperas, telas) para representar libremente la experiencia.',
                'Conversación breve en asamblea sobre cómo se sintieron y qué disfrutaron.',
              ],
              recursosEducativos: ['Cartulinas', 'Témperas no tóxicas', 'Arcilla o masa blanda'],
              productoOEvidencia: 'Producciones libres del portafolio infantil.',
            },
          ]
        : [
            {
              numero: 'Momento 1',
              titulo: 'Inicio — Asamblea y motivación lúdica',
              duracion: '10 minutos',
              faseOMomento: 'Inicio',
              proposito: 'Despertar el interés y escuchar las ideas previas en un clima afectivo y seguro.',
              actividadesEstrategicas: [
                'Saludo cálido, canción breve o elemento sorpresa conectado al tema de la jornada.',
                'Conversación abierta con preguntas sencillas acordes a la edad.',
              ],
              recursosEducativos: ['Títere o lámina ilustrada', 'Cojines o petate para asamblea'],
              productoOEvidencia: 'Participación oral, gestual o corporal en la asamblea.',
            },
            {
              numero: 'Momento 2',
              titulo: 'Desarrollo — Exploración, juego e interacción significativa',
              duracion: '25 minutos',
              faseOMomento: 'Desarrollo',
              proposito: d.proposito || `Promover la exploración activa y el juego autónomo de los niños y niñas de ${input.edad}.`,
              actividadesEstrategicas: [
                'Brindar materiales concretos y seguros al alcance de todos para la exploración libre y guiada.',
                'Acompañar respetando ritmos individuales, validando emociones y promoviendo el diálogo entre pares.',
              ],
              recursosEducativos: d.recursos ? [d.recursos] : ['Material concreto y natural seguro del aula'],
              productoOEvidencia: d.evidencia || 'Observación de acciones, interacciones y producciones espontáneas.',
            },
            {
              numero: 'Momento 3',
              titulo: 'Cierre — Recuento y metacognición infantil',
              duracion: '10 minutos',
              faseOMomento: 'Cierre',
              proposito: 'Compartir de forma breve y alegre qué hicieron y cómo se sintieron.',
              actividadesEstrategicas: [
                'Invitar voluntariamente a mostrar o contar lo que descubrieron o crearon.',
                'Cierre con canción de guardado colaborativo y transición tranquila hacia la siguiente rutina.',
              ],
              recursosEducativos: ['Producciones de los niños y niñas', 'Cestas de guardado'],
              productoOEvidencia: 'Expresión breve de sensaciones y acuerdos durante el cierre.',
            },
          ];

  const doc: DocumentoCurricularCNEB = {
    id: `doc-ini-ii-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    fechaGeneracion: new Date().toISOString(),
    tipoDocumento: input.tipoDocumento,
    nivelEducativo: 'Inicial',
    ...(input.unidadNumero ? { unidadNumero: input.unidadNumero } : {}),
    ...(input.sesionNumero ? { sesionNumero: input.sesionNumero } : {}),
    ...(input.parentDocumentoId ? { parentDocumentoId: input.parentDocumentoId } : {}),
    ...(input.pcaOrigenId ? { pcaOrigenId: input.pcaOrigenId } : {}),
    codigoNormativo: `CNEB-INICIAL v${meta.catalogVersion} · Ciclo II (R.M. N.° 281-2016-ED / R.M. N.° 159-2017-ED)`,
    tituloDocumento:
      d.titulo ||
      `${input.tipoDocumento === 'PCA' ? 'Planificación Curricular Anual' : input.tipoDocumento === 'UNIDAD' ? 'Unidad Didáctica' : 'Sesión de Aprendizaje'} — ${input.area} (${input.edad})`,
    datosInformativos: {
      dre: input.dre,
      ugel: input.ugel,
      institucionEducativa: input.institucion,
      nivel: 'Educación Inicial',
      ciclo: 'Ciclo II',
      gradoYSeccion: input.edad,
      areaCurricular: input.area,
      periodoLectivo: input.periodo,
      duracionEstimada: d.duracion || (input.tipoDocumento === 'PCA' ? 'Año lectivo (flexible)' : input.tipoDocumento === 'UNIDAD' ? '3 a 4 semanas' : '45 minutos'),
      docenteResponsable: input.docente,
      directorIE: input.director,
    },
    descripcionGeneralYCaracterizacion: `Planificación elaborada para el grupo de ${input.edad} del servicio de Jardín (Educación Inicial — Ciclo II). Contexto del aula: ${input.contexto}. Necesidades observadas: ${input.necesidadesAprendizaje}. Se prioriza el juego libre, la exploración activa, las interacciones afectivas y el respeto por el ritmo individual de cada niño y niña.`,
    situacionSignificativa: {
      contextoReal: d.situacionSignificativa || input.contexto,
      retoPedagogico: `¿Qué podemos descubrir, crear o compartir juntos a partir de nuestros intereses en ${input.area}?`,
      productoIntegrador:
        d.producto || 'Producciones infantiles libres, registros de observación y socialización con compañeros o familias.',
    },
    propositosAprendizaje,
    competenciasTransversales,
    enfoquesTransversales: [
      {
        enfoque: 'Enfoque de Derechos',
        valor: 'Respeto y participación infantil',
        actitudesObservables: 'La docente escucha y acoge la voz, gestos e iniciativas de cada niño y niña en la vida cotidiana del aula.',
      },
      {
        enfoque: 'Enfoque Inclusivo o de Atención a la Diversidad',
        valor: 'Equidad y confianza en el desarrollo infantil',
        actitudesObservables: 'Se respeta el ritmo propio de aprendizaje ofreciendo materiales accesibles y acompañamiento afectuoso.',
      },
    ],
    secuenciaDidactica,
    orientacionesEvaluacion: [
      {
        tipoEvaluacion: 'Diagnóstica',
        orientacionPedagogica: 'Observación inicial del juego libre, rutinas de adaptación e interacciones con pares y adultos.',
        tecnicasEInstrumentos: 'Observación directa, ficha de entrevista familiar y cuaderno de campo.',
      },
      {
        tipoEvaluacion: 'Formativa',
        orientacionPedagogica: 'Seguimiento continuo de avances sin presionar resultados homogéneos ni calificaciones rígidas.',
        tecnicasEInstrumentos: d.instrumento || 'Registro anecdótico, portafolio infantil y lista de cotejo.',
      },
    ],
    materialesYBibliografia: {
      paraElDocente: [
        'Programa Curricular de Educación Inicial — MINEDU (2017), R.M. N.° 281-2016-ED y R.M. N.° 159-2017-ED.',
        'Orientaciones pedagógicas para el juego libre en los sectores — MINEDU.',
      ],
      paraElEstudiante: [
        'Materiales concretos, bloques de madera, telas, cestas, cuentos ilustrados y elementos naturales seguros.',
        ...(d.recursos ? [d.recursos] : []),
      ],
    },
  };

  return doc;
}
