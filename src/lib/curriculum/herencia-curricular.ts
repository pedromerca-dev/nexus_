/**
 * @file src/lib/curriculum/herencia-curricular.ts
 * @description Utilidades puras para herencia curricular compatible (PCA -> Unidad -> Sesión),
 * validación de selección independiente y saneamiento de avisos técnicos en la interfaz docente.
 *
 * IMPORTANTE:
 * - No modifica catálogos ni estados reales de auditoría (`metadata.json`, `pending-visual-audit`, `isReady`).
 * - No inventa competencias, capacidades, estándares ni desempeños.
 * - Impide heredar información curricular incompatible (distinto nivel, ciclo, área o grado/edad).
 */

import {
  obtenerAreaCurricular,
  obtenerCapacidades,
  obtenerDesempenosPorGrado,
  obtenerMetadataCatalogo,
} from '../cneb-catalog';
import {
  getInicialAreaByIdOrName,
  getInicialCatalog,
  getInicialCatalogRefMeta,
  getInicialPerformanceAbsences,
  getInicialPerformancesByAge,
  normalizeInicialCycleIIAge,
} from '../catalogs/inicial/catalog.adapter';
import type {
  DocumentoCurricularCNEB,
  NivelEducativoCNEB,
  ParametrosPlanificacionCNEB,
  SeleccionCurricularInicialCicloII,
  SeleccionCurricularPrimaria,
} from '../prompts';

export interface ContextoHeredadoConfigurador {
  modo: 'UNIDAD_DESDE_PCA' | 'SESION_DESDE_UNIDAD';
  proyectoId: string;
  unidadNumero: number;
  sesionNumero?: number;
  tituloOrigen: string;
  nivel: NivelEducativoCNEB;
  grado: string;
  area: string;
  periodo: string;
  institucion: string;
  ugel: string;
  docente: string;
  dre: string;
  director: string;
  diagnostico: string;
  contexto: string;
  parentDocumentoId?: string;
  pcaOrigenId?: string;
  seleccionPrimaria?: SeleccionCurricularPrimaria | null;
  seleccionInicial?: SeleccionCurricularInicialCicloII | null;
  detallesPrellenados?: Partial<NonNullable<ParametrosPlanificacionCNEB['detallesDocumento']>>;
}

function normalizarTexto(texto: string | undefined | null): string {
  return String(texto || '')
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function normalizarGradoCanonicoPrimaria(grado: string | undefined | null): string {
  const txt = String(grado || '').trim();
  const match =
    txt.match(/\b([1-6])\s*[.°º]{0,2}\s*(?:gr\.?\s*|grado\s*)?de\s*Primaria\b/i) ||
    txt.match(/^\s*([1-6])\s*[.°º]{0,2}\s*$/);
  return match ? `${match[1]}.º` : '';
}

/**
 * Filtra avisos técnicos de auditoría interna (páginas físicas del PDF, cotejo visual,
 * estado pending-visual-audit) para mostrar al docente únicamente advertencias
 * pedagógicas relevantes sobre datos realmente ausentes o incompletos.
 */
export function sanitizarNotaPedagogica(texto?: string | null): string {
  const limpio = String(texto || '').trim();
  if (!limpio) return '';
  return limpio
    .replace(/\(\s*(?:pp?\.|págs?\.|páginas?)\s*[^)]*\)/gi, '')
    .replace(/en el extracto\s+local\s+[^.,;]+/gi, 'en el catálogo actual')
    .replace(/extraíd[oa]s?\s+de\s+(?:las\s+)?(?:pp?\.|páginas?\s*(?:físicas)?)\s*\d+(?:\s*[–-]\s*\d+)?/gi, '')
    .replace(/fuera del rango de páginas físicas\s*\d+(?:\s*[–-]\s*\d+)?/gi, 'aún no disponibles')
    .replace(/cotejo visual(?:\s+final)?(?:\s+con\s+el\s+PDF\s+original|\s+PDF)?\s*pendiente/gi, '')
    .replace(/inicial-pages-\d+-\d+\.json/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/^[.,;:\s-]+|[.,;:\s-]+$/g, '')
    .trim();
}

export function filtrarAdvertenciasParaDocente(advertencias?: string[] | null): string[] {
  if (!Array.isArray(advertencias)) return [];
  const patronInterno = /pending-visual-audit|cotejo visual|programa-curricular-educacion-inicial|inicial-pages-|pdf\s*p\.\s*\d+|pp?\.\s*70|70[–-]210|211[–-]256/i;
  return advertencias
    .filter((msg) => {
      const txt = String(msg || '').trim();
      if (!txt) return false;
      // Omitir avisos exclusivamente de auditoría general del catálogo
      if (/^Catálogo\s+CNEB-INICIAL\b/i.test(txt) && patronInterno.test(txt)) {
        return false;
      }
      return true;
    })
    .map((msg) => sanitizarNotaPedagogica(msg))
    .filter(Boolean);
}

/**
 * Extrae una alineación curricular compatible para Educación Primaria desde un documento
 * padre (PCA o Unidad) o los parámetros base del proyecto, validando nivel, área y grado.
 * Nunca hereda datos de Inicial, Secundaria ni de un área/grado incompatible.
 */
export function extraerAlineacionHeredadaPrimaria(params: {
  nivelObjetivo: NivelEducativoCNEB;
  areaObjetivo: string;
  gradoObjetivo: string;
  docOrigen?: DocumentoCurricularCNEB;
  pcaDoc?: DocumentoCurricularCNEB;
  seleccionBase?: SeleccionCurricularPrimaria | null;
}): SeleccionCurricularPrimaria | null {
  if (params.nivelObjetivo !== 'Primaria') return null;

  const areaCatalogo = obtenerAreaCurricular(params.areaObjetivo);
  const gradoCanonico = normalizarGradoCanonicoPrimaria(params.gradoObjetivo);
  if (!areaCatalogo || !gradoCanonico) return null;

  const candidatos = [
    params.docOrigen?.seleccionCurricular,
    params.pcaDoc?.seleccionCurricular,
    params.seleccionBase,
  ];

  for (const cand of candidatos) {
    if (!cand || cand.catalogId !== 'CNEB-PRIMARIA') continue;
    const areaOk =
      cand.areaId === areaCatalogo.id ||
      normalizarTexto(cand.areaName) === normalizarTexto(areaCatalogo.nombre);
    const gradoCand = normalizarGradoCanonicoPrimaria(cand.grade);
    if (!areaOk || gradoCand !== gradoCanonico) continue;

    // Verificar que cada competencia y capacidad exista realmente en el catálogo oficial
    const validas: SeleccionCurricularPrimaria['competencies'] = [];
    for (const selComp of cand.competencies || []) {
      const compFuente = areaCatalogo.competencias.find(
        (c) => String(c.id) === String(selComp.competencyId)
      );
      if (!compFuente) continue;
      const capsFuente = obtenerCapacidades(compFuente);
      const capsCompat = (selComp.capacities || []).filter((cap) =>
        capsFuente.includes(cap)
      );
      if (capsCompat.length === 0) continue;

      const despFuente = obtenerDesempenosPorGrado(compFuente, gradoCanonico)?.registros ?? [];
      const textosFuente = new Map(despFuente.map((r) => [r.texto, r]));
      const perfsCompat = (selComp.performances || [])
        .filter((p) => textosFuente.has(p.text))
        .map((p) => {
          const ref = textosFuente.get(p.text)!;
          return {
            text: ref.texto,
            pdfPage: ref.pdfPage,
            sharedBySource: ref.compartidoPorFuente,
          };
        });

      validas.push({
        catalogId: 'CNEB-PRIMARIA',
        catalogVersion: String(obtenerMetadataCatalogo().version ?? 'unknown'),
        areaId: areaCatalogo.id,
        competencyId: String(compFuente.id),
        competencyName: compFuente.nombre,
        grade: gradoCanonico,
        capacities: capsCompat,
        performances: perfsCompat,
      });
    }

    if (validas.length > 0) {
      return {
        catalogId: 'CNEB-PRIMARIA',
        catalogVersion: String(obtenerMetadataCatalogo().version ?? 'unknown'),
        areaId: areaCatalogo.id,
        areaName: areaCatalogo.nombre,
        grade: gradoCanonico,
        competencies: validas,
      };
    }
  }

  // Respaldo compatible: si el documento padre tiene propositosAprendizaje guardados
  // cuyos nombres coinciden exactamente con competencias oficiales del área actual.
  const docConPropositos = params.docOrigen?.propositosAprendizaje?.length
    ? params.docOrigen
    : params.pcaDoc;
  if (docConPropositos?.propositosAprendizaje?.length) {
    const nivelDoc = docConPropositos.nivelEducativo || 'Primaria';
    if (nivelDoc !== 'Primaria') return null;

    const areaDoc = docConPropositos.datosInformativos?.areaCurricular;
    const areaDocObj = areaDoc ? obtenerAreaCurricular(areaDoc) : null;
    if (areaDocObj && areaDocObj.id !== areaCatalogo.id) return null;

    const deducidas: SeleccionCurricularPrimaria['competencies'] = [];
    const seen = new Set<string>();
    for (const prop of docConPropositos.propositosAprendizaje) {
      const compNorm = normalizarTexto(prop.competencia);
      const compFuente = areaCatalogo.competencias.find(
        (c) => normalizarTexto(c.nombre) === compNorm
      );
      if (!compFuente || seen.has(String(compFuente.id))) continue;
      seen.add(String(compFuente.id));

      const capsFuente = obtenerCapacidades(compFuente);
      const propCapsNorm = new Set((prop.capacidades || []).map((c) => normalizarTexto(c)));
      const capsMatch = capsFuente.filter((c) => propCapsNorm.has(normalizarTexto(c)));
      const capsFinales = capsMatch.length > 0 ? capsMatch : [...capsFuente];

      const despFuente = obtenerDesempenosPorGrado(compFuente, gradoCanonico)?.registros ?? [];
      deducidas.push({
        catalogId: 'CNEB-PRIMARIA',
        catalogVersion: String(obtenerMetadataCatalogo().version ?? 'unknown'),
        areaId: areaCatalogo.id,
        competencyId: String(compFuente.id),
        competencyName: compFuente.nombre,
        grade: gradoCanonico,
        capacities: capsFinales,
        performances: despFuente.map((r) => ({
          text: r.texto,
          pdfPage: r.pdfPage,
          sharedBySource: r.compartidoPorFuente,
        })),
      });
    }

    if (deducidas.length > 0) {
      return {
        catalogId: 'CNEB-PRIMARIA',
        catalogVersion: String(obtenerMetadataCatalogo().version ?? 'unknown'),
        areaId: areaCatalogo.id,
        areaName: areaCatalogo.nombre,
        grade: gradoCanonico,
        competencies: deducidas,
      };
    }
  }

  return null;
}

/**
 * Extrae una alineación curricular compatible para Educación Inicial Ciclo II (Jardín),
 * validando ciclo II, servicio Jardín, área y edad. Nunca hereda Ciclo I ni Primaria/Secundaria.
 */
export function extraerAlineacionHeredadaInicial(params: {
  nivelObjetivo: NivelEducativoCNEB;
  areaObjetivo: string;
  gradoObjetivo: string;
  docOrigen?: DocumentoCurricularCNEB;
  pcaDoc?: DocumentoCurricularCNEB;
}): SeleccionCurricularInicialCicloII | null {
  if (params.nivelObjetivo !== 'Inicial') return null;

  const areaObj = getInicialAreaByIdOrName('II', params.areaObjetivo);
  const edadNorm = normalizeInicialCycleIIAge(params.gradoObjetivo);
  if (!areaObj || !edadNorm) return null;

  const catII = getInicialCatalog('II');
  const meta = getInicialCatalogRefMeta();

  const candidatos = [
    params.docOrigen?.seleccionCurricularInicial,
    params.pcaDoc?.seleccionCurricularInicial,
  ];

  for (const cand of candidatos) {
    if (
      !cand ||
      cand.catalogId !== 'CNEB-INICIAL' ||
      cand.cycle !== 'II' ||
      cand.service !== 'Jardín'
    ) {
      continue;
    }

    const areaOk =
      cand.areaId === areaObj.id ||
      normalizarTexto(cand.areaName) === normalizarTexto(areaObj.name);
    const edadCand = normalizeInicialCycleIIAge(cand.age);
    if (!areaOk || edadCand !== edadNorm) continue;

    const validas: SeleccionCurricularInicialCicloII['competencies'] = [];
    for (const selComp of cand.competencies || []) {
      const compFuente = catII.competencies.find(
        (c) => c.id === selComp.competencyId && c.areaId === areaObj.id
      );
      if (!compFuente) continue;
      const validCapNames = new Set(compFuente.capacities.map((c) => c.name));
      const capsCompat = (selComp.capacities || []).filter((cap) =>
        validCapNames.has(cap)
      );
      if (capsCompat.length === 0) continue;

      const perfs = getInicialPerformancesByAge(compFuente.id, edadNorm);
      const abs = getInicialPerformanceAbsences(compFuente.id, edadNorm);
      validas.push({
        catalogId: 'CNEB-INICIAL',
        catalogVersion: meta.catalogVersion,
        cycle: 'II',
        areaId: areaObj.id,
        competencyId: compFuente.id,
        competencyName: compFuente.name,
        age: edadNorm,
        capacities: capsCompat,
        standardText: compFuente.standard?.text ?? null,
        performances: perfs.map((p) => ({
          text: p.text,
          ...(p.example ? { example: p.example } : {}),
          ...(p.printedPage ? { printedPage: p.printedPage } : {}),
          ...(p.pdfPage !== undefined ? { pdfPage: p.pdfPage } : {}),
        })),
        ...(perfs.length === 0 && abs[0]?.note ? { sourceAbsenceNote: abs[0].note } : {}),
      });
    }

    if (validas.length > 0) {
      return {
        catalogId: 'CNEB-INICIAL',
        catalogVersion: meta.catalogVersion,
        catalogStatus: meta.status,
        cycle: 'II',
        service: 'Jardín',
        age: edadNorm,
        areaId: areaObj.id,
        areaName: areaObj.name,
        competencies: validas,
        transversalCompetencyIds: Array.isArray(cand.transversalCompetencyIds)
          ? [...cand.transversalCompetencyIds]
          : [],
      };
    }
  }

  return null;
}

/**
 * Valida la selección curricular obligatoria de competencias de área y capacidades.
 * Las competencias transversales son siempre opcionales y nunca se exigen.
 */
export function validarSeleccionCompetenciasArea(params: {
  nivel: NivelEducativoCNEB;
  areaValida: boolean;
  competenciasAreaCount: number;
  todasConCapacidad: boolean;
}): { valida: boolean; mensaje?: string } {
  if (params.nivel === 'Secundaria') {
    // CNEB-SECUNDARIA aún no tiene competencias extraídas en el catálogo local.
    return { valida: true };
  }
  if (!params.areaValida) {
    return {
      valida: false,
      mensaje:
        params.nivel === 'Inicial'
          ? 'Selecciona un área válida de Educación Inicial (Ciclo II).'
          : 'Selecciona un área válida de Educación Primaria.',
    };
  }
  if (params.competenciasAreaCount === 0) {
    return {
      valida: false,
      mensaje: 'Selecciona al menos una competencia de área.',
    };
  }
  if (!params.todasConCapacidad) {
    return {
      valida: false,
      mensaje: 'Cada competencia seleccionada debe incluir al menos una capacidad.',
    };
  }
  return { valida: true };
}
