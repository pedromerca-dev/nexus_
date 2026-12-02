import type { PcaV2Document } from '../../contracts/pca/pca.types.ts';
import {
  CNEB_CATALOG_ID,
  canonicalGrade,
  getCatalogVersion,
  getCompetencyCapacities,
  getCompetencyPerformances,
  getCompetencyStandards,
  getCurriculumArea,
  getCurriculumCompetency,
  getGradeCycle,
  normalizeCurriculumText,
  sourceTextContains,
} from '../catalog/catalog.adapter.ts';

export type CurricularSeverity = 'error' | 'warning';
export interface CurricularIssue {
  code: string;
  path: string;
  message: string;
  severity: CurricularSeverity;
}
export interface PcaCurricularValidationResult {
  valid: boolean;
  catalog: { catalogId: string; version: string };
  errors: CurricularIssue[];
  warnings: CurricularIssue[];
}

function isRecord(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Verifica el PCA contra el catálogo local. No usa similitud semántica ni inventa
 * identificadores para capacidades, estándares o desempeños que no tienen ID propio.
 */
export function validatePcaCurricular(input: unknown): PcaCurricularValidationResult {
  const errors: CurricularIssue[] = [];
  const warnings: CurricularIssue[] = [];
  const addError = (code: string, path: string, message: string) =>
    errors.push({ code, path, message, severity: 'error' });
  const addWarning = (code: string, path: string, message: string) =>
    warnings.push({ code, path, message, severity: 'warning' });

  if (!isRecord(input) || !isRecord(input.content)) {
    addError('PCA-CURR-000', '$', 'No se encontró content en el documento PCA.');
    return { valid: false, catalog: { catalogId: CNEB_CATALOG_ID, version: getCatalogVersion() }, errors, warnings };
  }

  const content = input.content;

  // Validar que el PCA tenga al menos un propósito de aprendizaje.
  if (
    !Array.isArray(content.learningPurposes) ||
    content.learningPurposes.length === 0
  ) {
    addError(
      'PCA-CURR-006',
      'content.learningPurposes',
      'El PCA debe incluir al menos un propósito de aprendizaje.'
    );
  }

  const academic = isRecord(content.identification) && isRecord(content.identification.academic)
    ? content.identification.academic : {};
  const areaName = String(academic.area ?? '').trim();
  const grade = canonicalGrade(String(academic.grade ?? ''));
  const expectedCycle = grade ? getGradeCycle(grade) : undefined;
  const area = areaName ? getCurriculumArea(areaName) : undefined;

  if (!area) addError('PCA-CURR-001', 'content.identification.academic.area', `El área "${areaName || '(vacía)'}" no existe en el catálogo CNEB.`);
  if (!grade) addError('PCA-CURR-002', 'content.identification.academic.grade', 'El grado debe ser uno de 1.º a 6.º de Primaria.');
  if (grade && academic.cycle !== expectedCycle) addError('PCA-CURR-003', 'content.identification.academic.cycle', `El ciclo indicado no corresponde al grado ${grade}; corresponde ${expectedCycle}.`);

  if (input.metadata?.curriculumCatalog?.catalogId && input.metadata.curriculumCatalog.catalogId !== CNEB_CATALOG_ID) {
    addError('PCA-CURR-004', 'metadata.curriculumCatalog.catalogId', `El catálogo debe ser ${CNEB_CATALOG_ID}.`);
  }
  if (input.metadata?.curriculumCatalog?.version && input.metadata.curriculumCatalog.version !== getCatalogVersion()) {
    addWarning('PCA-CURR-005', 'metadata.curriculumCatalog.version', `El documento declara ${input.metadata.curriculumCatalog.version}, pero el catálogo cargado es ${getCatalogVersion()}.`);
  }

  const purposes = Array.isArray(content.learningPurposes) ? content.learningPurposes : [];
  purposes.forEach((purpose: any, index: number) => {
    const base = `content.learningPurposes[${index}]`;
    if (!isRecord(purpose) || !area || !grade) return;
    const competencyRef = purpose.competency?.catalogRef;
    const competencyName = String(purpose.competency?.officialName ?? '').trim();
    const competencyKey = competencyRef?.entityId || competencyName;
    const competency = competencyKey ? getCurriculumCompetency(area.id, String(competencyKey)) : undefined;

    if (!competency) {
      addError('PCA-CURR-010', `${base}.competency`, `La competencia "${competencyName || competencyKey || '(sin referencia)'}" no pertenece al área ${area.nombre} o no existe en el catálogo.`);
      return;
    }
    if (normalizeCurriculumText(competency.nombre) !== normalizeCurriculumText(competencyName)) {
      addError('PCA-CURR-011', `${base}.competency.officialName`, 'El nombre oficial no coincide con el nombre registrado para el ID de competencia.');
    }
    if (competencyRef?.entityType !== 'competency') {
      addError('PCA-CURR-012', `${base}.competency.catalogRef.entityType`, 'La referencia debe tener entityType=competency.');
    }
    if (competencyRef?.catalogId !== CNEB_CATALOG_ID) {
      addError(
        'PCA-CURR-013',
        `${base}.competency.catalogRef.catalogId`,
        `La referencia de competencia debe pertenecer al catálogo ${CNEB_CATALOG_ID}.`
      );
    }

    const officialCapacities = getCompetencyCapacities(competency);
    (Array.isArray(purpose.capacities) ? purpose.capacities : []).forEach((capacity: any, capacityIndex: number) => {
      const text = String(capacity?.officialName ?? '');
      const exists = officialCapacities.some((official) => normalizeCurriculumText(official) === normalizeCurriculumText(text));
      if (!exists) addError('PCA-CURR-020', `${base}.capacities[${capacityIndex}].officialName`, 'La capacidad no coincide exactamente con una capacidad oficial de esta competencia.');
      if (capacity?.catalogRef?.entityType !== 'capacity') addError('PCA-CURR-021', `${base}.capacities[${capacityIndex}].catalogRef.entityType`, 'La referencia de capacidad debe tener entityType=capacity.');
      if (capacity?.catalogRef?.catalogId !== CNEB_CATALOG_ID) {
        addError(
          'PCA-CURR-022',
          `${base}.capacities[${capacityIndex}].catalogRef.catalogId`,
          `La referencia de capacidad debe pertenecer al catálogo ${CNEB_CATALOG_ID}.`
        );
      }
    });

    const officialStandards = getCompetencyStandards(competency, grade);
    const standardText = String(purpose.standard?.officialDescription ?? '');
    const standardExists = officialStandards.some((standard) => normalizeCurriculumText(standard.texto) === normalizeCurriculumText(standardText));
    if (!standardExists) addError('PCA-CURR-030', `${base}.standard.officialDescription`, `El estándar no coincide con el estándar oficial del ciclo ${expectedCycle} para esta competencia.`);
    if (purpose.standard?.catalogRef?.entityType !== 'standard') addError('PCA-CURR-031', `${base}.standard.catalogRef.entityType`, 'La referencia del estándar debe tener entityType=standard.');
    if (purpose.standard?.catalogRef?.catalogId !== CNEB_CATALOG_ID) {
      addError(
        'PCA-CURR-032',
        `${base}.standard.catalogRef.catalogId`,
        `La referencia del estándar debe pertenecer al catálogo ${CNEB_CATALOG_ID}.`
      );
    }

    const performanceResult = getCompetencyPerformances(competency, grade);
const sourcePerformances = performanceResult?.registros ?? [];

(Array.isArray(purpose.performances) ? purpose.performances : []).forEach(
  (performance: any, performanceIndex: number) => {
    const performancePath = `${base}.performances[${performanceIndex}]`;
    const text = String(performance?.officialDescription ?? '');

    // Buscar el registro concreto que respalda el desempeño declarado.
    const matchedPerformance = sourcePerformances.find((record) =>
      sourceTextContains(record.texto, text)
    );

    if (!matchedPerformance) {
      const reason = sourcePerformances.length === 0
        ? `La fuente no ofrece un segmento individualizado verificable para ${grade}. No se puede certificar como desempeño oficial.`
        : `El texto no se encontró en los segmentos de desempeño recuperados para ${grade}.`;

      addError(
        'PCA-CURR-040',
        `${performancePath}.officialDescription`,
        reason
      );
    } else if (matchedPerformance.compartidoPorFuente) {
      // La advertencia solo se aplica al registro que realmente coincide.
      addWarning(
        'PCA-CURR-042',
        performancePath,
        'Este desempeño pertenece a un bloque compartido por la fuente y no debe atribuirse como exclusivo de un solo grado.'
      );
    }

    if (performance?.catalogRef?.entityType !== 'performance') {
      addError(
        'PCA-CURR-041',
        `${performancePath}.catalogRef.entityType`,
        'La referencia del desempeño debe tener entityType=performance.'
      );
    }

    if (performance?.catalogRef?.catalogId !== CNEB_CATALOG_ID) {
      addError(
        'PCA-CURR-043',
        `${performancePath}.catalogRef.catalogId`,
        `La referencia del desempeño debe pertenecer al catálogo ${CNEB_CATALOG_ID}.`
      );
    }
  }
);
  });

  return { valid: errors.length === 0, catalog: { catalogId: CNEB_CATALOG_ID, version: getCatalogVersion() }, errors, warnings };
}

export function assertPcaCurricularValid(input: unknown): asserts input is PcaV2Document {
  const result = validatePcaCurricular(input);
  if (!result.valid) {
    throw new Error(`PCA no supera la validación curricular: ${result.errors.map((issue) => `${issue.path}: ${issue.message}`).join(' | ')}`);
  }
}
