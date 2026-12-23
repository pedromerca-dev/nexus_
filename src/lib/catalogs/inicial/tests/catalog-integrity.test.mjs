import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('catalog.json', root), 'utf8'));
const metadata = JSON.parse(await readFile(new URL('metadata.json', root), 'utf8'));
const area = catalog.competencies.filter(x => !x.isTransversal);
assert.equal(area.filter(x => x.cycle === 'I').length, 7);
assert.equal(area.filter(x => x.cycle === 'II').length, 12);
assert.equal(catalog.transversalCompetencies.length, 2);
assert.equal(catalog.areas.filter(x => x.cycle === 'I').length, 4);
assert.equal(catalog.areas.filter(x => x.cycle === 'II').length, 6);
assert.notEqual(metadata.status, 'verified');
for (const c of area) {
  assert.ok(c.id && c.name && c.sourceRef?.printedPage > 0);
  assert.ok(Array.isArray(c.capacities));
  if (c.cycle === 'I') assert.deepEqual(c.ageBands, ['9 meses', '18 meses', '24 meses', '36 meses']);
  if (c.cycle === 'II') assert.deepEqual(c.ageBands, ['3 años', '4 años', '5 años']);
  if (!c.standard?.text || !c.performancesByAge?.length) assert.notEqual(c.verificationStatus, 'verified');
}
for (const t of catalog.transversalCompetencies) assert.equal(t.isTransversal, true);
console.log('OK: estructura, ciclos, edades y separación de transversales. El catálogo conserva estado parcial.');
