import metadata from './metadata.json' with { type: 'json' };
import catalog from './catalog.json' with { type: 'json' };

export type InicialCatalogStatus = 'pending-extraction' | 'pending-visual-audit' | 'verified';
export type InicialOperationalStatus = 'ready' | 'unavailable';
export type InicialDocumentaryAuditStatus = InicialCatalogStatus;
export type InicialCycle = 'I' | 'II';
export type InicialAgeCycleI = '9 meses' | '18 meses' | '24 meses' | '36 meses';
export type InicialAgeCycleII = '3 años' | '4 años' | '5 años';
export type InicialAge = InicialAgeCycleI | InicialAgeCycleII;

export interface InicialCapacityEntry {
  id: string;
  name: string;
  printedPage?: number;
  pdfPage?: number | null;
  verificationStatus?: string;
}

export interface InicialStandardEntry {
  text: string | null;
  verificationStatus: string;
  sourceRef?: {
    document?: string;
    printedPage?: number;
    pdfPage?: number | null;
    note?: string;
  };
}

export interface InicialPerformanceEntry {
  age: string;
  text: string;
  example?: string;
  examples?: string[];
  printedPage?: number;
  pdfPage?: number | null;
  verificationStatus?: string;
}

export interface InicialPerformanceAbsence {
  age: string;
  status: string;
  note: string;
  printedPage?: number;
  pdfPage?: number | null;
}

export interface InicialAreaEntry {
  id: string;
  name: string;
  cycle: InicialCycle;
  competencyIds: string[];
  sourceRef: { document: string; printedPage: number; pdfPage?: number | null };
}

export interface InicialCatalogCompetency {
  id: string;
  areaId: string | null;
  areaName: string | null;
  name: string;
  cycle: InicialCycle;
  ageBands?: string[];
  capacities: InicialCapacityEntry[];
  standard?: InicialStandardEntry;
  performancesByAge?: InicialPerformanceEntry[];
  performanceAbsences?: InicialPerformanceAbsence[];
  performanceExtractionStatus?: string;
  examplesSeparatedFromPerformances?: boolean;
  sourceRef: {
    document: string;
    printedPage: number;
    pdfPage?: number | null;
    pdfPages?: number[];
    printedPages?: number[];
  };
  verificationStatus?: string;
  isTransversal?: boolean;
}

export interface InicialCatalogSnapshot {
  catalogId: 'CNEB-INICIAL';
  version: string;
  status: InicialCatalogStatus;
  operationalStatus: InicialOperationalStatus;
  documentaryAuditStatus: InicialDocumentaryAuditStatus;
  generationEnabled: boolean;
  level: 'Inicial';
  cycle: InicialCycle;
  service: 'Cuna' | 'Jardín';
  competencies: InicialCatalogCompetency[];
  areas: InicialAreaEntry[];
  isReady: boolean;
}

export interface InicialSelectionValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

const rawStatus = String(metadata.status || 'pending-visual-audit');
const status: InicialCatalogStatus =
  rawStatus === 'verified'
    ? 'verified'
    : rawStatus === 'pending-visual-audit'
      ? 'pending-visual-audit'
      : 'pending-extraction';
const rawOperationalStatus = String(
  (metadata as { operationalStatus?: string }).operationalStatus || 'unavailable'
);
const operationalStatus: InicialOperationalStatus =
  rawOperationalStatus === 'ready' ? 'ready' : 'unavailable';
const documentaryAuditStatus: InicialDocumentaryAuditStatus = status;
const generationEnabled =
  Boolean((metadata as { generationEnabled?: boolean }).generationEnabled) &&
  operationalStatus === 'ready';

export function isInicialGenerationEnabled(): boolean {
  return generationEnabled;
}

const areaCompetencies = (catalog.competencies as InicialCatalogCompetency[]).filter(
  (item) => !item.isTransversal
);
const transversals = (catalog.transversalCompetencies as InicialCatalogCompetency[]).map(
  (item) => ({ ...item, isTransversal: true })
);
const allAreas = catalog.areas as InicialAreaEntry[];

function normalizeKey(value: string): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeInicialCycleIIAge(value: string): InicialAgeCycleII | null {
  const m = String(value || '').match(/\b(3|4|5)\s*a[ñn]os?\b/i) || String(value || '').match(/^\s*([345])\s*$/);
  if (!m) return null;
  return `${m[1]} años` as InicialAgeCycleII;
}

/** Catálogo aislado: nunca recurre al catálogo general de Primaria. */
export function getInicialCatalog(cycle: InicialCycle): InicialCatalogSnapshot {
  const cycleCompetencies = areaCompetencies.filter((item) => item.cycle === cycle);
  const cycleAreas = allAreas
    .filter((item) => item.cycle === cycle)
    .map((item) => ({ ...item, competencyIds: [...item.competencyIds] }));
  const complete =
    cycleCompetencies.length > 0 &&
    cycleCompetencies.every(
      (item) =>
        item.capacities.length > 0 &&
        Boolean(item.standard?.text) &&
        ((item.performancesByAge?.length ?? 0) > 0 || (item.performanceAbsences?.length ?? 0) > 0)
    );
  return {
    catalogId: 'CNEB-INICIAL',
    version: String(metadata.version || '1.8.0-extracted-audit'),
    status,
    operationalStatus,
    documentaryAuditStatus,
    generationEnabled,
    level: 'Inicial',
    cycle,
    service: cycle === 'I' ? 'Cuna' : 'Jardín',
    competencies: cycleCompetencies,
    areas: cycleAreas,
    // Solo isReady === true cuando el estado documental esté en verified.
    isReady: status === 'verified' && complete,
  };
}

export function getInicialCicloICatalogStatus() {
  const snapshot = getInicialCatalog('I');
  return {
    catalogId: snapshot.catalogId,
    version: snapshot.version,
    status: snapshot.status,
    operationalStatus: snapshot.operationalStatus,
    documentaryAuditStatus: snapshot.documentaryAuditStatus,
    generationEnabled: snapshot.generationEnabled,
    level: snapshot.level,
    cycle: 'I' as const,
    service: 'Cuna' as const,
    ageRangeMonths: { min: 0, max: 36 },
    ageBands: ['9 meses', '18 meses', '24 meses', '36 meses'] as const,
    sourceDocument: String(metadata.sourceDocument || ''),
    notes: String(metadata.notes || ''),
    areas: snapshot.areas,
    competencies: snapshot.competencies,
    isReady: snapshot.isReady,
  };
}

export function getInicialCicloIICatalogStatus() {
  const snapshot = getInicialCatalog('II');
  return {
    catalogId: snapshot.catalogId,
    version: snapshot.version,
    status: snapshot.status,
    operationalStatus: snapshot.operationalStatus,
    documentaryAuditStatus: snapshot.documentaryAuditStatus,
    generationEnabled: snapshot.generationEnabled,
    level: snapshot.level,
    cycle: 'II' as const,
    service: 'Jardín' as const,
    ageRangeYears: [3, 4, 5] as const,
    ageBands: ['3 años', '4 años', '5 años'] as const,
    sourceDocument: String(metadata.sourceDocument || ''),
    notes: String(metadata.notes || ''),
    areas: snapshot.areas,
    competencies: snapshot.competencies,
    transversalCompetencies: getInicialTransversalCompetencies(),
    isReady: snapshot.isReady,
  };
}

export function getInicialAreasByCycle(cycle: InicialCycle): InicialAreaEntry[] {
  return allAreas
    .filter((item) => item.cycle === cycle)
    .map((item) => ({ ...item, competencyIds: [...item.competencyIds] }));
}

export function getInicialAreaByIdOrName(
  cycle: InicialCycle,
  areaIdOrName: string
): InicialAreaEntry | null {
  const key = normalizeKey(areaIdOrName);
  if (!key) return null;
  const found = allAreas.find(
    (area) =>
      area.cycle === cycle &&
      (normalizeKey(area.id) === key || normalizeKey(area.name) === key)
  );
  return found ? { ...found, competencyIds: [...found.competencyIds] } : null;
}

export function getInicialCompetenciesByArea(
  cycle: InicialCycle,
  areaIdOrName: string
): InicialCatalogCompetency[] {
  const area = getInicialAreaByIdOrName(cycle, areaIdOrName);
  if (!area) return [];
  return areaCompetencies.filter(
    (item) => item.cycle === cycle && item.areaId === area.id
  );
}

export function getInicialTransversalCompetencies(): InicialCatalogCompetency[] {
  return transversals.map((item) => ({ ...item, isTransversal: true }));
}

export function getInicialCompetencyById(id: string): InicialCatalogCompetency | null {
  return [...areaCompetencies, ...transversals].find((item) => item.id === id) ?? null;
}

export function getInicialPerformancesByAge(
  id: string,
  age: InicialAge | string
): InicialPerformanceEntry[] {
  const item = getInicialCompetencyById(id);
  if (!item) return [];
  const normAge = normalizeKey(age);
  return (item.performancesByAge || []).filter(
    (performance) => normalizeKey(performance.age) === normAge
  );
}

export function getInicialPerformanceAbsences(
  id: string,
  age?: InicialAge | string
): InicialPerformanceAbsence[] {
  const item = getInicialCompetencyById(id);
  if (!item) return [];
  const absences = item.performanceAbsences || [];
  if (!age) return absences;
  const normAge = normalizeKey(age);
  return absences.filter(
    (absence) =>
      normalizeKey(absence.age) === normAge || normalizeKey(absence.age) === 'ciclo ii'
  );
}

export function validateInicialSelection(params: {
  cycle: InicialCycle;
  areaIdOrName: string;
  age?: string;
  competencies: Array<{
    competencyId: string;
    capacities?: string[];
  }>;
  transversalCompetencyIds?: string[];
}): InicialSelectionValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const area = getInicialAreaByIdOrName(params.cycle, params.areaIdOrName);
  if (!area) {
    errors.push(
      `El área "${params.areaIdOrName}" no pertenece al catálogo CNEB-INICIAL Ciclo ${params.cycle}.`
    );
    return { valid: false, errors, warnings };
  }

  if (status !== 'verified') {
    warnings.push(
      `Catálogo CNEB-INICIAL v${metadata.version} en estado "${status}": los textos provienen del extracto oficial de programa-curricular-educacion-inicial(1).pdf y requieren cotejo visual final.`
    );
  }

  if (!params.competencies || params.competencies.length === 0) {
    errors.push('Selecciona al menos una competencia del catálogo CNEB-INICIAL.');
  }

  for (const sel of params.competencies || []) {
    const comp = getInicialCompetencyById(sel.competencyId);
    if (!comp || comp.isTransversal) {
      errors.push(`La competencia "${sel.competencyId}" no existe como competencia de área en CNEB-INICIAL.`);
      continue;
    }
    if (comp.cycle !== params.cycle) {
      errors.push(
        `Aislamiento de ciclo: la competencia "${comp.name}" pertenece al Ciclo ${comp.cycle}, no al Ciclo ${params.cycle}.`
      );
      continue;
    }
    if (comp.areaId !== area.id) {
      errors.push(
        `La competencia "${comp.name}" no pertenece al área "${area.name}" del Ciclo ${params.cycle}.`
      );
      continue;
    }

    const validCapNames = new Set(comp.capacities.map((c) => normalizeKey(c.name)));
    const validCapIds = new Set(comp.capacities.map((c) => c.id));
    if (sel.capacities && sel.capacities.length > 0) {
      for (const cap of sel.capacities) {
        if (!validCapIds.has(cap) && !validCapNames.has(normalizeKey(cap))) {
          errors.push(`La capacidad "${cap}" no pertenece a la competencia "${comp.name}".`);
        }
      }
    }

    if (!comp.standard?.text) {
      warnings.push(
        `La competencia "${comp.name}" no tiene estándar transcrito en el extracto local; no se atribuirá texto al MINEDU.`
      );
    }

    if (params.age) {
      const perfs = getInicialPerformancesByAge(comp.id, params.age);
      const absences = getInicialPerformanceAbsences(comp.id, params.age);
      if (perfs.length === 0) {
        const note =
          absences[0]?.note ||
          `No hay desempeño registrado en la fuente oficial extraída para ${params.age} en "${comp.name}".`;
        warnings.push(note);
      }
    }
  }

  for (const tId of params.transversalCompetencyIds || []) {
    const t = getInicialCompetencyById(tId);
    if (!t || !t.isTransversal) {
      errors.push(`La competencia transversal "${tId}" no pertenece a CNEB-INICIAL.`);
      continue;
    }
    if (!t.standard?.text) {
      warnings.push(
        `La competencia transversal "${t.name}" no tiene estándar disponible en el catálogo local; no se inventará texto oficial.`
      );
    }
    if (params.age) {
      const perfs = getInicialPerformancesByAge(t.id, params.age);
      const absences = getInicialPerformanceAbsences(t.id, params.age);
      if (perfs.length === 0) {
        const note =
          absences[0]?.note ||
          `No hay desempeño registrado en la fuente oficial para ${params.age} en la competencia transversal "${t.name}".`;
        warnings.push(note);
      }
    } else if ((t.performancesByAge?.length ?? 0) === 0) {
      warnings.push(
        `La competencia transversal "${t.name}" no tiene desempeños disponibles en el catálogo local; no se inventarán.`
      );
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function buildInicialContextoCurricular(params: {
  cycle: InicialCycle;
  areaIdOrName: string;
  age: string;
  competencies: Array<{
    competencyId: string;
    capacities?: string[];
  }>;
  transversalCompetencyIds?: string[];
}): { contextText: string; warnings: string[] } {
  const validation = validateInicialSelection(params);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  const area = getInicialAreaByIdOrName(params.cycle, params.areaIdOrName)!;
  const blocks: string[] = [
    `FUENTE CURRICULAR EXCLUSIVA: Catálogo CNEB-INICIAL v${metadata.version} (Programa Curricular de Educación Inicial — MINEDU, 2017; R.M. N.° 281-2016-ED / R.M. N.° 159-2017-ED).`,
    `ESTADO DEL CATÁLOGO: ${status} (NO usar referencias de Primaria ni inventar desempeños oficiales).`,
    `CICLO: Ciclo ${params.cycle} (${params.cycle === 'I' ? 'Cuna' : 'Jardín'}) | ÁREA: ${area.name} (${area.id}) | EDAD: ${params.age}.`,
  ];

  for (const sel of params.competencies) {
    const comp = getInicialCompetencyById(sel.competencyId)!;
    const selectedCaps =
      sel.capacities && sel.capacities.length > 0
        ? comp.capacities.filter(
            (c) =>
              sel.capacities!.includes(c.id) ||
              sel.capacities!.some((sc) => normalizeKey(sc) === normalizeKey(c.name))
          )
        : comp.capacities;
    const perfs = getInicialPerformancesByAge(comp.id, params.age);
    const absences = getInicialPerformanceAbsences(comp.id, params.age);

    blocks.push(
      [
        `COMPETENCIA [${comp.id}]: ${comp.name} (p. impresa ${comp.sourceRef.printedPage} / PDF p. ${comp.sourceRef.pdfPage ?? 's/d'})`,
        `CAPACIDADES OFICIALES:\n${selectedCaps.map((c) => `- ${c.name}`).join('\n') || '- Ninguna seleccionada.'}`,
        comp.standard?.text
          ? `ESTÁNDAR DEL CICLO ${comp.cycle}: ${comp.standard.text}`
          : `ESTÁNDAR DEL CICLO ${comp.cycle}: No disponible en el extracto local; NO inventar ni citar texto no verificado.`,
        perfs.length > 0
          ? `DESEMPEÑOS OFICIALES (${params.age}):\n${perfs
              .map(
                (p) =>
                  `- ${p.text} [p. ${p.printedPage ?? 's/d'} / PDF ${p.pdfPage ?? 's/d'}]${
                    p.example ? `\n  (Ejemplo referencial de la fuente — separado del desempeño): ${p.example}` : ''
                  }`
              )
              .join('\n')}`
          : `DESEMPEÑOS (${params.age}): ${absences[0]?.note || 'Sin desempeño individualizado en la fuente para esta edad.'} NO inventar desempeño oficial; si planteas un criterio pedagógico observable, márcalo explícitamente como propuesta docente.`,
      ].join('\n')
    );
  }

  for (const tId of params.transversalCompetencyIds || []) {
    const t = getInicialCompetencyById(tId)!;
    const perfs = getInicialPerformancesByAge(t.id, params.age);
    const absences = getInicialPerformanceAbsences(t.id, params.age);
    blocks.push(
      [
        `COMPETENCIA TRANSVERSAL [${t.id}]: ${t.name} (p. impresa ${t.sourceRef.printedPage} / PDF p. ${t.sourceRef.pdfPage ?? 's/d'})`,
        `CAPACIDADES: ${t.capacities.map((c) => c.name).join('; ')}`,
        t.standard?.text
          ? `ESTÁNDAR (p. impresa ${t.standard.sourceRef?.printedPage ?? 's/d'} / PDF p. ${t.standard.sourceRef?.pdfPage ?? 's/d'}): ${t.standard.text}`
          : `ESTÁNDAR: No disponible en el catálogo local. NO inventar.`,
        perfs.length > 0
          ? `DESEMPEÑOS (${params.age}):\n${perfs
              .map(
                (p) =>
                  `- ${p.text} [p. ${p.printedPage ?? 's/d'} / PDF ${p.pdfPage ?? 's/d'}]${
                    p.example ? `\n  (Ejemplo referencial de la fuente — separado del desempeño): ${p.example}` : ''
                  }`
              )
              .join('\n')}`
          : `DESEMPEÑOS (${params.age}): ${absences[0]?.note || 'Sin desempeño individualizado en la fuente oficial para esta edad.'} NO inventar desempeño oficial.`,
      ].join('\n')
    );
  }

  return {
    contextText: blocks.join('\n\n'),
    warnings: validation.warnings,
  };
}

export function getInicialCatalogRefMeta() {
  return {
    catalogId: 'CNEB-INICIAL' as const,
    catalogVersion: String(metadata.version || '1.8.0-extracted-audit'),
    status,
    operationalStatus,
    documentaryAuditStatus,
    generationEnabled,
  };
}
