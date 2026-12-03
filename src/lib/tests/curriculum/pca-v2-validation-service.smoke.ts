import assert from 'node:assert/strict';
import {
  getCatalogVersion,
  getCurriculumArea,
  getCompetencyCapacities,
  getCompetencyStandards,
  getCompetencyPerformances,
} from '../../curriculum/catalog/catalog.adapter.ts';
import { validatePcaV2Document } from '../../curriculum/services/pca-v2-validation.service.ts';

const area = getCurriculumArea('personal_social');
assert.ok(area, 'Debe existir Personal Social en el catálogo.');
const competency = area.competencias.find((item) => item.id === 'PERSONAL_SOCIAL-01');
assert.ok(competency, 'Debe existir la competencia de prueba.');
const grade = '5.º';
const capacity = getCompetencyCapacities(competency)[0];
const standard = getCompetencyStandards(competency, grade)[0];
const performances = getCompetencyPerformances(competency, grade)?.registros ?? [];
assert.ok(capacity && standard && performances.length > 0, 'La competencia debe tener datos curriculares recuperables.');

const now = new Date().toISOString();
const sample = {
  metadata: {
    documentId: 'pca-v2-service-smoke', documentType: 'PCA', schemaVersion: '2.0.0', documentRevision: 1,
    parentDocument: null,
    curriculumCatalog: { catalogId: 'CNEB-PRIMARIA', version: getCatalogVersion() },
    timestamps: { createdAt: now, updatedAt: now },
    generation: { provider: 'manual', model: 'smoke-test', promptVersion: 'pca-v2-service-test', status: 'manual' },
  },
  content: {
    identification: {
      institution: { name: 'IE de prueba', regionalDirectorate: 'DRE de prueba', localManagementUnit: 'UGEL de prueba' },
      academic: { level: 'Primaria', grade: '5.°', cycle: 'V', area: 'Personal Social', academicYear: 2026, sections: ['A'] },
      staff: { teacher: 'Docente de prueba', principal: 'Director de prueba' },
      calendar: { totalWeeks: 36, weeklyHours: 5, terms: 4 },
    },
    pedagogicalContext: { generalDescription: 'Contexto educativo de prueba suficientemente descrito.', studentCharacteristics: ['Grupo de prueba'], learningNeeds: [{ description: 'Necesidad identificada', evidenceSource: 'Diagnóstico' }], diagnosticFindings: [{ description: 'Hallazgo de diagnóstico', source: 'Evaluación inicial' }] },
    annualLearningChallenge: { context: 'Contexto de prueba', problematicSituation: 'Situación problemática de prueba', guidingQuestion: '¿Cómo podemos resolverla?', annualProduct: 'Producto anual de prueba' },
    learningPurposes: [{
      competency: { catalogRef: { catalogId: 'CNEB-PRIMARIA', entityType: 'competency', entityId: competency.id }, officialName: competency.nombre },
      capacities: [{ catalogRef: { catalogId: 'CNEB-PRIMARIA', entityType: 'capacity' }, officialName: capacity }],
      standard: { catalogRef: { catalogId: 'CNEB-PRIMARIA', entityType: 'standard' }, officialDescription: standard.texto },
      performances: [{ catalogRef: { catalogId: 'CNEB-PRIMARIA', entityType: 'performance' }, officialDescription: performances[0].texto, contextualizedDescription: 'Desempeño contextualizado para la prueba.' }],
      assessmentCriteria: [{ criterionId: 'criterion-1', description: 'Criterio de prueba' }],
      learningEvidence: [{ evidenceId: 'evidence-1', description: 'Evidencia de prueba' }],
      assessmentInstruments: [{ instrumentId: 'instrument-1', name: 'Lista de cotejo' }],
    }],
    transversalCompetencies: [],
    transversalApproaches: [],
    annualOrganization: [],
    assessmentStrategy: { diagnostic: ['Diagnóstico'], formative: ['Retroalimentación'], summative: ['Cierre'], feedbackStrategies: ['Descriptiva'], decisionMakingGuidelines: ['Ajustar la enseñanza'] },
    educationalResources: { teacherResources: ['Guía docente'], studentResources: ['Cuaderno'], normativeReferences: ['CNEB'], complementaryReferences: [] },
  },
};

const valid = validatePcaV2Document(sample);
assert.equal(valid.valid, true, JSON.stringify(valid.errors, null, 2));
assert.equal(valid.catalog.catalogId, 'CNEB-PRIMARIA');

const invalid = structuredClone(sample);
invalid.content.learningPurposes[0].capacities[0].officialName = 'Capacidad inventada';
const invalidResult = validatePcaV2Document(invalid);
assert.equal(invalidResult.valid, false, 'El servicio combinado debe rechazar una capacidad inventada.');
assert.ok(invalidResult.errors.some((issue) => issue.code === 'PCA-CURR-020'));

console.log('OK: servicio combinado de validación PCA V2 superado.');
console.log(`Catálogo: ${valid.catalog.catalogId} / ${valid.catalog.version}`);
console.log('Casos probados: PCA V2 válido y capacidad curricular inventada.');
