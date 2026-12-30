import {
  getSecundariaAreaByIdOrName,
  getSecundariaCatalogRefMeta,
  getSecundariaCompetencyById,
  getSecundariaCycleForGrade,
  getSecundariaPerformancesByGrade,
  normalizeSecundariaGradeLabel,
  normalizeSecundariaGradeNumber,
  validateSecundariaSelection,
  type SecundariaCycle,
} from '../../catalogs/secundaria/catalog.adapter.ts';
import type {
  SecundariaCompetencySelectionV1,
  SecundariaPlanningInputV1,
  TipoDocumentoSecundaria,
} from './secundaria-planning.types.ts';

export interface SecundariaValidationResult {
  valido: boolean;
  errores: string[];
  advertencias: string[];
  datos?: SecundariaPlanningInputV1;
}

const VALID_DOC_TYPES = new Set<TipoDocumentoSecundaria>(['PCA', 'UNIDAD', 'SESION']);
const FORBIDDEN_OTHER_LEVEL_REGEX = /cneb-primaria|cneb-inicial|educaci[oó]n\s+inicial\s*—\s*ciclo\s*i\b/i;

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeCycleInput(rawCiclo: string, gradeNum: number | null): SecundariaCycle | null {
  const cleaned = rawCiclo.toUpperCase().replace(/^CICLO\s*/i, '').trim();
  if (cleaned === 'VI' || cleaned === 'VII') return cleaned;
  if (cleaned) return null;
  return gradeNum ? getSecundariaCycleForGrade(String(gradeNum)) : null;
}

export function validateSecundariaPlanningPayload(body: unknown): SecundariaValidationResult {
  const errores: string[] = [];
  const advertencias: string[] = [];

  if (!body || typeof body !== 'object') {
    return {
      valido: false,
      errores: ['El payload de Educación Secundaria debe ser un objeto JSON válido.'],
      advertencias,
    };
  }

  const raw = body as Record<string, unknown>;
  const rawType = str(raw.tipoDocumento).toUpperCase() as TipoDocumentoSecundaria;
  if (!VALID_DOC_TYPES.has(rawType)) {
    errores.push('Tipo de documento inválido para Educación Secundaria. Usa PCA, UNIDAD o SESION.');
  }

  const gradeRaw = raw.gradoNumero ?? raw.grado;
  const gradeNum = normalizeSecundariaGradeNumber(gradeRaw);
  const gradeLabel = normalizeSecundariaGradeLabel(gradeRaw);
  if (!gradeNum || !gradeLabel) {
    errores.push('Selecciona un grado válido para Educación Secundaria (1.° a 5.° de Secundaria).');
  }

  const ciclo = normalizeCycleInput(str(raw.ciclo), gradeNum);
  if (!ciclo) {
    errores.push('El ciclo de Educación Secundaria debe ser Ciclo VI (1.° y 2.°) o Ciclo VII (3.°, 4.° y 5.°).');
  } else if (gradeNum && getSecundariaCycleForGrade(gradeNum) !== ciclo) {
    errores.push(
      `Inconsistencia de ciclo: ${gradeLabel} corresponde al Ciclo ${getSecundariaCycleForGrade(gradeNum)}, no al Ciclo ${ciclo}.`
    );
  }

  const areaInput = str(raw.areaId || raw.area);
  const area = areaInput ? getSecundariaAreaByIdOrName(areaInput) : null;
  if (!area) {
    errores.push(`El área "${areaInput || '(vacía)'}" no pertenece al catálogo CNEB-SECUNDARIA.`);
  }

  const periodo = str(raw.periodo);
  if (periodo.length < 3) {
    errores.push('El periodo de planificación es obligatorio.');
  }

  const necesidades = str(raw.necesidadesAprendizaje || raw.diagnostico);
  if (necesidades.length < 15) {
    errores.push('Describe las necesidades de aprendizaje de los estudiantes (mínimo 15 caracteres).');
  }

  const contexto = str(raw.contexto);
  if (contexto.length < 15) {
    errores.push('Describe el contexto escolar/comunitario (mínimo 15 caracteres).');
  }

  if (FORBIDDEN_OTHER_LEVEL_REGEX.test(JSON.stringify(raw))) {
    errores.push('No se permiten referencias a catálogos de Primaria o Inicial en Educación Secundaria.');
  }

  const selRaw =
    raw.seleccionCurricularSecundaria && typeof raw.seleccionCurricularSecundaria === 'object'
      ? (raw.seleccionCurricularSecundaria as Record<string, unknown>)
      : null;

  if (selRaw?.catalogId && selRaw.catalogId !== 'CNEB-SECUNDARIA') {
    errores.push('La selección curricular de Secundaria debe provenir exclusivamente de CNEB-SECUNDARIA.');
  }

  const rawCompetencies = Array.isArray(selRaw?.competencies) ? selRaw!.competencies : [];
  const rawTransversals = Array.isArray(selRaw?.transversalCompetencyIds)
    ? (selRaw!.transversalCompetencyIds as unknown[]).map((x) => str(x)).filter(Boolean)
    : [];

  if (area && gradeNum && ciclo) {
    const selValidation = validateSecundariaSelection({
      cycle: ciclo,
      areaIdOrName: area.id,
      grade: gradeNum,
      competencies: rawCompetencies.map((c) => {
        const obj = (c || {}) as Record<string, unknown>;
        return {
          competencyId: str(obj.competencyId),
          capacities: Array.isArray(obj.capacities) ? obj.capacities.map((x) => str(x)).filter(Boolean) : [],
        };
      }),
      transversalCompetencyIds: rawTransversals,
    });
    errores.push(...selValidation.errors);
    advertencias.push(...selValidation.warnings);
  }

  if (errores.length > 0 || !area || !gradeNum || !gradeLabel || !ciclo) {
    return { valido: false, errores, advertencias };
  }

  const meta = getSecundariaCatalogRefMeta();
  const normalizedCompetencies: SecundariaCompetencySelectionV1[] = rawCompetencies.map((c) => {
    const obj = c as Record<string, unknown>;
    const compId = str(obj.competencyId);
    const comp = getSecundariaCompetencyById(compId)!;
    const requestedCaps = Array.isArray(obj.capacities)
      ? obj.capacities.map((x) => str(x)).filter(Boolean)
      : [];
    const caps =
      comp.capacities.length > 0
        ? requestedCaps.length > 0
          ? comp.capacities
              .filter((cap) => requestedCaps.includes(cap.id) || requestedCaps.includes(cap.name))
              .map((cap) => cap.name)
          : comp.capacities.map((cap) => cap.name)
        : requestedCaps;

    const perfs = getSecundariaPerformancesByGrade(comp.id, gradeNum).map((p) => ({
      text: p.text,
      ...(p.example ? { example: p.example } : {}),
      ...(p.examples ? { examples: p.examples } : {}),
      ...(p.note ? { note: p.note } : {}),
      ...(typeof p.printedPage === 'number' ? { printedPage: p.printedPage } : {}),
      ...(typeof p.pdfPage === 'number' ? { pdfPage: p.pdfPage } : {}),
    }));

    const std = comp.standardsByCycle[ciclo];
    const sourceAbsenceNote =
      comp.capacities.length === 0 || !std || perfs.length === 0
        ? `Registros literales pendientes de carga documental verificada para ${comp.name} (${gradeLabel}, Ciclo ${ciclo})${comp.areaId === 'educacion-religiosa' ? ' — en proceso de ajuste por la ONDEC (p. 200 del Documento de trabajo)' : ''}.`
        : undefined;

    return {
      catalogId: 'CNEB-SECUNDARIA',
      catalogVersion: meta.catalogVersion,
      cycle: ciclo,
      areaId: area.id,
      competencyId: comp.id,
      competencyName: comp.name,
      grade: gradeLabel,
      gradeNumber: gradeNum,
      capacities: caps,
      standardText: std?.description ?? null,
      performances: perfs,
      ...(sourceAbsenceNote ? { sourceAbsenceNote } : {}),
    };
  });

  const detRaw =
    raw.detallesDocumento && typeof raw.detallesDocumento === 'object'
      ? (raw.detallesDocumento as Record<string, unknown>)
      : undefined;

  const datos: SecundariaPlanningInputV1 = {
    tipoDocumento: rawType,
    nivel: 'Secundaria',
    ciclo,
    grado: gradeLabel,
    gradoNumero: gradeNum,
    areaId: area.id,
    area: area.name,
    periodo,
    contexto,
    necesidadesAprendizaje: necesidades,
    institucion: str(raw.institucion) || 'I.E. de Educación Secundaria',
    dre: str(raw.dre) || 'DRE correspondiente',
    ugel: str(raw.ugel) || 'UGEL correspondiente',
    docente: str(raw.docente) || 'Docente del área',
    director: str(raw.director) || 'Dirección de la I.E.',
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
    seleccionCurricularSecundaria: {
      catalogId: 'CNEB-SECUNDARIA',
      catalogVersion: meta.catalogVersion,
      catalogStatus: meta.status,
      operationalStatus: meta.operationalStatus,
      documentaryAuditStatus: meta.documentaryAuditStatus,
      cycle: ciclo,
      grade: gradeLabel,
      gradeNumber: gradeNum,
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
