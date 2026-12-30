import type {
  DocumentoCurricularCNEB,
  NivelEducativoCNEB,
  ParametrosPlanificacionCNEB,
} from './prompts';
import type {
  ConversacionPlanificacion,
  MensajeChatCNEB,
} from '../app/planificador/components/SidebarArbolProyectos';
import {
  WORKSPACE_ID_STORAGE_KEY,
  WORKSPACE_STATE_STORAGE_PREFIX,
  PARAMETROS_INICIALES_POR_DEFECTO,
  type EstadoEspacioTrabajoCNEB,
} from './workspace-storage';

const PERSISTENCE_TIMEOUT_MS = 20000;
const MIGRATION_LEDGER_KEY = 'cneb_migration_ledger_v1';

export interface RemoteWorkspace {
  id: string;
  clientWorkspaceId: string;
  state: WorkspaceRemoteState;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RemoteDocument {
  id: string;
  workspaceId: string | null;
  parentDocumentId?: string | null;
  clientDocumentId: string;
  projectId: string | null;
  documentType: 'PCA' | 'UNIDAD' | 'SESION' | 'PLANIFICACION_CONTEXTO';
  educationalLevel: string;
  title: string;
  content: DocumentoCurricularCNEB;
  contentHash: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RemoteDocumentMeta {
  id: string;
  workspaceId: string | null;
  parentDocumentId?: string | null;
  clientDocumentId: string;
  projectId: string | null;
  documentType: 'PCA' | 'UNIDAD' | 'SESION' | 'PLANIFICACION_CONTEXTO';
  educationalLevel: string;
  title: string;
  contentHash: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}


export interface DocumentSearchParams {
  q?: string;
  type?: 'PCA' | 'UNIDAD' | 'SESION' | 'PLANIFICACION_CONTEXTO';
  educationalLevel?: 'Inicial' | 'Primaria' | 'Secundaria';
  projectId?: string;
  workspaceId?: string;
  createdFrom?: string;
  createdTo?: string;
  updatedFrom?: string;
  updatedTo?: string;
  page?: number;
  limit?: number;
  sortBy?: 'updatedAt' | 'createdAt' | 'title' | 'type';
  sortOrder?: 'asc' | 'desc';
}

export interface DocumentSearchResponse {
  documents: RemoteDocument[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  filters: Record<string, string | null>;
}

export interface RemoteMessageState {
  id: string;
  rol: 'user' | 'assistant';
  contenidoTexto: string;
  fecha: string;
  documentClientId?: string;
  parentDocumentoId?: string;
  etiquetaRama?: string;
  unidadNumero?: number;
  sesionNumero?: number;
}

export interface RemoteProjectState {
  id: string;
  tituloSidebar: string;
  fechaActualizacion: string;
  updatedAtISO?: string;
  parametrosBase: ParametrosPlanificacionCNEB;
  ultimoDocumentoId?: string;
  mensajes: RemoteMessageState[];
}

export interface WorkspaceRemoteState {
  version: 1;
  updatedAtISO: string;
  conversacionActivaId: string | null;
  documentoEnfocadoId: string | null;
  proyectosExpandidos: Record<string, boolean>;
  parametrosFormulario: ParametrosPlanificacionCNEB;
  proyectos: RemoteProjectState[];
}

export interface DocumentUpsertPayload {
  clientDocumentId: string;
  projectId: string;
  documentType: 'PCA' | 'UNIDAD' | 'SESION' | 'PLANIFICACION_CONTEXTO';
  educationalLevel: string;
  title: string;
  content: DocumentoCurricularCNEB;
  workspaceId?: string;
  clientWorkspaceId?: string;
  createWorkspaceIfMissing?: boolean;
  expectedUpdatedAt?: string | null;
  forceOverwrite?: boolean;
}

export interface SyncDocumentResult {
  clientDocumentId: string;
  status: 'created' | 'updated' | 'unchanged' | 'conflict' | 'skipped_conflict' | 'invalid';
  document?: RemoteDocumentMeta;
  remote?: RemoteDocument;
  error?: string;
}

export interface SyncBatchResponse {
  workspace: RemoteWorkspace | null;
  results: SyncDocumentResult[];
  hasConflicts: boolean;
}

export class PersistenceApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly payload?: unknown;

  constructor(message: string, status: number, code?: string, payload?: unknown) {
    super(message);
    this.name = 'PersistenceApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

async function fetchPersistence(
  url: string,
  options: RequestInit = {},
  timeoutMs = PERSISTENCE_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (method !== 'GET' && method !== 'HEAD') {
    if (!headers.has('X-Requested-With')) {
      headers.set('X-Requested-With', 'XMLHttpRequest');
    }
    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
  }

  try {
    return await fetch(url, {
      ...options,
      method,
      headers,
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new PersistenceApiError(
        'La sincronización tardó demasiado en responder. Verifica tu conexión e intenta nuevamente.',
        504,
        'TIMEOUT'
      );
    }
    throw new PersistenceApiError(
      'No se pudo conectar con el servidor para guardar tus documentos.',
      0,
      'NETWORK_ERROR'
    );
  } finally {
    window.clearTimeout(timer);
  }
}

async function parseJsonResponse<T>(res: Response, fallbackMessage: string): Promise<T> {
  const data = await res.json().catch(() => ({} as Record<string, unknown>));
  if (!res.ok) {
    const errRecord = data as { error?: string; code?: string };
    throw new PersistenceApiError(
      errRecord?.error || fallbackMessage,
      res.status,
      errRecord?.code,
      data
    );
  }
  return data as T;
}

export function normalizeLevel(level?: string | null): NivelEducativoCNEB {
  if (level === 'Inicial' || level === 'Secundaria' || level === 'Primaria') {
    return level;
  }
  const lower = String(level || '').trim().toLowerCase();
  if (lower.startsWith('ini')) return 'Inicial';
  if (lower.startsWith('sec')) return 'Secundaria';
  return 'Primaria';
}

export function buildWorkspaceRemoteState(input: {
  conversacionActivaId: string | null;
  documentoEnfocadoId: string | null;
  proyectosExpandidos: Record<string, boolean>;
  parametrosFormulario: ParametrosPlanificacionCNEB;
  historial: ConversacionPlanificacion[];
  updatedAtISO?: string;
}): WorkspaceRemoteState {
  return {
    version: 1,
    updatedAtISO: input.updatedAtISO || new Date().toISOString(),
    // No persistir estado transitorio del visor para evitar aperturas automáticas al iniciar sesión.
    conversacionActivaId: null,
    documentoEnfocadoId: null,
    proyectosExpandidos: input.proyectosExpandidos,
    parametrosFormulario: {
      ...input.parametrosFormulario,
      nivel: normalizeLevel(input.parametrosFormulario.nivel),
    },
    proyectos: input.historial.map((proyecto) => ({
      id: proyecto.id,
      tituloSidebar: proyecto.tituloSidebar,
      fechaActualizacion: proyecto.fechaActualizacion,
      parametrosBase: {
        ...proyecto.parametrosBase,
        nivel: normalizeLevel(proyecto.parametrosBase.nivel),
      },
      ultimoDocumentoId: proyecto.ultimoDocumento?.id,
      mensajes: proyecto.mensajes.map((mensaje) => ({
        id: mensaje.id,
        rol: mensaje.rol,
        contenidoTexto: mensaje.contenidoTexto,
        fecha: mensaje.fecha,
        ...(mensaje.documento?.id ? { documentClientId: mensaje.documento.id } : {}),
        ...(mensaje.parentDocumentoId ? { parentDocumentoId: mensaje.parentDocumentoId } : {}),
        ...(mensaje.etiquetaRama ? { etiquetaRama: mensaje.etiquetaRama } : {}),
        ...(typeof mensaje.unidadNumero === 'number' ? { unidadNumero: mensaje.unidadNumero } : {}),
        ...(typeof mensaje.sesionNumero === 'number' ? { sesionNumero: mensaje.sesionNumero } : {}),
      })),
    })),
  };
}

export function extractProjectDocuments(
  proyecto: ConversacionPlanificacion,
  clientWorkspaceId?: string,
  expectedUpdatedAtMap?: Record<string, string | null>
): DocumentUpsertPayload[] {
  const seen = new Set<string>();
  const docs: DocumentUpsertPayload[] = [];
  const projectLevel = normalizeLevel(proyecto.parametrosBase.nivel);

  for (const mensaje of proyecto.mensajes) {
    const doc = mensaje.documento;
    if (!doc || !doc.id || seen.has(doc.id)) continue;
    seen.add(doc.id);

    const docType =
      doc.tipoDocumento === 'PCA' ||
      doc.tipoDocumento === 'UNIDAD' ||
      doc.tipoDocumento === 'SESION' ||
      doc.tipoDocumento === 'PLANIFICACION_CONTEXTO'
        ? doc.tipoDocumento
        : 'PCA';

    const educationalLevel = normalizeLevel(
      doc.nivelEducativo || doc.datosInformativos?.nivel || projectLevel
    );

    const title = String(doc.tituloDocumento || mensaje.etiquetaRama || docType).trim().slice(0, 300);

    docs.push({
      clientDocumentId: doc.id,
      projectId: proyecto.id,
      documentType: docType,
      educationalLevel,
      title: title || docType,
      content: doc,
      ...(clientWorkspaceId ? { clientWorkspaceId, createWorkspaceIfMissing: true } : {}),
      ...(expectedUpdatedAtMap && expectedUpdatedAtMap[doc.id]
        ? { expectedUpdatedAt: expectedUpdatedAtMap[doc.id] }
        : {}),
    });
  }

  return docs;
}

export function rehydrateFromRemote(
  workspace: RemoteWorkspace | null,
  documents: RemoteDocument[]
): {
  clientWorkspaceId: string | null;
  conversacionActivaId: string | null;
  documentoEnfocadoId: string | null;
  proyectosExpandidos: Record<string, boolean>;
  parametrosFormulario: ParametrosPlanificacionCNEB;
  historial: ConversacionPlanificacion[];
  docUpdatedAtMap: Record<string, string | null>;
} {
  const docsByClientId = new Map<string, RemoteDocument>();
  const docUpdatedAtMap: Record<string, string | null> = {};

  for (const doc of documents) {
    docsByClientId.set(doc.clientDocumentId, doc);
    docUpdatedAtMap[doc.clientDocumentId] = doc.updatedAt || null;
  }

  const rawState = workspace?.state && typeof workspace.state === 'object' ? workspace.state : null;
  const proyectosRaw = Array.isArray(rawState?.proyectos) ? rawState!.proyectos : [];
  const referencedDocIds = new Set<string>();

  const historial: ConversacionPlanificacion[] = proyectosRaw.map((proyecto) => {
    const mensajes: MensajeChatCNEB[] = (Array.isArray(proyecto.mensajes) ? proyecto.mensajes : []).map(
      (msg) => {
        const remoteDoc = msg.documentClientId ? docsByClientId.get(msg.documentClientId) : undefined;
        if (remoteDoc) {
          referencedDocIds.add(remoteDoc.clientDocumentId);
        }
        const docContent = remoteDoc?.content
          ? ({
              ...remoteDoc.content,
              id: remoteDoc.clientDocumentId,
              nivelEducativo: normalizeLevel(
                remoteDoc.content.nivelEducativo || remoteDoc.educationalLevel || proyecto.parametrosBase?.nivel
              ),
              tipoDocumento:
                remoteDoc.content.tipoDocumento === 'PLANIFICACION_CONTEXTO'
                  ? 'PLANIFICACION_CONTEXTO'
                  : remoteDoc.documentType || remoteDoc.content.tipoDocumento,
            } as DocumentoCurricularCNEB)
          : undefined;

        return {
          id: msg.id,
          rol: msg.rol === 'user' ? 'user' : 'assistant',
          contenidoTexto: msg.contenidoTexto || '',
          fecha: msg.fecha || '',
          ...(docContent ? { documento: docContent } : {}),
          ...(msg.parentDocumentoId ? { parentDocumentoId: msg.parentDocumentoId } : {}),
          ...(msg.etiquetaRama ? { etiquetaRama: msg.etiquetaRama } : {}),
          ...(typeof msg.unidadNumero === 'number' ? { unidadNumero: msg.unidadNumero } : {}),
          ...(typeof msg.sesionNumero === 'number' ? { sesionNumero: msg.sesionNumero } : {}),
        };
      }
    );

    const lastDocFromMessages = [...mensajes].reverse().find((m) => m.documento)?.documento;
    const explicitLastDocRaw = proyecto.ultimoDocumentoId
      ? docsByClientId.get(proyecto.ultimoDocumentoId)
      : undefined;
    const explicitLastDoc = explicitLastDocRaw?.content
      ? ({
          ...explicitLastDocRaw.content,
          id: explicitLastDocRaw.clientDocumentId,
          nivelEducativo: normalizeLevel(
            explicitLastDocRaw.content.nivelEducativo || explicitLastDocRaw.educationalLevel || proyecto.parametrosBase?.nivel
          ),
          tipoDocumento:
            explicitLastDocRaw.content.tipoDocumento === 'PLANIFICACION_CONTEXTO'
              ? 'PLANIFICACION_CONTEXTO'
              : explicitLastDocRaw.documentType || explicitLastDocRaw.content.tipoDocumento,
        } as DocumentoCurricularCNEB)
      : undefined;

    return {
      id: proyecto.id,
      tituloSidebar: proyecto.tituloSidebar || 'Proyecto curricular',
      fechaActualizacion: proyecto.fechaActualizacion || proyecto.updatedAtISO || '',
      parametrosBase: {
        ...PARAMETROS_INICIALES_POR_DEFECTO,
        ...(proyecto.parametrosBase || {}),
        nivel: normalizeLevel(proyecto.parametrosBase?.nivel),
      },
      mensajes,
      ultimoDocumento: explicitLastDoc || lastDocFromMessages,
    };
  });

  // Include any remote documents owned by this user that are not yet referenced in workspace.state
  // (e.g., created directly via API or recovered after a partial workspace write).
  const orphansByProject = new Map<string, RemoteDocument[]>();
  for (const doc of documents) {
    if (referencedDocIds.has(doc.clientDocumentId)) continue;
    const key = doc.projectId || `proyecto_${doc.clientDocumentId}`;
    const list = orphansByProject.get(key) || [];
    list.push(doc);
    orphansByProject.set(key, list);
  }

  for (const [projectId, orphanDocs] of orphansByProject.entries()) {
    const existingProject = historial.find((p) => p.id === projectId);
    const extraMessages: MensajeChatCNEB[] = orphanDocs.map((doc) => ({
      id: `msg-recovered-${doc.clientDocumentId}`,
      rol: 'assistant',
      contenidoTexto: `Documento recuperado desde tu cuenta: ${doc.title}`,
      fecha: doc.updatedAt || '',
      documento: {
        ...doc.content,
        id: doc.clientDocumentId,
        nivelEducativo: normalizeLevel(doc.content?.nivelEducativo || doc.educationalLevel),
        tipoDocumento: doc.documentType,
      },
      etiquetaRama:
        doc.documentType === 'PLANIFICACION_CONTEXTO'
          ? 'Planificación de Contexto'
          : doc.documentType === 'PCA'
            ? 'PCA Anual'
            : doc.documentType === 'UNIDAD'
              ? `Unidad Didáctica ${doc.content?.unidadNumero || ''}`.trim()
              : `Sesión ${doc.content?.sesionNumero || ''}`.trim(),
      ...(typeof doc.content?.unidadNumero === 'number' ? { unidadNumero: doc.content.unidadNumero } : {}),
      ...(typeof doc.content?.sesionNumero === 'number' ? { sesionNumero: doc.content.sesionNumero } : {}),
    }));

    if (existingProject) {
      existingProject.mensajes.push(...extraMessages);
      existingProject.ultimoDocumento =
        extraMessages[extraMessages.length - 1]?.documento || existingProject.ultimoDocumento;
    } else {
      const firstDoc = orphanDocs[0];
      const level = normalizeLevel(firstDoc.educationalLevel);
      historial.push({
        id: projectId,
        tituloSidebar: firstDoc.title || 'Proyecto recuperado',
        fechaActualizacion: firstDoc.updatedAt || '',
        parametrosBase: {
          ...PARAMETROS_INICIALES_POR_DEFECTO,
          tipoDocumento: firstDoc.documentType,
          nivel: level,
          grado: firstDoc.content?.datosInformativos?.gradoYSeccion || PARAMETROS_INICIALES_POR_DEFECTO.grado,
          area: firstDoc.content?.datosInformativos?.areaCurricular || PARAMETROS_INICIALES_POR_DEFECTO.area,
          periodo: firstDoc.content?.datosInformativos?.periodoLectivo || PARAMETROS_INICIALES_POR_DEFECTO.periodo,
          institucion: firstDoc.content?.datosInformativos?.institucionEducativa || '',
          dre: firstDoc.content?.datosInformativos?.dre || '',
          ugel: firstDoc.content?.datosInformativos?.ugel || '',
          docente: firstDoc.content?.datosInformativos?.docenteResponsable || '',
          director: firstDoc.content?.datosInformativos?.directorIE || '',
        },
        mensajes: extraMessages,
        ultimoDocumento: extraMessages[extraMessages.length - 1]?.documento,
      });
    }
  }

  return {
    clientWorkspaceId: workspace?.clientWorkspaceId || null,
    conversacionActivaId: rawState?.conversacionActivaId || null,
    documentoEnfocadoId: rawState?.documentoEnfocadoId || null,
    proyectosExpandidos: rawState?.proyectosExpandidos || {},
    parametrosFormulario: {
      ...PARAMETROS_INICIALES_POR_DEFECTO,
      ...(rawState?.parametrosFormulario || {}),
      nivel: normalizeLevel(rawState?.parametrosFormulario?.nivel),
    },
    historial,
    docUpdatedAtMap,
  };
}

// =============================================================================
// API CALLS
// =============================================================================

export async function fetchUserWorkspaceAndDocuments(): Promise<{
  workspace: RemoteWorkspace | null;
  documents: RemoteDocument[];
}> {
  const res = await fetchPersistence('/api/workspace', { method: 'GET' });
  return parseJsonResponse(res, 'No se pudieron cargar tus planificaciones desde tu cuenta.');
}

export interface RemoteWorkspacesPage {
  workspaces: RemoteWorkspace[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export async function fetchWorkspacesPage(
  page = 1,
  limit = 10
): Promise<RemoteWorkspacesPage> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  const res = await fetchPersistence(`/api/workspaces?${params.toString()}`, { method: 'GET' });
  return parseJsonResponse(res, 'No se pudieron cargar los espacios de trabajo.');
}

export async function saveWorkspaceStateRemote(
  clientWorkspaceId: string,
  state: WorkspaceRemoteState,
  options?: { expectedUpdatedAt?: string | null; forceOverwrite?: boolean }
): Promise<{ workspace: RemoteWorkspace }> {
  const res = await fetchPersistence(`/api/workspaces/${encodeURIComponent(clientWorkspaceId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      state,
      ...(options?.expectedUpdatedAt ? { expectedUpdatedAt: options.expectedUpdatedAt } : {}),
      ...(options?.forceOverwrite ? { forceOverwrite: true } : {}),
    }),
  });
  return parseJsonResponse(res, 'No se pudo guardar el estado de tu espacio de trabajo.');
}

export async function searchDocumentsRemote(
  filters: DocumentSearchParams = {}
): Promise<DocumentSearchResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params.set(key, String(value).trim());
    }
  }
  const query = params.toString();
  const res = await fetchPersistence(`/api/documents${query ? `?${query}` : ''}`, { method: 'GET' });
  return parseJsonResponse(res, 'No se pudieron buscar tus documentos.');
}

export interface RemoteDocumentHistoryEntry {
  id: string;
  action: 'created' | 'updated';
  summary: string;
  changedFields: string[];
  createdAt: string | null;
}

export interface RemoteGlobalHistoryEntry extends RemoteDocumentHistoryEntry {
  documentId: string;
  title: string;
  documentType: string;
  educationalLevel: string;
}

export interface RemoteGlobalHistoryResponse {
  activities: RemoteGlobalHistoryEntry[];
  pagination: DocumentSearchResponse['pagination'];
}

export async function fetchGlobalDocumentHistoryRemote(filters: {
  page?: number; limit?: number; q?: string; action?: 'all' | 'created' | 'updated';
  type?: string; educationalLevel?: string;
} = {}): Promise<RemoteGlobalHistoryResponse> {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') params.set(key, String(value));
  });
  const response = await fetchPersistence(`/api/documents/history?${params.toString()}`, { method: 'GET' });
  return parseJsonResponse(response, 'No se pudo consultar el historial.');
}

/** Returns the read-only activity history for one document. */
export async function fetchDocumentHistoryRemote(
  idOrClientId: string
): Promise<{ history: RemoteDocumentHistoryEntry[] }> {
  const res = await fetchPersistence(
    `/api/documents/${encodeURIComponent(idOrClientId)}/history`,
    { method: 'GET' }
  );
  return parseJsonResponse(res, 'No se pudo consultar el historial del documento.');
}

export async function upsertDocumentRemote(
  payload: DocumentUpsertPayload
): Promise<{ status: 'created' | 'updated' | 'unchanged'; document: RemoteDocument }> {
  const res = await fetchPersistence('/api/documents', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'No se pudo guardar el documento en tu cuenta.');
}

export async function updateDocumentRemote(
  idOrClientId: string,
  payload: Partial<DocumentUpsertPayload>
): Promise<{ document: RemoteDocument }> {
  const res = await fetchPersistence(`/api/documents/${encodeURIComponent(idOrClientId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'No se pudo actualizar el documento en tu cuenta.');
}

export async function deleteProjectDocumentsRemote(
  projectId: string
): Promise<{ ok: boolean; deletedCount: number; deletedClientDocumentIds: string[] }> {
  const res = await fetchPersistence(`/api/documents/by-project/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
  return parseJsonResponse(res, 'No se pudieron eliminar los documentos del proyecto.');
}

export async function deleteDocumentRemote(
  idOrClientId: string
): Promise<{ ok: boolean; id: string; clientDocumentId: string }> {
  const res = await fetchPersistence(`/api/documents/${encodeURIComponent(idOrClientId)}`, {
    method: 'DELETE',
  });
  return parseJsonResponse(res, 'No se pudo eliminar el documento.');
}

export async function syncDocumentsBatchRemote(params: {
  clientWorkspaceId: string;
  workspaceState?: WorkspaceRemoteState;
  documents: DocumentUpsertPayload[];
  conflictStrategy?: 'reject' | 'keep_remote' | 'overwrite';
}): Promise<SyncBatchResponse> {
  const res = await fetchPersistence('/api/documents/sync', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res, 'No se pudieron sincronizar los documentos locales.');
}

// =============================================================================
// NON-DESTRUCTIVE LOCAL MIGRATION HELPERS
// =============================================================================

interface MigrationLedger {
  // Map of userId -> { projectIds: string[], dismissedLocalWorkspaceId?: string }
  users: Record<string, { importedProjectIds: string[]; dismissedAtISO?: string }>;
}

function readMigrationLedger(): MigrationLedger {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { users: {} };
  }
  try {
    const raw = window.localStorage.getItem(MIGRATION_LEDGER_KEY);
    if (!raw) return { users: {} };
    const parsed = JSON.parse(raw) as MigrationLedger;
    if (parsed && typeof parsed === 'object' && parsed.users && typeof parsed.users === 'object') {
      return parsed;
    }
  } catch {
    // Ignore malformed ledger.
  }
  return { users: {} };
}

function writeMigrationLedger(ledger: MigrationLedger) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MIGRATION_LEDGER_KEY, JSON.stringify(ledger));
  } catch {
    // Storage quota errors should never break app execution.
  }
}

export function markProjectsMigratedForUser(userId: string, projectIds: string[]) {
  if (!userId || !projectIds.length) return;
  const ledger = readMigrationLedger();
  const current = ledger.users[userId] || { importedProjectIds: [] };
  const merged = new Set([...current.importedProjectIds, ...projectIds]);
  ledger.users[userId] = {
    ...current,
    importedProjectIds: Array.from(merged),
  };
  writeMigrationLedger(ledger);
}

export function markLocalMigrationDismissedForUser(userId: string) {
  if (!userId) return;
  const ledger = readMigrationLedger();
  const current = ledger.users[userId] || { importedProjectIds: [] };
  ledger.users[userId] = {
    ...current,
    dismissedAtISO: new Date().toISOString(),
  };
  writeMigrationLedger(ledger);
}

/**
 * Inspects legacy localStorage (`cneb_workspace_id_v1` / `cneb_workspace_state_v1_*`)
 * without modifying or deleting any existing keys.
 */
export function inspectPendingLocalProjectsForUser(
  userId: string,
  remoteProjectIds: Set<string>
): {
  localWorkspaceId: string | null;
  pendingProjects: ConversacionPlanificacion[];
  totalLocalDocuments: number;
} {
  if (!userId || typeof window === 'undefined' || !window.localStorage) {
    return { localWorkspaceId: null, pendingProjects: [], totalLocalDocuments: 0 };
  }

  const ledger = readMigrationLedger();
  const userEntry = ledger.users[userId];
  if (userEntry?.dismissedAtISO) {
    return { localWorkspaceId: null, pendingProjects: [], totalLocalDocuments: 0 };
  }

  const alreadyImported = new Set(userEntry?.importedProjectIds || []);
  const localWorkspaceId = window.localStorage.getItem(WORKSPACE_ID_STORAGE_KEY);
  if (!localWorkspaceId) {
    return { localWorkspaceId: null, pendingProjects: [], totalLocalDocuments: 0 };
  }

  const rawState = window.localStorage.getItem(`${WORKSPACE_STATE_STORAGE_PREFIX}${localWorkspaceId}`);
  if (!rawState) {
    return { localWorkspaceId, pendingProjects: [], totalLocalDocuments: 0 };
  }

  try {
    const parsed = JSON.parse(rawState) as Partial<EstadoEspacioTrabajoCNEB>;
    const localHistorial = Array.isArray(parsed.historial) ? parsed.historial : [];
    const pendingProjects = localHistorial.filter((proj) => {
      if (!proj || !proj.id) return false;
      if (alreadyImported.has(proj.id)) return false;
      if (remoteProjectIds.has(proj.id)) return false;
      // Only consider projects that actually hold at least one curricular document.
      return Array.isArray(proj.mensajes) && proj.mensajes.some((m) => Boolean(m?.documento?.id));
    });

    const totalLocalDocuments = pendingProjects.reduce((acc, proj) => {
      const seen = new Set<string>();
      for (const m of proj.mensajes || []) {
        if (m?.documento?.id) seen.add(m.documento.id);
      }
      return acc + seen.size;
    }, 0);

    return {
      localWorkspaceId,
      pendingProjects,
      totalLocalDocuments,
    };
  } catch {
    return { localWorkspaceId, pendingProjects: [], totalLocalDocuments: 0 };
  }
}
