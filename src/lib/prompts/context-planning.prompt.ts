import { getInicialCicloICatalogStatus } from '../catalogs/inicial/catalog.adapter';
import type {
  ContextCareMoment,
  ContextPlanningInicialV1,
  ContextPlanningInputInicialV1,
} from '../contracts/inicial/context-planning.types';
import { formatAgesMonthsLabel } from '../contracts/inicial/context-planning.validator';

export const SYSTEM_INSTRUCTION_INICIAL_CICLO_I = `Eres un especialista pedagógico en Educación Inicial — Ciclo I (Cuna, 0 a 36 meses) en el Perú.
Tu tarea es redactar una PLANIFICACIÓN DE CONTEXTO auténtica, respetuosa del desarrollo infantil temprano y centrada en la observación pedagógica.

PRINCIPIOS OBLIGATORIOS (CUMPLE TODOS SIN EXCEPCIÓN):
1. La planificación de Ciclo I parte SIEMPRE de la observación real de intereses, necesidades, exploraciones y momentos de cuidado.
2. En Ciclo I NO se anticipan proyectos de acción cerrados ni se diseñan sesiones tradicionales de Primaria (NO uses inicio/desarrollo/cierre rígidos, NO uses "ficha de trabajo", NO uses "producto final").
3. NO impongas secuencias directivas rígidas para bebés o niños pequeños. El juego libre y la actividad autónoma son iniciados por el niño; el adulto no dirige el juego ni fuerza resultados uniformes.
4. Organiza ambientes seguros, accesibles, acogedores y desafiantes, y materiales pertinentes (naturales, cotidianos, no estructurados, sensoriales o motrices según edades en meses).
5. Considera los momentos de cuidado (alimentación, higiene/cambio de pañal, descanso/sueño, vestido, acogida) como momentos privilegiados con intención pedagógica, vínculo afectivo y anticipación respetuosa.
6. Describe un acompañamiento adulto sensible, disponible, atento, que observa antes de intervenir, verbaliza con calma y sostiene emocionalmente.
7. Incluye la diversidad del grupo mixto de edades en meses cuando corresponda. No uses "Ciclo III", "Ciclo IV", "Ciclo V", "Ciclo VI", "Ciclo VII" ni referencias a Primaria.
8. PROHIBIDO inventar códigos, competencias, capacidades, estándares o desempeños oficiales del MINEDU. Mientras el catálogo CNEB-INICIAL no esté en estado "verified", redacta los propósitos como intencionalidad/observación pedagógica contextual con "origenCatalogo": "pendiente-extraccion" (o "observacion-docente") y deja claros los campos oficiales opcionales sin inventarlos.
9. Incluye revisión y reajuste continuo del contexto en función de lo que se siga observando.
10. Responde ÚNICAMENTE con un objeto JSON válido que respete exactamente la estructura ContextPlanningInicialV1 solicitada.`;

export function buildContextPlanningPrompt(input: ContextPlanningInputInicialV1): string {
  const catalog = getInicialCicloICatalogStatus();
  const ageGroupLabel = formatAgesMonthsLabel(input.edadesMeses);

  const catalogBlock = catalog.isReady
    ? `Catálogo verificado disponible (${catalog.catalogId} v${catalog.version}). Utiliza únicamente referencias seleccionadas por el docente.`
    : `ATENCIÓN: El catálogo oficial ${catalog.catalogId} v${catalog.version} se encuentra en estado "${catalog.status}" (auditoría visual del PDF oficial pendiente). NO inventes textos, códigos ni competencias oficiales del MINEDU. Marca "origenCatalogo": "pendiente-extraccion" o "observacion-docente", y omite competencias/capacidades/estándares/desempeños oficiales inventados.`;

  const fechaHoy = new Date().toLocaleDateString('es-PE');

  return `Genera una Planificación de Contexto para Educación Inicial — Ciclo I (Cuna) en formato JSON estricto con schemaVersion "ContextPlanningInicialV1".

${catalogBlock}


REGLAS DE ALINEACIÓN CURRICULAR:
- Si el docente seleccionó referencias en "referenciasCatalogoSeleccionadas", consérvalas como trazabilidad en los propósitos pertinentes mediante catalogRef, competenciaReferencia y/o capacidadesReferencia.
- Cada referencia mantiene exactamente catalogId, catalogVersion, status, itemId, itemType y label recibidos. No inventes identificadores ni cambies el estado.
- Mientras status no sea "verified", el nombre seleccionado sirve como referencia preliminar para orientar la observación, pero NO afirmes que el estándar o desempeño está validado ni completes textos oficiales ausentes.
- No generes desempeños por edad cuando no estén disponibles y verificados en el catálogo. No deduzcas desempeños a partir de ejemplos.
- Si una referencia no guarda relación con los intereses y necesidades observados, no la fuerces: explica la falta de correspondencia en notasDocente o deja el propósito como observación contextual.

DATOS DE ENTRADA DEL DOCENTE:
- Institución / Servicio: ${input.institucionEducativa}
- Grupo / Aula: ${input.nombreGrupoAula}
- Docente / Cuidador responsable: ${input.docente || 'Equipo educativo de aula'}
- Periodo: ${input.periodo || 'Periodo en curso'}
- Rango de fechas: ${input.fechaInicio || 'No especificado'} a ${input.fechaFin || 'No especificado'}
- Duración referencial: ${input.duracionReferencial || 'Flexible según observación del grupo'}
- Edades en meses: ${JSON.stringify(input.edadesMeses)} (${ageGroupLabel})
- Cantidad de niños: ${input.cantidadNinos ?? 'No especificado'}
- Características del grupo: ${input.caracteristicasGrupo}
- Necesidades particulares: ${input.necesidadesParticulares || 'Ninguna adicional reportada'}
- Intereses observados: ${input.interesesObservados}
- Acciones observadas en juego libre: ${input.accionesJuegoLibre || 'Por ampliar mediante registro continuo'}
- Exploración de objetos y espacios: ${input.exploracionObjetosEspacios || 'Por ampliar mediante registro continuo'}
- Necesidades identificadas: ${input.necesidadesIdentificadas}
- Interacciones observadas: ${input.interaccionesObservadas || 'Observación abierta de vínculos y comunicación'}
- Situaciones en momentos de cuidado: ${input.situacionesMomentosCuidado || 'Atención respetuosa en los cuidados cotidianos'}
- Enfoque o intencionalidad docente: ${input.enfoqueIntencionalidad || 'Acompañar la autonomía, exploración sensorial y seguridad afectiva'}
- Propósitos contextuales indicados: ${JSON.stringify(input.propositosContextuales || [])}
- Referencias de catálogo seleccionadas: ${JSON.stringify(input.referenciasCatalogoSeleccionadas || [])}
- Espacio educativo a organizar: ${input.espacioEducativo}
- Materiales y objetos: ${input.materialesYObjetos}
- Organización y disposición: ${input.organizacionYDisposicion || 'Disposición accesible al alcance de los niños según edad'}
- Momentos de cuidado relacionados: ${JSON.stringify(input.momentosCuidadoRelacionados || ['Alimentación', 'Higiene y cambio de pañal', 'Descanso y sueño'])}
- Actividad autónoma y juego libre: ${input.actividadAutonomaYJuegoLibre || 'Juego libre e iniciativa espontánea del niño en espacio seguro'}
- Acompañamiento del adulto: ${input.acompanamientoAdulto || 'Presencia disponible, observación atenta y verbalización calma'}
- Criterios de observación propuestos: ${input.criteriosObservacion || 'A definir según intereses y necesidades observadas'}
- Evidencias e instrumentos propuestos: ${input.evidenciasEInstrumentos || 'Registros anecdóticos y cuaderno de observación'}

DEVUELVE EXACTAMENTE ESTE ESQUEMA JSON (sin texto fuera del JSON, sin bloques markdown):
{
  "schemaVersion": "ContextPlanningInicialV1",
  "tipoDocumento": "PLANIFICACION_CONTEXTO",
  "titulo": "string descriptivo y cálido centrado en el contexto y grupo",
  "subtitulo": "string breve con edades y enfoque",
  "fechaGeneracion": "${fechaHoy}",
  "identificacion": {
    "institucionEducativa": "${input.institucionEducativa}",
    "nombreGrupoAula": "${input.nombreGrupoAula}",
    "docente": "${input.docente || 'Equipo educativo de aula'}",
    "periodo": "${input.periodo || 'Periodo en curso'}",
    "fechaInicio": "${input.fechaInicio || ''}",
    "fechaFin": "${input.fechaFin || ''}",
    "duracionReferencial": "${input.duracionReferencial || 'Flexible según observación'}",
    "level": "Inicial",
    "cycle": "I",
    "service": "Cuna",
    "agesMonths": ${JSON.stringify(input.edadesMeses)},
    "ageGroupLabel": "${ageGroupLabel}",
    "cantidadNinos": ${input.cantidadNinos ?? 'null'}
  },
  "catalogMeta": {
    "catalogId": "CNEB-INICIAL",
    "catalogVersion": "${catalog.version}",
    "status": "${catalog.status}",
    "avisoCatalogo": "Catálogo oficial CNEB-INICIAL pendiente de extracción verificada; los propósitos se expresan desde la observación pedagógica sin inventar competencias oficiales."
  },
  "caracterizacionGrupo": {
    "descripcionGeneral": "string",
    "diversidadEdadesYEtapas": "string",
    "necesidadesParticulares": "string",
    "caracterizacionPorObservacion": "string"
  },
  "observacionPedagogica": {
    "interesesObservados": ["string"],
    "necesidadesIdentificadas": ["string"],
    "actuacionesYExploracionesObservadas": ["string"],
    "interaccionesObservadas": ["string"],
    "situacionesEnCuidados": ["string"],
    "sintesisInterpretativa": "string"
  },
  "propositosAprendizaje": [
    {
      "id": "prop-1",
      "descripcion": "Propósito formulado desde la observación (no directivo ni estandarizado)",
      "origenCatalogo": "pendiente-extraccion",
      "criterioObservacion": "Indicador observable y respetuoso del ritmo individual"
    }
  ],
  "criteriosObservacion": ["string"],
  "espaciosEducativos": [
    {
      "nombre": "string",
      "descripcionDisposicion": "string",
      "propositoDesarrollo": "string",
      "seguridadYAccesibilidad": "string"
    }
  ],
  "materialesYRecursos": [
    {
      "nombre": "string",
      "tipo": "natural | no-estructurado | cotidiano | sensorial | motriz | lectura | otro",
      "disposicion": "string",
      "posibilidadesExploracion": "string",
      "criterioSeguridad": "string"
    }
  ],
  "momentosCuidado": [
    {
      "momento": "Alimentación | Higiene y cambio de pañal | Descanso y sueño | Vestido | Acogida y despedida | Otro momento de cuidado",
      "intencionPedagogica": "string",
      "anticipacionYParticipacion": "string",
      "acompanamientoAdulto": "string"
    }
  ],
  "actividadAutonomaYJuegoLibre": {
    "descripcionGeneral": "string",
    "rolDelNino": "string",
    "organizacionTiempoYEspacio": "string",
    "respetoRitmoEIniciativa": "string",
    "alertasNoDirectividad": "string"
  },
  "acompanamientoEInteraccionesAdulto": {
    "presenciaYDisponibilidad": "string",
    "interaccionesSensibles": "string",
    "comunicacionYLenguaje": "string",
    "contencionEmocional": "string",
    "intervencionesRespetuosas": "string"
  },
  "evidenciasAprendizaje": [
    {
      "tipoEvidencia": "string",
      "queObservar": "string",
      "instrumento": "string",
      "frecuenciaRegistro": "string"
    }
  ],
  "instrumentosObservacion": ["string"],
  "revisionYReajusteContexto": {
    "aspectosARevisar": ["string"],
    "preguntasReflexionDocente": ["string"],
    "posiblesReajustesContexto": ["string"],
    "notasReajuste": "string"
  }
}`;
}

function splitToBullets(text: string | undefined, fallback: string[]): string[] {
  if (!text || !text.trim()) return fallback;
  const parts = text
    .split(/[\n;•]+/)
    .map((s) => s.replace(/^[-*]\s*/, '').trim())
    .filter((s) => s.length > 2);
  return parts.length > 0 ? parts : [text.trim()];
}

function normalizeMomentoCuidado(label: string): ContextCareMoment['momento'] {
  const lower = label.toLowerCase();
  if (lower.includes('aliment')) return 'Alimentación';
  if (lower.includes('higiene') || lower.includes('pañal') || lower.includes('aseo') || lower.includes('baño')) {
    return 'Higiene y cambio de pañal';
  }
  if (lower.includes('descanso') || lower.includes('sueño') || lower.includes('siesta')) return 'Descanso y sueño';
  if (lower.includes('vestid') || lower.includes('ropa') || lower.includes('cambio de ropa')) return 'Vestido';
  if (lower.includes('acogid') || lower.includes('despedid') || lower.includes('llegad')) return 'Acogida y despedida';
  return 'Otro momento de cuidado';
}

/**
 * Contingencia local determinista exclusiva para Educación Inicial — Ciclo I (Cuna).
 * Se usa únicamente cuando no hay clave de IA disponible o todos los proveedores externos fallan.
 * Nunca inventa competencias oficiales del MINEDU ni reutiliza lógica de Primaria.
 */
export function construirContingenciaPlanificacionContexto(
  input: ContextPlanningInputInicialV1
): ContextPlanningInicialV1 {
  const catalog = getInicialCicloICatalogStatus();
  const ageGroupLabel = formatAgesMonthsLabel(input.edadesMeses);
  const intereses = splitToBullets(input.interesesObservados, ['Exploración sensorial de objetos cotidianos']);
  const necesidades = splitToBullets(input.necesidadesIdentificadas, ['Seguridad afectiva y libertad de movimiento']);
  const actuaciones = splitToBullets(
    [input.accionesJuegoLibre, input.exploracionObjetosEspacios].filter(Boolean).join('\n'),
    ['Observación abierta de desplazamientos, manipulación y exploración libre']
  );
  const interacciones = splitToBullets(input.interaccionesObservadas, [
    'Búsqueda de mirada, gestos y acompañamiento adulto cercano',
  ]);
  const cuidados = splitToBullets(input.situacionesMomentosCuidado, [
    'Anticipación verbal y participación gradual según el momento madurativo',
  ]);
  const materialesLista = splitToBullets(input.materialesYObjetos, ['Objetos cotidianos seguros de distintos tamaños y texturas']);

  const momentosSeleccionados =
    input.momentosCuidadoRelacionados && input.momentosCuidadoRelacionados.length > 0
      ? input.momentosCuidadoRelacionados
      : ['Alimentación', 'Higiene y cambio de pañal', 'Descanso y sueño'];

  const propositosBase =
    input.propositosContextuales && input.propositosContextuales.length > 0
      ? input.propositosContextuales
      : [
          `Favorecer la exploración libre y autónoma en un entorno seguro que responda a: ${intereses[0]}.`,
          `Sostener el bienestar emocional y la confianza básica atendiendo a: ${necesidades[0]}.`,
        ];

  return {
    schemaVersion: 'ContextPlanningInicialV1',
    tipoDocumento: 'PLANIFICACION_CONTEXTO',
    titulo: `Planificación de Contexto — ${input.nombreGrupoAula}`,
    subtitulo: `Educación Inicial · Ciclo I (Cuna) · ${ageGroupLabel}`,
    fechaGeneracion: new Date().toLocaleDateString('es-PE'),
    identificacion: {
      institucionEducativa: input.institucionEducativa,
      nombreGrupoAula: input.nombreGrupoAula,
      docente: input.docente || 'Equipo educativo de aula',
      periodo: input.periodo || 'Periodo en curso',
      fechaInicio: input.fechaInicio,
      fechaFin: input.fechaFin,
      duracionReferencial: input.duracionReferencial || 'Flexible según la observación continua del grupo',
      level: 'Inicial',
      cycle: 'I',
      service: 'Cuna',
      agesMonths: input.edadesMeses,
      ageGroupLabel,
      cantidadNinos: input.cantidadNinos,
    },
    catalogMeta: {
      catalogId: 'CNEB-INICIAL',
      catalogVersion: catalog.version,
      status: catalog.status,
      avisoCatalogo:
        'Catálogo oficial CNEB-INICIAL extraído del texto fuente del Programa Curricular y pendiente de auditoría visual del PDF original. Los propósitos se registran como intencionalidad pedagógica contextual sin inventar competencias, capacidades, estándares ni desempeños oficiales.',
    },
    caracterizacionGrupo: {
      descripcionGeneral: input.caracteristicasGrupo,
      diversidadEdadesYEtapas:
        input.edadesMeses.length > 1
          ? `Grupo mixto (${ageGroupLabel}). Se prevén apoyos y materiales diferenciados para acompañar ritmos de desplazamiento, manipulación, comunicación y autonomía propios de cada edad en meses.`
          : `Grupo de ${ageGroupLabel}. Se respeta el ritmo singular de cada niño sin esperar respuestas uniformes.`,
      necesidadesParticulares:
        input.necesidadesParticulares || 'Sin necesidades particulares adicionales reportadas; mantener observación atenta.',
      caracterizacionPorObservacion:
        'Esta caracterización es viva y se actualiza continuamente a partir de registros de observación en juego libre y momentos de cuidado.',
    },
    observacionPedagogica: {
      interesesObservados: intereses,
      necesidadesIdentificadas: necesidades,
      actuacionesYExploracionesObservadas: actuaciones,
      interaccionesObservadas: interacciones,
      situacionesEnCuidados: cuidados,
      sintesisInterpretativa:
        input.enfoqueIntencionalidad ||
        `El grupo muestra disposición para explorar desde su propia iniciativa (${intereses[0]}). El contexto se organiza para responder de forma sensible a ${necesidades[0]}, evitando consignas directivas o resultados uniformes.`,
    },
    propositosAprendizaje: propositosBase.map((descripcion, idx) => ({
      id: `prop-ctx-${idx + 1}`,
      descripcion,
      origenCatalogo: 'pendiente-extraccion',
      criterioObservacion:
        input.criteriosObservacion ||
        'Observar si el niño se involucra con iniciativa propia, expresa comodidad/curiosidad y explora según su ritmo individual.',
    })),
    criteriosObservacion: splitToBullets(input.criteriosObservacion, [
      'Iniciativa espontánea al acercarse, elegir y explorar objetos o espacios.',
      'Expresión gestual, postural o verbal de bienestar, agrado o solicitud de apoyo.',
      'Participación progresiva y voluntaria durante los momentos de cuidado cotidiano.',
    ]),
    espaciosEducativos: [
      {
        nombre: input.espacioEducativo,
        descripcionDisposicion:
          input.organizacionYDisposicion ||
          'Superficie firme y cálida a nivel del piso, despejada para el libre desplazamiento, con materiales agrupados de manera visible y accesible.',
        propositoDesarrollo:
          'Promover la autonomía de movimiento, la exploración sensorial tranquila y la seguridad afectiva en un entorno predecible.',
        seguridadYAccesibilidad:
          'Sin obstáculos ni piezas pequeñas con riesgo de asfixia; ventilación, iluminación natural y visibilidad permanente del adulto.',
      },
    ],
    materialesYRecursos: materialesLista.map((mat) => ({
      nombre: mat,
      tipo: 'no-estructurado',
      disposicion: 'Al alcance directo de los niños en cestos bajos o repisas estables, en cantidad suficiente para evitar disputas innecesarias.',
      posibilidadesExploracion: 'Permite apilar, trasvasar, sacudir, comparar texturas, tamaños y sonidos según el interés de cada niño.',
      criterioSeguridad: 'Revisar bordes lisos, limpieza frecuente, tamaño seguro para la edad y ausencia de tóxicos.',
    })),
    momentosCuidado: momentosSeleccionados.map((label) => ({
      momento: normalizeMomentoCuidado(label),
      intencionPedagogica:
        'Convertir el cuidado cotidiano en un encuentro afectivo, respetuoso y comunicativo que fortalezca el vínculo y la autonomía.',
      anticipacionYParticipacion:
        'Anticipar con voz pausada lo que va a suceder, esperar la respuesta gestual o postural del niño y permitir su cooperación gradual sin apuros.',
      acompanamientoAdulto:
        'Contacto visual, escucha atenta, gestos suaves y disponibilidad emocional durante todo el momento.',
    })),
    actividadAutonomaYJuegoLibre: {
      descripcionGeneral:
        input.actividadAutonomaYJuegoLibre ||
        'Tiempo protegido de juego libre en el que cada niño elige cómo moverse, qué objetos explorar y con quién interactuar desde su propia iniciativa.',
      rolDelNino: 'Protagonista activo que descubre, experimenta, repite acciones por placer y autorregula su ritmo.',
      organizacionTiempoYEspacio:
        'Ambiente preparado antes de la llegada de los niños, con tiempos amplios que evitan interrupciones abruptas.',
      respetoRitmoEIniciativa:
        'No se asignan turnos obligatorios ni se exige producir un objeto final; se respetan las pausas de descanso u observación.',
      alertasNoDirectividad:
        'Evitar demostrar "cómo se debe jugar", dirigir secuencias rígidas o corregir la exploración creativa cuando es segura.',
    },
    acompanamientoEInteraccionesAdulto: {
      presenciaYDisponibilidad:
        input.acompanamientoAdulto ||
        'Adulto ubicado en una postura baja y serena, disponible como base segura sin invadir el espacio de juego.',
      interaccionesSensibles:
        'Responde oportunamente a miradas, gestos y vocalizaciones, reconociendo el esfuerzo y la curiosidad de cada niño.',
      comunicacionYLenguaje:
        'Describe con calma acciones, sensaciones y necesidades respetando los tiempos de respuesta del niño.',
      contencionEmocional:
        'Acoge emociones intensas o momentos de frustración con cercanía, tono suave y seguridad corporal.',
      intervencionesRespetuosas:
        'Interviene solo cuando hay riesgo físico, solicitud explícita de apoyo o necesidad de mediar con respeto entre pares.',
    },
    evidenciasAprendizaje: [
      {
        tipoEvidencia: 'Actuaciones espontáneas en juego libre',
        queObservar: 'Acciones de exploración, desplazamientos, elecciones de materiales e interacciones iniciadas por el niño.',
        instrumento: input.evidenciasEInstrumentos || 'Registro anecdótico y cuaderno de observación',
        frecuenciaRegistro: 'Semanal y ante hitos significativos',
      },
      {
        tipoEvidencia: 'Participación en momentos de cuidado',
        queObservar: 'Señales de anticipación, calma, vínculo afectivo y colaboración progresiva.',
        instrumento: 'Registro diario de observación de cuidados',
        frecuenciaRegistro: 'Continua',
      },
    ],
    instrumentosObservacion: splitToBullets(input.evidenciasEInstrumentos, [
      'Registro anecdótico',
      'Cuaderno de observación docente',
      'Registro fotográfico respetuoso (uso pedagógico autorizado)',
    ]),
    revisionYReajusteContexto: {
      aspectosARevisar: [
        'Pertinencia de los materiales según el interés real mostrado durante la semana.',
        'Fluidez de la circulación y comodidad postural de todas las edades del grupo.',
        'Calidad de las anticipaciones y calma en los momentos de cuidado.',
      ],
      preguntasReflexionDocente: [
        '¿Qué exploraciones sostuvieron la atención de los niños sin intervención directa?',
        '¿Qué objetos perdieron interés o generaron sobreestimulación y requieren retirarse o rotarse?',
        '¿Cómo respondieron los niños de distintas edades en meses a la disposición del espacio?',
      ],
      posiblesReajustesContexto: [
        'Rotar o reducir materiales para favorecer la concentración y la calma.',
        'Reorganizar alturas o zonas de apoyo motriz según los nuevos desplazamientos observados.',
        'Actualizar los propósitos de observación a partir de nuevas necesidades detectadas.',
      ],
      notasReajuste: 'Completar tras el periodo de observación para retroalimentar la siguiente planificación de contexto.',
    },
  };
}
