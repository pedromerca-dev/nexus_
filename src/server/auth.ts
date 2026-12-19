import { Router, Request, Response } from 'express';
import { Pool } from 'pg';
import { randomBytes, createHmac } from 'node:crypto';
import { hash as bcryptHash, compare as bcryptCompare } from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';

const router = Router();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const SESSION_COOKIE = 'nexus_session';
const SESSION_DAYS = 14;
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

function hashToken(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET no está configurado o es demasiado corto.');
  return createHmac('sha256', secret).update(value).digest('hex');
}
function readCookie(req: Request, name: string) {
  const raw = req.headers.cookie || '';
  const item = raw.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : '';
}
async function hashPassword(password: string) {
  // bcryptjs evita la dependencia de scrypt nativo, que no funciona
  // correctamente en el runtime WebContainer de StackBlitz.
  return bcryptHash(password, 12);
}
async function verifyPassword(password: string, stored: string) {
  if (!stored || !/^\$2[aby]\$/.test(stored)) return false;
  return bcryptCompare(password, stored);
}
function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}
async function createSession(userId: string, req: Request, res: Response) {
  const token = randomBytes(48).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  await pool.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES ($1, $2, $3, $4, NULLIF($5, '')::inet)`,
    [userId, hashToken(token), expires, req.get('user-agent') || null, req.ip || '']
  );
  setSessionCookie(res, token);
  await pool.query('UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1', [userId]);
}
async function getCurrentUser(req: Request) {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const result = await pool.query(
    `SELECT u.id, u.email, u.email_verified_at,
            (tp.profile_completed_at IS NOT NULL) AS profile_completed,
            tp.nombres, tp.apellidos
       FROM sessions s JOIN users u ON u.id = s.user_id
       LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE s.token_hash = $1 AND s.expires_at > NOW() AND u.status = 'active'
      LIMIT 1`,
    [hashToken(token)]
  );
  if (!result.rowCount) return null;
  await pool.query('UPDATE sessions SET last_seen_at = NOW() WHERE token_hash = $1', [hashToken(token)]);
  return result.rows[0];
}

router.get('/me', async (req, res) => {
  try {
    const user = await getCurrentUser(req);
    if (!user) return res.status(200).json({ authenticated: false });
    return res.json({ authenticated: true, user });
  } catch (error) {
    console.error('[AUTH] /me:', error);
    return res.status(500).json({ error: 'No se pudo consultar la sesión.' });
  }
});

router.post('/register', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Ingresa un correo válido.' });
  if (password.length < 10) return res.status(400).json({ error: 'La contraseña debe tener al menos 10 caracteres.' });
  try {
    const passwordHash = await hashPassword(password);
    const client = await pool.connect();
    let userId = '';
    try {
      await client.query('BEGIN');
      const user = await client.query(
        `INSERT INTO users (email, email_normalized, status) VALUES ($1, $1, 'active') RETURNING id`, [email]
      );
      userId = user.rows[0].id;
      await client.query(
        `INSERT INTO auth_identities (user_id, provider, provider_subject, password_hash)
         VALUES ($1, 'email', $2, $3)`, [userId, email, passwordHash]
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      if ((error as { code?: string })?.code === '23505') return res.status(409).json({ error: 'Ya existe una cuenta con ese correo.' });
      throw error;
    } finally { client.release(); }
    await createSession(userId, req, res);
    return res.status(201).json({ authenticated: true, profileCompleted: false });
  } catch (error) {
    console.error('[AUTH] register:', error);
    return res.status(500).json({ error: 'No se pudo crear la cuenta.' });
  }
});

router.post('/login', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  try {
    const result = await pool.query(
      `SELECT u.id, ai.password_hash FROM users u
       JOIN auth_identities ai ON ai.user_id = u.id AND ai.provider = 'email'
       WHERE u.email_normalized = $1 AND u.status = 'active' LIMIT 1`, [email]
    );
    if (!result.rowCount || !result.rows[0].password_hash || !(await verifyPassword(password, result.rows[0].password_hash))) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }
    await createSession(result.rows[0].id, req, res);
    const profile = await pool.query('SELECT profile_completed_at FROM teacher_profiles WHERE user_id = $1', [result.rows[0].id]);
    return res.json({ authenticated: true, profileCompleted: Boolean(profile.rows[0]?.profile_completed_at) });
  } catch (error) {
    console.error('[AUTH] login:', error);
    return res.status(500).json({ error: 'No se pudo iniciar sesión.' });
  }
});

router.post('/google', async (req, res) => {
  const credential = String(req.body?.credential || '');
  if (!process.env.GOOGLE_CLIENT_ID) return res.status(503).json({ error: 'La autenticación con Google aún no está configurada.' });
  if (!credential) return res.status(400).json({ error: 'No se recibió la credencial de Google.' });
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email || !payload.email_verified) return res.status(401).json({ error: 'La cuenta de Google no tiene un correo verificado.' });
    const email = payload.email.toLowerCase();
    const client = await pool.connect();
    let userId = '';
    try {
      await client.query('BEGIN');
      const existingIdentity = await client.query("SELECT user_id FROM auth_identities WHERE provider = 'google' AND provider_subject = $1", [payload.sub]);
      if (existingIdentity.rowCount) {
        userId = existingIdentity.rows[0].user_id;
      } else {
        const existingUser = await client.query('SELECT id FROM users WHERE email_normalized = $1', [email]);
        if (existingUser.rowCount) {
          userId = existingUser.rows[0].id;
        } else {
          const created = await client.query("INSERT INTO users (email, email_normalized, email_verified_at) VALUES ($1, $1, NOW()) RETURNING id", [email]);
          userId = created.rows[0].id;
        }
        await client.query("INSERT INTO auth_identities (user_id, provider, provider_subject) VALUES ($1, 'google', $2) ON CONFLICT (provider, provider_subject) DO NOTHING", [userId, payload.sub]);
      }
      await client.query('COMMIT');
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
    await createSession(userId, req, res);
    const profile = await pool.query('SELECT profile_completed_at FROM teacher_profiles WHERE user_id = $1', [userId]);
    return res.json({ authenticated: true, profileCompleted: Boolean(profile.rows[0]?.profile_completed_at) });
  } catch (error) {
    console.error('[AUTH] google:', error);
    return res.status(401).json({ error: 'No se pudo validar tu cuenta de Google.' });
  }
});

router.post('/profile', async (req, res) => {
  try {
    const user = await getCurrentUser(req);
    if (!user) return res.status(401).json({ error: 'Inicia sesión para completar tu perfil.' });
    const body = req.body || {};
    const nombres = String(body.nombres || '').trim();
    const apellidos = String(body.apellidos || '').trim();
    const niveles = Array.isArray(body.nivelEducativo) ? body.nivelEducativo.filter((x: unknown) => ['Inicial','Primaria','Secundaria'].includes(String(x))) : [];
    if (!nombres || !apellidos || !niveles.length) return res.status(400).json({ error: 'Completa nombres, apellidos y al menos un nivel educativo.' });
    await pool.query(
      `INSERT INTO teacher_profiles
       (user_id, nombres, apellidos, telefono, region, provincia, distrito, institucion_educativa, codigo_modular, nivel_educativo, areas_curriculares, profile_completed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
       ON CONFLICT (user_id) DO UPDATE SET nombres=EXCLUDED.nombres, apellidos=EXCLUDED.apellidos,
       telefono=EXCLUDED.telefono, region=EXCLUDED.region, provincia=EXCLUDED.provincia,
       distrito=EXCLUDED.distrito, institucion_educativa=EXCLUDED.institucion_educativa,
       codigo_modular=EXCLUDED.codigo_modular, nivel_educativo=EXCLUDED.nivel_educativo,
       areas_curriculares=EXCLUDED.areas_curriculares, profile_completed_at=NOW(), updated_at=NOW()`,
      [user.id, nombres, apellidos, body.telefono || null, body.region || null, body.provincia || null, body.distrito || null, body.institucionEducativa || null, body.codigoModular || null, niveles, Array.isArray(body.areasCurriculares) ? body.areasCurriculares : []]
    );
    return res.json({ ok: true, profileCompleted: true });
  } catch (error) {
    console.error('[AUTH] profile:', error);
    return res.status(500).json({ error: 'No se pudo guardar el perfil docente.' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
    res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' });
    return res.json({ ok: true });
  } catch (error) {
    console.error('[AUTH] logout:', error);
    return res.status(500).json({ error: 'No se pudo cerrar la sesión.' });
  }
});

export default router;
