import assert from 'node:assert/strict';
import { adaptPcaV1ToV2 } from '../../migration/v1-to-v2/pca-v1-to-v2.adapter.ts';
import { getCurriculumArea, getCompetencyCapacities, getCompetencyStandards, getCompetencyPerformances } from '../../curriculum/catalog/catalog.adapter.ts';

const area = getCurriculumArea('personal_social');
assert.ok(area, 'Debe existir Personal Social en el catálogo');
const grade = '5.º';
// Seleccionar una competencia que realmente tenga capacidades, estándar y desempeño
// individualizado en el catálogo vigente. No asumir que la primera competencia
// del área dispone de un segmento de desempeño para este grado.
const fixture = area.competencias.map((item) => ({
  competency: item,
  capacities: getCompetencyCapacities(item),
  standard: getCompetencyStandards(item, grade)[0],
  performance: getCompetencyPerformances(item, grade)?.registros?.[0],
})).find((item) => item.capacities.length > 0 && Boolean(item.standard) && Boolean(item.performance));
if (!fixture) throw new Error('La fixture requiere al menos una competencia con capacidades, estándar y desempeño recuperables para 5.º.');
const { competency, capacities, standard, performance } = fixture;

const legacy: any = {
  id: 'legacy-pca-smoke', fechaGeneracion: '2026-12-02T10:00:00.000Z', tipoDocumento: 'PCA',
  codigoNormativo: 'R.M. N.° 649-2016-MINEDU',
  datosInformativos: { dre: 'DRE La Libertad', ugel: 'UGEL Trujillo', institucionEducativa: 'I.E. de prueba', nivel: 'Educación Primaria', ciclo: 'V', gradoYSeccion: '5.° A', areaCurricular: 'Personal Social', periodoLectivo: '2026', duracionEstimada: '36 semanas', docenteResponsable: 'Docente', directorIE: 'Director' },
  descripcionGeneralYCaracterizacion: 'Caracterización de prueba.',
  situacionSignificativa: { contextoReal: 'Contexto de prueba.', retoPedagogico: 'Reto de prueba.', productoIntegrador: 'Producto anual.' },
  propositosAprendizaje: [{ competencia: competency.nombre, capacidades: [capacities[0]], estandarCiclo: standard!.texto, desempenosPrecisados: [performance!.texto], criteriosEvaluacion: ['Criterio de prueba'], evidenciaAprendizaje: 'Portafolio', instrumentoEvaluacion: 'Lista de cotejo' }],
  competenciasTransversales: [], enfoquesTransversales: [],
  secuenciaDidactica: Array.from({ length: 8 }, (_, i) => ({ numero: `Unidad ${i + 1}`, titulo: `Unidad ${i + 1}`, duracion: '4 semanas', faseOMomento: 'Bimestre', proposito: 'Propósito de prueba', actividadesEstrategicas: ['Actividad'], recursosEducativos: ['Recurso'], productoOEvidencia: 'Producto', sesionesSugeridas: [{ numero: 'Sesión 1', titulo: 'Sesión de prueba', proposito: 'Propósito de sesión', duracion: '90 minutos' }] })),
  orientacionesEvaluacion: [{ tipoEvaluacion: 'Diagnóstica', orientacionPedagogica: 'Diagnóstico', tecnicasEInstrumentos: 'Observación' }, { tipoEvaluacion: 'Formativa', orientacionPedagogica: 'Retroalimentación', tecnicasEInstrumentos: 'Lista de cotejo' }, { tipoEvaluacion: 'Sumativa', orientacionPedagogica: 'Valoración', tecnicasEInstrumentos: 'Rúbrica' }],
  materialesYBibliografia: { paraElDocente: ['Guía docente'], paraElEstudiante: ['Texto escolar'] },
};
const before = JSON.stringify(legacy);
const result = adaptPcaV1ToV2(legacy);
assert.equal(JSON.stringify(legacy), before, 'El adaptador no debe mutar el documento V1');
assert.equal(result.document.metadata.documentType, 'PCA');
assert.equal(result.document.metadata.schemaVersion, '2.0.0');
assert.equal(result.document.content.learningPurposes.length, 1);
assert.equal(result.document.content.annualOrganization.length, 8);
assert.equal(result.document.content.learningPurposes[0]!.competency.officialName, competency.nombre);
assert.equal(result.document.content.learningPurposes[0]!.performances[0]?.officialDescription, performance!.texto);
assert.ok(result.report.pendingFields.includes('content.identification.calendar.weeklyHours/terms'));
assert.equal(result.report.readyForV2, false, 'La migración no debe certificarse si hay datos obligatorios no disponibles');
assert.ok(result.report.pendingFields.length > 0, 'La migración debe informar los campos que no pueden recuperarse desde V1');
assert.ok(result.report.issues.some((issue) => issue.code === 'PCA-MIG-002' || issue.code === 'PCA-MIG-003'), 'Debe explicar por qué el candidato no puede certificarse');
console.log('OK: adaptador PCA V1 → V2 smoke tests superados.');
console.log(`Campos convertidos: ${result.report.convertedFields.length}; pendientes: ${result.report.pendingFields.length}; errores de validación: ${result.report.validation.errors.length}.`);
