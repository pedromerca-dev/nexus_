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

// source-map actualizado al PDF digital Documento de trabajo (217 pp.): pp. 213–217 para GESTIONA_APRENDIZAJE_AUTONOMA
const sourceMap = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), 'src/lib/catalogs/secundaria/audit/source-map.json'), 'utf8')
);
const autonoma = sourceMap.transversals.find((t: { id: string }) => t.id === 'GESTIONA_APRENDIZAJE_AUTONOMA');
assert.deepEqual(autonoma.pdfPages, [213, 217]);
assert.equal(sourceMap.physicalPageCount, 217);

// Verificación de completitud real: 31/31 competencias (29 del Documento de trabajo + 2 de Educación Religiosa desde R.M. N.° 649-2016-MINEDU)
const allComps = [...vi.competencies, ...vi.transversalCompetencies];
const withCaps = allComps.filter((c) => c.capacities.length > 0);
const withBothStd = allComps.filter((c) => c.standardsByCycle.VI?.description && c.standardsByCycle.VII?.description);
const withAllGrades = allComps.filter((c) =>
  ['1', '2', '3', '4', '5'].every((g) => (c.performancesByGrade[g] || []).length > 0)
);
assert.equal(withCaps.length, 31);
assert.equal(withBothStd.length, 31);
assert.equal(withAllGrades.length, 31);

// TIC debe conservar sus 4 capacidades oficiales (p. 205), no las de Indaga (CyT)
const tic = transversals.find((t) => t.id === 'SE_DESENVUELVE_ENTORNOS_VIRTUALES_TIC');
assert.ok(tic);
assert.equal(tic.capacities.length, 4);
assert.ok(tic.capacities.every((cap) => !/indagaci[oó]n/i.test(cap.name)));

// Totales exactos auditados (106 + 4 = 110 capacidades; 724 + 45 = 769 desempeños)
const totalCapacities = allComps.reduce((sum, c) => sum + c.capacities.length, 0);
const totalPerformances = allComps.reduce(
  (sum, c) => sum + ['1', '2', '3', '4', '5'].reduce((gs, g) => gs + (c.performancesByGrade[g] || []).length, 0),
  0
);
assert.equal(totalCapacities, 110);
assert.equal(totalPerformances, 769);

// Educación Religiosa completada visualmente desde R.M. N.° 649-2016-MINEDU (pp. 202–213, sección 6.11 ONDEC)
const relComps = getSecundariaCompetenciesByArea('educacion-religiosa');
assert.equal(relComps.length, 2);
for (const rc of relComps) {
  assert.equal(rc.capacities.length, 2);
  assert.ok(rc.standardsByCycle.VI?.description);
  assert.ok(rc.standardsByCycle.VII?.description);
  assert.match(rc.sourceRef.document, /649-2016-MINEDU/);
  assert.match(rc.sourceRef.document, /programa-curricular-educacion-secundaria_3f4443dd\.pdf/);
  const expectedPerGrade = rc.id === 'CONSTRUYE_IDENTIDAD_PERSONA_HUMANA' ? 5 : 4;
  for (const g of ['1', '2', '3', '4', '5']) {
    const perfs = rc.performancesByGrade[g] || [];
    assert.equal(perfs.length, expectedPerGrade);
    for (const p of perfs) {
      assert.ok(p.sourceRef);
      assert.match(p.sourceRef.document, /649-2016-MINEDU/);
      const pdfPage = p.pdfPage;
      assert.ok(pdfPage !== undefined);
      assert.ok(pdfPage >= 206 && pdfPage <= 213);
      assert.equal(pdfPage, p.printedPage);
    }
  }
  const relCheck = validateSecundariaSelection({
    cycle: 'VI',
    areaIdOrName: 'educacion-religiosa',
    grade: 1,
    competencies: [{ competencyId: rc.id }],
  });
  assert.equal(relCheck.valid, true);
  assert.equal(relCheck.warnings.some((w) => /pendiente|ONDEC/i.test(w)), false);
}
const relSourceEntry = sourceMap.areas.find((a: { areaId: string }) => a.areaId === 'educacion-religiosa');
assert.deepEqual(relSourceEntry.pdfPages, [202, 213]);
assert.deepEqual(relSourceEntry.printedPages, [202, 213]);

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
