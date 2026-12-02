import type { PcaV2Document } from './pca.types.ts';

export type ValidationSeverity = 'error' | 'warning';
export interface PcaValidationIssue { code: string; path: string; message: string; severity: ValidationSeverity; }
export interface PcaValidationResult { valid: boolean; documentType: 'PCA'; errors: PcaValidationIssue[]; warnings: PcaValidationIssue[]; }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nonEmpty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const isArray = (v: unknown): v is unknown[] => Array.isArray(v);
const isoDate = (v: unknown): boolean => typeof v === 'string' && !Number.isNaN(Date.parse(v)) && /^\d{4}-\d{2}-\d{2}T/.test(v);

/** Validador runtime sin dependencia adicional. No sustituye la validación curricular contra el catálogo oficial. */
export function validatePcaV2(input: unknown): PcaValidationResult {
  const errors: PcaValidationIssue[] = [];
  const warnings: PcaValidationIssue[] = [];
  const error = (code: string, path: string, message: string) => errors.push({ code, path, message, severity: 'error' });
  const warning = (code: string, path: string, message: string) => warnings.push({ code, path, message, severity: 'warning' });

  if (!isObject(input)) {
    error('PCA-STR-001', '$', 'El documento debe ser un objeto JSON.');
    return { valid: false, documentType: 'PCA', errors, warnings };
  }
  const metadata = input.metadata;
  const content = input.content;
  if (!isObject(metadata)) error('PCA-STR-002', 'metadata', 'Falta el objeto metadata.');
  if (!isObject(content)) error('PCA-STR-003', 'content', 'Falta el objeto content.');
  if (!isObject(metadata) || !isObject(content)) return { valid: false, documentType: 'PCA', errors, warnings };

  if (!nonEmpty(metadata.documentId)) error('PCA-STR-004', 'metadata.documentId', 'documentId es obligatorio.');
  if (metadata.documentType !== 'PCA') error('PCA-STR-005', 'metadata.documentType', 'El tipo de documento debe ser PCA.');
  if (metadata.schemaVersion !== '2.0.0') error('PCA-STR-006', 'metadata.schemaVersion', 'La versión del contrato debe ser 2.0.0.');
  if (!Number.isInteger(metadata.documentRevision) || Number(metadata.documentRevision) < 1) error('PCA-STR-007', 'metadata.documentRevision', 'La revisión debe ser un entero mayor o igual a 1.');
  if (metadata.parentDocument !== null) error('PCA-REF-001', 'metadata.parentDocument', 'Un PCA no puede tener documento padre.');
  if (!isObject(metadata.curriculumCatalog) || !nonEmpty(metadata.curriculumCatalog.catalogId) || !nonEmpty(metadata.curriculumCatalog.version)) error('PCA-STR-008', 'metadata.curriculumCatalog', 'Debe indicar catalogId y version.');
  if (!isObject(metadata.timestamps) || !isoDate(metadata.timestamps.createdAt) || !isoDate(metadata.timestamps.updatedAt)) error('PCA-STR-009', 'metadata.timestamps', 'createdAt y updatedAt deben ser fechas ISO 8601 válidas.');
  if (isObject(metadata.timestamps) && isoDate(metadata.timestamps.createdAt) && isoDate(metadata.timestamps.updatedAt) && Date.parse(metadata.timestamps.updatedAt as string) < Date.parse(metadata.timestamps.createdAt as string)) error('PCA-STR-010', 'metadata.timestamps.updatedAt', 'updatedAt no puede ser anterior a createdAt.');
  if (!isObject(metadata.generation) || !nonEmpty(metadata.generation.provider) || !nonEmpty(metadata.generation.model) || !nonEmpty(metadata.generation.promptVersion) || !['completed', 'partial', 'failed', 'manual'].includes(String(metadata.generation.status))) error('PCA-STR-011', 'metadata.generation', 'Los metadatos de generación están incompletos o contienen valores no admitidos.');

  const requiredObjects = ['identification', 'pedagogicalContext', 'annualLearningChallenge', 'assessmentStrategy', 'educationalResources'];
  for (const key of requiredObjects) if (!isObject(content[key])) error('PCA-STR-012', `content.${key}`, `Falta el objeto ${key}.`);
  for (const key of ['learningPurposes', 'transversalCompetencies', 'transversalApproaches', 'annualOrganization']) if (!isArray(content[key])) error('PCA-STR-013', `content.${key}`, `${key} debe ser un arreglo.`);

  const identification = content.identification;
  if (isObject(identification)) {
    for (const key of ['institution', 'academic', 'staff', 'calendar']) if (!isObject(identification[key])) error('PCA-STR-014', `content.identification.${key}`, `Falta ${key}.`);
    const academic = identification.academic;
    if (isObject(academic)) {
      if (academic.level !== 'Primaria') error('PCA-STR-015', 'content.identification.academic.level', 'El nivel debe ser Primaria.');
      if (!['1.°', '2.°', '3.°', '4.°', '5.°', '6.°'].includes(String(academic.grade))) error('PCA-STR-016', 'content.identification.academic.grade', 'Grado no válido para Educación Primaria.');
      const expectedCycle: Record<string, string> = { '1.°': 'III', '2.°': 'III', '3.°': 'IV', '4.°': 'IV', '5.°': 'V', '6.°': 'V' };
      if (expectedCycle[String(academic.grade)] && academic.cycle !== expectedCycle[String(academic.grade)]) error('PCA-CURR-001', 'content.identification.academic.cycle', 'El ciclo no corresponde al grado indicado.');
      if (!Number.isInteger(academic.academicYear)) error('PCA-STR-017', 'content.identification.academic.academicYear', 'El año lectivo debe ser un entero.');
    }
  }

  const purposes = content.learningPurposes;
  if (isArray(purposes)) {
    if (purposes.length === 0) warning('PCA-PED-001', 'content.learningPurposes', 'El PCA no contiene propósitos de aprendizaje.');
    purposes.forEach((purpose, i) => {
      const path = `content.learningPurposes[${i}]`;
      if (!isObject(purpose)) { error('PCA-STR-018', path, 'El propósito debe ser un objeto.'); return; }
      for (const key of ['competency', 'standard']) if (!isObject(purpose[key])) error('PCA-STR-019', `${path}.${key}`, `Falta ${key}.`);
      if (!isArray(purpose.capacities) || purpose.capacities.length === 0) error('PCA-STR-020', `${path}.capacities`, 'Debe incluir al menos una capacidad.');
      if (!isArray(purpose.performances) || purpose.performances.length === 0) error('PCA-STR-021', `${path}.performances`, 'Debe incluir al menos un desempeño.');
      for (const key of ['assessmentCriteria', 'learningEvidence', 'assessmentInstruments']) if (!isArray(purpose[key]) || (purpose[key] as unknown[]).length === 0) warning('PCA-PED-002', `${path}.${key}`, `${key} debería contener al menos un elemento.`);
      const competency = purpose.competency;
      if (isObject(competency) && (!isObject(competency.catalogRef) || !nonEmpty(competency.officialName))) error('PCA-STR-022', `${path}.competency`, 'La competencia requiere catalogRef y officialName.');
      const standard = purpose.standard;
      if (isObject(standard) && (!isObject(standard.catalogRef) || !nonEmpty(standard.officialDescription))) error('PCA-STR-023', `${path}.standard`, 'El estándar requiere catalogRef y officialDescription.');
      if (isArray(purpose.performances)) purpose.performances.forEach((p, j) => { if (!isObject(p) || !isObject(p.catalogRef) || !nonEmpty(p.officialDescription) || !nonEmpty(p.contextualizedDescription)) error('PCA-STR-024', `${path}.performances[${j}]`, 'Cada desempeño requiere referencia, texto oficial y contextualización.'); });
    });
  }

  const units = content.annualOrganization;
  if (isArray(units)) {
    const unitIds = new Set<string>();
    const sessionIds = new Set<string>();
    units.forEach((unit, i) => {
      const path = `content.annualOrganization[${i}]`;
      if (!isObject(unit)) { error('PCA-STR-025', path, 'La unidad debe ser un objeto.'); return; }
      if (!nonEmpty(unit.unitId) || unitIds.has(String(unit.unitId))) error('PCA-REF-002', `${path}.unitId`, 'unitId es obligatorio y debe ser único.');
      unitIds.add(String(unit.unitId));
      if (unit.unitNumber !== i + 1) warning('PCA-PED-003', `${path}.unitNumber`, 'Se recomienda numerar las unidades consecutivamente desde 1.');
      if (!isObject(unit.duration) || !Number.isInteger(unit.duration.weeks) || !Number.isInteger(unit.duration.startWeek) || !Number.isInteger(unit.duration.endWeek) || Number(unit.duration.weeks) < 1 || Number(unit.duration.endWeek) < Number(unit.duration.startWeek)) error('PCA-STR-026', `${path}.duration`, 'La duración y el rango de semanas no son válidos.');
      if (!isArray(unit.suggestedSessions)) error('PCA-STR-027', `${path}.suggestedSessions`, 'suggestedSessions debe ser un arreglo (puede estar vacío).');
      else unit.suggestedSessions.forEach((session, j) => {
        const sp = `${path}.suggestedSessions[${j}]`;
        if (!isObject(session)) { error('PCA-STR-028', sp, 'La sesión sugerida debe ser un objeto.'); return; }
        if (!nonEmpty(session.sessionId) || sessionIds.has(String(session.sessionId))) error('PCA-REF-003', `${sp}.sessionId`, 'sessionId es obligatorio y debe ser único en el PCA.');
        sessionIds.add(String(session.sessionId));
        if (session.order !== j + 1) warning('PCA-PED-004', `${sp}.order`, 'El orden de las sesiones debería ser consecutivo.');
        if (!Number.isInteger(session.durationMinutes) || Number(session.durationMinutes) <= 0) error('PCA-STR-029', `${sp}.durationMinutes`, 'La duración debe ser un entero positivo en minutos.');
      });
    });
  }

  return { valid: errors.length === 0, documentType: 'PCA', errors, warnings };
}

export function assertValidPcaV2(input: unknown): asserts input is PcaV2Document {
  const result = validatePcaV2(input);
  if (!result.valid) throw new Error(`PCA V2 inválido: ${result.errors.map(e => `${e.path}: ${e.message}`).join('; ')}`);
}
