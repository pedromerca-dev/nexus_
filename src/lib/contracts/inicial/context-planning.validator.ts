import type {
  ContextCatalogReference,
  ContextPlanningInicialV1,
  ContextPlanningInputInicialV1,
} from './context-planning.types';

export interface ContextValidationResult {
  valido: boolean;
  errores: string[];
  advertencias: string[];
}

const FORBIDDEN_CYCLES_REGEX = /\bciclo\s*(iii|iv|v|vi|vii)\b/i;
const FORBIDDEN_PRIMARY_REF_REGEX = /cneb-primaria|competencia-primaria|r\.m\.\s*649/i;
const FORBIDDEN_DIRECTED_BABY_PHRASES = [
  /todos\s+los\s+beb[eé]s\s+(deben|tienen\s+que)\s+hacer/i,
  /el\s+ni[ñn]o\s+sigue\s+paso\s+a\s+paso\s+la\s+instrucci[oó]n\s+del\s+docente/i,
  /producto\s+final\s+id[eé]ntico/i,
];

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function formatAgesMonthsLabel(agesMonths: number[]): string {
  const uniqueSorted = Array.from(
    new Set(
      agesMonths
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 36)
    )
  ).sort((a, b) => a - b);

  if (uniqueSorted.length === 0) {
    return 'Grupo mixto Ciclo I (0 a 36 meses)';
  }
  if (uniqueSorted.length === 1) {
    return `${uniqueSorted[0]} meses`;
  }
  const min = uniqueSorted[0];
  const max = uniqueSorted[uniqueSorted.length - 1];
  return `Grupo mixto: ${min} a ${max} meses (${uniqueSorted.join(', ')} m)`;
}

export function validateContextPlanningPayload(body: unknown): ContextValidationResult {
  const errores: string[] = [];
  const advertencias: string[] = [];

  if (!body || typeof body !== 'object') {
    return { valido: false, errores: ['El payload de solicitud debe ser un objeto JSON válido.'], advertencias };
  }

  const raw = body as Record<string, unknown>;
  const input = (raw.datos && typeof raw.datos === 'object' ? raw.datos : raw) as Record<string, unknown>;

  if (input.nivelEducativo && String(input.nivelEducativo).trim().toLowerCase() !== 'inicial') {
    errores.push('Planificación de Contexto es exclusiva de Educación Inicial.');
  }

  const rawCiclo = input.ciclo ? String(input.ciclo).trim() : '';
  if (rawCiclo && !/^(i|ciclo\s*i)$/i.test(rawCiclo)) {
    errores.push('Planificación de Contexto es exclusiva del Ciclo I (Cuna). No se permiten otros ciclos.');
  }

  if (!isNonEmptyString(input.institucionEducativa)) {
    errores.push('Falta el nombre de la institución educativa o servicio.');
  }
  if (!isNonEmptyString(input.nombreGrupoAula)) {
    errores.push('Falta el nombre del grupo o aula.');
  }

  const agesRaw = Array.isArray(input.edadesMeses) ? input.edadesMeses : [];
  const agesClean = agesRaw
    .map((x) => Number(x))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 36);

  if (agesRaw.length === 0 || agesClean.length === 0) {
    errores.push('Debes indicar al menos una edad válida en meses (0 a 36) para el grupo de Ciclo I.');
  } else if (agesClean.length !== agesRaw.length) {
    errores.push('Todas las edades deben estar expresadas en meses dentro del rango de Ciclo I (0 a 36 meses).');
  }

  if (input.cantidadNinos !== undefined && input.cantidadNinos !== null && input.cantidadNinos !== '') {
    const qty = Number(input.cantidadNinos);
    if (!Number.isFinite(qty) || qty < 1 || qty > 60) {
      errores.push('La cantidad de niños debe ser un número válido entre 1 y 60.');
    }
  }

  if (!isNonEmptyString(input.caracteristicasGrupo)) {
    errores.push('Describe las características generales del grupo.');
  }
  if (!isNonEmptyString(input.interesesObservados)) {
    errores.push('Describe al menos un interés observado en el grupo.');
  }
  if (!isNonEmptyString(input.necesidadesIdentificadas)) {
    errores.push('Describe las necesidades identificadas a partir de la observación.');
  }
  if (!isNonEmptyString(input.espacioEducativo)) {
    errores.push('Describe el espacio educativo a organizar.');
  }
  if (!isNonEmptyString(input.materialesYObjetos)) {
    errores.push('Indica los materiales y objetos que pondrás a disposición.');
  }

  if (Array.isArray(input.referenciasCatalogoSeleccionadas)) {
    for (const ref of input.referenciasCatalogoSeleccionadas) {
      const r = ref as Partial<ContextCatalogReference>;
      if (r && r.catalogId && r.catalogId !== 'CNEB-INICIAL') {
        errores.push('Las referencias curriculares deben provenir exclusivamente de CNEB-INICIAL.');
      }
    }
  }

  const combinedText = JSON.stringify(input);
  if (FORBIDDEN_CYCLES_REGEX.test(combinedText)) {
    advertencias.push('Se detectó una mención a ciclos distintos de Ciclo I en la entrada. Verifica que corresponda a Cuna.');
  }
  if (FORBIDDEN_PRIMARY_REF_REGEX.test(combinedText)) {
    errores.push('No se permiten referencias al catálogo de Primaria en Planificación de Contexto de Inicial Ciclo I.');
  }

  return { valido: errores.length === 0, errores, advertencias };
}

export function normalizeContextPlanningInput(body: Record<string, unknown>): ContextPlanningInputInicialV1 {
  const input = (body.datos && typeof body.datos === 'object' ? body.datos : body) as Record<string, unknown>;
  const agesMeses = Array.from(
    new Set(
      (Array.isArray(input.edadesMeses) ? input.edadesMeses : [])
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 36)
    )
  ).sort((a, b) => a - b);

  const cantidadNinos =
    input.cantidadNinos !== undefined && input.cantidadNinos !== null && input.cantidadNinos !== ''
      ? Math.round(Number(input.cantidadNinos))
      : undefined;

  return {
    institucionEducativa: String(input.institucionEducativa || '').trim(),
    nombreGrupoAula: String(input.nombreGrupoAula || '').trim(),
    docente: isNonEmptyString(input.docente) ? input.docente.trim() : undefined,
    periodo: isNonEmptyString(input.periodo) ? input.periodo.trim() : undefined,
    fechaInicio: isNonEmptyString(input.fechaInicio) ? input.fechaInicio.trim() : undefined,
    fechaFin: isNonEmptyString(input.fechaFin) ? input.fechaFin.trim() : undefined,
    duracionReferencial: isNonEmptyString(input.duracionReferencial) ? input.duracionReferencial.trim() : undefined,
    edadesMeses: agesMeses,
    cantidadNinos: Number.isFinite(cantidadNinos) ? cantidadNinos : undefined,
    caracteristicasGrupo: String(input.caracteristicasGrupo || '').trim(),
    necesidadesParticulares: isNonEmptyString(input.necesidadesParticulares)
      ? input.necesidadesParticulares.trim()
      : undefined,
    interesesObservados: String(input.interesesObservados || '').trim(),
    accionesJuegoLibre: isNonEmptyString(input.accionesJuegoLibre) ? input.accionesJuegoLibre.trim() : undefined,
    exploracionObjetosEspacios: isNonEmptyString(input.exploracionObjetosEspacios)
      ? input.exploracionObjetosEspacios.trim()
      : undefined,
    necesidadesIdentificadas: String(input.necesidadesIdentificadas || '').trim(),
    interaccionesObservadas: isNonEmptyString(input.interaccionesObservadas)
      ? input.interaccionesObservadas.trim()
      : undefined,
    situacionesMomentosCuidado: isNonEmptyString(input.situacionesMomentosCuidado)
      ? input.situacionesMomentosCuidado.trim()
      : undefined,
    enfoqueIntencionalidad: isNonEmptyString(input.enfoqueIntencionalidad)
      ? input.enfoqueIntencionalidad.trim()
      : undefined,
    propositosContextuales: Array.isArray(input.propositosContextuales)
      ? input.propositosContextuales.map((s) => String(s || '').trim()).filter(Boolean)
      : undefined,
    referenciasCatalogoSeleccionadas: Array.isArray(input.referenciasCatalogoSeleccionadas)
      ? (input.referenciasCatalogoSeleccionadas as ContextCatalogReference[]).filter(
          (ref) => ref && ref.catalogId === 'CNEB-INICIAL'
        )
      : undefined,
    espacioEducativo: String(input.espacioEducativo || '').trim(),
    materialesYObjetos: String(input.materialesYObjetos || '').trim(),
    organizacionYDisposicion: isNonEmptyString(input.organizacionYDisposicion)
      ? input.organizacionYDisposicion.trim()
      : undefined,
    momentosCuidadoRelacionados: Array.isArray(input.momentosCuidadoRelacionados)
      ? input.momentosCuidadoRelacionados.map((s) => String(s || '').trim()).filter(Boolean)
      : undefined,
    actividadAutonomaYJuegoLibre: isNonEmptyString(input.actividadAutonomaYJuegoLibre)
      ? input.actividadAutonomaYJuegoLibre.trim()
      : undefined,
    acompanamientoAdulto: isNonEmptyString(input.acompanamientoAdulto)
      ? input.acompanamientoAdulto.trim()
      : undefined,
    criteriosObservacion: isNonEmptyString(input.criteriosObservacion) ? input.criteriosObservacion.trim() : undefined,
    evidenciasEInstrumentos: isNonEmptyString(input.evidenciasEInstrumentos)
      ? input.evidenciasEInstrumentos.trim()
      : undefined,
  };
}

export function validateContextPlanningInicialV1(doc: unknown): ContextValidationResult {
  const errores: string[] = [];
  const advertencias: string[] = [];

  if (!doc || typeof doc !== 'object') {
    return { valido: false, errores: ['El documento generado no es un objeto válido.'], advertencias };
  }

  const d = doc as Partial<ContextPlanningInicialV1>;

  if (d.schemaVersion !== 'ContextPlanningInicialV1') {
    errores.push('schemaVersion debe ser "ContextPlanningInicialV1".');
  }
  if (d.tipoDocumento !== 'PLANIFICACION_CONTEXTO') {
    errores.push('tipoDocumento debe ser "PLANIFICACION_CONTEXTO".');
  }
  if (!isNonEmptyString(d.titulo)) {
    errores.push('El documento debe incluir un título.');
  }

  if (!d.identificacion) {
    errores.push('Falta la sección identificacion.');
  } else {
    if (d.identificacion.level !== 'Inicial') {
      errores.push('identificacion.level debe ser "Inicial".');
    }
    if (d.identificacion.cycle !== 'I') {
      errores.push('identificacion.cycle debe ser "I".');
    }
    if (d.identificacion.service !== 'Cuna') {
      errores.push('identificacion.service debe ser "Cuna".');
    }
    if (!Array.isArray(d.identificacion.agesMonths) || d.identificacion.agesMonths.length === 0) {
      errores.push('identificacion.agesMonths debe contener al menos una edad en meses.');
    } else if (d.identificacion.agesMonths.some((m) => typeof m !== 'number' || m < 0 || m > 36)) {
      errores.push('identificacion.agesMonths contiene edades fuera de rango (0-36 meses).');
    }
  }

  if (!d.catalogMeta || d.catalogMeta.catalogId !== 'CNEB-INICIAL') {
    errores.push('catalogMeta.catalogId debe ser "CNEB-INICIAL".');
  }

  if (!Array.isArray(d.propositosAprendizaje) || d.propositosAprendizaje.length === 0) {
    errores.push('Debe incluir al menos un propósito de aprendizaje u observación contextual.');
  } else {
    for (const prop of d.propositosAprendizaje) {
      if (prop.catalogRef && prop.catalogRef.catalogId !== 'CNEB-INICIAL') {
        errores.push('Ningún propósito puede referenciar un catálogo distinto de CNEB-INICIAL.');
      }
      if (
        d.catalogMeta?.status !== 'verified' &&
        prop.origenCatalogo === 'catalogo-verificado'
      ) {
        errores.push(`No se pueden marcar propósitos como "catalogo-verificado" mientras CNEB-INICIAL esté en ${d.catalogMeta?.status || 'estado no verificado'}.`);
      }
    }
  }

  if (!Array.isArray(d.espaciosEducativos) || d.espaciosEducativos.length === 0) {
    errores.push('Debe incluir al menos un espacio educativo organizado.');
  }
  if (!Array.isArray(d.materialesYRecursos) || d.materialesYRecursos.length === 0) {
    errores.push('Debe incluir al menos un material o recurso.');
  }
  if (!Array.isArray(d.momentosCuidado) || d.momentosCuidado.length === 0) {
    errores.push('Debe incluir al menos un momento de cuidado con intención pedagógica.');
  }
  if (!d.actividadAutonomaYJuegoLibre || !isNonEmptyString(d.actividadAutonomaYJuegoLibre.descripcionGeneral)) {
    errores.push('Falta la sección actividadAutonomaYJuegoLibre.');
  }
  if (!d.acompanamientoEInteraccionesAdulto || !isNonEmptyString(d.acompanamientoEInteraccionesAdulto.interaccionesSensibles)) {
    errores.push('Falta la sección acompanamientoEInteraccionesAdulto.');
  }
  if (!Array.isArray(d.criteriosObservacion) || d.criteriosObservacion.length === 0) {
    errores.push('Debe incluir criterios de observación.');
  }
  if (!Array.isArray(d.evidenciasAprendizaje) || d.evidenciasAprendizaje.length === 0) {
    errores.push('Debe incluir evidencias de aprendizaje observables.');
  }
  if (!Array.isArray(d.instrumentosObservacion) || d.instrumentosObservacion.length === 0) {
    errores.push('Debe incluir instrumentos de observación.');
  }
  if (!d.revisionYReajusteContexto) {
    errores.push('Falta la sección revisionYReajusteContexto.');
  }

  // Verificar que no se filtren competencias o referencias de Primaria ni ciclos incorrectos
  const serialized = JSON.stringify(d);
  if (FORBIDDEN_PRIMARY_REF_REGEX.test(serialized)) {
    errores.push('El documento contiene referencias prohibidas al catálogo de Primaria.');
  }
  if (FORBIDDEN_CYCLES_REGEX.test(serialized)) {
    errores.push('El documento contiene menciones a ciclos distintos de Ciclo I (Cuna).');
  }
  for (const rx of FORBIDDEN_DIRECTED_BABY_PHRASES) {
    if (rx.test(serialized)) {
      advertencias.push('Se detectó una formulación potencialmente directiva; revisa que el juego libre sea iniciado por el niño.');
    }
  }

  return { valido: errores.length === 0, errores, advertencias };
}
