import metadata from './metadata.json' with { type: 'json' };
import catalog from './catalog.json' with { type: 'json' };

export type SecundariaCycle = 'VI' | 'VII';
export type SecundariaGradeNumber = 1 | 2 | 3 | 4 | 5;
export type SecundariaGradeLabel =
  | '1.° de Secundaria'
  | '2.° de Secundaria'
  | '3.° de Secundaria'
  | '4.° de Secundaria'
  | '5.° de Secundaria';

export interface SecundariaSourceRef {
  document: string;
  pdfPages?: number[];
  printedPages?: number[];
}

export interface SecundariaCapacity {
  id: string;
  name: string;
  description: string;
  sourceRef?: SecundariaSourceRef;
}

export interface SecundariaStandard {
  description: string;
  sourceRef?: SecundariaSourceRef;
  verificationStatus?: string;
}

export interface SecundariaPerformance {
  id?: string;
  text: string;
  example?: string;
  examples?: string[];
  note?: string;
  sourceRef?: SecundariaSourceRef;
  printedPage?: number;
  pdfPage?: number;
}

export interface SecundariaArea {
  id: string;
  name: string;
  section: string;
  competencyIds: string[];
  sourceRef: SecundariaSourceRef;
  status: string;
}

export interface SecundariaCompetency {
  id: string;
  areaId: string | null;
  areaName: string | null;
  name: string;
  cycle: SecundariaCycle | null;
  grades: SecundariaGradeNumber[];
  capacities: SecundariaCapacity[];
  standardsByCycle: Record<SecundariaCycle, SecundariaStandard | null>;
  performancesByGrade: Record<string, SecundariaPerformance[]>;
  sourceRef: SecundariaSourceRef;
  verificationStatus: string;
  extractionNotes?: string;
  isTransversal?: boolean;
}

export interface SecundariaCatalogSnapshot {
  catalogId: 'CNEB-SECUNDARIA';
  version: string;
  level: 'Secundaria';
  cycle: SecundariaCycle;
  grades: SecundariaGradeNumber[];
  areas: SecundariaArea[];
  competencies: SecundariaCompetency[];
  transversalCompetencies: SecundariaCompetency[];
  status: string;
  operationalStatus: 'ready' | 'disabled';
  documentaryAuditStatus: string;
  generationEnabled: boolean;
  isReady: boolean;
}

export interface SecundariaSelectionInput {
  cycle: SecundariaCycle;
  areaIdOrName: string;
  grade: SecundariaGradeNumber | SecundariaGradeLabel | string | number;
  competencies: Array<{ competencyId: string; capacities?: string[] }>;
  transversalCompetencyIds?: string[];
}

export interface SecundariaSelectionValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export const SECUNDARIA_GRADES: ReadonlyArray<{
  grade: SecundariaGradeNumber;
  label: SecundariaGradeLabel;
  cycle: SecundariaCycle;
}> = [
  { grade: 1, label: '1.° de Secundaria', cycle: 'VI' },
  { grade: 2, label: '2.° de Secundaria', cycle: 'VI' },
  { grade: 3, label: '3.° de Secundaria', cycle: 'VII' },
  { grade: 4, label: '4.° de Secundaria', cycle: 'VII' },
  { grade: 5, label: '5.° de Secundaria', cycle: 'VII' },
];

const GRADE_LABEL_BY_NUM: Record<SecundariaGradeNumber, SecundariaGradeLabel> = {
  1: '1.° de Secundaria',
  2: '2.° de Secundaria',
  3: '3.° de Secundaria',
  4: '4.° de Secundaria',
  5: '5.° de Secundaria',
};

function normText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeSecundariaGradeNumber(raw: unknown): SecundariaGradeNumber | null {
  if (typeof raw === 'number' && [1, 2, 3, 4, 5].includes(raw)) {
    return raw as SecundariaGradeNumber;
  }
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return null;
  if (/primaria|inicial|cuna|jardin|jardín|años|anos|meses/.test(s)) return null;
  if (/^[1-5]$/.test(s)) return Number(s) as SecundariaGradeNumber;
  if (/\b(1|primer[oa]?|1ro|1\.?°|1\.?º)\b/.test(s) && /secundaria|^1/.test(s)) return 1;
  if (/\b(2|segund[oa]|2do|2\.?°|2\.?º)\b/.test(s) && /secundaria|^2/.test(s)) return 2;
  if (/\b(3|tercer[oa]?|3ro|3\.?°|3\.?º)\b/.test(s) && /secundaria|^3/.test(s)) return 3;
  if (/\b(4|cuart[oa]|4to|4\.?°|4\.?º)\b/.test(s) && /secundaria|^4/.test(s)) return 4;
  if (/\b(5|quint[oa]|5to|5\.?°|5\.?º)\b/.test(s) && /secundaria|^5/.test(s)) return 5;
  const digitMatch = s.match(/^([1-5])\s*[.°º]?/);
  if (digitMatch) return Number(digitMatch[1]) as SecundariaGradeNumber;
  return null;
}

export function normalizeSecundariaGradeLabel(raw: unknown): SecundariaGradeLabel | null {
  const num = normalizeSecundariaGradeNumber(raw);
  return num ? GRADE_LABEL_BY_NUM[num] : null;
}

export function getSecundariaCycleForGrade(
  grade: SecundariaGradeNumber | SecundariaGradeLabel | string | number
): SecundariaCycle | null {
  const num = normalizeSecundariaGradeNumber(grade);
  if (!num) return null;
  return num <= 2 ? 'VI' : 'VII';
}

export function getSecundariaGradesForCycle(cycle: SecundariaCycle): SecundariaGradeNumber[] {
  return cycle === 'VI' ? [1, 2] : [3, 4, 5];
}

function normalizeCapacity(compId: string, raw: unknown, index: number): SecundariaCapacity | null {
  if (typeof raw === 'string') {
    const clean = raw.trim();
    if (!clean) return null;
    return { id: `${compId}_CAP_${String(index + 1).padStart(2, '0')}`, name: clean, description: '' };
  }
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (!name) return null;
  return {
    id:
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : `${compId}_CAP_${String(index + 1).padStart(2, '0')}`,
    name,
    description: typeof obj.description === 'string' ? obj.description.trim() : '',
    ...(obj.sourceRef && typeof obj.sourceRef === 'object'
      ? { sourceRef: obj.sourceRef as SecundariaSourceRef }
      : {}),
  };
}

function normalizeStandard(raw: unknown): SecundariaStandard | null {
  if (typeof raw === 'string') {
    const clean = raw.trim();
    return clean ? { description: clean } : null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const description = typeof obj.description === 'string' ? obj.description.trim() : '';
  if (!description) return null;
  return {
    description,
    ...(obj.sourceRef && typeof obj.sourceRef === 'object'
      ? { sourceRef: obj.sourceRef as SecundariaSourceRef }
      : {}),
    ...(typeof obj.verificationStatus === 'string'
      ? { verificationStatus: obj.verificationStatus }
      : {}),
  };
}

function normalizePerformanceItem(raw: unknown): SecundariaPerformance | null {
  if (typeof raw === 'string') {
    const clean = raw.trim();
    return clean ? { text: clean } : null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const text = typeof obj.text === 'string' ? obj.text.trim() : '';
  if (!text) return null;
  const examples = Array.isArray(obj.examples)
    ? obj.examples.map((e) => String(e).trim()).filter(Boolean)
    : undefined;
  return {
    ...(typeof obj.id === 'string' && obj.id.trim() ? { id: obj.id.trim() } : {}),
    text,
    ...(typeof obj.example === 'string' && obj.example.trim() ? { example: obj.example.trim() } : {}),
    ...(examples && examples.length > 0 ? { examples } : {}),
    ...(typeof obj.note === 'string' && obj.note.trim() ? { note: obj.note.trim() } : {}),
    ...(obj.sourceRef && typeof obj.sourceRef === 'object'
      ? { sourceRef: obj.sourceRef as SecundariaSourceRef }
      : {}),
    ...(typeof obj.printedPage === 'number' ? { printedPage: obj.printedPage } : {}),
    ...(typeof obj.pdfPage === 'number' ? { pdfPage: obj.pdfPage } : {}),
  };
}

function normalizeCompetency(raw: Record<string, unknown>, isTransversal = false): SecundariaCompetency {
  const id = String(raw.id || '').trim();
  const rawCaps = Array.isArray(raw.capacities) ? raw.capacities : [];
  const rawStds =
    raw.standardsByCycle && typeof raw.standardsByCycle === 'object'
      ? (raw.standardsByCycle as Record<string, unknown>)
      : {};
  const rawPerfs =
    raw.performancesByGrade && typeof raw.performancesByGrade === 'object'
      ? (raw.performancesByGrade as Record<string, unknown>)
      : {};

  const performancesByGrade: Record<string, SecundariaPerformance[]> = {};
  for (const g of ['1', '2', '3', '4', '5']) {
    const val = rawPerfs[g];
    if (Array.isArray(val)) {
      performancesByGrade[g] = val
        .map((item) => normalizePerformanceItem(item))
        .filter((x): x is SecundariaPerformance => x !== null);
    } else if (typeof val === 'string' && val.trim()) {
      performancesByGrade[g] = [{ text: val.trim() }];
    } else {
      performancesByGrade[g] = [];
    }
  }

  return {
    id,
    areaId: typeof raw.areaId === 'string' ? raw.areaId : null,
    areaName: typeof raw.areaName === 'string' ? raw.areaName : null,
    name: String(raw.name || '').trim(),
    cycle: raw.cycle === 'VI' || raw.cycle === 'VII' ? raw.cycle : null,
    grades: [1, 2, 3, 4, 5],
    capacities: rawCaps
      .map((c, idx) => normalizeCapacity(id, c, idx))
      .filter((x): x is SecundariaCapacity => x !== null),
    standardsByCycle: {
      VI: normalizeStandard(rawStds.VI),
      VII: normalizeStandard(rawStds.VII),
    },
    performancesByGrade,
    sourceRef: (raw.sourceRef as SecundariaSourceRef) || {
      document: 'Programa Curricular de Educación Secundaria — MINEDU, 2016 (R.M. N.° 649-2016-MINEDU)',
    },
    verificationStatus: String(raw.verificationStatus || 'label-extracted-pending-visual-audit'),
    ...(typeof raw.extractionNotes === 'string' ? { extractionNotes: raw.extractionNotes } : {}),
    ...(isTransversal || raw.isTransversal === true ? { isTransversal: true } : {}),
  };
}

const rawMeta = metadata as Record<string, unknown>;
const rawCatalog = catalog as Record<string, unknown>;

const AREAS: SecundariaArea[] = (Array.isArray(rawCatalog.areas) ? rawCatalog.areas : []) as SecundariaArea[];
const AREA_COMPETENCIES: SecundariaCompetency[] = (
  Array.isArray(rawCatalog.competencies) ? rawCatalog.competencies : []
).map((c) => normalizeCompetency(c as Record<string, unknown>, false));
const TRANSVERSAL_COMPETENCIES: SecundariaCompetency[] = (
  Array.isArray(rawCatalog.transversalCompetencies) ? rawCatalog.transversalCompetencies : []
).map((c) => normalizeCompetency(c as Record<string, unknown>, true));
const ALL_COMPETENCIES: SecundariaCompetency[] = [...AREA_COMPETENCIES, ...TRANSVERSAL_COMPETENCIES];

const OPERATIONAL_STATUS: 'ready' | 'disabled' =
  rawMeta.operationalStatus === 'ready' ? 'ready' : 'disabled';
const DOCUMENTARY_AUDIT_STATUS = String(rawMeta.documentaryAuditStatus || 'pending-visual-audit');
const GENERATION_ENABLED = Boolean(rawMeta.generationEnabled && OPERATIONAL_STATUS === 'ready');

export function isSecundariaGenerationEnabled(): boolean {
  return GENERATION_ENABLED;
}

export function getSecundariaCatalogRefMeta() {
  return {
    catalogId: 'CNEB-SECUNDARIA' as const,
    catalogVersion: String(rawMeta.version || '0.3.0-operational-integration'),
    normativa: 'R.M. N.° 649-2016-MINEDU',
    status: String(rawMeta.status || 'pending-extraction'),
    operationalStatus: OPERATIONAL_STATUS,
    documentaryAuditStatus: DOCUMENTARY_AUDIT_STATUS,
    generationEnabled: GENERATION_ENABLED,
    isReady:
      rawMeta.status === 'verified' &&
      DOCUMENTARY_AUDIT_STATUS === 'visually-verified' &&
      AREA_COMPETENCIES.length === 29 &&
      TRANSVERSAL_COMPETENCIES.length === 2 &&
      ALL_COMPETENCIES.every(
        (c) =>
          c.capacities.length > 0 &&
          Boolean(c.standardsByCycle.VI?.description) &&
          Boolean(c.standardsByCycle.VII?.description) &&
          ['1', '2', '3', '4', '5'].every((g) => (c.performancesByGrade[g] || []).length > 0)
      ),
  };
}

export function getSecundariaAreas(): SecundariaArea[] {
  return AREAS.map((a) => ({ ...a }));
}

export function getSecundariaAreaByIdOrName(areaIdOrName: string): SecundariaArea | null {
  const raw = String(areaIdOrName || '').trim();
  if (!raw) return null;
  const target = normText(raw);
  return (
    AREAS.find((a) => a.id === raw || normText(a.id) === target || normText(a.name) === target) || null
  );
}

export function getSecundariaCompetenciesByArea(areaIdOrName: string): SecundariaCompetency[] {
  const area = getSecundariaAreaByIdOrName(areaIdOrName);
  if (!area) return [];
  return AREA_COMPETENCIES.filter((c) => c.areaId === area.id);
}

export function getSecundariaTransversalCompetencies(): SecundariaCompetency[] {
  return TRANSVERSAL_COMPETENCIES.map((c) => ({ ...c }));
}

export function getSecundariaCompetencyById(competencyId: string): SecundariaCompetency | null {
  const id = String(competencyId || '').trim();
  if (!id) return null;
  return ALL_COMPETENCIES.find((c) => c.id === id) || null;
}

export function getSecundariaStandardByCycle(
  competencyId: string,
  cycle: SecundariaCycle
): SecundariaStandard | null {
  const comp = getSecundariaCompetencyById(competencyId);
  if (!comp) return null;
  return comp.standardsByCycle[cycle] || null;
}

export function getSecundariaPerformancesByGrade(
  competencyId: string,
  grade: SecundariaGradeNumber | SecundariaGradeLabel | string | number
): SecundariaPerformance[] {
  const comp = getSecundariaCompetencyById(competencyId);
  const num = normalizeSecundariaGradeNumber(grade);
  if (!comp || !num) return [];
  return comp.performancesByGrade[String(num)] || [];
}

export function getSecundariaCatalog(cycle: SecundariaCycle): SecundariaCatalogSnapshot {
  const grades = getSecundariaGradesForCycle(cycle);
  const competencies = AREA_COMPETENCIES.map((c) => ({ ...c, cycle, grades }));
  const transversalCompetencies = TRANSVERSAL_COMPETENCIES.map((c) => ({ ...c, cycle, grades }));
  const complete =
    competencies.length > 0 &&
    competencies.every(
      (c) =>
        c.capacities.length > 0 &&
        Boolean(c.standardsByCycle[cycle]?.description) &&
        grades.every((g) => (c.performancesByGrade[String(g)] || []).length > 0)
    );
  return {
    catalogId: 'CNEB-SECUNDARIA',
    version: String(rawMeta.version || '0.3.0-operational-integration'),
    level: 'Secundaria',
    cycle,
    grades,
    areas: AREAS,
    competencies,
    transversalCompetencies,
    status: String(rawMeta.status || 'pending-extraction'),
    operationalStatus: OPERATIONAL_STATUS,
    documentaryAuditStatus: DOCUMENTARY_AUDIT_STATUS,
    generationEnabled: GENERATION_ENABLED,
    isReady: rawMeta.status === 'verified' && DOCUMENTARY_AUDIT_STATUS === 'visually-verified' && complete,
  };
}

export function getSecundariaCatalogStatus() {
  const vi = getSecundariaCatalog('VI');
  const vii = getSecundariaCatalog('VII');
  const counts = {
    areas: AREAS.length,
    areaCompetencies: AREA_COMPETENCIES.length,
    transversalCompetencies: TRANSVERSAL_COMPETENCIES.length,
    totalCompetencies: ALL_COMPETENCIES.length,
    competenciesWithCapacities: ALL_COMPETENCIES.filter((c) => c.capacities.length > 0).length,
    competenciesWithStandardVI: ALL_COMPETENCIES.filter((c) => Boolean(c.standardsByCycle.VI?.description)).length,
    competenciesWithStandardVII: ALL_COMPETENCIES.filter((c) => Boolean(c.standardsByCycle.VII?.description)).length,
    competenciesWithPerformances: ALL_COMPETENCIES.filter((c) =>
      ['1', '2', '3', '4', '5'].every((g) => (c.performancesByGrade[g] || []).length > 0)
    ).length,
  };
  return {
    catalogId: 'CNEB-SECUNDARIA' as const,
    version: vi.version,
    status: vi.status,
    operationalStatus: OPERATIONAL_STATUS,
    documentaryAuditStatus: DOCUMENTARY_AUDIT_STATUS,
    generationEnabled: GENERATION_ENABLED,
    isReady: vi.isReady && vii.isReady,
    counts,
    cycles: {
      VI: {
        grades: vi.grades,
        areas: vi.areas,
        competencies: vi.competencies,
        transversalCompetencies: vi.transversalCompetencies,
        isReady: vi.isReady,
      },
      VII: {
        grades: vii.grades,
        areas: vii.areas,
        competencies: vii.competencies,
        transversalCompetencies: vii.transversalCompetencies,
        isReady: vii.isReady,
      },
    },
  };
}

export function validateSecundariaSelection(input: SecundariaSelectionInput): SecundariaSelectionValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  const gradeNum = normalizeSecundariaGradeNumber(input.grade);
  if (!gradeNum) {
    errors.push(`Grado inválido para Educación Secundaria: "${String(input.grade)}".`);
  } else {
    const expectedCycle = getSecundariaCycleForGrade(gradeNum);
    if (expectedCycle !== input.cycle) {
      errors.push(
        `Inconsistencia de ciclo: ${GRADE_LABEL_BY_NUM[gradeNum]} pertenece al Ciclo ${expectedCycle}, no al Ciclo ${input.cycle}.`
      );
    }
  }

  const area = getSecundariaAreaByIdOrName(input.areaIdOrName);
  if (!area) {
    errors.push(`El área "${input.areaIdOrName}" no existe en CNEB-SECUNDARIA.`);
  }

  if (!Array.isArray(input.competencies) || input.competencies.length === 0) {
    errors.push('Selecciona al menos una competencia del área curricular.');
  } else if (area) {
    for (const sel of input.competencies) {
      const comp = getSecundariaCompetencyById(sel.competencyId);
      if (!comp) {
        errors.push(`Competencia desconocida en CNEB-SECUNDARIA: "${sel.competencyId}".`);
        continue;
      }
      if (comp.isTransversal) {
        errors.push(`"${comp.name}" es competencia transversal y debe registrarse en transversalCompetencyIds.`);
        continue;
      }
      if (comp.areaId !== area.id) {
        errors.push(`La competencia "${comp.name}" no pertenece al área "${area.name}".`);
        continue;
      }
      if (sel.capacities && sel.capacities.length > 0 && comp.capacities.length > 0) {
        for (const capInput of sel.capacities) {
          const found = comp.capacities.some(
            (cap) => cap.id === capInput || normText(cap.name) === normText(capInput)
          );
          if (!found) {
            errors.push(`La capacidad "${capInput}" no corresponde a "${comp.name}".`);
          }
        }
      }
      if (comp.capacities.length === 0) {
        warnings.push(
          `Capacidades oficiales pendientes de carga documental para "${comp.name}"${comp.areaId === 'educacion-religiosa' ? ' (en proceso de ajuste por la ONDEC, p. 200 del Documento de trabajo)' : ''}.`
        );
      }
      if (!comp.standardsByCycle[input.cycle]?.description) {
        warnings.push(`Estándar del Ciclo ${input.cycle} pendiente de carga documental para "${comp.name}".`);
      }
      if (gradeNum && (comp.performancesByGrade[String(gradeNum)] || []).length === 0) {
        warnings.push(
          `Desempeños de ${GRADE_LABEL_BY_NUM[gradeNum]} pendientes de carga documental para "${comp.name}".`
        );
      }
    }
  }

  if (Array.isArray(input.transversalCompetencyIds)) {
    for (const tid of input.transversalCompetencyIds) {
      const comp = getSecundariaCompetencyById(tid);
      if (!comp || !comp.isTransversal) {
        errors.push(`Competencia transversal inválida en CNEB-SECUNDARIA: "${tid}".`);
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function buildSecundariaContextoCurricular(input: SecundariaSelectionInput): {
  contextText: string;
  warnings: string[];
} {
  const validation = validateSecundariaSelection(input);
  const gradeNum = normalizeSecundariaGradeNumber(input.grade);
  const gradeLabel = gradeNum ? GRADE_LABEL_BY_NUM[gradeNum] : String(input.grade);
  const area = getSecundariaAreaByIdOrName(input.areaIdOrName);
  const lines: string[] = [
    `FUENTE CURRICULAR: CNEB-SECUNDARIA (R.M. N.° 649-2016-MINEDU)`,
    `Nivel: Educación Secundaria | Ciclo: Ciclo ${input.cycle} | Grado: ${gradeLabel}`,
    `Área curricular: ${area?.name || input.areaIdOrName}`,
  ];

  for (const sel of input.competencies || []) {
    const comp = getSecundariaCompetencyById(sel.competencyId);
    if (!comp) continue;
    lines.push(`\nCOMPETENCIA: ${comp.name}`);
    const caps =
      comp.capacities.length > 0
        ? sel.capacities && sel.capacities.length > 0
          ? comp.capacities.filter(
              (cap) => sel.capacities!.includes(cap.id) || sel.capacities!.some((s) => normText(s) === normText(cap.name))
            )
          : comp.capacities
        : [];
    if (caps.length > 0) {
      lines.push(`Capacidades: ${caps.map((c) => c.name).join(' | ')}`);
    } else {
      lines.push(`Capacidades: [Pendientes de carga documental oficial en CNEB-SECUNDARIA]`);
    }

    const std = comp.standardsByCycle[input.cycle];
    if (std?.description) {
      lines.push(`Estándar Ciclo ${input.cycle}: ${std.description}`);
    } else {
      lines.push(`Estándar Ciclo ${input.cycle}: [Pendiente de carga documental oficial; no inventar texto normativo]`);
    }

    const perfs = gradeNum ? comp.performancesByGrade[String(gradeNum)] || [] : [];
    if (perfs.length > 0) {
      lines.push(`Desempeños (${gradeLabel}):`);
      for (const p of perfs) {
        lines.push(`- ${p.text}`);
        if (p.example) lines.push(`  [Ejemplo separado]: ${p.example}`);
        if (p.examples && p.examples.length > 0) {
          lines.push(`  [Ejemplos separados]: ${p.examples.join(' / ')}`);
        }
      }
    } else {
      lines.push(
        `Desempeños (${gradeLabel}): [Pendientes de carga documental oficial; etiquetar cualquier sugerencia como propuesta pedagógica contextual]`
      );
    }
  }

  if (Array.isArray(input.transversalCompetencyIds) && input.transversalCompetencyIds.length > 0) {
    lines.push(`\nCOMPETENCIAS TRANSVERSALES:`);
    for (const tid of input.transversalCompetencyIds) {
      const t = getSecundariaCompetencyById(tid);
      if (!t) continue;
      lines.push(`- ${t.name}`);
      const std = t.standardsByCycle[input.cycle];
      if (std?.description) lines.push(`  Estándar Ciclo ${input.cycle}: ${std.description}`);
    }
  }

  return { contextText: lines.join('\n'), warnings: validation.warnings };
}
