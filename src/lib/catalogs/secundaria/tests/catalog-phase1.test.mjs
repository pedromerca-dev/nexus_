import fs from 'node:fs';

const catalog = JSON.parse(fs.readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'));
const areas = catalog.areas;
const comps = catalog.competencies;
const trans = catalog.transversalCompetencies;
const ids = [...comps, ...trans].map((x) => x.id);

if (areas.length !== 11) throw new Error(`Expected 11 areas; got ${areas.length}`);
if (comps.length !== 29) throw new Error(`Expected 29 area competencies; got ${comps.length}`);
if (trans.length !== 2) throw new Error(`Expected 2 transversal competencies; got ${trans.length}`);
if (new Set(ids).size !== ids.length) throw new Error('Duplicate competency IDs');
if (catalog.isReady !== false) throw new Error('Documentary isReady must remain false until full PDF audit');
if (catalog.operationalStatus !== 'ready' || catalog.generationEnabled !== true) {
  throw new Error('Operational pipeline must be explicitly enabled');
}
if (!ids.includes('ASUME_EXPERIENCIA_ENCUENTRO_DIOS')) {
  throw new Error('Expected normalized ID ASUME_EXPERIENCIA_ENCUENTRO_DIOS');
}
if (ids.includes('ASUME_EXPERIENCIA_ENCUENTRO_DIos')) {
  throw new Error('Found unnormalized typo ID ASUME_EXPERIENCIA_ENCUENTRO_DIos');
}

console.log('SECUNDARIA CATALOG STRUCTURE: OK — 11 areas, 29 area competencies, 2 transversal; documentary isReady remains false.');
