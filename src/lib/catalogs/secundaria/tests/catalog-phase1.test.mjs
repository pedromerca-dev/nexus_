import fs from 'node:fs';
import path from 'node:path';
const root = new URL('../', import.meta.url);
const catalog = JSON.parse(fs.readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'));
const areas = catalog.areas;
const comps = catalog.competencies;
const trans = catalog.transversalCompetencies;
const ids = [...comps, ...trans].map((x) => x.id);
if (areas.length !== 11) throw new Error(`Expected 11 areas; got ${areas.length}`);
if (comps.length !== 29) throw new Error(`Expected 29 area competencies; got ${comps.length}`);
if (trans.length !== 2) throw new Error(`Expected 2 transversal competencies; got ${trans.length}`);
if (new Set(ids).size !== ids.length) throw new Error('Duplicate competency IDs');
if (catalog.isReady !== false) throw new Error('Catalog must remain disabled');
for (const c of [...comps, ...trans]) {
  if (!Array.isArray(c.capacities) || c.capacities.length !== 0) throw new Error(`${c.id}: extraction phase should not invent capacities`);
  if (Object.values(c.standardsByCycle).some(Boolean)) throw new Error(`${c.id}: standard unexpectedly populated`);
}
console.log('SECUNDARIA PHASE 1: OK — 11 areas, 29 area competencies, 2 transversal; generation remains disabled.');
