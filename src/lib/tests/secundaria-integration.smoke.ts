import assert from 'node:assert/strict';
import { validateSecundariaPlanningPayload } from '../contracts/secundaria/secundaria-planning.validator.ts';
import {
  buildSecundariaPrompt,
  construirContingenciaSecundaria,
} from '../prompts/secundaria.prompt.ts';
import {
  construirMetadatosPropiedadesPDF,
  generarNombreArchivoPorDefectoPDF,
} from '../pdf-generator.ts';
import {
  exportarProyectoComoJson,
  importarProyectoDesdeJson,
} from '../workspace-storage.ts';
import {
  normalizarResultadoSecundaria,
  validarDocumentoSecundaria,
} from '../../app/api/generar-documento/route.ts';

// 1. Validación estricta: rechazar ciclo incompatible y referencias a Primaria
const invalidCycle = validateSecundariaPlanningPayload({
  tipoDocumento: 'UNIDAD',
  nivel: 'Secundaria',
  ciclo: 'Ciclo VII',
  grado: '1.° de Secundaria',
  area: 'Matemática',
  periodo: '2026',
  contexto: 'Contexto escolar de aula secundaria en zona urbana.',
  necesidadesAprendizaje: 'Necesidades diagnósticas en resolución de problemas.',
  seleccionCurricularSecundaria: {
    catalogId: 'CNEB-SECUNDARIA',
    competencies: [{ competencyId: 'RESUELVE_PROBLEMAS_CANTIDAD' }],
  },
});
assert.equal(invalidCycle.valido, false, 'Debe rechazar 1.° con Ciclo VII');

const invalidPrimariaRef = validateSecundariaPlanningPayload({
  tipoDocumento: 'SESION',
  nivel: 'Secundaria',
  ciclo: 'Ciclo VI',
  grado: '2.° de Secundaria',
  area: 'Comunicación',
  periodo: '2026',
  contexto: 'Contexto de CNEB-PRIMARIA infiltrado indebidamente.',
  necesidadesAprendizaje: 'Necesidades de lectura crítica en estudiantes de segundo.',
  seleccionCurricularSecundaria: {
    catalogId: 'CNEB-SECUNDARIA',
    competencies: [{ competencyId: 'LEE_DIVERSOS_TEXTOS' }],
  },
});
assert.equal(invalidPrimariaRef.valido, false, 'Debe rechazar referencias a CNEB-PRIMARIA');

// 2. Payload válido: PCA -> Unidad -> Sesión en DPCC 2.° (Ciclo VI) y Matemática 4.° (Ciclo VII)
const pcaVal = validateSecundariaPlanningPayload({
  tipoDocumento: 'PCA',
  nivel: 'Secundaria',
  ciclo: 'Ciclo VI',
  grado: '2.° de Secundaria',
  area: 'Desarrollo Personal, Ciudadanía y Cívica',
  periodo: 'Año Lectivo 2026',
  institucion: 'I.E. José María Arguedas',
  dre: 'DRE Lima Metropolitana',
  ugel: 'UGEL 04',
  docente: 'Prof. Carlos Quispe',
  director: 'Lic. Elena Paredes',
  contexto: 'Estudiantes de segundo de secundaria en entorno urbano con diversidad cultural.',
  necesidadesAprendizaje: 'Fortalecer autorregulación emocional y argumentación ética en dilemas cotidianos.',
  seleccionCurricularSecundaria: {
    catalogId: 'CNEB-SECUNDARIA',
    competencies: [
      {
        competencyId: 'CONSTRUYE_SU_IDENTIDAD',
        capacities: ['Se valora a sí mismo', 'Autorregula sus emociones'],
      },
    ],
    transversalCompetencyIds: ['GESTIONA_APRENDIZAJE_AUTONOMA'],
  },
});
assert.equal(pcaVal.valido, true, pcaVal.errores.join(' | '));
const pcaPrompt = buildSecundariaPrompt(pcaVal.datos!);
assert.match(pcaPrompt.prompt, /CNEB-SECUNDARIA/);
assert.match(pcaPrompt.prompt, /Ciclo VI/);
const pcaDoc = construirContingenciaSecundaria(pcaVal.datos!);
assert.equal(validarDocumentoSecundaria(pcaDoc).valido, true);
assert.equal(pcaDoc.datosInformativos.ciclo, 'Ciclo VI');
assert.match(pcaDoc.codigoNormativo, /R\.M\. N\.° 649-2016-MINEDU/);
assert.equal(pcaDoc.propositosAprendizaje[0].capacidades.length, 2);
assert.ok(pcaDoc.propositosAprendizaje[0].estandarCiclo.length > 50);

// 3. Unidad derivada de PCA (Ciclo VI) y Sesión derivada de Unidad
const unidadVal = validateSecundariaPlanningPayload({
  ...pcaVal.datos!,
  tipoDocumento: 'UNIDAD',
  unidadNumero: 1,
  parentDocumentoId: pcaDoc.id,
  pcaOrigenId: pcaDoc.id,
});
assert.equal(unidadVal.valido, true);
const unidadDoc = construirContingenciaSecundaria(unidadVal.datos!);
assert.equal(unidadDoc.parentDocumentoId, pcaDoc.id);
assert.equal(unidadDoc.pcaOrigenId, pcaDoc.id);
assert.equal(validarDocumentoSecundaria(unidadDoc).valido, true);

const sesionVal = validateSecundariaPlanningPayload({
  ...unidadVal.datos!,
  tipoDocumento: 'SESION',
  unidadNumero: 1,
  sesionNumero: 1,
  parentDocumentoId: unidadDoc.id,
  pcaOrigenId: pcaDoc.id,
});
assert.equal(sesionVal.valido, true);
const sesionDoc = construirContingenciaSecundaria(sesionVal.datos!);
assert.equal(sesionDoc.parentDocumentoId, unidadDoc.id);
assert.equal(sesionDoc.pcaOrigenId, pcaDoc.id);
assert.equal(validarDocumentoSecundaria(sesionDoc).valido, true);

// 4. Ciclo VII (4.° Matemática) independiente sin documento previo
const matVal = validateSecundariaPlanningPayload({
  tipoDocumento: 'UNIDAD',
  nivel: 'Secundaria',
  ciclo: 'Ciclo VII',
  grado: '4.° de Secundaria',
  area: 'Matemática',
  periodo: 'Bimestre II 2026',
  institucion: 'I.E. Santa Rosa',
  dre: 'DRE Cusco',
  ugel: 'UGEL Cusco',
  docente: 'Prof. Ana Torres',
  director: 'Mg. Luis Mendoza',
  contexto: 'Comunidad escolar con interés en proyectos de estadística y sostenibilidad local.',
  necesidadesAprendizaje: 'Reforzar modelación algebraica e interpretación crítica de gráficos estadísticos.',
  seleccionCurricularSecundaria: {
    catalogId: 'CNEB-SECUNDARIA',
    competencies: [{ competencyId: 'RESUELVE_PROBLEMAS_CANTIDAD' }],
  },
});
assert.equal(matVal.valido, true);
const matDoc = construirContingenciaSecundaria(matVal.datos!);
assert.equal(matDoc.datosInformativos.ciclo, 'Ciclo VII');
assert.equal(matDoc.datosInformativos.gradoYSeccion, '4.° de Secundaria');
assert.equal(matDoc.parentDocumentoId, undefined);
assert.ok(matDoc.propositosAprendizaje[0].estandarCiclo.length > 200);
assert.equal(matDoc.propositosAprendizaje[0].estandarCiclo.includes('pendiente de carga documental'), false);
assert.ok(matDoc.propositosAprendizaje[0].desempenosPrecisados.length >= 4);
assert.equal(validarDocumentoSecundaria(matDoc).valido, true);

// 5. Metadatos y nombres de archivo PDF para Secundaria
const pdfName = generarNombreArchivoPorDefectoPDF(matDoc);
assert.equal(pdfName, 'Unidad_4to_Secundaria_Matematica_2026.pdf');
const pdfMeta = construirMetadatosPropiedadesPDF(matDoc);
assert.match(pdfMeta.normativaReferencia, /649-2016/);

// 6. Persistencia JSON round-trip (preserva seleccionCurricularSecundaria, parentDocumentoId, pcaOrigenId y ciclo)
const proyectoSec = {
  id: 'proj-sec-test-1',
  tituloSidebar: 'PCA Secundaria — DPCC (2.°)',
  fechaActualizacion: new Date().toISOString(),
  parametrosBase: {
    tipoDocumento: 'PCA' as const,
    nivel: 'Secundaria' as const,
    grado: '2.° de Secundaria',
    area: 'Desarrollo Personal, Ciudadanía y Cívica',
    periodo: 'Año Lectivo 2026',
    diagnostico: pcaVal.datos!.necesidadesAprendizaje,
    contexto: pcaVal.datos!.contexto,
    institucion: pcaVal.datos!.institucion,
    dre: pcaVal.datos!.dre,
    ugel: pcaVal.datos!.ugel,
    docente: pcaVal.datos!.docente,
    director: pcaVal.datos!.director,
  },
  mensajes: [
    { id: 'm1', rol: 'assistant' as const, contenidoTexto: 'PCA', fecha: 'Hoy', documento: pcaDoc },
    { id: 'm2', rol: 'assistant' as const, contenidoTexto: 'U1', fecha: 'Hoy', documento: unidadDoc },
    { id: 'm3', rol: 'assistant' as const, contenidoTexto: 'S1', fecha: 'Hoy', documento: sesionDoc },
  ],
  ultimoDocumento: sesionDoc,
};
const backup = exportarProyectoComoJson(proyectoSec, 'ws-sec-smoke');
const imported = importarProyectoDesdeJson(backup.contenidoJson);
if (!imported.valido) throw new Error(imported.error);
const restoredSesion = imported.proyecto.mensajes[2].documento!;
assert.equal(restoredSesion.nivelEducativo, 'Secundaria');
assert.equal(restoredSesion.datosInformativos.ciclo, 'Ciclo VI');
assert.equal(restoredSesion.seleccionCurricularSecundaria?.catalogId, 'CNEB-SECUNDARIA');
assert.equal(restoredSesion.parentDocumentoId, unidadDoc.id);
assert.equal(restoredSesion.pcaOrigenId, pcaDoc.id);

// 7. Educación Religiosa (R.M. N.° 649-2016-MINEDU, sección 6.11 ONDEC pp. 202–213): datos oficiales completos sin advertencias pendientes
const relVal = validateSecundariaPlanningPayload({
  tipoDocumento: 'UNIDAD',
  nivel: 'Secundaria',
  ciclo: 'Ciclo VI',
  grado: '1.° de Secundaria',
  area: 'Educación Religiosa',
  periodo: 'Bimestre I 2026',
  contexto: 'Comunidad educativa secundaria con respeto a la libertad religiosa.',
  necesidadesAprendizaje: 'Promover reflexión ética y diálogo respetuoso desde valores.',
  seleccionCurricularSecundaria: {
    catalogId: 'CNEB-SECUNDARIA',
    competencies: [
      { competencyId: 'CONSTRUYE_IDENTIDAD_PERSONA_HUMANA' },
      { competencyId: 'ASUME_EXPERIENCIA_ENCUENTRO_DIOS' },
    ],
  },
});
assert.equal(relVal.valido, true, relVal.errores.join(' | '));
assert.equal(relVal.advertencias.some((w) => /pendiente|ONDEC/i.test(w)), false);
assert.equal(relVal.datos!.seleccionCurricularSecundaria.competencies[0].sourceAbsenceNote, undefined);
const relDoc = construirContingenciaSecundaria(relVal.datos!);
assert.equal(validarDocumentoSecundaria(relDoc).valido, true);
assert.equal(relDoc.propositosAprendizaje[0].capacidades.length, 2);
assert.equal(relDoc.propositosAprendizaje[1].capacidades.length, 2);
assert.ok(relDoc.propositosAprendizaje[0].estandarCiclo.includes('Plan de Salvación'));
assert.ok(relDoc.propositosAprendizaje[1].estandarCiclo.includes('mensaje bíblico'));
assert.equal(relDoc.propositosAprendizaje[0].desempenosPrecisados.length, 5);
assert.equal(relDoc.propositosAprendizaje[1].desempenosPrecisados.length, 4);

// 7b. Educación Religiosa Ciclo VII (5.° grado): verificar inclusión del 5.º desempeño (impreso sin viñeta en p. 208)
const relViiVal = validateSecundariaPlanningPayload({
  tipoDocumento: 'SESION',
  nivel: 'Secundaria',
  ciclo: 'Ciclo VII',
  grado: '5.° de Secundaria',
  area: 'Educación Religiosa',
  periodo: 'Bimestre IV 2026',
  contexto: 'Estudiantes de quinto de secundaria reflexionan sobre problemas locales y globales.',
  necesidadesAprendizaje: 'Consolidar discernimiento ético y diálogo entre fe, cultura y ciencia.',
  seleccionCurricularSecundaria: {
    catalogId: 'CNEB-SECUNDARIA',
    competencies: [{ competencyId: 'CONSTRUYE_IDENTIDAD_PERSONA_HUMANA' }],
  },
});
assert.equal(relViiVal.valido, true);
const relViiDoc = construirContingenciaSecundaria(relViiVal.datos!);
assert.equal(relViiDoc.propositosAprendizaje[0].desempenosPrecisados.length, 5);
assert.ok(relViiDoc.propositosAprendizaje[0].estandarCiclo.includes('diálogo crítico con la cultura'));

// 8. Guardia anti-invención del LLM para cualquier competencia futura sin fuente oficial completa
const syntheticIncompleteInput = {
  ...relVal.datos!,
  seleccionCurricularSecundaria: {
    ...relVal.datos!.seleccionCurricularSecundaria,
    competencies: [
      {
        ...relVal.datos!.seleccionCurricularSecundaria.competencies[0],
        capacities: [],
        standardText: null,
        performances: [],
        sourceAbsenceNote: 'Fuente oficial pendiente de carga documental (simulación de prueba).',
      },
    ],
  },
};
const syntheticBase = construirContingenciaSecundaria(syntheticIncompleteInput);
const syntheticNormalized = normalizarResultadoSecundaria(
  {
    tituloDocumento: 'Prueba de guardia anti-invención',
    propositosAprendizaje: [
      {
        competencia: 'Competencia sin fuente',
        capacidades: ['Capacidad inventada por LLM'],
        estandarCiclo: 'Estándar inventado por LLM.',
        desempenosPrecisados: ['Desempeño inventado por LLM.'],
      },
    ],
  },
  syntheticIncompleteInput,
  syntheticBase
);
assert.equal(syntheticNormalized.propositosAprendizaje[0].capacidades[0], syntheticBase.propositosAprendizaje[0].capacidades[0]);
assert.equal(syntheticNormalized.propositosAprendizaje[0].estandarCiclo, syntheticBase.propositosAprendizaje[0].estandarCiclo);
assert.equal(syntheticNormalized.propositosAprendizaje[0].desempenosPrecisados[0], syntheticBase.propositosAprendizaje[0].desempenosPrecisados[0]);
assert.match(syntheticNormalized.propositosAprendizaje[0].estandarCiclo, /pendiente de carga documental/i);

console.log('SECUNDARIA INTEGRATION SMOKE: OK — validator, prompts, PCA→Unidad→Sesión, Educación Religiosa (R.M. 649 pp. 202–213), anti-hallucination guard, PDF metadata, and round-trip persistence.');

