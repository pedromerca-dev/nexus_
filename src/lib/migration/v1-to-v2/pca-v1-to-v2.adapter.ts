import type { PcaV2Document, CatalogReference, PcaCompetencyPurpose, PcaUnitPlan } from '../../contracts/pca/pca.types.ts';
import {
  CNEB_CATALOG_ID, getCatalogVersion, getCurriculumArea, getCurriculumCompetency,
  getCompetencyCapacities, getCompetencyStandards, getCompetencyPerformances,
  getGradeCycle, canonicalGrade, normalizeCurriculumText,
} from '../../curriculum/catalog/catalog.adapter.ts';
import { validatePcaV2Document } from '../../curriculum/services/pca-v2-validation.service.ts';

type Legacy = Record<string, any>;
export interface MigrationIssue { code: string; path: string; message: string; severity: 'warning' | 'error'; }
export interface PcaV1ToV2Result {
  document: PcaV2Document;
  report: { sourceDocumentId: string; sourceType: string; convertedFields: string[]; pendingFields: string[]; issues: MigrationIssue[]; validation: ReturnType<typeof validatePcaV2Document>; readyForV2: boolean };
}
const text = (v: unknown): string => typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
const arr = (v: unknown): any[] => Array.isArray(v) ? v : [];
const listText = (v: unknown): string[] => arr(v).map(text).filter(Boolean);
const slug = (v: string, fallback: string) => (v || fallback).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
type PcaGrade = '1.°' | '2.°' | '3.°' | '4.°' | '5.°' | '6.°';
const gradeFrom = (v: string): PcaGrade | undefined => { const n = v.match(/[1-6]/)?.[0]; return n ? (`${n}.°` as PcaGrade) : undefined; };
const parseWeeks = (v: string): number | undefined => { const m = v.match(/(\d+)\s* semanas?/i); return m ? Number(m[1]) : undefined; };
const parseMinutes = (v: string): number | undefined => { const m = v.match(/(\d+)\s* minutos?/i); return m ? Number(m[1]) : undefined; };
const ref = (entityType: CatalogReference['entityType'], extra: Partial<CatalogReference> = {}): CatalogReference => ({ catalogId: CNEB_CATALOG_ID, entityType, ...extra });

/**
 * Convierte el documento PCA legado a un candidato V2. No genera contenido curricular nuevo:
 * los datos ausentes se señalan en el reporte y se mantienen como vacíos/sentinelas para que
 * la validación los haga visibles. El documento legado de entrada nunca se modifica.
 */
export function adaptPcaV1ToV2(input: unknown): PcaV1ToV2Result {
  const source: Legacy = input && typeof input === 'object' && !Array.isArray(input) ? input as Legacy : {};
  const convertedFields: string[] = [];
  const pendingFields: string[] = [];
  const issues: MigrationIssue[] = [];
  const mark = (path: string) => convertedFields.push(path);
  const missing = (path: string, message: string) => { pendingFields.push(path); issues.push({ code: 'PCA-MIG-001', path, message, severity: 'warning' }); };
  const info = source.datosInformativos ?? {};
  const grade = gradeFrom(text(info.gradoYSeccion));
  const cycle = grade ? getGradeCycle(canonicalGrade(grade) ?? '') : undefined;
  const areaName = text(info.areaCurricular);
  const area = areaName ? getCurriculumArea(areaName) : undefined;
  const year = text(info.periodoLectivo).match(/20\d{2}/)?.[0];
  const createdAt = text(source.fechaGeneracion) && !Number.isNaN(Date.parse(source.fechaGeneracion)) ? new Date(source.fechaGeneracion).toISOString() : new Date(0).toISOString();
  const purposes: PcaCompetencyPurpose[] = [];

  if (area && grade) {
    for (const [i, legacyPurpose] of arr(source.propositosAprendizaje).entries()) {
      const competencyName = text(legacyPurpose?.competencia);
      const competency = getCurriculumCompetency(area.id, competencyName);
      if (!competency) { missing(`propositosAprendizaje[${i}].competencia`, `La competencia «${competencyName || '(vacía)'}» no se pudo vincular inequívocamente al catálogo.`); continue; }
      const capacitiesOfficial = getCompetencyCapacities(competency);
      const capacities = listText(legacyPurpose.capacidades).flatMap((name) => {
        const official = capacitiesOfficial.find((item) => normalizeCurriculumText(item) === normalizeCurriculumText(name));
        if (!official) { missing(`propositosAprendizaje[${i}].capacidades`, `La capacidad «${name}» no coincide con el catálogo.`); return []; }
        return [{ catalogRef: ref('capacity', { sourceLocator: { areaId: String(area.id), competencyId: String(competency.id) } }), officialName: official }];
      });
      const standards = getCompetencyStandards(competency, canonicalGrade(grade) ?? '1.º');
      const oldStandard = text(legacyPurpose.estandarCiclo);
      const standard = standards.find((item) => normalizeCurriculumText(item.texto) === normalizeCurriculumText(oldStandard)) ?? standards.find((item) => normalizeCurriculumText(oldStandard).includes(normalizeCurriculumText(item.texto)) || normalizeCurriculumText(item.texto).includes(normalizeCurriculumText(oldStandard)));
      if (!standard) missing(`propositosAprendizaje[${i}].estandarCiclo`, 'No se encontró coincidencia verificable del estándar en el catálogo para el grado.');
      const performanceSource = getCompetencyPerformances(competency, canonicalGrade(grade) ?? '1.º');
      const performances = listText(legacyPurpose.desempenosPrecisados).flatMap((legacyText) => {
        const match = (performanceSource?.registros ?? []).find((record) => normalizeCurriculumText(record.texto) === normalizeCurriculumText(legacyText));
        if (!match) { missing(`propositosAprendizaje[${i}].desempenosPrecisados`, 'El desempeño legado no coincide literalmente con un segmento oficial recuperable. Se conserva en el reporte, pero no se certifica como oficial.'); return []; }
        return [{ catalogRef: ref('performance', { sourceLocator: { areaId: String(area.id), competencyId: String(competency.id), grade: canonicalGrade(grade) as any, ...(match.pdfPage ? { pdfPage: match.pdfPage } : {}) } }), officialDescription: String(match.texto), contextualizedDescription: String(match.texto) }];
      });
      if (!capacities.length) missing(`propositosAprendizaje[${i}].capacities`, 'No se pudo mapear ninguna capacidad oficial.');
      if (!performances.length) missing(`propositosAprendizaje[${i}].performances`, 'No se pudo mapear ningún desempeño oficial verificable.');
      purposes.push({
        competency: { catalogRef: ref('competency', { entityId: String(competency.id) }), officialName: String(competency.nombre) },
        capacities,
        standard: { catalogRef: ref('standard', { sourceLocator: { areaId: String(area.id), competencyId: String(competency.id), cycle: cycle as any } }), officialDescription: standard ? String(standard.texto) : '' },
        performances,
        assessmentCriteria: listText(legacyPurpose.criteriosEvaluacion).map((description, j) => ({ criterionId: `legacy-criterion-${i + 1}-${j + 1}`, description })),
        learningEvidence: text(legacyPurpose.evidenciaAprendizaje) ? [{ evidenceId: `legacy-evidence-${i + 1}`, description: text(legacyPurpose.evidenciaAprendizaje) }] : [],
        assessmentInstruments: text(legacyPurpose.instrumentoEvaluacion) ? [{ instrumentId: `legacy-instrument-${i + 1}`, name: text(legacyPurpose.instrumentoEvaluacion) }] : [],
      });
      mark(`propositosAprendizaje[${i}]`);
    }
  } else {
    missing('datosInformativos.areaCurricular/gradoYSeccion', 'No se pudo resolver área y grado en el catálogo; los propósitos no se pueden migrar curricularmente.');
  }

  const units: PcaUnitPlan[] = arr(source.secuenciaDidactica).map((unit, i) => {
    const durationWeeks = parseWeeks(text(unit.duracion));
    const sessions = arr(unit.sesionesSugeridas).map((session, j) => {
      const durationMinutes = parseMinutes(text(session.duracion));
      if (!durationMinutes) missing(`secuenciaDidactica[${i}].sesionesSugeridas[${j}].duracion`, 'No se dispone de una duración numérica verificable para la sesión.');
      return {
      sessionId: `legacy-${slug(text(source.id), 'pca')}-u${i + 1}-s${j + 1}`,
      order: j + 1,
      title: text(session.titulo) || text(session.numero) || `Sesión ${j + 1}`,
      purpose: text(session.proposito),
      durationMinutes: durationMinutes ?? 0,
      };
    });
    if (!durationWeeks) missing(`secuenciaDidactica[${i}].duracion`, 'No se pudo extraer una duración expresada en semanas; no se infiere el calendario.');
    if (!sessions.length) missing(`secuenciaDidactica[${i}].sesionesSugeridas`, 'La unidad no contiene sesiones sugeridas convertibles.');
    return {
      unitId: `legacy-${slug(text(source.id), 'pca')}-unit-${i + 1}`,
      unitNumber: i + 1,
      title: text(unit.titulo) || `Unidad ${i + 1}`,
      term: 0,
      duration: { weeks: durationWeeks ?? 0, startWeek: 0, endWeek: 0 },
      purpose: text(unit.proposito),
      learningChallenge: { context: text(source.situacionSignificativa?.contextoReal), challenge: text(source.situacionSignificativa?.retoPedagogico), integrativeProduct: text(unit.productoOEvidencia) || text(source.situacionSignificativa?.productoIntegrador) },
      learningPurposeRefs: [],
      strategicActivities: listText(unit.actividadesEstrategicas),
      educationalResources: listText(unit.recursosEducativos),
      suggestedSessions: sessions,
    };
  });
  if (units.length !== 8) missing('secuenciaDidactica', `El PCA legado contiene ${units.length} unidades; el diseño vigente espera 8.`);

  const evaluation = arr(source.orientacionesEvaluacion);
  const byType = (type: string) => evaluation.filter((item) => normalizeCurriculumText(text(item.tipoEvaluacion)).includes(normalizeCurriculumText(type))).map((item) => [text(item.orientacionPedagogica), text(item.tecnicasEInstrumentos)].filter(Boolean).join(' — ')).filter(Boolean);
  const teacherResources = listText(source.materialesYBibliografia?.paraElDocente);
  const studentResources = listText(source.materialesYBibliografia?.paraElEstudiante);
  const doc: PcaV2Document = {
    metadata: {
      documentId: text(source.id) || `migrated-pca-${Date.now()}`,
      documentType: 'PCA', schemaVersion: '2.0.0', documentRevision: 1, parentDocument: null,
      curriculumCatalog: { catalogId: CNEB_CATALOG_ID, version: getCatalogVersion() },
      timestamps: { createdAt: createdAt, updatedAt: createdAt },
      generation: { provider: 'unknown', model: 'unknown', promptVersion: 'legacy-v1-to-v2-adapter-1.0.0', status: 'partial' },
    },
    content: {
      identification: {
        institution: { name: text(info.institucionEducativa), regionalDirectorate: text(info.dre), localManagementUnit: text(info.ugel) },
        academic: { level: 'Primaria', grade: grade ?? '1.°', cycle: (cycle ?? 'III') as any, area: area ? String(area.nombre) : areaName, academicYear: Number(year ?? 0), sections: [] },
        staff: { teacher: text(info.docenteResponsable), principal: text(info.directorIE) },
        calendar: { totalWeeks: parseWeeks(text(info.duracionEstimada)) ?? 0, weeklyHours: 0, terms: 0 },
      },
      pedagogicalContext: { generalDescription: text(source.descripcionGeneralYCaracterizacion), studentCharacteristics: [], learningNeeds: [], diagnosticFindings: [] },
      annualLearningChallenge: { context: text(source.situacionSignificativa?.contextoReal), problematicSituation: text(source.situacionSignificativa?.retoPedagogico), guidingQuestion: '', annualProduct: text(source.situacionSignificativa?.productoIntegrador) },
      learningPurposes: purposes,
      transversalCompetencies: [], transversalApproaches: [], annualOrganization: units,
      assessmentStrategy: { diagnostic: byType('diagnóstica'), formative: byType('formativa'), summative: byType('sumativa'), feedbackStrategies: [], decisionMakingGuidelines: [] },
      educationalResources: { teacherResources, studentResources, normativeReferences: text(source.codigoNormativo) ? [text(source.codigoNormativo)] : [], complementaryReferences: [] },
    },
  };
  for (const [path, value] of Object.entries({
    'datosInformativos.institucionEducativa': info.institucionEducativa,
    'datosInformativos.dre': info.dre, 'datosInformativos.ugel': info.ugel,
    'datosInformativos.docenteResponsable': info.docenteResponsable, 'datosInformativos.directorIE': info.directorIE,
    'datosInformativos.periodoLectivo': year, 'descripcionGeneralYCaracterizacion': source.descripcionGeneralYCaracterizacion,
    'situacionSignificativa.contextoReal': source.situacionSignificativa?.contextoReal,
    'situacionSignificativa.retoPedagogico': source.situacionSignificativa?.retoPedagogico,
  })) if (text(value)) mark(path); else missing(path, `El campo ${path} no está disponible en el documento legado.`);
  if (!grade) missing('content.identification.academic.grade', 'No se pudo identificar el grado en el documento legado.');
  if (!year) missing('content.identification.academic.academicYear', 'No se pudo identificar el año lectivo.');
  for (const path of ['identification.academic.sections', 'identification.calendar.weeklyHours/terms', 'pedagogicalContext.studentCharacteristics/learningNeeds/diagnosticFindings', 'annualLearningChallenge.guidingQuestion', 'transversalCompetencies', 'transversalApproaches', 'annualOrganization.term/startWeek/endWeek', 'assessmentStrategy.feedbackStrategies/decisionMakingGuidelines']) missing(`content.${path}`, 'El contrato V1 no contiene información suficiente para migrar este campo sin inferencias.');
  const validation = validatePcaV2Document(doc);
  const uniquePendingFields = [...new Set(pendingFields)];
  const readyForV2 = validation.valid && uniquePendingFields.length === 0;
  if (!validation.valid) issues.push({ code: 'PCA-MIG-002', path: 'document', message: `El candidato V2 aún no supera la validación (${validation.errors.length} errores). Revisar los detalles en report.validation.`, severity: 'error' });
  if (validation.valid && uniquePendingFields.length > 0) issues.push({ code: 'PCA-MIG-003', path: 'report.pendingFields', message: `La validación técnica pasó, pero existen ${uniquePendingFields.length} campos pendientes. La migración no puede certificarse.`, severity: 'error' });
  return { document: doc, report: { sourceDocumentId: text(source.id), sourceType: text(source.tipoDocumento), convertedFields, pendingFields: uniquePendingFields, issues, validation, readyForV2 } };
}
