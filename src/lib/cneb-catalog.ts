/**
 * Catálogo CNEB de Educación Primaria — adaptador de consulta v3.8.
 *
 * La fuente JSON se conserva íntegra. Este módulo NO reescribe ni completa
 * contenido curricular: ofrece consultas tipadas y normalización de claves.
 *
 * Importante:
 * - Los desempeños se almacenan por grupo de grados (1-2, 3-4, 5-6).
 * - Solo se devuelve como texto de grado el bloque explícitamente segmentado.
 * - Un bloque compartido por fuente se marca como compartido; no se divide.
 * - Una página que solo contiene encabezados no se presenta como desempeño.
 */

import catalogoJson from './cneb-catalog.json' with { type: 'json' };

export type GradoPrimaria = '1.º' | '2.º' | '3.º' | '4.º' | '5.º' | '6.º';
export type CicloPrimaria = 'III' | 'IV' | 'V';
export type GrupoGrados = '1-2' | '3-4' | '5-6';

export interface MetadataCatalogo {
  titulo?: string;
  fuente?: string;
  archivo_fuente?: string;
  total_paginas_pdf?: number;
  version?: string;
  proposito?: string;
  regla_de_integridad?: string;
  nota_integridad?: string;
  [key: string]: unknown;
}

export interface CapacidadOficial {
  texto: string;
  [key: string]: unknown;
}

export interface TextoPaginado {
  texto: string;
  pdf_page?: number;
  pagina_impresa?: number;
  [key: string]: unknown;
}

export interface BloqueCoordenado {
  x0?: number;
  y0?: number;
  x1?: number;
  y1?: number;
  texto: string;
}

export interface DesempenoGradoFuente {
  columna?: string;
  bloques?: BloqueCoordenado[];
  texto?: string;
  tipo_asignacion?: string;
  [key: string]: unknown;
}

export interface RegistroDesempenoGrupo {
  pdf_page: number;
  pagina_impresa?: number;
  texto_pagina?: string;
  bloques_con_coordenadas?: BloqueCoordenado[];
  encabezado_grupo_verificado_en_pdf?: boolean;
  desempenos_segmentados_por_grado?: {
    '1.º'?: DesempenoGradoFuente;
    '2.º'?: DesempenoGradoFuente;
    '3.º'?: DesempenoGradoFuente;
    '4.º'?: DesempenoGradoFuente;
    '5.º'?: DesempenoGradoFuente;
    '6.º'?: DesempenoGradoFuente;
    metodo_segmentacion?: string;
    encabezados_detectados?: boolean;
    estado_nivel_detectado?: Partial<Record<GradoPrimaria, string>>;
  };
  [key: string]: unknown;
}

export interface FuenteCurricularV38 {
  documento?: string;
  archivo?: string;
  pdf_paginas?: number[];
  paginas_pdf?: number[];
  paginas_impresas?: number[];
  [key: string]: unknown;
}

export interface EstadoNormalizacionV38 {
  definicion?: string;
  capacidades?: string;
  estandares_por_ciclo?: Partial<Record<CicloPrimaria, string>>;
  desempenos_por_grado_agrupado?: Partial<Record<GrupoGrados, string>>;
  desempenos_por_grupo_de_grados?: Partial<Record<GrupoGrados, string>>;
  [key: string]: unknown;
}

export interface CompetenciaCurricularV38 {
  id: string | number;
  area_id?: string | number;
  area?: string | number;
  nombre: string;
  fuente?: FuenteCurricularV38;
  paginas_con_estandares?: number[];
  paginas_con_desempenos?: number[];
  contenido_por_pagina?: unknown[];
  estado_normalizacion?: EstadoNormalizacionV38;
  paginas_por_ciclo?: Record<string, number[]>;
  paginas_por_grado?: Record<string, number[]>;
  definicion_oficial?: string;
  capacidades_oficiales: string[];
  estandares_por_ciclo: Partial<Record<CicloPrimaria, TextoPaginado[]>>;
  desempenos_por_grupo_de_grados: Partial<Record<GrupoGrados, RegistroDesempenoGrupo[]>>;
  revision_visual?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface AreaCurricularV38 {
  id: string;
  nombre: string;
  competencias: CompetenciaCurricularV38[];
}

export interface CatalogoCNEBV38 {
  metadata: MetadataCatalogo;
  areas: AreaCurricularV38[];
  competencias_transversales: CompetenciaCurricularV38[];
  control_calidad: Record<string, unknown>;
}

export interface ResultadoDesempenosGrado {
  competencia: CompetenciaCurricularV38;
  grado: GradoPrimaria;
  registros: Array<{
    pdfPage: number;
    paginaImpresa?: number;
    texto: string;
    columna?: string;
    compartidoPorFuente: boolean;
    encabezadoVerificado: boolean;
  }>;
  estado: 'disponible' | 'compartido_por_fuente' | 'sin_texto_individualizado_en_fuente';
}

const CATALOGO = catalogoJson as CatalogoCNEBV38;

const GRADO_A_CICLO: Record<GradoPrimaria, CicloPrimaria> = {
  '1.º': 'III',
  '2.º': 'III',
  '3.º': 'IV',
  '4.º': 'IV',
  '5.º': 'V',
  '6.º': 'V',
};

const GRADO_A_GRUPO: Record<GradoPrimaria, GrupoGrados> = {
  '1.º': '1-2',
  '2.º': '1-2',
  '3.º': '3-4',
  '4.º': '3-4',
  '5.º': '5-6',
  '6.º': '5-6',
};

function normalizarClave(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function gradoCanonico(grado: string | number): GradoPrimaria | undefined {
  const s = String(grado).trim().toLowerCase().replace('°', 'º');
  const n = s.match(/[1-6]/)?.[0];
  if (!n) return undefined;
  return `${n}.º` as GradoPrimaria;
}

function textoTieneDesempeno(texto?: string): boolean {
  if (!texto?.trim()) return false;
  const limpio = texto
    .replace(/DESEMPEÑOS?\s+DE\s+(PRIMER|SEGUNDO|TERCER|CUARTO|QUINTO|SEXTO)\s+GRADO/gi, '')
    .trim();
  // La longitud no demuestra que un fragmento sea un desempeño curricular.
  // Solo se acepta estructura de viñeta o la fórmula descriptiva reconocible.
  return /[•●▪]\s*\S/.test(limpio) ||
    /Cuando el estudiante/i.test(limpio);
}

export const CATALOGO_CNEB_V38 = CATALOGO;

export function obtenerMetadataCatalogo(): MetadataCatalogo {
  return CATALOGO.metadata;
}

export function listarAreasCurriculares(): AreaCurricularV38[] {
  return CATALOGO.areas;
}

export function listarCompetenciasTransversales(): CompetenciaCurricularV38[] {
  return CATALOGO.competencias_transversales;
}

export function listarTodasLasCompetencias(): CompetenciaCurricularV38[] {
  return [
    ...CATALOGO.areas.flatMap((area) => area.competencias),
    ...CATALOGO.competencias_transversales,
  ];
}

export function obtenerAreaCurricular(
  areaIdONombre: string,
): AreaCurricularV38 | undefined {
  const clave = normalizarClave(areaIdONombre);
  return CATALOGO.areas.find((area) =>
    normalizarClave(area.id) === clave || normalizarClave(area.nombre) === clave,
  );
}

export function obtenerCompetencia(
  areaIdONombre: string,
  competenciaIdONombre: string | number,
): CompetenciaCurricularV38 | undefined {
  const area = obtenerAreaCurricular(areaIdONombre);
  const clave = normalizarClave(String(competenciaIdONombre));
  return area?.competencias.find((competencia) =>
    String(competencia.id) === String(competenciaIdONombre) ||
    normalizarClave(competencia.nombre) === clave,
  );
}

export function obtenerCompetenciaTransversal(
  idONombre: string,
): CompetenciaCurricularV38 | undefined {
  const clave = normalizarClave(idONombre);
  return CATALOGO.competencias_transversales.find((competencia) =>
    competencia.id === idONombre || normalizarClave(competencia.nombre) === clave,
  );
}

export function obtenerCicloDeGrado(grado: string | number): CicloPrimaria | undefined {
  const canonico = gradoCanonico(grado);
  return canonico ? GRADO_A_CICLO[canonico] : undefined;
}

export function obtenerGrupoDeGrados(grado: string | number): GrupoGrados | undefined {
  const canonico = gradoCanonico(grado);
  return canonico ? GRADO_A_GRUPO[canonico] : undefined;
}

export function obtenerCapacidades(
  competencia: CompetenciaCurricularV38,
): string[] {
  return competencia.capacidades_oficiales ?? [];
}

export function obtenerEstandaresPorGrado(
  competencia: CompetenciaCurricularV38,
  grado: string | number,
): TextoPaginado[] {
  const ciclo = obtenerCicloDeGrado(grado);
  return ciclo ? competencia.estandares_por_ciclo?.[ciclo] ?? [] : [];
}

/**
 * Devuelve solo los segmentos de grado presentes en la fuente.
 * Si el PDF contiene un único bloque compartido, se conserva la marca
 * tipo_asignacion y no se inventa una división entre los dos grados.
 */
export function obtenerDesempenosPorGrado(
  competencia: CompetenciaCurricularV38,
  gradoEntrada: string | number,
): ResultadoDesempenosGrado | undefined {
  const grado = gradoCanonico(gradoEntrada);
  if (!grado) return undefined;

  const grupo = GRADO_A_GRUPO[grado];
  const registrosGrupo = competencia.desempenos_por_grupo_de_grados?.[grupo] ?? [];
  const registros: ResultadoDesempenosGrado['registros'] = [];

  for (const registro of registrosGrupo) {
    const segmento = registro.desempenos_segmentados_por_grado?.[grado];
    if (!segmento) continue;

    const texto = segmento.texto ?? segmento.bloques?.map((b) => b.texto).join('\n') ?? '';
    if (!textoTieneDesempeno(texto)) continue;

    const compartidoPorFuente =
      segmento.tipo_asignacion === 'compartido_por_fuente' ||
      segmento.tipo_asignacion === 'compartido';

    registros.push({
      pdfPage: registro.pdf_page,
      paginaImpresa: registro.pagina_impresa,
      texto,
      columna: segmento.columna,
      compartidoPorFuente,
      encabezadoVerificado: Boolean(registro.encabezado_grupo_verificado_en_pdf),
    });
  }

  const estado: ResultadoDesempenosGrado['estado'] =
    registros.length === 0
      ? 'sin_texto_individualizado_en_fuente'
      : registros.some((r) => r.compartidoPorFuente)
        ? 'compartido_por_fuente'
        : 'disponible';

  return { competencia, grado, registros, estado };
}

export function validarAreaCurricular(areaIdONombre: string): boolean {
  return Boolean(obtenerAreaCurricular(areaIdONombre));
}

export function validarCompetenciaCurricular(
  areaIdONombre: string,
  competenciaIdONombre: string | number,
): boolean {
  return Boolean(obtenerCompetencia(areaIdONombre, competenciaIdONombre));
}

/**
 * Construye contexto curricular compacto para inyectar en un prompt.
 * No genera desempeños: si la fuente no contiene segmento individualizado,
 * lo declara expresamente.
 */
export function construirContextoCurricular(
  params: {
    area: string;
    competencia?: string | number;
    grado: string | number;
  },
): string {
  const area = obtenerAreaCurricular(params.area);
  if (!area) {
    throw new Error(`Área curricular no reconocida en el catálogo CNEB v3.8: ${params.area}`);
  }

  const grado = gradoCanonico(params.grado);
  if (!grado) {
    throw new Error(`Grado de Primaria no válido: ${params.grado}`);
  }

  const competencias = params.competencia
    ? [obtenerCompetencia(area.id, params.competencia)].filter(
        (c): c is CompetenciaCurricularV38 => Boolean(c),
      )
    : area.competencias;

  if (params.competencia && competencias.length === 0) {
    throw new Error(
      `La competencia "${params.competencia}" no pertenece al área "${area.nombre}".`,
    );
  }

  return [
    `FUENTE CURRICULAR: Catálogo CNEB de Educación Primaria v3.8.`,
    `ÁREA: ${area.nombre}.`,
    `GRADO: ${grado} (Ciclo ${GRADO_A_CICLO[grado]}).`,
    ...competencias.flatMap((competencia) => {
      const desempenos = obtenerDesempenosPorGrado(competencia, grado);
      const estandares = obtenerEstandaresPorGrado(competencia, grado);
      const lineas = [
        `\nCOMPETENCIA: ${competencia.nombre}`,
        `DEFINICIÓN OFICIAL: ${competencia.definicion_oficial ?? 'No registrada en la fuente.'}`,
        `CAPACIDADES OFICIALES:\n${competencia.capacidades_oficiales.map((x) => `- ${x}`).join('\n')}`,
        `ESTÁNDAR DEL CICLO:\n${estandares.map((x) => x.texto).join('\n') || 'No registrado para este ciclo.'}`,
      ];

      if (desempenos?.registros.length) {
        lineas.push(
          `DESEMPEÑOS DE ${grado} SEGÚN LA FUENTE:\n${desempenos.registros
            .map((x) => `- ${x.texto}${x.compartidoPorFuente ? ' [BLOQUE COMPARTIDO POR LA FUENTE]' : ''}`)
            .join('\n')}`,
        );
      } else {
        lineas.push(
          `DESEMPEÑOS DE ${grado}: La fuente no proporciona un segmento individualizado recuperable para este grado y competencia. No inventar ni atribuir desempeños oficiales. Cualquier propuesta pedagógica adicional debe identificarse expresamente como propuesta de IA, no como cita del CNEB.`,
        );
      }
      return lineas;
    }),
  ].join('\n\n');
}

export function obtenerResumenIntegridadCatalogo() {
  return {
    version: CATALOGO.metadata.version,
    areas: CATALOGO.areas.length,
    competenciasDeArea: CATALOGO.areas.reduce(
      (total, area) => total + area.competencias.length,
      0,
    ),
    competenciasTransversales: CATALOGO.competencias_transversales.length,
    totalCompetencias:
      CATALOGO.areas.reduce((total, area) => total + area.competencias.length, 0) +
      CATALOGO.competencias_transversales.length,
    auditoriaSemantica: CATALOGO.control_calidad?.['resumen_auditoria_semantica'],
    auditoriaVisual: CATALOGO.metadata.auditoria_visual,
  };
}
