import assert from 'node:assert/strict';
import catalog from '../catalog.json';
import metadata from '../metadata.json';
import { getInicialCatalog } from '../catalog.adapter.ts';

const c1 = getInicialCatalog('I');
const c2 = getInicialCatalog('II');
assert.equal(metadata.catalogId, 'CNEB-INICIAL');
assert.equal(c1.competencies.length, 7);
assert.equal(c2.competencies.length, 12);
assert.equal(catalog.competencies.length, 19);
assert.equal(catalog.transversalCompetencies.length, 2);
assert.equal(c1.areas.length, 4);
assert.equal(c2.areas.length, 6);
for (const item of [...catalog.competencies, ...catalog.transversalCompetencies]) {
  assert.ok(item.id && item.name && item.sourceRef.printedPage > 0, `Registro incompleto: ${item.id}`);
  assert.ok(item.cycle === 'I' || item.cycle === 'II');
  assert.ok(Array.isArray(item.capacities));
}
assert.ok(catalog.competencies.every((item) => !item.isTransversal && item.areaId));
assert.ok(catalog.transversalCompetencies.every((item) => item.isTransversal && item.areaId === null));
assert.equal(c1.isReady, false, 'No declarar listo un catálogo con estándares y desempeños pendientes');
console.log('OK: integridad estructural: 7 + 12 competencias de área y 2 transversales separadas.');
