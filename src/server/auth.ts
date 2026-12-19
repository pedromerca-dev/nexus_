import { Router, type Request, type Response, type NextFunction, type CookieOptions } from 'express';
import { Pool, type PoolClient } from 'pg';
import { randomBytes, createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { hash as bcryptHash, compare as bcryptCompare } from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';

const router = Router();
const SESSION_COOKIE = 'nexus_session';
const SESSION_DAYS = 14;
const DB_CONNECT_TIMEOUT_MS = 8000;
const DB_QUERY_TIMEOUT_MS = 8000;
const DB_IDLE_TIMEOUT_MS = 30000;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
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

function getSafeDbErrorCode(error: unknown): string {
  const err = error as { code?: string; name?: string } | null;
  return err?.code || err?.name || 'UNKNOWN';
}

function isTimeoutError(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  if (err.code === 'ETIMEDOUT' || err.code === '57014') return true;
  return /timeout|timed out|Connection terminated/i.test(String(err.message || ''));
}

function ensureDatabaseConfigured() {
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

function hashToken(value: string) {
  const secret = ensureSessionSecretConfigured();
  return createHmac('sha256', secret).update(value).digest('hex');
}

function readCookie(req: Request, name: string) {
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

function validateOrigin(requireProofWhenCookiePresent: boolean) {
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

async function getCurrentUser(req: Request, flow: string) {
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
    `SELECT u.id, u.email, u.email_verified_at,
            (tp.profile_completed_at IS NOT NULL) AS profile_completed,
            tp.nombres, tp.apellidos, tp.telefono, tp.region, tp.provincia,
            tp.distrito, tp.institucion_educativa, tp.codigo_modular,
            tp.nivel_educativo, tp.areas_curriculares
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

function handleAuthError(flow: string, error: unknown, res: Response, fallbackMessage: string) {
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

router.get('/config', (_req, res) => {
  const googleEnabled = Boolean(String(process.env.GOOGLE_CLIENT_ID || '').trim());
  return res.status(200).json({ googleEnabled });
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

router.post('/register', validateOrigin(false), async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Ingresa un correo válido.' });
  if (password.length < 10) return res.status(400).json({ error: 'La contraseña debe tener al menos 10 caracteres.' });

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();

    const hashStartedAt = Date.now();
    const passwordHash = await hashPassword(password);
    logStage('register', 'bcrypt_hash', hashStartedAt);

    const connectStartedAt = Date.now();
    client = await pool.connect();
    logStage('register', 'db_connect', connectStartedAt);

    let token = '';
    const txStartedAt = Date.now();
    try {
      await client.query('BEGIN');
      const userResult = await client.query(
        `INSERT INTO users (email, email_normalized, status) VALUES ($1, $1, 'active') RETURNING id`,
        [email]
      );
      const userId = String(userResult.rows[0].id);
      await client.query(
        `INSERT INTO auth_identities (user_id, provider, provider_subject, password_hash)
         VALUES ($1, 'email', $2, $3)`,
        [userId, email, passwordHash]
      );
      token = await createSessionWithClient(client, userId, req);
      await client.query('COMMIT');
      logStage('register', 'tx_commit_user_and_session', txStartedAt);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      logStage('register', 'tx_rollback', txStartedAt, getSafeDbErrorCode(error));
      if ((error as { code?: string })?.code === '23505') {
        return res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' });
      }
      throw error;
    }

    setSessionCookie(req, res, token);
    return res.status(201).json({ authenticated: true, profileCompleted: false });
  } catch (error) {
    return handleAuthError('register', error, res, 'No se pudo crear la cuenta.');
  } finally {
    client?.release();
  }
});

router.post('/login', validateOrigin(false), async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    return res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
  }

  let client: PoolClient | null = null;
  try {
    ensureDatabaseConfigured();
    ensureSessionSecretConfigured();

    const lookupStartedAt = Date.now();
    const result = await pool.query(
      `SELECT u.id, ai.password_hash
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

router.post('/google', validateOrigin(false), async (req, res) => {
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
      'google',
      'verify_id_token',
      verifyStartedAt,
      issuerOk && audienceOk && expiryOk && emailOk && emailVerifiedOk && subOk ? 'verified' : 'invalid_claims'
    );

    if (!issuerOk || !audienceOk || !expiryOk || !subOk) {
      return res.status(401).json({ error: 'La credencial de Google no es válida o expiró.' });
    }
    if (!emailOk || !emailVerifiedOk) {
      return res.status(401).json({ error: 'La cuenta de Google no tiene un correo verificado.' });
    }

    const googleSub = payload!.sub.trim();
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

      // 1. Buscar primero por identidad de Google (provider + provider_subject)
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
        // 2. Buscar cuenta existente por correo normalizado para evitar duplicados
        const existingUser = await client.query(
          'SELECT id, status, email_verified_at FROM users WHERE email_normalized = $1 LIMIT 1',
          [emailNormalized]
        );

        if (existingUser.rowCount) {
          if (existingUser.rows[0].status !== 'active') {
            await client.query('ROLLBACK').catch(() => undefined);
            return res.status(403).json({ error: 'Esta cuenta se encuentra desactivada.' });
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
          if (!existingUser.rows[0].email_verified_at) {
            await client.query(
              'UPDATE users SET email_verified_at = NOW(), updated_at = NOW() WHERE id = $1',
              [userId]
            );
          }
        } else {
          // 3. Crear usuario nuevo automáticamente
          const created = await client.query(
            `INSERT INTO users (email, email_normalized, status, email_verified_at)
             VALUES ($1, $1, 'active', NOW())
             RETURNING id`,
            [emailNormalized]
          );
          userId = String(created.rows[0].id);
          isNewUser = true;
        }

        // Registrar la identidad Google protegiendo contra condiciones de carrera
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
          error: 'No se pudo completar la vinculación por un conflicto de cuenta existente. Intenta nuevamente.',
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

    const body = req.body || {};
    // Todos los campos del perfil docente son opcionales.
    // Se usan cadenas vacías / arreglo vacío para columnas de texto/arreglo si no se envían,
    // evitando conflictos con posibles restricciones NOT NULL existentes en Neon.
    const nombres = typeof body.nombres === 'string' ? body.nombres.trim().slice(0, 120) : '';
    const apellidos = typeof body.apellidos === 'string' ? body.apellidos.trim().slice(0, 120) : '';
    const niveles = Array.isArray(body.nivelEducativo)
      ? Array.from(
          new Set(
            body.nivelEducativo
              .map((x: unknown) => String(x))
              .filter((x: string) => ['Inicial', 'Primaria', 'Secundaria'].includes(x))
          )
        )
      : [];
    const areasCurriculares = Array.isArray(body.areasCurriculares)
      ? Array.from(
          new Set(
            body.areasCurriculares
              .map((x: unknown) => String(x).trim().slice(0, 100))
              .filter(Boolean)
          )
        ).slice(0, 20)
      : [];

    const saveStartedAt = Date.now();
    await pool.query(
      `INSERT INTO teacher_profiles
       (user_id, nombres, apellidos, telefono, region, provincia, distrito, institucion_educativa, codigo_modular, nivel_educativo, areas_curriculares, profile_completed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
       ON CONFLICT (user_id) DO UPDATE SET nombres=EXCLUDED.nombres, apellidos=EXCLUDED.apellidos,
       telefono=EXCLUDED.telefono, region=EXCLUDED.region, provincia=EXCLUDED.provincia,
       distrito=EXCLUDED.distrito, institucion_educativa=EXCLUDED.institucion_educativa,
       codigo_modular=EXCLUDED.codigo_modular, nivel_educativo=EXCLUDED.nivel_educativo,
       areas_curriculares=EXCLUDED.areas_curriculares, profile_completed_at=NOW(), updated_at=NOW()`,
      [
        user.id,
        nombres,
        apellidos,
        cleanOptionalText(body.telefono, 40),
        cleanOptionalText(body.region, 100),
        cleanOptionalText(body.provincia, 100),
        cleanOptionalText(body.distrito, 100),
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
