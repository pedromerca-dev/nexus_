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
  description?: string;
  sourceRef?: SecundariaSourceRef;
}

export interface SecundariaStandardRecord {
  description: string;
  sourceRef?: SecundariaSourceRef;
  verificationStatus?: string;
}

export interface SecundariaPerformanceRecord {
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
  sourceSection: string;
  status: string;
  sourceRef: SecundariaSourceRef;
  competencyIds: string[];
}

export interface SecundariaCompetencyRaw {
  id: string;
  areaId: string | null;
  areaName: string | null;
  name: string;
  cycle: SecundariaCycle | null;
  grades: number[];
  capacities: Array<SecundariaCapacity | string>;
  standardsByCycle: Record<SecundariaCycle, SecundariaStandardRecord | string | null>;
  performancesByGrade: Record<string, Array<SecundariaPerformanceRecord | string> | string | null>;
  sourceRef: SecundariaSourceRef;
  verificationStatus: string;
  extractionNotes?: string;
  isTransversal?: boolean;
}

export interface SecundariaCompetencyNormalized {
  id: string;
  areaId: string | null;
  areaName: string | null;
  name: string;
  cycle: SecundariaCycle | null;
  grades: SecundariaGradeNumber[];
  capacities: SecundariaCapacity[];
  standardsByCycle: Record<SecundariaCycle, SecundariaStandardRecord | null>;
  performancesByGrade: Record<string, SecundariaPerformanceRecord[]>;
  sourceRef: SecundariaSourceRef;
  verificationStatus: string;
  extractionNotes?: string;
  isTransversal: boolean;
}

export interface SecundariaCatalogSnapshot {
  catalogId: 'CNEB-SECUNDARIA';
  version: string;
  level: 'Secundaria';
  cycle: SecundariaCycle;
  grades: SecundariaGradeNumber[];
  areas: SecundariaArea[];
  competencies: SecundariaCompetencyNormalized[];
  transversalCompetencies: SecundariaCompetencyNormalized[];
  status: string;
  operationalStatus: 'ready' | 'disabled';
  documentaryAuditStatus: string;
  generationEnabled: boolean;
  /** Estado documental estricto (solo true cuando la auditoría visual esté cerrada). */
  isReady: boolean;
}

export interface SecundariaSelectionInput {
  cycle: SecundariaCycle;
  areaIdOrName: string;
  grade: SecundariaGradeNumber | SecundariaGradeLabel | string;
  competencies: Array<{
    competencyId: string;
    capacities?: string[];
  }>;
  transversalCompetencyIds?: string[];
}

export interface SecundariaSelectionValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface SecundariaContextoCurricularResult {
  contextText: string;
  warnings: string[];
}

export const SECUNDARIA_GRADES: ReadonlyArray<{
  number: SecundariaGradeNumber;
  label: SecundariaGradeLabel;
  cycle: SecundariaCycle;
  cycleLabel: 'Ciclo VI' | 'Ciclo VII';
  edadesReferencia: string;
}> = [
  { number: 1, label: '1.° de Secundaria', cycle: 'VI', cycleLabel: 'Ciclo VI', edadesReferencia: '12 a 13 años (referencial)' },
  { number: 2, label: '2.° de Secundaria', cycle: 'VI', cycleLabel: 'Ciclo VI', edadesReferencia: '13 a 14 años (referencial)' },
  { number: 3, label: '3.° de Secundaria', cycle: 'VII', cycleLabel: 'Ciclo VII', edadesReferencia: '14 a 15 años (referencial)' },
  { number: 4, label: '4.° de Secundaria', cycle: 'VII', cycleLabel: 'Ciclo VII', edadesReferencia: '15 a 16 años (referencial)' },
  { number: 5, label: '5.° de Secundaria', cycle: 'VII', cycleLabel: 'Ciclo VII', edadesReferencia: '16 a 17 años (referencial)' },
];

const GRADE_LABEL_BY_NUM: Record<SecundariaGradeNumber, SecundariaGradeLabel> = {
  1: '1.° de Secundaria',
  2: '2.° de Secundaria',
  3: '3.° de Secundaria',
  4: '4.° de Secundaria',
  5: '5.° de Secundaria',
};

function normalizeTextKey(value: string): string {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function normalizeCapacity(compId: string, cap: SecundariaCapacity | string, index: number): SecundariaCapacity {
  if (typeof cap === 'string') {
    return {
      id: `${compId}_CAP_${String(index + 1).padStart(2, '0')}`,
      name: cap.trim(),
    };
  }
  return {
    id: cap.id,
    name: cap.name,
    ...(cap.description ? { description: cap.description } : {}),
    ...(cap.sourceRef ? { sourceRef: cap.sourceRef } : {}),
  };
}

function normalizeStandard(value: SecundariaStandardRecord | string | null | undefined): SecundariaStandardRecord | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? { description: trimmed } : null;
  }
  const description = typeof value.description === 'string' ? value.description.trim() : '';
  if (!description) return null;
  return {
    description,
    ...(value.sourceRef ? { sourceRef: value.sourceRef } : {}),
    ...(value.verificationStatus ? { verificationStatus: value.verificationStatus } : {}),
  };
}

function normalizePerformances(
  value: Array<SecundariaPerformanceRecord | string> | string | null | undefined
): SecundariaPerformanceRecord[] {
  if (!value) return [];
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? [{ text: trimmed }] : [];
  }
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === 'string') {
        const text = item.trim();
        return text ? { text } : null;
      }
      if (!item || typeof item !== 'object') return null;
      const text = typeof item.text === 'string' ? item.text.trim() : '';
      if (!text) return null;
      return {
        ...(item.id ? { id: item.id } : {}),
        text,
        ...(item.example ? { example: item.example } : {}),
        ...(Array.isArray(item.examples) && item.examples.length > 0 ? { examples: item.examples } : {}),
        ...(item.note ? { note: item.note } : {}),
        ...(item.sourceRef ? { sourceRef: item.sourceRef } : {}),
        ...(typeof item.printedPage === 'number' ? { printedPage: item.printedPage } : {}),
        ...(typeof item.pdfPage === 'number' ? { pdfPage: item.pdfPage } : {}),
      } satisfies SecundariaPerformanceRecord;
    })
    .filter((item): item is SecundariaPerformanceRecord => item !== null);
}

function normalizeCompetency(raw: SecundariaCompetencyRaw, isTransversalFallback: boolean): SecundariaCompetencyNormalized {
  const perfMap: Record<string, SecundariaPerformanceRecord[]> = {};
  for (const g of ['1', '2', '3', '4', '5']) {
    perfMap[g] = normalizePerformances(raw.performancesByGrade?.[g]);
  }
  return {
    id: raw.id,
    areaId: raw.areaId ?? null,
    areaName: raw.areaName ?? null,
    name: raw.name,
    cycle: raw.cycle ?? null,
    grades: Array.isArray(raw.grades)
      ? raw.grades.filter((g): g is SecundariaGradeNumber => [1, 2, 3, 4, 5].includes(g))
      : [1, 2, 3, 4, 5],
    capacities: Array.isArray(raw.capacities)
      ? raw.capacities.map((cap, idx) => normalizeCapacity(raw.id, cap, idx))
      : [],
    standardsByCycle: {
      VI: normalizeStandard(raw.standardsByCycle?.VI),
      VII: normalizeStandard(raw.standardsByCycle?.VII),
    },
    performancesByGrade: perfMap,
    sourceRef: raw.sourceRef,
    verificationStatus: raw.verificationStatus,
    ...(raw.extractionNotes ? { extractionNotes: raw.extractionNotes } : {}),
    isTransversal: Boolean(raw.isTransversal ?? isTransversalFallback),
  };
}

const ALL_AREAS: SecundariaArea[] = (catalog.areas || []) as SecundariaArea[];
const ALL_AREA_COMPETENCIES: SecundariaCompetencyNormalized[] = (
  (catalog.competencies || []) as SecundariaCompetencyRaw[]
).map((c) => normalizeCompetency(c, false));
const ALL_TRANSVERSAL_COMPETENCIES: SecundariaCompetencyNormalized[] = (
  (catalog.transversalCompetencies || []) as SecundariaCompetencyRaw[]
).map((c) => normalizeCompetency(c, true));
const ALL_COMPETENCIES: SecundariaCompetencyNormalized[] = [
  ...ALL_AREA_COMPETENCIES,
  ...ALL_TRANSVERSAL_COMPETENCIES,
];

const AREA_BY_ID = new Map(ALL_AREAS.map((a) => [a.id, a]));
const COMP_BY_ID = new Map(ALL_COMPETENCIES.map((c) => [c.id, c]));

export function normalizeSecundariaGradeNumber(input: unknown): SecundariaGradeNumber | null {
  if (typeof input === 'number' && [1, 2, 3, 4, 5].includes(input)) {
    return input as SecundariaGradeNumber;
  }
  const str = String(input ?? '').trim();
  if (!str) return null;
  if (/primaria|inicial|cuna|jard[ií]n|6\.?[°º]?/i.test(str)) return null;
  const match = str.match(/\b([1-5])(?:er|do|ro|to|vo|\.?[°º])?\b/i) || str.match(/^([1-5])/);
  if (!match) return null;
  const num = Number(match[1]);
  return [1, 2, 3, 4, 5].includes(num) ? (num as SecundariaGradeNumber) : null;
}

export function normalizeSecundariaGradeLabel(input: unknown): SecundariaGradeLabel | null {
  const num = normalizeSecundariaGradeNumber(input);
  return num ? GRADE_LABEL_BY_NUM[num] : null;
}

export function getSecundariaCycleForGrade(grade: SecundariaGradeNumber | string): SecundariaCycle | null {
  const num = normalizeSecundariaGradeNumber(grade);
  if (!num) return null;
  return num <= 2 ? 'VI' : 'VII';
}

export function getSecundariaGradesForCycle(cycle: SecundariaCycle): SecundariaGradeNumber[] {
  return cycle === 'VI' ? [1, 2] : [3, 4, 5];
}

export function isSecundariaGenerationEnabled(): boolean {
  const metaRecord = metadata as { operationalStatus?: string; generationEnabled?: boolean };
  return metaRecord.operationalStatus === 'ready' && metaRecord.generationEnabled === true;
}

export function getSecundariaCatalogRefMeta() {
  const metaRecord = metadata as {
    version?: string;
    status?: string;
    operationalStatus?: string;
    documentaryAuditStatus?: string;
    generationEnabled?: boolean;
  };
  return {
    catalogId: 'CNEB-SECUNDARIA' as const,
    catalogVersion: String(metaRecord.version || '0.3.0-operational-integration'),
    status: String(metaRecord.status || 'pending-extraction'),
    operationalStatus: (metaRecord.operationalStatus === 'ready' ? 'ready' : 'disabled') as 'ready' | 'disabled',
    documentaryAuditStatus: String(metaRecord.documentaryAuditStatus || 'pending-visual-audit'),
    generationEnabled: Boolean(metaRecord.generationEnabled),
    documentaryIsReady: metaRecord.status === 'verified',
    normativa: 'R.M. N.° 649-2016-MINEDU',
  };
}

export function getSecundariaAreas(): ReadonlyArray<SecundariaArea> {
  return ALL_AREAS;
}

export function getSecundariaAreaByIdOrName(areaIdOrName: string): SecundariaArea | null {
  const raw = String(areaIdOrName || '').trim();
  if (!raw) return null;
  const direct = AREA_BY_ID.get(raw);
  if (direct) return direct;
  const key = normalizeTextKey(raw);
  return (
    ALL_AREAS.find((a) => normalizeTextKey(a.id) === key || normalizeTextKey(a.name) === key) || null
  );
}

export function getSecundariaCompetenciesByArea(areaIdOrName: string): SecundariaCompetencyNormalized[] {
  const area = getSecundariaAreaByIdOrName(areaIdOrName);
  if (!area) return [];
  return ALL_AREA_COMPETENCIES.filter((c) => c.areaId === area.id);
}

export function getSecundariaTransversalCompetencies(): SecundariaCompetencyNormalized[] {
  return ALL_TRANSVERSAL_COMPETENCIES;
}

export function getSecundariaCompetencyById(id: string): SecundariaCompetencyNormalized | null {
  return COMP_BY_ID.get(String(id || '').trim()) || null;
}

export function getSecundariaStandardByCycle(
  competencyId: string,
  cycle: SecundariaCycle
): SecundariaStandardRecord | null {
  const comp = getSecundariaCompetencyById(competencyId);
  if (!comp) return null;
  return comp.standardsByCycle[cycle] ?? null;
}

export function getSecundariaPerformancesByGrade(
  competencyId: string,
  grade: SecundariaGradeNumber | string
): SecundariaPerformanceRecord[] {
  const comp = getSecundariaCompetencyById(competencyId);
  const gradeNum = normalizeSecundariaGradeNumber(grade);
  if (!comp || !gradeNum) return [];
  return comp.performancesByGrade[String(gradeNum)] ?? [];
}

export function getSecundariaCatalog(cycle: SecundariaCycle): SecundariaCatalogSnapshot {
  const grades = getSecundariaGradesForCycle(cycle);
  const competencies = ALL_AREA_COMPETENCIES.map((c) => ({ ...c, cycle, grades }));
  const transversalCompetencies = ALL_TRANSVERSAL_COMPETENCIES.map((c) => ({ ...c, cycle, grades }));
  const meta = getSecundariaCatalogRefMeta();
  const documentaryComplete =
    competencies.length === 29 &&
    transversalCompetencies.length === 2 &&
    ALL_COMPETENCIES.every(
      (c) =>
        c.capacities.length > 0 &&
        Boolean(c.standardsByCycle[cycle]) &&
        grades.every((g) => (c.performancesByGrade[String(g)]?.length ?? 0) > 0)
    );

  return {
    catalogId: 'CNEB-SECUNDARIA',
    version: meta.catalogVersion,
    level: 'Secundaria',
    cycle,
    grades,
    areas: ALL_AREAS,
    competencies,
    transversalCompetencies,
    status: meta.status,
    operationalStatus: meta.operationalStatus,
    documentaryAuditStatus: meta.documentaryAuditStatus,
    generationEnabled: meta.generationEnabled,
    // El estado documental estricto solo pasa a true cuando el catálogo esté completamente verificado.
    isReady: meta.documentaryIsReady && documentaryComplete,
  };
}

export function getSecundariaCatalogStatus() {
  const vi = getSecundariaCatalog('VI');
  const vii = getSecundariaCatalog('VII');
  const meta = getSecundariaCatalogRefMeta();
  return {
    catalogId: 'CNEB-SECUNDARIA' as const,
    version: meta.catalogVersion,
    status: meta.status,
    operationalStatus: meta.operationalStatus,
    documentaryAuditStatus: meta.documentaryAuditStatus,
    generationEnabled: meta.generationEnabled,
    isReady: vi.isReady && vii.isReady,
    counts: {
      areas: ALL_AREAS.length,
      areaCompetencies: ALL_AREA_COMPETENCIES.length,
      transversalCompetencies: ALL_TRANSVERSAL_COMPETENCIES.length,
      totalCompetencies: ALL_COMPETENCIES.length,
      competenciesWithCapacities: ALL_COMPETENCIES.filter((c) => c.capacities.length > 0).length,
      competenciesWithStandardVI: ALL_COMPETENCIES.filter((c) => Boolean(c.standardsByCycle.VI)).length,
      competenciesWithStandardVII: ALL_COMPETENCIES.filter((c) => Boolean(c.standardsByCycle.VII)).length,
      competenciesWithPerformances: ALL_COMPETENCIES.filter((c) =>
        ['1', '2', '3', '4', '5'].some((g) => (c.performancesByGrade[g]?.length ?? 0) > 0)
      ).length,
    },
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

export function validateSecundariaSelection(
  input: SecundariaSelectionInput
): SecundariaSelectionValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (input.cycle !== 'VI' && input.cycle !== 'VII') {
    errors.push('El ciclo de Educación Secundaria debe ser VI (1.° y 2.°) o VII (3.°, 4.° y 5.°).');
    return { valid: false, errors, warnings };
  }

  const gradeNum = normalizeSecundariaGradeNumber(input.grade);
  if (!gradeNum) {
    errors.push('Selecciona un grado válido de Educación Secundaria (1.° a 5.°).');
  } else {
    const expectedCycle = getSecundariaCycleForGrade(gradeNum);
    if (expectedCycle !== input.cycle) {
      errors.push(
        `El grado ${gradeNum}.° de Secundaria pertenece al Ciclo ${expectedCycle}, no al Ciclo ${input.cycle}.`
      );
    }
  }

  const area = getSecundariaAreaByIdOrName(input.areaIdOrName);
  if (!area) {
    errors.push(`El área "${input.areaIdOrName || '(vacía)'}" no pertenece al catálogo CNEB-SECUNDARIA.`);
  }

  if (!Array.isArray(input.competencies) || input.competencies.length === 0) {
    errors.push('Selecciona al menos una competencia del área curricular.');
  } else if (area) {
    const seen = new Set<string>();
    for (const sel of input.competencies) {
      const compId = String(sel?.competencyId || '').trim();
      if (!compId) {
        errors.push('Hay una competencia seleccionada sin identificador.');
        continue;
      }
      if (seen.has(compId)) {
        errors.push(`La competencia "${compId}" está duplicada en la selección.`);
        continue;
      }
      seen.add(compId);
      const comp = getSecundariaCompetencyById(compId);
      if (!comp) {
        errors.push(`La competencia "${compId}" no existe en el catálogo CNEB-SECUNDARIA.`);
        continue;
      }
      if (comp.isTransversal) {
        errors.push(`La competencia "${comp.name}" es transversal; inclúyela en transversalCompetencyIds.`);
        continue;
      }
      if (comp.areaId !== area.id) {
        errors.push(`La competencia "${comp.name}" no pertenece al área ${area.name}.`);
        continue;
      }

      const requestedCaps = Array.isArray(sel.capacities) ? sel.capacities.map((x) => x.trim()).filter(Boolean) : [];
      if (comp.capacities.length > 0 && requestedCaps.length > 0) {
        for (const capReq of requestedCaps) {
          const match = comp.capacities.find(
            (cap) => cap.id === capReq || normalizeTextKey(cap.name) === normalizeTextKey(capReq)
          );
          if (!match) {
            errors.push(`La capacidad "${capReq}" no pertenece a la competencia "${comp.name}".`);
          }
        }
      } else if (comp.capacities.length === 0) {
        warnings.push(`Las capacidades oficiales de "${comp.name}" están pendientes de carga documental.`);
      }

      if (!comp.standardsByCycle[input.cycle]) {
        warnings.push(`El estándar del Ciclo ${input.cycle} para "${comp.name}" está pendiente de carga documental.`);
      }
      if (gradeNum && (comp.performancesByGrade[String(gradeNum)]?.length ?? 0) === 0) {
        warnings.push(`Los desempeños oficiales de ${gradeNum}.° de Secundaria para "${comp.name}" están pendientes de carga documental.`);
      }
    }
  }

  for (const tId of input.transversalCompetencyIds || []) {
    const comp = getSecundariaCompetencyById(tId);
    if (!comp || !comp.isTransversal) {
      errors.push(`La competencia transversal "${tId}" no existe en CNEB-SECUNDARIA.`);
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function buildSecundariaContextoCurricular(
  input: SecundariaSelectionInput
): SecundariaContextoCurricularResult {
  const validation = validateSecundariaSelection(input);
  const warnings = [...validation.warnings];
  const area = getSecundariaAreaByIdOrName(input.areaIdOrName);
  const gradeNum = normalizeSecundariaGradeNumber(input.grade);
  const gradeLabel = gradeNum ? GRADE_LABEL_BY_NUM[gradeNum] : String(input.grade);
  const meta = getSecundariaCatalogRefMeta();

  const lines: string[] = [
    `CATÁLOGO NORMATIVO EXCLUSIVO: CNEB-SECUNDARIA v${meta.catalogVersion} (${meta.normativa})`,
    `Nivel: Educación Secundaria | Ciclo: Ciclo ${input.cycle} | Grado: ${gradeLabel}`,
    `Área curricular: ${area?.name || input.areaIdOrName}`,
    '',
    'COMPETENCIAS DE ÁREA SELECCIONADAS:',
  ];

  for (const sel of input.competencies) {
    const comp = getSecundariaCompetencyById(sel.competencyId);
    if (!comp) continue;
    lines.push(`- ${comp.name} [${comp.id}]`);

    const requestedCaps = (sel.capacities || []).map((x) => x.trim()).filter(Boolean);
    const chosenCaps =
      comp.capacities.length > 0
        ? requestedCaps.length > 0
          ? comp.capacities.filter(
              (c) =>
                requestedCaps.includes(c.id) ||
                requestedCaps.some((r) => normalizeTextKey(r) === normalizeTextKey(c.name))
            )
          : comp.capacities
        : [];
    if (chosenCaps.length > 0) {
      lines.push(`  Capacidades: ${chosenCaps.map((c) => c.name).join(' | ')}`);
    } else {
      lines.push('  Capacidades: [Pendientes de carga documental — NO inventar texto oficial MINEDU]');
    }

    const std = comp.standardsByCycle[input.cycle];
    if (std) {
      lines.push(`  Estándar Ciclo ${input.cycle}: ${std.description}`);
    } else {
      lines.push(`  Estándar Ciclo ${input.cycle}: [Pendiente de carga documental — NO inventar ni copiar de Primaria]`);
    }

    const perfs = gradeNum ? comp.performancesByGrade[String(gradeNum)] || [] : [];
    if (perfs.length > 0) {
      lines.push(`  Desempeños ${gradeLabel}:`);
      for (const p of perfs) {
        lines.push(`    * ${p.text}`);
        if (p.example) lines.push(`      (Ejemplo fuente: ${p.example})`);
      }
    } else {
      lines.push(`  Desempeños ${gradeLabel}: [Pendientes de carga documental — marcar cualquier criterio sugerido como propuesta pedagógica docente]`);
    }
  }

  const transversals = (input.transversalCompetencyIds || [])
    .map((id) => getSecundariaCompetencyById(id))
    .filter((c): c is SecundariaCompetencyNormalized => Boolean(c && c.isTransversal));
  if (transversals.length > 0) {
    lines.push('', 'COMPETENCIAS TRANSVERSALES SELECCIONADAS:');
    for (const t of transversals) {
      lines.push(`- ${t.name} [${t.id}]`);
      const std = t.standardsByCycle[input.cycle];
      if (std) lines.push(`  Estándar Ciclo ${input.cycle}: ${std.description}`);
    }
  }

  return { contextText: lines.join('\n'), warnings };
}
