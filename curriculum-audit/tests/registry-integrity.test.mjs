import fs from 'node:fs';
import assert from 'node:assert/strict';
const p=new URL('../audit/source-section-registry.v2.json',import.meta.url);
const r=JSON.parse(fs.readFileSync(p,'utf8'));
assert.equal(r.sections.length,17);
assert.equal(new Set(r.sections.map(x=>x.sectionId)).size,17);
assert.equal(r.counts.expectedTotalCompetencies,21);
assert.ok(r.sections.every(x=>x.curriculumVerification==='not-verified'));
console.log('OK: 17 segmentos documentales únicos; no se confunden con 21 competencias.');
