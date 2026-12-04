/**
 * Smoke test: selección explícita de competencias/capacidades/desempeños en el prompt PCA.
 * Ejecutar: npx tsx src/lib/tests/curriculum/curriculum-selection-prompt.smoke.ts
 */
import assert from 'node:assert/strict';
import {
  obtenerAreaCurricular,
  obtenerCapacidades,
  obtenerDesempenosPorGrado,
  obtenerMetadataCatalogo,
} from '../../cneb-catalog.ts';
import { buildMasterPedagogicalPrompt } from '../../prompts.ts';

const area = obtenerAreaCurricular('Comunicación');
assert.ok(area, 'Debe existir el área Comunicación en el catálogo oficial');
assert.ok(area.competencias.length >= 2, 'La prueba requiere al menos dos competencias');

const seleccionada = area.competencias[0];
const noSeleccionada = area.competencias[1];
const capacidades = obtenerCapacidades(seleccionada);
assert.ok(capacidades.length >= 2, 'La prueba requiere varias capacidades');
const desempenos = obtenerDesempenosPorGrado(seleccionada, '5.º');
const version = String(obtenerMetadataCatalogo().version ?? 'unknown');

const seleccionCurricular = {
  catalogId: 'CNEB-PRIMARIA' as const,
  catalogVersion: version,
  areaId: area.id,
  areaName: area.nombre,
  grade: '5.º',
  competencies: [{
    catalogId: 'CNEB-PRIMARIA' as const,
    catalogVersion: version,
    areaId: area.id,
    competencyId: String(seleccionada.id),
    competencyName: seleccionada.nombre,
    grade: '5.º',
    capacities: [capacidades[0]],
    performances: (desempenos?.registros ?? []).slice(0, 1).map((registro) => ({
      text: registro.texto,
      pdfPage: registro.pdfPage,
      sharedBySource: registro.compartidoPorFuente,
    })),
  }],
};

const prompt = buildMasterPedagogicalPrompt({
  tipoDocumento: 'PCA',
  nivel: 'Primaria',
  grado: '5.° de Primaria',
  area: area.nombre,
  periodo: 'Año lectivo 2026',
  diagnostico: 'Diagnóstico de prueba.',
  contexto: 'Contexto de prueba.',
  seleccionCurricular,
});

const bloqueCompleto = prompt.split('--- SELECCIÓN CURRICULAR EXPLÍCITA DEL DOCENTE (FUENTE DE VERDAD PARA PCA Y DOCUMENTOS HEREDADOS) ---')[1] ?? '';
const bloque = bloqueCompleto.split('\n\nREGLAS OBLIGATORIAS:')[0] ?? '';
assert.ok(bloque.includes(seleccionada.nombre), 'El prompt debe incluir la competencia seleccionada');
assert.ok(!bloque.includes(noSeleccionada.nombre), 'El bloque de selección no debe incluir competencias no seleccionadas');
assert.ok(bloque.includes(capacidades[0]), 'El prompt debe incluir la capacidad seleccionada');
assert.ok(!bloque.includes(capacidades[1]), 'El bloque de selección no debe incluir capacidades no seleccionadas');
if ((desempenos?.registros.length ?? 0) > 1) {
  assert.ok(!bloque.includes(desempenos!.registros[1].texto), 'El bloque de selección no debe incluir desempeños no seleccionados');
}

assert.throws(() => buildMasterPedagogicalPrompt({
  tipoDocumento: 'PCA', nivel: 'Primaria', grado: '5.° de Primaria', area: area.nombre,
  periodo: '2026', diagnostico: '', contexto: '',
  seleccionCurricular: {
    ...seleccionCurricular,
    competencies: [{ ...seleccionCurricular.competencies[0], capacities: ['Capacidad inventada'] }],
  },
}), /no coincide con el catálogo oficial/);

if ((desempenos?.registros.length ?? 0) > 0) {
  assert.throws(() => buildMasterPedagogicalPrompt({
    tipoDocumento: 'PCA', nivel: 'Primaria', grado: '5.° de Primaria', area: area.nombre,
    periodo: '2026', diagnostico: '', contexto: '',
    seleccionCurricular: {
      ...seleccionCurricular,
      competencies: [{ ...seleccionCurricular.competencies[0], performances: [{
        text: 'Desempeño inventado', pdfPage: 1, sharedBySource: false,
      }] }],
    },
  }), /no corresponde al segmento oficial/);
}

console.log('OK: selección curricular CNEB y prompt PCA smoke tests superados.');
console.log(`Catálogo: CNEB-PRIMARIA / ${version}`);
console.log(`Competencia probada: ${seleccionada.nombre}`);
console.log(`Desempeños de fuente disponibles para 5.º: ${desempenos?.registros.length ?? 0}`);
