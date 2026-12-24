/**
 * @file src/lib/ai/provider-router.ts
 * @description Enrutador unificado multiprovedor de IA con conmutación inmediata (failover),
 * circuit breaker en memoria, presupuestos de tiempo por proveedor, cero reintentos sobre
 * proveedores saturados y trazabilidad estructurada sin exposición de credenciales.
 *
 * Orden obligatorio de prioridades:
 * 1. GEMINI ("gemini-3.8-flash")
 * 2. GROQ ("openai/gpt-oss-120b", "openai/gpt-oss-20b")
 * 3. OPENROUTER ("openrouter/free")
 * 4. OPENAI ("gpt-5.4-mini")
 * 5. CONTINGENCIA_LOCAL (determinista, solo si todos los proveedores habilitados fallan o no están configurados)
 */

export type ProveedorExternoId = 'GEMINI' | 'GROQ' | 'OPENROUTER' | 'OPENAI';
export type ProveedorIAId = ProveedorExternoId | 'CONTINGENCIA_LOCAL';

export const ORDEN_PROVEEDORES_IA: readonly ProveedorExternoId[] = [
  'GEMINI',
  'GROQ',
  'OPENROUTER',
  'OPENAI',
] as const;

export const COOLDOWN_CIRCUIT_BREAKER_DEFAULT_MS = 60_000;
export const TIMEOUT_MINIMO_RESTANTE_MS = 1_000;

export type CausaErrorProveedor =
  | 'timeout'
  | 'http_503'
  | 'http_504'
  | 'http_502'
  | 'http_500'
  | 'http_429'
  | 'http_404'
  | 'http_403'
  | 'http_401'
  | 'insufficient_quota'
  | 'network_error'
  | 'empty_response'
  | 'invalid_json'
  | 'validation_error'
  | 'circuit_open'
  | 'not_configured'
  | 'budget_exhausted'
  | 'provider_error';

export interface ErrorClasificadoProveedor {
  httpStatus: number | string;
  causa: CausaErrorProveedor;
  detalle: string;
  debeAbrirCircuitBreaker: boolean;
  debeAbortarProveedor: boolean;
  sinCreditos: boolean;
  resumen: string;
}

export interface TrazaIntentoProveedor {
  requestId: string;
  flujo: string;
  proveedor: ProveedorIAId;
  modelo: string;
  intento: number;
  duracionMs: number;
  httpStatus: number | string;
  causa: string;
  failover: boolean;
  siguienteProveedor: ProveedorIAId | null;
  resultadoFinal: 'exito' | 'fallo' | 'omitido' | 'contingencia_local';
}

export interface EstadoCircuitBreakerProveedor {
  abiertoHasta: number;
  ultimaCausa: string;
  ultimoStatus: number | string;
  fallosConsecutivos: number;
}

export interface ConfiguracionProveedoresEnv {
  geminiApiKey: string;
  groqApiKey: string;
  openRouterApiKey: string;
  openaiApiKey: string;
  tieneGemini: boolean;
  tieneGroq: boolean;
  tieneOpenRouter: boolean;
  tieneClaveOpenAI: boolean;
  openaiDeshabilitadoPorEnv: boolean;
  tieneOpenAI: boolean;
}

export interface ContextoLlamadaProveedor {
  proveedor: ProveedorExternoId;
  modelo: string;
  timeoutMs: number;
  signal: AbortSignal;
  apiKey: string;
}

export interface OpcionesEnrutadorIA<T> {
  flujo: string;
  requestId?: string;
  modelosGemini: readonly string[];
  modelosGroq: readonly string[];
  modelosOpenRouter: readonly string[];
  modelosOpenAI: readonly string[];
  timeoutGeminiMs: number;
  timeoutGroqPorModeloMs: number;
  timeoutOpenRouterMs: number;
  timeoutOpenAIMs: number;
  timeoutGlobalMs: number;
  cooldownMs?: number;
  claves?: Partial<ConfiguracionProveedoresEnv>;
  /** Ejecutor real o simulado por proveedor; debe devolver el texto crudo de respuesta (JSON esperado). */
  invocarProveedor: (ctx: ContextoLlamadaProveedor) => Promise<string | null | undefined>;
  /** Parsea y valida la respuesta según el contrato curricular del flujo. Lanza Error si es inválida. */
  parsearYValidar: (rawText: string, ctx: { proveedor: ProveedorExternoId; modelo: string }) => T;
  /** Genera la contingencia local determinista cuando todos los proveedores fallan o están deshabilitados. */
  construirContingenciaLocal: () => T;
  /** Hook opcional para recolectar trazas estructuradas (pruebas / observabilidad servidor). */
  onTraza?: (traza: TrazaIntentoProveedor) => void;
  /** Reloj opcional para pruebas deterministas. */
  now?: () => number;
}

export interface ResultadoEnrutadorIA<T> {
  resultado: T;
  proveedorFinal: ProveedorIAId;
  modeloFinal: string;
  usoContingencia: boolean;
  requestId: string;
  trazas: TrazaIntentoProveedor[];
  diagnostico: Record<ProveedorExternoId, string>;
}

const circuitBreakerState: Map<ProveedorExternoId, EstadoCircuitBreakerProveedor> = new Map();
let openaiSinCreditosGlobal = false;

export function resetEstadoCreditosOpenAIRouter(sinCreditos: boolean = false): void {
  openaiSinCreditosGlobal = sinCreditos;
}

export function obtenerEstadoCreditosOpenAIRouter(): boolean {
  return openaiSinCreditosGlobal;
}

export function resetCircuitBreakerProveedores(): void {
  circuitBreakerState.clear();
}

export function obtenerEstadoCircuitBreakerProveedores(): Record<
  ProveedorExternoId,
  EstadoCircuitBreakerProveedor | null
> {
  return {
    GEMINI: circuitBreakerState.get('GEMINI') ?? null,
    GROQ: circuitBreakerState.get('GROQ') ?? null,
    OPENROUTER: circuitBreakerState.get('OPENROUTER') ?? null,
    OPENAI: circuitBreakerState.get('OPENAI') ?? null,
  };
}

function esClaveValida(key: string | undefined, placeholder: string): boolean {
  if (!key) return false;
  const trimmed = key.trim().replace(/^["']|["']$/g, '');
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();
  if (
    upper === placeholder.toUpperCase() ||
    upper === 'YOUR_API_KEY' ||
    upper === 'TODO' ||
    upper.startsWith('REPLACE_') ||
    upper.startsWith('TU_')
  ) {
    return false;
  }
  return trimmed.length >= 10;
}

/**
 * Lee y normaliza únicamente presencia/validez de credenciales desde variables de entorno.
 * Nunca imprime ni serializa los valores de las claves.
 */
export function leerConfiguracionProveedoresEnv(): ConfiguracionProveedoresEnv {
  const clean = (v: string | undefined) => (v || '').trim().replace(/^["']|["']$/g, '');
  const geminiApiKey = clean(process.env.GEMINI_API_KEY);
  const groqApiKey = clean(process.env.GROQ_API_KEY);
  const openRouterApiKey = clean(process.env.OPENROUTER_API_KEY);
  const openaiApiKey = clean(process.env.OPENAI_API_KEY);

  const tieneGemini = esClaveValida(geminiApiKey, 'MY_GEMINI_API_KEY');
  const tieneGroq = esClaveValida(groqApiKey, 'MY_GROQ_API_KEY');
  const tieneOpenRouter = esClaveValida(openRouterApiKey, 'MY_OPENROUTER_API_KEY');
  const tieneClaveOpenAI = esClaveValida(openaiApiKey, 'MY_OPENAI_API_KEY');
  const openaiDeshabilitadoPorEnv =
    clean(process.env.OPENAI_HAS_CREDITS).toLowerCase() === 'false' ||
    clean(process.env.OPENAI_DISABLED).toLowerCase() === 'true';

  return {
    geminiApiKey,
    groqApiKey,
    openRouterApiKey,
    openaiApiKey,
    tieneGemini,
    tieneGroq,
    tieneOpenRouter,
    tieneClaveOpenAI,
    openaiDeshabilitadoPorEnv,
    tieneOpenAI: tieneClaveOpenAI && !openaiSinCreditosGlobal && !openaiDeshabilitadoPorEnv,
  };
}

/**
 * Redacta posibles fragmentos de API keys o tokens antes de escribir logs en servidor.
 */
export function redactarSecretos(texto: string): string {
  return texto
    .replace(/AIza[0-9A-Za-z\-_]{12,}/g, '[REDACTED_GEMINI_KEY]')
    .replace(/gsk_[0-9A-Za-z\-_]{12,}/g, '[REDACTED_GROQ_KEY]')
    .replace(/sk-or-[0-9A-Za-z\-_]{12,}/g, '[REDACTED_OPENROUTER_KEY]')
    .replace(/sk-[0-9A-Za-z\-_]{12,}/g, '[REDACTED_OPENAI_KEY]')
    .replace(/(Bearer\s+)[0-9A-Za-z\-._~+/]+=*/gi, '$1[REDACTED]')
    .replace(/([?&](?:key|api_key|token)=)[^&\s]+/gi, '$1[REDACTED]');
}

export function esErrorSinCreditosProveedor(error: unknown): boolean {
  if (!error) return false;
  const errObj = error as {
    status?: number | string;
    code?: number | string;
    type?: string;
    message?: string;
    error?: { code?: number | string; type?: string; message?: string };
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

/**
 * Clasifica errores HTTP, timeout, red, respuesta vacía, JSON inválido y validación curricular
 * para decidir conmutación inmediata y apertura de circuit breaker.
 */
export function clasificarErrorProveedor(
  error: unknown,
  modelo: string
): ErrorClasificadoProveedor {
  const errObj = error as {
    name?: string;
    status?: number | string;
    statusCode?: number | string;
    code?: number | string;
    cause?: { code?: string; message?: string };
    message?: string;
    error?: { message?: string; code?: number | string; status?: string };
    esValidacion?: boolean;
    esJsonInvalido?: boolean;
    esRespuestaVacia?: boolean;
  } | null;

  const rawStatus =
    errObj?.status ??
    errObj?.statusCode ??
    errObj?.error?.code ??
    errObj?.error?.status ??
    errObj?.code ??
    'SIN_STATUS';

  const statusStr = String(rawStatus);
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof errObj?.message === 'string'
      ? errObj.message
      : typeof errObj?.error?.message === 'string'
      ? errObj.error.message
      : String(error);
  const causeMsg = errObj?.cause?.message ? ` (${errObj.cause.message})` : '';
  const detalle = redactarSecretos(`${rawMessage}${causeMsg}`.replace(/\s+/g, ' ').trim()).slice(0, 220);
  const upper = `${errObj?.name || ''} ${statusStr} ${errObj?.cause?.code || ''} ${detalle}`.toUpperCase();

  let causa: CausaErrorProveedor = 'provider_error';
  let httpStatus: number | string = rawStatus;
  let debeAbrirCircuitBreaker = false;
  let debeAbortarProveedor = false;
  let sinCreditos = false;

  if (errObj?.esRespuestaVacia || upper.includes('RESPUESTA VACÍA') || upper.includes('RESPUESTA VACIA')) {
    causa = 'empty_response';
  } else if (errObj?.esJsonInvalido || upper.includes('JSON VÁLIDO') || upper.includes('UNEXPECTED TOKEN')) {
    causa = 'invalid_json';
  } else if (errObj?.esValidacion || upper.includes('VALIDACIÓN CURRICULAR') || upper.includes('NO HEREDADA')) {
    causa = 'validation_error';
  } else if (
    errObj?.name === 'AbortError' ||
    upper.includes('TIMEOUT') ||
    upper.includes('TIMED OUT') ||
    upper.includes('ABORTED') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('UND_ERR_CONNECT_TIMEOUT') ||
    upper.includes('UND_ERR_HEADERS_TIMEOUT')
  ) {
    causa = 'timeout';
    if (httpStatus === 'SIN_STATUS') httpStatus = 'TIMEOUT';
    debeAbrirCircuitBreaker = true;
    debeAbortarProveedor = true;
  } else if (esErrorSinCreditosProveedor(error)) {
    causa = 'insufficient_quota';
    if (httpStatus === 'SIN_STATUS') httpStatus = 402;
    sinCreditos = true;
    debeAbrirCircuitBreaker = true;
    debeAbortarProveedor = true;
  } else if (
    statusStr === '401' ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('INVALID API KEY') ||
    upper.includes('INVALID_API_KEY') ||
    upper.includes('INCORRECT API KEY') ||
    upper.includes('UNAUTHORIZED') ||
    (statusStr === '400' && upper.includes('KEY'))
  ) {
    causa = 'http_401';
    if (httpStatus === 'SIN_STATUS') httpStatus = 401;
    debeAbortarProveedor = true;
  } else if (statusStr === '403' || upper.includes('FORBIDDEN') || upper.includes('PERMISSION_DENIED')) {
    causa = 'http_403';
    if (httpStatus === 'SIN_STATUS') httpStatus = 403;
    debeAbortarProveedor = true;
  } else if (
    statusStr === '429' ||
    upper.includes('RATE LIMIT') ||
    upper.includes('RATE_LIMIT') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('TOO MANY REQUESTS')
  ) {
    causa = 'http_429';
    if (httpStatus === 'SIN_STATUS') httpStatus = 429;
    debeAbrirCircuitBreaker = true;
    debeAbortarProveedor = true;
  } else if (statusStr === '503' || upper.includes('UNAVAILABLE') || upper.includes('OVERLOADED')) {
    causa = 'http_503';
    if (httpStatus === 'SIN_STATUS') httpStatus = 503;
    debeAbrirCircuitBreaker = true;
    debeAbortarProveedor = true;
  } else if (statusStr === '504' || upper.includes('GATEWAY TIMEOUT')) {
    causa = 'http_504';
    if (httpStatus === 'SIN_STATUS') httpStatus = 504;
    debeAbrirCircuitBreaker = true;
    debeAbortarProveedor = true;
  } else if (statusStr === '502' || upper.includes('BAD GATEWAY')) {
    causa = 'http_502';
    if (httpStatus === 'SIN_STATUS') httpStatus = 502;
    debeAbrirCircuitBreaker = true;
    debeAbortarProveedor = true;
  } else if (statusStr === '500' || upper.includes('INTERNAL SERVER ERROR')) {
    causa = 'http_500';
    if (httpStatus === 'SIN_STATUS') httpStatus = 500;
    debeAbrirCircuitBreaker = true;
    debeAbortarProveedor = true;
  } else if (
    statusStr === '404' ||
    upper.includes('NOT FOUND') ||
    upper.includes('NO ENDPOINTS') ||
    upper.includes('DOES NOT EXIST')
  ) {
    causa = 'http_404';
    if (httpStatus === 'SIN_STATUS') httpStatus = 404;
  } else if (
    upper.includes('FETCH FAILED') ||
    upper.includes('ECONNREFUSED') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ENOTFOUND') ||
    upper.includes('EAI_AGAIN') ||
    upper.includes('SOCKET HANG UP') ||
    upper.includes('NETWORK ERROR')
  ) {
    causa = 'network_error';
    if (httpStatus === 'SIN_STATUS') httpStatus = 'NETWORK';
    debeAbrirCircuitBreaker = true;
    debeAbortarProveedor = true;
  }

  return {
    httpStatus,
    causa,
    detalle,
    debeAbrirCircuitBreaker,
    debeAbortarProveedor,
    sinCreditos,
    resumen: `[${modelo}] status=${httpStatus} (${causa}): ${detalle}`,
  };
}

/**
 * Envuelve una promesa con timeout estricto y AbortController propio.
 * Limpia el temporizador en finally y aborta inmediatamente al expirar.
 */
export function ejecutarConTimeoutEstricto<T>(
  promesa: Promise<T>,
  timeoutMs: number,
  etiquetaProveedor: string,
  abortController?: AbortController
): Promise<T> {
  const limiteMs = Math.max(10, timeoutMs);
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const promesaTimeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      if (abortController && !abortController.signal.aborted) {
        abortController.abort();
      }
      const err = new Error(
        `Timeout de ${limiteMs}ms excedido en ${etiquetaProveedor}`
      ) as Error & { name: string; status: number };
      err.name = 'AbortError';
      err.status = 504;
      reject(err);
    }, limiteMs);
  });

  // Evita unhandledRejection si la promesa perdedora rechaza después del timeout
  promesa.catch(() => {});

  return Promise.race([promesa, promesaTimeout]).finally(() => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  });
}

function registrarFalloCircuitBreaker(
  proveedor: ProveedorExternoId,
  causa: string,
  status: number | string,
  cooldownMs: number,
  ahora: number
): void {
  const previo = circuitBreakerState.get(proveedor);
  const fallosConsecutivos = (previo?.fallosConsecutivos ?? 0) + 1;
  circuitBreakerState.set(proveedor, {
    abiertoHasta: ahora + cooldownMs,
    ultimaCausa: causa,
    ultimoStatus: status,
    fallosConsecutivos,
  });
}

function limpiarCircuitBreaker(proveedor: ProveedorExternoId): void {
  circuitBreakerState.delete(proveedor);
}

function emitirTraza(
  traza: TrazaIntentoProveedor,
  trazas: TrazaIntentoProveedor[],
  onTraza?: (traza: TrazaIntentoProveedor) => void
): void {
  trazas.push(traza);
  if (onTraza) {
    onTraza(traza);
  }
  const line = `[IA Router] ${JSON.stringify(traza)}`;
  if (traza.resultadoFinal === 'exito') {
    console.log(line);
  } else {
    console.warn(line);
  }
}

/**
 * Ejecuta la cadena multiprovedor en orden estricto:
 * GEMINI -> GROQ -> OPENROUTER -> OPENAI -> CONTINGENCIA_LOCAL
 * Garantiza cero reintentos sobre proveedores saturados, aborto rápido,
 * circuit breaker temporal, validación estricta y un único documento de salida.
 */
export async function ejecutarConRespaldoMultiProveedor<T>(
  opciones: OpcionesEnrutadorIA<T>
): Promise<ResultadoEnrutadorIA<T>> {
  const now = opciones.now ?? Date.now;
  const cooldownMs = opciones.cooldownMs ?? COOLDOWN_CIRCUIT_BREAKER_DEFAULT_MS;
  const inicioGlobal = now();
  const requestId =
    opciones.requestId ?? `req-${inicioGlobal}-${Math.random().toString(36).slice(2, 8)}`;

  const envBase = leerConfiguracionProveedoresEnv();
  const cfg: ConfiguracionProveedoresEnv = {
    ...envBase,
    ...opciones.claves,
  };
  if (opciones.claves?.tieneClaveOpenAI !== undefined && opciones.claves?.tieneOpenAI === undefined) {
    cfg.tieneOpenAI =
      cfg.tieneClaveOpenAI && !openaiSinCreditosGlobal && !cfg.openaiDeshabilitadoPorEnv;
  }

  const trazas: TrazaIntentoProveedor[] = [];
  const diagnostico: Record<ProveedorExternoId, string> = {
    GEMINI: 'Pendiente',
    GROQ: 'Pendiente',
    OPENROUTER: 'Pendiente',
    OPENAI: 'Pendiente',
  };

  const configuracionLista: Array<{
    id: ProveedorExternoId;
    habilitado: boolean;
    motivoOmitido: string;
    apiKey: string;
    modelos: readonly string[];
    timeoutPorModeloMs: number;
    presupuestoTotalProveedorMs?: number;
  }> = [
    {
      id: 'GEMINI',
      habilitado: cfg.tieneGemini,
      motivoOmitido: 'Clave GEMINI_API_KEY no configurada o vacía',
      apiKey: cfg.geminiApiKey,
      modelos: opciones.modelosGemini,
      timeoutPorModeloMs: opciones.timeoutGeminiMs,
    },
    {
      id: 'GROQ',
      habilitado: cfg.tieneGroq,
      motivoOmitido: 'Clave GROQ_API_KEY no configurada o vacía',
      apiKey: cfg.groqApiKey,
      modelos: opciones.modelosGroq,
      timeoutPorModeloMs: opciones.timeoutGroqPorModeloMs,
    },
    {
      id: 'OPENROUTER',
      habilitado: cfg.tieneOpenRouter,
      motivoOmitido: 'Clave OPENROUTER_API_KEY no configurada o vacía',
      apiKey: cfg.openRouterApiKey,
      modelos: opciones.modelosOpenRouter,
      timeoutPorModeloMs: opciones.timeoutOpenRouterMs,
      presupuestoTotalProveedorMs: opciones.timeoutOpenRouterMs,
    },
    {
      id: 'OPENAI',
      habilitado: cfg.tieneOpenAI && !openaiSinCreditosGlobal,
      motivoOmitido: !cfg.tieneClaveOpenAI
        ? 'Clave OPENAI_API_KEY no configurada o vacía'
        : 'Omitido: OpenAI sin créditos disponibles (insufficient_quota)',
      apiKey: cfg.openaiApiKey,
      modelos: opciones.modelosOpenAI,
      timeoutPorModeloMs: opciones.timeoutOpenAIMs,
    },
  ];

  const siguienteProveedorDesde = (indiceActual: number): ProveedorIAId => {
    const siguiente = configuracionLista[indiceActual + 1];
    return siguiente ? siguiente.id : 'CONTINGENCIA_LOCAL';
  };

  let intentoGlobal = 0;

  for (let i = 0; i < configuracionLista.length; i++) {
    const prov = configuracionLista[i];
    const siguienteProv = siguienteProveedorDesde(i);
    const ahora = now();

    if (!prov.habilitado) {
      diagnostico[prov.id] = prov.motivoOmitido;
      emitirTraza(
        {
          requestId,
          flujo: opciones.flujo,
          proveedor: prov.id,
          modelo: prov.modelos[0] || 'N/A',
          intento: intentoGlobal,
          duracionMs: 0,
          httpStatus: 'OMITIDO',
          causa: 'not_configured',
          failover: true,
          siguienteProveedor: siguienteProv,
          resultadoFinal: 'omitido',
        },
        trazas,
        opciones.onTraza
      );
      continue;
    }

    const cb = circuitBreakerState.get(prov.id);
    if (cb && cb.abiertoHasta > ahora) {
      const restanteSeg = Math.max(1, Math.ceil((cb.abiertoHasta - ahora) / 1000));
      diagnostico[prov.id] = `Omitido por circuit breaker (${cb.ultimaCausa}, reintento en ~${restanteSeg}s)`;
      emitirTraza(
        {
          requestId,
          flujo: opciones.flujo,
          proveedor: prov.id,
          modelo: prov.modelos[0] || 'N/A',
          intento: intentoGlobal,
          duracionMs: 0,
          httpStatus: cb.ultimoStatus,
          causa: 'circuit_open',
          failover: true,
          siguienteProveedor: siguienteProv,
          resultadoFinal: 'omitido',
        },
        trazas,
        opciones.onTraza
      );
      continue;
    }

    const inicioProveedor = now();
    const erroresModelos: string[] = [];

    for (let m = 0; m < prov.modelos.length; m++) {
      const modelo = prov.modelos[m];
      const ahoraIntento = now();
      const presupuestoGlobalRestante = opciones.timeoutGlobalMs - (ahoraIntento - inicioGlobal);

      const minimoGlobal =
        opciones.timeoutGlobalMs > TIMEOUT_MINIMO_RESTANTE_MS * 2
          ? TIMEOUT_MINIMO_RESTANTE_MS
          : 10;
      if (presupuestoGlobalRestante <= minimoGlobal) {
        erroresModelos.push(`[${modelo}] presupuesto global agotado`);
        emitirTraza(
          {
            requestId,
            flujo: opciones.flujo,
            proveedor: prov.id,
            modelo,
            intento: intentoGlobal,
            duracionMs: 0,
            httpStatus: 'TIMEOUT',
            causa: 'budget_exhausted',
            failover: true,
            siguienteProveedor: 'CONTINGENCIA_LOCAL',
            resultadoFinal: 'omitido',
          },
          trazas,
          opciones.onTraza
        );
        diagnostico[prov.id] = erroresModelos.join(' ; ');
        const contingencia = opciones.construirContingenciaLocal();
        emitirTraza(
          {
            requestId,
            flujo: opciones.flujo,
            proveedor: 'CONTINGENCIA_LOCAL',
            modelo: 'determinista-local',
            intento: intentoGlobal,
            duracionMs: now() - inicioGlobal,
            httpStatus: 'LOCAL',
            causa: 'budget_exhausted',
            failover: false,
            siguienteProveedor: null,
            resultadoFinal: 'contingencia_local',
          },
          trazas,
          opciones.onTraza
        );
        return {
          resultado: contingencia,
          proveedorFinal: 'CONTINGENCIA_LOCAL',
          modeloFinal: 'determinista-local',
          usoContingencia: true,
          requestId,
          trazas,
          diagnostico,
        };
      }

      const presupuestoProveedorRestante =
        prov.presupuestoTotalProveedorMs !== undefined
          ? prov.presupuestoTotalProveedorMs - (ahoraIntento - inicioProveedor)
          : prov.timeoutPorModeloMs;

      const minimoProveedor =
        m > 0 && (prov.presupuestoTotalProveedorMs ?? prov.timeoutPorModeloMs) > TIMEOUT_MINIMO_RESTANTE_MS * 2
          ? TIMEOUT_MINIMO_RESTANTE_MS
          : 10;
      if (presupuestoProveedorRestante <= minimoProveedor) {
        erroresModelos.push(`[${modelo}] presupuesto de proveedor agotado`);
        break;
      }

      const timeoutEfectivoMs = Math.min(
        prov.timeoutPorModeloMs,
        presupuestoProveedorRestante,
        presupuestoGlobalRestante
      );

      intentoGlobal += 1;
      const inicioModelo = now();
      const abortController = new AbortController();

      try {
        const rawText = await ejecutarConTimeoutEstricto(
          opciones.invocarProveedor({
            proveedor: prov.id,
            modelo,
            timeoutMs: timeoutEfectivoMs,
            signal: abortController.signal,
            apiKey: prov.apiKey,
          }),
          timeoutEfectivoMs,
          `${prov.id} (${modelo})`,
          abortController
        );

        if (!rawText || typeof rawText !== 'string' || rawText.trim().length === 0) {
          const emptyErr = new Error(`${prov.id} (${modelo}) devolvió una respuesta vacía.`) as Error & {
            esRespuestaVacia: boolean;
          };
          emptyErr.esRespuestaVacia = true;
          throw emptyErr;
        }

        const resultadoValidado = opciones.parsearYValidar(rawText, {
          proveedor: prov.id,
          modelo,
        });

        const duracionMs = now() - inicioModelo;
        limpiarCircuitBreaker(prov.id);
        diagnostico[prov.id] = `OK (${modelo}) en ${duracionMs}ms`;
        emitirTraza(
          {
            requestId,
            flujo: opciones.flujo,
            proveedor: prov.id,
            modelo,
            intento: intentoGlobal,
            duracionMs,
            httpStatus: 200,
            causa: 'ok',
            failover: false,
            siguienteProveedor: null,
            resultadoFinal: 'exito',
          },
          trazas,
          opciones.onTraza
        );

        return {
          resultado: resultadoValidado,
          proveedorFinal: prov.id,
          modeloFinal: modelo,
          usoContingencia: false,
          requestId,
          trazas,
          diagnostico,
        };
      } catch (err) {
        if (!abortController.signal.aborted) {
          abortController.abort();
        }
        const duracionMs = now() - inicioModelo;
        const info = clasificarErrorProveedor(err, modelo);
        erroresModelos.push(info.resumen);
        diagnostico[prov.id] = erroresModelos.join(' ; ');

        if (prov.id === 'OPENAI' && info.sinCreditos) {
          openaiSinCreditosGlobal = true;
        }
        if (info.debeAbrirCircuitBreaker) {
          registrarFalloCircuitBreaker(prov.id, info.causa, info.httpStatus, cooldownMs, now());
        }

        const hayOtroModelo = m < prov.modelos.length - 1 && !info.debeAbortarProveedor;
        const proximoDestino: ProveedorIAId = hayOtroModelo ? prov.id : siguienteProv;

        emitirTraza(
          {
            requestId,
            flujo: opciones.flujo,
            proveedor: prov.id,
            modelo,
            intento: intentoGlobal,
            duracionMs,
            httpStatus: info.httpStatus,
            causa: info.causa,
            failover: true,
            siguienteProveedor: proximoDestino,
            resultadoFinal: 'fallo',
          },
          trazas,
          opciones.onTraza
        );

        if (info.debeAbortarProveedor) {
          break;
        }
      }
    }
  }

  const contingencia = opciones.construirContingenciaLocal();
  emitirTraza(
    {
      requestId,
      flujo: opciones.flujo,
      proveedor: 'CONTINGENCIA_LOCAL',
      modelo: 'determinista-local',
      intento: intentoGlobal,
      duracionMs: now() - inicioGlobal,
      httpStatus: 'LOCAL',
      causa: 'all_providers_unavailable',
      failover: false,
      siguienteProveedor: null,
      resultadoFinal: 'contingencia_local',
    },
    trazas,
    opciones.onTraza
  );

  return {
    resultado: contingencia,
    proveedorFinal: 'CONTINGENCIA_LOCAL',
    modeloFinal: 'determinista-local',
    usoContingencia: true,
    requestId,
    trazas,
    diagnostico,
  };
}
