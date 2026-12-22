import assert from 'node:assert/strict';
import catalog from '../catalog.json';
import sourceMap from '../audit/source-map.json';
import extraction from '../audit/extraction-status.json';
const all = [...catalog.competencies, ...catalog.transversalCompetencies];
assert.equal(all.length, 21);
assert.equal(sourceMap.competencyLocators.length, all.length);
for (const item of all) {
  assert.equal(item.sourceRef.document, 'Programa Curricular de Educación Inicial — MINEDU, 2017');
  assert.ok(item.sourceRef.printedPage >= 70 && item.sourceRef.printedPage <= 209);
  assert.equal(item.sourceRef.pdfPage, item.sourceRef.printedPage + 2);
}
for (const locator of sourceMap.competencyLocators) {
  assert.equal(locator.pdfPage, locator.printedPage + 2);
}
assert.equal(extraction.overallStatus, 'incomplete-not-production-verified');
assert.ok(extraction.releaseGate.length >= 4);
console.log('OK: trazabilidad de 21 competencias y paginación de la edición proporcionada.');
