/**
 * @file src/lib/pdf-generator.ts
 * @description Servicio de generación y exportación de documentos curriculares en PDF
 * utilizando jsPDF y jspdf-autotable con formato técnico-institucional Minedu / CNEB Perú.
 * Incluye el Escudo Nacional del Perú / Isotipo Minedu en Base64 en todas las páginas,
 * encabezado institucional borgoña unificado, sanitización de caracteres y pie de página limpio.
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { DocumentoCurricularCNEB, sanitizarDocumentoCurricular } from './prompts';

interface AutoTableJsPDF extends jsPDF {
  lastAutoTable?: {
    finalY: number;
  };
}

/**
 * Propiedades y metadatos estándar para reportes educativos (ISO 32000 / Minedu CNEB)
 */
export interface MetadatosPropiedadesPDF {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  creationDate: Date;
  normativaReferencia: string;
}

const COLOR_MINEDU_RED: [number, number, number] = [153, 27, 27]; // #991B1B (Borgoña institucional)
const COLOR_SLATE_DARK: [number, number, number] = [15, 23, 42]; // #0F172A
const COLOR_SLATE_MUTED: [number, number, number] = [71, 85, 105]; // #475569
const COLOR_BG_SOFT: [number, number, number] = [248, 250, 252]; // #F8FAFC
const COLOR_BORDER: [number, number, number] = [203, 213, 225]; // #CBD5E1

/**
 * Imagen en Base64 (PNG 64x64 RGBA) del Escudo Nacional del Perú / Isotipo Institucional Minedu
 * para incrustación directa mediante doc.addImage(ESCUDO_MINEDU_BASE64, 'PNG', x, y, ancho, alto).
 */
export const ESCUDO_MINEDU_BASE64 =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAB4ElEQVR42u2bvU2DQQyGs0SCFGUABqBghmxBQZuF0iBlBRoKNqCgSMMgSIgmaQPK3fnn9c+BLbnN5/ex7/suPt9iUVZWZmmf7w8njf9L0dPCsBKeHsQoYKlNAWIk+mO/VvkIRlrhaACpQHDKHA2gByKdeEsAIRAkLzdLAC0QacR7ATCHoPmseQEwg4D6pnsZHAJF/PHpJsQpEEyyv3q8++FRAH7HAa0CqvhLAPevXywfZXJUcddigUFolf4sAFRLgZP9y4C8AfRiUlUBVTwawOqw7ToVQAuCSfZbAJ53t1cdDQBeBVzxGQBwIBQARPm3XkqRAHpxkpeBJPuZAbCroAAEA5DsA9wB9AKK2AhJ3gMFoAAYAcjQDygABSAQwMtm4+IFIBJAbyMUDSB8JzgK/PttSfICkAGA5O9wNgCirpCmCjwBwLPvsQwQAMzKX9MUpVYBCoBUvKgzTGmLU6tAC4DaC1S1xa2rQPv9N8++5GjMY1PE7QSrT4k5VWANQVv6LifEVhDCxEuWQuvIDCWe8kzogMRoRIYakAQCNes98S5zQr3AJCA4wl3EIyCM+gmI30oxK8gJXuMhg5LUUVlP8annhb2znmJi3GOQctp7A39OeF2ZqUtTdW2uLk6Wlc1vZwY+gt1lh0DHAAAAAElFTkSuQmCC';

/**
 * Sanitiza cualquier texto para el motor de fuentes estándar de jsPDF (WinAnsiEncoding),
 * aplicando primero texto.replace(/!/g, '→') y luego convirtiendo '→' a ' -> ' para evitar
 * que jsPDF trunque el byte superior de Unicode (\u2192 -> 0x21 = '!').
 */
export function limpiarTextoParaMotorPDF(texto: string): string {
  if (!texto || typeof texto !== 'string') return '';
  return texto.replace(/!/g, '→').replace(/→/g, ' -> ');
}

interface PerfilNivelPDF {
  nivelClave: 'Inicial' | 'Primaria' | 'Secundaria';
  esCicloI: boolean;
  etiquetaNivel: string;
  etiquetaNivelUpper: string;
  etiquetaCiclo: string;
  normativa: string;
  etiquetaGradoCampo: string;
  textoFirmaDireccion: string;
}

function obtenerPerfilNivelPDF(documento: DocumentoCurricularCNEB): PerfilNivelPDF {
  const nivelDeclarado = `${documento.nivelEducativo || ''} ${documento.datosInformativos?.nivel || ''}`.toLowerCase();
  const cicloDeclarado = `${documento.datosInformativos?.ciclo || ''}`.toLowerCase();
  const gradoDeclarado = `${documento.datosInformativos?.gradoYSeccion || ''}`.toLowerCase();

  const esCuna =
    documento.tipoDocumento === 'PLANIFICACION_CONTEXTO' ||
    /ciclo\s*i\b(?!i)|cuna/.test(`${cicloDeclarado} ${gradoDeclarado}`);

  if (esCuna || nivelDeclarado.includes('inicial') || /\b[345]\s*a[nñ]os\b/.test(gradoDeclarado)) {
    const etiquetaCiclo = esCuna ? 'Ciclo I (Cuna)' : 'Ciclo II (Jardín)';
    return {
      nivelClave: 'Inicial',
      esCicloI: esCuna,
      etiquetaNivel: 'Educación Inicial',
      etiquetaNivelUpper: 'EDUCACIÓN INICIAL',
      etiquetaCiclo,
      normativa: 'R.M. N.° 281-2016-ED · R.M. N.° 159-2017-ED',
      etiquetaGradoCampo: esCuna ? 'Grupo / Edades' : 'Edad / Aula',
      textoFirmaDireccion: 'V.° B.° Dirección / Subdirección de Educación Inicial',
    };
  }

  if (nivelDeclarado.includes('secundaria') || /ciclo\s*(vi|vii)\b/.test(cicloDeclarado) || /secundaria/.test(gradoDeclarado)) {
    return {
      nivelClave: 'Secundaria',
      esCicloI: false,
      etiquetaNivel: 'Educación Secundaria',
      etiquetaNivelUpper: 'EDUCACIÓN SECUNDARIA',
      etiquetaCiclo: documento.datosInformativos?.ciclo || 'Ciclo VI/VII',
      normativa: 'CNEB-SECUNDARIA · R.M. N.° 281-2016-MINEDU',
      etiquetaGradoCampo: 'Grado y Sección',
      textoFirmaDireccion: 'V.° B.° Dirección / Subdirección de Educación Secundaria',
    };
  }

  return {
    nivelClave: 'Primaria',
    esCicloI: false,
    etiquetaNivel: 'Educación Primaria',
    etiquetaNivelUpper: 'EDUCACIÓN PRIMARIA',
    etiquetaCiclo: documento.datosInformativos?.ciclo || 'Ciclo III/IV/V',
    normativa: 'R.M. N.° 649-2016-MINEDU · R.M. N.° 587-2023-MINEDU',
    etiquetaGradoCampo: 'Grado y Sección',
    textoFirmaDireccion: 'V.° B.° Dirección / Subdirección de Educación Primaria',
  };
}

/**
 * Formatea el texto institucional izquierdo del pie de página usando los datos reales
 * del documento sin imponer valores predeterminados de Educación Primaria.
 */
function formatearPieInstitucional(
  institucionRaw: string,
  ugelRaw: string,
  perfil: PerfilNivelPDF
): string {
  const ieTrim = (institucionRaw || '').trim();
  const ugelTrim = (ugelRaw || '').trim();

  const textoIE =
    !ieTrim
      ? perfil.nivelClave === 'Inicial'
        ? 'Institución Educativa Inicial'
        : 'Institución Educativa'
      : /^I\.?\s*E\.?|^Cuna|^Jard[ií]n|^PRONOEI/i.test(ieTrim)
      ? ieTrim
      : perfil.nivelClave === 'Inicial'
      ? `I.E.I. ${ieTrim}`
      : `I.E. ${ieTrim}`;

  const textoUGEL = !ugelTrim
    ? ''
    : /^UGEL/i.test(ugelTrim)
    ? ugelTrim
    : `UGEL ${ugelTrim}`;

  const izquierda = limpiarTextoParaMotorPDF(textoIE);
  return textoUGEL
    ? `${izquierda} — ${limpiarTextoParaMotorPDF(textoUGEL)}`
    : izquierda;
}

/**
 * Genera el nombre de archivo PDF sugerido por defecto siguiendo el nivel real del documento:
 * - Inicial Ciclo I (Cuna): "PlanificacionContexto_CicloI_Cuna_<grupo>_<anio>.pdf"
 * - Inicial Ciclo II (Jardín): "PCA_Inicial_Jardin_4_anios.pdf", "Unidad_Inicial_Jardin_4_anios.pdf", "Sesion_Inicial_Jardin_4_anios.pdf"
 * - Primaria: "PCA_5to_Primaria_Comunicacion_2026.pdf"
 * - Secundaria: "PCA_3ro_Secundaria_Matematica_2026.pdf"
 */
export function generarNombreArchivoPorDefectoPDF(
  documento: DocumentoCurricularCNEB
): string {
  const perfil = obtenerPerfilNivelPDF(documento);

  if (documento.tipoDocumento === 'PLANIFICACION_CONTEXTO') {
    const plan = documento.planificacionContexto;
    const grupoSlug = (plan?.identificacion.nombreGrupoAula || documento.datosInformativos.gradoYSeccion || 'Cuna')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    const matchAnio = (plan?.identificacion.periodo || documento.datosInformativos.periodoLectivo || '').match(/20\d{2}/);
    const anio = matchAnio ? matchAnio[0] : String(new Date().getFullYear());
    return `PlanificacionContexto_CicloI_Cuna_${grupoSlug || 'Grupo'}_${anio}.pdf`;
  }

  const prefijoTipo =
    documento.tipoDocumento === 'PCA'
      ? 'PCA'
      : documento.tipoDocumento === 'UNIDAD'
      ? 'Unidad'
      : 'Sesion';

  const gradoRaw = documento.datosInformativos?.gradoYSeccion || '';

  if (perfil.nivelClave === 'Inicial') {
    const edadMatch = gradoRaw.match(/\b([345])\s*a[nñ]os\b/i) || gradoRaw.match(/\b([345])\b/);
    const slugEdad = edadMatch ? `${edadMatch[1]}_anios` : 'Jardin';
    const sufijoCiclo = perfil.esCicloI ? 'Cuna' : 'Jardin';
    if (edadMatch && !perfil.esCicloI) {
      return `${prefijoTipo}_Inicial_${sufijoCiclo}_${slugEdad}.pdf`;
    }
    return `${prefijoTipo}_Inicial_${sufijoCiclo}.pdf`;
  }

  const areaLimpia = (documento.datosInformativos?.areaCurricular || 'Area')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Area';

  const matchAnio = documento.datosInformativos?.periodoLectivo?.match(/20\d{2}/);
  const anio = matchAnio ? matchAnio[0] : String(new Date().getFullYear());

  if (perfil.nivelClave === 'Secundaria') {
    const mapaSecundaria: Record<string, string> = {
      '1': '1ro_Secundaria',
      '2': '2do_Secundaria',
      '3': '3ro_Secundaria',
      '4': '4to_Secundaria',
      '5': '5to_Secundaria',
    };
    const digitoSec = gradoRaw.match(/[1-5]/)?.[0] || '1';
    const slugGradoSec = mapaSecundaria[digitoSec] || 'Secundaria';
    return `${prefijoTipo}_${slugGradoSec}_${areaLimpia}_${anio}.pdf`;
  }

  const mapaGrados: Record<string, string> = {
    '1': '1ro_Primaria',
    '2': '2do_Primaria',
    '3': '3ro_Primaria',
    '4': '4to_Primaria',
    '5': '5to_Primaria',
    '6': '6to_Primaria',
  };
  const digitoGrado = gradoRaw.match(/[1-6]/)?.[0] || '5';
  const slugGrado = mapaGrados[digitoGrado] || '5to_Primaria';

  return `${prefijoTipo}_${slugGrado}_${areaLimpia}_${anio}.pdf`;
}

/**
 * Normaliza un nombre de archivo personalizado ingresado por el docente asegurando la extensión .pdf
 */
export function normalizarNombreArchivoPDF(
  nombrePersonalizado: string | undefined,
  documento: DocumentoCurricularCNEB
): string {
  const sinExtension = (nombrePersonalizado || '')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim();
  if (!sinExtension) {
    return generarNombreArchivoPorDefectoPDF(documento);
  }
  return `${sinExtension.slice(0, 140)}.pdf`;
}

/**
 * Construye los campos de metadatos institucionales del documento PDF a partir
 * de los datos curriculares de Educación Primaria y permite sobrescrituras personalizadas.
 */
export function construirMetadatosPropiedadesPDF(
  documento: DocumentoCurricularCNEB,
  overrides?: Partial<MetadatosPropiedadesPDF>
): MetadatosPropiedadesPDF {
  const info = documento.datosInformativos;
  const fechaParseada = documento.fechaGeneracion
    ? new Date(documento.fechaGeneracion)
    : new Date();
  const creationDateValida = Number.isNaN(fechaParseada.getTime())
    ? new Date()
    : fechaParseada;

  if (documento.tipoDocumento === 'PLANIFICACION_CONTEXTO') {
    const plan = documento.planificacionContexto;
    const defaultTitle = `[Planificación de Contexto] ${plan?.identificacion.nombreGrupoAula || info.gradoYSeccion} (${plan?.identificacion.institucionEducativa || info.institucionEducativa})`;
    const defaultAuthor = `${plan?.identificacion.docente || info.docenteResponsable} · ${plan?.identificacion.institucionEducativa || info.institucionEducativa}`;
    const defaultSubject = `Planificación de Contexto — Educación Inicial, Ciclo I (Cuna) · ${plan?.identificacion.ageGroupLabel || ''}`;
    const defaultKeywords = [
      'Educación Inicial',
      'Ciclo I',
      'Cuna',
      'Planificación de Contexto',
      'NEXUS',
      plan?.catalogMeta.catalogId || 'CNEB-INICIAL',
    ].join(', ');
    return {
      title: overrides?.title?.trim() || defaultTitle,
      author: overrides?.author?.trim() || defaultAuthor,
      subject: overrides?.subject?.trim() || defaultSubject,
      keywords: overrides?.keywords?.trim() || defaultKeywords,
      creator: overrides?.creator?.trim() || 'NEXUS — Planificación de Contexto Educación Inicial Ciclo I (Cuna)',
      creationDate:
        overrides?.creationDate instanceof Date ? overrides.creationDate : creationDateValida,
      normativaReferencia:
        overrides?.normativaReferencia?.trim() ||
        `CNEB-INICIAL · Ciclo I (Cuna) · ${plan?.catalogMeta.status || 'pending-extraction'}`,
    };
  }

  const perfil = obtenerPerfilNivelPDF(documento);
  const etiquetaTipo =
    documento.tipoDocumento === 'PCA'
      ? 'Planificación Curricular Anual (PCA)'
      : documento.tipoDocumento === 'UNIDAD'
      ? 'Unidad Didáctica'
      : 'Sesión de Aprendizaje';

  const defaultTitle = `[${documento.tipoDocumento}] ${info.areaCurricular} — ${info.gradoYSeccion} (${info.institucionEducativa})`;
  const defaultAuthor = `${info.docenteResponsable} · ${info.institucionEducativa} (${info.dre} / ${info.ugel})`;
  const defaultSubject = `${etiquetaTipo} de ${perfil.etiquetaNivel} (${info.ciclo || perfil.etiquetaCiclo}) · Área: ${info.areaCurricular} · Periodo: ${info.periodoLectivo} · ${documento.codigoNormativo}`;
  const defaultKeywords = [
    'Minedu Perú',
    'CNEB',
    perfil.etiquetaNivel,
    perfil.normativa,
    documento.tipoDocumento,
    info.areaCurricular,
    info.gradoYSeccion,
    info.ciclo || perfil.etiquetaCiclo,
    info.ugel,
    info.dre,
    'Evaluación Formativa R.V.M. 094-2020-MINEDU',
  ].filter(Boolean).join(', ');

  const defaultCreator = `NEXUS — Planificador Curricular ${perfil.etiquetaNivel} Perú (CNEB)`;

  return {
    title: overrides?.title?.trim() || defaultTitle,
    author: overrides?.author?.trim() || defaultAuthor,
    subject: overrides?.subject?.trim() || defaultSubject,
    keywords: overrides?.keywords?.trim() || defaultKeywords,
    creator: overrides?.creator?.trim() || defaultCreator,
    creationDate:
      overrides?.creationDate instanceof Date ? overrides.creationDate : creationDateValida,
    normativaReferencia:
      overrides?.normativaReferencia?.trim() ||
      documento.codigoNormativo ||
      perfil.normativa,
  };
}

/**
 * Inyecta los metadatos estándar (Title, Author, Subject, Keywords, Creator y CreationDate)
 * en el diccionario /Info del binario PDF usando jsPDF para cumplir con los estándares
 * de propiedades documentales de reportes educativos.
 */
export function aplicarMetadatosEducativosPDF(
  doc: jsPDF,
  documento: DocumentoCurricularCNEB,
  overrides?: Partial<MetadatosPropiedadesPDF>
): MetadatosPropiedadesPDF {
  const metadatos = construirMetadatosPropiedadesPDF(documento, overrides);

  doc.setProperties({
    title: metadatos.title,
    subject: metadatos.subject,
    author: metadatos.author,
    keywords: metadatos.keywords,
    creator: metadatos.creator,
  });

  if (typeof doc.setCreationDate === 'function') {
    doc.setCreationDate(metadatos.creationDate);
  }

  return metadatos;
}

/**
 * Construye la instancia de jsPDF con todo el diseño institucional Minedu / CNEB
 * e inyecta los metadatos de propiedades del documento educativo.
 */
export function construirInstanciaPDFCurricular(
  documentoOriginal: DocumentoCurricularCNEB,
  metadataOverrides?: Partial<MetadatosPropiedadesPDF>
): jsPDF {
  // Sanitizamos previamente todos los campos del documento (incluyendo texto.replace(/!/g, '→'))
  const documento = sanitizarDocumentoCurricular(documentoOriginal);

  if (documento.tipoDocumento === 'PLANIFICACION_CONTEXTO' && documento.planificacionContexto) {
    return construirInstanciaPDFPlanificacionContexto(documento, metadataOverrides);
  }

  const perfil = obtenerPerfilNivelPDF(documento);
  const isLandscape = documento.tipoDocumento === 'PCA';
  const doc = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as AutoTableJsPDF;

  // Aplicar propiedades y metadatos del reporte educativo (Title, Author, Subject, Keywords, Creator, CreationDate)
  aplicarMetadatosEducativosPDF(doc, documento, metadataOverrides);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const marginTopPaginasSiguientes = 25; // Evita que los encabezados repetidos en páginas 2, 3... choquen con la cabecera
  const marginBottomPagina = 20;
  const contentWidth = pageWidth - marginX * 2;

  const ensureSpace = (currentY: number, requiredSpace: number): number => {
    if (currentY + requiredSpace > pageHeight - marginBottomPagina) {
      doc.addPage();
      drawInstitutionalTopBar(doc, documento, pageWidth, marginX);
      return marginTopPaginasSiguientes + 2;
    }
    return currentY;
  };

  // 1. Encabezado Institucional en la primera página (incluye franja borgoña con Escudo del Perú + título)
  const headerBottomY = drawInstitutionalHeader(doc, documento, pageWidth, marginX);

  // Garantizamos que la primera tabla comience más abajo del encabezado institucional
  // (mínimo startY >= 32 en portrait / >= 28 en landscape, y con holgura debajo del título del documento)
  const minFirstStartY = isLandscape ? 28 : 32;
  let cursorY = Math.max(minFirstStartY + 8, headerBottomY + 6);

  // 2. Sección I: Datos Informativos (Tabla estructurada)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_MINEDU_RED);
  doc.text('I. DATOS INFORMATIVOS INSTITUCIONALES', marginX, cursorY);
  cursorY += 2.5;

  const firstTableStartY = Math.max(minFirstStartY, cursorY);
  const info = documento.datosInformativos;
  autoTable(doc, {
    startY: firstTableStartY,
    margin: {
      top: marginTopPaginasSiguientes,
      bottom: marginBottomPagina,
      left: marginX,
      right: marginX,
    },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: COLOR_SLATE_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: COLOR_BG_SOFT, cellWidth: isLandscape ? 38 : 32 },
      1: { cellWidth: isLandscape ? 96 : 59 },
      2: { fontStyle: 'bold', fillColor: COLOR_BG_SOFT, cellWidth: isLandscape ? 38 : 32 },
      3: { cellWidth: isLandscape ? 97 : 59 },
    },
    body: [
      [
        'DRE / GRE',
        limpiarTextoParaMotorPDF(info.dre),
        'UGEL',
        limpiarTextoParaMotorPDF(info.ugel),
      ],
      [
        'Institución Educativa',
        limpiarTextoParaMotorPDF(info.institucionEducativa),
        'Nivel / Ciclo',
        limpiarTextoParaMotorPDF(`${info.nivel} — ${info.ciclo}`),
      ],
      [
        'Área Curricular',
        limpiarTextoParaMotorPDF(info.areaCurricular),
        perfil.etiquetaGradoCampo,
        limpiarTextoParaMotorPDF(info.gradoYSeccion),
      ],
      [
        'Periodo Lectivo',
        limpiarTextoParaMotorPDF(info.periodoLectivo),
        'Duración',
        limpiarTextoParaMotorPDF(info.duracionEstimada),
      ],
      [
        'Docente Responsable',
        limpiarTextoParaMotorPDF(info.docenteResponsable),
        'Director(a) I.E.',
        limpiarTextoParaMotorPDF(info.directorIE),
      ],
    ],
  });

  cursorY = (doc.lastAutoTable?.finalY ?? firstTableStartY + 30) + 7;

  // 3. Sección II: Descripción General / Preparación de la Sesión y Caracterización
  cursorY = ensureSpace(cursorY, 32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_MINEDU_RED);
  doc.text(
    documento.tipoDocumento === 'SESION'
      ? 'II. JUSTIFICACIÓN PEDAGÓGICA Y PREPARACIÓN DE LA SESIÓN (ANTES DE LA SESIÓN)'
      : 'II. DESCRIPCIÓN GENERAL, DIAGNÓSTICO Y CARACTERIZACIÓN DEL ESTUDIANTE',
    marginX,
    cursorY
  );
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: {
      top: marginTopPaginasSiguientes,
      bottom: marginBottomPagina,
      left: marginX,
      right: marginX,
    },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 3.5,
      textColor: COLOR_SLATE_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
    },
    body: [[limpiarTextoParaMotorPDF(documento.descripcionGeneralYCaracterizacion)]],
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 25) + 7;

  // 4. Sección III: Situación Significativa Contextualizada
  cursorY = ensureSpace(cursorY, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_MINEDU_RED);
  doc.text(
    documento.tipoDocumento === 'SESION'
      ? 'III. SITUACIÓN DE APRENDIZAJE, RETO Y EVIDENCIA DE LA SESIÓN (CNEB)'
      : 'III. SITUACIÓN SIGNIFICATIVA CONTEXTUALIZADA (CNEB)',
    marginX,
    cursorY
  );
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: {
      top: marginTopPaginasSiguientes,
      bottom: marginBottomPagina,
      left: marginX,
      right: marginX,
    },
    theme: 'grid',
    headStyles: {
      fillColor: COLOR_SLATE_DARK,
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: 'bold',
      cellPadding: 2.5,
    },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 3,
      textColor: COLOR_SLATE_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: COLOR_BG_SOFT, cellWidth: isLandscape ? 48 : 38 },
      1: { cellWidth: contentWidth - (isLandscape ? 48 : 38) },
    },
    body: [
      [
        'Contexto Sociocultural y Realidad Local',
        limpiarTextoParaMotorPDF(documento.situacionSignificativa.contextoReal),
      ],
      [
        'Reto Pedagógico (Alta Demanda Cognitiva)',
        limpiarTextoParaMotorPDF(documento.situacionSignificativa.retoPedagogico),
      ],
      [
        documento.tipoDocumento === 'SESION'
          ? 'Evidencia / Producto de la Sesión'
          : 'Producto / Evidencia Integradora',
        limpiarTextoParaMotorPDF(documento.situacionSignificativa.productoIntegrador),
      ],
    ],
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 35) + 7;

  // 5. Sección IV: Matriz de Propósitos de Aprendizaje y Evaluación Formativa
  cursorY = ensureSpace(cursorY, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_MINEDU_RED);
  doc.text(
    'IV. MATRIZ DE PROPÓSITOS DE APRENDIZAJE, CRITERIOS Y EVIDENCIAS (CNEB)',
    marginX,
    cursorY
  );
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: {
      top: marginTopPaginasSiguientes,
      bottom: marginBottomPagina,
      left: marginX,
      right: marginX,
    },
    theme: 'grid',
    headStyles: {
      fillColor: COLOR_MINEDU_RED,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'left',
      cellPadding: 2.5,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2.5,
      textColor: COLOR_SLATE_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      valign: 'top',
    },
    head: [
      [
        'Competencia y Capacidades CNEB',
        'Estándar de Aprendizaje (Ciclo)',
        'Desempeños Precisados',
        'Criterios de Evaluación Formativa',
        'Evidencia e Instrumento',
      ],
    ],
    body: documento.propositosAprendizaje.map((item) => [
      limpiarTextoParaMotorPDF(
        `${item.competencia.toUpperCase()}\n\nCapacidades:\n${item.capacidades
          .map((c) => `• ${c}`)
          .join('\n')}`
      ),
      limpiarTextoParaMotorPDF(item.estandarCiclo),
      limpiarTextoParaMotorPDF(item.desempenosPrecisados.map((d) => `• ${d}`).join('\n\n')),
      limpiarTextoParaMotorPDF(item.criteriosEvaluacion.map((c) => `• ${c}`).join('\n\n')),
      limpiarTextoParaMotorPDF(
        `Evidencia:\n${item.evidenciaAprendizaje}\n\nInstrumento:\n${item.instrumentoEvaluacion}`
      ),
    ]),
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 50) + 7;

  // 6. Sección V: Enfoques Transversales y Competencias Transversales
  cursorY = ensureSpace(cursorY, 40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_MINEDU_RED);
  doc.text('V. ENFOQUES TRANSVERSALES Y COMPETENCIAS TRANSVERSALES', marginX, cursorY);
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: {
      top: marginTopPaginasSiguientes,
      bottom: marginBottomPagina,
      left: marginX,
      right: marginX,
    },
    theme: 'grid',
    headStyles: {
      fillColor: COLOR_SLATE_DARK,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 2.5,
    },
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: COLOR_SLATE_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
    },
    head: [['Enfoque Transversal CNEB', 'Valor Priorizado', 'Actitudes y Acciones Observables']],
    body: documento.enfoquesTransversales.map((e) => [
      limpiarTextoParaMotorPDF(e.enfoque),
      limpiarTextoParaMotorPDF(e.valor),
      limpiarTextoParaMotorPDF(e.actitudesObservables),
    ]),
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 25) + 4;

  if (documento.competenciasTransversales && documento.competenciasTransversales.length > 0) {
    autoTable(doc, {
      startY: cursorY,
      margin: {
        top: marginTopPaginasSiguientes,
        bottom: marginBottomPagina,
        left: marginX,
        right: marginX,
      },
      theme: 'grid',
      headStyles: {
        fillColor: [51, 65, 85],
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold',
        cellPadding: 2.2,
      },
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.2,
        textColor: COLOR_SLATE_DARK,
        lineColor: COLOR_BORDER,
        lineWidth: 0.2,
      },
      head: [
        [
          'Competencia Transversal CNEB',
          'Capacidad Movilizada',
          'Desempeño Contextualizado en el Área',
        ],
      ],
      body: documento.competenciasTransversales.map((ct) => [
        limpiarTextoParaMotorPDF(ct.competencia),
        limpiarTextoParaMotorPDF(ct.capacidad),
        limpiarTextoParaMotorPDF(ct.desempenoContextualizado),
      ]),
    });
    cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 20) + 7;
  }

  // 7. Sección VI: Secuencia Didáctica (Unidades / Sesiones / Momentos Pedagógicos)
  cursorY = ensureSpace(cursorY, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_MINEDU_RED);

  const tituloSecuencia =
    documento.tipoDocumento === 'PCA'
      ? 'VI. ORGANIZACIÓN DE LAS UNIDADES DIDÁCTICAS / EXPERIENCIAS DE APRENDIZAJE'
      : documento.tipoDocumento === 'UNIDAD'
      ? 'VI. SECUENCIA LÓGICA DE SESIONES DE APRENDIZAJE'
      : 'VI. SECUENCIA DIDÁCTICA DE LA SESIÓN (INICIO — DESARROLLO — CIERRE)';

  doc.text(tituloSecuencia, marginX, cursorY);
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: {
      top: marginTopPaginasSiguientes,
      bottom: marginBottomPagina,
      left: marginX,
      right: marginX,
    },
    theme: 'grid',
    headStyles: {
      fillColor: COLOR_MINEDU_RED,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 2.5,
    },
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2.5,
      textColor: COLOR_SLATE_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      valign: 'top',
    },
    head: [
      [
        'N.° / Fase',
        'Título y Duración',
        'Actividades Estratégicas y Procesos Pedagógicos',
        'Recursos y Materiales',
        'Producto / Evidencia',
      ],
    ],
    body: documento.secuenciaDidactica.map((s) => {
      const bloqueProposito = s.proposito ? `Propósito: ${s.proposito}\n\n` : '';
      const bloqueSesionesSugeridas =
        s.sesionesSugeridas && s.sesionesSugeridas.length > 0
          ? `\n\nSesiones Sugeridas:\n${s.sesionesSugeridas
              .map((ss) => `• ${ss.numero}: ${ss.titulo} (${ss.duracion}) — ${ss.proposito}`)
              .join('\n')}`
          : '';
      return [
        limpiarTextoParaMotorPDF(`${s.numero}\n(${s.faseOMomento})`),
        limpiarTextoParaMotorPDF(`${s.titulo}\n\nDuración: ${s.duracion}`),
        limpiarTextoParaMotorPDF(
          `${bloqueProposito}${s.actividadesEstrategicas
            .map((a) => `• ${a}`)
            .join('\n\n')}${bloqueSesionesSugeridas}`
        ),
        limpiarTextoParaMotorPDF(s.recursosEducativos.map((r) => `• ${r}`).join('\n')),
        limpiarTextoParaMotorPDF(s.productoOEvidencia),
      ];
    }),
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 45) + 7;

  // 8. Sección VII: Orientaciones para la Evaluación Formativa y Materiales
  cursorY = ensureSpace(cursorY, 40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_MINEDU_RED);
  doc.text(
    'VII. ORIENTACIONES PARA LA EVALUACIÓN FORMATIVA (R.V.M. N.° 094-2020-MINEDU)',
    marginX,
    cursorY
  );
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: {
      top: marginTopPaginasSiguientes,
      bottom: marginBottomPagina,
      left: marginX,
      right: marginX,
    },
    theme: 'grid',
    headStyles: {
      fillColor: COLOR_SLATE_DARK,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 2.5,
    },
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: COLOR_SLATE_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
    },
    head: [['Tipo de Evaluación', 'Orientación Pedagógica', 'Técnicas e Instrumentos']],
    body: documento.orientacionesEvaluacion.map((oe) => [
      limpiarTextoParaMotorPDF(oe.tipoEvaluacion),
      limpiarTextoParaMotorPDF(oe.orientacionPedagogica),
      limpiarTextoParaMotorPDF(oe.tecnicasEInstrumentos),
    ]),
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY + 25) + 7;

  // 9. Sección VIII: Materiales y Bibliografía
  cursorY = ensureSpace(cursorY, 35);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...COLOR_MINEDU_RED);
  doc.text('VIII. MATERIALES EDUCATIVOS Y REFERENCIAS BIBLIOGRÁFICAS', marginX, cursorY);
  cursorY += 2.5;

  autoTable(doc, {
    startY: cursorY,
    margin: {
      top: marginTopPaginasSiguientes,
      bottom: marginBottomPagina,
      left: marginX,
      right: marginX,
    },
    theme: 'grid',
    headStyles: {
      fillColor: [51, 65, 85],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 2.5,
    },
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.5,
      textColor: COLOR_SLATE_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      valign: 'top',
    },
    head: [['Para el Docente', 'Para el Estudiante']],
    body: [
      [
        limpiarTextoParaMotorPDF(
          documento.materialesYBibliografia.paraElDocente.map((m) => `• ${m}`).join('\n')
        ),
        limpiarTextoParaMotorPDF(
          documento.materialesYBibliografia.paraElEstudiante.map((m) => `• ${m}`).join('\n')
        ),
      ],
    ],
  });

  // 10. Bloque de Firmas Institucionales (Docente y Director)
  const finalY = doc.lastAutoTable?.finalY ?? cursorY;
  const espacioMinimoRequeridoPagina = 45;
  const alturaPieDePagina = 14;

  // Si finalY deja menos de 45mm útiles en la página actual, forzamos un salto de página manual
  let inicioZonaFirmasY = finalY;
  if (
    pageHeight - finalY < espacioMinimoRequeridoPagina ||
    pageHeight - alturaPieDePagina - finalY < espacioMinimoRequeridoPagina
  ) {
    doc.addPage();
    drawInstitutionalTopBar(doc, documento, pageWidth, marginX);
    inicioZonaFirmasY = marginTopPaginasSiguientes;
  }

  // Espacio vertical mínimo de 32mm (>= 30mm) para que el docente y director puedan firmar y sellar
  const ESPACIO_VERTICAL_FIRMA_MM = 32;
  const lineaFirmaY = inicioZonaFirmasY + ESPACIO_VERTICAL_FIRMA_MM;

  const colCenter1 = marginX + contentWidth * 0.25;
  const colCenter2 = marginX + contentWidth * 0.75;

  doc.setDrawColor(...COLOR_SLATE_MUTED);
  doc.setLineWidth(0.35);
  doc.line(colCenter1 - 38, lineaFirmaY, colCenter1 + 38, lineaFirmaY);
  doc.line(colCenter2 - 38, lineaFirmaY, colCenter2 + 38, lineaFirmaY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_SLATE_DARK);
  doc.text(limpiarTextoParaMotorPDF(info.docenteResponsable), colCenter1, lineaFirmaY + 5, {
    align: 'center',
  });
  doc.text(limpiarTextoParaMotorPDF(info.directorIE), colCenter2, lineaFirmaY + 5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLOR_SLATE_MUTED);
  doc.text(
    limpiarTextoParaMotorPDF(`Docente de Aula (${info.gradoYSeccion} — ${info.areaCurricular})`),
    colCenter1,
    lineaFirmaY + 9,
    {
      align: 'center',
    }
  );
  doc.text(
    limpiarTextoParaMotorPDF(perfil.textoFirmaDireccion),
    colCenter2,
    lineaFirmaY + 9,
    {
      align: 'center',
    }
  );

  // 11. Encabezado unificado en páginas secundarias y Pie de página limpio sin código aleatorio
  const textoPieIzquierda = formatearPieInstitucional(info.institucionEducativa, info.ugel, perfil);
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    if (i > 1) {
      drawInstitutionalTopBar(doc, documento, pageWidth, marginX);
    }
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_SLATE_MUTED);
    // [A la izquierda]: "I.E. N.° [Nombre_IE] — UGEL [Numero_UGEL]"
    doc.text(textoPieIzquierda, marginX, pageHeight - 7.5);
    // [A la derecha]: "Página X de Y"
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - marginX, pageHeight - 7.5, {
      align: 'right',
    });
  }

  return doc;
}

/**
 * Dibuja la franja superior institucional unificada en color borgoña (RGB: 153, 27, 27)
 * con el Escudo del Perú / Isotipo Minedu en Base64 a la izquierda, el texto oficial
 * "PERÚ | MINEDU — PROGRAMA CURRICULAR DE EDUCACIÓN PRIMARIA" y el Área/Grado a la derecha.
 * Se aplica de manera idéntica en la portada (Página 1) y en todas las páginas siguientes (Páginas 2, 3, etc.).
 */
function drawInstitutionalTopBar(
  doc: jsPDF,
  documento: DocumentoCurricularCNEB,
  pageWidth: number,
  marginX: number
): void {
  const contentWidth = pageWidth - marginX * 2;
  const barY = 9.5;
  const barHeight = 8;

  // Barra delgada color borgoña (RGB: 153, 27, 27)
  doc.setFillColor(...COLOR_MINEDU_RED);
  doc.rect(marginX, barY, contentWidth, barHeight, 'F');

  // Escudo Nacional del Perú / Isotipo Minedu centrado verticalmente a la izquierda
  const escudoWidth = 5.8;
  const escudoHeight = 5.8;
  const escudoX = marginX + 2.2;
  const escudoY = barY + (barHeight - escudoHeight) / 2;

  try {
    doc.addImage(ESCUDO_MINEDU_BASE64, 'PNG', escudoX, escudoY, escudoWidth, escudoHeight);
  } catch {
    // En caso de entorno sin soporte PNG, continúa con el texto alineado
  }

  // Padding izquierdo ajustado para no chocar con el Escudo del Perú
  const textLeftX = escudoX + escudoWidth + 2.4;
  const textBaselineY = barY + 5.1;

  const perfil = obtenerPerfilNivelPDF(documento);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(255, 255, 255);
  doc.text(
    limpiarTextoParaMotorPDF(
      `PERÚ | MINEDU — PROGRAMA CURRICULAR DE ${perfil.etiquetaNivelUpper}`
    ),
    textLeftX,
    textBaselineY
  );

  // Área y Edad/Grado alineados a la derecha de la franja institucional
  const areaYGradoDerecha = limpiarTextoParaMotorPDF(
    `${documento.datosInformativos.areaCurricular} · ${documento.datosInformativos.gradoYSeccion}`
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text(areaYGradoDerecha, pageWidth - marginX - 2.5, textBaselineY, {
    align: 'right',
  });
}

/**
 * Dibuja el encabezado de la portada (Página 1) reutilizando la franja superior unificada
 * con el Escudo del Perú y añadiendo debajo el tipo, nivel y título real del documento curricular.
 */
function drawInstitutionalHeader(
  doc: jsPDF,
  documento: DocumentoCurricularCNEB,
  pageWidth: number,
  marginX: number
): number {
  const contentWidth = pageWidth - marginX * 2;
  const perfil = obtenerPerfilNivelPDF(documento);

  // 1. Franja institucional unificada con Escudo del Perú + Nivel real + Área/Grado o Edad
  drawInstitutionalTopBar(doc, documento, pageWidth, marginX);

  // 2. Subtítulo del Tipo de Documento Curricular
  const sufijoNivel =
    perfil.nivelClave === 'Inicial'
      ? `${perfil.etiquetaNivelUpper} (${perfil.etiquetaCiclo.toUpperCase()})`
      : perfil.etiquetaNivelUpper;
  const etiquetaTipo =
    documento.tipoDocumento === 'PCA'
      ? `PLANIFICACIÓN CURRICULAR ANUAL (PCA) — ${sufijoNivel}`
      : documento.tipoDocumento === 'UNIDAD'
      ? `UNIDAD DIDÁCTICA — ${sufijoNivel}`
      : `SESIÓN DE APRENDIZAJE — ${sufijoNivel}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR_MINEDU_RED);
  doc.text(etiquetaTipo, marginX, 22.5);

  // 3. Título principal del documento con soporte multilínea limpio
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...COLOR_SLATE_DARK);
  const tituloLimpio = limpiarTextoParaMotorPDF(documento.tituloDocumento);
  const splitTitle = doc.splitTextToSize(tituloLimpio, contentWidth);
  doc.text(splitTitle[0] || tituloLimpio, marginX, 27.5);

  if (splitTitle.length > 1) {
    doc.setFontSize(9.5);
    doc.text(splitTitle[1], marginX, 32);
    return 33;
  }

  return 28.5;
}

function construirInstanciaPDFPlanificacionContexto(
  documento: DocumentoCurricularCNEB,
  metadataOverrides?: Partial<MetadatosPropiedadesPDF>
): jsPDF {
  const plan = documento.planificacionContexto!;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as AutoTableJsPDF;
  aplicarMetadatosEducativosPDF(doc, documento, metadataOverrides);

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const accent: [number, number, number] = [196, 91, 32]; // #C45B20 Inicial
  const navy: [number, number, number] = [16, 29, 73];

  // Encabezado Ciclo I (Cuna)
  doc.setFillColor(...accent);
  doc.rect(0, 0, pageWidth, 18, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('EDUCACIÓN INICIAL — CICLO I (CUNA) · PLANIFICACIÓN DE CONTEXTO', marginX, 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(limpiarTextoParaMotorPDF(`${plan.identificacion.institucionEducativa}  |  ${plan.identificacion.ageGroupLabel}`), marginX, 13.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...navy);
  doc.text(limpiarTextoParaMotorPDF(plan.titulo), marginX, 27);

  let y = 32;
  const sectionTitle = (title: string) => {
    y = (doc.lastAutoTable?.finalY ? Math.max(y, doc.lastAutoTable.finalY + 6) : y);
    if (y > 268) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...accent);
    doc.text(limpiarTextoParaMotorPDF(title), marginX, y);
    y += 2;
  };

  // I. Identificación
  sectionTitle('I. IDENTIFICACIÓN DEL GRUPO Y CONTEXTO');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5, textColor: COLOR_SLATE_DARK, lineColor: COLOR_BORDER },
    body: [
      ['Institución / Servicio', limpiarTextoParaMotorPDF(plan.identificacion.institucionEducativa), 'Nivel / Ciclo', 'Inicial — Ciclo I (Cuna)'],
      ['Grupo / Aula', limpiarTextoParaMotorPDF(plan.identificacion.nombreGrupoAula), 'Edades en meses', limpiarTextoParaMotorPDF(plan.identificacion.ageGroupLabel)],
      ['Periodo', limpiarTextoParaMotorPDF(plan.identificacion.periodo), 'Duración referencial', limpiarTextoParaMotorPDF(plan.identificacion.duracionReferencial)],
      ['Docente / Responsable', limpiarTextoParaMotorPDF(plan.identificacion.docente), 'Fecha de generación', limpiarTextoParaMotorPDF(plan.fechaGeneracion)],
    ],
  });

  if (plan.catalogMeta.status !== 'verified') {
    y = (doc.lastAutoTable?.finalY ?? y + 20) + 4;
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'plain',
      styles: { fontSize: 7.5, cellPadding: 2.5, fillColor: [255, 248, 241], textColor: [122, 56, 18] },
      body: [[limpiarTextoParaMotorPDF(`Nota de catálogo (${plan.catalogMeta.catalogId} v${plan.catalogMeta.catalogVersion} - ${plan.catalogMeta.status}): ${plan.catalogMeta.avisoCatalogo}`)]],
    });
  }

  // II. Caracterización y Observación
  sectionTitle('II. CARACTERIZACIÓN DEL GRUPO Y OBSERVACIÓN PEDAGÓGICA');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5, textColor: COLOR_SLATE_DARK, lineColor: COLOR_BORDER },
    body: [
      ['Características del grupo', limpiarTextoParaMotorPDF(plan.caracterizacionGrupo.descripcionGeneral)],
      ['Diversidad de edades', limpiarTextoParaMotorPDF(plan.caracterizacionGrupo.diversidadEdadesYEtapas)],
      ['Intereses observados', limpiarTextoParaMotorPDF(plan.observacionPedagogica.interesesObservados.join('\n- '))],
      ['Necesidades identificadas', limpiarTextoParaMotorPDF(plan.observacionPedagogica.necesidadesIdentificadas.join('\n- '))],
      ['Síntesis interpretativa', limpiarTextoParaMotorPDF(plan.observacionPedagogica.sintesisInterpretativa)],
    ],
  });

  // III. Propósitos y Criterios
  sectionTitle('III. PROPÓSITOS DE APRENDIZAJE Y CRITERIOS DE OBSERVACIÓN');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: { fillColor: navy, textColor: [255, 255, 255], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2.5, textColor: COLOR_SLATE_DARK, lineColor: COLOR_BORDER },
    head: [['Propósito contextual', 'Origen', 'Criterio de observación']],
    body: plan.propositosAprendizaje.map((p) => [
      limpiarTextoParaMotorPDF(p.descripcion),
      limpiarTextoParaMotorPDF(p.origenCatalogo),
      limpiarTextoParaMotorPDF(p.criterioObservacion),
    ]),
  });

  // IV. Espacios y Materiales
  sectionTitle('IV. ESPACIOS EDUCATIVOS Y MATERIALES');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: { fillColor: accent, textColor: [255, 255, 255], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2.5, textColor: COLOR_SLATE_DARK, lineColor: COLOR_BORDER },
    head: [['Material / Recurso', 'Disposición', 'Posibilidades de exploración', 'Seguridad']],
    body: plan.materialesYRecursos.map((m) => [
      limpiarTextoParaMotorPDF(m.nombre),
      limpiarTextoParaMotorPDF(m.disposicion),
      limpiarTextoParaMotorPDF(m.posibilidadesExploracion),
      limpiarTextoParaMotorPDF(m.criterioSeguridad),
    ]),
  });

  // V. Momentos de cuidado, juego libre y acompañamiento
  sectionTitle('V. MOMENTOS DE CUIDADO, JUEGO LIBRE Y ACOMPAÑAMIENTO ADULTO');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: { fillColor: navy, textColor: [255, 255, 255], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2.5, textColor: COLOR_SLATE_DARK, lineColor: COLOR_BORDER },
    head: [['Momento de cuidado', 'Intención pedagógica', 'Anticipación y participación']],
    body: plan.momentosCuidado.map((mc) => [
      limpiarTextoParaMotorPDF(mc.momento),
      limpiarTextoParaMotorPDF(mc.intencionPedagogica),
      limpiarTextoParaMotorPDF(mc.anticipacionYParticipacion),
    ]),
  });

  y = (doc.lastAutoTable?.finalY ?? y + 20) + 4;
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5, textColor: COLOR_SLATE_DARK, lineColor: COLOR_BORDER },
    body: [
      ['Actividad autónoma y juego libre', limpiarTextoParaMotorPDF(`${plan.actividadAutonomaYJuegoLibre.descripcionGeneral}\nNo directividad: ${plan.actividadAutonomaYJuegoLibre.alertasNoDirectividad}`)],
      ['Acompañamiento del adulto', limpiarTextoParaMotorPDF(`${plan.acompanamientoEInteraccionesAdulto.interaccionesSensibles}\nComunicación: ${plan.acompanamientoEInteraccionesAdulto.comunicacionYLenguaje}`)],
    ],
  });

  // VI. Evidencias y reajuste
  sectionTitle('VI. EVIDENCIAS, INSTRUMENTOS Y REVISIÓN DEL CONTEXTO');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 2.5, textColor: COLOR_SLATE_DARK, lineColor: COLOR_BORDER },
    body: [
      ['Instrumentos de observación', limpiarTextoParaMotorPDF(plan.instrumentosObservacion.join(', '))],
      ['Preguntas de reflexión', limpiarTextoParaMotorPDF(plan.revisionYReajusteContexto.preguntasReflexionDocente.join('\n- '))],
      ['Notas de reajuste', limpiarTextoParaMotorPDF(plan.revisionYReajusteContexto.notasReajuste || 'Por completar tras el periodo de observación.')],
    ],
  });

  // Pie de página institucional real en todas las páginas de Ciclo I (Cuna)
  const pageHeight = doc.internal.pageSize.getHeight();
  const perfilCtx = obtenerPerfilNivelPDF(documento);
  const textoPieCtx = formatearPieInstitucional(
    plan.identificacion.institucionEducativa,
    documento.datosInformativos?.ugel || '',
    perfilCtx
  );
  const totalPagesCtx = doc.getNumberOfPages();
  for (let i = 1; i <= totalPagesCtx; i++) {
    doc.setPage(i);
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLOR_SLATE_MUTED);
    doc.text(`${textoPieCtx} · Ciclo I (Cuna)`, marginX, pageHeight - 7.5);
    doc.text(`Página ${i} de ${totalPagesCtx}`, pageWidth - marginX, pageHeight - 7.5, {
      align: 'right',
    });
  }

  return doc;
}

/**
 * Descarga directamente el archivo PDF en el navegador del docente con metadatos incrustados
 * y soporte para nombre de archivo personalizado (ej. "PCA_5to_Primaria_Comunicacion_2026.pdf").
 */
export function descargarDocumentoCurricularPDF(
  documento: DocumentoCurricularCNEB,
  metadataOverrides?: Partial<MetadatosPropiedadesPDF>,
  nombreArchivoPersonalizado?: string
): void {
  const doc = construirInstanciaPDFCurricular(documento, metadataOverrides);
  const nombreFinal = normalizarNombreArchivoPDF(nombreArchivoPersonalizado, documento);
  doc.save(nombreFinal);
}

/**
 * Genera una URL Blob para previsualizar el PDF embebido dentro de la aplicación
 */
export function generarBlobUrlDocumentoPDF(
  documento: DocumentoCurricularCNEB,
  metadataOverrides?: Partial<MetadatosPropiedadesPDF>
): string {
  const doc = construirInstanciaPDFCurricular(documento, metadataOverrides);
  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}
