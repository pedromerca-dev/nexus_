import metadata from './metadata.json';

export type InicialCatalogStatus = 'pending-extraction' | 'verified';

export interface InicialCatalogCompetency {
  id: string;
  areaId: string;
  areaName: string;
  name: string;
  cycle: 'I';
  capacities: string[];
  standardText?: string;
  performancesByAgeMonths?: Record<string, string[]>;
  sourceRef: string;
}

export interface InicialCicloICatalogSnapshot {
  catalogId: 'CNEB-INICIAL';
  version: string;
  status: InicialCatalogStatus;
  level: 'Inicial';
  cycle: 'I';
  service: 'Cuna';
  ageRangeMonths: {
    min: number;
    max: number;
  };
  sourceDocument: string;
  notes: string;
  competencies: InicialCatalogCompetency[];
  isReady: boolean;
}

/**
 * Adaptador aislado del catálogo oficial de Educación Inicial — Ciclo I (Cuna).
 * Garantía: nunca lee ni hace fallback a src/lib/cneb-catalog.json (Primaria).
 */
export function getInicialCicloICatalogStatus(): InicialCicloICatalogSnapshot {
  const competencies = Array.isArray(metadata.competencies)
    ? (metadata.competencies as InicialCatalogCompetency[])
    : [];

  const status: InicialCatalogStatus =
    metadata.status === 'verified' ? 'verified' : 'pending-extraction';

  return {
    catalogId: 'CNEB-INICIAL',
    version: String(metadata.version || '0.1.0'),
    status,
    level: 'Inicial',
    cycle: 'I',
    service: 'Cuna',
    ageRangeMonths: {
      min: Number(metadata.ageRangeMonths?.min ?? 0),
      max: Number(metadata.ageRangeMonths?.max ?? 36),
    },
    sourceDocument: String(metadata.sourceDocument || ''),
    notes: String(metadata.notes || ''),
    competencies,
    isReady: status === 'verified' && competencies.length > 0,
  };
}

export function getInicialCatalogRefMeta() {
  const snapshot = getInicialCicloICatalogStatus();
  return {
    catalogId: snapshot.catalogId,
    catalogVersion: snapshot.version,
    status: snapshot.status,
  };
}
