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
import {
  MIN_CARACTERES_CONTEXTO,
  MIN_CARACTERES_DIAGNOSTICO,
  obtenerMensajeContexto,
  obtenerMensajeDiagnostico,
} from '../../curriculum/validacion-campos-pca.ts';

export interface SecundariaValidationResult {
  valido: boolean;
  errores: string[];
  erroresCampos?: Record<string, string>;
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
  const erroresCampos: Record<string, string> = {};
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
    const msg = 'Selecciona un grado válido para Educación Secundaria (1.° a 5.° de Secundaria).';
    errores.push(msg);
    erroresCampos.grado = msg;
  }

  const ciclo = normalizeCycleInput(str(raw.ciclo), gradeNum);
  if (!ciclo) {
    const msg = 'El ciclo de Educación Secundaria debe ser Ciclo VI (1.° y 2.°) o Ciclo VII (3.°, 4.° y 5.°).';
    errores.push(msg);
    erroresCampos.grado = msg;
  } else if (gradeNum && getSecundariaCycleForGrade(gradeNum) !== ciclo) {
    const msg = `Inconsistencia de ciclo: ${gradeLabel} corresponde al Ciclo ${getSecundariaCycleForGrade(gradeNum)}, no al Ciclo ${ciclo}.`;
    errores.push(msg);
    erroresCampos.grado = msg;
  }

  const areaInput = str(raw.areaId || raw.area);
  const area = areaInput ? getSecundariaAreaByIdOrName(areaInput) : null;
  if (!area) {
    const msg = `El área "${areaInput || '(vacía)'}" no pertenece al catálogo CNEB-SECUNDARIA.`;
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
    const msg = obtenerMensajeDiagnostico('Secundaria');
    errores.push(msg);
    erroresCampos.diagnostico = msg;
  }

  const contexto = str(raw.contexto);
  if (contexto.length < MIN_CARACTERES_CONTEXTO) {
    const msg = obtenerMensajeContexto('Secundaria');
    errores.push(msg);
    erroresCampos.contexto = msg;
  }

  if (FORBIDDEN_OTHER_LEVEL_REGEX.test(JSON.stringify(raw))) {
    errores.push('No se permiten referencias a catálogos de Primaria o Inicial en Educación Secundaria.');
  }

  const selRaw =
    raw.seleccionCurricularSecundaria && typeof raw.seleccionCurricularSecundaria === 'object'
      ? (raw.seleccionCurricularSecundaria as Record<string, unknown>)
      : null;

  if (selRaw?.catalogId && selRaw.catalogId !== 'CNEB-SECUNDARIA') {
    const msg = 'La selección curricular de Secundaria debe provenir exclusivamente de CNEB-SECUNDARIA.';
    errores.push(msg);
    erroresCampos.competencias = msg;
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
    if (selValidation.errors.length > 0 && !erroresCampos.competencias) {
      erroresCampos.competencias = selValidation.errors[0];
    }
    errores.push(...selValidation.errors);
    advertencias.push(...selValidation.warnings);
  }

  if (errores.length > 0 || !area || !gradeNum || !gradeLabel || !ciclo) {
    return { valido: false, errores, erroresCampos, advertencias };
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

    const officialPerfs = getSecundariaPerformancesByGrade(comp.id, gradeNum);
    const hasExplicitPerfs = Array.isArray(obj.performances);
    const requestedPerfIds = new Set<string>();
    const requestedPerfTexts = new Set<string>();
    if (hasExplicitPerfs) {
      for (const rawPerf of obj.performances as unknown[]) {
        if (!rawPerf || typeof rawPerf !== 'object') continue;
        const pObj = rawPerf as Record<string, unknown>;
        const pId = str(pObj.id);
        const pText = str(pObj.text)
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .toLocaleLowerCase('es');
        if (pId) requestedPerfIds.add(pId);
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
        return (typeof p.id === 'string' && p.id.length > 0 && requestedPerfIds.has(p.id)) || requestedPerfTexts.has(normText);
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
        ...(p.id ? { id: p.id } : {}),
        text: p.text,
        ...(p.example ? { example: p.example } : {}),
        ...(p.examples ? { examples: p.examples } : {}),
        ...(p.note ? { note: p.note } : {}),
        ...(typeof p.printedPage === 'number' ? { printedPage: p.printedPage } : {}),
        ...(typeof p.pdfPage === 'number' ? { pdfPage: p.pdfPage } : {}),
      }));

    const std = comp.standardsByCycle[ciclo];
    const sourceAbsenceNote =
      comp.capacities.length === 0 || !std || officialPerfs.length === 0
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
