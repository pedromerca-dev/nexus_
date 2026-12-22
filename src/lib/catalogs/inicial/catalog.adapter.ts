import metadata from './metadata.json';
import catalog from './catalog.json';

export type InicialCatalogStatus = 'pending-extraction' | 'verified';
export type InicialCycle = 'I' | 'II';

export interface InicialCatalogCompetency {
  id: string;
  areaId: string | null;
  areaName: string | null;
  name: string;
  cycle: InicialCycle;
  capacities: Array<{ id: string; name: string; verificationStatus?: string }>;
  standard?: { text: string | null; verificationStatus: string };
  performancesByAge?: Array<{ age: string; text: string; example?: string }>;
  sourceRef: { document: string; printedPage: number; pdfPage?: number | null };
  verificationStatus?: string;
}

export interface InicialCatalogSnapshot {
  catalogId: 'CNEB-INICIAL';
  version: string;
  status: InicialCatalogStatus;
  level: 'Inicial';
  cycle: InicialCycle;
  service: 'Cuna' | 'Jardín';
  /** Exclusivamente competencias organizadas por áreas curriculares. */
  competencies: InicialCatalogCompetency[];
  /** Las competencias transversales se exponen separadas y nunca como áreas. */
  transversalCompetencies: InicialCatalogCompetency[];
  areas: Array<{ id: string; name: string; cycle: InicialCycle; competencyIds: string[] }>;
  isReady: boolean;
}

const status: InicialCatalogStatus = metadata.status === 'verified' ? 'verified' : 'pending-extraction';
const areaCompetencies = catalog.competencies as InicialCatalogCompetency[];
const transversalCompetencies = catalog.transversalCompetencies as InicialCatalogCompetency[];

/** Catálogo de Inicial aislado de Primaria y con transversales fuera de las áreas. */
export function getInicialCatalog(cycle: InicialCycle): InicialCatalogSnapshot {
  const cycleCompetencies = areaCompetencies.filter((item) => item.cycle === cycle);
  const cycleAreas = catalog.areas
    .filter((item) => item.cycle === cycle)
    .map((item) => ({ ...item, cycle: item.cycle as InicialCycle, competencyIds: [...item.competencyIds] }));
  const cycleTransversals = transversalCompetencies.filter((item) => item.cycle === cycle);
  return {
    catalogId: 'CNEB-INICIAL',
    version: String(metadata.version || '0.3.0-audit'),
    status,
    level: 'Inicial',
    cycle,
    service: cycle === 'I' ? 'Cuna' : 'Jardín',
    competencies: cycleCompetencies,
    transversalCompetencies: cycleTransversals,
    areas: cycleAreas,
    isReady: status === 'verified' && cycleCompetencies.length > 0,
  };
}

/** API de compatibilidad: conserva el contrato usado por ContextPlanningInicialV1. */
export function getInicialCicloICatalogStatus() {
  const snapshot = getInicialCatalog('I');
  return {
    catalogId: snapshot.catalogId,
    version: snapshot.version,
    status: snapshot.status,
    level: snapshot.level,
    cycle: 'I' as const,
    service: 'Cuna' as const,
    ageRangeMonths: { min: 0, max: 36 },
    sourceDocument: String(metadata.sourceDocument || ''),
    notes: String(metadata.notes || ''),
    competencies: snapshot.competencies,
    transversalCompetencies: snapshot.transversalCompetencies,
    isReady: snapshot.isReady,
  };
}

export function getInicialCatalogRefMeta() {
  return { catalogId: 'CNEB-INICIAL', catalogVersion: String(metadata.version || '0.3.0-audit'), status };
}
