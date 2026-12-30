import { Router, type Request, type Response, type NextFunction } from 'express';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  pool,
  SESSION_COOKIE,
  ensureDatabaseConfigured,
  hashToken,
  readCookie,
  validateOrigin,
  handleAuthError,
  getSafeDbErrorCode,
  createUserRateLimiter,
} from './auth.ts';

const router = Router();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALID_DOC_TYPES = new Set(['PCA', 'UNIDAD', 'SESION', 'PLANIFICACION_CONTEXTO']);
const MAX_ID_LENGTH = 160;
const MAX_TITLE_LENGTH = 300;
const MAX_LEVEL_LENGTH = 40;
const MAX_SYNC_BATCH = 50;

// Limitadores en memoria por user.id (para múltiples instancias, respaldar con almacén compartido).
const workspaceMutationLimiter = createUserRateLimiter({
  name: 'workspace_mutation',
  windowMs: 60 * 1000,
  max: 40,
  message: 'Se alcanzó el límite temporal de guardado del espacio de trabajo. Intenta en un momento.',
});
const documentMutationLimiter = createUserRateLimiter({
  name: 'document_mutation',
  windowMs: 60 * 1000,
  max: 60,
  message: 'Se alcanzó el límite temporal de cambios en documentos. Intenta en un momento.',
});
const documentSyncLimiter = createUserRateLimiter({
  name: 'document_sync',
  windowMs: 60 * 1000,
  max: 20,
  message: 'Demasiadas sincronizaciones seguidas. Espera unos segundos e intenta nuevamente.',
});

export interface AuthenticatedSessionInfo {
  id: string;
  email: string;
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedSessionInfo;
}

interface DbWorkspaceRow {
  id: string;
  client_workspace_id: string;
  state: Record<string, unknown>;
  created_at: Date | string;
  updated_at: Date | string;
}

interface DbDocumentRow {
  id: string;
  workspace_id: string | null;
  parent_document_id: string | null;
  client_document_id: string;
  project_id: string | null;
  document_type: string;
  educational_level: string;
  title: string;
  content: Record<string, unknown>;
  created_at: Date | string;
  updated_at: Date | string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readOptionalBoolean(
  body: Record<string, unknown>,
  key: string
): { valid: true; value: boolean } | { valid: false } {
  if (!Object.prototype.hasOwnProperty.call(body, key)) {
    return { valid: true, value: false };
  }
  return typeof body[key] === 'boolean'
    ? { valid: true, value: body[key] as boolean }
    : { valid: false };
}

function isValidClientId(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_ID_LENGTH) return false;
  return /^[\w.:-]+$/.test(trimmed);
}

const UUID_SHAPE_REGEX = /^[0-9a-z]{8}-[0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{4}-[0-9a-z]{12}$/i;
const EDUCATIONAL_LEVEL_MAP = new Map<string, 'Inicial' | 'Primaria' | 'Secundaria'>([
  ['inicial', 'Inicial'],
  ['educacion inicial', 'Inicial'],
  ['educación inicial', 'Inicial'],
  ['primaria', 'Primaria'],
  ['educacion primaria', 'Primaria'],
  ['educación primaria', 'Primaria'],
  ['secundaria', 'Secundaria'],
  ['educacion secundaria', 'Secundaria'],
  ['educación secundaria', 'Secundaria'],
]);
const MAX_NULL_SCAN_DEPTH = 32;

function isMalformedUuidCandidate(value: string): boolean {
  return UUID_SHAPE_REGEX.test(value) && !UUID_REGEX.test(value);
}

function containsNullByte(value: unknown, depth = 0, seen = new WeakSet<object>()): boolean {
  if (depth > MAX_NULL_SCAN_DEPTH || value === null || value === undefined) return false;
  if (typeof value === 'string') {
    return value.includes('\0');
  }
  if (typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      if (containsNullByte(item, depth + 1, seen)) return true;
    }
    return false;
  }
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (key.includes('\0') || containsNullByte(entry, depth + 1, seen)) return true;
  }
  return false;
}

function rejectNullBytes(req: Request, res: Response, next: NextFunction) {
  let decodedPath = req.path;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    return res.status(400).json({ error: 'La ruta solicitada no es válida.' });
  }
  if (
    decodedPath.includes('\0') ||
    containsNullByte(req.params) ||
    containsNullByte(req.query) ||
    containsNullByte(req.body)
  ) {
    return res.status(400).json({ error: 'Los datos enviados contienen caracteres no válidos.' });
  }
  next();
}

function normalizeEducationalLevel(value: unknown): 'Inicial' | 'Primaria' | 'Secundaria' | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed || trimmed.length > MAX_LEVEL_LENGTH) return null;
  return EDUCATIONAL_LEVEL_MAP.get(trimmed.toLowerCase()) ?? null;
}

function normalizeDocumentType(
  value: unknown
): 'PCA' | 'UNIDAD' | 'SESION' | 'PLANIFICACION_CONTEXTO' | null {
  if (typeof value !== 'string') return null;
  const upper = value.trim().toUpperCase();
  if (!VALID_DOC_TYPES.has(upper)) return null;
  return upper as 'PCA' | 'UNIDAD' | 'SESION' | 'PLANIFICACION_CONTEXTO';
}

function cleanTitle(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (!trimmed) return fallback;
  return trimmed.slice(0, MAX_TITLE_LENGTH);
}

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function canonicalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const next = record[key];
      if (next !== undefined) {
        sorted[key] = canonicalizeValue(next);
      }
    }
    return sorted;
  }
  return value;
}

function computeContentHash(content: Record<string, unknown>): string {
  const normalized = JSON.stringify(canonicalizeValue(content));
  return createHash('sha256').update(normalized).digest('hex');
}

function sameTimestamp(a: Date | string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const da = a instanceof Date ? a.getTime() : Date.parse(a);
  const db = Date.parse(b);
  if (Number.isNaN(da) || Number.isNaN(db)) return false;
  return da === db;
}

function serializeWorkspace(row: DbWorkspaceRow) {
  return {
    id: row.id,
    clientWorkspaceId: row.client_workspace_id,
    state: row.state,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function serializeDocument(row: DbDocumentRow) {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    parentDocumentId: row.parent_document_id ?? null,
    clientDocumentId: row.client_document_id,
    projectId: row.project_id,
    documentType: row.document_type,
    educationalLevel: row.educational_level,
    title: row.title,
    content: row.content,
    contentHash: isPlainObject(row.content) ? computeContentHash(row.content) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function serializeDocumentMeta(row: DbDocumentRow) {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    parentDocumentId: row.parent_document_id ?? null,
    clientDocumentId: row.client_document_id,
    projectId: row.project_id,
    documentType: row.document_type,
    educationalLevel: row.educational_level,
    title: row.title,
    contentHash: isPlainObject(row.content) ? computeContentHash(row.content) : null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

/**
 * Resolves the authenticated user strictly from the server-side session cookie.
 * Never depends on teacher_profiles and never reads user_id from request payloads.
 */
export async function resolveSessionUser(req: Request): Promise<AuthenticatedSessionInfo | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;

  ensureDatabaseConfigured();
  const tokenHash = hashToken(token);

  const result = await pool.query<{ id: string; email: string }>(
    `SELECT u.id, u.email
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.expires_at > NOW()
        AND u.status = 'active'
      LIMIT 1`,
    [tokenHash]
  );

  if (!result.rowCount) return null;

  // Touch last_seen_at without blocking on non-critical failure.
  pool.query('UPDATE sessions SET last_seen_at = NOW() WHERE token_hash = $1', [tokenHash]).catch(() => {
    // Ignore touch failures to keep primary reads/writes resilient.
  });

  return result.rows[0];
}

export async function requireAuthenticatedSession(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const user = await resolveSessionUser(req);
    if (!user) {
      res.status(401).json({
        error: 'Tu sesión no está activa. Inicia sesión nuevamente para continuar.',
        code: 'UNAUTHENTICATED',
      });
      return;
    }
    req.authUser = user;
    next();
  } catch (error) {
    handleAuthError('SESSION_GUARD', error, res, 'No se pudo verificar tu sesión en este momento.');
  }
}

async function resolveOwnedWorkspaceId(
  client: PoolClient,
  userId: string,
  options: {
    workspaceId?: unknown;
    clientWorkspaceId?: unknown;
    createIfMissing?: boolean;
  }
): Promise<{ id: string | null; clientWorkspaceId: string | null; invalid: boolean; notFound: boolean }> {
  if (
    options.workspaceId !== undefined &&
    options.workspaceId !== null &&
    typeof options.workspaceId !== 'string'
  ) {
    return { id: null, clientWorkspaceId: null, invalid: true, notFound: false };
  }
  if (
    options.clientWorkspaceId !== undefined &&
    options.clientWorkspaceId !== null &&
    typeof options.clientWorkspaceId !== 'string'
  ) {
    return { id: null, clientWorkspaceId: null, invalid: true, notFound: false };
  }

  const rawUuid = typeof options.workspaceId === 'string' ? options.workspaceId.trim() : '';
  const rawClientId = typeof options.clientWorkspaceId === 'string' ? options.clientWorkspaceId.trim() : '';

  if (rawUuid) {
    if (!UUID_REGEX.test(rawUuid)) {
      return { id: null, clientWorkspaceId: null, invalid: true, notFound: false };
    }
    const found = await client.query<{ id: string; client_workspace_id: string }>(
      `SELECT id, client_workspace_id
         FROM workspaces
        WHERE id = $1 AND user_id = $2
        LIMIT 1`,
      [rawUuid, userId]
    );
    if (!found.rowCount) {
      return { id: null, clientWorkspaceId: null, invalid: false, notFound: true };
    }
    return {
      id: found.rows[0].id,
      clientWorkspaceId: found.rows[0].client_workspace_id,
      invalid: false,
      notFound: false,
    };
  }

  if (rawClientId) {
    if (!isValidClientId(rawClientId) || isMalformedUuidCandidate(rawClientId)) {
      return { id: null, clientWorkspaceId: null, invalid: true, notFound: false };
    }
    const found = await client.query<{ id: string; client_workspace_id: string }>(
      `SELECT id, client_workspace_id
         FROM workspaces
        WHERE client_workspace_id = $1 AND user_id = $2
        LIMIT 1`,
      [rawClientId, userId]
    );
    if (found.rowCount) {
      return {
        id: found.rows[0].id,
        clientWorkspaceId: found.rows[0].client_workspace_id,
        invalid: false,
        notFound: false,
      };
    }
    if (options.createIfMissing) {
      const created = await client.query<{ id: string; client_workspace_id: string }>(
        `INSERT INTO workspaces (user_id, client_workspace_id, state)
         VALUES ($1, $2, '{}'::jsonb)
         ON CONFLICT (user_id, client_workspace_id)
         DO UPDATE SET updated_at = workspaces.updated_at
         RETURNING id, client_workspace_id`,
        [userId, rawClientId]
      );
      return {
        id: created.rows[0].id,
        clientWorkspaceId: created.rows[0].client_workspace_id,
        invalid: false,
        notFound: false,
      };
    }
    return { id: null, clientWorkspaceId: null, invalid: false, notFound: true };
  }

  return { id: null, clientWorkspaceId: null, invalid: false, notFound: false };
}

function handlePersistenceError(flow: string, error: unknown, res: Response, fallbackMessage: string) {
  const code = getSafeDbErrorCode(error);
  if (code === '22P02') {
    return res.status(400).json({ error: 'Identificador o formato de datos no válido.' });
  }
  return handleAuthError(flow, error, res, fallbackMessage);
}

// =============================================================================
// WORKSPACES
// =============================================================================

/**
 * GET /api/workspace
 * Loads the authenticated user's most recently updated workspace plus all its documents.
 * Also includes any documents owned by the user that have no workspace_id assigned so
 * nothing belonging to the user is orphaned.
 */
router.get('/workspace', requireAuthenticatedSession, async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;
    const wsResult = await pool.query<DbWorkspaceRow>(
      `SELECT id, client_workspace_id, state, created_at, updated_at
         FROM workspaces
        WHERE user_id = $1
        ORDER BY updated_at DESC
        LIMIT 1`,
      [userId]
    );

    if (!wsResult.rowCount) {
      const orphanDocs = await pool.query<DbDocumentRow>(
        `SELECT id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                educational_level, title, content, created_at, updated_at
           FROM documents
          WHERE user_id = $1
          ORDER BY updated_at DESC`,
        [userId]
      );
      return res.json({
        workspace: null,
        documents: orphanDocs.rows.map(serializeDocument),
      });
    }

    const workspace = wsResult.rows[0];
    const docsResult = await pool.query<DbDocumentRow>(
      `SELECT id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
              educational_level, title, content, created_at, updated_at
         FROM documents
        WHERE user_id = $1
          AND (workspace_id = $2 OR workspace_id IS NULL)
        ORDER BY updated_at DESC`,
      [userId, workspace.id]
    );

    return res.json({
      workspace: serializeWorkspace(workspace),
      documents: docsResult.rows.map(serializeDocument),
    });
  } catch (error) {
    return handlePersistenceError('WORKSPACE_GET_DEFAULT', error, res, 'No se pudo cargar tu espacio de trabajo.');
  }
});

/**
 * GET /api/workspaces
 * Lists workspaces owned by the authenticated user using server-side pagination.
 * Query params: page (default 1), limit (default 10, max 50).
 */
router.get('/workspaces', requireAuthenticatedSession, async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;
    const rawPage = req.query.page === undefined ? '1' : String(req.query.page);
    const rawLimit = req.query.limit === undefined ? '10' : String(req.query.limit);
    if (!/^\\d+$/.test(rawPage) || !/^\\d+$/.test(rawLimit)) {
      return res.status(400).json({ error: 'Los parámetros page y limit deben ser números enteros positivos.' });
    }

    const page = Number(rawPage);
    const limit = Number(rawLimit);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
      return res.status(400).json({ error: 'La paginación solicitada no es válida. Usa page >= 1 y limit entre 1 y 50.' });
    }

    const offset = (page - 1) * limit;
    if (!Number.isSafeInteger(offset)) {
      return res.status(400).json({ error: 'La página solicitada está fuera del rango permitido.' });
    }

    const [countResult, result] = await Promise.all([
      pool.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
           FROM workspaces
          WHERE user_id = $1`,
        [userId]
      ),
      pool.query<DbWorkspaceRow>(
        `SELECT id, client_workspace_id, state, created_at, updated_at
           FROM workspaces
          WHERE user_id = $1
          ORDER BY updated_at DESC, id DESC
          LIMIT $2 OFFSET $3`,
        [userId, limit, offset]
      ),
    ]);

    const total = Number(countResult.rows[0]?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return res.json({
      workspaces: result.rows.map(serializeWorkspace),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    return handlePersistenceError('WORKSPACES_LIST', error, res, 'No se pudieron listar tus espacios de trabajo.');
  }
});

/**
 * GET /api/workspaces/:clientWorkspaceId
 * Retrieves a single workspace and all documents belonging to it for the authenticated user.
 */
router.get('/workspaces/:clientWorkspaceId', rejectNullBytes, requireAuthenticatedSession, async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;
    const key = String(req.params.clientWorkspaceId || '').trim();
    if (!isValidClientId(key) || isMalformedUuidCandidate(key)) {
      return res.status(400).json({ error: 'Identificador de espacio de trabajo no válido.' });
    }

    const wsResult = await pool.query<DbWorkspaceRow>(
      `SELECT id, client_workspace_id, state, created_at, updated_at
         FROM workspaces
        WHERE user_id = $1
          AND (client_workspace_id = $2 OR ($3::boolean AND id = $4::uuid))
        LIMIT 1`,
      [userId, key, UUID_REGEX.test(key), UUID_REGEX.test(key) ? key : '00000000-0000-0000-0000-000000000000']
    );

    if (!wsResult.rowCount) {
      return res.status(404).json({ error: 'Espacio de trabajo no encontrado.' });
    }

    const workspace = wsResult.rows[0];
    const docsResult = await pool.query<DbDocumentRow>(
      `SELECT id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
              educational_level, title, content, created_at, updated_at
         FROM documents
        WHERE user_id = $1 AND workspace_id = $2
        ORDER BY updated_at DESC`,
      [userId, workspace.id]
    );

    return res.json({
      workspace: serializeWorkspace(workspace),
      documents: docsResult.rows.map(serializeDocument),
    });
  } catch (error) {
    return handlePersistenceError('WORKSPACE_GET_ONE', error, res, 'No se pudo obtener el espacio de trabajo.');
  }
});

/**
 * PUT /api/workspaces/:clientWorkspaceId
 * Idempotently creates or updates the authenticated user's workspace state.
 */
router.put(
  '/workspaces/:clientWorkspaceId',
  validateOrigin(true),
  rejectNullBytes,
  requireAuthenticatedSession,
  workspaceMutationLimiter,
  async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const clientWorkspaceId = String(req.params.clientWorkspaceId || '').trim();
      if (!isValidClientId(clientWorkspaceId) || isMalformedUuidCandidate(clientWorkspaceId)) {
        return res.status(400).json({ error: 'Identificador de espacio de trabajo no válido.' });
      }

      const body = isPlainObject(req.body) ? req.body : null;
      const state = body && isPlainObject(body.state) ? body.state : null;
      if (!state) {
        return res.status(400).json({ error: 'El estado del espacio de trabajo debe ser un objeto JSON válido.' });
      }

      const expectedUpdatedAt =
        body && typeof body.expectedUpdatedAt === 'string' ? body.expectedUpdatedAt.trim() : null;
      if (body && body.expectedUpdatedAt !== undefined && expectedUpdatedAt === null) {
        return res.status(400).json({ error: 'La versión esperada del espacio de trabajo no es válida.' });
      }
      const forceOverwriteResult = body ? readOptionalBoolean(body, 'forceOverwrite') : { valid: true as const, value: false };
      if (!forceOverwriteResult.valid) {
        return res.status(400).json({ error: 'forceOverwrite debe ser un valor booleano.' });
      }
      const forceOverwrite = forceOverwriteResult.value;

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        if (expectedUpdatedAt && !forceOverwrite) {
          const existing = await client.query<DbWorkspaceRow>(
            `SELECT id, client_workspace_id, state, created_at, updated_at
               FROM workspaces
              WHERE user_id = $1 AND client_workspace_id = $2
              FOR UPDATE`,
            [userId, clientWorkspaceId]
          );
          if (existing.rowCount && !sameTimestamp(existing.rows[0].updated_at, expectedUpdatedAt)) {
            await client.query('ROLLBACK');
            return res.status(409).json({
              error: 'El espacio de trabajo fue actualizado en otro dispositivo.',
              code: 'WORKSPACE_CONFLICT',
              workspace: serializeWorkspace(existing.rows[0]),
            });
          }
        }

        const upserted = await client.query<DbWorkspaceRow>(
          `INSERT INTO workspaces (user_id, client_workspace_id, state, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW())
           ON CONFLICT (user_id, client_workspace_id)
           DO UPDATE SET state = EXCLUDED.state,
                         updated_at = NOW()
           RETURNING id, client_workspace_id, state, created_at, updated_at`,
          [userId, clientWorkspaceId, JSON.stringify(state)]
        );

        await client.query('COMMIT');
        return res.status(200).json({
          workspace: serializeWorkspace(upserted.rows[0]),
        });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    } catch (error) {
      return handlePersistenceError('WORKSPACE_UPSERT', error, res, 'No se pudo guardar tu espacio de trabajo.');
    }
  }
);

// =============================================================================
// DOCUMENTS
// =============================================================================

/**
 * GET /api/documents
 * Lists documents owned by the authenticated user with searchable filters and pagination.
 * Supported query params: q, type, educationalLevel, projectId, workspaceId,
 * createdFrom, createdTo, updatedFrom, updatedTo, page, limit, sortBy, sortOrder.
 */
router.get('/documents', rejectNullBytes, requireAuthenticatedSession, async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;
    const conditions: string[] = ['d.user_id = $1'];
    const params: unknown[] = [userId];

    const addParam = (value: unknown) => {
      params.push(value);
      return `$${params.length}`;
    };

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length > 120) {
      return res.status(400).json({ error: 'La búsqueda no puede superar los 120 caracteres.' });
    }
    if (q) {
      const placeholder = addParam(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
      conditions.push(`(d.title ILIKE ${placeholder} ESCAPE E'\\\\' OR d.content::text ILIKE ${placeholder} ESCAPE E'\\\\')`);
    }

    if (typeof req.query.type === 'string' && req.query.type.trim()) {
      const normalizedType = normalizeDocumentType(req.query.type);
      if (!normalizedType) {
        return res.status(400).json({ error: 'Tipo de documento no válido. Usa PCA, UNIDAD, SESION o PLANIFICACION_CONTEXTO.' });
      }
      conditions.push(`d.document_type = ${addParam(normalizedType)}`);
    }

    if (typeof req.query.educationalLevel === 'string' && req.query.educationalLevel.trim()) {
      const normalizedLevel = normalizeEducationalLevel(req.query.educationalLevel);
      if (!normalizedLevel) {
        return res.status(400).json({ error: 'Nivel educativo no válido. Usa Inicial, Primaria o Secundaria.' });
      }
      conditions.push(`d.educational_level = ${addParam(normalizedLevel)}`);
    }

    if (typeof req.query.projectId === 'string' && req.query.projectId.trim()) {
      const projectId = req.query.projectId.trim();
      if (!isValidClientId(projectId) || isMalformedUuidCandidate(projectId)) {
        return res.status(400).json({ error: 'Identificador de proyecto no válido.' });
      }
      conditions.push(`d.project_id = ${addParam(projectId)}`);
    }

    if (typeof req.query.workspaceId === 'string' && req.query.workspaceId.trim()) {
      const wsKey = req.query.workspaceId.trim();
      if (UUID_REGEX.test(wsKey)) {
        const placeholder = addParam(wsKey);
        conditions.push(`d.workspace_id IN (SELECT id FROM workspaces WHERE user_id = $1 AND id = ${placeholder}::uuid)`);
      } else if (isValidClientId(wsKey) && !isMalformedUuidCandidate(wsKey)) {
        const placeholder = addParam(wsKey);
        conditions.push(`d.workspace_id IN (SELECT id FROM workspaces WHERE user_id = $1 AND client_workspace_id = ${placeholder})`);
      } else {
        return res.status(400).json({ error: 'Identificador de espacio de trabajo no válido.' });
      }
    }

    const parseDateFilter = (key: string): string | null => {
      const raw = req.query[key];
      if (raw === undefined || raw === '') return null;
      if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00.000Z`)) || new Date(`${raw}T00:00:00.000Z`).toISOString().slice(0, 10) !== raw) {
        throw new Error(`La fecha ${key} no es válida. Usa el formato YYYY-MM-DD.`);
      }
      return raw;
    };

    let createdFrom: string | null;
    let createdTo: string | null;
    let updatedFrom: string | null;
    let updatedTo: string | null;
    try {
      createdFrom = parseDateFilter('createdFrom');
      createdTo = parseDateFilter('createdTo');
      updatedFrom = parseDateFilter('updatedFrom');
      updatedTo = parseDateFilter('updatedTo');
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Rango de fechas no válido.' });
    }

    if (createdFrom && createdTo && createdFrom > createdTo) {
      return res.status(400).json({ error: 'createdFrom no puede ser posterior a createdTo.' });
    }
    if (updatedFrom && updatedTo && updatedFrom > updatedTo) {
      return res.status(400).json({ error: 'updatedFrom no puede ser posterior a updatedTo.' });
    }
    if (createdFrom) conditions.push(`d.created_at >= ${addParam(createdFrom)}::date`);
    if (createdTo) conditions.push(`d.created_at < (${addParam(createdTo)}::date + INTERVAL '1 day')`);
    if (updatedFrom) conditions.push(`d.updated_at >= ${addParam(updatedFrom)}::date`);
    if (updatedTo) conditions.push(`d.updated_at < (${addParam(updatedTo)}::date + INTERVAL '1 day')`);

    const pageRaw = req.query.page === undefined ? '1' : String(req.query.page);
    const limitRaw = req.query.limit === undefined ? '20' : String(req.query.limit);
    const page = Number(pageRaw);
    const limit = Number(limitRaw);
    if (!/^\d+$/.test(pageRaw) || !Number.isSafeInteger(page) || page < 1 || page > 1000000) {
      return res.status(400).json({ error: 'El parámetro page debe ser un entero positivo.' });
    }
    if (!/^\d+$/.test(limitRaw) || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ error: 'El parámetro limit debe estar entre 1 y 100.' });
    }

    const sortByRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'updatedAt';
    const sortColumns: Record<string, string> = {
      updatedAt: 'd.updated_at',
      createdAt: 'd.created_at',
      title: 'd.title',
      type: 'd.document_type',
    };
    const sortColumn = sortColumns[sortByRaw];
    if (!sortColumn) return res.status(400).json({ error: 'sortBy no válido. Usa updatedAt, createdAt, title o type.' });
    const sortOrderRaw = typeof req.query.sortOrder === 'string' ? req.query.sortOrder.toLowerCase() : 'desc';
    if (sortOrderRaw !== 'asc' && sortOrderRaw !== 'desc') {
      return res.status(400).json({ error: 'sortOrder debe ser asc o desc.' });
    }
    const sortOrder = sortOrderRaw.toUpperCase();

    const whereSql = conditions.join(' AND ');
    const countResult = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM documents d WHERE ${whereSql}`,
      params
    );
    const total = Number(countResult.rows[0]?.total || 0);
    const offset = (page - 1) * limit;
    const listParams = [...params, limit, offset];
    const result = await pool.query<DbDocumentRow>(
      `SELECT d.id, d.workspace_id, d.parent_document_id, d.client_document_id, d.project_id,
              d.document_type, d.educational_level, d.title, d.content,
              d.created_at, d.updated_at
         FROM documents d
        WHERE ${whereSql}
        ORDER BY ${sortColumn} ${sortOrder}, d.id ASC
        LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    return res.json({
      documents: result.rows.map(serializeDocument),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNextPage: offset + result.rows.length < total,
        hasPreviousPage: page > 1,
      },
      filters: {
        q: q || null,
        type: typeof req.query.type === 'string' ? req.query.type : null,
        educationalLevel: typeof req.query.educationalLevel === 'string' ? req.query.educationalLevel : null,
        projectId: typeof req.query.projectId === 'string' ? req.query.projectId : null,
        workspaceId: typeof req.query.workspaceId === 'string' ? req.query.workspaceId : null,
        createdFrom,
        createdTo,
        updatedFrom,
        updatedTo,
        sortBy: sortByRaw,
        sortOrder: sortOrderRaw,
      },
    });
  } catch (error) {
    return handlePersistenceError('DOCUMENTS_LIST', error, res, 'No se pudieron obtener tus documentos.');
  }
});

/**
 * POST /api/documents/sync
 * Transactional batch sync for idempotent migration and multi-document project saves.
 * Never silently overwrites newer remote documents when content differs.
 */
router.post(
  '/documents/sync',
  validateOrigin(true),
  rejectNullBytes,
  requireAuthenticatedSession,
  documentSyncLimiter,
  async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const body = isPlainObject(req.body) ? req.body : null;
      if (!body) {
        return res.status(400).json({ error: 'Solicitud de sincronización no válida.' });
      }

      if (!Array.isArray(body.documents)) {
        return res.status(400).json({ error: 'documents debe ser una lista de documentos.' });
      }
      const rawDocs = body.documents;
      if (rawDocs.length > MAX_SYNC_BATCH) {
        return res.status(400).json({
          error: `Se permite sincronizar un máximo de ${MAX_SYNC_BATCH} documentos por lote.`,
        });
      }

      const clientWorkspaceId =
        typeof body.clientWorkspaceId === 'string' && body.clientWorkspaceId.trim()
          ? body.clientWorkspaceId.trim()
          : null;
      if (clientWorkspaceId && !isValidClientId(clientWorkspaceId)) {
        return res.status(400).json({ error: 'Identificador de espacio de trabajo no válido.' });
      }

      const workspaceState = body.workspaceState !== undefined
        ? (isPlainObject(body.workspaceState) ? body.workspaceState : null)
        : undefined;
      if (body.workspaceState !== undefined && !workspaceState) {
        return res.status(400).json({ error: 'El estado del espacio de trabajo no es válido.' });
      }

      const conflictStrategy = body.conflictStrategy === undefined ? 'reject' : body.conflictStrategy;
      if (!['reject', 'overwrite', 'keep_remote'].includes(String(conflictStrategy))) {
        return res.status(400).json({ error: 'Estrategia de conflicto no válida.' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        let workspaceRow: DbWorkspaceRow | null = null;
        if (clientWorkspaceId) {
          // Resolve/create the workspace without replacing its state yet. The state
          // is written only after document conflicts have been checked, so a rejected
          // batch cannot leave workspace.state newer than its documents.
          const insertedWorkspace = await client.query<DbWorkspaceRow>(
            `INSERT INTO workspaces (user_id, client_workspace_id, state)
             VALUES ($1, $2, '{}'::jsonb)
             ON CONFLICT (user_id, client_workspace_id) DO NOTHING
             RETURNING id, client_workspace_id, state, created_at, updated_at`,
            [userId, clientWorkspaceId]
          );
          if (insertedWorkspace.rowCount) {
            workspaceRow = insertedWorkspace.rows[0];
          } else {
            const existingWorkspace = await client.query<DbWorkspaceRow>(
              `SELECT id, client_workspace_id, state, created_at, updated_at
                 FROM workspaces
                WHERE user_id = $1 AND client_workspace_id = $2
                FOR UPDATE`,
              [userId, clientWorkspaceId]
            );
            workspaceRow = existingWorkspace.rows[0] || null;
          }
        }

        const results: Array<{
          clientDocumentId: string;
          status: 'created' | 'updated' | 'unchanged' | 'conflict' | 'skipped_conflict' | 'invalid';
          document?: ReturnType<typeof serializeDocumentMeta>;
          remote?: ReturnType<typeof serializeDocument>;
          error?: string;
        }> = [];

        for (const rawDoc of rawDocs) {
          if (!isPlainObject(rawDoc)) {
            results.push({ clientDocumentId: 'unknown', status: 'invalid', error: 'Documento no válido.' });
            continue;
          }

          const clientDocumentId = typeof rawDoc.clientDocumentId === 'string' ? rawDoc.clientDocumentId.trim() : '';
          const documentType = normalizeDocumentType(rawDoc.documentType);
          const educationalLevel = normalizeEducationalLevel(rawDoc.educationalLevel);
          const content = isPlainObject(rawDoc.content) ? rawDoc.content : null;
          const projectId =
            typeof rawDoc.projectId === 'string' && rawDoc.projectId.trim()
              ? rawDoc.projectId.trim()
              : null;
          const expectedUpdatedAt =
            typeof rawDoc.expectedUpdatedAt === 'string' && rawDoc.expectedUpdatedAt.trim()
              ? rawDoc.expectedUpdatedAt.trim()
              : null;

          if (
            !isValidClientId(clientDocumentId) ||
            !documentType ||
            !educationalLevel ||
            !content ||
            (projectId && !isValidClientId(projectId))
          ) {
            results.push({
              clientDocumentId: clientDocumentId || 'unknown',
              status: 'invalid',
              error: 'Faltan campos obligatorios o tienen formato inválido.',
            });
            continue;
          }

          const title = cleanTitle(rawDoc.title, documentType);
          const incomingHash = computeContentHash(content);

          const existingRes = await client.query<DbDocumentRow>(
            `SELECT id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                    educational_level, title, content, created_at, updated_at
               FROM documents
              WHERE user_id = $1 AND client_document_id = $2
              FOR UPDATE`,
            [userId, clientDocumentId]
          );

          if (!existingRes.rowCount) {
            const inserted = await client.query<DbDocumentRow>(
              `INSERT INTO documents (
                 user_id, workspace_id, client_document_id, project_id,
                 document_type, educational_level, title, content, updated_at
               ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())
               RETURNING id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                         educational_level, title, content, created_at, updated_at`,
              [
                userId,
                workspaceRow ? workspaceRow.id : null,
                clientDocumentId,
                projectId,
                documentType,
                educationalLevel,
                title,
                JSON.stringify(content),
              ]
            );
            results.push({
              clientDocumentId,
              status: 'created',
              document: serializeDocumentMeta(inserted.rows[0]),
            });
            continue;
          }

          const existing = existingRes.rows[0];
          const existingHash = isPlainObject(existing.content) ? computeContentHash(existing.content) : '';
          if (existingHash === incomingHash && existing.title === title && existing.educational_level === educationalLevel) {
            results.push({
              clientDocumentId,
              status: 'unchanged',
              document: serializeDocumentMeta(existing),
            });
            continue;
          }

          const matchesExpected = expectedUpdatedAt ? sameTimestamp(existing.updated_at, expectedUpdatedAt) : false;

          if (conflictStrategy === 'overwrite' || matchesExpected) {
            const updated = await client.query<DbDocumentRow>(
              `UPDATE documents
                  SET workspace_id = COALESCE($3, workspace_id),
                      project_id = $4,
                      document_type = $5,
                      educational_level = $6,
                      title = $7,
                      content = $8::jsonb,
                      updated_at = NOW()
                WHERE id = $1 AND user_id = $2
                RETURNING id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                          educational_level, title, content, created_at, updated_at`,
              [
                existing.id,
                userId,
                workspaceRow ? workspaceRow.id : null,
                projectId,
                documentType,
                educationalLevel,
                title,
                JSON.stringify(content),
              ]
            );
            results.push({
              clientDocumentId,
              status: 'updated',
              document: serializeDocumentMeta(updated.rows[0]),
            });
            continue;
          }

          if (conflictStrategy === 'keep_remote') {
            results.push({
              clientDocumentId,
              status: 'skipped_conflict',
              remote: serializeDocument(existing),
            });
            continue;
          }

          results.push({
            clientDocumentId,
            status: 'conflict',
            remote: serializeDocument(existing),
          });
        }

        const hasConflicts = results.some((item) => item.status === 'conflict');
        if (hasConflicts && conflictStrategy === 'reject') {
          // Roll back both document changes and any newly-created workspace.
          // The response still includes the remote versions needed by the client.
          await client.query('ROLLBACK');
          return res.status(200).json({
            workspace: workspaceRow ? serializeWorkspace(workspaceRow) : null,
            results,
            hasConflicts: true,
          });
        }

        if (workspaceRow && workspaceState) {
          const updatedWorkspace = await client.query<DbWorkspaceRow>(
            `UPDATE workspaces
                SET state = $3::jsonb,
                    updated_at = NOW()
              WHERE id = $1 AND user_id = $2
              RETURNING id, client_workspace_id, state, created_at, updated_at`,
            [workspaceRow.id, userId, JSON.stringify(workspaceState)]
          );
          workspaceRow = updatedWorkspace.rows[0] || workspaceRow;
        }

        await client.query('COMMIT');
        return res.status(200).json({
          workspace: workspaceRow ? serializeWorkspace(workspaceRow) : null,
          results,
          hasConflicts,
        });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    } catch (error) {
      return handlePersistenceError('DOCUMENTS_SYNC', error, res, 'No se pudieron sincronizar los documentos.');
    }
  }
);

/**
 * POST /api/documents
 * Creates or idempotently upserts a single document owned by the authenticated user.
 */
router.post(
  '/documents',
  validateOrigin(true),
  rejectNullBytes,
  requireAuthenticatedSession,
  documentMutationLimiter,
  async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const body = isPlainObject(req.body) ? req.body : null;
      if (!body) {
        return res.status(400).json({ error: 'Datos del documento no válidos.' });
      }

      const clientDocumentId = typeof body.clientDocumentId === 'string' ? body.clientDocumentId.trim() : '';
      const documentType = normalizeDocumentType(body.documentType);
      const educationalLevel = normalizeEducationalLevel(body.educationalLevel);
      const content = isPlainObject(body.content) ? body.content : null;
      const projectId =
        typeof body.projectId === 'string' && body.projectId.trim() ? body.projectId.trim() : null;
      const expectedUpdatedAt =
        typeof body.expectedUpdatedAt === 'string' && body.expectedUpdatedAt.trim()
          ? body.expectedUpdatedAt.trim()
          : null;
      if (body.expectedUpdatedAt !== undefined && expectedUpdatedAt === null) {
        return res.status(400).json({ error: 'La versión esperada del documento no es válida.' });
      }
      const forceOverwriteResult = readOptionalBoolean(body, 'forceOverwrite');
      if (!forceOverwriteResult.valid) {
        return res.status(400).json({ error: 'forceOverwrite debe ser un valor booleano.' });
      }
      const forceOverwrite = forceOverwriteResult.value;

      if (!isValidClientId(clientDocumentId)) {
        return res.status(400).json({ error: 'Identificador del documento no válido.' });
      }
      if (!documentType) {
        return res.status(400).json({ error: 'Tipo de documento no válido. Usa PCA, UNIDAD o SESION.' });
      }
      if (!educationalLevel) {
        return res.status(400).json({ error: 'Nivel educativo requerido.' });
      }
      if (!content) {
        return res.status(400).json({ error: 'El contenido del documento debe ser un objeto JSON válido.' });
      }
      if (projectId && (!isValidClientId(projectId) || isMalformedUuidCandidate(projectId))) {
        return res.status(400).json({ error: 'Identificador de proyecto no válido.' });
      }

      const title = cleanTitle(body.title, documentType);
      const incomingHash = computeContentHash(content);

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        const workspaceRef = await resolveOwnedWorkspaceId(client, userId, {
          workspaceId: body.workspaceId,
          clientWorkspaceId: body.clientWorkspaceId,
          createIfMissing: Boolean(body.createWorkspaceIfMissing),
        });

        if (workspaceRef.invalid) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Identificador de espacio de trabajo no válido.' });
        }
        if (workspaceRef.notFound) {
          await client.query('ROLLBACK');
          return res.status(404).json({ error: 'Espacio de trabajo no encontrado.' });
        }

        const existingRes = await client.query<DbDocumentRow>(
          `SELECT id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                  educational_level, title, content, created_at, updated_at
             FROM documents
            WHERE user_id = $1 AND client_document_id = $2
            FOR UPDATE`,
          [userId, clientDocumentId]
        );

        if (!existingRes.rowCount) {
          const inserted = await client.query<DbDocumentRow>(
            `INSERT INTO documents (
               user_id, workspace_id, client_document_id, project_id,
               document_type, educational_level, title, content, updated_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())
             RETURNING id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                       educational_level, title, content, created_at, updated_at`,
            [
              userId,
              workspaceRef.id,
              clientDocumentId,
              projectId,
              documentType,
              educationalLevel,
              title,
              JSON.stringify(content),
            ]
          );
          await client.query('COMMIT');
          return res.status(201).json({
            status: 'created',
            document: serializeDocument(inserted.rows[0]),
          });
        }

        const existing = existingRes.rows[0];
        const existingHash = isPlainObject(existing.content) ? computeContentHash(existing.content) : '';
        if (
          existingHash === incomingHash &&
          existing.title === title &&
          existing.educational_level === educationalLevel &&
          existing.project_id === projectId
        ) {
          await client.query('COMMIT');
          return res.status(200).json({
            status: 'unchanged',
            document: serializeDocument(existing),
          });
        }

        if (!forceOverwrite && expectedUpdatedAt && !sameTimestamp(existing.updated_at, expectedUpdatedAt)) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            error: 'Este documento tiene una versión más reciente guardada en tu cuenta.',
            code: 'DOCUMENT_CONFLICT',
            document: serializeDocument(existing),
          });
        }

        const updated = await client.query<DbDocumentRow>(
          `UPDATE documents
              SET workspace_id = COALESCE($3, workspace_id),
                  project_id = $4,
                  document_type = $5,
                  educational_level = $6,
                  title = $7,
                  content = $8::jsonb,
                  updated_at = NOW()
            WHERE id = $1 AND user_id = $2
            RETURNING id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                      educational_level, title, content, created_at, updated_at`,
          [
            existing.id,
            userId,
            workspaceRef.id,
            projectId,
            documentType,
            educationalLevel,
            title,
            JSON.stringify(content),
          ]
        );

        await client.query('COMMIT');
        return res.status(200).json({
          status: 'updated',
          document: serializeDocument(updated.rows[0]),
        });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    } catch (error) {
      return handlePersistenceError('DOCUMENT_CREATE', error, res, 'No se pudo guardar el documento.');
    }
  }
);

/**
 * DELETE /api/documents/by-project/:projectId
 * Deletes every document belonging to a project owned by the authenticated user.
 */
router.delete(
  '/documents/by-project/:projectId',
  validateOrigin(true),
  rejectNullBytes,
  requireAuthenticatedSession,
  documentMutationLimiter,
  async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const projectId = String(req.params.projectId || '').trim();
      if (!isValidClientId(projectId) || isMalformedUuidCandidate(projectId)) {
        return res.status(400).json({ error: 'Identificador de proyecto no válido.' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const deleted = await client.query<{ id: string; client_document_id: string }>(
          `DELETE FROM documents
            WHERE user_id = $1 AND project_id = $2
            RETURNING id, client_document_id`,
          [userId, projectId]
        );
        await client.query('COMMIT');
        return res.status(200).json({
          ok: true,
          deletedCount: deleted.rowCount || 0,
          deletedClientDocumentIds: deleted.rows.map((row) => row.client_document_id),
        });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    } catch (error) {
      return handlePersistenceError('DOCUMENT_DELETE_PROJECT', error, res, 'No se pudieron eliminar los documentos del proyecto.');
    }
  }
);

/**
 * GET /api/documents/history
 * Historial global paginado mediante una sola consulta SQL.
 */
router.get(
  '/documents/history',
  rejectNullBytes,
  requireAuthenticatedSession,
  async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const pageRaw = req.query.page === undefined ? '1' : String(req.query.page);
      const limitRaw = req.query.limit === undefined ? '20' : String(req.query.limit);
      const page = Number(pageRaw);
      const limit = Number(limitRaw);
      if (!/^\d+$/.test(pageRaw) || !Number.isSafeInteger(page) || page < 1 || page > 1000000) {
        return res.status(400).json({ error: 'El parámetro page debe ser un entero positivo.' });
      }
      if (!/^\d+$/.test(limitRaw) || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        return res.status(400).json({ error: 'El parámetro limit debe estar entre 1 y 100.' });
      }
      const conditions = ['h.user_id = $1'];
      const params: unknown[] = [userId];
      const add = (value: unknown) => { params.push(value); return `$${params.length}`; };
      const action = typeof req.query.action === 'string' ? req.query.action : 'all';
      if (action !== 'all' && action !== 'created' && action !== 'updated') return res.status(400).json({ error: 'Filtro de actividad no válido.' });
      if (action !== 'all') conditions.push(`h.event_type = ${add(action)}`);
      const type = typeof req.query.type === 'string' ? req.query.type : 'all';
      if (type !== 'all') {
        if (!VALID_DOC_TYPES.has(type)) return res.status(400).json({ error: 'Tipo de documento no válido.' });
        conditions.push(`d.document_type = ${add(type)}`);
      }
      const level = typeof req.query.educationalLevel === 'string' ? req.query.educationalLevel : 'all';
      if (level !== 'all') {
        if (!['Inicial', 'Primaria', 'Secundaria'].includes(level)) return res.status(400).json({ error: 'Nivel educativo no válido.' });
        conditions.push(`d.educational_level = ${add(level)}`);
      }
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (q.length > 120) {
        return res.status(400).json({ error: 'La búsqueda no puede superar los 120 caracteres.' });
      }
      if (q) {
        const term = add(`%${q}%`);
        conditions.push(`(d.title ILIKE ${term} OR d.client_document_id ILIKE ${term} OR COALESCE(h.summary, '') ILIKE ${term})`);
      }
      const whereSql = conditions.join(' AND ');
      const count = await pool.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM document_history h JOIN documents d ON d.id = h.document_id AND d.user_id = h.user_id WHERE ${whereSql}`,
        params
      );
      const total = Number(count.rows[0]?.total || 0);
      const offset = (page - 1) * limit;
      const listParams = [...params, limit, offset];
      const result = await pool.query<{
        id: string; event_type: 'created' | 'updated'; summary: string; changed_fields: string[];
        created_at: Date | string; client_document_id: string; title: string; document_type: string; educational_level: string;
      }>(
        `SELECT h.id, h.event_type, h.summary, h.changed_fields, h.created_at,
                d.client_document_id, d.title, d.document_type, d.educational_level
           FROM document_history h
           JOIN documents d ON d.id = h.document_id AND d.user_id = h.user_id
          WHERE ${whereSql}
          ORDER BY h.created_at DESC, h.id DESC
          LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
        listParams
      );
      return res.json({
        activities: result.rows.map((row) => ({
          id: row.id, action: row.event_type, summary: row.summary || '', changedFields: row.changed_fields || [],
          createdAt: toIsoString(row.created_at), documentId: row.client_document_id, title: row.title,
          documentType: row.document_type, educationalLevel: row.educational_level,
        })),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit), hasNextPage: offset + result.rows.length < total, hasPreviousPage: page > 1 },
      });
    } catch (error) {
      return handlePersistenceError('DOCUMENT_HISTORY_GLOBAL', error, res, 'No se pudo consultar el historial.');
    }
  }
);

/**
 * GET /api/documents/:idOrClientId/history
 * Returns a compact, read-only activity history for one owned document.
 * No endpoint is provided to restore historical content.
 */
router.get(
  '/documents/:idOrClientId/history',
  rejectNullBytes,
  requireAuthenticatedSession,
  async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const key = String(req.params.idOrClientId || '').trim();
      if (!isValidClientId(key) || isMalformedUuidCandidate(key)) {
        return res.status(400).json({ error: 'Identificador de documento no válido.' });
      }

      const isUuid = UUID_REGEX.test(key);
      const documentResult = await pool.query<{ id: string }>(
        `SELECT id
           FROM documents
          WHERE user_id = $1
            AND (client_document_id = $2 OR ($3::boolean AND id = $4::uuid))
          LIMIT 1`,
        [userId, key, isUuid, isUuid ? key : '00000000-0000-0000-0000-000000000000']
      );
      if (!documentResult.rowCount) {
        return res.status(404).json({ error: 'Documento no encontrado.' });
      }

      const history = await pool.query<{
        id: string;
        event_type: 'created' | 'updated';
        summary: string;
        changed_fields: string[];
        created_at: Date | string;
      }>(
        `SELECT id, event_type, summary, changed_fields, created_at
           FROM document_history
          WHERE document_id = $1 AND user_id = $2
          ORDER BY created_at DESC, id DESC
          LIMIT 100`,
        [documentResult.rows[0].id, userId]
      );

      return res.json({
        history: history.rows.map((row) => ({
          id: row.id,
          action: row.event_type,
          summary: row.summary,
          changedFields: row.changed_fields || [],
          createdAt: toIsoString(row.created_at),
        })),
      });
    } catch (error) {
      return handlePersistenceError('DOCUMENT_HISTORY', error, res, 'No se pudo consultar el historial del documento.');
    }
  }
);

/**
 * GET /api/documents/:idOrClientId
 * Retrieves a single document owned by the authenticated user.
 */
router.get('/documents/:idOrClientId', rejectNullBytes, requireAuthenticatedSession, async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;
    const key = String(req.params.idOrClientId || '').trim();
    if (!isValidClientId(key) || isMalformedUuidCandidate(key)) {
      return res.status(400).json({ error: 'Identificador de documento no válido.' });
    }

    const isUuid = UUID_REGEX.test(key);
    const result = await pool.query<DbDocumentRow>(
      `SELECT id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
              educational_level, title, content, created_at, updated_at
         FROM documents
        WHERE user_id = $1
          AND (client_document_id = $2 OR ($3::boolean AND id = $4::uuid))
        LIMIT 1`,
      [userId, key, isUuid, isUuid ? key : '00000000-0000-0000-0000-000000000000']
    );

    if (!result.rowCount) {
      return res.status(404).json({ error: 'Documento no encontrado.' });
    }

    return res.json({ document: serializeDocument(result.rows[0]) });
  } catch (error) {
    return handlePersistenceError('DOCUMENT_GET_ONE', error, res, 'No se pudo obtener el documento.');
  }
});

/**
 * PUT /api/documents/:idOrClientId
 * Updates a document owned by the authenticated user.
 */
router.put(
  '/documents/:idOrClientId',
  validateOrigin(true),
  rejectNullBytes,
  requireAuthenticatedSession,
  documentMutationLimiter,
  async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const key = String(req.params.idOrClientId || '').trim();
      if (!isValidClientId(key) || isMalformedUuidCandidate(key)) {
        return res.status(400).json({ error: 'Identificador de documento no válido.' });
      }

      const body = isPlainObject(req.body) ? req.body : null;
      if (!body) {
        return res.status(400).json({ error: 'Datos de actualización no válidos.' });
      }

      const expectedUpdatedAt =
        typeof body.expectedUpdatedAt === 'string' && body.expectedUpdatedAt.trim()
          ? body.expectedUpdatedAt.trim()
          : null;
      if (body.expectedUpdatedAt !== undefined && expectedUpdatedAt === null) {
        return res.status(400).json({ error: 'La versión esperada del documento no es válida.' });
      }
      const forceOverwriteResult = readOptionalBoolean(body, 'forceOverwrite');
      if (!forceOverwriteResult.valid) {
        return res.status(400).json({ error: 'forceOverwrite debe ser un valor booleano.' });
      }
      const forceOverwrite = forceOverwriteResult.value;

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const isUuid = UUID_REGEX.test(key);

        const existingRes = await client.query<DbDocumentRow>(
          `SELECT id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                  educational_level, title, content, created_at, updated_at
             FROM documents
            WHERE user_id = $1
              AND (client_document_id = $2 OR ($3::boolean AND id = $4::uuid))
            FOR UPDATE`,
          [userId, key, isUuid, isUuid ? key : '00000000-0000-0000-0000-000000000000']
        );

        if (!existingRes.rowCount) {
          await client.query('ROLLBACK');
          return res.status(404).json({ error: 'Documento no encontrado.' });
        }

        const existing = existingRes.rows[0];

        if (!forceOverwrite && expectedUpdatedAt && !sameTimestamp(existing.updated_at, expectedUpdatedAt)) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            error: 'Este documento tiene una versión más reciente guardada en tu cuenta.',
            code: 'DOCUMENT_CONFLICT',
            document: serializeDocument(existing),
          });
        }

        const nextType = body.documentType !== undefined
          ? normalizeDocumentType(body.documentType)
          : (existing.document_type as 'PCA' | 'UNIDAD' | 'SESION' | 'PLANIFICACION_CONTEXTO');
        if (!nextType) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Tipo de documento no válido.' });
        }

        const nextLevel = body.educationalLevel !== undefined
          ? normalizeEducationalLevel(body.educationalLevel)
          : existing.educational_level;
        if (!nextLevel) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Nivel educativo no válido.' });
        }

        const nextContent = body.content !== undefined
          ? (isPlainObject(body.content) ? body.content : null)
          : existing.content;
        if (!nextContent) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'El contenido del documento debe ser un objeto JSON válido.' });
        }

        const nextProjectId = body.projectId !== undefined
          ? (typeof body.projectId === 'string' && body.projectId.trim() ? body.projectId.trim() : null)
          : existing.project_id;
        if (nextProjectId && (!isValidClientId(nextProjectId) || isMalformedUuidCandidate(nextProjectId))) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Identificador de proyecto no válido.' });
        }

        const nextTitle = body.title !== undefined
          ? cleanTitle(body.title, existing.title)
          : existing.title;

        const updated = await client.query<DbDocumentRow>(
          `UPDATE documents
              SET project_id = $3,
                  document_type = $4,
                  educational_level = $5,
                  title = $6,
                  content = $7::jsonb,
                  updated_at = NOW()
            WHERE id = $1 AND user_id = $2
            RETURNING id, workspace_id, parent_document_id, client_document_id, project_id, document_type,
                      educational_level, title, content, created_at, updated_at`,
          [
            existing.id,
            userId,
            nextProjectId,
            nextType,
            nextLevel,
            nextTitle,
            JSON.stringify(nextContent),
          ]
        );

        await client.query('COMMIT');
        return res.status(200).json({ document: serializeDocument(updated.rows[0]) });
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    } catch (error) {
      return handlePersistenceError('DOCUMENT_UPDATE', error, res, 'No se pudo actualizar el documento.');
    }
  }
);

/**
 * DELETE /api/documents/:idOrClientId
 * Deletes a single document strictly owned by the authenticated user.
 */
router.delete(
  '/documents/:idOrClientId',
  validateOrigin(true),
  rejectNullBytes,
  requireAuthenticatedSession,
  documentMutationLimiter,
  async (req: AuthedRequest, res: Response) => {
    try {
      const userId = req.authUser!.id;
      const key = String(req.params.idOrClientId || '').trim();
      if (!isValidClientId(key) || isMalformedUuidCandidate(key)) {
        return res.status(400).json({ error: 'Identificador de documento no válido.' });
      }

      const isUuid = UUID_REGEX.test(key);
      const deleted = await pool.query<{ id: string; client_document_id: string }>(
        `DELETE FROM documents
          WHERE user_id = $1
            AND (client_document_id = $2 OR ($3::boolean AND id = $4::uuid))
          RETURNING id, client_document_id`,
        [userId, key, isUuid, isUuid ? key : '00000000-0000-0000-0000-000000000000']
      );

      if (!deleted.rowCount) {
        return res.status(404).json({ error: 'Documento no encontrado.' });
      }

      return res.status(200).json({
        ok: true,
        id: deleted.rows[0].id,
        clientDocumentId: deleted.rows[0].client_document_id,
      });
    } catch (error) {
      return handlePersistenceError('DOCUMENT_DELETE', error, res, 'No se pudo eliminar el documento.');
    }
  }
);

export default router;
