import assert from 'node:assert/strict';
import catalog from '../catalog.json';
import metadata from '../metadata.json';
import { getInicialCatalog } from '../catalog.adapter.ts';

const c1 = getInicialCatalog('I');
const c2 = getInicialCatalog('II');
assert.equal(metadata.catalogId, 'CNEB-INICIAL');
assert.equal(c1.competencies.filter((x) => !x.isTransversal).length, 7);
assert.equal(c2.competencies.filter((x) => !x.isTransversal).length, 12);
assert.equal(catalog.transversalCompetencies.length, 2);
assert.equal(c1.areas.length, 4);
assert.equal(c2.areas.length, 6);
for (const item of catalog.competencies) {
  assert.ok(item.id && item.name && item.sourceRef.printedPage > 0, `Registro incompleto: ${item.id}`);
  assert.ok(item.cycle === 'I' || item.cycle === 'II');
  assert.ok(Array.isArray(item.capacities));
}
assert.equal(c1.isReady, false, 'No declarar listo un catálogo con estándares y desempeños pendientes');
console.log('OK: integridad estructural del catálogo CNEB-INICIAL.');
