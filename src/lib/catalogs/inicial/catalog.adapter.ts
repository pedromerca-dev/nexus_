import metadata from './metadata.json' with { type: 'json' };
import catalog from './catalog.json' with { type: 'json' };

export type InicialCatalogStatus = 'pending-extraction' | 'verified';
export type InicialCycle = 'I' | 'II';
export type InicialAge = '9 meses' | '18 meses' | '24 meses' | '36 meses' | '3 años' | '4 años' | '5 años';

export interface InicialCatalogCompetency {
  id: string; areaId: string | null; areaName: string | null; name: string;
  cycle: InicialCycle; capacities: Array<{ id: string; name: string; verificationStatus?: string }>;
  standard?: { text: string | null; verificationStatus: string };
  performancesByAge?: Array<{ age: string; text: string; example?: string }>;
  sourceRef: { document: string; printedPage: number; pdfPage?: number | null };
  verificationStatus?: string; isTransversal?: boolean;
}

const status: InicialCatalogStatus = metadata.status === 'verified' ? 'verified' : 'pending-extraction';
const competencies = catalog.competencies as InicialCatalogCompetency[];
const transversals = catalog.transversalCompetencies as InicialCatalogCompetency[];

/** Catálogo aislado: nunca recurre al catálogo general de Primaria. */
export function getInicialCatalog(cycle: InicialCycle) {
  const cycleCompetencies = competencies.filter((item) => item.cycle === cycle && !item.isTransversal);
  const cycleAreas = catalog.areas.filter((item) => item.cycle === cycle).map((item) => ({ ...item, competencyIds: [...item.competencyIds] }));
  const complete = cycleCompetencies.length > 0 && cycleCompetencies.every((item) =>
    item.capacities.length > 0 && Boolean(item.standard?.text) && Boolean(item.performancesByAge?.length)
  );
  return {
    catalogId: 'CNEB-INICIAL' as const, version: String(metadata.version || '0.2.0-audit'), status,
    level: 'Inicial' as const, cycle, service: cycle === 'I' ? 'Cuna' as const : 'Jardín' as const,
    competencies: cycleCompetencies, areas: cycleAreas, isReady: status === 'verified' && complete,
  };
}

export function getInicialCicloICatalogStatus() {
  const snapshot = getInicialCatalog('I');
  return { catalogId: snapshot.catalogId, version: snapshot.version, status: snapshot.status,
    level: snapshot.level, cycle: 'I' as const, service: 'Cuna' as const,
    ageRangeMonths: { min: 0, max: 36 }, sourceDocument: String(metadata.sourceDocument || ''),
    notes: String(metadata.notes || ''), competencies: snapshot.competencies, isReady: snapshot.isReady };
}

export function getInicialCicloIICatalogStatus() {
  const snapshot = getInicialCatalog('II');
  return { catalogId: snapshot.catalogId, version: snapshot.version, status: snapshot.status,
    level: snapshot.level, cycle: 'II' as const, service: 'Jardín' as const,
    ageRangeYears: [3, 4, 5] as const, sourceDocument: String(metadata.sourceDocument || ''),
    notes: String(metadata.notes || ''), competencies: snapshot.competencies, isReady: snapshot.isReady };
}

export function getInicialTransversalCompetencies() { return transversals.map((item) => ({ ...item, isTransversal: true })); }
export function getInicialCompetencyById(id: string) {
  return [...competencies, ...transversals].find((item) => item.id === id) ?? null;
}
export function getInicialPerformancesByAge(id: string, age: InicialAge) {
  const item = getInicialCompetencyById(id);
  if (!item) return [];
  return (item.performancesByAge || []).filter((performance) => performance.age === age);
}
export function getInicialCatalogRefMeta() {
  return { catalogId: 'CNEB-INICIAL', catalogVersion: String(metadata.version || '0.2.0-audit'), status };
}
