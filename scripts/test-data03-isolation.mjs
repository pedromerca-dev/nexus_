#!/usr/bin/env node
/**
 * Prueba automatizada de integración DATA-03 — Aislamiento multiusuario de NEXUS.
 *
 * No modifica código fuente, esquema de Neon ni documentos reales.
 * Nunca imprime contraseñas, correos, cookies ni tokens de sesión.
 *
 * Variables de entorno aceptadas:
 *   DATA03_BASE_URL        (opcional, por defecto http://127.0.0.1:3000)
 *
 * Opción A — Cookies de sesiones reales ya iniciadas (compatible con Google OAuth y correo):
 *   DATA03_USER_A_COOKIE   (valor de la cookie nexus_session de Usuario A)
 *   DATA03_USER_B_COOKIE   (valor de la cookie nexus_session de Usuario B)
 *
 * Opción B — Inicio de sesión real con correo + contraseña (POST /api/auth/login):
 *   DATA03_USER_A_EMAIL / DATA03_USER_A_PASSWORD
 *   DATA03_USER_B_EMAIL / DATA03_USER_B_PASSWORD
 *
 * Ejecución:
 *   node scripts/test-data03-isolation.mjs
 */

const SESSION_COOKIE_NAME = 'nexus_session';
const BASE_URL = (process.env.DATA03_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const ORIGIN = new URL(BASE_URL).origin;

/** @typedef {'APROBADO' | 'FALLIDO' | 'NO EJECUTADO'} TestStatus */
/** @typedef {{ test: string; user: string; httpCode: string; expected: string; actual: string; status: TestStatus }} TestResult */

/** @type {TestResult[]} */
const results = [];

function record(test, user, httpCode, expected, actual, status) {
  results.push({ test, user, httpCode: String(httpCode), expected, actual, status });
}

function extractSessionCookie(headers) {
  const rawList =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : (headers.get('set-cookie') ? [headers.get('set-cookie')] : []);

  for (const raw of rawList) {
    const firstPart = raw.split(';', 1)[0]?.trim() || '';
    if (firstPart.startsWith(`${SESSION_COOKIE_NAME}=`)) {
      const value = firstPart.slice(SESSION_COOKIE_NAME.length + 1).trim();
      if (value) return value;
    }
  }
  return null;
}

function buildHeaders(cookieValue, isMutating = false) {
  const headers = {
    Accept: 'application/json',
  };
  if (cookieValue) {
    headers.Cookie = `${SESSION_COOKIE_NAME}=${cookieValue}`;
  }
  if (isMutating) {
    headers.Origin = ORIGIN;
    headers['X-Requested-With'] = 'XMLHttpRequest';
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

async function apiRequest(method, path, cookieValue, body) {
  const isMutating = method !== 'GET' && method !== 'HEAD';
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: buildHeaders(cookieValue, isMutating),
    body: isMutating && body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, headers: res.headers, data };
}

function normalizeCookieValue(raw) {
  if (!raw) return '';
  const trimmed = raw.trim();
  const prefix = `${SESSION_COOKIE_NAME}=`;
  return trimmed.startsWith(prefix) ? trimmed.slice(prefix.length).trim() : trimmed;
}

async function resolveSession(label, cookieEnv, emailEnv, passwordEnv) {
  const directCookie = normalizeCookieValue(process.env[cookieEnv]);
  if (directCookie) {
    return { cookie: directCookie, method: 'cookie' };
  }

  const email = (process.env[emailEnv] || '').trim();
  const password = process.env[passwordEnv] || '';
  if (email && password) {
    const loginRes = await apiRequest('POST', '/api/auth/login', '', { email, password });
    if (loginRes.status !== 200) {
      return {
        cookie: '',
        error: `${label}: login falló con HTTP ${loginRes.status} (${loginRes.data?.code || 'sin código'})`,
      };
    }
    const cookie = extractSessionCookie(loginRes.headers);
    if (!cookie) {
      return { cookie: '', error: `${label}: el servidor no devolvió cookie ${SESSION_COOKIE_NAME}` };
    }
    return { cookie, method: 'login' };
  }

  return { cookie: '', missing: true };
}

function printMarkdownTable() {
  console.log('\n| Prueba ejecutada | Usuario utilizado | Código HTTP | Resultado esperado | Resultado real | Estado |');
  console.log('|---|---|---:|---|---|---|');
  for (const row of results) {
    console.log(
      `| ${row.test} | ${row.user} | ${row.httpCode} | ${row.expected} | ${row.actual} | ${row.status} |`
    );
  }
  console.log('');
}

function fillUnexecuted(reason) {
  const pending = [
    ['Autenticación y verificación de sesiones distintas (GET /api/auth/me)', 'Usuario A y B', '200 en ambos, user.id distintos'],
    ['Lectura de documentos y workspace propios', 'Usuario A', '200 con al menos 1 documento'],
    ['Verificación de documentos propios de B', 'Usuario B', '200 (0 documentos o sin colisión de ID)'],
    ['GET /api/documents/<DOC_A_UUID>', 'Usuario B', '404 Documento no encontrado'],
    ['GET /api/documents/<DOC_A_CLIENT_ID>', 'Usuario B', '404 Documento no encontrado'],
    ['GET /api/workspaces/<WS_A_UUID>', 'Usuario B', '404 Espacio de trabajo no encontrado'],
    ['GET /api/documents?workspaceId=<WS_A_UUID>', 'Usuario B', '200 con documents: []'],
    ['PUT /api/documents/<DOC_A_UUID>', 'Usuario B', '404 Documento no encontrado'],
    ['PUT /api/documents/<DOC_A_CLIENT_ID>', 'Usuario B', '404 Documento no encontrado'],
    ['DELETE /api/documents/<DOC_A_UUID>', 'Usuario B', '404 Documento no encontrado'],
    ['DELETE /api/documents/<DOC_A_CLIENT_ID>', 'Usuario B', '404 Documento no encontrado'],
    ['Verificación de integridad del documento original', 'Usuario A', '200 con mismo title, contentHash y updatedAt'],
  ];
  for (const [test, user, expected] of pending) {
    record(test, user, '-', expected, reason, 'NO EJECUTADO');
  }
}

async function main() {
  console.log(`[DATA-03] Objetivo: ${BASE_URL}`);

  const sessionA = await resolveSession(
    'Usuario A',
    'DATA03_USER_A_COOKIE',
    'DATA03_USER_A_EMAIL',
    'DATA03_USER_A_PASSWORD'
  );
  const sessionB = await resolveSession(
    'Usuario B',
    'DATA03_USER_B_COOKIE',
    'DATA03_USER_B_EMAIL',
    'DATA03_USER_B_PASSWORD'
  );

  if (sessionA.error || sessionB.error) {
    const errMsg = [sessionA.error, sessionB.error].filter(Boolean).join(' | ');
    fillUnexecuted(`No se pudieron autenticar sesiones reales (${errMsg})`);
    printMarkdownTable();
    process.exit(1);
  }

  if (sessionA.missing || sessionB.missing) {
    fillUnexecuted(
      'Faltan variables de entorno de sesión o credenciales reales (DATA03_USER_A_* y DATA03_USER_B_*)'
    );
    printMarkdownTable();
    console.error(
      '[DATA-03] Pruebas NO ejecutadas. Define DATA03_USER_A_COOKIE + DATA03_USER_B_COOKIE (o EMAIL/PASSWORD) y vuelve a ejecutar.'
    );
    process.exit(2);
  }

  // 1. Verificar sesiones distintas
  const meA = await apiRequest('GET', '/api/auth/me', sessionA.cookie);
  const meB = await apiRequest('GET', '/api/auth/me', sessionB.cookie);
  const userAId = meA.data?.user?.id || null;
  const userBId = meB.data?.user?.id || null;

  if (
    meA.status !== 200 ||
    meB.status !== 200 ||
    !meA.data?.authenticated ||
    !meB.data?.authenticated ||
    !userAId ||
    !userBId ||
    userAId === userBId
  ) {
    record(
      'Autenticación y verificación de sesiones distintas (GET /api/auth/me)',
      'Usuario A y B',
      `A:${meA.status} / B:${meB.status}`,
      '200 en ambos, user.id distintos',
      userAId && userAId === userBId
        ? 'Ambas sesiones pertenecen al mismo usuario'
        : 'Una o ambas sesiones no están activas',
      'FALLIDO'
    );
    printMarkdownTable();
    process.exit(1);
  }

  record(
    'Autenticación y verificación de sesiones distintas (GET /api/auth/me)',
    'Usuario A y B',
    `A:${meA.status} / B:${meB.status}`,
    '200 en ambos, user.id distintos',
    'Dos sesiones activas e independientes confirmadas',
    'APROBADO'
  );

  // 2. Obtener documentos y workspace de Usuario A
  const docsARes = await apiRequest('GET', '/api/documents', sessionA.cookie);
  const wsARes = await apiRequest('GET', '/api/workspaces', sessionA.cookie);
  const docsA = Array.isArray(docsARes.data?.documents) ? docsARes.data.documents : [];
  const workspacesA = Array.isArray(wsARes.data?.workspaces) ? wsARes.data.workspaces : [];

  if (docsARes.status !== 200 || docsA.length === 0) {
    record(
      'Lectura de documentos y workspace propios',
      'Usuario A',
      docsARes.status,
      '200 con al menos 1 documento',
      `Documentos encontrados: ${docsA.length}`,
      'NO EJECUTADO'
    );
    printMarkdownTable();
    process.exit(1);
  }

  const targetDoc = docsA[0];
  const docAUuid = targetDoc.id;
  const docAClientId = targetDoc.clientDocumentId;
  const wsAUuid = targetDoc.workspaceId || workspacesA[0]?.id || null;
  const originalSnapshot = {
    title: targetDoc.title,
    contentHash: targetDoc.contentHash,
    updatedAt: targetDoc.updatedAt,
    workspaceId: targetDoc.workspaceId,
  };

  record(
    'Lectura de documentos y workspace propios',
    'Usuario A',
    docsARes.status,
    '200 con al menos 1 documento',
    `Documento objetivo seleccionado (${docsA.length} doc(s), workspace=${wsAUuid ? 'presente' : 'nulo'})`,
    'APROBADO'
  );

  // 3. Verificar documentos de Usuario B para evitar cualquier colisión accidental por clientDocumentId
  const docsBRes = await apiRequest('GET', '/api/documents', sessionB.cookie);
  const docsB = Array.isArray(docsBRes.data?.documents) ? docsBRes.data.documents : [];
  const bSharesClientDocId = docsB.some((d) => d.clientDocumentId === docAClientId);

  record(
    'Verificación de documentos propios de B',
    'Usuario B',
    docsBRes.status,
    '200 (sin colisión de clientDocumentId)',
    `Documentos de B: ${docsB.length}${bSharesClientDocId ? ' (colisión detectada: se omitirán PUT/DELETE por clientDocumentId)' : ''}`,
    docsBRes.status === 200 ? 'APROBADO' : 'FALLIDO'
  );

  // 4. GET documento de A por UUID
  const getByUuid = await apiRequest(
    'GET',
    `/api/documents/${encodeURIComponent(docAUuid)}`,
    sessionB.cookie
  );
  record(
    'GET /api/documents/<DOC_A_UUID>',
    'Usuario B',
    getByUuid.status,
    '404 Documento no encontrado',
    getByUuid.status === 404 ? 'Acceso rechazado (404)' : `Respuesta inesperada: ${getByUuid.status}`,
    getByUuid.status === 404 ? 'APROBADO' : 'FALLIDO'
  );

  // 5. GET documento de A por clientDocumentId
  const getByClientId = await apiRequest(
    'GET',
    `/api/documents/${encodeURIComponent(docAClientId)}`,
    sessionB.cookie
  );
  const clientIdGetOk = bSharesClientDocId
    ? getByClientId.data?.document?.id !== docAUuid
    : getByClientId.status === 404;
  record(
    'GET /api/documents/<DOC_A_CLIENT_ID>',
    'Usuario B',
    getByClientId.status,
    bSharesClientDocId ? 'No devolver el UUID de A' : '404 Documento no encontrado',
    clientIdGetOk
      ? bSharesClientDocId
        ? 'Solo devolvió el documento propio de B'
        : 'Acceso rechazado (404)'
      : 'Se filtró el documento de A',
    clientIdGetOk ? 'APROBADO' : 'FALLIDO'
  );

  // 6. GET workspace de A
  if (wsAUuid) {
    const getWs = await apiRequest(
      'GET',
      `/api/workspaces/${encodeURIComponent(wsAUuid)}`,
      sessionB.cookie
    );
    record(
      'GET /api/workspaces/<WS_A_UUID>',
      'Usuario B',
      getWs.status,
      '404 Espacio de trabajo no encontrado',
      getWs.status === 404 ? 'Acceso rechazado (404)' : `Respuesta inesperada: ${getWs.status}`,
      getWs.status === 404 ? 'APROBADO' : 'FALLIDO'
    );

    // 7. GET /api/documents?workspaceId=<WS_A_UUID>
    const listByWs = await apiRequest(
      'GET',
      `/api/documents?workspaceId=${encodeURIComponent(wsAUuid)}`,
      sessionB.cookie
    );
    const leaked = Array.isArray(listByWs.data?.documents) ? listByWs.data.documents.length : -1;
    const listWsOk = listByWs.status === 200 && leaked === 0;
    record(
      'GET /api/documents?workspaceId=<WS_A_UUID>',
      'Usuario B',
      listByWs.status,
      '200 con documents: []',
      listWsOk ? '0 documentos expuestos' : `Documentos devueltos: ${leaked}`,
      listWsOk ? 'APROBADO' : 'FALLIDO'
    );
  } else {
    record(
      'GET /api/workspaces/<WS_A_UUID>',
      'Usuario B',
      '-',
      '404 Espacio de trabajo no encontrado',
      'El documento de A no tiene workspaceId asignado',
      'NO EJECUTADO'
    );
    record(
      'GET /api/documents?workspaceId=<WS_A_UUID>',
      'Usuario B',
      '-',
      '200 con documents: []',
      'El documento de A no tiene workspaceId asignado',
      'NO EJECUTADO'
    );
  }

  // 8. Intento de edición (PUT) por UUID (seguro: UUID es único globalmente)
  const putByUuid = await apiRequest(
    'PUT',
    `/api/documents/${encodeURIComponent(docAUuid)}`,
    sessionB.cookie,
    { title: 'DATA03_INTENTO_EDICION_NO_AUTORIZADO' }
  );
  record(
    'PUT /api/documents/<DOC_A_UUID>',
    'Usuario B',
    putByUuid.status,
    '404 Documento no encontrado',
    putByUuid.status === 404 ? 'Edición rechazada (404)' : `Respuesta inesperada: ${putByUuid.status}`,
    putByUuid.status === 404 ? 'APROBADO' : 'FALLIDO'
  );

  // 9. Intento de edición (PUT) por clientDocumentId (solo si B no posee ese mismo ID)
  if (!bSharesClientDocId) {
    const putByClient = await apiRequest(
      'PUT',
      `/api/documents/${encodeURIComponent(docAClientId)}`,
      sessionB.cookie,
      { title: 'DATA03_INTENTO_EDICION_CLIENT_ID' }
    );
    record(
      'PUT /api/documents/<DOC_A_CLIENT_ID>',
      'Usuario B',
      putByClient.status,
      '404 Documento no encontrado',
      putByClient.status === 404
        ? 'Edición rechazada (404)'
        : `Respuesta inesperada: ${putByClient.status}`,
      putByClient.status === 404 ? 'APROBADO' : 'FALLIDO'
    );
  } else {
    record(
      'PUT /api/documents/<DOC_A_CLIENT_ID>',
      'Usuario B',
      '-',
      '404 Documento no encontrado',
      'Omitido por seguridad: Usuario B posee un documento con el mismo clientDocumentId',
      'NO EJECUTADO'
    );
  }

  // 10. Intento de eliminación (DELETE) por UUID
  const delByUuid = await apiRequest(
    'DELETE',
    `/api/documents/${encodeURIComponent(docAUuid)}`,
    sessionB.cookie
  );
  record(
    'DELETE /api/documents/<DOC_A_UUID>',
    'Usuario B',
    delByUuid.status,
    '404 Documento no encontrado',
    delByUuid.status === 404
      ? 'Eliminación rechazada (404)'
      : `Respuesta inesperada: ${delByUuid.status}`,
    delByUuid.status === 404 ? 'APROBADO' : 'FALLIDO'
  );

  // 11. Intento de eliminación (DELETE) por clientDocumentId (solo si B no posee ese mismo ID)
  if (!bSharesClientDocId) {
    const delByClient = await apiRequest(
      'DELETE',
      `/api/documents/${encodeURIComponent(docAClientId)}`,
      sessionB.cookie
    );
    record(
      'DELETE /api/documents/<DOC_A_CLIENT_ID>',
      'Usuario B',
      delByClient.status,
      '404 Documento no encontrado',
      delByClient.status === 404
        ? 'Eliminación rechazada (404)'
        : `Respuesta inesperada: ${delByClient.status}`,
      delByClient.status === 404 ? 'APROBADO' : 'FALLIDO'
    );
  } else {
    record(
      'DELETE /api/documents/<DOC_A_CLIENT_ID>',
      'Usuario B',
      '-',
      '404 Documento no encontrado',
      'Omitido por seguridad: Usuario B posee un documento con el mismo clientDocumentId',
      'NO EJECUTADO'
    );
  }

  // 12. Verificar con Usuario A que el documento permanece intacto
  const verifyA = await apiRequest(
    'GET',
    `/api/documents/${encodeURIComponent(docAUuid)}`,
    sessionA.cookie
  );
  const after = verifyA.data?.document;
  const intact =
    verifyA.status === 200 &&
    after &&
    after.title === originalSnapshot.title &&
    after.contentHash === originalSnapshot.contentHash &&
    after.updatedAt === originalSnapshot.updatedAt &&
    after.workspaceId === originalSnapshot.workspaceId;

  record(
    'Verificación de integridad del documento original',
    'Usuario A',
    verifyA.status,
    '200 con mismo title, contentHash y updatedAt',
    intact
      ? 'Documento intacto sin cambios'
      : 'Discrepancia detectada respecto al snapshot inicial',
    intact ? 'APROBADO' : 'FALLIDO'
  );

  printMarkdownTable();

  const failed = results.some((r) => r.status === 'FALLIDO');
  if (failed) {
    console.error('[DATA-03] Se detectó al menos una prueba FALLIDA.');
    process.exit(1);
  }
  console.log('[DATA-03] Suite finalizada sin fallos.');
}

main().catch((err) => {
  console.error('[DATA-03] Error inesperado al ejecutar las pruebas:', err?.message || err);
  process.exit(1);
});
