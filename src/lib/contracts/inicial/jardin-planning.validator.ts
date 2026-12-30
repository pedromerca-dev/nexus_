import {
  getInicialAreaByIdOrName,
  getInicialCatalogRefMeta,
  getInicialCompetencyById,
  getInicialPerformanceAbsences,
  getInicialPerformancesByAge,
  normalizeInicialCycleIIAge,
  validateInicialSelection,
} from '../../catalogs/inicial/catalog.adapter.ts';
import type {
  JardinCompetencySelectionV1,
  JardinPlanningInputV1,
  TipoDocumentoJardin,
} from './jardin-planning.types.ts';
import {
  MIN_CARACTERES_CONTEXTO,
  MIN_CARACTERES_DIAGNOSTICO,
  obtenerMensajeContexto,
  obtenerMensajeDiagnostico,
} from '../../curriculum/validacion-campos-pca.ts';

export interface JardinValidationResult {
  valido: boolean;
  errores: string[];
  erroresCampos?: Record<string, string>;
  advertencias: string[];
  datos?: JardinPlanningInputV1;
}

const VALID_DOC_TYPES = new Set<TipoDocumentoJardin>(['PCA', 'UNIDAD', 'SESION']);
const FORBIDDEN_PRIMARIA_REGEX = /cneb-primaria|r\.m\.\s*649/i;

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateJardinPlanningPayload(body: unknown): JardinValidationResult {
  const errores: string[] = [];
  const erroresCampos: Record<string, string> = {};
  const advertencias: string[] = [];

  if (!body || typeof body !== 'object') {
    return { valido: false, errores: ['El payload de Jardín (Ciclo II) debe ser un objeto JSON válido.'], advertencias };
  }

  const raw = body as Record<string, unknown>;
  const rawType = str(raw.tipoDocumento).toUpperCase() as TipoDocumentoJardin;
  if (!VALID_DOC_TYPES.has(rawType)) {
    errores.push('Tipo de documento inválido para Jardín (Ciclo II). Usa PCA, UNIDAD o SESION.');
  }

  const rawCiclo = str(raw.ciclo).toUpperCase().replace(/^CICLO\s*/i, '');
  if (rawCiclo && rawCiclo !== 'II') {
    const msg = 'El configurador de Jardín es exclusivo del Ciclo II (3, 4 y 5 años).';
    errores.push(msg);
    erroresCampos.grado = msg;
  }

  const edadRaw = str(raw.edad || raw.grado);
  const edad = normalizeInicialCycleIIAge(edadRaw);
  if (!edad) {
    const msg = 'Selecciona una edad válida para Jardín (Ciclo II): 3 años, 4 años o 5 años.';
    errores.push(msg);
    erroresCampos.grado = msg;
  }

  const areaInput = str(raw.areaId || raw.area);
  const area = areaInput ? getInicialAreaByIdOrName('II', areaInput) : null;
  if (!area) {
    const msg = `El área "${areaInput || '(vacía)'}" no pertenece al catálogo CNEB-INICIAL Ciclo II.`;
    errores.push(msg);
    erroresCampos.area = msg;
  }

  const periodo = str(raw.periodo);
  if (periodo.length < 3) {
    const msg = 'El periodo de planificación es obligatorio.';
    errores.push(msg);
    erroresCampos.periodo = msg;
  }

  const necesidades = str(raw.necesidadesAprendizaje) || str(raw.diagnostico);
  if (necesidades.length < MIN_CARACTERES_DIAGNOSTICO) {
    const msg = obtenerMensajeDiagnostico('Inicial');
    errores.push(msg);
    erroresCampos.diagnostico = msg;
  }

  const contexto = str(raw.contexto);
  if (contexto.length < MIN_CARACTERES_CONTEXTO) {
    const msg = obtenerMensajeContexto('Inicial');
    errores.push(msg);
    erroresCampos.contexto = msg;
  }

  if (FORBIDDEN_PRIMARIA_REGEX.test(JSON.stringify(raw))) {
    errores.push('No se permiten referencias al catálogo de Primaria en Educación Inicial Ciclo II.');
  }

  const selRaw =
    raw.seleccionCurricularInicial && typeof raw.seleccionCurricularInicial === 'object'
      ? (raw.seleccionCurricularInicial as Record<string, unknown>)
      : null;

  const rawCompetencies = Array.isArray(selRaw?.competencies) ? selRaw!.competencies : [];
  const rawTransversals = Array.isArray(selRaw?.transversalCompetencyIds)
    ? (selRaw!.transversalCompetencyIds as unknown[]).map((x) => str(x)).filter(Boolean)
    : [];

  if (selRaw?.catalogId && selRaw.catalogId !== 'CNEB-INICIAL') {
    const msg = 'La selección curricular de Jardín debe provenir exclusivamente de CNEB-INICIAL.';
    errores.push(msg);
    erroresCampos.competencias = msg;
  }

  if (area && edad) {
    const selValidation = validateInicialSelection({
      cycle: 'II',
      areaIdOrName: area.id,
      age: edad,
      competencies: rawCompetencies.map((c) => {
        const obj = (c || {}) as Record<string, unknown>;
        return {
          competencyId: str(obj.competencyId),
          capacities: Array.isArray(obj.capacities) ? obj.capacities.map((x) => str(x)).filter(Boolean) : [],
        };
      }),
      transversalCompetencyIds: rawTransversals,
    });
    if (selValidation.errors.length > 0 && !erroresCampos.competencias) {
      erroresCampos.competencias = selValidation.errors[0];
    }
    errores.push(...selValidation.errors);
    advertencias.push(...selValidation.warnings);
  }

  if (errores.length > 0 || !area || !edad) {
    return { valido: false, errores, erroresCampos, advertencias };
  }

  const meta = getInicialCatalogRefMeta();
  const normalizedCompetencies: JardinCompetencySelectionV1[] = rawCompetencies.map((c) => {
    const obj = c as Record<string, unknown>;
    const compId = str(obj.competencyId);
    const comp = getInicialCompetencyById(compId)!;
    const requestedCaps = Array.isArray(obj.capacities)
      ? obj.capacities.map((x) => str(x)).filter(Boolean)
      : [];
    const caps =
      requestedCaps.length > 0
        ? comp.capacities
            .filter((cap) => requestedCaps.includes(cap.id) || requestedCaps.includes(cap.name))
            .map((cap) => cap.name)
        : comp.capacities.map((cap) => cap.name);

    const officialPerfs = getInicialPerformancesByAge(comp.id, edad);
    const hasExplicitPerfs = Array.isArray(obj.performances);
    const requestedPerfTexts = new Set<string>();
    if (hasExplicitPerfs) {
      for (const rawPerf of obj.performances as unknown[]) {
        if (!rawPerf || typeof rawPerf !== 'object') continue;
        const pText = str((rawPerf as Record<string, unknown>).text)
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLocaleLowerCase('es');
        if (pText) requestedPerfTexts.add(pText);
      }
    }

    const seenPerfNorm = new Set<string>();
    const perfs = officialPerfs
      .filter((p) => {
        if (!hasExplicitPerfs) return true;
        const normText = p.text
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLocaleLowerCase('es');
        return requestedPerfTexts.has(normText);
      })
      .filter((p) => {
        const normText = p.text
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLocaleLowerCase('es');
        if (!normText || seenPerfNorm.has(normText)) return false;
        seenPerfNorm.add(normText);
        return true;
      })
      .map((p) => ({
        text: p.text,
        ...(p.example ? { example: p.example } : {}),
        ...(p.printedPage ? { printedPage: p.printedPage } : {}),
        ...(p.pdfPage !== undefined ? { pdfPage: p.pdfPage } : {}),
      }));
    const absences = getInicialPerformanceAbsences(comp.id, edad);

    return {
      catalogId: 'CNEB-INICIAL',
      catalogVersion: meta.catalogVersion,
      cycle: 'II',
      areaId: area.id,
      competencyId: comp.id,
      competencyName: comp.name,
      age: edad,
      capacities: caps,
      standardText: comp.standard?.text ?? null,
      performances: perfs,
      ...(officialPerfs.length === 0 && absences[0]?.note ? { sourceAbsenceNote: absences[0].note } : {}),
    };
  });

  const detRaw =
    raw.detallesDocumento && typeof raw.detallesDocumento === 'object'
      ? (raw.detallesDocumento as Record<string, unknown>)
      : undefined;

  const datos: JardinPlanningInputV1 = {
    tipoDocumento: rawType,
    nivel: 'Inicial',
    ciclo: 'II',
    servicio: 'Jardín',
    edad,
    areaId: area.id,
    area: area.name,
    periodo,
    contexto,
    necesidadesAprendizaje: necesidades,
    institucion: str(raw.institucion) || 'I.E.I. de Educación Inicial',
    dre: str(raw.dre) || 'DRE correspondiente',
    ugel: str(raw.ugel) || 'UGEL correspondiente',
    docente: str(raw.docente) || 'Docente de aula',
    director: str(raw.director) || 'Dirección de la I.E.I.',
    ...(detRaw
      ? {
          detallesDocumento: {
            ...(str(detRaw.titulo) ? { titulo: str(detRaw.titulo) } : {}),
            ...(str(detRaw.situacionSignificativa) ? { situacionSignificativa: str(detRaw.situacionSignificativa) } : {}),
            ...(str(detRaw.proposito) ? { proposito: str(detRaw.proposito) } : {}),
            ...(str(detRaw.duracion) ? { duracion: str(detRaw.duracion) } : {}),
            ...(str(detRaw.producto) ? { producto: str(detRaw.producto) } : {}),
            ...(str(detRaw.criteriosEvaluacion) ? { criteriosEvaluacion: str(detRaw.criteriosEvaluacion) } : {}),
            ...(str(detRaw.evidencia) ? { evidencia: str(detRaw.evidencia) } : {}),
            ...(str(detRaw.instrumento) ? { instrumento: str(detRaw.instrumento) } : {}),
            ...(str(detRaw.recursos) ? { recursos: str(detRaw.recursos) } : {}),
          },
        }
      : {}),
    seleccionCurricularInicial: {
      catalogId: 'CNEB-INICIAL',
      catalogVersion: meta.catalogVersion,
      catalogStatus: meta.status,
      cycle: 'II',
      service: 'Jardín',
      age: edad,
      areaId: area.id,
      areaName: area.name,
      competencies: normalizedCompetencies,
      transversalCompetencyIds: rawTransversals,
    },
    ...(str(raw.instruccionRegeneracion) ? { instruccionRegeneracion: str(raw.instruccionRegeneracion) } : {}),
    ...(typeof raw.unidadNumero === 'number' && Number.isFinite(raw.unidadNumero) && raw.unidadNumero >= 1
      ? { unidadNumero: Math.floor(raw.unidadNumero) }
      : {}),
    ...(typeof raw.sesionNumero === 'number' && Number.isFinite(raw.sesionNumero) && raw.sesionNumero >= 1
      ? { sesionNumero: Math.floor(raw.sesionNumero) }
      : {}),
    ...(str(raw.parentDocumentoId) ? { parentDocumentoId: str(raw.parentDocumentoId) } : {}),
    ...(str(raw.pcaOrigenId) ? { pcaOrigenId: str(raw.pcaOrigenId) } : {}),
    ...(str(raw.contextoContinuidadRama) ? { contextoContinuidadRama: str(raw.contextoContinuidadRama) } : {}),
  };

  return { valido: true, errores: [], advertencias, datos };
}
