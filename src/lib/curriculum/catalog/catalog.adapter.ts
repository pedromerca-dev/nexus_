/** Adaptador de lectura del catálogo CNEB v3.8 ya existente en NEXUS. */
import {
  obtenerAreaCurricular,
  obtenerCompetencia,
  obtenerCicloDeGrado,
  obtenerCapacidades,
  obtenerEstandaresPorGrado,
  obtenerDesempenosPorGrado,
  obtenerMetadataCatalogo,
  type AreaCurricularV38,
  type CompetenciaCurricularV38,
  type GradoPrimaria,
} from '../../cneb-catalog.ts';

export const CNEB_CATALOG_ID = 'CNEB-PRIMARIA';

export function normalizeCurriculumText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ﬁ]/g, 'fi')
    .replace(/[ﬂ]/g, 'fl')
    .replace(/[‐‑‒–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .trim()
    .toLocaleLowerCase('es');
}

export function getCatalogVersion(): string {
  return String(obtenerMetadataCatalogo().version ?? 'unknown');
}

export function getCurriculumArea(areaIdOrName: string): AreaCurricularV38 | undefined {
  return obtenerAreaCurricular(areaIdOrName);
}

export function getCurriculumCompetency(
  areaIdOrName: string,
  competencyIdOrName: string,
): CompetenciaCurricularV38 | undefined {
  return obtenerCompetencia(areaIdOrName, competencyIdOrName);
}

export function getGradeCycle(grade: string): string | undefined {
  return obtenerCicloDeGrado(grade);
}

export function getCompetencyCapacities(competency: CompetenciaCurricularV38): string[] {
  return obtenerCapacidades(competency);
}

export function getCompetencyStandards(competency: CompetenciaCurricularV38, grade: string) {
  return obtenerEstandaresPorGrado(competency, grade);
}

export function getCompetencyPerformances(competency: CompetenciaCurricularV38, grade: string) {
  return obtenerDesempenosPorGrado(competency, grade);
}

export function canonicalGrade(value: string): GradoPrimaria | undefined {
  const match = value.trim().match(/[1-6]/);
  return match ? (`${match[0]}.º` as GradoPrimaria) : undefined;
}

/** Devuelve true si el texto declarado está contenido en un segmento de la fuente, ignorando formato tipográfico. */
export function sourceTextContains(sourceText: string, candidate: string): boolean {
  const source = normalizeCurriculumText(sourceText);
  const text = normalizeCurriculumText(candidate);
  return Boolean(text) && source.includes(text);
}
