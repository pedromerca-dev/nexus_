/**
 * @file src/app/api/generar-documento/route.ts
 * @description API Route (Next.js 14+ App Router & Express Server Handler) restringida
 * exclusivamente a EDUCACIÓN PRIMARIA (1.° a 6.° Grado — Ciclos III, IV y V)
 * alineada al Programa Curricular de Educación Primaria (R.M. N.° 649-2016-MINEDU).
 * Soporta:
 * - PCA como Matriz Maestra de 8 Unidades Didácticas con lista ordenada de Sesiones Sugeridas.
 * - Generación curricular progresiva en cascada (PCA -> Unidad Didáctica -> Sesión de Aprendizaje).
 * - Regeneración inteligente contextualizada por rama (PCA, Unidad o Sesión).
 * - Manejo de errores 503 (UNAVAILABLE), retry con delay y fallback automático de modelos.
 */

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import OpenAI from 'openai';
import {
  AREAS_CURRICULARES_CNEB,
  buildMasterPedagogicalPrompt,
  ENFOQUES_TRANSVERSALES_OFICIALES_CNEB,
  GRADOS_CNEB,
  sanitizarDocumentoCurricular,
  seleccionarCompetenciaParaSesion,
} from '../../../lib/prompts.ts';
import {
  obtenerAreaCurricular,
  obtenerCompetencia,
  obtenerDesempenosPorGrado,
  obtenerEstandaresPorGrado,
  validarAreaCurricular,
} from '../../../lib/cneb-catalog.ts';

import type {
  DocumentoCurricularCNEB,
  ParametrosPlanificacionCNEB,
  SesionSugeridaItem,
  TipoDocumentoCurricular,
} from '../../../lib/prompts.ts';
import type {
  ContextPlanningInicialV1,
  ContextPlanningInputInicialV1,
} from '../../../lib/contracts/inicial/context-planning.types.ts';
import {
  formatAgesMonthsLabel,
  normalizeContextPlanningInput,
  validateContextPlanningInicialV1,
  validateContextPlanningPayload,
} from '../../../lib/contracts/inicial/context-planning.validator.ts';
import {
  buildContextPlanningPrompt,
  construirContingenciaPlanificacionContexto,
  SYSTEM_INSTRUCTION_INICIAL_CICLO_I,
} from '../../../lib/prompts/context-planning.prompt.ts';
import { getInicialCicloICatalogStatus } from '../../../lib/catalogs/inicial/catalog.adapter.ts';
import type { JardinPlanningInputV1 } from '../../../lib/contracts/inicial/jardin-planning.types.ts';
import { validateJardinPlanningPayload } from '../../../lib/contracts/inicial/jardin-planning.validator.ts';
import {
  buildInicialJardinPrompt,
  construirContingenciaInicialJardin,
  SYSTEM_INSTRUCTION_INICIAL_CICLO_II,
} from '../../../lib/prompts/inicial-jardin.prompt.ts';

export interface ValidacionResultado {
  valido: boolean;
  errores: string[];
  datos?: ParametrosPlanificacionCNEB;
}


type AreaMetodologica = (typeof AREAS_CURRICULARES_CNEB)[number];

/**
 * Resuelve primero el área oficial del catálogo v3.8. Para áreas que no estaban
 * en el catálogo metodológico histórico, crea un adaptador mínimo usando datos
 * curriculares de la fuente; no inventa procesos didácticos específicos.
 */
function resolverAreaMetodologica(areaSolicitada: string): AreaMetodologica {
  const areaFuente = obtenerAreaCurricular(areaSolicitada);
  if (!areaFuente) {
    return { area: areaSolicitada, enfoqueArea: 'Enfoque pedagógico contextualizado al nivel educativo indicado por el docente.', procesosDidacticosPrimaria: ['Organizar inicio, desarrollo y cierre con estrategias pertinentes al nivel, propósito y contexto.'], materialesMineduPrimaria: ['Seleccionar materiales y recursos adecuados a la edad, área y contexto.'], competencias: [] };
  }

  const areaHistorica = AREAS_CURRICULARES_CNEB.find(
    (item) => item.area.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() ===
      areaFuente.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  );
  if (areaHistorica) return areaHistorica;

  return {
    area: areaFuente.nombre,
    enfoqueArea: 'Aplicar el enfoque del área establecido en el Programa Curricular de Educación Primaria; verificar su concreción en la planificación docente.',
    procesosDidacticosPrimaria: ['Seleccionar y secuenciar procesos didácticos pertinentes a cada competencia, sin atribuir una secuencia no documentada como oficial.'],
    materialesMineduPrimaria: ['Seleccionar materiales y recursos pertinentes al propósito, grado y contexto; verificar disponibilidad en la institución educativa.'],
    competencias: areaFuente.competencias.map((competencia) => {
      const estandares = {
        'Ciclo III': competencia.estandares_por_ciclo?.III?.map((x) => x.texto).join(' ') || 'No registrado en la fuente para este ciclo.',
        'Ciclo IV': competencia.estandares_por_ciclo?.IV?.map((x) => x.texto).join(' ') || 'No registrado en la fuente para este ciclo.',
        'Ciclo V': competencia.estandares_por_ciclo?.V?.map((x) => x.texto).join(' ') || 'No registrado en la fuente para este ciclo.',
      };
      return {
        nombre: competencia.nombre,
        capacidades: competencia.capacidades_oficiales ?? [],
        procesosDidacticosCompetencia: ['Definir la secuencia didáctica a partir de la competencia, propósito y orientaciones curriculares del área; no presentarla como cita oficial si no está documentada.'],
        estandaresPorCiclo: estandares,
      };
    }),
  };
}

/**
 * Configuración del Sistema de Respaldo Inteligente Multi-Proveedor (5 Prioridades):
 * - Prioridad 1 (Google Gemini): Máximo 30 segundos (30000ms) con "gemini-3.8-flash"
 * - Prioridad 2 (Groq API): Máximo 15 segundos por modelo (15000ms) en "https://api.groq.com/openai/v1" con "openai/gpt-oss-120b" y "openai/gpt-oss-20b"
 * - Prioridad 3 (OpenRouter API): Máximo 20 segundos (20000ms) con "openrouter/free" y headers 'HTTP-Referer' y 'X-Title': 'CNEB Planificador'
 * - Prioridad 4 (OpenAI API - Último recurso de IA): ÚNICAMENTE modelo "gpt-5.4-mini" con máximo 25 segundos (25000ms), sin reintentos ante insufficient_quota / saldo insuficiente
 * - Prioridad 5 (Contingencia Local CNEB): Generación estructurada local alineada al CNEB si todos los proveedores externos fallan.
 */
export const MODELO_PRINCIPAL_GEMINI = 'gemini-3.8-flash';
export const MODELOS_GEMINI_NIVEL_1 = ['gemini-3.8-flash'] as const;

export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
export const MODELO_GROQ_PRINCIPAL = 'openai/gpt-oss-120b';
export const MODELO_GROQ_SECUNDARIO = 'openai/gpt-oss-20b';
export const MODELO_GROQ_LLAMA = MODELO_GROQ_PRINCIPAL;
export const MODELO_GROQ_RESPALDO = MODELO_GROQ_SECUNDARIO;
export const MODELOS_GROQ_NIVEL_2 = [
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
] as const;

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
export const MODELO_OPENROUTER_PRINCIPAL = 'openrouter/free';
export const MODELOS_OPENROUTER_NIVEL_3 = [
  'openrouter/free',
] as const;

export const OPENAI_MODEL = 'gpt-5.4-mini';
export const MODELO_OPENAI_PRINCIPAL = 'gpt-5.4-mini';
export const MODELOS_OPENAI_NIVEL_4 = ['gpt-5.4-mini'] as const;

export const TIMEOUT_GEMINI_NIVEL_1_MS = 30_000;
export const TIMEOUT_GROQ_POR_MODELO_MS = 15_000;
export const TIMEOUT_PROVEEDOR_SECUNDARIO_MS = 15_000;
export const TIMEOUT_OPENROUTER_MS = 20_000;
export const TIMEOUT_OPENAI_MS = 25_000;
export const OPENAI_TIMEOUT_MS = 25_000;
export const TIMEOUT_GLOBAL_GENERACION_MS = 105_000;

/**
 * Estado en memoria para evitar llamadas innecesarias a OpenAI cuando la API reportó
 * previamente `insufficient_quota`, saldo insuficiente o límite de gasto alcanzado.
 */
let openaiSinCreditosDetectado = false;

export function resetEstadoCreditosOpenAI(sinCreditos: boolean = false): void {
  openaiSinCreditosDetectado = sinCreditos;
}

export function obtenerEstadoCreditosOpenAI(): boolean {
  return openaiSinCreditosDetectado;
}

export function esErrorSinCreditosOpenAI(error: unknown): boolean {
  if (!error) return false;
  const errObj = error as {
    status?: number | string;
    code?: number | string;
    type?: string;
    message?: string;
    error?: {
      code?: number | string;
      type?: string;
      message?: string;
    };
  } | null;

  const status = String(errObj?.status ?? '');
  const code = String(errObj?.code ?? errObj?.error?.code ?? '').toLowerCase();
  const type = String(errObj?.type ?? errObj?.error?.type ?? '').toLowerCase();
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : typeof errObj?.error?.message === 'string'
      ? errObj.error.message
      : String(error);
  const texto = `${status} ${code} ${type} ${rawMessage}`.toLowerCase();

  return (
    status === '402' ||
    code === 'insufficient_quota' ||
    code === 'billing_hard_limit_reached' ||
    type === 'insufficient_quota' ||
    texto.includes('insufficient_quota') ||
    texto.includes('insufficient credits') ||
    texto.includes('saldo insuficiente') ||
    texto.includes('límite de gasto') ||
    texto.includes('limite de gasto') ||
    texto.includes('billing_hard_limit_reached') ||
    texto.includes('spending limit') ||
    texto.includes('exceeded your current quota') ||
    texto.includes('check your plan and billing details')
  );
}

export const MENSAJE_ALTA_DEMANDA_IA_503 =
  'Todos los proveedores de IA se encuentran saturados. Por favor, reintenta en unos segundos.';

export interface DiagnosticoClavesProveedores {
  GEMINI: string;
  GROQ: string;
  OPENROUTER: string;
  OPENAI?: string;
}

export class ErrorAltaDemandaIA extends Error {
  status: number;
  debugError: string;
  diagnosticoClaves?: DiagnosticoClavesProveedores;
  constructor(
    message: string = MENSAJE_ALTA_DEMANDA_IA_503,
    debugError: string = '',
    diagnosticoClaves?: DiagnosticoClavesProveedores
  ) {
    super(message);
    this.name = 'ErrorAltaDemandaIA';
    this.status = 503;
    this.debugError = debugError;
    this.diagnosticoClaves = diagnosticoClaves;
  }
}

/**
 * Extrae el motivo exacto de fallo de un proveedor (error.status, error.message y causa clasificada)
 * y lo registra como advertencia controlada en la consola del servidor para continuar el flujo de respaldo.
 */
export function registrarErrorProveedorConsola(
  proveedor: 'GEMINI' | 'GROQ' | 'OPENROUTER' | 'OPENAI',
  modelo: string,
  error: unknown
): { status: number | string; message: string; causa: string; resumen: string } {
  const errObj = error as {
    status?: number | string;
    statusCode?: number | string;
    code?: number | string;
    message?: string;
    error?: { message?: string; code?: number | string; status?: string };
  } | null;

  const status =
    errObj?.status ??
    errObj?.statusCode ??
    errObj?.code ??
    errObj?.error?.code ??
    errObj?.error?.status ??
    'SIN_STATUS';

  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : typeof errObj?.error?.message === 'string'
      ? errObj.error.message
      : String(error);

  const message = rawMessage.replace(/\s+/g, ' ').trim();
  const upper = `${status} ${message}`.toUpperCase();

  let causa = 'error de proveedor';
  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('INVALID API KEY') ||
    upper.includes('INVALID_API_KEY') ||
    upper.includes('INCORRECT API KEY') ||
    upper.includes('UNAUTHORIZED') ||
    String(status) === '401' ||
    (String(status) === '400' && upper.includes('KEY'))
  ) {
    causa = 'invalid API key (clave inválida o revocada)';
  } else if (String(status) === '403' || upper.includes('FORBIDDEN') || upper.includes('PERMISSION_DENIED')) {
    causa = 'permission denied / clave sin permisos (403)';
  } else if (
    String(status) === '402' ||
    esErrorSinCreditosOpenAI(error) ||
    upper.includes('INSUFFICIENT_QUOTA') ||
    upper.includes('INSUFFICIENT') ||
    upper.includes('CREDITS') ||
    upper.includes('SALDO INSUFICIENTE') ||
    upper.includes('LIMITE DE GASTO') ||
    upper.includes('LÍMITE DE GASTO') ||
    upper.includes('SPENDING LIMIT') ||
    upper.includes('BILLING_HARD_LIMIT_REACHED')
  ) {
    causa = 'insufficient_quota / saldo insuficiente o límite de gasto';
  } else if (
    String(status) === '429' ||
    upper.includes('QUOTA') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('RATE LIMIT') ||
    upper.includes('RATE_LIMIT')
  ) {
    causa = 'quota exceeded / rate limit alcanzado (429)';
  } else if (String(status) === '404' || upper.includes('NOT FOUND') || upper.includes('NO ENDPOINTS') || upper.includes('DOES NOT EXIST')) {
    causa = 'model not found / endpoint no disponible (404)';
  } else if (
    String(status) === '503' ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED')
  ) {
    causa = 'service unavailable / servidor saturado (503)';
  }

  console.warn(
    `[CNEB Aviso] Conmutando desde ${proveedor} (modelo: "${modelo}") -> status=${status} | causa=${causa}`
  );

  const resumen = `[${modelo}] status=${status} (${causa}): ${message.slice(0, 180)}`;
  return { status, message, causa, resumen };
}

/**
 * Convierte cualquier error técnico del backend o SDK en un mensaje formateado y comprensible para el docente
 */
export function formatearMensajeErrorAmigable(error: unknown): string {
  if (!error) {
    return MENSAJE_ALTA_DEMANDA_IA_503;
  }
  if (error instanceof ErrorAltaDemandaIA) {
    return error.message;
  }
  const raw = error instanceof Error ? error.message : String(error);
  const upper = raw.toUpperCase();
  if (
    upper.includes('503') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED') ||
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('RATE LIMIT') ||
    upper.includes('ABORT') ||
    upper.includes('TIMEOUT')
  ) {
    return MENSAJE_ALTA_DEMANDA_IA_503;
  }
  return MENSAJE_ALTA_DEMANDA_IA_503;
}

/**
 * Utilidad de pausa asíncrona con Exponential Backoff (2000ms -> 4000ms)
 */
export async function esperarDelay(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

/**
 * Ejecuta una promesa envuelta con Promise.race y un AbortController individual
 * para aplicar un timeout estricto por proveedor (ej. 10 segundos en Gemini Nivel 1)
 * sin abortar los niveles de respaldo posteriores.
 */
export function ejecutarConTimeout<T>(
  promesa: Promise<T>,
  timeoutMs: number,
  etiquetaProveedor: string = 'Proveedor IA',
  abortController?: AbortController
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const promesaTimeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      if (abortController && !abortController.signal.aborted) {
        abortController.abort();
      }
      const errorTimeout = new Error(
        `Timeout de ${timeoutMs}ms excedido en ${etiquetaProveedor} (503/timeout)`
      ) as Error & { status?: number };
      errorTimeout.status = 503;
      reject(errorTimeout);
    }, timeoutMs);
  });

  return Promise.race([promesa, promesaTimeout]).finally(() => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  });
}

/**
 * Detecta si un error devuelto por el SDK o la red corresponde a un estado 503 (UNAVAILABLE),
 * 429 (RESOURCE_EXHAUSTED), timeout de AbortController o sobrecarga temporal del modelo.
 */
export function esErrorServicioNoDisponible(error: unknown): boolean {
  if (!error) return false;
  if (error instanceof ErrorAltaDemandaIA) return true;
  const textoError =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : JSON.stringify(error);
  const normalizado = textoError.toUpperCase();
  return (
    normalizado.includes('503') ||
    normalizado.includes('UNAVAILABLE') ||
    normalizado.includes('OVERLOADED') ||
    normalizado.includes('429') ||
    normalizado.includes('RESOURCE_EXHAUSTED') ||
    normalizado.includes('RATE LIMIT') ||
    normalizado.includes('TEMPORARILY UNAVAILABLE') ||
    normalizado.includes('ABORT') ||
    normalizado.includes('TIMEOUT') ||
    normalizado.includes('FETCH FAILED')
  );
}

/**
 * Valida rigurosamente que el payload pertenezca a Educación Primaria (1.° a 6.° grado)
 */
export function validarPayloadCurricular(body: unknown): ValidacionResultado {
  const errores: string[] = [];

  if (!body || typeof body !== 'object') {
    return {
      valido: false,
      errores: ['El cuerpo de la solicitud debe ser un objeto JSON válido.'],
    };
  }

  const raw = body as Record<string, unknown>;

  const nivel = raw.nivel === 'Inicial' || raw.nivel === 'Secundaria' ? raw.nivel : 'Primaria';
  const grado = typeof raw.grado === 'string' ? raw.grado.trim() : '';
  const area = typeof raw.area === 'string' ? raw.area.trim() : '';
  const periodo = typeof raw.periodo === 'string' ? raw.periodo.trim() : '';
  const diagnostico = typeof raw.diagnostico === 'string' ? raw.diagnostico.trim() : '';
  const contexto = typeof raw.contexto === 'string' ? raw.contexto.trim() : '';

  const gradosPrimariaPermitidos = GRADOS_CNEB.map((g) => g.valor);
  if (!grado || (nivel === 'Primaria' && !gradosPrimariaPermitidos.includes(grado))) {
    errores.push(
      `El campo "grado" debe pertenecer exclusivamente a Educación Primaria (${gradosPrimariaPermitidos.join(
        ', '
      )}).`
    );
  }

  if (!area || area.length < 3) {
    errores.push('El campo "area" curricular de Educación Primaria es obligatorio.');
  } else if (nivel === 'Primaria' && !validarAreaCurricular(area)) {
    errores.push(`El área "${area}" no pertenece al catálogo CNEB v3.8 de Educación Primaria. Verifica el nombre del área.`);
  }
  if (!periodo || periodo.length < 3) {
    errores.push('El campo "periodo" lectivo es obligatorio (ej. "Año Lectivo 2026 - I Bimestre").');
  }
  if (!diagnostico || diagnostico.length < 20) {
    errores.push(
      'El campo "diagnostico" debe describir las necesidades de aprendizaje del aula de primaria con al menos 20 caracteres.'
    );
  }
  if (!contexto || contexto.length < 20) {
    errores.push(
      'El campo "contexto" sociocultural debe describirse con al menos 20 caracteres.'
    );
  }

  const tiposPermitidos: TipoDocumentoCurricular[] = ['PCA', 'UNIDAD', 'SESION'];
  const tipoDocumento: TipoDocumentoCurricular =
    typeof raw.tipoDocumento === 'string' &&
    tiposPermitidos.includes(raw.tipoDocumento as TipoDocumentoCurricular)
      ? (raw.tipoDocumento as TipoDocumentoCurricular)
      : 'PCA';

  if (errores.length > 0) {
    return { valido: false, errores };
  }

  let sesionesSugeridasContexto: SesionSugeridasList | undefined;
  type SesionSugeridasList = SesionSugeridaItem[];
  if (Array.isArray(raw.sesionesSugeridasContexto)) {
    sesionesSugeridasContexto = raw.sesionesSugeridasContexto
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => ({
        numero: typeof item.numero === 'string' ? item.numero : `Sesión ${idx + 1}`,
        titulo: typeof item.titulo === 'string' ? item.titulo : `Sesión de Aprendizaje ${idx + 1}`,
        proposito:
          typeof item.proposito === 'string'
            ? item.proposito
            : 'Desarrollar competencias del área mediante procesos didácticos activos.',
        duracion: typeof item.duracion === 'string' ? item.duracion : '90 minutos',
      }));
  }

  return {
    valido: true,
    errores: [],
    datos: {
      tipoDocumento,
      nivel,
      grado,
      area,
      periodo,
      diagnostico,
      contexto: `${contexto}\n\nNIVEL EDUCATIVO SOLICITADO: ${nivel}. Adapta vocabulario, actividades, evaluación, recursos y expectativas al nivel y grado/edad indicados. Esta es una propuesta pedagógica general; no atribuyas competencias ni desempeños como citas oficiales auditadas.`,
      institucion:
        typeof raw.institucion === 'string' && raw.institucion.trim()
          ? raw.institucion.trim()
          : 'I.E. N.° 1145 República de Colombia',
      dre:
        typeof raw.dre === 'string' && raw.dre.trim()
          ? raw.dre.trim()
          : 'DRE Lima Metropolitana',
      ugel:
        typeof raw.ugel === 'string' && raw.ugel.trim()
          ? raw.ugel.trim()
          : 'UGEL 05',
      docente:
        typeof raw.docente === 'string' && raw.docente.trim()
          ? raw.docente.trim()
          : 'Docente de Aula de Educación Primaria',
      director:
        typeof raw.director === 'string' && raw.director.trim()
          ? raw.director.trim()
          : 'Dirección Pedagógica de Primaria',
      tituloPersonalizado:
        typeof raw.tituloPersonalizado === 'string' && raw.tituloPersonalizado.trim()
          ? raw.tituloPersonalizado.trim()
          : undefined,
      detallesDocumento: (() => {
        const d = raw.detallesDocumento;
        if (!d || typeof d !== 'object') return undefined;
        const fuente = d as Record<string, unknown>;
        const salida: NonNullable<ParametrosPlanificacionCNEB['detallesDocumento']> = {};
        const claves = ['titulo', 'situacionSignificativa', 'proposito', 'duracion', 'producto', 'criteriosEvaluacion', 'evidencia', 'instrumento', 'recursos'] as const;
        for (const clave of claves) {
          if (typeof fuente[clave] === 'string' && fuente[clave].trim()) salida[clave] = fuente[clave].trim();
        }
        return Object.keys(salida).length ? salida : undefined;
      })(),
      unidadNumero:
        typeof raw.unidadNumero === 'number' && Number.isFinite(raw.unidadNumero)
          ? raw.unidadNumero
          : undefined,
      sesionNumero:
        typeof raw.sesionNumero === 'number' && Number.isFinite(raw.sesionNumero)
          ? raw.sesionNumero
          : undefined,
      instruccionRegeneracion:
        typeof raw.instruccionRegeneracion === 'string' && raw.instruccionRegeneracion.trim()
          ? raw.instruccionRegeneracion.trim()
          : undefined,
      sesionesSugeridasContexto,
      contextoContinuidadRama:
        typeof raw.contextoContinuidadRama === 'string' && raw.contextoContinuidadRama.trim()
          ? raw.contextoContinuidadRama.trim()
          : undefined,
      matrizCurricularUnidadPadre: (() => {
        const matriz: any = raw.matrizCurricularUnidadPadre;
        if (!matriz || typeof matriz !== 'object' || !Array.isArray(matriz.propositosAprendizaje) || matriz.propositosAprendizaje.length === 0) return undefined;
        const propositosAprendizaje = matriz.propositosAprendizaje
          .filter((item: any) => item && typeof item.competencia === 'string' && Array.isArray(item.capacidades))
          .map((item: any) => ({
            competencia: String(item.competencia).trim(),
            capacidades: item.capacidades.filter((v: unknown) => typeof v === 'string' && v.trim()).map((v: string) => v.trim()),
            estandarCiclo: typeof item.estandarCiclo === 'string' ? item.estandarCiclo.trim() : '',
            desempenosPrecisados: Array.isArray(item.desempenosPrecisados) ? item.desempenosPrecisados.filter((v: unknown) => typeof v === 'string' && v.trim()) : [],
            criteriosEvaluacion: Array.isArray(item.criteriosEvaluacion) ? item.criteriosEvaluacion.filter((v: unknown) => typeof v === 'string' && v.trim()) : [],
            evidenciaAprendizaje: typeof item.evidenciaAprendizaje === 'string' ? item.evidenciaAprendizaje.trim() : '',
            instrumentoEvaluacion: typeof item.instrumentoEvaluacion === 'string' ? item.instrumentoEvaluacion.trim() : '',
          }));
        return propositosAprendizaje.length ? {
          unidadNumero: Number(matriz.unidadNumero) || 1,
          tituloUnidad: typeof matriz.tituloUnidad === 'string' ? matriz.tituloUnidad.trim() : '',
          propositosAprendizaje,
        } : undefined;
      })(),
    },
  };
}

/**
 * Esquema JSON estricto (@google/genai Type) para Educación Primaria
 */
const CNEB_PRIMARIA_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    codigoNormativo: {
      type: Type.STRING,
      description:
        'Referencia normativa oficial de Educación Primaria Minedu (ej. R.M. N.° 649-2016-MINEDU · R.M. N.° 587-2023-MINEDU)',
    },
    tituloDocumento: {
      type: Type.STRING,
      description:
        'Título oficial y contextualizado de la PCA, Unidad Didáctica o Sesión de Aprendizaje de Educación Primaria',
    },
    datosInformativos: {
      type: Type.OBJECT,
      properties: {
        dre: { type: Type.STRING },
        ugel: { type: Type.STRING },
        institucionEducativa: { type: Type.STRING },
        nivel: { type: Type.STRING },
        ciclo: { type: Type.STRING },
        gradoYSeccion: { type: Type.STRING },
        areaCurricular: { type: Type.STRING },
        periodoLectivo: { type: Type.STRING },
        duracionEstimada: { type: Type.STRING },
        docenteResponsable: { type: Type.STRING },
        directorIE: { type: Type.STRING },
      },
      required: [
        'dre',
        'ugel',
        'institucionEducativa',
        'nivel',
        'ciclo',
        'gradoYSeccion',
        'areaCurricular',
        'periodoLectivo',
        'duracionEstimada',
        'docenteResponsable',
        'directorIE',
      ],
    },
    descripcionGeneralYCaracterizacion: {
      type: Type.STRING,
      description:
        'Párrafo técnico-pedagógico detallado sobre el enfoque del área en Educación Primaria, desarrollo evolutivo de los niños y niñas del ciclo (III, IV o V), caracterización según el diagnóstico y uso de materiales concretos Minedu.',
    },
    situacionSignificativa: {
      type: Type.OBJECT,
      properties: {
        contextoReal: {
          type: Type.STRING,
          description:
            'Descripción narrativa y situada de la realidad escolar y comunitaria cercana a los niños y niñas de primaria.',
        },
        retoPedagogico: {
          type: Type.STRING,
          description:
            'Preguntas retadoras abiertas formuladas en lenguaje motivador para niños y niñas de primaria.',
        },
        productoIntegrador: {
          type: Type.STRING,
          description:
            'Evidencia o producción tangible e integradora que elaborarán los estudiantes de primaria.',
        },
      },
      required: ['contextoReal', 'retoPedagogico', 'productoIntegrador'],
    },
    propositosAprendizaje: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          competencia: { type: Type.STRING },
          capacidades: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          estandarCiclo: { type: Type.STRING },
          desempenosPrecisados: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          criteriosEvaluacion: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          evidenciaAprendizaje: { type: Type.STRING },
          instrumentoEvaluacion: { type: Type.STRING },
        },
        required: [
          'competencia',
          'capacidades',
          'estandarCiclo',
          'desempenosPrecisados',
          'criteriosEvaluacion',
          'evidenciaAprendizaje',
          'instrumentoEvaluacion',
        ],
      },
    },
    competenciasTransversales: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          competencia: { type: Type.STRING },
          capacidad: { type: Type.STRING },
          desempenoContextualizado: { type: Type.STRING },
        },
        required: ['competencia', 'capacidad', 'desempenoContextualizado'],
      },
    },
    enfoquesTransversales: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          enfoque: { type: Type.STRING },
          valor: { type: Type.STRING },
          actitudesObservables: { type: Type.STRING },
        },
        required: ['enfoque', 'valor', 'actitudesObservables'],
      },
    },
    secuenciaDidactica: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          numero: { type: Type.STRING },
          titulo: { type: Type.STRING },
          duracion: { type: Type.STRING },
          faseOMomento: {
            type: Type.STRING,
            description:
              'Bimestre/Unidad en PCA (Unidad 1 a Unidad 8), Semana/Sesión en Unidad Didáctica, o Momento Pedagógico (INICIO / DESARROLLO / CIERRE) en Sesión de Primaria',
          },
          proposito: {
            type: Type.STRING,
            description:
              'Propósito pedagógico de la Unidad Didáctica (en PCA), de la Sesión (en Unidad) o del Momento (en Sesión)',
          },
          actividadesEstrategicas: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recursosEducativos: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          productoOEvidencia: { type: Type.STRING },
          sesionesSugeridas: {
            type: Type.ARRAY,
            description:
              'En la PCA (Matriz Maestra), lista ordenada de Sesiones Sugeridas para cada Unidad Didáctica con su número, título, propósito y duración.',
            items: {
              type: Type.OBJECT,
              properties: {
                numero: { type: Type.STRING },
                titulo: { type: Type.STRING },
                proposito: { type: Type.STRING },
                duracion: { type: Type.STRING },
              },
              required: ['numero', 'titulo', 'proposito', 'duracion'],
            },
          },
        },
        required: [
          'numero',
          'titulo',
          'duracion',
          'faseOMomento',
          'actividadesEstrategicas',
          'recursosEducativos',
          'productoOEvidencia',
        ],
      },
    },
    orientacionesEvaluacion: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          tipoEvaluacion: {
            type: Type.STRING,
            description: 'Diagnóstica, Formativa o Sumativa',
          },
          orientacionPedagogica: { type: Type.STRING },
          tecnicasEInstrumentos: { type: Type.STRING },
        },
        required: ['tipoEvaluacion', 'orientacionPedagogica', 'tecnicasEInstrumentos'],
      },
    },
    materialesYBibliografia: {
      type: Type.OBJECT,
      properties: {
        paraElDocente: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        paraElEstudiante: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: ['paraElDocente', 'paraElEstudiante'],
    },
  },
  required: [
    'codigoNormativo',
    'tituloDocumento',
    'datosInformativos',
    'descripcionGeneralYCaracterizacion',
    'situacionSignificativa',
    'propositosAprendizaje',
    'competenciasTransversales',
    'enfoquesTransversales',
    'secuenciaDidactica',
    'orientacionesEvaluacion',
    'materialesYBibliografia',
  ],
};

const SYSTEM_INSTRUCTION_PRIMARIA =
  'Actúa como un Asistente Pedagógico experto en Educación Primaria del Ministerio de Educación del Perú (Minedu) y en el Programa Curricular de Educación Primaria (R.M. N.° 649-2016-MINEDU) para los Ciclos III, IV y V. Responde siempre de forma directa, empática, clara y natural para el docente de aula, comenzando directamente con el contenido pedagógico solicitado sin introducciones robóticas ni frases como "te habla CNEB". Diseñas Planificaciones Curriculares Anuales (PCA como Matriz Maestra de 8 Unidades con Sesiones Sugeridas), Unidades Didácticas y Sesiones de Aprendizaje con procesos didácticos oficiales, materiales concretos Minedu y evaluación formativa (R.V.M. N.° 094-2020-MINEDU).';

/**
 * Construye el catálogo maestro de 8 Unidades Didácticas con su lista ordenada de Sesiones Sugeridas
 * contextualizadas al área, grado, diagnóstico y contexto del aula.
 */
function construirCatalogo8UnidadesPCA(
  gradoValor: string,
  areaNombre: string,
  procesosTexto: string,
  materialesTexto: string
) {
  const definicionesBase = [
    {
      num: 1,
      bimestre: 'I Bimestre — Unidad 1',
      duracion: '5 semanas',
      titulo: `Nos reencontramos y diagnosticamos nuestros saberes en ${areaNombre} acordando normas de convivencia`,
      proposito: `Diagnosticar el nivel de logro de las competencias de ${areaNombre} en ${gradoValor} y fortalecer la convivencia escolar.`,
      producto: `Portafolio diagnóstico y cartel de compromisos de aprendizaje en ${areaNombre}.`,
      sesiones: [
        {
          numero: 'Sesión 1',
          titulo: `Dialogamos sobre nuestro retorno a clases y exploramos el reto de la unidad en ${areaNombre}`,
          proposito: `Comprender la situación significativa de la unidad, movilizar saberes previos y consensuar acuerdos de convivencia.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 2',
          titulo: `Resolvemos situaciones diagnósticas de ${areaNombre} empleando materiales concretos del aula`,
          proposito: `Aplicar estrategias iniciales de ${areaNombre} manipulando material concreto y organizando información relevante.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 3',
          titulo: `Elaboramos y revisamos nuestras primeras producciones de ${areaNombre} en equipos colaborativos`,
          proposito: `Construir y mejorar evidencias iniciales de ${areaNombre} aplicando criterios de evaluación formativa.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 4',
          titulo: `Socializamos nuestras metas de aprendizaje de ${areaNombre} y evaluamos nuestros acuerdos`,
          proposito: `Sustentar los avances logrados en la unidad y asumir compromisos de mejora continua para el año escolar.`,
          duracion: '90 minutos',
        },
      ],
    },
    {
      num: 2,
      bimestre: 'I Bimestre — Unidad 2',
      duracion: '5 semanas',
      titulo: `Cuidamos nuestra salud y el ambiente escolar aplicando competencias de ${areaNombre}`,
      proposito: `Movilizar las capacidades de ${areaNombre} para analizar y proponer acciones de cuidado ambiental en la escuela.`,
      producto: `Propuesta estudiantil ilustrada de ${areaNombre} para el cuidado de los espacios escolares.`,
      sesiones: [
        {
          numero: 'Sesión 1',
          titulo: `Analizamos situaciones reales sobre el cuidado del entorno escolar desde ${areaNombre}`,
          proposito: `Comprender la problemática ambiental del aula y escuela aplicando procesos didácticos de ${areaNombre}.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 2',
          titulo: `Organizamos información y aplicamos estrategias de ${areaNombre} con apoyo de fichas Minedu`,
          proposito: `Utilizar recursos estructurados del Minedu para contrastar datos y plantear alternativas de solución.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 3',
          titulo: `Diseñamos y revisamos nuestra propuesta de cuidado ambiental en ${areaNombre}`,
          proposito: `Elaborar en equipos el borrador y versión mejorada de la evidencia integradora con retroalimentación descriptiva.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 4',
          titulo: `Presentamos nuestras propuestas de cuidado ambiental y evaluamos nuestros avances`,
          proposito: `Comunicar y sustentar los productos elaborados en equipo aplicando criterios de evaluación formativa.`,
          duracion: '90 minutos',
        },
      ],
    },
    {
      num: 3,
      bimestre: 'II Bimestre — Unidad 3',
      duracion: '5 semanas',
      titulo: `Valoramos los saberes y prácticas de nuestras familias desarrollando retos de ${areaNombre}`,
      proposito: `Integrar los saberes familiares y comunitarios en experiencias retadoras de ${areaNombre} con material concreto.`,
      producto: `Exposición y producción colaborativa de ${areaNombre} vinculada a los saberes familiares.`,
      sesiones: [
        {
          numero: 'Sesión 1',
          titulo: `Recogemos saberes de nuestras familias vinculados a ${areaNombre}`,
          proposito: `Relacionar las experiencias cotidianas del hogar con las competencias de ${areaNombre}.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 2',
          titulo: `Desarrollamos los procesos didácticos de ${areaNombre} manipulando material concreto`,
          proposito: `Elaborar representaciones y estrategias de ${areaNombre} con acompañamiento diferenciado.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 3',
          titulo: `Producimos y revisamos nuestras evidencias de ${areaNombre} mediante la coevaluación`,
          proposito: `Verificar el cumplimiento de los criterios de evaluación y mejorar las producciones grupales.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 4',
          titulo: `Socializamos nuestras producciones sobre saberes familiares y reflexionamos sobre lo aprendido`,
          proposito: `Exponer los trabajos finales de la unidad y realizar la metacognición del proceso seguido.`,
          duracion: '90 minutos',
        },
      ],
    },
    {
      num: 4,
      bimestre: 'II Bimestre — Unidad 4',
      duracion: '5 semanas',
      titulo: `Investigamos la diversidad cultural y natural de nuestra región desde el área de ${areaNombre}`,
      proposito: `Demostrar los avances del primer semestre en el Primer Día del Logro movilizando todas las competencias de ${areaNombre}.`,
      producto: `Feria y presentación de evidencias de ${areaNombre} por el Primer Día del Logro.`,
      sesiones: [
        {
          numero: 'Sesión 1',
          titulo: `Indagamos en diversas fuentes sobre las riquezas de nuestra localidad y región`,
          proposito: `Seleccionar y procesar información relevante sobre la comunidad aplicando estrategias de ${areaNombre}.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 2',
          titulo: `Resolvemos retos sobre la diversidad regional con soporte concreto y gráfico en ${areaNombre}`,
          proposito: `Aplicar procedimientos y capacidades de ${areaNombre} vinculados a la realidad regional.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 3',
          titulo: `Elaboramos y afinamos nuestro producto integrador de ${areaNombre} para el Día del Logro`,
          proposito: `Construir colaborativamente la evidencia de la unidad atendiendo las necesidades del diagnóstico.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 4',
          titulo: `Compartimos nuestros aprendizajes de ${areaNombre} con las familias en el Primer Día del Logro`,
          proposito: `Sustentar con autonomía los procedimientos y aprendizajes logrados en el primer semestre.`,
          duracion: '90 minutos',
        },
      ],
    },
    {
      num: 5,
      bimestre: 'III Bimestre — Unidad 5',
      duracion: '5 semanas',
      titulo: `Resolvemos situaciones retadoras sobre historia, patrimonio y emprendimiento local en ${areaNombre}`,
      proposito: `Fortalecer el pensamiento crítico y la resolución de problemas contextualizados en ${gradoValor}.`,
      producto: `Dossier práctico y galería de producciones de ${areaNombre} sobre la comunidad.`,
      sesiones: [
        {
          numero: 'Sesión 1',
          titulo: `Comprendemos el reto de la unidad y planificamos nuestras actividades en ${areaNombre}`,
          proposito: `Establecer la ruta de trabajo colaborativo para abordar la situación significativa del bimestre.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 2',
          titulo: `Aplicamos estrategias de ${areaNombre} utilizando el Cuaderno de Fichas Minedu`,
          proposito: `Consolidar los desempeños precisados de ${gradoValor} con mediación docente diferenciada.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 3',
          titulo: `Elaboramos y revisamos nuestro dossier de producciones sobre el patrimonio local`,
          proposito: `Sistematizar y corregir las evidencias producidas en equipo aplicando instrumentos formativos.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 4',
          titulo: `Socializamos nuestra galería de producciones y evaluamos el impacto en el aula`,
          proposito: `Reflexionar metacognitivamente sobre las estrategias empleadas y los logros alcanzados.`,
          duracion: '90 minutos',
        },
      ],
    },
    {
      num: 6,
      bimestre: 'III Bimestre — Unidad 6',
      duracion: '5 semanas',
      titulo: `Promovemos el uso responsable de los recursos y la biodiversidad mediante ${areaNombre}`,
      proposito: `Articular el enfoque ambiental y la indagación escolar con las competencias de ${areaNombre}.`,
      producto: `Maqueta, guía o proyecto aplicativo de ${areaNombre} para la conservación del entorno.`,
      sesiones: [
        {
          numero: 'Sesión 1',
          titulo: `Analizamos casos sobre el uso responsable del agua, energía y áreas verdes`,
          proposito: `Identificar causas y consecuencias del manejo de recursos locales desde ${areaNombre}.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 2',
          titulo: `Exploramos estrategias y materiales concretos de ${areaNombre} para proponer soluciones`,
          proposito: `Aplicar secuencialmente los procesos didácticos del área con apoyo de material estructurado Minedu.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 3',
          titulo: `Construimos y revisamos nuestro proyecto aplicativo de ${areaNombre} en equipos`,
          proposito: `Integrar los aprendizajes de la unidad en un producto tangible revisado con criterios claros.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 4',
          titulo: `Difundimos nuestras recomendaciones y evaluamos nuestro desempeño con rúbrica`,
          proposito: `Presentar evidencias claras y evaluar el progreso grupal e individual.`,
          duracion: '90 minutos',
        },
      ],
    },
    {
      num: 7,
      bimestre: 'IV Bimestre — Unidad 7',
      duracion: '5 semanas',
      titulo: `Ejercemos nuestra ciudadanía activa y derechos de la niñez a través de ${areaNombre}`,
      proposito: `Promover la deliberación, argumentación y toma de decisiones orientadas al bien común en ${gradoValor}.`,
      producto: `Asamblea y mural integrador de ${areaNombre} sobre ciudadanía y buen trato.`,
      sesiones: [
        {
          numero: 'Sesión 1',
          titulo: `Reflexionamos sobre los derechos y deberes de los niños y niñas en nuestra escuela`,
          proposito: `Analizar situaciones de convivencia escolar movilizando capacidades de ${areaNombre}.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 2',
          titulo: `Indagamos y organizamos argumentos sólidos desde el área de ${areaNombre}`,
          proposito: `Sustentar ideas y soluciones utilizando fuentes confiables, material concreto y representaciones claras.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 3',
          titulo: `Elaboramos y revisamos nuestro mural integrador sobre ciudadanía y buen trato`,
          proposito: `Producir colaborativamente textos o representaciones de ${areaNombre} verificando su coherencia.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 4',
          titulo: `Participamos en un plenario escolar compartiendo nuestras producciones`,
          proposito: `Deliberar y llegar a consensos democráticos respetando la diversidad de opiniones.`,
          duracion: '90 minutos',
        },
      ],
    },
    {
      num: 8,
      bimestre: 'IV Bimestre — Unidad 8',
      duracion: '4 semanas',
      titulo: `Sistematizamos y demostramos nuestros logros anuales de ${areaNombre} en el Día del Logro`,
      proposito: `Evaluar integralmente el nivel de logro del estándar del ciclo en ${areaNombre} al cierre del año escolar.`,
      producto: `Portafolio final y exposición integral de logros de ${areaNombre} ante la comunidad educativa.`,
      sesiones: [
        {
          numero: 'Sesión 1',
          titulo: `Seleccionamos y organizamos las mejores evidencias de nuestro portafolio de ${areaNombre}`,
          proposito: `Revisar reflexivamente los trabajos realizados durante el año escolar identificando progresos.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 2',
          titulo: `Resolvemos retos integradores de ${areaNombre} demostrando el logro del estándar del ciclo`,
          proposito: `Consolidar las capacidades de ${areaNombre} mediante actividades integradoras con material concreto.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 3',
          titulo: `Preparamos y ensayamos nuestra presentación final de ${areaNombre} en equipos`,
          proposito: `Elaborar recursos visuales y materiales de soporte para explicar lo aprendido con claridad.`,
          duracion: '90 minutos',
        },
        {
          numero: 'Sesión 4',
          titulo: `Exponemos nuestros logros en el Segundo Día del Logro y realizamos el balance anual`,
          proposito: `Comunicar con seguridad los aprendizajes alcanzados en ${gradoValor} y asumir metas futuras.`,
          duracion: '90 minutos',
        },
      ],
    },
  ];

  return definicionesBase.map((u) => ({
    numero: `Unidad ${u.num}`,
    titulo: u.titulo,
    duracion: u.duracion,
    faseOMomento: u.bimestre,
    proposito: u.proposito,
    actividadesEstrategicas: [
      `Aplicación secuencial de los procesos didácticos de ${areaNombre} (${procesosTexto}).`,
      ...u.sesiones.map((s) => `${s.numero}: ${s.titulo} (${s.duracion}) — Propósito: ${s.proposito}`),
    ],
    recursosEducativos: [
      materialesTexto,
      'Cuaderno de Fichas Minedu de Educación Primaria y Biblioteca de Aula',
    ],
    productoOEvidencia: u.producto,
    sesionesSugeridas: u.sesiones,
  }));
}


/** Resuelve datos de grado sin reutilizar silenciosamente el catálogo de Primaria. */
function resolverGradoSegunNivel(params: ParametrosPlanificacionCNEB): (typeof GRADOS_CNEB)[number] {
  const nivel = params.nivel ?? 'Primaria';
  const existente = GRADOS_CNEB.find((g) => g.valor === params.grado && g.nivel === nivel);
  if (existente) return existente;

  const grado = params.grado || (nivel === 'Inicial' ? '5 años' : `1.° de ${nivel}`);
  let ciclo: 'Ciclo III' | 'Ciclo IV' | 'Ciclo V' = 'Ciclo III';
  let edadesReferencia = 'Edad referencial según el grado';
  let descripcionCiclo = 'Propuesta pedagógica general contextualizada al nivel y características del grupo.';
  if (nivel === 'Inicial') {
    ciclo = 'Ciclo III';
    edadesReferencia = grado.includes('3') ? '3 años' : grado.includes('4') ? '4 años' : '5 años';
    descripcionCiclo = 'Desarrollo infantil, juego, exploración, autonomía e interacción con el entorno.';
  } else if (nivel === 'Secundaria') {
    const n = Number(grado.match(/[1-5]/)?.[0] ?? 1);
    ciclo = n <= 2 ? 'Ciclo IV' : 'Ciclo V';
    edadesReferencia = `${n + 11} a ${n + 12} años (referencial)`;
    descripcionCiclo = 'Desarrollo adolescente, pensamiento crítico, autonomía y participación en situaciones del entorno.';
  }
  return { valor: grado, etiqueta: grado, nivel, ciclo, edadesReferencia, descripcionCiclo } as (typeof GRADOS_CNEB)[number];
}

function crearCompetenciaPedagogicaGeneral(area: string, nivel: string) {
  return {
    nombre: `Desarrolla aprendizajes vinculados al área de ${area}`,
    capacidades: [`Comprende y moviliza conocimientos relacionados con ${area}`, 'Aplica estrategias pertinentes a la situación de aprendizaje', 'Comunica y reflexiona sobre sus procesos y resultados'],
    procesosDidacticosCompetencia: ['Exploración de saberes previos', 'Construcción y aplicación de aprendizajes', 'Reflexión y comunicación de lo aprendido'],
    estandaresPorCiclo: {
      'Ciclo III': `Propuesta pedagógica general para ${nivel}, contextualizada al grupo y al área ${area}.`,
      'Ciclo IV': `Propuesta pedagógica general para ${nivel}, contextualizada al grupo y al área ${area}.`,
      'Ciclo V': `Propuesta pedagógica general para ${nivel}, contextualizada al grupo y al área ${area}.`,
    },
  };
}

/**
 * Generador determinista de respaldo (Contingencia Pedagógica CNEB - Prioridad 5)
 * garantizando que la PCA (8 Unidades con 4 Sesiones Sugeridas), Unidades y Sesiones
 * cumplan rigurosamente la estructura oficial del Minedu y nunca fallen por errores 503.
 */
function construirRespaldoContingenciaCNEB(
  params: ParametrosPlanificacionCNEB
): Omit<DocumentoCurricularCNEB, 'id' | 'fechaGeneracion' | 'tipoDocumento'> {
  const gradoInfo = resolverGradoSegunNivel(params);
  const areaInfo = resolverAreaMetodologica(params.area);
  if (areaInfo.competencias.length === 0) {
    areaInfo.competencias = [crearCompetenciaPedagogicaGeneral(areaInfo.area, params.nivel ?? 'Primaria')];
  }
  const tipo = params.tipoDocumento || 'PCA';
  const numUnidad = params.unidadNumero || 1;
  const numSesion = params.sesionNumero || 1;

  const notaRegeneracion = params.instruccionRegeneracion
    ? ` [Ajuste pedagógico aplicado: ${params.instruccionRegeneracion}]`
    : '';

  const competenciaFocalizadaSesion = seleccionarCompetenciaParaSesion(
    areaInfo,
    numSesion,
    `${params.tituloPersonalizado || ''} ${params.instruccionRegeneracion || ''}`,
    params.matrizCurricularUnidadPadre?.propositosAprendizaje?.[0]?.competencia
  );

  const tituloBase =
    params.tituloPersonalizado ||
    (tipo === 'PCA'
      ? `PLANIFICACIÓN CURRICULAR ANUAL DE ${areaInfo.area.toUpperCase()} — ${gradoInfo.valor.toUpperCase()} (${gradoInfo.ciclo.toUpperCase()})`
      : tipo === 'UNIDAD'
      ? `UNIDAD DIDÁCTICA N.° 0${numUnidad}: FORTALECEMOS NUESTRAS COMPETENCIAS EN ${areaInfo.area.toUpperCase()} DESDE NUESTRA COMUNIDAD (${gradoInfo.valor.toUpperCase()})`
      : `SESIÓN DE APRENDIZAJE N.° 0${numSesion} (UNIDAD ${numUnidad}): DESARROLLAMOS LA COMPETENCIA "${competenciaFocalizadaSesion.nombre.toUpperCase()}" CON MATERIAL CONCRETO`);

  const duracionEstimada =
    tipo === 'PCA'
      ? '39 semanas lectivas (I al IV Bimestre — 8 Unidades Didácticas)'
      : tipo === 'UNIDAD'
      ? '5 semanas (30 horas pedagógicas integradas)'
      : '90 minutos (Inicio: 15 min · Desarrollo: 60 min · Cierre: 15 min)';

  const procesosTexto = areaInfo.procesosDidacticosPrimaria.join(' | ');
  const materialesTexto = areaInfo.materialesMineduPrimaria.join(', ');

  const sesionesBaseUnidad4: SesionSugeridaItem[] = [
    {
      numero: 'Sesión 1',
      titulo: `Comprendemos el reto de la Unidad ${numUnidad} y planificamos nuestras actividades en ${areaInfo.area}`,
      proposito: `Dialogar sobre la situación significativa de la Unidad ${numUnidad}, activar saberes previos y consensuar la ruta de trabajo en ${areaInfo.area}.`,
      duracion: '90 minutos',
    },
    {
      numero: 'Sesión 2',
      titulo: `Indagamos y aplicamos estrategias de ${areaInfo.area} manipulando materiales concretos del Minedu`,
      proposito: `Desarrollar los procesos didácticos de ${areaInfo.area} en equipos colaborativos atendiendo las necesidades del diagnóstico del aula.`,
      duracion: '90 minutos',
    },
    {
      numero: 'Sesión 3',
      titulo: `Elaboramos y revisamos colaborativamente nuestras producciones de ${areaInfo.area}`,
      proposito: `Construir el borrador o representación del producto de la unidad y mejorarlo mediante la retroalimentación formativa y coevaluación.`,
      duracion: '90 minutos',
    },
    {
      numero: 'Sesión 4',
      titulo: `Socializamos nuestro producto integrador de la Unidad ${numUnidad} y evaluamos nuestros avances`,
      proposito: `Presentar y sustentar la evidencia final de la Unidad ${numUnidad} contrastándola con los criterios de evaluación del ${gradoInfo.ciclo}.`,
      duracion: '90 minutos',
    },
  ];

  const sesionesDeUnidadFallback: SesionSugeridaItem[] =
    params.sesionesSugeridasContexto && params.sesionesSugeridasContexto.length >= 4
      ? params.sesionesSugeridasContexto
      : params.sesionesSugeridasContexto && params.sesionesSugeridasContexto.length > 0
      ? [
          ...params.sesionesSugeridasContexto,
          ...sesionesBaseUnidad4.slice(params.sesionesSugeridasContexto.length),
        ]
      : sesionesBaseUnidad4;

  const secuenciaDidactica =
    tipo === 'SESION'
      ? [
          {
            numero: 'Momento 1',
            faseOMomento: 'INICIO (15 min)',
            titulo:
              'Motivación vivencial, recojo de saberes previos, propósito de la sesión y acuerdos de convivencia',
            duracion: '15 minutos',
            proposito:
              'Despertar el interés del grupo clase, conectar con la sesión anterior, comunicar el propósito literal y consensuar las normas del día.',
            actividadesEstrategicas: [
              `En grupo clase: La/el docente saluda afectuosamente a los niños y niñas de ${gradoInfo.valor} y dialoga brevemente sobre lo trabajado en la sesión anterior, vinculándolo con el reto de la Unidad ${numUnidad}.`,
              `Presenta una situación desencadenante cercana a la realidad de los estudiantes (${params.contexto.slice(
                0,
                140
              )}...) apoyándose en material concreto (${materialesTexto}).`,
              `Recoge los saberes previos y plantea el conflicto cognitivo mediante preguntas abiertas: "¿Qué observamos en esta situación?, ¿qué sabemos acerca de cómo resolverla?, ¿qué pasos y estrategias de ${areaInfo.area} nos ayudarán a superarla?".`,
              `Comunica literalmente el propósito de la sesión en un cartel visible para todos: "Hoy aprenderemos a movilizar la competencia '${competenciaFocalizadaSesion.nombre}' aplicando estrategias con material concreto para elaborar nuestra evidencia del día y reflexionar sobre nuestros avances", y socializa los criterios de evaluación en lenguaje amigable.`,
              `Acuerda por consenso con los estudiantes dos normas de convivencia específicas para esta sesión: (1) Escuchar con respeto las ideas de los compañeros durante el trabajo en equipo y (2) Cuidar y compartir ordenadamente los materiales concretos del aula.${notaRegeneracion}`,
            ],
            recursosEducativos: [
              'Cartel con el propósito de la sesión y los criterios de evaluación',
              'Cartel de acuerdos de convivencia del aula',
              'Lámina o situación casuística contextualizada',
            ],
            productoOEvidencia:
              'Participación oral activa, comprensión del propósito de la sesión y selección consensuada de 2 acuerdos de convivencia.',
          },
          {
            numero: 'Momento 2',
            faseOMomento: 'DESARROLLO (60 min)',
            titulo: `Gestión y acompañamiento aplicando los procesos didácticos de la competencia "${competenciaFocalizadaSesion.nombre}"`,
            duracion: '60 minutos',
            proposito: `Desarrollar paso a paso los procesos didácticos exclusivos de "${competenciaFocalizadaSesion.nombre}" con mediación docente y manipulación de material concreto Minedu.`,
            actividadesEstrategicas: [
              ...competenciaFocalizadaSesion.procesosDidacticosCompetencia.map(
                (proceso, pIdx) =>
                  `Proceso didáctico (${proceso}): ${
                    pIdx === 0
                      ? `En grupo clase y en equipos colaborativos, los estudiantes analizan la consigna de trabajo vinculada al diagnóstico del aula (${params.diagnostico.slice(
                          0,
                          110
                        )}...) y organizan sus materiales (${materialesTexto}).`
                      : pIdx === 1
                      ? `En equipos pequeños y en parejas, ponen en práctica sus estrategias manipulando ${materialesTexto} y utilizando el Cuaderno de Fichas Minedu de ${gradoInfo.valor}, mientras el/la docente acompaña a cada grupo formulando preguntas socráticas ("¿Por qué eligieron este procedimiento?, ¿de qué otra forma podríamos comprobarlo?").`
                      : `En grupo clase e individualmente, socializan y contrastan sus producciones, reciben retroalimentación por descubrimiento (R.V.M. N.° 094-2020-MINEDU) y sistematizan las ideas fuerza en su cuaderno o portafolio.`
                  }`
              ),
              `Atención diferenciada: El/la docente brinda andamiaje específico con soporte concreto a los niños y niñas que requieren mayor acompañamiento según el diagnóstico del aula.${notaRegeneracion}`,
            ],
            recursosEducativos: [
              `Cuaderno de Fichas de ${areaInfo.area} — ${gradoInfo.valor} (Dotación Minedu)`,
              materialesTexto,
              'Papelotes, plumones, tarjetas metaplan y fichas de trabajo diferenciadas',
            ],
            productoOEvidencia: `Evidencia tangible de los 90 minutos: producción y actuación observable de la competencia "${competenciaFocalizadaSesion.nombre}" revisada con criterios formativos.`,
          },
          {
            numero: 'Momento 3',
            faseOMomento: 'CIERRE (15 min)',
            titulo:
              'Contrastación del propósito, evaluación de acuerdos, metacognición y transferencia familiar',
            duracion: '15 minutos',
            proposito:
              'Verificar el logro del propósito y de los criterios de evaluación, evaluar el cumplimiento de las normas del día y reflexionar metacognitivamente.',
            actividadesEstrategicas: [
              'En grupo clase: Revisan conjuntamente el cartel del propósito de la sesión y los criterios de evaluación, contrastando qué lograron en sus evidencias y qué aspectos pueden seguir mejorando.',
              'Evalúan el cumplimiento de los dos acuerdos de convivencia seleccionados al inicio de la sesión ("¿Nos escuchamos con respeto?, ¿compartimos y cuidamos los materiales?").',
              'Dialogan a partir de preguntas de reflexión metacognitiva: "¿Qué aprendimos hoy?, ¿cómo lo aprendimos y qué materiales nos ayudaron más?, ¿qué dificultades tuvimos y cómo las superamos?, ¿para qué nos sirve lo aprendido en nuestra vida diaria?".',
              'Actividad de extensión / transferencia: Comentan en casa con sus familias lo aprendido hoy y lo aplican en una situación cotidiana sencilla.',
            ],
            recursosEducativos: [
              'Lista de cotejo / Escala de valoración de la sesión',
              'Ficha de autoevaluación y coevaluación estudiantil',
              'Portafolio de evidencias del estudiante',
            ],
            productoOEvidencia:
              'Autoevaluación del propósito y normas del día, y reflexión metacognitiva sobre su proceso de aprendizaje.',
          },
        ]
      : tipo === 'UNIDAD'
      ? sesionesDeUnidadFallback.map((ses, idx) => {
          const compDeEstaSesion = seleccionarCompetenciaParaSesion(
            areaInfo,
            idx + 1,
            `${ses.titulo} ${ses.proposito}`,
            params.matrizCurricularUnidadPadre?.propositosAprendizaje?.[0]?.competencia
          );
          const capPrincipal = compDeEstaSesion.capacidades[0] || 'sus capacidades';
          return {
            numero: ses.numero || `Sesión ${idx + 1}`,
            faseOMomento: `Semana ${idx + 1} — Unidad ${numUnidad}`,
            titulo: ses.titulo,
            duracion: ses.duracion || '90 minutos',
            proposito: ses.proposito,
            actividadesEstrategicas: [
              `Competencia y desempeño precisado que moviliza la sesión: "${compDeEstaSesion.nombre}" (${capPrincipal}) — ${ses.proposito}`,
              `Secuencia de actividades según los procesos didácticos de la competencia (${compDeEstaSesion.procesosDidacticosCompetencia.join(
                ' -> '
              )}) manipulando ${materialesTexto}.`,
              `Acompañamiento pedagógico y retroalimentación por descubrimiento atendiendo el diagnóstico del aula, evaluando la evidencia de la sesión con lista de cotejo.${notaRegeneracion}`,
            ],
            recursosEducativos: [
              `Cuaderno de Fichas de ${areaInfo.area} — ${gradoInfo.valor} (Minedu)`,
              materialesTexto,
            ],
            productoOEvidencia: `Evidencia de la ${ses.numero}: producción y actuación en "${compDeEstaSesion.nombre}" evaluada con criterios de la unidad.`,
          };
        })
      : construirCatalogo8UnidadesPCA(
          gradoInfo.valor,
          areaInfo.area,
          procesosTexto,
          materialesTexto
        );

  const competenciasParaPropósitos =
    tipo === 'SESION' ? [competenciaFocalizadaSesion] : areaInfo.competencias;

  const descripcionSegunTipo =
    tipo === 'SESION'
      ? `La presente Sesión de Aprendizaje N.° ${numSesion} (perteneciente a la Unidad Didáctica N.° ${numUnidad}) para ${gradoInfo.valor} (${gradoInfo.ciclo}, ${gradoInfo.edadesReferencia}) desarrolla de manera focalizada la competencia "${competenciaFocalizadaSesion.nombre}" bajo el "${areaInfo.enfoqueArea}" del Programa Curricular de Educación Primaria (R.M. N.° 649-2016-MINEDU). Atiende directamente el diagnóstico del aula (${params.diagnostico}) y el contexto local (${params.contexto}). Preparación de la sesión (¿Qué necesitamos hacer antes de la sesión?): 1) Prever y colocar en un lugar visible el cartel con el propósito de la sesión y los criterios de evaluación en lenguaje claro para los estudiantes; 2) Alistar y organizar por equipos los materiales concretos del Minedu (${materialesTexto}) y las páginas correspondientes del Cuaderno de Fichas; 3) Revisar la lista de cotejo / escala de valoración y disponer el mobiliario para el trabajo en grupo clase y en equipos colaborativos.${notaRegeneracion}`
      : `La presente planificación de ${areaInfo.area} para ${gradoInfo.valor} (${gradoInfo.ciclo}, ${gradoInfo.edadesReferencia}) se desarrolla bajo el enfoque "${areaInfo.enfoqueArea}" del Programa Curricular de Educación Primaria (R.M. N.° 649-2016-MINEDU). En esta etapa evolutiva (${gradoInfo.descripcionCiclo}), la propuesta atiende de manera pertinente el diagnóstico real del grupo: ${params.diagnostico} Asimismo, articula las vivencias del contexto sociocultural de los estudiantes (${params.contexto}) mediante los procesos didácticos del área (${procesosTexto}), priorizando la manipulación de material concreto Minedu (${materialesTexto}) y la evaluación formativa continua.${notaRegeneracion}`;

  return {
    codigoNormativo:
      'R.M. N.° 649-2016-MINEDU · R.V.M. N.° 094-2020-MINEDU · R.M. N.° 587-2023-MINEDU',
    tituloDocumento: tituloBase,
    unidadNumero: params.unidadNumero,
    sesionNumero: params.sesionNumero,
    datosInformativos: {
      dre: params.dre || 'DRE Lima Metropolitana',
      ugel: params.ugel || 'UGEL 05',
      institucionEducativa: params.institucion || 'I.E. N.° 1145 República de Colombia',
      nivel: `Educación ${params.nivel ?? 'Primaria'}`,
      ciclo: `${gradoInfo.ciclo} (${gradoInfo.edadesReferencia})`,
      gradoYSeccion: gradoInfo.valor,
      areaCurricular: areaInfo.area,
      periodoLectivo: params.periodo,
      duracionEstimada,
      docenteResponsable: params.docente || 'Docente de Aula de Educación Primaria',
      directorIE: params.director || 'Dirección Pedagógica de Primaria',
    },
    descripcionGeneralYCaracterizacion: descripcionSegunTipo,
    situacionSignificativa: {
      contextoReal: `En la ${
        params.institucion || 'Institución Educativa de Primaria'
      }, los niños y niñas de ${gradoInfo.valor} (${
        gradoInfo.edadesReferencia
      }) vivencian el siguiente contexto sociocultural y escolar: ${
        params.contexto
      } Asimismo, a partir de la evaluación diagnóstica del aula se ha identificado la necesidad prioritaria de fortalecer: ${
        params.diagnostico
      }`,
      retoPedagogico: `Frente a esta situación, nos planteamos los siguientes retos: ¿Cómo podemos movilizar nuestras capacidades de ${areaInfo.area} utilizando materiales concretos y trabajo cooperativo para superar nuestras dificultades de aprendizaje?, ¿qué propuestas y producciones podemos elaborar desde el aula para aportar al bienestar de nuestra escuela y comunidad?${notaRegeneracion}`,
      productoIntegrador:
        tipo === 'SESION'
          ? `Evidencia tangible de la Sesión ${numSesion}: Producción individual y en equipo en la competencia "${competenciaFocalizadaSesion.nombre}" empleando ${materialesTexto}, verificada con lista de cotejo.`
          : `Producción integradora y evidencia tangible de ${areaInfo.area} elaborada colaborativamente por los estudiantes de ${gradoInfo.valor} aplicando los procesos didácticos del área y socializada con criterios de evaluación formativa.`,
    },
    propositosAprendizaje: competenciasParaPropósitos.map((comp) => {
      const competenciaFuente = obtenerCompetencia(areaInfo.area, comp.nombre);
      const desempenosFuente = competenciaFuente
        ? obtenerDesempenosPorGrado(competenciaFuente, gradoInfo.valor)
        : undefined;
      const estandaresFuente = competenciaFuente
        ? obtenerEstandaresPorGrado(competenciaFuente, gradoInfo.valor)
        : [];
      const desempenosOficiales = desempenosFuente?.registros.map((registro) =>
        `${registro.texto}${registro.compartidoPorFuente ? ' [BLOQUE COMPARTIDO POR LA FUENTE]' : ''}`
      ) ?? [];
      return {
      competencia: competenciaFuente?.nombre ?? comp.nombre,
      capacidades: competenciaFuente?.capacidades_oficiales ?? comp.capacidades,
      estandarCiclo: estandaresFuente.map((x) => x.texto).join(' ') || comp.estandaresPorCiclo[gradoInfo.ciclo],
      desempenosPrecisados: desempenosOficiales.length > 0
        ? desempenosOficiales
        : [`Propuesta pedagógica de IA (NO es desempeño oficial ni cita del CNEB): contextualizar las capacidades de la competencia "${comp.nombre}" en una actuación observable para ${gradoInfo.valor}, considerando el diagnóstico y el contexto del aula. Validar y precisar con criterio docente.${notaRegeneracion}`],
      criteriosEvaluacion: comp.capacidades.slice(0, 3).map(
        (cap) =>
          `Aplica y sustenta procedimientos vinculados a "${cap}" al elaborar su evidencia de ${areaInfo.area}, utilizando adecuadamente el material concreto y verificando la coherencia de sus resultados.`
      ),
      evidenciaAprendizaje:
        tipo === 'SESION'
          ? `Producción práctica y ficha de trabajo resuelta en equipo durante los 90 minutos para la competencia "${comp.nombre}".`
          : `Portafolio de producciones, organizadores y evidencias tangibles de "${comp.nombre}" elaboradas con soporte concreto y gráfico.`,
      instrumentoEvaluacion:
        tipo === 'SESION'
          ? 'Lista de cotejo / Escala de valoración de la sesión (AD, A, B, C)'
          : 'Rúbrica analítica por criterios de evaluación y Lista de cotejo de evaluación formativa',
    };
    }),
    competenciasTransversales: [
      {
        competencia: 'Gestiona su aprendizaje de manera autónoma',
        capacidad: 'Define metas de aprendizaje y monitorea su desempeño durante el proceso',
        desempenoContextualizado: `Comprende el propósito de aprendizaje, organiza sus acciones en equipo y revisa con ayuda del docente sus avances en ${areaInfo.area} aplicando la retroalimentación recibida.`,
      },
      {
        competencia: 'Se desenvuelve en entornos virtuales generados por las TIC',
        capacidad: 'Gestiona información del entorno virtual y crea objetos digitales',
        desempenoContextualizado:
          'Explora recursos educativos digitales y tabletas Minedu de forma segura y responsable para organizar información y reforzar sus aprendizajes.',
      },
    ],
    enfoquesTransversales: [
      ENFOQUES_TRANSVERSALES_OFICIALES_CNEB[5], // Enfoque de Orientación al Bien Común
      ENFOQUES_TRANSVERSALES_OFICIALES_CNEB[4], // Enfoque Ambiental
      ENFOQUES_TRANSVERSALES_OFICIALES_CNEB[2], // Enfoque Intercultural
    ],
    secuenciaDidactica,
    orientacionesEvaluacion: [
      {
        tipoEvaluacion: 'Diagnóstica',
        orientacionPedagogica:
          'Identificación del nivel real de desarrollo de las competencias y saberes previos al inicio del proceso (Cartilla de Planificación Minedu) para adecuar la mediación docente a las necesidades reales de los niños y niñas.',
        tecnicasEInstrumentos:
          'Observación sistemática, análisis de evidencias diagnósticas, mapa de calor del aula y portafolio.',
      },
      {
        tipoEvaluacion: 'Formativa',
        orientacionPedagogica:
          'Evaluación continua centrada en el progreso del estudiante (R.V.M. N.° 094-2020-MINEDU): socialización oportuna de criterios, retroalimentación descriptiva y por descubrimiento, e inclusión de las Reflexiones sobre el Aprendizaje del docente (¿Qué avances tuvieron los estudiantes?, ¿qué dificultades se observaron?, ¿qué aprendizajes debo reforzar?, ¿qué actividades y materiales funcionaron?).',
        tecnicasEInstrumentos:
          'Lista de cotejo, escala de valoración, guía de observación, autoevaluación y coevaluación entre pares.',
      },
      {
        tipoEvaluacion: 'Sumativa',
        orientacionPedagogica:
          'Valoración integral del nivel de logro alcanzado respecto al estándar del ciclo empleando la escala literal oficial del CNEB (AD: Logro Destacado, A: Logro Esperado, B: En Proceso, C: En Inicio) con conclusiones descriptivas.',
        tecnicasEInstrumentos:
          'Rúbrica analítica de evaluación por criterios CNEB y exposición del producto integrador.',
      },
    ],
    materialesYBibliografia: {
      paraElDocente: [
        'Ministerio de Educación del Perú (2016). Currículo Nacional de la Educación Básica (CNEB - R.M. N.° 281-2016-MINEDU). Lima: Minedu.',
        'Ministerio de Educación del Perú (2016). Programa Curricular de Educación Primaria (R.M. N.° 649-2016-MINEDU). Lima: Minedu.',
        'Ministerio de Educación del Perú (2017). Cartilla de Planificación Curricular para Educación Primaria: ¿Cómo planificar el proceso de enseñanza, aprendizaje y evaluación formativa?. Lima: Minedu.',
        'Ministerio de Educación del Perú (2020). Norma que regula la Evaluación de las Competencias de los Estudiantes de la Educación Básica (R.V.M. N.° 094-2020-MINEDU).',
      ],
      paraElEstudiante: [
        `Cuaderno de Fichas y Texto Escolar de ${areaInfo.area} — ${gradoInfo.valor} (Dotación oficial Minedu).`,
        `${materialesTexto} y Biblioteca de Aula de Educación Primaria Minedu.`,
      ],
    },
  };
}

/**
 * Valida si una clave de entorno está realmente configurada y no es un placeholder vacío
 */
function esApiKeyValida(key: string | undefined, placeholder: string): key is string {
  if (!key) return false;
  const limpia = key.trim();
  return limpia.length > 5 && limpia !== placeholder;
}

/**
 * Extrae y parsea de forma segura el objeto JSON devuelto por modelos de IA
 * (Gemini, Groq, OpenRouter, OpenAI), limpiando bloques <think> o delimitadores markdown ```json,
 * y verificando que contenga estructura curricular real antes de darlo por válido.
 */
export function extraerJsonDeRespuestaIA(
  rawText: string
): Partial<Omit<DocumentoCurricularCNEB, 'id' | 'fechaGeneracion' | 'tipoDocumento'>> {
  const sinThinking = rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const sinBloquesCodigo = sinThinking
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const primerLlave = sinBloquesCodigo.indexOf('{');
  const ultimaLlave = sinBloquesCodigo.lastIndexOf('}');
  const jsonCandidato =
    primerLlave !== -1 && ultimaLlave !== -1 && ultimaLlave > primerLlave
      ? sinBloquesCodigo.slice(primerLlave, ultimaLlave + 1)
      : sinBloquesCodigo;

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(jsonCandidato);
  } catch {
    const jsonReparado = jsonCandidato.replace(/,\s*([}\]])/g, '$1');
    parsedRaw = JSON.parse(jsonReparado);
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    throw new Error('La respuesta de IA no es un objeto JSON curricular válido.');
  }

  const obj = parsedRaw as Record<string, unknown>;
  const tieneTitulo =
    typeof obj.tituloDocumento === 'string' && obj.tituloDocumento.trim().length > 0;
  const tienePropositos =
    Array.isArray(obj.propositosAprendizaje) && obj.propositosAprendizaje.length > 0;
  const tieneSecuencia =
    Array.isArray(obj.secuenciaDidactica) && obj.secuenciaDidactica.length > 0;
  const tieneSituacion =
    Boolean(obj.situacionSignificativa && typeof obj.situacionSignificativa === 'object');

  if (!tieneTitulo && !tienePropositos && !tieneSecuencia && !tieneSituacion) {
    throw new Error(
      'La respuesta JSON del proveedor IA está incompleta o no contiene campos de DocumentoCurricularCNEB.'
    );
  }

  return obj as Partial<
    Omit<DocumentoCurricularCNEB, 'id' | 'fechaGeneracion' | 'tipoDocumento'>
  >;
}

/**
 * Verifica explícitamente que un objeto cumpla con todos los campos obligatorios
 * del contrato DocumentoCurricularCNEB que espera el frontend para renderizar sin errores.
 */
export function validarDocumentoCurricularCompleto(
  doc: unknown
): { valido: boolean; errores: string[] } {
  const errores: string[] = [];
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return { valido: false, errores: ['El documento curricular no es un objeto válido.'] };
  }

  const d = doc as Partial<DocumentoCurricularCNEB>;
  const esTextoNoVacio = (val: unknown): val is string =>
    typeof val === 'string' && val.trim().length > 0;
  const esArrayTextoNoVacio = (val: unknown): val is string[] =>
    Array.isArray(val) && val.length > 0 && val.every((item) => esTextoNoVacio(item));

  if (!esTextoNoVacio(d.id)) errores.push('Falta campo obligatorio: id');
  if (!esTextoNoVacio(d.fechaGeneracion)) errores.push('Falta campo obligatorio: fechaGeneracion');
  if (!d.tipoDocumento || !['PCA', 'UNIDAD', 'SESION'].includes(d.tipoDocumento)) {
    errores.push('Falta o es inválido el campo obligatorio: tipoDocumento');
  }
  if (!esTextoNoVacio(d.codigoNormativo)) errores.push('Falta campo obligatorio: codigoNormativo');
  if (!esTextoNoVacio(d.tituloDocumento)) errores.push('Falta campo obligatorio: tituloDocumento');
  if (!esTextoNoVacio(d.descripcionGeneralYCaracterizacion)) {
    errores.push('Falta campo obligatorio: descripcionGeneralYCaracterizacion');
  }

  const info = d.datosInformativos;
  if (!info || typeof info !== 'object') {
    errores.push('Falta objeto obligatorio: datosInformativos');
  } else {
    const camposInfo: (keyof DocumentoCurricularCNEB['datosInformativos'])[] = [
      'dre',
      'ugel',
      'institucionEducativa',
      'nivel',
      'ciclo',
      'gradoYSeccion',
      'areaCurricular',
      'periodoLectivo',
      'duracionEstimada',
      'docenteResponsable',
      'directorIE',
    ];
    for (const campo of camposInfo) {
      if (!esTextoNoVacio(info[campo])) {
        errores.push(`Falta campo obligatorio en datosInformativos.${campo}`);
      }
    }
  }

  const sit = d.situacionSignificativa;
  if (!sit || typeof sit !== 'object') {
    errores.push('Falta objeto obligatorio: situacionSignificativa');
  } else {
    if (!esTextoNoVacio(sit.contextoReal)) {
      errores.push('Falta situacionSignificativa.contextoReal');
    }
    if (!esTextoNoVacio(sit.retoPedagogico)) {
      errores.push('Falta situacionSignificativa.retoPedagogico');
    }
    if (!esTextoNoVacio(sit.productoIntegrador)) {
      errores.push('Falta situacionSignificativa.productoIntegrador');
    }
  }

  if (!Array.isArray(d.propositosAprendizaje) || d.propositosAprendizaje.length === 0) {
    errores.push('El arreglo obligatorio propositosAprendizaje está vacío o ausente.');
  } else {
    d.propositosAprendizaje.forEach((p, idx) => {
      if (!esTextoNoVacio(p?.competencia)) {
        errores.push(`propositosAprendizaje[${idx}].competencia vacío`);
      }
      if (!esArrayTextoNoVacio(p?.capacidades)) {
        errores.push(`propositosAprendizaje[${idx}].capacidades vacío o inválido`);
      }
      if (!esTextoNoVacio(p?.estandarCiclo)) {
        errores.push(`propositosAprendizaje[${idx}].estandarCiclo vacío`);
      }
      if (!esArrayTextoNoVacio(p?.desempenosPrecisados)) {
        errores.push(`propositosAprendizaje[${idx}].desempenosPrecisados vacío o inválido`);
      }
      if (!esArrayTextoNoVacio(p?.criteriosEvaluacion)) {
        errores.push(`propositosAprendizaje[${idx}].criteriosEvaluacion vacío o inválido`);
      }
      if (!esTextoNoVacio(p?.evidenciaAprendizaje)) {
        errores.push(`propositosAprendizaje[${idx}].evidenciaAprendizaje vacío`);
      }
      if (!esTextoNoVacio(p?.instrumentoEvaluacion)) {
        errores.push(`propositosAprendizaje[${idx}].instrumentoEvaluacion vacío`);
      }
    });
  }

  if (!Array.isArray(d.competenciasTransversales) || d.competenciasTransversales.length === 0) {
    errores.push('El arreglo obligatorio competenciasTransversales está vacío o ausente.');
  } else {
    d.competenciasTransversales.forEach((ct, idx) => {
      if (!esTextoNoVacio(ct?.competencia)) {
        errores.push(`competenciasTransversales[${idx}].competencia vacío`);
      }
      if (!esTextoNoVacio(ct?.capacidad)) {
        errores.push(`competenciasTransversales[${idx}].capacidad vacío`);
      }
      if (!esTextoNoVacio(ct?.desempenoContextualizado)) {
        errores.push(`competenciasTransversales[${idx}].desempenoContextualizado vacío`);
      }
    });
  }

  if (!Array.isArray(d.enfoquesTransversales) || d.enfoquesTransversales.length === 0) {
    errores.push('El arreglo obligatorio enfoquesTransversales está vacío o ausente.');
  } else {
    d.enfoquesTransversales.forEach((enf, idx) => {
      if (!esTextoNoVacio(enf?.enfoque)) {
        errores.push(`enfoquesTransversales[${idx}].enfoque vacío`);
      }
      if (!esTextoNoVacio(enf?.valor)) {
        errores.push(`enfoquesTransversales[${idx}].valor vacío`);
      }
      if (!esTextoNoVacio(enf?.actitudesObservables)) {
        errores.push(`enfoquesTransversales[${idx}].actitudesObservables vacío`);
      }
    });
  }

  if (!Array.isArray(d.secuenciaDidactica) || d.secuenciaDidactica.length === 0) {
    errores.push('El arreglo obligatorio secuenciaDidactica está vacío o ausente.');
  } else {
    if (d.tipoDocumento === 'PCA' && d.secuenciaDidactica.length < 8) {
      errores.push(
        `secuenciaDidactica para PCA debe tener 8 Unidades Didácticas (tiene ${d.secuenciaDidactica.length}).`
      );
    }
    d.secuenciaDidactica.forEach((sec, idx) => {
      if (!esTextoNoVacio(sec?.numero)) {
        errores.push(`secuenciaDidactica[${idx}].numero vacío`);
      }
      if (!esTextoNoVacio(sec?.titulo)) {
        errores.push(`secuenciaDidactica[${idx}].titulo vacío`);
      }
      if (!esTextoNoVacio(sec?.duracion)) {
        errores.push(`secuenciaDidactica[${idx}].duracion vacío`);
      }
      if (!esTextoNoVacio(sec?.faseOMomento)) {
        errores.push(`secuenciaDidactica[${idx}].faseOMomento vacío`);
      }
      if (!esArrayTextoNoVacio(sec?.actividadesEstrategicas)) {
        errores.push(`secuenciaDidactica[${idx}].actividadesEstrategicas vacío o inválido`);
      }
      if (!esArrayTextoNoVacio(sec?.recursosEducativos)) {
        errores.push(`secuenciaDidactica[${idx}].recursosEducativos vacío o inválido`);
      }
      if (!esTextoNoVacio(sec?.productoOEvidencia)) {
        errores.push(`secuenciaDidactica[${idx}].productoOEvidencia vacío`);
      }
      if (d.tipoDocumento === 'PCA') {
        if (!Array.isArray(sec?.sesionesSugeridas) || sec.sesionesSugeridas.length === 0) {
          errores.push(`secuenciaDidactica[${idx}].sesionesSugeridas vacío en PCA`);
        }
      }
    });
  }

  if (!Array.isArray(d.orientacionesEvaluacion) || d.orientacionesEvaluacion.length === 0) {
    errores.push('El arreglo obligatorio orientacionesEvaluacion está vacío o ausente.');
  } else {
    d.orientacionesEvaluacion.forEach((oe, idx) => {
      if (!esTextoNoVacio(oe?.tipoEvaluacion)) {
        errores.push(`orientacionesEvaluacion[${idx}].tipoEvaluacion vacío`);
      }
      if (!esTextoNoVacio(oe?.orientacionPedagogica)) {
        errores.push(`orientacionesEvaluacion[${idx}].orientacionPedagogica vacío`);
      }
      if (!esTextoNoVacio(oe?.tecnicasEInstrumentos)) {
        errores.push(`orientacionesEvaluacion[${idx}].tecnicasEInstrumentos vacío`);
      }
    });
  }

  const mat = d.materialesYBibliografia;
  if (!mat || typeof mat !== 'object') {
    errores.push('Falta objeto obligatorio: materialesYBibliografia');
  } else {
    if (!esArrayTextoNoVacio(mat.paraElDocente)) {
      errores.push('materialesYBibliografia.paraElDocente vacío o inválido');
    }
    if (!esArrayTextoNoVacio(mat.paraElEstudiante)) {
      errores.push('materialesYBibliografia.paraElEstudiante vacío o inválido');
    }
  }

  return { valido: errores.length === 0, errores };
}

/**
 * Servicio central de generación curricular para Educación Primaria con Respaldo Inteligente Multi-Proveedor:
 * - Prioridad 1: Google Gemini ("gemini-3.8-flash", máx. 30s)
 * - Prioridad 2: Groq API ("openai/gpt-oss-120b", "openai/gpt-oss-20b", máx. 15s por modelo)
 * - Prioridad 3: OpenRouter API ("openrouter/free", máx. 20s)
 * - Prioridad 4: OpenAI API ("gpt-5.4-mini", máx. 25s, último recurso IA sin reintentar ante insufficient_quota)
 * - Prioridad 5: Contingencia Local CNEB existente
 */
export async function generarDocumentoCurricularCore(
  params: ParametrosPlanificacionCNEB
): Promise<DocumentoCurricularCNEB> {
  const gradoInfo = resolverGradoSegunNivel(params);
  const areaInfo = resolverAreaMetodologica(params.area);
  if (areaInfo.competencias.length === 0) {
    areaInfo.competencias = [crearCompetenciaPedagogicaGeneral(areaInfo.area, params.nivel ?? 'Primaria')];
  }
  const baseContingencia = construirRespaldoContingenciaCNEB(params);

  const formatearDocumentoFinal = (
    parsedInput: Partial<Omit<DocumentoCurricularCNEB, 'id' | 'fechaGeneracion' | 'tipoDocumento'>>
  ): DocumentoCurricularCNEB => {
    const tipoFinal = params.tipoDocumento || 'PCA';
    const textoSeguro = (val: unknown, fallback: string): string =>
      typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
    const arrayTextoSeguro = (val: unknown, fallback: string[]): string[] => {
      if (!Array.isArray(val)) return fallback;
      const filtrados = val
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim());
      return filtrados.length > 0 ? filtrados : fallback;
    };

    const propositosNormalizados =
      Array.isArray(parsedInput.propositosAprendizaje) &&
      parsedInput.propositosAprendizaje.length > 0
        ? parsedInput.propositosAprendizaje.map((item, idx) => {
            const normalizar = (v: string) => v.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            const heredados = params.tipoDocumento === 'SESION'
              ? params.matrizCurricularUnidadPadre?.propositosAprendizaje || []
              : [];
            const competenciaSolicitada = textoSeguro(item?.competencia, heredados[idx]?.competencia || baseContingencia.propositosAprendizaje[idx % baseContingencia.propositosAprendizaje.length].competencia);
            const fb = heredados.length
              ? heredados.find((h) => normalizar(h.competencia) === normalizar(competenciaSolicitada))
              : baseContingencia.propositosAprendizaje[idx % baseContingencia.propositosAprendizaje.length];
            if (heredados.length && !fb) {
              throw new Error(`La sesión intenta incorporar una competencia no heredada de la Unidad: "${competenciaSolicitada}".`);
            }
            const capacidadesIA = arrayTextoSeguro(item?.capacidades, fb?.capacidades || []);
            if (heredados.length && capacidadesIA.some((cap) => !(fb?.capacidades || []).some((permitida) => normalizar(permitida) === normalizar(cap)))) {
              throw new Error(`La sesión incluye capacidades que no pertenecen a la competencia heredada "${competenciaSolicitada}".`);
            }
            return {
              competencia: fb?.competencia || competenciaSolicitada,
              capacidades: capacidadesIA,
              estandarCiclo: textoSeguro(item?.estandarCiclo, fb?.estandarCiclo || ''),
              desempenosPrecisados: arrayTextoSeguro(item?.desempenosPrecisados, fb?.desempenosPrecisados || []),
              criteriosEvaluacion: arrayTextoSeguro(item?.criteriosEvaluacion, fb?.criteriosEvaluacion || []),
              evidenciaAprendizaje: textoSeguro(item?.evidenciaAprendizaje, fb?.evidenciaAprendizaje || ''),
              instrumentoEvaluacion: textoSeguro(item?.instrumentoEvaluacion, fb?.instrumentoEvaluacion || ''),
            };
          })
        : params.tipoDocumento === 'SESION' && params.matrizCurricularUnidadPadre?.propositosAprendizaje?.length
          ? params.matrizCurricularUnidadPadre.propositosAprendizaje
          : baseContingencia.propositosAprendizaje;

    const transversalesNormalizadas =
      Array.isArray(parsedInput.competenciasTransversales) &&
      parsedInput.competenciasTransversales.length > 0
        ? parsedInput.competenciasTransversales.map((item, idx) => {
            const fb =
              baseContingencia.competenciasTransversales[
                idx % baseContingencia.competenciasTransversales.length
              ];
            return {
              competencia: textoSeguro(item?.competencia, fb.competencia),
              capacidad: textoSeguro(item?.capacidad, fb.capacidad),
              desempenoContextualizado: textoSeguro(
                item?.desempenoContextualizado,
                fb.desempenoContextualizado
              ),
            };
          })
        : baseContingencia.competenciasTransversales;

    const enfoquesNormalizados =
      Array.isArray(parsedInput.enfoquesTransversales) &&
      parsedInput.enfoquesTransversales.length > 0
        ? parsedInput.enfoquesTransversales.map((item, idx) => {
            const fb =
              baseContingencia.enfoquesTransversales[
                idx % baseContingencia.enfoquesTransversales.length
              ];
            return {
              enfoque: textoSeguro(item?.enfoque, fb.enfoque),
              valor: textoSeguro(item?.valor, fb.valor),
              actitudesObservables: textoSeguro(
                item?.actitudesObservables,
                fb.actitudesObservables
              ),
            };
          })
        : baseContingencia.enfoquesTransversales;

    const orientacionesNormalizadas =
      Array.isArray(parsedInput.orientacionesEvaluacion) &&
      parsedInput.orientacionesEvaluacion.length > 0
        ? parsedInput.orientacionesEvaluacion.map((item, idx) => {
            const fb =
              baseContingencia.orientacionesEvaluacion[
                idx % baseContingencia.orientacionesEvaluacion.length
              ];
            const tipoValido =
              item?.tipoEvaluacion === 'Diagnóstica' ||
              item?.tipoEvaluacion === 'Formativa' ||
              item?.tipoEvaluacion === 'Sumativa'
                ? item.tipoEvaluacion
                : fb.tipoEvaluacion;
            return {
              tipoEvaluacion: tipoValido,
              orientacionPedagogica: textoSeguro(
                item?.orientacionPedagogica,
                fb.orientacionPedagogica
              ),
              tecnicasEInstrumentos: textoSeguro(
                item?.tecnicasEInstrumentos,
                fb.tecnicasEInstrumentos
              ),
            };
          })
        : baseContingencia.orientacionesEvaluacion;

    // Si es una PCA y el modelo devolvió menos de 8 unidades o sin sesionesSugeridas, completamos con el catálogo maestro
    let secuenciaNormalizada =
      Array.isArray(parsedInput.secuenciaDidactica) && parsedInput.secuenciaDidactica.length > 0
        ? parsedInput.secuenciaDidactica.map((sec, idx) => {
            const fb =
              baseContingencia.secuenciaDidactica[
                idx % baseContingencia.secuenciaDidactica.length
              ];
            return {
              numero: textoSeguro(sec?.numero, fb.numero),
              titulo: textoSeguro(sec?.titulo, fb.titulo),
              duracion: textoSeguro(sec?.duracion, fb.duracion),
              faseOMomento: textoSeguro(sec?.faseOMomento, fb.faseOMomento),
              proposito: textoSeguro(sec?.proposito, fb.proposito || ''),
              actividadesEstrategicas: arrayTextoSeguro(
                sec?.actividadesEstrategicas,
                fb.actividadesEstrategicas
              ),
              recursosEducativos: arrayTextoSeguro(
                sec?.recursosEducativos,
                fb.recursosEducativos
              ),
              productoOEvidencia: textoSeguro(sec?.productoOEvidencia, fb.productoOEvidencia),
              sesionesSugeridas:
                Array.isArray(sec?.sesionesSugeridas) && sec.sesionesSugeridas.length > 0
                  ? sec.sesionesSugeridas.map((ss, sIdx) => ({
                      numero: textoSeguro(ss?.numero, `Sesión ${sIdx + 1}`),
                      titulo: textoSeguro(ss?.titulo, `Sesión de Aprendizaje ${sIdx + 1}`),
                      proposito: textoSeguro(
                        ss?.proposito,
                        'Desarrollar competencias del área mediante procesos didácticos activos.'
                      ),
                      duracion: textoSeguro(ss?.duracion, '90 minutos'),
                    }))
                  : fb.sesionesSugeridas,
            };
          })
        : baseContingencia.secuenciaDidactica;

    if (tipoFinal === 'PCA') {
      const catalogo8 = construirCatalogo8UnidadesPCA(
        gradoInfo.valor,
        areaInfo.area,
        areaInfo.procesosDidacticosPrimaria.join(' | '),
        areaInfo.materialesMineduPrimaria.join(', ')
      );
      secuenciaNormalizada = catalogo8.map((unidadBase, idx) => {
        const existente = secuenciaNormalizada?.[idx];
        if (!existente) return unidadBase;
        return {
          ...unidadBase,
          ...existente,
          numero: `Unidad ${idx + 1}`,
          titulo: textoSeguro(existente.titulo, unidadBase.titulo),
          duracion: textoSeguro(existente.duracion, unidadBase.duracion),
          faseOMomento: textoSeguro(existente.faseOMomento, unidadBase.faseOMomento),
          proposito: textoSeguro(existente.proposito, unidadBase.proposito),
          actividadesEstrategicas: arrayTextoSeguro(
            existente.actividadesEstrategicas,
            unidadBase.actividadesEstrategicas
          ),
          recursosEducativos: arrayTextoSeguro(
            existente.recursosEducativos,
            unidadBase.recursosEducativos
          ),
          productoOEvidencia: textoSeguro(
            existente.productoOEvidencia,
            unidadBase.productoOEvidencia
          ),
          sesionesSugeridas:
            Array.isArray(existente.sesionesSugeridas) && existente.sesionesSugeridas.length > 0
              ? existente.sesionesSugeridas
              : unidadBase.sesionesSugeridas,
        };
      });
    }

    const docConDatos: DocumentoCurricularCNEB = {
      id: `cneb-primaria-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      fechaGeneracion: new Date().toISOString(),
      tipoDocumento: tipoFinal,
      codigoNormativo: textoSeguro(
        parsedInput.codigoNormativo,
        baseContingencia.codigoNormativo
      ),
      tituloDocumento: textoSeguro(
        parsedInput.tituloDocumento,
        baseContingencia.tituloDocumento
      ),
      unidadNumero: params.unidadNumero ?? parsedInput.unidadNumero,
      sesionNumero: params.sesionNumero ?? parsedInput.sesionNumero,
      datosInformativos: {
        dre: textoSeguro(
          params.dre || parsedInput.datosInformativos?.dre,
          baseContingencia.datosInformativos.dre
        ),
        ugel: textoSeguro(
          params.ugel || parsedInput.datosInformativos?.ugel,
          baseContingencia.datosInformativos.ugel
        ),
        institucionEducativa: textoSeguro(
          params.institucion || parsedInput.datosInformativos?.institucionEducativa,
          baseContingencia.datosInformativos.institucionEducativa
        ),
        nivel: `Educación ${params.nivel ?? 'Primaria'}`,
        ciclo: `${gradoInfo.ciclo} (${gradoInfo.edadesReferencia})`,
        gradoYSeccion: gradoInfo.valor,
        areaCurricular: textoSeguro(
          params.area || parsedInput.datosInformativos?.areaCurricular,
          baseContingencia.datosInformativos.areaCurricular
        ),
        periodoLectivo: textoSeguro(
          params.periodo || parsedInput.datosInformativos?.periodoLectivo,
          baseContingencia.datosInformativos.periodoLectivo
        ),
        duracionEstimada: textoSeguro(
          parsedInput.datosInformativos?.duracionEstimada,
          baseContingencia.datosInformativos.duracionEstimada
        ),
        docenteResponsable: textoSeguro(
          params.docente || parsedInput.datosInformativos?.docenteResponsable,
          baseContingencia.datosInformativos.docenteResponsable
        ),
        directorIE: textoSeguro(
          params.director || parsedInput.datosInformativos?.directorIE,
          baseContingencia.datosInformativos.directorIE
        ),
      },
      descripcionGeneralYCaracterizacion: textoSeguro(
        parsedInput.descripcionGeneralYCaracterizacion,
        baseContingencia.descripcionGeneralYCaracterizacion
      ).replace(/!/g, '→'),
      situacionSignificativa: {
        contextoReal: textoSeguro(
          parsedInput.situacionSignificativa?.contextoReal,
          baseContingencia.situacionSignificativa.contextoReal
        ),
        retoPedagogico: textoSeguro(
          parsedInput.situacionSignificativa?.retoPedagogico,
          baseContingencia.situacionSignificativa.retoPedagogico
        ),
        productoIntegrador: textoSeguro(
          parsedInput.situacionSignificativa?.productoIntegrador,
          baseContingencia.situacionSignificativa.productoIntegrador
        ),
      },
      propositosAprendizaje: propositosNormalizados,
      competenciasTransversales: transversalesNormalizadas,
      enfoquesTransversales: enfoquesNormalizados,
      secuenciaDidactica: secuenciaNormalizada,
      orientacionesEvaluacion: orientacionesNormalizadas,
      materialesYBibliografia: {
        paraElDocente: arrayTextoSeguro(
          parsedInput.materialesYBibliografia?.paraElDocente,
          baseContingencia.materialesYBibliografia.paraElDocente
        ),
        paraElEstudiante: arrayTextoSeguro(
          parsedInput.materialesYBibliografia?.paraElEstudiante,
          baseContingencia.materialesYBibliografia.paraElEstudiante
        ),
      },
    };
    return sanitizarDocumentoCurricular(docConDatos);
  };

  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const groqApiKey = (process.env.GROQ_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const openRouterApiKey = (process.env.OPENROUTER_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const openaiApiKey = (process.env.OPENAI_API_KEY || '').trim().replace(/^["']|["']$/g, '');

  const tieneGemini = esApiKeyValida(geminiApiKey, 'MY_GEMINI_API_KEY');
  const tieneGroq = esApiKeyValida(groqApiKey, 'MY_GROQ_API_KEY');
  const tieneOpenRouter = esApiKeyValida(openRouterApiKey, 'MY_OPENROUTER_API_KEY');
  const tieneClaveOpenAI = esApiKeyValida(openaiApiKey, 'MY_OPENAI_API_KEY');
  const openaiCreditosDeshabilitadosPorEnv =
    (process.env.OPENAI_HAS_CREDITS || '').trim().toLowerCase() === 'false' ||
    (process.env.OPENAI_DISABLED || '').trim().toLowerCase() === 'true';
  const tieneOpenAI =
    tieneClaveOpenAI && !openaiSinCreditosDetectado && !openaiCreditosDeshabilitadosPorEnv;

  const diagnosticoClaves: DiagnosticoClavesProveedores = {
    GEMINI: tieneGemini
      ? 'Pendiente de ejecución'
      : 'Clave GEMINI_API_KEY no configurada o vacía en variables de entorno',
    GROQ: tieneGroq
      ? 'Pendiente de ejecución'
      : 'Clave GROQ_API_KEY no configurada o vacía en variables de entorno',
    OPENROUTER: tieneOpenRouter
      ? 'Pendiente de ejecución'
      : 'Clave OPENROUTER_API_KEY no configurada o vacía en variables de entorno',
    OPENAI: !tieneClaveOpenAI
      ? 'Clave OPENAI_API_KEY no configurada o vacía en variables de entorno'
      : openaiSinCreditosDetectado || openaiCreditosDeshabilitadosPorEnv
      ? 'Omitido: API de OpenAI sin créditos disponibles (insufficient_quota / saldo insuficiente)'
      : 'Pendiente de ejecución',
  };

  const construirDebugErrorGlobal = (): string =>
    `GEMINI: ${diagnosticoClaves.GEMINI} | GROQ: ${diagnosticoClaves.GROQ} | OPENROUTER: ${diagnosticoClaves.OPENROUTER} | OPENAI: ${diagnosticoClaves.OPENAI}`;

  // Si ninguna clave de IA está configurada, activar directamente la Prioridad 5 (Contingencia Local CNEB)
  if (!tieneGemini && !tieneGroq && !tieneOpenRouter && !tieneOpenAI) {
    const debugMsg = construirDebugErrorGlobal();
    console.warn(
      `[CNEB Aviso] Ninguna clave de IA configurada (${debugMsg}). Utilizando Prioridad 5 (Contingencia Local CNEB).`
    );
    return formatearDocumentoFinal(baseContingencia);
  }

  const promptMaestro = buildMasterPedagogicalPrompt(params);
  const systemPromptJsonOpenAI = `${SYSTEM_INSTRUCTION_PRIMARIA}
IMPORTANTE: Debes responder ÚNICAMENTE con un objeto JSON válido (sin texto adicional ni bloques markdown) que cumpla exactamente con estas propiedades raíz:
- codigoNormativo (string)
- tituloDocumento (string)
- datosInformativos ({ dre, ugel, institucionEducativa, nivel, ciclo, gradoYSeccion, areaCurricular, periodoLectivo, duracionEstimada, docenteResponsable, directorIE })
- descripcionGeneralYCaracterizacion (string)
- situacionSignificativa ({ contextoReal, retoPedagogico, productoIntegrador })
- propositosAprendizaje (array de objetos con { competencia, capacidades, estandarCiclo, desempenosPrecisados, criteriosEvaluacion, evidenciaAprendizaje, instrumentoEvaluacion })
- competenciasTransversales (array de objetos con { competencia, capacidad, desempenoContextualizado })
- enfoquesTransversales (array de objetos con { enfoque, valor, actitudesObservables })
- secuenciaDidactica (array de objetos con { numero, titulo, duracion, faseOMomento, proposito, actividadesEstrategicas, recursosEducativos, productoOEvidencia, sesionesSugeridas })
- orientacionesEvaluacion (array de objetos con { tipoEvaluacion, orientacionPedagogica, tecnicasEInstrumentos })
- materialesYBibliografia ({ paraElDocente, paraElEstudiante })`;

  // ============================================================================
  // FLUJO CONTINUO MULTI-PROVEEDOR (ORDEN OBLIGATORIO DE 5 PRIORIDADES):
  // 1. Gemini ("gemini-3.8-flash") -> Máximo 30 segundos (30000ms)
  // 2. Groq API ("openai/gpt-oss-120b", "openai/gpt-oss-20b") -> Máximo 15 segundos por modelo (15000ms)
  // 3. OpenRouter API ("openrouter/free") -> Máximo 20 segundos (20000ms)
  // 4. OpenAI API (ÚNICAMENTE "gpt-5.4-mini") -> Máximo 25 segundos (25000ms)
  // 5. Contingencia Local CNEB existente
  // ============================================================================

  // ----------------------------------------------------------------------------
  // PRIORIDAD 1: Google Gemini (Máximo 30 segundos / 30000ms)
  // ----------------------------------------------------------------------------
  if (tieneGemini) {
    const geminiAbortController = new AbortController();
    try {
      console.log(
        `[CNEB] Prioridad 1: Intentando con Google Gemini (modelo: "${MODELO_PRINCIPAL_GEMINI}", timeout: ${TIMEOUT_GEMINI_NIVEL_1_MS}ms)...`
      );
      const genAI = new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ejecutarConTimeout(
        genAI.models.generateContent({
          model: MODELO_PRINCIPAL_GEMINI,
          contents: promptMaestro,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION_PRIMARIA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: CNEB_PRIMARIA_RESPONSE_SCHEMA,
            abortSignal: geminiAbortController.signal,
          },
        }),
        TIMEOUT_GEMINI_NIVEL_1_MS,
        `Gemini (${MODELO_PRINCIPAL_GEMINI})`,
        geminiAbortController
      );

      const rawText = response.text;
      if (!rawText) {
        throw new Error(
          `El modelo Gemini (${MODELO_PRINCIPAL_GEMINI}) devolvió una respuesta vacía.`
        );
      }

      const parsed = extraerJsonDeRespuestaIA(rawText);
      console.log(`[CNEB] Prioridad 1 (Gemini "${MODELO_PRINCIPAL_GEMINI}") respondió con éxito.`);
      return formatearDocumentoFinal(parsed);
    } catch (errorNivel1: unknown) {
      if (!geminiAbortController.signal.aborted) {
        geminiAbortController.abort();
      }
      const infoError = registrarErrorProveedorConsola(
        'GEMINI',
        MODELO_PRINCIPAL_GEMINI,
        errorNivel1
      );
      diagnosticoClaves.GEMINI = infoError.resumen;
      console.log(
        '[CNEB] Gemini falló o expiró por tiempo (503/429/timeout). Conmutando a Prioridad 2 (Groq)...'
      );
    }
  } else {
    console.log(
      '[CNEB] Prioridad 1 (Gemini) no configurada. Conmutando a Prioridad 2 (Groq)...'
    );
  }

  // ----------------------------------------------------------------------------
  // PRIORIDAD 2: Groq API (Máximo 15 segundos por modelo / 15000ms)
  // Endpoint Base: "https://api.groq.com/openai/v1"
  // ----------------------------------------------------------------------------
  if (tieneGroq) {
    try {
      const groqClient = new OpenAI({
        apiKey: groqApiKey,
        baseURL: GROQ_BASE_URL,
        timeout: TIMEOUT_GROQ_POR_MODELO_MS,
        maxRetries: 0,
        fetch: (...args) => globalThis.fetch(...args),
      });

      const erroresGroq: string[] = [];

      for (const modeloGroq of MODELOS_GROQ_NIVEL_2) {
        const groqAbortController = new AbortController();
        try {
          console.log(
            `[CNEB] Intentando Prioridad 2 con Groq API (modelo: "${modeloGroq}", timeout: ${TIMEOUT_GROQ_POR_MODELO_MS}ms)...`
          );
          const completion = await ejecutarConTimeout(
            groqClient.chat.completions.create(
              {
                model: modeloGroq,
                messages: [
                  { role: 'system', content: systemPromptJsonOpenAI },
                  { role: 'user', content: promptMaestro },
                ],
                temperature: 0.4,
                max_tokens: 8192,
                response_format: { type: 'json_object' },
              },
              { signal: groqAbortController.signal }
            ),
            TIMEOUT_GROQ_POR_MODELO_MS,
            `Groq (${modeloGroq})`,
            groqAbortController
          );

          const rawText = completion.choices?.[0]?.message?.content;
          if (!rawText) {
            throw new Error(`Groq (${modeloGroq}) devolvió una respuesta vacía.`);
          }

          const parsed = extraerJsonDeRespuestaIA(rawText);
          console.log(`[CNEB] Prioridad 2 (Groq "${modeloGroq}") respondió con éxito.`);
          return formatearDocumentoFinal(parsed);
        } catch (errorGroq: unknown) {
          if (!groqAbortController.signal.aborted) {
            groqAbortController.abort();
          }
          const infoError = registrarErrorProveedorConsola('GROQ', modeloGroq, errorGroq);
          erroresGroq.push(infoError.resumen);
          diagnosticoClaves.GROQ = erroresGroq.join(' ; ');
        }
      }
      console.log('[CNEB] Prioridad 2 (Groq) no disponible. Conmutando a Prioridad 3 (OpenRouter)...');
    } catch (errorNivel2Global: unknown) {
      const infoError = registrarErrorProveedorConsola(
        'GROQ',
        MODELO_GROQ_LLAMA,
        errorNivel2Global
      );
      diagnosticoClaves.GROQ = infoError.resumen;
      console.log('[CNEB] Prioridad 2 (Groq) falló. Conmutando a Prioridad 3 (OpenRouter)...');
    }
  } else {
    console.log(`[CNEB] Prioridad 2 (Groq) omitida. Conmutando a Prioridad 3 (OpenRouter)...`);
  }

  // ----------------------------------------------------------------------------
  // PRIORIDAD 3: OpenRouter API (Máximo 20 segundos / 20000ms)
  // - Endpoint Base: "https://openrouter.ai/api/v1"
  // - Headers requeridos: 'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000', 'X-Title': 'CNEB Planificador'
  // ----------------------------------------------------------------------------
  if (tieneOpenRouter) {
    try {
      const openRouterHeaders: Record<string, string> = {
        'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
        'X-Title': 'CNEB Planificador',
      };

      const openRouterClient = new OpenAI({
        apiKey: openRouterApiKey,
        baseURL: OPENROUTER_BASE_URL,
        timeout: TIMEOUT_OPENROUTER_MS,
        maxRetries: 0,
        defaultHeaders: openRouterHeaders,
        fetch: (...args) => globalThis.fetch(...args),
      });

      const erroresOpenRouter: string[] = [];
      const inicioOpenRouter = Date.now();

      for (const modelo of MODELOS_OPENROUTER_NIVEL_3) {
        const transcurridoOpenRouter = Date.now() - inicioOpenRouter;
        const tiempoRestanteOpenRouter = TIMEOUT_OPENROUTER_MS - transcurridoOpenRouter;
        if (tiempoRestanteOpenRouter <= 1_000) {
          console.warn(
            `[CNEB Aviso] Tiempo máximo de OpenRouter (${TIMEOUT_OPENROUTER_MS}ms) alcanzado. Abortando OpenRouter...`
          );
          break;
        }

        const openRouterAbortController = new AbortController();
        try {
          console.log(
            `[CNEB] Intentando Prioridad 3 con OpenRouter API (modelo: "${modelo}", timeout: ${tiempoRestanteOpenRouter}ms)...`
          );
          const completion = await ejecutarConTimeout(
            openRouterClient.chat.completions.create(
              {
                model: modelo,
                messages: [
                  { role: 'system', content: systemPromptJsonOpenAI },
                  { role: 'user', content: promptMaestro },
                ],
                temperature: 0.4,
                max_tokens: 4096,
              },
              {
                signal: openRouterAbortController.signal,
                headers: openRouterHeaders,
              }
            ),
            tiempoRestanteOpenRouter,
            `OpenRouter (${modelo})`,
            openRouterAbortController
          );

          const rawText = completion.choices?.[0]?.message?.content;
          if (!rawText) {
            throw new Error(`OpenRouter (${modelo}) devolvió una respuesta vacía.`);
          }

          const parsed = extraerJsonDeRespuestaIA(rawText);
          console.log(`[CNEB] Prioridad 3 (OpenRouter "${modelo}") respondió con éxito.`);
          return formatearDocumentoFinal(parsed);
        } catch (errorOpenRouter: unknown) {
          if (!openRouterAbortController.signal.aborted) {
            openRouterAbortController.abort();
          }
          const infoError = registrarErrorProveedorConsola(
            'OPENROUTER',
            modelo,
            errorOpenRouter
          );
          erroresOpenRouter.push(infoError.resumen);
          diagnosticoClaves.OPENROUTER = erroresOpenRouter.join(' ; ');

          if (
            infoError.causa.includes('invalid API key') ||
            infoError.causa.includes('permission denied') ||
            infoError.causa.includes('insufficient credits') ||
            String(infoError.message).toLowerCase().includes('timeout')
          ) {
            break;
          }
        }
      }
      console.log('[CNEB] Prioridad 3 (OpenRouter) no disponible. Conmutando a Prioridad 4 (OpenAI gpt-5.4-mini)...');
    } catch (errorOpenRouterGlobal: unknown) {
      const infoError = registrarErrorProveedorConsola(
        'OPENROUTER',
        MODELO_OPENROUTER_PRINCIPAL,
        errorOpenRouterGlobal
      );
      diagnosticoClaves.OPENROUTER = infoError.resumen;
    }
  } else {
    console.log(`[CNEB] Prioridad 3 (OpenRouter) omitida. Conmutando a Prioridad 4 (OpenAI gpt-5.4-mini)...`);
  }

  // ----------------------------------------------------------------------------
  // PRIORIDAD 4: OpenAI API — ÚNICAMENTE "gpt-5.4-mini" (Máximo 25 segundos / 25000ms)
  // Solo se ejecuta cuando Gemini, Groq y OpenRouter hayan fallado.
  // No realiza llamadas si OPENAI_API_KEY no está configurada o si la API no tiene créditos disponibles.
  // Si devuelve insufficient_quota, saldo insuficiente o límite de gasto, no reintenta y pasa a la contingencia local.
  // ----------------------------------------------------------------------------
  if (tieneOpenAI) {
    const openaiAbortController = new AbortController();
    try {
      const openaiClient = new OpenAI({
        apiKey: openaiApiKey,
        timeout: TIMEOUT_OPENAI_MS,
        maxRetries: 0,
        fetch: (...args) => globalThis.fetch(...args),
      });

      console.log(
        `[CNEB] Intentando Prioridad 4 (Último recurso IA) con OpenAI (modelo: "${OPENAI_MODEL}", timeout: ${TIMEOUT_OPENAI_MS}ms)...`
      );
      const completion = await ejecutarConTimeout(
        openaiClient.chat.completions.create(
          {
            model: OPENAI_MODEL,
            messages: [
              { role: 'system', content: systemPromptJsonOpenAI },
              { role: 'user', content: promptMaestro },
            ],
            response_format: { type: 'json_object' },
          },
          { signal: openaiAbortController.signal }
        ),
        TIMEOUT_OPENAI_MS,
        `OpenAI (${OPENAI_MODEL})`,
        openaiAbortController
      );

      const rawText = completion.choices?.[0]?.message?.content;
      if (!rawText) {
        throw new Error(`OpenAI (${OPENAI_MODEL}) devolvió una respuesta vacía.`);
      }

      const parsed = extraerJsonDeRespuestaIA(rawText);
      console.log(`[CNEB] Prioridad 4 (OpenAI "${OPENAI_MODEL}") respondió con éxito.`);
      return formatearDocumentoFinal(parsed);
    } catch (errorOpenAI: unknown) {
      if (!openaiAbortController.signal.aborted) {
        openaiAbortController.abort();
      }
      const sinCreditos = esErrorSinCreditosOpenAI(errorOpenAI);
      if (sinCreditos) {
        openaiSinCreditosDetectado = true;
      }
      const infoError = registrarErrorProveedorConsola(
        'OPENAI',
        OPENAI_MODEL,
        errorOpenAI
      );
      diagnosticoClaves.OPENAI = infoError.resumen;
      if (sinCreditos) {
        console.log(
          `[CNEB] Prioridad 4 (OpenAI "${OPENAI_MODEL}") reportó insufficient_quota / saldo insuficiente o límite de gasto. Sin reintentar, pasando a Prioridad 5 (Contingencia Local)...`
        );
      } else {
        console.log(
          '[CNEB] Prioridad 4 (OpenAI gpt-5.4-mini) falló o expiró por tiempo. Conmutando a Prioridad 5 (Contingencia Local)...'
        );
      }
    }
  } else if (!tieneClaveOpenAI) {
    console.log(
      '[CNEB] Prioridad 4 (OpenAI) omitida (OPENAI_API_KEY no configurada). Conmutando a Prioridad 5 (Contingencia Local)...'
    );
  } else {
    console.log(
      '[CNEB] Prioridad 4 (OpenAI) omitida (API sin créditos disponibles / insufficient_quota). Conmutando a Prioridad 5 (Contingencia Local)...'
    );
  }

  // ----------------------------------------------------------------------------
  // PRIORIDAD 5: Contingencia Local CNEB existente
  // Si todos los proveedores de IA fallaron o alcanzaron sus límites de cuota,
  // garantiza la entrega inmediata del documento curricular estructurado CNEB.
  // ----------------------------------------------------------------------------
  const debugFinal = construirDebugErrorGlobal();
  console.warn(
    `[CNEB Aviso] Proveedores externos no disponibles (${debugFinal}). Activando Prioridad 5: Contingencia Local CNEB.`
  );
  return formatearDocumentoFinal(baseContingencia);
}

/**
 * Valida la solicitud para PLANIFICACION_CONTEXTO (Educación Inicial — Ciclo I, Cuna).
 * Completamente independiente de validarPayloadCurricular (Primaria).
 */
export function validarPayloadPlanificacionContexto(body: unknown): {
  valido: boolean;
  errores: string[];
  advertencias: string[];
  datos?: ContextPlanningInputInicialV1;
} {
  const resultado = validateContextPlanningPayload(body);
  if (!resultado.valido) {
    return {
      valido: false,
      errores: resultado.errores,
      advertencias: resultado.advertencias,
    };
  }
  const datos = normalizeContextPlanningInput(body as Record<string, unknown>);
  return {
    valido: true,
    errores: [],
    advertencias: resultado.advertencias,
    datos,
  };
}

/**
 * Valida la salida estructurada ContextPlanningInicialV1.
 */
export function validarDocumentoPlanificacionContexto(doc: unknown) {
  return validateContextPlanningInicialV1(doc);
}

/**
 * Normaliza la salida de un proveedor de IA al contrato estricto ContextPlanningInicialV1,
 * usando la contingencia local determinista de Ciclo I para completar cualquier campo faltante
 * y sin inventar competencias oficiales del MINEDU.
 */
function normalizarContextPlanningResultado(
  parsedRaw: unknown,
  input: ContextPlanningInputInicialV1,
  base: ContextPlanningInicialV1
): ContextPlanningInicialV1 {
  const raw = parsedRaw && typeof parsedRaw === 'object' ? (parsedRaw as Record<string, unknown>) : {};
  const catalog = getInicialCicloICatalogStatus();
  const ageGroupLabel = formatAgesMonthsLabel(input.edadesMeses);

  const str = (v: unknown, fb: string): string =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim() : fb;
  const arrStr = (v: unknown, fb: string[]): string[] => {
    if (!Array.isArray(v)) return fb;
    const cleaned = v.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
    return cleaned.length > 0 ? cleaned : fb;
  };

  const carRaw = (raw.caracterizacionGrupo && typeof raw.caracterizacionGrupo === 'object'
    ? raw.caracterizacionGrupo
    : {}) as Record<string, unknown>;
  const obsRaw = (raw.observacionPedagogica && typeof raw.observacionPedagogica === 'object'
    ? raw.observacionPedagogica
    : {}) as Record<string, unknown>;
  const juegoRaw = (raw.actividadAutonomaYJuegoLibre && typeof raw.actividadAutonomaYJuegoLibre === 'object'
    ? raw.actividadAutonomaYJuegoLibre
    : {}) as Record<string, unknown>;
  const acompRaw = (raw.acompanamientoEInteraccionesAdulto && typeof raw.acompanamientoEInteraccionesAdulto === 'object'
    ? raw.acompanamientoEInteraccionesAdulto
    : {}) as Record<string, unknown>;
  const revRaw = (raw.revisionYReajusteContexto && typeof raw.revisionYReajusteContexto === 'object'
    ? raw.revisionYReajusteContexto
    : {}) as Record<string, unknown>;

  const propositosRaw = Array.isArray(raw.propositosAprendizaje) ? raw.propositosAprendizaje : [];
  const propositos =
    propositosRaw.length > 0
      ? propositosRaw
          .map((item, idx) => {
            const p = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
            const descripcion = str(p.descripcion, '');
            if (!descripcion) return null;
            return {
              id: str(p.id, `prop-ctx-${idx + 1}`),
              descripcion,
              origenCatalogo:
                catalog.status !== 'verified'
                  ? ('pendiente-extraccion' as const)
                  : p.origenCatalogo === 'catalogo-verificado'
                  ? ('catalogo-verificado' as const)
                  : ('observacion-docente' as const),
              criterioObservacion: str(
                p.criterioObservacion,
                base.propositosAprendizaje[0]?.criterioObservacion || 'Observar iniciativa y bienestar del niño.'
              ),
              // Solo permitir textos oficiales cuando el catálogo esté realmente verificado.
              ...(catalog.status === 'verified'
                ? {
                    competenciaReferencia: typeof p.competenciaReferencia === 'string' ? p.competenciaReferencia.trim() : undefined,
                    capacidadesReferencia: Array.isArray(p.capacidadesReferencia)
                      ? p.capacidadesReferencia.map((c) => String(c || '').trim()).filter(Boolean)
                      : undefined,
                    estandarReferencia: typeof p.estandarReferencia === 'string' ? p.estandarReferencia.trim() : undefined,
                    desempenoReferencia: typeof p.desempenoReferencia === 'string' ? p.desempenoReferencia.trim() : undefined,
                  }
                : {}),
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
      : base.propositosAprendizaje;

  const espacios =
    Array.isArray(raw.espaciosEducativos) && raw.espaciosEducativos.length > 0
      ? raw.espaciosEducativos
          .map((item) => {
            const e = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
            const nombre = str(e.nombre, input.espacioEducativo);
            return {
              nombre,
              descripcionDisposicion: str(e.descripcionDisposicion, base.espaciosEducativos[0].descripcionDisposicion),
              propositoDesarrollo: str(e.propositoDesarrollo, base.espaciosEducativos[0].propositoDesarrollo),
              seguridadYAccesibilidad: str(e.seguridadYAccesibilidad, base.espaciosEducativos[0].seguridadYAccesibilidad),
            };
          })
      : base.espaciosEducativos;

  const tiposMat = new Set(['natural', 'no-estructurado', 'cotidiano', 'sensorial', 'motriz', 'lectura', 'otro']);
  const materiales =
    Array.isArray(raw.materialesYRecursos) && raw.materialesYRecursos.length > 0
      ? raw.materialesYRecursos.map((item) => {
          const m = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          const rawTipo = str(m.tipo, 'no-estructurado');
          return {
            nombre: str(m.nombre, 'Material de exploración seguro'),
            tipo: (tiposMat.has(rawTipo) ? rawTipo : 'no-estructurado') as ContextPlanningInicialV1['materialesYRecursos'][number]['tipo'],
            disposicion: str(m.disposicion, 'Al alcance directo de los niños en cestos o repisas bajas.'),
            posibilidadesExploracion: str(m.posibilidadesExploracion, 'Exploración sensorial, manipulación y juego espontáneo.'),
            criterioSeguridad: str(m.criterioSeguridad, 'Tamaño seguro, limpio y sin bordes cortantes.'),
          };
        })
      : base.materialesYRecursos;

  const momentosValidos = new Set([
    'Alimentación',
    'Higiene y cambio de pañal',
    'Descanso y sueño',
    'Vestido',
    'Acogida y despedida',
    'Otro momento de cuidado',
  ]);
  const momentos =
    Array.isArray(raw.momentosCuidado) && raw.momentosCuidado.length > 0
      ? raw.momentosCuidado.map((item) => {
          const mc = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          const mom = str(mc.momento, 'Otro momento de cuidado');
          return {
            momento: (momentosValidos.has(mom) ? mom : 'Otro momento de cuidado') as ContextPlanningInicialV1['momentosCuidado'][number]['momento'],
            intencionPedagogica: str(mc.intencionPedagogica, base.momentosCuidado[0].intencionPedagogica),
            anticipacionYParticipacion: str(mc.anticipacionYParticipacion, base.momentosCuidado[0].anticipacionYParticipacion),
            acompanamientoAdulto: str(mc.acompanamientoAdulto, base.momentosCuidado[0].acompanamientoAdulto),
          };
        })
      : base.momentosCuidado;

  const evidencias =
    Array.isArray(raw.evidenciasAprendizaje) && raw.evidenciasAprendizaje.length > 0
      ? raw.evidenciasAprendizaje.map((item) => {
          const ev = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          return {
            tipoEvidencia: str(ev.tipoEvidencia, 'Observación de juego libre'),
            queObservar: str(ev.queObservar, 'Iniciativa, desplazamientos e interacciones espontáneas.'),
            instrumento: str(ev.instrumento, 'Registro anecdótico'),
            frecuenciaRegistro: str(ev.frecuenciaRegistro, 'Semanal'),
          };
        })
      : base.evidenciasAprendizaje;

  return {
    schemaVersion: 'ContextPlanningInicialV1',
    tipoDocumento: 'PLANIFICACION_CONTEXTO',
    titulo: str(raw.titulo, base.titulo),
    subtitulo: str(raw.subtitulo, base.subtitulo || `Educación Inicial · Ciclo I (Cuna) · ${ageGroupLabel}`),
    fechaGeneracion: str(raw.fechaGeneracion, base.fechaGeneracion),
    identificacion: {
      institucionEducativa: input.institucionEducativa,
      nombreGrupoAula: input.nombreGrupoAula,
      docente: input.docente || base.identificacion.docente,
      periodo: input.periodo || base.identificacion.periodo,
      fechaInicio: input.fechaInicio,
      fechaFin: input.fechaFin,
      duracionReferencial: input.duracionReferencial || base.identificacion.duracionReferencial,
      level: 'Inicial',
      cycle: 'I',
      service: 'Cuna',
      agesMonths: input.edadesMeses,
      ageGroupLabel,
      cantidadNinos: input.cantidadNinos,
    },
    catalogMeta: {
      catalogId: 'CNEB-INICIAL',
      catalogVersion: catalog.version,
      status: catalog.status,
      avisoCatalogo: base.catalogMeta.avisoCatalogo,
    },
    caracterizacionGrupo: {
      descripcionGeneral: str(carRaw.descripcionGeneral, base.caracterizacionGrupo.descripcionGeneral),
      diversidadEdadesYEtapas: str(carRaw.diversidadEdadesYEtapas, base.caracterizacionGrupo.diversidadEdadesYEtapas),
      necesidadesParticulares: str(carRaw.necesidadesParticulares, base.caracterizacionGrupo.necesidadesParticulares),
      caracterizacionPorObservacion: str(carRaw.caracterizacionPorObservacion, base.caracterizacionGrupo.caracterizacionPorObservacion),
    },
    observacionPedagogica: {
      interesesObservados: arrStr(obsRaw.interesesObservados, base.observacionPedagogica.interesesObservados),
      necesidadesIdentificadas: arrStr(obsRaw.necesidadesIdentificadas, base.observacionPedagogica.necesidadesIdentificadas),
      actuacionesYExploracionesObservadas: arrStr(
        obsRaw.actuacionesYExploracionesObservadas,
        base.observacionPedagogica.actuacionesYExploracionesObservadas
      ),
      interaccionesObservadas: arrStr(obsRaw.interaccionesObservadas, base.observacionPedagogica.interaccionesObservadas),
      situacionesEnCuidados: arrStr(obsRaw.situacionesEnCuidados, base.observacionPedagogica.situacionesEnCuidados),
      sintesisInterpretativa: str(obsRaw.sintesisInterpretativa, base.observacionPedagogica.sintesisInterpretativa),
    },
    propositosAprendizaje: propositos.length > 0 ? propositos : base.propositosAprendizaje,
    criteriosObservacion: arrStr(raw.criteriosObservacion, base.criteriosObservacion),
    espaciosEducativos: espacios,
    materialesYRecursos: materiales,
    momentosCuidado: momentos,
    actividadAutonomaYJuegoLibre: {
      descripcionGeneral: str(juegoRaw.descripcionGeneral, base.actividadAutonomaYJuegoLibre.descripcionGeneral),
      rolDelNino: str(juegoRaw.rolDelNino, base.actividadAutonomaYJuegoLibre.rolDelNino),
      organizacionTiempoYEspacio: str(juegoRaw.organizacionTiempoYEspacio, base.actividadAutonomaYJuegoLibre.organizacionTiempoYEspacio),
      respetoRitmoEIniciativa: str(juegoRaw.respetoRitmoEIniciativa, base.actividadAutonomaYJuegoLibre.respetoRitmoEIniciativa),
      alertasNoDirectividad: str(juegoRaw.alertasNoDirectividad, base.actividadAutonomaYJuegoLibre.alertasNoDirectividad),
    },
    acompanamientoEInteraccionesAdulto: {
      presenciaYDisponibilidad: str(acompRaw.presenciaYDisponibilidad, base.acompanamientoEInteraccionesAdulto.presenciaYDisponibilidad),
      interaccionesSensibles: str(acompRaw.interaccionesSensibles, base.acompanamientoEInteraccionesAdulto.interaccionesSensibles),
      comunicacionYLenguaje: str(acompRaw.comunicacionYLenguaje, base.acompanamientoEInteraccionesAdulto.comunicacionYLenguaje),
      contencionEmocional: str(acompRaw.contencionEmocional, base.acompanamientoEInteraccionesAdulto.contencionEmocional),
      intervencionesRespetuosas: str(acompRaw.intervencionesRespetuosas, base.acompanamientoEInteraccionesAdulto.intervencionesRespetuosas),
    },
    evidenciasAprendizaje: evidencias,
    instrumentosObservacion: arrStr(raw.instrumentosObservacion, base.instrumentosObservacion),
    revisionYReajusteContexto: {
      aspectosARevisar: arrStr(revRaw.aspectosARevisar, base.revisionYReajusteContexto.aspectosARevisar),
      preguntasReflexionDocente: arrStr(revRaw.preguntasReflexionDocente, base.revisionYReajusteContexto.preguntasReflexionDocente),
      posiblesReajustesContexto: arrStr(revRaw.posiblesReajustesContexto, base.revisionYReajusteContexto.posiblesReajustesContexto),
      notasReajuste: str(revRaw.notasReajuste, base.revisionYReajusteContexto.notasReajuste || ''),
    },
  };
}

/**
 * Envuelve ContextPlanningInicialV1 dentro del contenedor compatible DocumentoCurricularCNEB
 * para reutilizar Mis planificaciones, sidebar, persistencia Neon, editor y exportación PDF
 * SIN simular una sesión de Primaria ni insertar competencias de Primaria.
 */
export function toDocumentoCurricularCompat(
  plan: ContextPlanningInicialV1
): DocumentoCurricularCNEB {
  const id = `ctx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    fechaGeneracion: plan.fechaGeneracion,
    tipoDocumento: 'PLANIFICACION_CONTEXTO',
    nivelEducativo: 'Inicial',
    codigoNormativo: `CNEB-INICIAL · Ciclo I (Cuna) · v${plan.catalogMeta.catalogVersion} (${plan.catalogMeta.status})`,
    tituloDocumento: plan.titulo,
    datosInformativos: {
      dre: '',
      ugel: '',
      institucionEducativa: plan.identificacion.institucionEducativa,
      nivel: 'Educación Inicial',
      ciclo: 'Ciclo I',
      gradoYSeccion: `${plan.identificacion.nombreGrupoAula} (${plan.identificacion.ageGroupLabel})`,
      areaCurricular: 'Planificación de Contexto (Cuna)',
      periodoLectivo: plan.identificacion.periodo,
      duracionEstimada: plan.identificacion.duracionReferencial,
      docenteResponsable: plan.identificacion.docente,
      directorIE: '',
    },
    descripcionGeneralYCaracterizacion: plan.caracterizacionGrupo.descripcionGeneral,
    situacionSignificativa: {
      contextoReal: plan.observacionPedagogica.sintesisInterpretativa,
      retoPedagogico: '',
      productoIntegrador: '',
    },
    // Cero competencias ni secuencias de Primaria simuladas.
    propositosAprendizaje: [],
    competenciasTransversales: [],
    enfoquesTransversales: [],
    secuenciaDidactica: [],
    orientacionesEvaluacion: [],
    materialesYBibliografia: {
      paraElDocente: [],
      paraElEstudiante: [],
    },
    planificacionContexto: plan,
  };
}

/**
 * Genera una Planificación de Contexto para Educación Inicial — Ciclo I (Cuna)
 * reutilizando la cadena de 5 prioridades de NEXUS (Gemini → Groq → OpenRouter → OpenAI → Contingencia Ciclo I).
 */
export async function generarPlanificacionContextoInicialCore(
  input: ContextPlanningInputInicialV1
): Promise<ContextPlanningInicialV1> {
  const baseContingencia = construirContingenciaPlanificacionContexto(input);
  const prompt = buildContextPlanningPrompt(input);

  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const groqApiKey = (process.env.GROQ_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const openRouterApiKey = (process.env.OPENROUTER_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const openaiApiKey = (process.env.OPENAI_API_KEY || '').trim().replace(/^["']|["']$/g, '');

  const tieneGemini = esApiKeyValida(geminiApiKey, 'MY_GEMINI_API_KEY');
  const tieneGroq = esApiKeyValida(groqApiKey, 'MY_GROQ_API_KEY');
  const tieneOpenRouter = esApiKeyValida(openRouterApiKey, 'MY_OPENROUTER_API_KEY');
  const tieneClaveOpenAI = esApiKeyValida(openaiApiKey, 'MY_OPENAI_API_KEY');
  const openaiCreditosDeshabilitadosPorEnv =
    (process.env.OPENAI_HAS_CREDITS || '').trim().toLowerCase() === 'false' ||
    (process.env.OPENAI_DISABLED || '').trim().toLowerCase() === 'true';
  const tieneOpenAI =
    tieneClaveOpenAI && !openaiSinCreditosDetectado && !openaiCreditosDeshabilitadosPorEnv;

  const validarOCaer = (parsed: unknown, providerLabel: string): ContextPlanningInicialV1 | null => {
    const normalized = normalizarContextPlanningResultado(parsed, input, baseContingencia);
    const check = validateContextPlanningInicialV1(normalized);
    if (!check.valido) {
      console.warn(`[Inicial Ciclo I] Respuesta de ${providerLabel} inválida:`, check.errores);
      return null;
    }
    return normalized;
  };

  // 1. Gemini
  if (tieneGemini) {
    const ac = new AbortController();
    try {
      const genAI = new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await ejecutarConTimeout(
        genAI.models.generateContent({
          model: MODELO_PRINCIPAL_GEMINI,
          contents: prompt,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION_INICIAL_CICLO_I,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            abortSignal: ac.signal,
          },
        }),
        TIMEOUT_GEMINI_NIVEL_1_MS,
        `Gemini (${MODELO_PRINCIPAL_GEMINI})`,
        ac
      );
      if (response.text) {
        const parsed = extraerJsonDeRespuestaIA(response.text);
        const ok = validarOCaer(parsed, 'Gemini');
        if (ok) return ok;
      }
    } catch (err) {
      if (!ac.signal.aborted) ac.abort();
      registrarErrorProveedorConsola('GEMINI', MODELO_PRINCIPAL_GEMINI, err);
    }
  }

  // 2. Groq
  if (tieneGroq) {
    const groqClient = new OpenAI({
      apiKey: groqApiKey,
      baseURL: GROQ_BASE_URL,
      timeout: TIMEOUT_GROQ_POR_MODELO_MS,
      maxRetries: 0,
      fetch: (...args) => globalThis.fetch(...args),
    });
    for (const modeloGroq of MODELOS_GROQ_NIVEL_2) {
      const ac = new AbortController();
      try {
        const completion = await ejecutarConTimeout(
          groqClient.chat.completions.create(
            {
              model: modeloGroq,
              messages: [
                { role: 'system', content: SYSTEM_INSTRUCTION_INICIAL_CICLO_I },
                { role: 'user', content: prompt },
              ],
              temperature: 0.4,
              max_tokens: 6144,
              response_format: { type: 'json_object' },
            },
            { signal: ac.signal }
          ),
          TIMEOUT_GROQ_POR_MODELO_MS,
          `Groq (${modeloGroq})`,
          ac
        );
        const rawText = completion.choices?.[0]?.message?.content;
        if (rawText) {
          const parsed = extraerJsonDeRespuestaIA(rawText);
          const ok = validarOCaer(parsed, `Groq (${modeloGroq})`);
          if (ok) return ok;
        }
      } catch (err) {
        if (!ac.signal.aborted) ac.abort();
        registrarErrorProveedorConsola('GROQ', modeloGroq, err);
      }
    }
  }

  // 3. OpenRouter
  if (tieneOpenRouter) {
    const openRouterHeaders: Record<string, string> = {
      'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
      'X-Title': 'NEXUS Planificador Inicial Ciclo I',
    };
    const openRouterClient = new OpenAI({
      apiKey: openRouterApiKey,
      baseURL: OPENROUTER_BASE_URL,
      timeout: TIMEOUT_OPENROUTER_MS,
      maxRetries: 0,
      defaultHeaders: openRouterHeaders,
      fetch: (...args) => globalThis.fetch(...args),
    });
    for (const modelo of MODELOS_OPENROUTER_NIVEL_3) {
      const ac = new AbortController();
      try {
        const completion = await ejecutarConTimeout(
          openRouterClient.chat.completions.create(
            {
              model: modelo,
              messages: [
                { role: 'system', content: SYSTEM_INSTRUCTION_INICIAL_CICLO_I },
                { role: 'user', content: prompt },
              ],
              temperature: 0.4,
              max_tokens: 4096,
            },
            { signal: ac.signal, headers: openRouterHeaders }
          ),
          TIMEOUT_OPENROUTER_MS,
          `OpenRouter (${modelo})`,
          ac
        );
        const rawText = completion.choices?.[0]?.message?.content;
        if (rawText) {
          const parsed = extraerJsonDeRespuestaIA(rawText);
          const ok = validarOCaer(parsed, `OpenRouter (${modelo})`);
          if (ok) return ok;
        }
      } catch (err) {
        if (!ac.signal.aborted) ac.abort();
        registrarErrorProveedorConsola('OPENROUTER', modelo, err);
      }
    }
  }

  // 4. OpenAI
  if (tieneOpenAI) {
    const ac = new AbortController();
    try {
      const openaiClient = new OpenAI({
        apiKey: openaiApiKey,
        timeout: TIMEOUT_OPENAI_MS,
        maxRetries: 0,
        fetch: (...args) => globalThis.fetch(...args),
      });
      const completion = await ejecutarConTimeout(
        openaiClient.chat.completions.create(
          {
            model: OPENAI_MODEL,
            messages: [
              { role: 'system', content: SYSTEM_INSTRUCTION_INICIAL_CICLO_I },
              { role: 'user', content: prompt },
            ],
            response_format: { type: 'json_object' },
          },
          { signal: ac.signal }
        ),
        TIMEOUT_OPENAI_MS,
        `OpenAI (${OPENAI_MODEL})`,
        ac
      );
      const rawText = completion.choices?.[0]?.message?.content;
      if (rawText) {
        const parsed = extraerJsonDeRespuestaIA(rawText);
        const ok = validarOCaer(parsed, `OpenAI (${OPENAI_MODEL})`);
        if (ok) return ok;
      }
    } catch (err) {
      if (!ac.signal.aborted) ac.abort();
      if (esErrorSinCreditosOpenAI(err)) openaiSinCreditosDetectado = true;
      registrarErrorProveedorConsola('OPENAI', OPENAI_MODEL, err);
    }
  }

  // 5. Contingencia local determinista exclusiva de Ciclo I (Cuna)
  console.warn('[Inicial Ciclo I] Utilizando contingencia local determinista de Planificación de Contexto.');
  return baseContingencia;
}

/**
 * Valida payloads de Educación Inicial — Ciclo II (Jardín: PCA, UNIDAD, SESION)
 * utilizando exclusivamente el catálogo CNEB-INICIAL sin fallback a Primaria.
 */
export function validarPayloadInicialJardin(body: unknown) {
  return validateJardinPlanningPayload(body);
}

/**
 * Valida la integridad estructural de un documento de Educación Inicial — Ciclo II (Jardín)
 * sin imponer las reglas exclusivas de Primaria (p. ej. 8 unidades obligatorias o transversales forzadas).
 */
export function validarDocumentoInicialJardin(doc: DocumentoCurricularCNEB): {
  valido: boolean;
  errores: string[];
} {
  const errores: string[] = [];
  if (!doc || typeof doc !== 'object') {
    return { valido: false, errores: ['El documento de Inicial Ciclo II no es un objeto válido.'] };
  }
  if (doc.nivelEducativo !== 'Inicial') {
    errores.push('nivelEducativo debe ser "Inicial".');
  }
  if (!['PCA', 'UNIDAD', 'SESION'].includes(String(doc.tipoDocumento))) {
    errores.push('tipoDocumento inválido para Jardín (Ciclo II).');
  }
  if (!doc.tituloDocumento || !doc.tituloDocumento.trim()) {
    errores.push('El documento debe incluir tituloDocumento.');
  }
  if (!doc.datosInformativos || !doc.datosInformativos.gradoYSeccion) {
    errores.push('Faltan datosInformativos del aula de Ciclo II.');
  }
  if (!Array.isArray(doc.propositosAprendizaje) || doc.propositosAprendizaje.length === 0) {
    errores.push('propositosAprendizaje debe incluir al menos una competencia de Ciclo II.');
  }
  if (!Array.isArray(doc.secuenciaDidactica) || doc.secuenciaDidactica.length === 0) {
    errores.push('secuenciaDidactica debe incluir al menos un bloque/unidad/momento.');
  }
  if (!doc.situacionSignificativa || !doc.situacionSignificativa.contextoReal) {
    errores.push('Falta situacionSignificativa.contextoReal.');
  }
  if (!doc.seleccionCurricularInicial || doc.seleccionCurricularInicial.catalogId !== 'CNEB-INICIAL') {
    errores.push('Falta la trazabilidad seleccionCurricularInicial de CNEB-INICIAL.');
  }
  if (/R\.M\.?\s*(?:N\.?°?\s*)?649/i.test(JSON.stringify(doc))) {
    errores.push('El documento contiene referencias prohibidas a Primaria (R.M. 649).');
  }
  return { valido: errores.length === 0, errores };
}

function esSolicitudInicialCicloII(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false;
  const raw = body as Record<string, unknown>;
  const nivel = String(raw.nivel || raw.nivelEducativo || '').trim().toLowerCase();
  const ciclo = String(raw.ciclo || '').trim().toUpperCase().replace(/^CICLO\s*/i, '');
  const tipo = String(raw.tipoDocumento || '').trim().toUpperCase();
  if (tipo === 'PLANIFICACION_CONTEXTO') return false;
  return nivel === 'inicial' && (ciclo === 'II' || Boolean(raw.seleccionCurricularInicial));
}

function normalizarResultadoInicialJardin(
  parsed: unknown,
  input: JardinPlanningInputV1,
  base: DocumentoCurricularCNEB
): DocumentoCurricularCNEB {
  if (!parsed || typeof parsed !== 'object') return base;
  const p = parsed as Record<string, unknown>;
  const safeStr = (val: unknown, fallback: string) =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;
  const safeArr = <T,>(val: unknown, fallback: T[]) =>
    Array.isArray(val) && val.length > 0 ? (val as T[]) : fallback;

  const infoRaw = p.datosInformativos && typeof p.datosInformativos === 'object'
    ? (p.datosInformativos as Record<string, unknown>)
    : {};
  const sitRaw = p.situacionSignificativa && typeof p.situacionSignificativa === 'object'
    ? (p.situacionSignificativa as Record<string, unknown>)
    : {};
  const matRaw = p.materialesYBibliografia && typeof p.materialesYBibliografia === 'object'
    ? (p.materialesYBibliografia as Record<string, unknown>)
    : {};

  // Proteger contra contaminación de Primaria (R.M. 649 / Base Diez)
  const rawJson = JSON.stringify(parsed);
  if (/R\.M\.?\s*(?:N\.?°?\s*)?649/i.test(rawJson)) {
    console.warn('[Inicial Ciclo II] Se detectó referencia a Primaria (R.M. 649); usando contingencia oficial de Inicial.');
    return base;
  }

  return {
    ...base,
    tituloDocumento: safeStr(p.tituloDocumento, base.tituloDocumento),
    codigoNormativo: base.codigoNormativo,
    tipoDocumento: input.tipoDocumento,
    nivelEducativo: 'Inicial',
    datosInformativos: {
      dre: safeStr(infoRaw.dre, base.datosInformativos.dre),
      ugel: safeStr(infoRaw.ugel, base.datosInformativos.ugel),
      institucionEducativa: safeStr(infoRaw.institucionEducativa, base.datosInformativos.institucionEducativa),
      nivel: 'Educación Inicial',
      ciclo: 'Ciclo II',
      gradoYSeccion: input.edad,
      areaCurricular: input.area,
      periodoLectivo: input.periodo,
      duracionEstimada: safeStr(infoRaw.duracionEstimada, base.datosInformativos.duracionEstimada),
      docenteResponsable: safeStr(infoRaw.docenteResponsable, base.datosInformativos.docenteResponsable),
      directorIE: safeStr(infoRaw.directorIE, base.datosInformativos.directorIE),
    },
    descripcionGeneralYCaracterizacion: safeStr(
      p.descripcionGeneralYCaracterizacion,
      base.descripcionGeneralYCaracterizacion
    ),
    situacionSignificativa: {
      contextoReal: safeStr(sitRaw.contextoReal, base.situacionSignificativa.contextoReal),
      retoPedagogico: safeStr(sitRaw.retoPedagogico, base.situacionSignificativa.retoPedagogico),
      productoIntegrador: safeStr(sitRaw.productoIntegrador, base.situacionSignificativa.productoIntegrador),
    },
    propositosAprendizaje: safeArr(p.propositosAprendizaje, base.propositosAprendizaje),
    competenciasTransversales: safeArr(p.competenciasTransversales, base.competenciasTransversales),
    enfoquesTransversales: safeArr(p.enfoquesTransversales, base.enfoquesTransversales),
    secuenciaDidactica: safeArr(p.secuenciaDidactica, base.secuenciaDidactica),
    orientacionesEvaluacion: safeArr(p.orientacionesEvaluacion, base.orientacionesEvaluacion),
    materialesYBibliografia: {
      paraElDocente: safeArr(matRaw.paraElDocente, base.materialesYBibliografia.paraElDocente),
      paraElEstudiante: safeArr(matRaw.paraElEstudiante, base.materialesYBibliografia.paraElEstudiante),
    },
    seleccionCurricularInicial: input.seleccionCurricularInicial,
  };
}

/**
 * Genera PCA, UNIDAD o SESION independiente para Educación Inicial — Ciclo II (Jardín)
 * reutilizando la cadena de 5 prioridades de NEXUS (Gemini → Groq → OpenRouter → OpenAI → Contingencia Inicial).
 */
export async function generarDocumentoInicialJardinCore(
  input: JardinPlanningInputV1
): Promise<{ documento: DocumentoCurricularCNEB; advertencias: string[] }> {
  const baseContingencia: DocumentoCurricularCNEB = {
    ...construirContingenciaInicialJardin(input),
    seleccionCurricularInicial: input.seleccionCurricularInicial,
  };
  const { prompt, advertencias } = buildInicialJardinPrompt(input);

  const geminiApiKey = (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const groqApiKey = (process.env.GROQ_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const openRouterApiKey = (process.env.OPENROUTER_API_KEY || '').trim().replace(/^["']|["']$/g, '');
  const openaiApiKey = (process.env.OPENAI_API_KEY || '').trim().replace(/^["']|["']$/g, '');

  const tieneGemini = esApiKeyValida(geminiApiKey, 'MY_GEMINI_API_KEY');
  const tieneGroq = esApiKeyValida(groqApiKey, 'MY_GROQ_API_KEY');
  const tieneOpenRouter = esApiKeyValida(openRouterApiKey, 'MY_OPENROUTER_API_KEY');
  const tieneClaveOpenAI = esApiKeyValida(openaiApiKey, 'MY_OPENAI_API_KEY');
  const openaiCreditosDeshabilitadosPorEnv =
    (process.env.OPENAI_HAS_CREDITS || '').trim().toLowerCase() === 'false' ||
    (process.env.OPENAI_DISABLED || '').trim().toLowerCase() === 'true';
  const tieneOpenAI =
    tieneClaveOpenAI && !openaiSinCreditosDetectado && !openaiCreditosDeshabilitadosPorEnv;

  const validarOCaer = (parsed: unknown, label: string): DocumentoCurricularCNEB | null => {
    const normalized = normalizarResultadoInicialJardin(parsed, input, baseContingencia);
    const check = validarDocumentoInicialJardin(normalized);
    if (!check.valido) {
      console.warn(`[Inicial Ciclo II] Respuesta de ${label} incompleta:`, check.errores);
      return null;
    }
    return normalized;
  };

  if (tieneGemini) {
    const ac = new AbortController();
    try {
      const genAI = new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const response = await ejecutarConTimeout(
        genAI.models.generateContent({
          model: MODELO_PRINCIPAL_GEMINI,
          contents: prompt,
          config: {
            systemInstruction: SYSTEM_INSTRUCTION_INICIAL_CICLO_II,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            abortSignal: ac.signal,
          },
        }),
        TIMEOUT_GEMINI_NIVEL_1_MS,
        `Gemini (${MODELO_PRINCIPAL_GEMINI})`,
        ac
      );
      if (response.text) {
        const ok = validarOCaer(extraerJsonDeRespuestaIA(response.text), 'Gemini');
        if (ok) return { documento: ok, advertencias };
      }
    } catch (err) {
      if (!ac.signal.aborted) ac.abort();
      registrarErrorProveedorConsola('GEMINI', MODELO_PRINCIPAL_GEMINI, err);
    }
  }

  if (tieneGroq) {
    const groqClient = new OpenAI({
      apiKey: groqApiKey,
      baseURL: GROQ_BASE_URL,
      timeout: TIMEOUT_GROQ_POR_MODELO_MS,
      maxRetries: 0,
      fetch: (...args) => globalThis.fetch(...args),
    });
    for (const modeloGroq of MODELOS_GROQ_NIVEL_2) {
      const ac = new AbortController();
      try {
        const completion = await ejecutarConTimeout(
          groqClient.chat.completions.create(
            {
              model: modeloGroq,
              messages: [
                { role: 'system', content: SYSTEM_INSTRUCTION_INICIAL_CICLO_II },
                { role: 'user', content: prompt },
              ],
              temperature: 0.4,
              max_tokens: 6144,
              response_format: { type: 'json_object' },
            },
            { signal: ac.signal }
          ),
          TIMEOUT_GROQ_POR_MODELO_MS,
          `Groq (${modeloGroq})`,
          ac
        );
        const rawText = completion.choices?.[0]?.message?.content;
        if (rawText) {
          const ok = validarOCaer(extraerJsonDeRespuestaIA(rawText), `Groq (${modeloGroq})`);
          if (ok) return { documento: ok, advertencias };
        }
      } catch (err) {
        if (!ac.signal.aborted) ac.abort();
        registrarErrorProveedorConsola('GROQ', modeloGroq, err);
      }
    }
  }

  if (tieneOpenRouter) {
    const openRouterHeaders: Record<string, string> = {
      'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
      'X-Title': 'NEXUS Planificador Inicial Ciclo II',
    };
    const openRouterClient = new OpenAI({
      apiKey: openRouterApiKey,
      baseURL: OPENROUTER_BASE_URL,
      timeout: TIMEOUT_OPENROUTER_MS,
      maxRetries: 0,
      defaultHeaders: openRouterHeaders,
      fetch: (...args) => globalThis.fetch(...args),
    });
    for (const modelo of MODELOS_OPENROUTER_NIVEL_3) {
      const ac = new AbortController();
      try {
        const completion = await ejecutarConTimeout(
          openRouterClient.chat.completions.create(
            {
              model: modelo,
              messages: [
                { role: 'system', content: SYSTEM_INSTRUCTION_INICIAL_CICLO_II },
                { role: 'user', content: prompt },
              ],
              temperature: 0.4,
              max_tokens: 4096,
            },
            { signal: ac.signal, headers: openRouterHeaders }
          ),
          TIMEOUT_OPENROUTER_MS,
          `OpenRouter (${modelo})`,
          ac
        );
        const rawText = completion.choices?.[0]?.message?.content;
        if (rawText) {
          const ok = validarOCaer(extraerJsonDeRespuestaIA(rawText), `OpenRouter (${modelo})`);
          if (ok) return { documento: ok, advertencias };
        }
      } catch (err) {
        if (!ac.signal.aborted) ac.abort();
        registrarErrorProveedorConsola('OPENROUTER', modelo, err);
      }
    }
  }

  if (tieneOpenAI) {
    const ac = new AbortController();
    try {
      const openaiClient = new OpenAI({
        apiKey: openaiApiKey,
        timeout: TIMEOUT_OPENAI_MS,
        maxRetries: 0,
        fetch: (...args) => globalThis.fetch(...args),
      });
      const completion = await ejecutarConTimeout(
        openaiClient.chat.completions.create(
          {
            model: OPENAI_MODEL,
            messages: [
              { role: 'system', content: SYSTEM_INSTRUCTION_INICIAL_CICLO_II },
              { role: 'user', content: prompt },
            ],
            response_format: { type: 'json_object' },
          },
          { signal: ac.signal }
        ),
        TIMEOUT_OPENAI_MS,
        `OpenAI (${OPENAI_MODEL})`,
        ac
      );
      const rawText = completion.choices?.[0]?.message?.content;
      if (rawText) {
        const ok = validarOCaer(extraerJsonDeRespuestaIA(rawText), `OpenAI (${OPENAI_MODEL})`);
        if (ok) return { documento: ok, advertencias };
      }
    } catch (err) {
      if (!ac.signal.aborted) ac.abort();
      if (esErrorSinCreditosOpenAI(err)) openaiSinCreditosDetectado = true;
      registrarErrorProveedorConsola('OPENAI', OPENAI_MODEL, err);
    }
  }

  console.warn('[Inicial Ciclo II] Utilizando contingencia local determinista exclusiva de Educación Inicial.');
  return {
    documento: baseContingencia,
    advertencias: [
      ...advertencias,
      'Se empleó la contingencia pedagógica local de Educación Inicial (Ciclo II) porque no hubo respuesta válida de los proveedores externos de IA.',
    ],
  };
}

/**
 * Handler estándar Next.js 14+ App Router: POST /api/generar-documento
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const body: unknown = await request.json();

    // Rama independiente exclusiva: Planificación de Contexto — Educación Inicial, Ciclo I (Cuna)
    const tipoReq = String(
      body && typeof body === 'object' ? (body as Record<string, unknown>).tipoDocumento || '' : ''
    )
      .trim()
      .toUpperCase();

    if (tipoReq === 'PLANIFICACION_CONTEXTO') {
      const validacionCtx = validarPayloadPlanificacionContexto(body);
      if (!validacionCtx.valido || !validacionCtx.datos) {
        return Response.json(
          {
            ok: false,
            success: false,
            error: 'Datos de Planificación de Contexto incompletos o inválidos.',
            detalles: validacionCtx.errores,
          },
          { status: 400 }
        );
      }
      const planificacionContexto = await generarPlanificacionContextoInicialCore(validacionCtx.datos);
      const checkSalida = validarDocumentoPlanificacionContexto(planificacionContexto);
      if (!checkSalida.valido) {
        return Response.json(
          {
            ok: false,
            success: false,
            error: 'La planificación generada no cumplió la validación de Ciclo I.',
            detalles: checkSalida.errores,
          },
          { status: 422 }
        );
      }
      const documento = toDocumentoCurricularCompat(planificacionContexto);
      return Response.json(
        {
          ok: true,
          success: true,
          documento,
          data: documento,
          planificacionContexto,
          advertencias: [...validacionCtx.advertencias, ...checkSalida.advertencias],
        },
        { status: 200 }
      );
    }

    // Rama independiente exclusiva: Educación Inicial — Ciclo II (Jardín: PCA, UNIDAD, SESION)
    if (esSolicitudInicialCicloII(body)) {
      const validacionJardin = validarPayloadInicialJardin(body);
      if (!validacionJardin.valido || !validacionJardin.datos) {
        return Response.json(
          {
            ok: false,
            success: false,
            error: 'Datos de planificación de Jardín (Inicial Ciclo II) incompletos o inválidos.',
            detalles: validacionJardin.errores,
          },
          { status: 400 }
        );
      }
      const { documento, advertencias } = await generarDocumentoInicialJardinCore(validacionJardin.datos);
      return Response.json(
        {
          ok: true,
          success: true,
          documento,
          data: documento,
          advertencias: Array.from(new Set([...validacionJardin.advertencias, ...advertencias])),
        },
        { status: 200 }
      );
    }

    const validacion = validarPayloadCurricular(body);

    if (!validacion.valido || !validacion.datos) {
      return Response.json(
        {
          ok: false,
          success: false,
          error: 'Datos de planificación incompletos o inválidos.',
          detalles: validacion.errores,
        },
        { status: 400 }
      );
    }

    const documento = await generarDocumentoCurricularCore(validacion.datos);
    const nivelSolicitado = validacion.datos.nivel || 'Primaria';
    const gradoNumero = Number(validacion.datos.grado.match(/[1-6]/)?.[0] || 1);
    const cicloSolicitado = nivelSolicitado === 'Inicial' ? 'Ciclo II' : nivelSolicitado === 'Secundaria' ? (gradoNumero <= 2 ? 'Ciclo VI' : 'Ciclo VII') : (gradoNumero <= 2 ? 'Ciclo III' : gradoNumero <= 4 ? 'Ciclo IV' : 'Ciclo V');
    documento.nivelEducativo = nivelSolicitado;
    documento.datosInformativos.nivel = `Educación ${nivelSolicitado}`;
    documento.datosInformativos.ciclo = cicloSolicitado;
    documento.datosInformativos.gradoYSeccion = validacion.datos.grado;
    documento.datosInformativos.areaCurricular = validacion.datos.area;
    const verificacionIntegridad = validarDocumentoCurricularCompleto(documento);

    if (!verificacionIntegridad.valido) {
      throw new Error(
        `Documento curricular incompleto: ${verificacionIntegridad.errores.join(' | ')}`
      );
    }

    return Response.json(
      {
        ok: true,
        success: true,
        documento,
        data: documento,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const debugError =
      error instanceof ErrorAltaDemandaIA && error.debugError
        ? error.debugError
        : error instanceof Error
        ? error.message
        : 'Revisar configuración de claves GEMINI_API_KEY, GROQ_API_KEY y OPENROUTER_API_KEY.';
    const diagnosticoClaves =
      error instanceof ErrorAltaDemandaIA ? error.diagnosticoClaves : undefined;

    return Response.json(
      {
        ok: false,
        success: false,
        status: 503,
        error: MENSAJE_ALTA_DEMANDA_IA_503,
        message: MENSAJE_ALTA_DEMANDA_IA_503,
        debugError,
        diagnosticoClaves,
      },
      { status: 503 }
    );
  }
}
