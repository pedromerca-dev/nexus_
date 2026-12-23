import assert from 'node:assert/strict';
import catalog from '../catalog.json' with { type: 'json' };
import sourceMap from '../audit/source-map.json' with { type: 'json' };
import extraction from '../audit/extraction-status.json' with { type: 'json' };
for (const item of catalog.competencies) {
  assert.equal(item.sourceRef.document, 'Programa Curricular de Educación Inicial — MINEDU, 2017');
  assert.ok(item.sourceRef.printedPage >= 70 && item.sourceRef.printedPage <= 209);
}
assert.equal(sourceMap.competencyLocators.length, catalog.competencies.length);
assert.equal(extraction.overallStatus, 'incomplete-not-production-verified');
assert.ok(extraction.releaseGate.length >= 4);
console.log('OK: trazabilidad de fuente y bloqueo de publicación prematura.');
