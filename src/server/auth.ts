import { Router, type Request, type Response, type NextFunction, type CookieOptions } from 'express';
import { Pool, type PoolClient } from 'pg';
import { randomBytes, createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { hash as bcryptHash, compare as bcryptCompare } from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import {
  DEFAULT_COUNTRY_CODE,
  findCountryByCode,
  getPeruUbigeoHierarchy,
} from '../lib/geo/peru-ubigeo.ts';

const router = Router();
export const SESSION_COOKIE = 'nexus_session';
const SESSION_DAYS = 14;
const DB_CONNECT_TIMEOUT_MS = 8000;
const DB_QUERY_TIMEOUT_MS = 8000;
const DB_IDLE_TIMEOUT_MS = 30000;

const MAX_PASSWORD_BYTES = 72;
const PASSWORD_TOO_LONG_ERROR =
  'La contraseña no puede superar los 72 bytes (aproximadamente 72 caracteres sin acentos ni símbolos especiales).';

function exceedsPasswordByteLimit(password: string): boolean {
  return Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES;
}

function buildPostgresSslConfig(): false | { rejectUnauthorized: boolean; ca?: string } {
  const connectionString = String(process.env.DATABASE_URL || '');
  const isProd = process.env.NODE_ENV === 'production';
  const rawCa = String(process.env.PG_CA_CERT || '').trim();
  const ca = rawCa ? rawCa.replace(/\\n/g, '\n') : undefined;
  const rejectOverride = String(process.env.PG_SSL_REJECT_UNAUTHORIZED || '').trim().toLowerCase();

  // Permite conexiones locales sin SSL cuando DATABASE_URL lo indica explícitamente (solo fuera de producción).
  if (!isProd && /sslmode=disable/i.test(connectionString)) {
    return false;
  }

  if (ca) {
    return {
      ca,
      rejectUnauthorized: rejectOverride !== 'false',
    };
  }

  if (rejectOverride === 'true') {
    return { rejectUnauthorized: true };
  }
  if (rejectOverride === 'false') {
    return { rejectUnauthorized: false };
  }

  // En producción se valida el certificado TLS (compatible con Neon *.neon.tech).
  // En desarrollo local se conserva compatibilidad si el entorno no expone CA personalizada.
  return { rejectUnauthorized: isProd };
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: buildPostgresSslConfig(),
  max: 10,
  connectionTimeoutMillis: DB_CONNECT_TIMEOUT_MS,
  idleTimeoutMillis: DB_IDLE_TIMEOUT_MS,
  query_timeout: DB_QUERY_TIMEOUT_MS,
});

pool.on('error', (error: Error & { code?: string }) => {
  console.error('[AUTH][POOL] Error inesperado en cliente inactivo de PostgreSQL:', {
    name: error.name,
    code: error.code || 'UNKNOWN',
  });
});

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

class AuthConfigError extends Error {
  readonly missingKey: 'DATABASE_URL' | 'SESSION_SECRET';

  constructor(missingKey: 'DATABASE_URL' | 'SESSION_SECRET') {
    super(`Configuración faltante: ${missingKey}`);
    this.name = 'AuthConfigError';
    this.missingKey = missingKey;
  }
}

function logStage(flow: string, stage: string, startedAt: number, detail = 'ok') {
  const durationMs = Date.now() - startedAt;
  console.info(`[AUTH][${flow}] stage=${stage} status=${detail} durationMs=${durationMs}`);
}

export function getSafeDbErrorCode(error: unknown): string {
  const err = error as { code?: string; name?: string } | null;
  return err?.code || err?.name || 'UNKNOWN';
}

export function isTimeoutError(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === 'ETIMEDOUT' || err.code === '57014') return true;
  return /timeout|timed out|Connection terminated/i.test(String(err.message || ''));
}

export function ensureDatabaseConfigured() {
  if (!process.env.DATABASE_URL) {
    throw new AuthConfigError('DATABASE_URL');
  }
}

function ensureSessionSecretConfigured(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new AuthConfigError('SESSION_SECRET');
  }
  return secret;
}

export function hashToken(value: string) {
  const secret = ensureSessionSecretConfigured();
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function readCookie(req: Request, name: string) {
  const raw = req.headers.cookie || '';
  const item = raw.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  if (!item) return '';
  try {
    return decodeURIComponent(item.slice(name.length + 1));
  } catch {
    return '';
  }
}

function sanitizeClientIp(req: Request): string | null {
  const raw = String(req.ip || '').trim();
  if (!raw) return null;
  const unmapped = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  if (isIP(unmapped) > 0) return unmapped;
  if (isIP(raw) > 0) return raw;
  return null;
}

function getEffectiveHost(req: Request): string {
  const forwarded = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
  if (forwarded) return forwarded;
  return String(req.get('host') || '').trim().toLowerCase();
}

function getAllowedHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const effectiveHost = getEffectiveHost(req);
  const directHost = String(req.get('host') || '').trim().toLowerCase();
  if (effectiveHost) hosts.add(effectiveHost);
  if (directHost) hosts.add(directHost);
  if (process.env.APP_URL) {
    try {
      const parsed = new URL(process.env.APP_URL);
      if (parsed.host) hosts.add(parsed.host.toLowerCase());
    } catch {
      // APP_URL inválida ignorada sin exponer su valor.
    }
  }
  return hosts;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function getSessionCookieOptions(req: Request): CookieOptions {
  const isProd = process.env.NODE_ENV === 'production';
  const isHttps = isProd || isHttpsRequest(req);
  const host = getEffectiveHost(req);
  // En entornos HTTPS embebidos en iframe (p. ej. *.run.app en Google AI Studio),
  // SameSite=None + Secure es obligatorio. Partitioned (CHIPS) se activa solo bajo HTTPS
  // en contexto embebido o cross-site, manteniendo desactivación manual opcional con COOKIE_PARTITIONED=false.
  const isEmbeddedContext =
    host.endsWith('.run.app') ||
    String(req.headers['sec-fetch-site'] || '').toLowerCase() === 'cross-site' ||
    String(req.headers['sec-fetch-dest'] || '').toLowerCase() === 'iframe';
  const partitioned = isHttps && isEmbeddedContext && process.env.COOKIE_PARTITIONED !== 'false';

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    path: '/',
    ...(partitioned ? { partitioned: true } : {}),
  };
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const options = getSessionCookieOptions(req);
  res.cookie(SESSION_COOKIE, token, {
    ...options,
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
  console.info(
    `[AUTH][COOKIE] set httpOnly=${Boolean(options.httpOnly)} secure=${Boolean(options.secure)} sameSite=${String(options.sameSite)} partitioned=${Boolean(options.partitioned)} path=${String(options.path)}`
  );
}

function clearSessionCookie(req: Request, res: Response) {
  const options = getSessionCookieOptions(req);
  res.clearCookie(SESSION_COOKIE, options);
  console.info(
    `[AUTH][COOKIE] clear httpOnly=${Boolean(options.httpOnly)} secure=${Boolean(options.secure)} sameSite=${String(options.sameSite)} partitioned=${Boolean(options.partitioned)} path=${String(options.path)}`
  );
}

export function validateOrigin(requireProofWhenCookiePresent: boolean) {
  return (req: Request, res: Response, next: NextFunction) => {
    const originHeader = String(req.get('origin') || '').trim();
    const fetchSite = String(req.get('sec-fetch-site') || '').trim().toLowerCase();
    const hasCustomHeader = req.get('x-requested-with') === 'XMLHttpRequest';
    const hasCookie = Boolean(req.headers.cookie);

    if (originHeader) {
      let originHost = '';
      try {
        const parsed = new URL(originHeader);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          return res.status(403).json({ error: 'Origen de la solicitud no autorizado.' });
        }
        originHost = parsed.host.toLowerCase();
      } catch {
        return res.status(403).json({ error: 'Origen de la solicitud no válido.' });
      }

      const allowedHosts = getAllowedHosts(req);
      if (!allowedHosts.has(originHost)) {
        console.warn('[AUTH][CSRF] Origin rechazado en ruta mutadora');
        return res.status(403).json({ error: 'Origen de la solicitud no autorizado.' });
      }
      return next();
    }

    if (fetchSite === 'cross-site' && !hasCustomHeader) {
      console.warn('[AUTH][CSRF] Petición cross-site sin Origin ni cabecera personalizada rechazada');
      return res.status(403).json({ error: 'Solicitud cross-site no autorizada.' });
    }

    if (requireProofWhenCookiePresent && hasCookie && !hasCustomHeader) {
      console.warn('[AUTH][CSRF] Operación autenticada por cookie sin Origin ni cabecera personalizada rechazada');
      return res.status(403).json({ error: 'No se pudo verificar el origen de la solicitud.' });
    }

    return next();
  };
}

async function hashPassword(password: string) {
  // bcryptjs evita dependencias nativas en entornos tipo WebContainer.
  return bcryptHash(password, 12);
}

async function verifyPassword(password: string, stored: string) {
  if (!stored || !/^\$2[aby]\$/.test(stored)) return false;
  return bcryptCompare(password, stored);
}

async function createSessionWithClient(client: PoolClient, userId: string, req: Request): Promise<string> {
  const token = randomBytes(48).toString('hex');
  const tokenHash = hashToken(token);
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  const safeIp = sanitizeClientIp(req);
  const userAgent = req.get('user-agent') || null;

  await client.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES ($1, $2, $3, $4, $5::inet)`,
    [userId, tokenHash, expires, userAgent, safeIp]
  );
  await client.query(
    'UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1',
    [userId]
  );
  return token;
}

export async function getCurrentUser(req: Request, flow: string) {
  const cookieStartedAt = Date.now();
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) {
    logStage(flow, 'cookie_check', cookieStartedAt, 'missing');
    return null;
  }
  logStage(flow, 'cookie_check', cookieStartedAt, 'present');

  ensureDatabaseConfigured();
  const tokenHash = hashToken(token);

  const queryStartedAt = Date.now();
  const result = await pool.query(
    `SELECT u.id, u.email, u.email_normalized, u.email_verified_at,
            (tp.profile_completed_at IS NOT NULL) AS profile_completed,
            tp.nombres, tp.apellidos, tp.telefono, tp.pais, tp.pais_codigo,
            tp.region, tp.provincia, tp.distrito,
            tp.ubigeo_region, tp.ubigeo_provincia, tp.ubigeo_distrito,
            tp.institucion_educativa, tp.codigo_modular,
            tp.nivel_educativo, tp.areas_curriculares,
            EXISTS (
              SELECT 1 FROM auth_identities ai
               WHERE ai.user_id = u.id AND ai.provider = 'google'
            ) AS has_google,
            EXISTS (
              SELECT 1 FROM auth_identities ai
               WHERE ai.user_id = u.id AND ai.provider = 'email' AND ai.password_hash IS NOT NULL
            ) AS has_password
       FROM sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.status = 'active'
      LIMIT 1`,
    [tokenHash]
  );
  if (!result.rowCount) {
    logStage(flow, 'session_query', queryStartedAt, 'not_found_or_expired');
    return null;
  }
  logStage(flow, 'session_query', queryStartedAt, 'found');

  const touchStartedAt = Date.now();
  await pool.query('UPDATE sessions SET last_seen_at = NOW() WHERE token_hash = $1', [tokenHash]);
  logStage(flow, 'session_touch', touchStartedAt, 'ok');
  return result.rows[0];
}

export function handleAuthError(flow: string, error: unknown, res: Response, fallbackMessage: string) {
  if (error instanceof AuthConfigError) {
    console.error(`[AUTH][${flow}] Variable requerida no configurada correctamente: ${error.missingKey}`);
    return res.status(503).json({ error: 'El servicio de autenticación no está configurado en el servidor.' });
  }
  if (isTimeoutError(error)) {
    console.error(`[AUTH][${flow}] Timeout contra base de datos:`, { code: getSafeDbErrorCode(error) });
    return res.status(504).json({ error: 'La base de datos tardó demasiado en responder. Intenta nuevamente.' });
  }
  console.error(`[AUTH][${flow}] Error controlado:`, { code: getSafeDbErrorCode(error) });
  return res.status(500).json({ error: fallbackMessage });
}

type ActionTokenPurpose = 'verify_email' | 'reset_password';

const ACTION_TOKEN_TTL_MINUTES = 30;
const MAIL_TIMEOUT_MS = 10000;
const RATE_LIMIT_TABLE = 'nexus_rate_limits';

/**
 * Limitador compartido entre instancias mediante PostgreSQL/Neon.
 * Requiere ejecutar la migración 20261230_security_rate_limits.sql antes del despliegue.
 * Las claves se almacenan como SHA-256; no se persisten IP ni IDs en claro.
 */
export function createRateLimiter(options: {
  name: string;
  windowMs: number;
  max: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
}) {
  const middleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawKey = options.keyGenerator
        ? options.keyGenerator(req)
        : sanitizeClientIp(req) || 'unknown';
      const keyHash = createHmac('sha256', ensureSessionSecretConfigured())
        .update(`${options.name}:${rawKey}`)
        .digest('hex');
      const result = await pool.query<{ request_count: number; window_ends_at: Date | string }>(
        `INSERT INTO ${RATE_LIMIT_TABLE} (limiter_name, key_hash, window_started_at, window_ends_at, request_count)
         VALUES ($1, $2, NOW(), NOW() + ($3::bigint * INTERVAL '1 millisecond'), 1)
         ON CONFLICT (limiter_name, key_hash) DO UPDATE
           SET window_started_at = CASE
                 WHEN ${RATE_LIMIT_TABLE}.window_ends_at <= NOW() THEN NOW()
                 ELSE ${RATE_LIMIT_TABLE}.window_started_at
               END,
               window_ends_at = CASE
                 WHEN ${RATE_LIMIT_TABLE}.window_ends_at <= NOW()
                   THEN NOW() + ($3::bigint * INTERVAL '1 millisecond')
                 ELSE ${RATE_LIMIT_TABLE}.window_ends_at
               END,
               request_count = CASE
                 WHEN ${RATE_LIMIT_TABLE}.window_ends_at <= NOW() THEN 1
                 ELSE ${RATE_LIMIT_TABLE}.request_count + 1
               END,
               updated_at = NOW()
         RETURNING request_count, window_ends_at`,
        [options.name, keyHash, options.windowMs]
      );
      const row = result.rows[0];
      if (row && Number(row.request_count) > options.max) {
        const retryAfterSec = Math.max(1, Math.ceil((new Date(row.window_ends_at).getTime() - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        console.warn(`[AUTH][RATE_LIMIT] limiter=${options.name} retryAfterSec=${retryAfterSec}`);
        return res.status(429).json({
          error: options.message || 'Demasiados intentos en poco tiempo. Espera unos minutos e intenta nuevamente.',
        });
      }
      return next();
    } catch (error) {
      console.error(`[AUTH][RATE_LIMIT] limiter=${options.name} storage_error=${getSafeDbErrorCode(error)}`);
      return res.status(503).json({ error: 'No se pudo verificar el límite de seguridad. Intenta nuevamente.' });
    }
  };
  return middleware;
}

export function createUserRateLimiter(options: {
  name: string;
  windowMs: number;
  max: number;
  message?: string;
}) {
  return createRateLimiter({
    ...options,
    keyGenerator: (req: Request) => {
      const authUser = (req as Request & { authUser?: { id?: string } }).authUser;
      if (authUser?.id) return `user:${authUser.id}`;
      return `ip:${sanitizeClientIp(req) || 'unknown'}`;
    },
  });
}

async function checkKeyedRateLimit(options: { name: string; windowMs: number; max: number }, rawKey: string) {
  const keyHash = createHmac('sha256', ensureSessionSecretConfigured())
    .update(`${options.name}:${rawKey}`)
    .digest('hex');
  const result = await pool.query<{ request_count: number; window_ends_at: Date | string }>(
    `INSERT INTO ${RATE_LIMIT_TABLE} (limiter_name, key_hash, window_started_at, window_ends_at, request_count)
     VALUES ($1, $2, NOW(), NOW() + ($3::bigint * INTERVAL '1 millisecond'), 1)
     ON CONFLICT (limiter_name, key_hash) DO UPDATE
       SET window_started_at = CASE WHEN ${RATE_LIMIT_TABLE}.window_ends_at <= NOW() THEN NOW() ELSE ${RATE_LIMIT_TABLE}.window_started_at END,
           window_ends_at = CASE WHEN ${RATE_LIMIT_TABLE}.window_ends_at <= NOW() THEN NOW() + ($3::bigint * INTERVAL '1 millisecond') ELSE ${RATE_LIMIT_TABLE}.window_ends_at END,
           request_count = CASE WHEN ${RATE_LIMIT_TABLE}.window_ends_at <= NOW() THEN 1 ELSE ${RATE_LIMIT_TABLE}.request_count + 1 END,
           updated_at = NOW()
     RETURNING request_count, window_ends_at`,
    [options.name, keyHash, options.windowMs]
  );
  const row = result.rows[0];
  const allowed = Boolean(row && Number(row.request_count) <= options.max);
  return {
    allowed,
    retryAfterSec: allowed || !row ? 0 : Math.max(1, Math.ceil((new Date(row.window_ends_at).getTime() - Date.now()) / 1000)),
  };
}


// Limitadores utilizados por las rutas de autenticación y acciones por correo.
// Las ventanas son compartidas entre instancias mediante nexus_rate_limits.
const registerLimiter = createRateLimiter({
  name: 'auth_register',
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Se alcanzó el límite de registros. Intenta nuevamente más tarde.',
});

const loginLimiter = createRateLimiter({
  name: 'auth_login',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Demasiados intentos de inicio de sesión. Intenta nuevamente más tarde.',
});

const googleLimiter = createRateLimiter({
  name: 'auth_google',
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Demasiados intentos con Google. Intenta nuevamente más tarde.',
});

const emailActionLimiter = createRateLimiter({
  name: 'auth_email_action',
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Se alcanzó el límite de solicitudes por correo. Intenta más tarde.',
});

const tokenVerifyLimiter = createRateLimiter({
  name: 'auth_token_verify',
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Demasiados intentos de verificación. Intenta más tarde.',
});

function mapSafePgType(udtName: string): string {
  switch (udtName) {
    case 'uuid':
      return 'UUID';
    case 'int8':
      return 'BIGINT';
    case 'int4':
      return 'INTEGER';
    case 'text':
      return 'TEXT';
    case 'varchar':
      return 'VARCHAR(255)';
    default:
      return 'UUID';
  }
}

let ensureTokensTablePromise: Promise<void> | null = null;

async function ensureAuthActionTokensTable(): Promise<void> {
  if (!ensureTokensTablePromise) {
    ensureTokensTablePromise = (async () => {
      ensureDatabaseConfigured();
      const startedAt = Date.now();
      const tablesResult = await pool.query(
        `SELECT table_name
           FROM information_schema.tables
          WHERE table_schema = 'public'
          ORDER BY table_name`
      );
      const existingTables = tablesResult.rows.map((r: { table_name: string }) => r.table_name);
      console.info(`[AUTH][SCHEMA] public_tables=${existingTables.join(',') || 'none'}`);

      if (existingTables.includes('auth_action_tokens')) {
        logStage('schema', 'auth_action_tokens_exists', startedAt);
        return;
      }

      const colResult = await pool.query(
        `SELECT udt_name
           FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'id'
          LIMIT 1`
      );
      const userIdType = mapSafePgType(String(colResult.rows[0]?.udt_name || 'uuid'));

      await pool.query(
        `CREATE TABLE IF NOT EXISTS auth_action_tokens (
          id BIGSERIAL PRIMARY KEY,
          user_id ${userIdType} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
          token_hash TEXT NOT NULL UNIQUE,
          expires_at TIMESTAMPTZ NOT NULL,
          used_at TIMESTAMPTZ NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      );
      await pool.query(
        `CREATE INDEX IF NOT EXISTS idx_auth_action_tokens_user_purpose_exp
           ON auth_action_tokens (user_id, purpose, expires_at)`
      );
      logStage('schema', 'auth_action_tokens_created', startedAt, userIdType);
    })().catch((err) => {
      ensureTokensTablePromise = null;
      throw err;
    });
  }
  return ensureTokensTablePromise;
}

async function createActionToken(
  client: PoolClient,
  userId: string,
  purpose: ActionTokenPurpose
): Promise<string> {
  // Invalidar tokens previos sin usar del mismo usuario y propósito
  await client.query(
    `UPDATE auth_action_tokens
        SET used_at = NOW()
      WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL`,
    [userId, purpose]
  );

  const rawToken = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ACTION_TOKEN_TTL_MINUTES * 60 * 1000);

  await client.query(
    `INSERT INTO auth_action_tokens (user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, purpose, tokenHash, expiresAt]
  );
  return rawToken;
}

type ConsumeTokenResult =
  | { ok: true; userId: string }
  | { ok: false; reason: 'invalid' | 'used' | 'expired' };

async function consumeActionToken(
  client: PoolClient,
  rawToken: string,
  purpose: ActionTokenPurpose
): Promise<ConsumeTokenResult> {
  const tokenHash = hashToken(rawToken);
  const consumed = await client.query(
    `UPDATE auth_action_tokens
        SET used_at = NOW()
      WHERE token_hash = $1
        AND purpose = $2
        AND used_at IS NULL
        AND expires_at > NOW()
      RETURNING user_id`,
    [tokenHash, purpose]
  );
  if (consumed.rowCount) {
    return { ok: true, userId: String(consumed.rows[0].user_id) };
  }

  const lookup = await client.query(
    `SELECT used_at, expires_at
       FROM auth_action_tokens
      WHERE token_hash = $1 AND purpose = $2
      LIMIT 1`,
    [tokenHash, purpose]
  );
  if (!lookup.rowCount) {
    return { ok: false, reason: 'invalid' };
  }
  if (lookup.rows[0].used_at) {
    return { ok: false, reason: 'used' };
  }
  return { ok: false, reason: 'expired' };
}

async function inspectActionToken(
  rawToken: string,
  purpose: ActionTokenPurpose
): Promise<{ valid: true } | { valid: false; reason: 'invalid' | 'used' | 'expired' }> {
  const tokenHash = hashToken(rawToken);
  const lookup = await pool.query(
    `SELECT used_at, expires_at
       FROM auth_action_tokens
      WHERE token_hash = $1 AND purpose = $2
      LIMIT 1`,
    [tokenHash, purpose]
  );
  if (!lookup.rowCount) return { valid: false, reason: 'invalid' };
  if (lookup.rows[0].used_at) return { valid: false, reason: 'used' };
  const expiresMs = new Date(lookup.rows[0].expires_at).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    return { valid: false, reason: 'expired' };
  }
  return { valid: true };
}

function getMailConfig(): { apiKey: string; from: string } | null {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const from = String(process.env.MAIL_FROM || '').trim();
  if (!apiKey || !from) return null;
  return { apiKey, from };
}

const MAIL_FAILURE_COOLDOWN_MS = 10 * 60 * 1000;
let lastMailFailureAt = 0;

function markMailProviderFailed() {
  lastMailFailureAt = Date.now();
}

function markMailProviderSucceeded() {
  lastMailFailureAt = 0;
}

function isEmailVerificationConfigured(): boolean {
  return Boolean(getMailConfig());
}

function isEmailVerificationBypassEnabled(): boolean {
  // EXCLUSIVAMENTE permitido fuera de producción y controlado solo por el servidor.
  // En producción (NODE_ENV === 'production'), la verificación de correo es obligatoria siempre.
  if (process.env.NODE_ENV === 'production') {
    return false;
  }
  return process.env.AUTH_REQUIRE_EMAIL_VERIFICATION !== 'true';
}

function isPasswordRecoveryOperational(): boolean {
  if (!getMailConfig()) return false;
  if (process.env.RESEND_RECOVERY_ENABLED !== 'true') return false;
  if (lastMailFailureAt > 0 && Date.now() - lastMailFailureAt < MAIL_FAILURE_COOLDOWN_MS) {
    return false;
  }
  return true;
}

function resolveAppBaseUrl(req: Request): string {
  const configured = String(process.env.APP_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return configured.replace(/\/+$/, '');
      }
    } catch {
      // APP_URL inválida ignorada sin exponer su valor.
    }
  }
  const proto = isHttpsRequest(req) ? 'https' : 'http';
  return `${proto}://${getEffectiveHost(req)}`.replace(/\/+$/, '');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildActionEmailHtml(params: {
  title: string;
  intro: string;
  ctaLabel: string;
  actionUrl: string;
  footerNote: string;
}): string {
  const safeUrl = escapeHtml(params.actionUrl);
  return `<!DOCTYPE html>
<html lang="es">
  <body style="margin:0;padding:0;background:#F6F8FC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#101D49;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E5EAF3;border-radius:20px;overflow:hidden;">
            <tr>
              <td style="background:linear-gradient(135deg,#101D49 0%,#2457E8 55%,#5935D8 100%);padding:28px 32px;color:#FFFFFF;">
                <p style="margin:0;font-size:18px;font-weight:700;letter-spacing:0.18em;">NEXUS</p>
                <p style="margin:6px 0 0;font-size:11px;font-weight:600;letter-spacing:0.14em;text-transform:uppercase;color:#DBEAFE;">Planificador curricular CNEB</p>
              </td>
            </tr>
            <tr>
              <td style="padding:32px;">
                <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:#101D49;">${escapeHtml(params.title)}</h1>
                <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#475569;">${escapeHtml(params.intro)}</p>
                <p style="margin:0 0 24px;">
                  <a href="${safeUrl}" style="display:inline-block;background:#2457E8;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:12px 24px;border-radius:10px;">
                    ${escapeHtml(params.ctaLabel)}
                  </a>
                </p>
                <p style="margin:0 0 8px;font-size:12px;line-height:1.5;color:#64748B;">Este enlace vence en 30 minutos y solo puede utilizarse una vez.</p>
                <p style="margin:0 0 20px;font-size:12px;line-height:1.5;color:#64748B;">${escapeHtml(params.footerNote)}</p>
                <hr style="border:none;border-top:1px solid #E5EAF3;margin:20px 0;" />
                <p style="margin:0;font-size:11px;line-height:1.5;color:#94A3B8;word-break:break-all;">Si el botón no funciona, copia y pega este enlace en tu navegador:<br />${safeUrl}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendTransactionalEmail(params: {
  purpose: ActionTokenPurpose;
  toEmail: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const mailConfig = getMailConfig();
  if (!mailConfig) {
    throw new Error('MAIL_NOT_CONFIGURED');
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MAIL_TIMEOUT_MS);

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mailConfig.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: mailConfig.from,
        to: [params.toEmail],
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
      signal: controller.signal,
    });

    const durationMs = Date.now() - startedAt;
    console.info(
      `[AUTH][MAIL] purpose=${params.purpose} ok=${res.ok} status=${res.status} durationMs=${durationMs}`
    );

    if (!res.ok) {
      markMailProviderFailed();
      throw new Error(`MAIL_PROVIDER_${res.status}`);
    }
    markMailProviderSucceeded();
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      markMailProviderFailed();
      const durationMs = Date.now() - startedAt;
      console.error(
        `[AUTH][MAIL] purpose=${params.purpose} ok=false status=timeout durationMs=${durationMs}`
      );
      throw new Error('MAIL_TIMEOUT');
    }
    markMailProviderFailed();
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function sendVerificationEmail(toEmail: string, req: Request, rawToken: string): Promise<void> {
  const baseUrl = resolveAppBaseUrl(req);
  const verifyUrl = `${baseUrl}/?verify_email=${encodeURIComponent(rawToken)}`;
  await sendTransactionalEmail({
    purpose: 'verify_email',
    toEmail,
    subject: 'Verifica tu correo electrónico en NEXUS',
    text: `Bienvenido a NEXUS.\n\nPara confirmar tu correo electrónico y activar tu cuenta, abre este enlace (válido por 30 minutos y de un solo uso):\n\n${verifyUrl}\n\nSi no creaste esta cuenta, puedes ignorar este mensaje.`,
    html: buildActionEmailHtml({
      title: 'Verifica tu correo electrónico',
      intro: 'Gracias por registrarte en NEXUS. Confirma la propiedad de tu correo electrónico para activar tu cuenta y acceder a tu planificador curricular.',
      ctaLabel: 'Verificar mi correo',
      actionUrl: verifyUrl,
      footerNote: 'Si no creaste una cuenta en NEXUS, puedes ignorar este mensaje.',
    }),
  });
}

async function sendPasswordResetEmail(toEmail: string, req: Request, rawToken: string): Promise<void> {
  const baseUrl = resolveAppBaseUrl(req);
  const resetUrl = `${baseUrl}/?reset_password=${encodeURIComponent(rawToken)}`;
  await sendTransactionalEmail({
    purpose: 'reset_password',
    toEmail,
    subject: 'Restablece tu contraseña en NEXUS',
    text: `Recibimos una solicitud para restablecer la contraseña de tu cuenta en NEXUS.\n\nAbre este enlace para crear una nueva contraseña (válido por 30 minutos y de un solo uso):\n\n${resetUrl}\n\nSi no solicitaste este cambio, puedes ignorar este correo de forma segura.`,
    html: buildActionEmailHtml({
      title: 'Restablece tu contraseña',
      intro: 'Recibimos una solicitud para crear una nueva contraseña en tu cuenta NEXUS. Al completar el cambio se cerrarán las sesiones abiertas por seguridad.',
      ctaLabel: 'Crear nueva contraseña',
      actionUrl: resetUrl,
      footerNote: 'Si no solicitaste este cambio, puedes ignorar este mensaje; tu cuenta seguirá protegida.',
    }),
  });
}

router.get('/config', (_req, res) => {
  const googleEnabled = Boolean(String(process.env.GOOGLE_CLIENT_ID || '').trim());
  const emailVerificationEnabled = isEmailVerificationConfigured();
  const emailVerificationBypass = isEmailVerificationBypassEnabled();
  const passwordRecoveryEnabled = isPasswordRecoveryOperational();
  return res.status(200).json({
    googleEnabled,
    emailVerificationEnabled,
    emailVerificationBypass,
    passwordRecoveryEnabled,
  });
});

router.get('/me', async (req, res) => {
  const startedAt = Date.now();
  try {
    const user = await getCurrentUser(req, 'me');
    if (!user) {
      logStage('me', 'response', startedAt, 'unauthenticated_401');
      return res.status(401).json({ authenticated: false, error: 'Sesión no iniciada o expirada.' });
    }
    logStage('me', 'response', startedAt, 'authenticated_200');
    return res.status(200).json({ authenticated: true, user });
  } catch (error) {
    return handleAuthError('me', error, res, 'No se pudo consultar la sesión.');
  }
});

router.post('/register', registerLimiter, validateOrigin(false), async (req, res) => {
  if (typeof req.body?.email !== 'string') return res.status(400).json({ error: 'Ingresa un correo válido.' });
  if (typeof req.body?.password !== 'string') {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 10 caracteres.' });
  }
  if (
    req.body?.confirmPassword !== undefined &&
    req.body?.confirmPassword !== null &&
    typeof req.body.confirmPassword !== 'string'
  ) {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }
  const email = req.body.email.trim().toLowerCase();
  const password = req.body.password;
  const confirmPassword =
    typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : null;
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Ingresa un correo válido.' });
  if (password.length < 10) return res.status(400).json({ error: 'La contraseña debe tener al menos 10 caracteres.' });
  if (exceedsPasswordByteLimit(password)) return res.status(400).json({ error: PASSWORD_TOO_LONG_ERROR });
  if (confirmPassword !== null && password !== confirmPassword) {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }

  const devBypass = isEmailVerificationBypassEnabled();
  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();
    if (!devBypass) {
      await ensureAuthActionTokensTable();
    }

    const hashStartedAt = Date.now();
    const passwordHash = await hashPassword(password);
    logStage('register', 'bcrypt_hash', hashStartedAt);

    const connectStartedAt = Date.now();
    client = await pool.connect();
    logStage('register', 'db_connect', connectStartedAt);

    let rawVerifyToken = '';
    let sessionToken = '';
    const txStartedAt = Date.now();
    try {
      await client.query('BEGIN');
      // email_verified_at se mantiene en NULL hasta verificación real del correo (incluso en bypass de desarrollo).
      const userResult = await client.query(
        `INSERT INTO users (email, email_normalized, status, email_verified_at)
         VALUES ($1, $1, 'active', NULL)
         RETURNING id`,
        [email]
      );
      const userId = String(userResult.rows[0].id);
      await client.query(
        `INSERT INTO auth_identities (user_id, provider, provider_subject, password_hash)
         VALUES ($1, 'email', $2, $3)`,
        [userId, email, passwordHash]
      );
      if (devBypass) {
        sessionToken = await createSessionWithClient(client, userId, req);
      } else {
        rawVerifyToken = await createActionToken(client, userId, 'verify_email');
      }
      await client.query('COMMIT');
      logStage(
        'register',
        devBypass ? 'tx_commit_user_dev_bypass' : 'tx_commit_user_pending_verify',
        txStartedAt
      );
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('register', 'tx_rollback', txStartedAt, getSafeDbErrorCode(error));
      if ((error as { code?: string })?.code === '23505') {
        return res.status(409).json({
          error: 'No se pudo crear la cuenta con ese correo. Si ya tienes cuenta en NEXUS, inicia sesión con Google o con tu contraseña.',
        });
      }
      throw error;
    }

    if (devBypass) {
      setSessionCookie(req, res, sessionToken);
      return res.status(201).json({
        registered: true,
        authenticated: true,
        verificationRequired: false,
        devBypass: true,
        emailSent: false,
        profileCompleted: false,
        message: 'Tu cuenta de NEXUS está lista. Ya puedes ingresar a tu espacio de planificación.',
      });
    }

    let emailSent = false;
    if (isEmailVerificationConfigured()) {
      try {
        await sendVerificationEmail(email, req, rawVerifyToken);
        emailSent = true;
      } catch (mailError) {
        console.error('[AUTH][register] Error enviando correo de verificación:', {
          code: getSafeDbErrorCode(mailError),
        });
      }
    } else {
      console.warn('[AUTH][register] Servicio de correo no configurado (RESEND_API_KEY / MAIL_FROM).');
    }

    return res.status(201).json({
      registered: true,
      authenticated: false,
      verificationRequired: true,
      devBypass: false,
      emailSent,
      message: emailSent
        ? 'Revisa tu correo para activar tu cuenta.'
        : 'No pudimos enviar el correo de activación en este momento. Intenta reenviarlo más tarde.',
    });
  } catch (error) {
    return handleAuthError('register', error, res, 'No se pudo crear la cuenta.');
  } finally {
    client?.release();
  }
});

router.post('/login', loginLimiter, validateOrigin(false), async (req, res) => {
  if (typeof req.body?.email !== 'string' || typeof req.body?.password !== 'string') {
    return res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
  }
  const email = req.body.email.trim().toLowerCase();
  const password = req.body.password;
  if (!email || !password) {
    return res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
  }
  if (exceedsPasswordByteLimit(password)) {
    return res.status(400).json({ error: PASSWORD_TOO_LONG_ERROR });
  }

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();

    const lookupStartedAt = Date.now();
    const result = await pool.query(
      `SELECT u.id, u.email_verified_at, ai.password_hash
         FROM users u
         JOIN auth_identities ai ON ai.user_id = u.id AND ai.provider = 'email'
        WHERE u.email_normalized = $1 AND u.status = 'active'
        LIMIT 1`,
      [email]
    );
    logStage('login', 'lookup_user', lookupStartedAt, result.rowCount ? 'found' : 'missing');

    if (!result.rowCount || !result.rows[0].password_hash) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    const compareStartedAt = Date.now();
    const passwordMatches = await verifyPassword(password, result.rows[0].password_hash);
    logStage('login', 'bcrypt_compare', compareStartedAt, passwordMatches ? 'match' : 'mismatch');

    if (!passwordMatches) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    // En producción SIEMPRE se bloquea el login con contraseña si el correo no está verificado.
    // En desarrollo, solo se permite cuando el bypass del servidor está activo.
    if (!result.rows[0].email_verified_at) {
      if (isEmailVerificationBypassEnabled()) {
        logStage('login', 'dev_email_verification_bypass', lookupStartedAt, 'allowed_dev_only');
      } else {
        logStage('login', 'blocked_unverified_email', lookupStartedAt, 'email_not_verified_403');
        return res.status(403).json({
          code: 'EMAIL_NOT_VERIFIED',
          error: 'Debes verificar tu correo electrónico antes de iniciar sesión. Revisa tu bandeja de entrada o solicita un nuevo enlace.',
        });
      }
    }

    const userId = String(result.rows[0].id);
    const connectStartedAt = Date.now();
    client = await pool.connect();
    logStage('login', 'db_connect', connectStartedAt);

    let token = '';
    let profileCompleted = false;
    const txStartedAt = Date.now();
    try {
      await client.query('BEGIN');
      token = await createSessionWithClient(client, userId, req);
      const profile = await client.query(
        'SELECT profile_completed_at FROM teacher_profiles WHERE user_id = $1 LIMIT 1',
        [userId]
      );
      profileCompleted = Boolean(profile.rows[0]?.profile_completed_at);
      await client.query('COMMIT');
      logStage('login', 'tx_commit_session', txStartedAt);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('login', 'tx_rollback', txStartedAt, getSafeDbErrorCode(error));
      throw error;
    }

    setSessionCookie(req, res, token);
    return res.status(200).json({ authenticated: true, profileCompleted });
  } catch (error) {
    return handleAuthError('login', error, res, 'No se pudo iniciar sesión.');
  } finally {
    client?.release();
  }
});

const VALID_GOOGLE_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

type VerifiedGoogleIdentity = {
  sub: string;
  emailNormalized: string;
};

async function verifyGoogleIdToken(
  credential: string,
  googleClientId: string,
  flow: string
): Promise<{ ok: true; identity: VerifiedGoogleIdentity } | { ok: false; status: number; error: string }> {
  const verifyStartedAt = Date.now();
  const verifier = process.env.GOOGLE_CLIENT_ID ? googleClient : new OAuth2Client(googleClientId);
  const ticket = await verifier.verifyIdToken({
    idToken: credential,
    audience: googleClientId,
  });
  const payload = ticket.getPayload();
  const issuerOk = Boolean(payload?.iss && VALID_GOOGLE_ISSUERS.has(payload.iss));
  const audienceOk = payload?.aud === googleClientId;
  const expiryOk = typeof payload?.exp === 'number' && payload.exp * 1000 > Date.now();
  const emailNormalized = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailOk = /^\S+@\S+\.\S+$/.test(emailNormalized);
  const emailVerifiedOk = payload?.email_verified === true;
  const subOk = typeof payload?.sub === 'string' && payload.sub.trim().length > 0;

  logStage(
    flow,
    'verify_id_token',
    verifyStartedAt,
    issuerOk && audienceOk && expiryOk && emailOk && emailVerifiedOk && subOk ? 'verified' : 'invalid_claims'
  );

  if (!issuerOk || !audienceOk || !expiryOk || !subOk) {
    return { ok: false, status: 401, error: 'La credencial de Google no es válida o expiró.' };
  }
  if (!emailOk || !emailVerifiedOk) {
    return { ok: false, status: 401, error: 'La cuenta de Google no tiene un correo verificado.' };
  }

  return { ok: true, identity: { sub: payload!.sub.trim(), emailNormalized } };
}

router.post('/google', googleLimiter, validateOrigin(false), async (req, res) => {
  const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
  const googleClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!googleClientId) {
    return res.status(503).json({ error: 'La autenticación con Google aún no está configurada en el servidor.' });
  }
  if (!credential) {
    return res.status(400).json({ error: 'No se recibió la credencial de Google.' });
  }

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();

    const verified = await verifyGoogleIdToken(credential, googleClientId, 'google');
    if (!verified.ok) {
      return res.status(verified.status).json({ error: verified.error });
    }
    const { sub: googleSub, emailNormalized } = verified.identity;

    const connectStartedAt = Date.now();
    client = await pool.connect();
    logStage('google', 'db_connect', connectStartedAt);

    let token = '';
    let profileCompleted = false;
    let linkedExisting = false;
    let isNewUser = false;
    const txStartedAt = Date.now();
    try {
      await client.query('BEGIN');
      let userId = '';

      // 1. Buscar primero por identidad de Google exacta (provider + provider_subject)
      const existingIdentity = await client.query(
        `SELECT ai.user_id, u.status, u.email_verified_at
           FROM auth_identities ai
           JOIN users u ON u.id = ai.user_id
          WHERE ai.provider = 'google' AND ai.provider_subject = $1
          LIMIT 1`,
        [googleSub]
      );

      if (existingIdentity.rowCount) {
        if (existingIdentity.rows[0].status !== 'active') {
          await client.query('ROLLBACK').catch(() => undefined);
          return res.status(403).json({ error: 'Esta cuenta se encuentra desactivada.' });
        }
        userId = String(existingIdentity.rows[0].user_id);
        if (!existingIdentity.rows[0].email_verified_at) {
          await client.query(
            'UPDATE users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1',
            [userId]
          );
        }
      } else {
        // 2. Buscar cuenta existente por correo normalizado con bloqueo de fila (concurrencia segura)
        const existingUser = await client.query(
          'SELECT id, status, email_verified_at FROM users WHERE email_normalized = $1 LIMIT 1 FOR UPDATE',
          [emailNormalized]
        );

        if (existingUser.rowCount) {
          if (existingUser.rows[0].status !== 'active') {
            await client.query('ROLLBACK').catch(() => undefined);
            return res.status(403).json({ error: 'Esta cuenta se encuentra desactivada.' });
          }

          // SEGURIDAD: No vincular automáticamente por coincidencia de correo si la cuenta
          // existente aún no verificó la propiedad de su correo (prevención de pre-account takeover).
          if (!existingUser.rows[0].email_verified_at) {
            await client.query('ROLLBACK').catch(() => undefined);
            logStage('google', 'link_blocked', txStartedAt, 'unverified_existing_email');
            return res.status(409).json({
              code: 'ACCOUNT_LINK_REQUIRED',
              error: 'Ya existe una cuenta registrada con este correo cuya propiedad aún no ha sido verificada. Inicia sesión con tu correo y contraseña y vincula Google desde Mi perfil.',
            });
          }

          userId = String(existingUser.rows[0].id);

          // Evitar conflicto si ese usuario ya está vinculado a otra cuenta de Google distinta
          const existingGoogleForUser = await client.query(
            "SELECT provider_subject FROM auth_identities WHERE user_id = $1 AND provider = 'google' LIMIT 1",
            [userId]
          );
          if (
            existingGoogleForUser.rowCount &&
            String(existingGoogleForUser.rows[0].provider_subject) !== googleSub
          ) {
            await client.query('ROLLBACK').catch(() => undefined);
            logStage('google', 'link_conflict', txStartedAt, 'different_google_sub');
            return res.status(409).json({
              error: 'Este correo ya está vinculado a otra cuenta de Google diferente.',
            });
          }
          linkedExisting = true;
        } else {
          // 3. Crear usuario nuevo automáticamente (correo verificado por Google)
          const created = await client.query(
            `INSERT INTO users (email, email_normalized, status, email_verified_at)
             VALUES ($1, $1, 'active', NOW())
             RETURNING id`,
            [emailNormalized]
          );
          userId = String(created.rows[0].id);
          isNewUser = true;
        }

        // Registrar la identidad Google sin tocar ni sobrescribir contraseñas existentes
        await client.query(
          `INSERT INTO auth_identities (user_id, provider, provider_subject)
           VALUES ($1, 'google', $2)
           ON CONFLICT (provider, provider_subject) DO NOTHING`,
          [userId, googleSub]
        );
        const confirmIdentity = await client.query(
          "SELECT user_id FROM auth_identities WHERE provider = 'google' AND provider_subject = $1 LIMIT 1",
          [googleSub]
        );
        if (!confirmIdentity.rowCount || String(confirmIdentity.rows[0].user_id) !== userId) {
          await client.query('ROLLBACK').catch(() => undefined);
          logStage('google', 'link_conflict', txStartedAt, 'race_conflict');
          return res.status(409).json({
            error: 'Esta cuenta de Google ya se encuentra asociada a otro usuario.',
          });
        }
      }

      token = await createSessionWithClient(client, userId, req);
      const profile = await client.query(
        'SELECT profile_completed_at FROM teacher_profiles WHERE user_id = $1 LIMIT 1',
        [userId]
      );
      profileCompleted = Boolean(profile.rows[0]?.profile_completed_at);
      await client.query('COMMIT');
      logStage(
        'google',
        'tx_commit_user_and_session',
        txStartedAt,
        isNewUser ? 'new_user' : linkedExisting ? 'linked_existing' : 'existing_google'
      );
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('google', 'tx_rollback', txStartedAt, getSafeDbErrorCode(error));
      if ((error as { code?: string })?.code === '23505') {
        return res.status(409).json({
          error: 'Se detectó un conflicto al vincular la cuenta. Intenta nuevamente.',
        });
      }
      throw error;
    }

    setSessionCookie(req, res, token);
    return res.status(200).json({
      authenticated: true,
      profileCompleted,
      isNewUser,
      linkedExisting,
    });
  } catch (error) {
    if (error instanceof AuthConfigError || isTimeoutError(error)) {
      return handleAuthError('google', error, res, 'No se pudo validar tu cuenta de Google.');
    }
    console.error('[AUTH][google] Fallo al validar credencial:', { code: getSafeDbErrorCode(error) });
    return res.status(401).json({ error: 'No se pudo validar tu cuenta de Google.' });
  } finally {
    client?.release();
  }
});

// Vincular Google a la cuenta actualmente autenticada (verifica sesión + ID token + mismo correo)
router.post('/link-google', googleLimiter, validateOrigin(true), async (req, res) => {
  const credential = typeof req.body?.credential === 'string' ? req.body.credential.trim() : '';
  const googleClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!googleClientId) {
    return res.status(503).json({ error: 'La vinculación con Google aún no está configurada en el servidor.' });
  }
  if (!credential) {
    return res.status(400).json({ error: 'No se recibió la credencial de Google.' });
  }

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();

    const user = await getCurrentUser(req, 'link_google');
    if (!user) {
      return res.status(401).json({ error: 'Inicia sesión para vincular tu cuenta de Google.' });
    }

    const verified = await verifyGoogleIdToken(credential, googleClientId, 'link_google');
    if (!verified.ok) {
      return res.status(verified.status).json({ error: verified.error });
    }
    const { sub: googleSub, emailNormalized } = verified.identity;
    const sessionEmail = String(user.email_normalized || user.email || '').trim().toLowerCase();
    if (emailNormalized !== sessionEmail) {
      return res.status(409).json({
        error: 'El correo de la cuenta de Google seleccionada no coincide con el correo de tu cuenta NEXUS.',
      });
    }

    client = await pool.connect();
    const txStartedAt = Date.now();
    let alreadyLinked = false;
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.id]);

      const bySub = await client.query(
        "SELECT user_id FROM auth_identities WHERE provider = 'google' AND provider_subject = $1 LIMIT 1",
        [googleSub]
      );
      if (bySub.rowCount && String(bySub.rows[0].user_id) !== String(user.id)) {
        await client.query('ROLLBACK').catch(() => undefined);
        return res.status(409).json({ error: 'Esta cuenta de Google ya está vinculada a otro usuario.' });
      }

      const byUser = await client.query(
        "SELECT provider_subject FROM auth_identities WHERE user_id = $1 AND provider = 'google' LIMIT 1",
        [user.id]
      );
      if (byUser.rowCount) {
        if (String(byUser.rows[0].provider_subject) !== googleSub) {
          await client.query('ROLLBACK').catch(() => undefined);
          return res.status(409).json({ error: 'Tu cuenta ya está vinculada a otra cuenta de Google distinta.' });
        }
        alreadyLinked = true;
      } else {
        await client.query(
          `INSERT INTO auth_identities (user_id, provider, provider_subject)
           VALUES ($1, 'google', $2)
           ON CONFLICT (provider, provider_subject) DO NOTHING`,
          [user.id, googleSub]
        );
        const confirm = await client.query(
          "SELECT user_id FROM auth_identities WHERE provider = 'google' AND provider_subject = $1 LIMIT 1",
          [googleSub]
        );
        if (!confirm.rowCount || String(confirm.rows[0].user_id) !== String(user.id)) {
          await client.query('ROLLBACK').catch(() => undefined);
          return res.status(409).json({ error: 'Esta cuenta de Google ya está vinculada a otro usuario.' });
        }
      }

      // Google verificó la propiedad del correo: marcar email_verified_at sin tocar password_hash.
      await client.query(
        'UPDATE users SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW() WHERE id = $1',
        [user.id]
      );
      await client.query('COMMIT');
      logStage('link_google', 'tx_commit', txStartedAt, alreadyLinked ? 'already_linked' : 'linked');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('link_google', 'tx_rollback', txStartedAt, getSafeDbErrorCode(error));
      if ((error as { code?: string })?.code === '23505') {
        return res.status(409).json({ error: 'Conflicto de vinculación. Intenta nuevamente.' });
      }
      throw error;
    }

    return res.status(200).json({ ok: true, alreadyLinked });
  } catch (error) {
    if (error instanceof AuthConfigError || isTimeoutError(error)) {
      return handleAuthError('link_google', error, res, 'No se pudo vincular tu cuenta de Google.');
    }
    console.error('[AUTH][link_google] Fallo al validar credencial:', { code: getSafeDbErrorCode(error) });
    return res.status(401).json({ error: 'No se pudo validar tu cuenta de Google.' });
  } finally {
    client?.release();
  }
});

// Agregar contraseña a una cuenta con correo verificado (p. ej. registrada con Google) sin sobrescribir una existente
router.post('/set-password', googleLimiter, validateOrigin(true), async (req, res) => {
  if (typeof req.body?.password !== 'string') {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 10 caracteres.' });
  }
  if (req.body?.confirmPassword !== undefined && typeof req.body.confirmPassword !== 'string') {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }
  const password = req.body.password;
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : password;
  if (password.length < 10) {
    return res.status(400).json({ error: 'La contraseña debe tener al menos 10 caracteres.' });
  }
  if (exceedsPasswordByteLimit(password)) {
    return res.status(400).json({ error: PASSWORD_TOO_LONG_ERROR });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();

    const user = await getCurrentUser(req, 'set_password');
    if (!user) {
      return res.status(401).json({ error: 'Inicia sesión para configurar una contraseña.' });
    }
    if (!user.email_verified_at) {
      return res.status(403).json({
        error: 'Verifica primero la propiedad de tu correo electrónico antes de agregar una contraseña.',
      });
    }

    const hashStartedAt = Date.now();
    const passwordHash = await hashPassword(password);
    logStage('set_password', 'bcrypt_hash', hashStartedAt);

    client = await pool.connect();
    const txStartedAt = Date.now();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.id]);

      const existing = await client.query(
        "SELECT password_hash FROM auth_identities WHERE user_id = $1 AND provider = 'email' LIMIT 1",
        [user.id]
      );
      if (existing.rowCount && existing.rows[0].password_hash) {
        await client.query('ROLLBACK').catch(() => undefined);
        return res.status(409).json({
          error: 'Esta cuenta ya tiene una contraseña configurada.',
        });
      }

      if (existing.rowCount) {
        const updated = await client.query(
          `UPDATE auth_identities
              SET password_hash = $1
            WHERE user_id = $2 AND provider = 'email' AND password_hash IS NULL`,
          [passwordHash, user.id]
        );
        if (!updated.rowCount) {
          await client.query('ROLLBACK').catch(() => undefined);
          return res.status(409).json({ error: 'Esta cuenta ya tiene una contraseña configurada.' });
        }
      } else {
        const emailNorm = String(user.email_normalized || user.email || '').trim().toLowerCase();
        await client.query(
          `INSERT INTO auth_identities (user_id, provider, provider_subject, password_hash)
           VALUES ($1, 'email', $2, $3)`,
          [user.id, emailNorm, passwordHash]
        );
      }

      await client.query('COMMIT');
      logStage('set_password', 'tx_commit', txStartedAt);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('set_password', 'tx_rollback', txStartedAt, getSafeDbErrorCode(error));
      if ((error as { code?: string })?.code === '23505') {
        return res.status(409).json({ error: 'Esta cuenta ya tiene una contraseña configurada.' });
      }
      throw error;
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    return handleAuthError('set_password', error, res, 'No se pudo configurar la contraseña.');
  } finally {
    client?.release();
  }
});

// Cambiar contraseña existente (requiere sesión autenticada + validación estricta de contraseña actual)
router.post('/change-password', googleLimiter, validateOrigin(true), async (req, res) => {
  if (typeof req.body?.currentPassword !== 'string' || typeof req.body?.newPassword !== 'string') {
    return res.status(400).json({ error: 'Ingresa tu contraseña actual y la nueva contraseña.' });
  }
  if (req.body?.confirmPassword !== undefined && typeof req.body.confirmPassword !== 'string') {
    return res.status(400).json({ error: 'La confirmación de la nueva contraseña no coincide.' });
  }
  const currentPassword = req.body.currentPassword;
  const newPassword = req.body.newPassword;
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  if (!currentPassword) {
    return res.status(400).json({ error: 'Ingresa tu contraseña actual.' });
  }
  if (exceedsPasswordByteLimit(currentPassword) || exceedsPasswordByteLimit(newPassword)) {
    return res.status(400).json({ error: PASSWORD_TOO_LONG_ERROR });
  }
  if (newPassword.length < 10) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 10 caracteres.' });
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ error: 'La confirmación de la nueva contraseña no coincide.' });
  }
  if (newPassword === currentPassword) {
    return res.status(400).json({ error: 'La nueva contraseña debe ser diferente a la actual.' });
  }

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();

    const user = await getCurrentUser(req, 'change_password');
    if (!user) {
      return res.status(401).json({ error: 'Inicia sesión para cambiar tu contraseña.' });
    }

    const identity = await pool.query(
      "SELECT password_hash FROM auth_identities WHERE user_id = $1 AND provider = 'email' LIMIT 1",
      [user.id]
    );
    if (!identity.rowCount || !identity.rows[0].password_hash) {
      return res.status(409).json({
        error: 'Esta cuenta aún no tiene una contraseña configurada. Usa «Crear contraseña».',
      });
    }

    const currentMatches = await verifyPassword(currentPassword, identity.rows[0].password_hash);
    if (!currentMatches) {
      return res.status(401).json({ error: 'La contraseña actual no es correcta.' });
    }

    const hashStartedAt = Date.now();
    const passwordHash = await hashPassword(newPassword);
    logStage('change_password', 'bcrypt_hash', hashStartedAt);

    const currentToken = readCookie(req, SESSION_COOKIE);
    const currentTokenHash = currentToken ? hashToken(currentToken) : '';

    client = await pool.connect();
    const txStartedAt = Date.now();
    try {
      await client.query('BEGIN');
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.id]);
      const updated = await client.query(
        `UPDATE auth_identities
            SET password_hash = $1
          WHERE user_id = $2 AND provider = 'email' AND password_hash IS NOT NULL`,
        [passwordHash, user.id]
      );
      if (!updated.rowCount) {
        await client.query('ROLLBACK').catch(() => undefined);
        return res.status(409).json({ error: 'No se encontró una contraseña configurada para actualizar.' });
      }
      // Mantener la sesión actual y revocar cualquier otra sesión abierta en otros dispositivos.
      if (currentTokenHash) {
        await client.query('DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2', [
          user.id,
          currentTokenHash,
        ]);
      }
      await client.query('COMMIT');
      logStage('change_password', 'tx_commit', txStartedAt);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('change_password', 'tx_rollback', txStartedAt, getSafeDbErrorCode(error));
      throw error;
    }

    return res.status(200).json({ ok: true, message: 'Tu contraseña se actualizó correctamente.' });
  } catch (error) {
    return handleAuthError('change_password', error, res, 'No se pudo cambiar la contraseña.');
  } finally {
    client?.release();
  }
});

// Reenvío / solicitud de verificación de correo (tokens de un solo uso con hash en PostgreSQL)
async function handleRequestEmailVerification(req: Request, res: Response) {
  const genericMsg = 'Si el correo corresponde a una cuenta pendiente de verificación, enviaremos un enlace de confirmación.';
  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();
    await ensureAuthActionTokensTable();

    const sessionUser = await getCurrentUser(req, 'request_verify');
    if (sessionUser) {
      if (sessionUser.email_verified_at) {
        return res.status(200).json({ ok: true, alreadyVerified: true, message: 'Tu correo ya está verificado.' });
      }
      if (!isEmailVerificationConfigured()) {
        return res.status(503).json({
          error: 'El envío de correos de verificación aún no está configurado en el servidor.',
        });
      }
      const emailNorm = String(sessionUser.email_normalized || sessionUser.email || '').trim().toLowerCase();
      client = await pool.connect();
      let rawToken = '';
      try {
        await client.query('BEGIN');
        rawToken = await createActionToken(client, String(sessionUser.id), 'verify_email');
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      }
      await sendVerificationEmail(emailNorm, req, rawToken);
      return res.status(200).json({
        ok: true,
        message: 'Enviamos un nuevo enlace de verificación a tu correo electrónico (válido por 30 minutos).',
      });
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (/^\S+@\S+\.\S+$/.test(email) && isEmailVerificationConfigured()) {
      const lookup = await pool.query(
        `SELECT id, email_verified_at
           FROM users
          WHERE email_normalized = $1 AND status = 'active'
          LIMIT 1`,
        [email]
      );
      if (lookup.rowCount && !lookup.rows[0].email_verified_at) {
        client = await pool.connect();
        let rawToken = '';
        try {
          await client.query('BEGIN');
          rawToken = await createActionToken(client, String(lookup.rows[0].id), 'verify_email');
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK').catch(() => undefined);
          throw err;
        }
        await sendVerificationEmail(email, req, rawToken).catch((err) => {
          console.error('[AUTH][request_verify] Fallo enviando correo:', { code: getSafeDbErrorCode(err) });
        });
      }
    }

    return res.status(200).json({ ok: true, message: genericMsg });
  } catch (error) {
    if (error instanceof AuthConfigError || isTimeoutError(error)) {
      return handleAuthError('request_verify', error, res, 'No se pudo procesar la solicitud.');
    }
    console.error('[AUTH][request_verify] Error controlado:', { code: getSafeDbErrorCode(error) });
    return res.status(500).json({ error: 'No se pudo enviar el correo de verificación.' });
  } finally {
    client?.release();
  }
}

router.post('/request-email-verification', emailActionLimiter, validateOrigin(false), handleRequestEmailVerification);
router.post('/resend-verification', emailActionLimiter, validateOrigin(false), handleRequestEmailVerification);

router.post('/verify-email', tokenVerifyLimiter, validateOrigin(false), async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token || token.length < 16) {
    return res.status(400).json({ error: 'Enlace de verificación inválido.' });
  }
  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();
    await ensureAuthActionTokensTable();

    client = await pool.connect();
    const txStartedAt = Date.now();
    try {
      await client.query('BEGIN');
      const consumed = await consumeActionToken(client, token, 'verify_email');
      if (!consumed.ok) {
        await client.query('ROLLBACK').catch(() => undefined);
        const msg =
          consumed.reason === 'used'
            ? 'Este enlace de verificación ya fue utilizado. Si tu correo aún no está verificado, solicita uno nuevo.'
            : consumed.reason === 'expired'
              ? 'Este enlace de verificación ha expirado (validez de 30 minutos). Solicita un nuevo enlace.'
              : 'El enlace de verificación no es válido.';
        return res.status(400).json({ code: `TOKEN_${consumed.reason.toUpperCase()}`, error: msg });
      }

      const result = await client.query(
        `UPDATE users
            SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW()
          WHERE id = $1 AND status = 'active'
          RETURNING id`,
        [consumed.userId]
      );
      if (!result.rowCount) {
        await client.query('ROLLBACK').catch(() => undefined);
        return res.status(400).json({ error: 'La cuenta asociada a este enlace no se encuentra activa.' });
      }

      await client.query('COMMIT');
      logStage('verify_email', 'tx_commit', txStartedAt, 'verified');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('verify_email', 'tx_rollback', txStartedAt, getSafeDbErrorCode(err));
      throw err;
    }

    return res.status(200).json({
      ok: true,
      message: 'Correo electrónico verificado correctamente. Ya puedes iniciar sesión.',
    });
  } catch (error) {
    return handleAuthError('verify_email', error, res, 'No se pudo verificar el correo.');
  } finally {
    client?.release();
  }
});

// Solicitud de recuperación de contraseña (no simula envíos si Resend no está operativo)
router.post('/forgot-password', emailActionLimiter, validateOrigin(false), async (req, res) => {
  const unavailableMsg = 'La recuperación por correo estará disponible próximamente.';
  if (!isPasswordRecoveryOperational()) {
    return res.status(503).json({
      ok: false,
      recoveryAvailable: false,
      code: 'RECOVERY_UNAVAILABLE',
      error: unavailableMsg,
    });
  }

  const genericMsg = 'Si el correo corresponde a una cuenta activa en NEXUS, enviaremos un enlace para restablecer tu contraseña (válido por 30 minutos).';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
  }

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();
    await ensureAuthActionTokensTable();

    const lookup = await pool.query(
      `SELECT id FROM users WHERE email_normalized = $1 AND status = 'active' LIMIT 1`,
      [email]
    );
    if (lookup.rowCount) {
      client = await pool.connect();
      let rawToken = '';
      try {
        await client.query('BEGIN');
        rawToken = await createActionToken(client, String(lookup.rows[0].id), 'reset_password');
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      }
      try {
        await sendPasswordResetEmail(email, req, rawToken);
      } catch (mailError) {
        console.error('[AUTH][forgot_password] Fallo enviando correo:', { code: getSafeDbErrorCode(mailError) });
        return res.status(503).json({
          ok: false,
          recoveryAvailable: false,
          code: 'RECOVERY_UNAVAILABLE',
          error: unavailableMsg,
        });
      }
    }

    return res.status(200).json({ ok: true, recoveryAvailable: true, message: genericMsg });
  } catch (error) {
    return handleAuthError('forgot_password', error, res, 'No se pudo procesar la solicitud de recuperación.');
  } finally {
    client?.release();
  }
});

// Comprobación previa de solo lectura para mostrar el formulario de nueva contraseña o un error claro
router.post('/validate-reset-token', tokenVerifyLimiter, validateOrigin(false), async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token || token.length < 16) {
    return res.status(400).json({ valid: false, reason: 'invalid', error: 'El enlace de recuperación no es válido.' });
  }
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();
    await ensureAuthActionTokensTable();

    const state = await inspectActionToken(token, 'reset_password');
    if (!state.valid) {
      const msg =
        state.reason === 'used'
          ? 'Este enlace de recuperación ya fue utilizado. Solicita uno nuevo si necesitas cambiar tu contraseña.'
          : state.reason === 'expired'
            ? 'Este enlace de recuperación ha expirado (validez de 30 minutos). Solicita uno nuevo.'
            : 'El enlace de recuperación no es válido.';
      return res.status(400).json({ valid: false, reason: state.reason, error: msg });
    }
    return res.status(200).json({ valid: true });
  } catch (error) {
    return handleAuthError('validate_reset_token', error, res, 'No se pudo validar el enlace de recuperación.');
  }
});

// Restablecimiento efectivo: token de un solo uso + actualización de contraseña + revocación total de sesiones
router.post('/reset-password', tokenVerifyLimiter, validateOrigin(false), async (req, res) => {
  if (typeof req.body?.password !== 'string') {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 10 caracteres.' });
  }
  if (req.body?.confirmPassword !== undefined && typeof req.body.confirmPassword !== 'string') {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  const password = req.body.password;
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';
  if (!token || token.length < 16) {
    return res.status(400).json({ error: 'El enlace de recuperación no es válido.' });
  }
  if (password.length < 10) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 10 caracteres.' });
  }
  if (exceedsPasswordByteLimit(password)) {
    return res.status(400).json({ error: PASSWORD_TOO_LONG_ERROR });
  }
  if (password !== confirmPassword) {
    return res.status(400).json({ error: 'Las contraseñas no coinciden.' });
  }

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();
    await ensureAuthActionTokensTable();

    const hashStartedAt = Date.now();
    const passwordHash = await hashPassword(password);
    logStage('reset_password', 'bcrypt_hash', hashStartedAt);

    client = await pool.connect();
    const txStartedAt = Date.now();
    try {
      await client.query('BEGIN');
      const consumed = await consumeActionToken(client, token, 'reset_password');
      if (!consumed.ok) {
        await client.query('ROLLBACK').catch(() => undefined);
        const msg =
          consumed.reason === 'used'
            ? 'Este enlace de recuperación ya fue utilizado. Solicita uno nuevo.'
            : consumed.reason === 'expired'
              ? 'Este enlace de recuperación ha expirado (validez de 30 minutos). Solicita uno nuevo.'
              : 'El enlace de recuperación no es válido.';
        return res.status(400).json({ code: `TOKEN_${consumed.reason.toUpperCase()}`, error: msg });
      }

      const userRow = await client.query(
        `SELECT id, email_normalized, status FROM users WHERE id = $1 LIMIT 1 FOR UPDATE`,
        [consumed.userId]
      );
      if (!userRow.rowCount || userRow.rows[0].status !== 'active') {
        await client.query('ROLLBACK').catch(() => undefined);
        return res.status(400).json({ error: 'La cuenta asociada a este enlace no se encuentra activa.' });
      }

      const emailNorm = String(userRow.rows[0].email_normalized || '').trim().toLowerCase();
      const existingEmailIdentity = await client.query(
        `SELECT id FROM auth_identities WHERE user_id = $1 AND provider = 'email' LIMIT 1`,
        [consumed.userId]
      );

      if (existingEmailIdentity.rowCount) {
        await client.query(
          `UPDATE auth_identities SET password_hash = $1 WHERE user_id = $2 AND provider = 'email'`,
          [passwordHash, consumed.userId]
        );
      } else {
        await client.query(
          `INSERT INTO auth_identities (user_id, provider, provider_subject, password_hash)
           VALUES ($1, 'email', $2, $3)`,
          [consumed.userId, emailNorm, passwordHash]
        );
      }

      // La posesión del enlace enviado al correo confirma la propiedad del correo
      await client.query(
        `UPDATE users
            SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW()
          WHERE id = $1`,
        [consumed.userId]
      );

      // Invalidar TODAS las sesiones activas de esta cuenta por seguridad
      const deletedSessions = await client.query('DELETE FROM sessions WHERE user_id = $1', [consumed.userId]);
      await client.query('COMMIT');
      logStage('reset_password', 'tx_commit', txStartedAt, `sessions_revoked=${deletedSessions.rowCount || 0}`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('reset_password', 'tx_rollback', txStartedAt, getSafeDbErrorCode(err));
      throw err;
    }

    clearSessionCookie(req, res);
    return res.status(200).json({
      ok: true,
      message: 'Tu contraseña se actualizó correctamente y se cerraron todas las sesiones anteriores. Ahora puedes iniciar sesión.',
    });
  } catch (error) {
    return handleAuthError('reset_password', error, res, 'No se pudo actualizar la contraseña.');
  } finally {
    client?.release();
  }
});

function cleanOptionalText(value: unknown, maxLen = 200): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

router.post('/profile', validateOrigin(true), async (req, res) => {
  const startedAt = Date.now();
  try {
    const user = await getCurrentUser(req, 'profile');
    if (!user) return res.status(401).json({ error: 'Inicia sesión para actualizar tu perfil.' });
    const limitCheck = await checkKeyedRateLimit({ name: 'profile_update', windowMs: 5 * 60 * 1000, max: 15 }, `user:${String(user.id)}`);
    if (!limitCheck.allowed) {
      res.setHeader('Retry-After', String(limitCheck.retryAfterSec));
      console.warn(`[AUTH][RATE_LIMIT] limiter=profile_update retryAfterSec=${limitCheck.retryAfterSec}`);
      return res.status(429).json({
        error: 'Demasiadas actualizaciones de perfil en poco tiempo. Espera unos minutos e intenta nuevamente.',
      });
    }
  
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    // Todos los campos del perfil docente son opcionales.
    // Se usan cadenas vacías / arreglo vacío para columnas de texto/arreglo si no se envían,
    // evitando conflictos con posibles restricciones NOT NULL existentes en Neon.
    const nombres = typeof body.nombres === 'string' ? body.nombres.trim().slice(0, 120) : '';
    const apellidos = typeof body.apellidos === 'string' ? body.apellidos.trim().slice(0, 120) : '';
    const niveles = Array.isArray(body.nivelEducativo)
      ? Array.from(
          new Set(
            body.nivelEducativo
              .filter((x: unknown): x is string => typeof x === 'string')
              .filter((x: string) => ['Inicial', 'Primaria', 'Secundaria'].includes(x))
          )
        )
      : [];
    const areasCurriculares = Array.isArray(body.areasCurriculares)
      ? Array.from(
          new Set(
            body.areasCurriculares
              .filter((x: unknown): x is string => typeof x === 'string')
              .map((x: string) => x.trim().slice(0, 100))
              .filter(Boolean)
          )
        ).slice(0, 20)
      : [];

    const rawPaisCodigo = typeof body.paisCodigo === 'string' ? body.paisCodigo.trim().toUpperCase() : '';
    const matchedCountry = rawPaisCodigo ? findCountryByCode(rawPaisCodigo) : undefined;
    if (rawPaisCodigo && !matchedCountry) {
      return res.status(400).json({ error: 'El país seleccionado no es válido.' });
    }
    const paisCodigo = matchedCountry ? matchedCountry.code : null;
    const pais = matchedCountry ? matchedCountry.name : null;

    let region: string | null = null;
    let provincia: string | null = null;
    let distrito: string | null = null;
    let ubigeoRegion: string | null = null;
    let ubigeoProvincia: string | null = null;
    let ubigeoDistrito: string | null = null;

    if (paisCodigo === DEFAULT_COUNTRY_CODE) {
      const reqReg = typeof body.ubigeoRegion === 'string' ? body.ubigeoRegion.trim() : '';
      const reqProv = typeof body.ubigeoProvincia === 'string' ? body.ubigeoProvincia.trim() : '';
      const reqDist = typeof body.ubigeoDistrito === 'string' ? body.ubigeoDistrito.trim() : '';

      if (reqReg || reqProv || reqDist) {
        const resolved = getPeruUbigeoHierarchy({
          regionCode: reqReg || null,
          provinciaCode: reqProv || null,
          distritoCode: reqDist || null,
        });

        if (reqReg && !resolved.regionCode) {
          return res.status(400).json({ error: 'La región seleccionada no pertenece al catálogo UBIGEO oficial.' });
        }
        if (reqProv && (!resolved.provinciaCode || (reqReg && !resolved.provinciaCode.startsWith(reqReg)))) {
          return res.status(400).json({ error: 'La provincia seleccionada no corresponde a la región elegida.' });
        }
        if (reqDist && (!resolved.distritoCode || (reqProv && !resolved.distritoCode.startsWith(reqProv)))) {
          return res.status(400).json({ error: 'El distrito seleccionado no corresponde a la provincia elegida.' });
        }

        ubigeoRegion = resolved.regionCode || null;
        region = resolved.regionName || null;
        ubigeoProvincia = resolved.provinciaCode || null;
        provincia = resolved.provinciaName || null;
        ubigeoDistrito = resolved.distritoCode || null;
        distrito = resolved.distritoName || null;
      }
    }

    const saveStartedAt = Date.now();
    await pool.query(
      `INSERT INTO teacher_profiles
       (user_id, nombres, apellidos, telefono, pais, pais_codigo, region, provincia, distrito, ubigeo_region, ubigeo_provincia, ubigeo_distrito, institucion_educativa, codigo_modular, nivel_educativo, areas_curriculares, profile_completed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         nombres=EXCLUDED.nombres,
         apellidos=EXCLUDED.apellidos,
         telefono=EXCLUDED.telefono,
         pais=EXCLUDED.pais,
         pais_codigo=EXCLUDED.pais_codigo,
         region=EXCLUDED.region,
         provincia=EXCLUDED.provincia,
         distrito=EXCLUDED.distrito,
         ubigeo_region=EXCLUDED.ubigeo_region,
         ubigeo_provincia=EXCLUDED.ubigeo_provincia,
         ubigeo_distrito=EXCLUDED.ubigeo_distrito,
         institucion_educativa=EXCLUDED.institucion_educativa,
         codigo_modular=EXCLUDED.codigo_modular,
         nivel_educativo=EXCLUDED.nivel_educativo,
         areas_curriculares=EXCLUDED.areas_curriculares,
         profile_completed_at=NOW(),
         updated_at=NOW()`,
      [
        user.id,
        nombres,
        apellidos,
        cleanOptionalText(body.telefono, 40),
        pais,
        paisCodigo,
        region,
        provincia,
        distrito,
        ubigeoRegion,
        ubigeoProvincia,
        ubigeoDistrito,
        cleanOptionalText(body.institucionEducativa, 200),
        cleanOptionalText(body.codigoModular, 40),
        niveles,
        areasCurriculares,
      ]
    );
    logStage('profile', 'upsert_profile', saveStartedAt);
    logStage('profile', 'response', startedAt, 'saved_200');
    return res.status(200).json({ ok: true, profileCompleted: true });
  } catch (error) {
    return handleAuthError('profile', error, res, 'No se pudo guardar el perfil docente.');
  }
});

router.post('/logout', validateOrigin(true), async (req, res) => {
  const startedAt = Date.now();
  try {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) {
      ensureDatabaseConfigured();
      const deleteStartedAt = Date.now();
      await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
      logStage('logout', 'delete_session', deleteStartedAt);
    } else {
      logStage('logout', 'delete_session', startedAt, 'no_cookie');
    }
    clearSessionCookie(req, res);
    logStage('logout', 'response', startedAt, 'ok_200');
    return res.status(200).json({ ok: true });
  } catch (error) {
    // Aun si falla la eliminación en BD (p. ej. config faltante), intentar limpiar la cookie del cliente.
    clearSessionCookie(req, res);
    return handleAuthError('logout', error, res, 'No se pudo cerrar la sesión.');
  }
});

export default router;
