import metadata from './metadata.json' with { type: 'json' };
import catalog from './catalog.json' with { type: 'json' };

export type SecundariaCycle = 'VI' | 'VII';
export type SecundariaGrade = 1 | 2 | 3 | 4 | 5;
export type SecundariaOperationalStatus = 'skeleton' | 'ready' | 'unavailable';
export type SecundariaDocumentaryAuditStatus =
  | 'skeleton-in-progress'
  | 'pending-extraction'
  | 'pending-visual-audit'
  | 'verified';

export interface SecundariaGradeEntry {
  grade: SecundariaGrade;
  label: string;
  cycle: SecundariaCycle;
}

export interface SecundariaAreaEntry {
  id: string;
  name: string;
  section: string;
  status: string;
  competencies: unknown[];
}

export interface SecundariaCatalogSnapshot {
  catalogId: 'CNEB-SECUNDARIA';
  version: string;
  level: 'Secundaria';
  operationalStatus: SecundariaOperationalStatus;
  documentaryAuditStatus: SecundariaDocumentaryAuditStatus;
  generationEnabled: boolean;
  isReady: boolean;
  grades: SecundariaGradeEntry[];
  areas: SecundariaAreaEntry[];
}

const rawDocumentaryStatus = String(metadata.status || 'skeleton-in-progress');
const documentaryAuditStatus: SecundariaDocumentaryAuditStatus =
  rawDocumentaryStatus === 'verified'
    ? 'verified'
    : rawDocumentaryStatus === 'pending-visual-audit'
      ? 'pending-visual-audit'
      : rawDocumentaryStatus === 'pending-extraction'
        ? 'pending-extraction'
        : 'skeleton-in-progress';

/**
 * Adaptador base independiente para CNEB-SECUNDARIA.
 * - No contiene competencias, capacidades, estándares ni desempeños inventados.
 * - No recurre a CNEB-PRIMARIA ni CNEB-INICIAL como fallback.
 * - Permanece en modo esqueleto hasta iniciar la fase de extracción curricular oficial.
 */
export function getSecundariaCatalogStatus(): SecundariaCatalogSnapshot {
  const grades = (catalog.grades as SecundariaGradeEntry[]).map((g) => ({ ...g }));
  const areas = (catalog.areas as SecundariaAreaEntry[]).map((a) => ({
    ...a,
    competencies: [...(a.competencies || [])],
  }));
  return {
    catalogId: 'CNEB-SECUNDARIA',
    version: String(metadata.version || '0.1.0'),
    level: 'Secundaria',
    operationalStatus: 'skeleton',
    documentaryAuditStatus,
    generationEnabled: false,
    isReady: false,
    grades,
    areas,
  };
}

export function getSecundariaAreas(): SecundariaAreaEntry[] {
  return getSecundariaCatalogStatus().areas;
}

export function getSecundariaGradesByCycle(cycle: SecundariaCycle): SecundariaGradeEntry[] {
  return getSecundariaCatalogStatus().grades.filter((g) => g.cycle === cycle);
}

export function isSecundariaGenerationEnabled(): boolean {
  return getSecundariaCatalogStatus().generationEnabled;
}
