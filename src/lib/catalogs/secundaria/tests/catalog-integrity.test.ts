import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildSecundariaContextoCurricular,
  getSecundariaAreas,
  getSecundariaCatalog,
  getSecundariaCatalogStatus,
  getSecundariaCompetenciesByArea,
  getSecundariaCycleForGrade,
  getSecundariaTransversalCompetencies,
  isSecundariaGenerationEnabled,
  normalizeSecundariaGradeLabel,
  normalizeSecundariaGradeNumber,
  SECUNDARIA_GRADES,
  validateSecundariaSelection,
} from '../catalog.adapter.ts';

const status = getSecundariaCatalogStatus();
assert.equal(status.catalogId, 'CNEB-SECUNDARIA');
assert.equal(status.operationalStatus, 'ready');
assert.equal(status.documentaryAuditStatus, 'pending-visual-audit');
assert.equal(status.generationEnabled, true);
assert.equal(status.isReady, false, 'Estado documental estricto debe mantenerse false hasta cotejo completo');
assert.equal(isSecundariaGenerationEnabled(), true);

// 11 áreas, 29 competencias de área, 2 transversales = 31 total
const areas = getSecundariaAreas();
assert.equal(areas.length, 11);
const totalAreaComps = areas.reduce((sum, a) => sum + getSecundariaCompetenciesByArea(a.id).length, 0);
assert.equal(totalAreaComps, 29);
const transversals = getSecundariaTransversalCompetencies();
assert.equal(transversals.length, 2);

// Grados y ciclos VI vs VII estrictos
assert.equal(SECUNDARIA_GRADES.length, 5);
assert.equal(getSecundariaCycleForGrade(1), 'VI');
assert.equal(getSecundariaCycleForGrade(2), 'VI');
assert.equal(getSecundariaCycleForGrade(3), 'VII');
assert.equal(getSecundariaCycleForGrade(4), 'VII');
assert.equal(getSecundariaCycleForGrade(5), 'VII');
assert.equal(normalizeSecundariaGradeNumber('6.° de Primaria'), null);
assert.equal(normalizeSecundariaGradeNumber('4 años de Inicial'), null);
assert.equal(normalizeSecundariaGradeLabel(3), '3.° de Secundaria');

const vi = getSecundariaCatalog('VI');
const vii = getSecundariaCatalog('VII');
assert.deepEqual(vi.grades, [1, 2]);
assert.deepEqual(vii.grades, [3, 4, 5]);
assert.equal(vi.isReady, false);
assert.equal(vii.isReady, false);

// DPCC sincronizado con capacidades y estándares VI/VII
const dpccComps = getSecundariaCompetenciesByArea('desarrollo-personal-ciudadania-y-civica');
assert.equal(dpccComps.length, 2);
assert.equal(dpccComps[0].capacities.length, 4);
assert.equal(dpccComps[1].capacities.length, 5);
assert.ok(dpccComps[0].standardsByCycle.VI?.description);
assert.ok(dpccComps[0].standardsByCycle.VII?.description);
assert.ok(dpccComps[1].standardsByCycle.VI?.description);
assert.ok(dpccComps[1].standardsByCycle.VII?.description);

// source-map actualizado hasta p. 226 para GESTIONA_APRENDIZAJE_AUTONOMA
const sourceMap = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/lib/catalogs/secundaria/audit/source-map.json'), 'utf8')
);
const autonoma = sourceMap.transversals.find((t: { id: string }) => t.id === 'GESTIONA_APRENDIZAJE_AUTONOMA');
assert.deepEqual(autonoma.pdfPages, [220, 226]);

// Validación cruzada de ciclo y área
const badCycle = validateSecundariaSelection({
  cycle: 'VI',
  areaIdOrName: 'matematica',
  grade: 4,
  competencies: [{ competencyId: 'RESUELVE_PROBLEMAS_CANTIDAD' }],
});
assert.equal(badCycle.valid, false);

const badAreaComp = validateSecundariaSelection({
  cycle: 'VI',
  areaIdOrName: 'matematica',
  grade: 1,
  competencies: [{ competencyId: 'CONSTRUYE_SU_IDENTIDAD' }],
});
assert.equal(badAreaComp.valid, false);

const validDpcc = validateSecundariaSelection({
  cycle: 'VI',
  areaIdOrName: 'Desarrollo Personal, Ciudadanía y Cívica',
  grade: 2,
  competencies: [{ competencyId: 'CONSTRUYE_SU_IDENTIDAD', capacities: ['Se valora a sí mismo'] }],
  transversalCompetencyIds: ['SE_DESENVUELVE_ENTORNOS_VIRTUALES_TIC'],
});
assert.equal(validDpcc.valid, true);

const ctx = buildSecundariaContextoCurricular({
  cycle: 'VI',
  areaIdOrName: 'desarrollo-personal-ciudadania-y-civica',
  grade: 2,
  competencies: [{ competencyId: 'CONSTRUYE_SU_IDENTIDAD' }],
  transversalCompetencyIds: ['GESTIONA_APRENDIZAJE_AUTONOMA'],
});
assert.match(ctx.contextText, /CNEB-SECUNDARIA/);
assert.doesNotMatch(ctx.contextText, /CNEB-PRIMARIA|CNEB-INICIAL/i);

console.log('SECUNDARIA CATALOG INTEGRITY: OK', status.counts);
