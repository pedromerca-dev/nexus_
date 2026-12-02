/** Prueba ejecutable: npx tsx src/lib/tests/curriculum/catalog-validation.smoke.ts */
import assert from 'node:assert/strict';
import {
  getCatalogVersion,
  getCurriculumArea,
  getCompetencyCapacities,
  getCompetencyStandards,
  getCompetencyPerformances,
} from '../../curriculum/catalog/catalog.adapter.ts';
import { validatePcaCurricular } from '../../curriculum/validators/pca-curricular.validator.ts';

const area = getCurriculumArea('personal_social');
assert.ok(area, 'Debe existir el área Personal Social');
const competency = area.competencias.find((item) => item.id === 'PERSONAL_SOCIAL-01');
assert.ok(competency, 'Debe existir la competencia Construye su identidad');
const grade = '5.º';
const capacity = getCompetencyCapacities(competency)[0];
const standard = getCompetencyStandards(competency, grade)[0];
const performanceResult = getCompetencyPerformances(competency, grade);
assert.ok(capacity && standard, 'La competencia debe tener capacidades y estándar recuperables');
assert.ok(performanceResult, 'Debe recuperarse el estado de desempeños');

const now = '2026-12-02T12:00:00.000Z';
const sample: any = {
  metadata: {
    documentId: 'smoke-test-pca', documentType: 'PCA', schemaVersion: '2.0.0', documentRevision: 1,
    parentDocument: null,
    curriculumCatalog: { catalogId: 'CNEB-PRIMARIA', version: getCatalogVersion() },
    timestamps: { createdAt: now, updatedAt: now },
    generation: { provider: 'manual', model: 'smoke-test', promptVersion: 'test', status: 'manual' },
  },
  content: {
    identification: { academic: { level: 'Primaria', grade, cycle: 'V', area: 'Personal Social' } },
    learningPurposes: [{
      competency: { catalogRef: { catalogId: 'CNEB-PRIMARIA', entityType: 'competency', entityId: String(competency.id) }, officialName: competency.nombre },
      capacities: [{ catalogRef: { catalogId: 'CNEB-PRIMARIA', entityType: 'capacity' }, officialName: capacity }],
      standard: { catalogRef: { catalogId: 'CNEB-PRIMARIA', entityType: 'standard' }, officialDescription: standard.texto },
      performances: performanceResult.registros.length ? [{
        catalogRef: { catalogId: 'CNEB-PRIMARIA', entityType: 'performance', sourceLocator: { areaId: area.id, competencyId: String(competency.id), grade, pdfPage: performanceResult.registros[0].pdfPage } },
        officialDescription: performanceResult.registros[0].texto,
        contextualizedDescription: 'Descripción contextualizada para el grupo de estudiantes.'
      }] : [],
    }],
  },
};

const validResult = validatePcaCurricular(sample);
assert.equal(validResult.valid, true, JSON.stringify(validResult.errors, null, 2));

sample.content.learningPurposes[0].capacities[0].officialName = 'Capacidad inventada';
const invalidCapacity = validatePcaCurricular(sample);
assert.equal(invalidCapacity.errors.some((item: any) => item.code === 'PCA-CURR-020'), true, 'Debe rechazar capacidad ajena al catálogo');

sample.content.learningPurposes[0].capacities[0].officialName = capacity;
if (sample.content.learningPurposes[0].performances.length) {
  sample.content.learningPurposes[0].performances[0].officialDescription = 'Desempeño inventado que no está en el catálogo';
  const invalidPerformance = validatePcaCurricular(sample);
  assert.equal(invalidPerformance.errors.some((item: any) => item.code === 'PCA-CURR-040'), true, 'Debe rechazar desempeño no encontrado en el segmento del grado');
  sample.content.learningPurposes[0].performances[0].officialDescription = performanceResult.registros[0].texto;
}
sample.content.identification.academic.area = 'Comunicación';
const invalidCompetency = validatePcaCurricular(sample);
assert.equal(invalidCompetency.errors.some((item: any) => item.code === 'PCA-CURR-010'), true, 'Debe rechazar competencia que no pertenece al área');

console.log('OK: validación curricular smoke tests superados.');
console.log(`Catálogo utilizado: ${validResult.catalog.catalogId} / ${validResult.catalog.version}`);
console.log(`Desempeños recuperados para ${grade}: ${performanceResult.registros.length} (${performanceResult.estado})`);
