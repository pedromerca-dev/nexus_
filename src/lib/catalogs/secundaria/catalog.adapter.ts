import metadata from './metadata.json' with { type: 'json' };
import catalog from './catalog.json' with { type: 'json' };

export type SecundariaCycle = 'VI' | 'VII';
export interface SecundariaCompetency {
  id: string; areaId: string | null; areaName: string | null; name: string;
  cycle: SecundariaCycle | null; grades: number[];
  capacities: unknown[];
  standardsByCycle: Record<SecundariaCycle, string | null>;
  performancesByGrade: Record<string, string | null>;
  sourceRef: { document: string; pdfPages?: number[] };
  verificationStatus: string; isTransversal?: boolean;
}
export interface SecundariaCatalogSnapshot {
  catalogId: 'CNEB-SECUNDARIA'; version: string; level: 'Secundaria';
  cycle: SecundariaCycle; grades: number[]; areas: typeof catalog.areas;
  competencies: SecundariaCompetency[]; transversalCompetencies: SecundariaCompetency[];
  status: string; isReady: boolean;
}
const all = catalog.competencies as SecundariaCompetency[];
const transversal = catalog.transversalCompetencies as SecundariaCompetency[];
export function getSecundariaCatalog(cycle: SecundariaCycle): SecundariaCatalogSnapshot {
  const grades = cycle === 'VI' ? [1, 2] : [3, 4, 5];
  const competencies = all.map((c) => ({ ...c, cycle, grades }));
  const transversalCompetencies = transversal.map((c) => ({ ...c, cycle, grades }));
  const complete = competencies.length > 0 &&
    competencies.every((c) => c.capacities.length > 0 &&
      Boolean(c.standardsByCycle[cycle]) &&
      grades.every((g) => Boolean(c.performancesByGrade[String(g)])));
  return {
    catalogId: 'CNEB-SECUNDARIA',
    version: String(metadata.version || '0.2.0-label-extraction'),
    level: 'Secundaria', cycle, grades,
    areas: catalog.areas,
    competencies, transversalCompetencies,
    status: String(metadata.status || 'pending-extraction'),
    // Nunca habilitar mientras la auditoría documental no esté verificada.
    isReady: metadata.status === 'verified' && complete,
  };
}
export function getSecundariaCatalogStatus() {
  const vi = getSecundariaCatalog('VI');
  const vii = getSecundariaCatalog('VII');
  return {
    catalogId: 'CNEB-SECUNDARIA', version: vi.version,
    status: vi.status, isReady: false,
    cycles: {
      VI: { grades: vi.grades, areas: vi.areas, competencies: vi.competencies,
        transversalCompetencies: vi.transversalCompetencies, isReady: vi.isReady },
      VII: { grades: vii.grades, areas: vii.areas, competencies: vii.competencies,
        transversalCompetencies: vii.transversalCompetencies, isReady: vii.isReady },
    },
  };
}
