/**
 * @file server.ts
 * @description Servidor Full-Stack Express + React SPA (Vite) compatible con Google Cloud Run.
 * - Escucha explícitamente en '0.0.0.0' y process.env.PORT || 3000.
 * - Expone '/health' respondiendo res.status(200).send('OK') instantáneamente.
 * - Expone POST '/api/generar-documento' para la generación curricular CNEB con IA.
 * - Sirve la interfaz completa de la aplicación React desde 'dist/' (express.static + index.html)
 *   en '/' y cualquier ruta web, o mediante Vite en desarrollo si 'dist/' aún no existe.
 */

import 'dotenv/config';
import express from 'express';
import { randomUUID } from 'node:crypto';
import authRouter, { createUserRateLimiter, validateOrigin, pool } from './src/server/auth.ts';
import persistenceRouter, { requireAuthenticatedSession } from './src/server/persistence.ts';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Manejo defensivo de errores de proceso para evitar caídas durante el arranque en Cloud Run
process.on('uncaughtException', (err) => {
  console.error('[Server] uncaughtException manejada:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server] unhandledRejection manejada:', reason);
});

// Carga bajo demanda del módulo de rutas de IA para no retrasar el arranque del servidor HTTP
let routeModulePromise: ReturnType<typeof loadRouteModule> | null = null;

function loadRouteModule() {
  return import('./src/app/api/generar-documento/route.ts');
}

function getRouteModule() {
  if (!routeModulePromise) {
    routeModulePromise = loadRouteModule();
  }
  return routeModulePromise;
}

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');

  // Detrás del proxy inverso de Google AI Studio / Cloud Run (1 salto TLS -> HTTP).
  // Necesario para que req.secure y req.ip reflejen la conexión real sin confiar en cadenas arbitrarias.
  app.set('trust proxy', 1);

  // Cabeceras HTTP de seguridad compatibles con Google Identity Services, Google OAuth y el iframe de Google AI Studio.
  const cspScriptSrc = isProd
    ? "script-src 'self' https://accounts.google.com"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com";
  const cspDirectives = [
    "default-src 'self'",
    cspScriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://*.googleusercontent.com https://lh3.googleusercontent.com https://nexusperu.ai.studio",
    "connect-src 'self' blob: https://accounts.google.com https://oauth2.googleapis.com https://fonts.googleapis.com https://fonts.gstatic.com",
    "frame-src 'self' https://accounts.google.com",
    "worker-src 'self' blob:",
    "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.run.app https://*.googleusercontent.com https://*.usercontent.goog",
    "base-uri 'self'",
    "object-src 'none'",
  ].join('; ');

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', cspDirectives);
    const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    if (isProd && (req.secure || proto === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Observabilidad HTTP: ID de correlación propio y métricas por petición.
  // No se registran cookies, tokens, cuerpos, query strings, emails ni user_id.
  app.use((req, res, next) => {
    const requestId = randomUUID();
    const startedAt = Date.now();
    res.setHeader('X-Request-ID', requestId);

    res.on('finish', () => {
      if (!req.path.startsWith('/api/')) return;
      console.info(JSON.stringify({
        type: 'http_request',
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
        outcome: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'rejected' : 'success',
      }));
    });
    next();
  });

  // Limitadores en memoria por user.id (para múltiples instancias, respaldar con almacén compartido).
  const generateDocumentLimiter = createUserRateLimiter({
    name: 'generar_documento',
    windowMs: 10 * 60 * 1000,
    max: 20,
    message: 'Has alcanzado el límite temporal de generación curricular. Espera unos minutos antes de generar otro documento.',
  });
  const validatePcaV2Limiter = createUserRateLimiter({
    name: 'validar_pca_v2',
    windowMs: 5 * 60 * 1000,
    max: 40,
    message: 'Demasiadas validaciones en poco tiempo. Espera unos segundos e intenta nuevamente.',
  });

  app.use(express.json({ limit: '2mb' }));

  // Trazas seguras del ciclo de vida de /api/auth (sin cookies, credenciales, tokens ni datos personales).
  let authReqCounter = 0;
  app.use('/api/auth', (req, res, next) => {
    const reqId = `auth-${++authReqCounter}`;
    const startedAt = Date.now();
    const safePath = req.path || '/';
    let logged = false;
    console.info(
      `[AUTH][REQ] start id=${reqId} method=${req.method} path=${safePath} secure=${req.secure} hasCookie=${Boolean(req.headers.cookie)} hasOrigin=${Boolean(req.get('origin'))}`
    );
    const logEnd = (event: 'finish' | 'close') => {
      if (logged) return;
      logged = true;
      const durationMs = Date.now() - startedAt;
      console.info(
        `[AUTH][REQ] ${event} id=${reqId} method=${req.method} path=${safePath} status=${res.statusCode} durationMs=${durationMs} completed=${res.writableEnded}`
      );
    };
    res.on('finish', () => logEnd('finish'));
    res.on('close', () => logEnd('close'));
    next();
  });

  app.use('/api/auth', authRouter);
  app.use('/api', persistenceRouter);

  // Respuestas JSON uniformes para errores del parser y payloads excesivos.
  // Se coloca después de las rutas API para capturar errores propagados por express.json.
  app.use((error: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    const parserError = error as { type?: string; status?: number; statusCode?: number } | null;
    if (!req.path.startsWith('/api/')) {
      return next(error);
    }
    if (parserError?.type === 'entity.too.large' || parserError?.status === 413 || parserError?.statusCode === 413) {
      return res.status(413).json({
        error: 'La solicitud supera el tamaño permitido. Reduce el contenido e inténtalo nuevamente.',
        code: 'PAYLOAD_TOO_LARGE',
      });
    }
    if (parserError instanceof SyntaxError && 'body' in parserError) {
      return res.status(400).json({
        error: 'El cuerpo de la solicitud no contiene JSON válido.',
        code: 'INVALID_JSON',
      });
    }
    console.error('[API] Error no controlado', {
      method: req.method,
      path: req.path,
      status: parserError?.status || parserError?.statusCode || 500,
      type: parserError?.type || 'UNKNOWN',
    });
    return res.status(500).json({
      error: 'No se pudo completar la solicitud. Inténtalo nuevamente.',
      code: 'API_INTERNAL_ERROR',
    });
  });

  // 1. Ruta exclusiva para la prueba de salud (Health Check) en Cloud Run
  app.get('/health', (_req, res) => {
    res.status(200).send('OK');
  });

  app.get(['/healthz', '/_ah/health'], (_req, res) => {
    res.status(200).send('OK');
  });

  // Readiness: comprueba que el proceso puede obtener respuesta de PostgreSQL.
  // /health permanece como liveness para no reiniciar instancias por fallos transitorios de DB.
  app.get('/ready', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      return res.status(200).json({ status: 'ready', database: 'available' });
    } catch (error) {
      const err = error as { code?: string; name?: string } | null;
      console.error(JSON.stringify({
        type: 'readiness_check',
        status: 'not_ready',
        databaseErrorCode: err?.code || err?.name || 'UNKNOWN',
      }));
      return res.status(503).json({ status: 'not_ready', database: 'unavailable' });
    }
  });

  // 2. Validación explícita del contrato PCA V2 (protegida por sesión autenticada).
  app.post('/api/validar-pca-v2', validateOrigin(true), requireAuthenticatedSession, validatePcaV2Limiter, async (req, res) => {
    try {
      const { validatePcaV2Document } = await import('./src/lib/curriculum/services/pca-v2-validation.service.ts');
      const resultado = validatePcaV2Document(req.body);

      res.status(resultado.valid ? 200 : 422).json({
        ok: resultado.valid,
        success: resultado.valid,
        ...resultado,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error interno al validar el PCA V2.';
      console.error('[Server] Error en POST /api/validar-pca-v2:', { message });
      res.status(500).json({
        ok: false,
        success: false,
        error: 'No se pudo ejecutar la validación del PCA V2.',
      });
    }
  });

  // 3. Ruta API existente: POST /api/generar-documento (protegida por sesión autenticada; lógica curricular sin cambios).
  app.post('/api/generar-documento', validateOrigin(true), requireAuthenticatedSession, generateDocumentLimiter, async (req, res) => {
    try {
      const routeMod = await getRouteModule();
      const tipoReq = String(
        req.body && typeof req.body === 'object'
          ? (req.body as Record<string, unknown>).tipoDocumento || ''
          : ''
      )
        .trim()
        .toUpperCase();

      // Rama independiente exclusiva: Planificación de Contexto — Educación Inicial, Ciclo I (Cuna)
      if (tipoReq === 'PLANIFICACION_CONTEXTO') {
        const validacionCtx = routeMod.validarPayloadPlanificacionContexto(req.body);
        if (!validacionCtx.valido || !validacionCtx.datos) {
          res.status(400).json({
            ok: false,
            success: false,
            error: 'Datos de Planificación de Contexto incompletos o inválidos.',
            detalles: validacionCtx.errores,
          });
          return;
        }
        const planificacionContexto = await routeMod.generarPlanificacionContextoInicialCore(
          validacionCtx.datos
        );
        const verificacionCtx = routeMod.validarDocumentoPlanificacionContexto(planificacionContexto);
        if (!verificacionCtx.valido) {
          res.status(422).json({
            ok: false,
            success: false,
            code: 'CURRICULAR_VALIDATION_FAILED',
            error: 'La planificación generada no cumplió las validaciones de Educación Inicial — Ciclo I.',
            detalles: verificacionCtx.errores,
          });
          return;
        }
        const documento = routeMod.toDocumentoCurricularCompat(planificacionContexto);
        res.status(200).json({
          ok: true,
          success: true,
          documento,
          data: documento,
          planificacionContexto,
          advertencias: [...validacionCtx.advertencias, ...verificacionCtx.advertencias],
        });
        return;
      }

      // Rama independiente exclusiva: Educación Inicial — Ciclo II (Jardín: PCA, UNIDAD, SESION)
      const bodyRec = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const nivelReq = String(bodyRec.nivel || bodyRec.nivelEducativo || '').trim().toLowerCase();
      const cicloReq = String(bodyRec.ciclo || '').trim().toUpperCase().replace(/^CICLO\s*/i, '');
      if (nivelReq === 'inicial' && (cicloReq === 'II' || Boolean(bodyRec.seleccionCurricularInicial))) {
        const validacionJardin = routeMod.validarPayloadInicialJardin(req.body);
        if (!validacionJardin.valido || !validacionJardin.datos) {
          res.status(400).json({
            ok: false,
            success: false,
            error: 'Datos de planificación de Jardín (Inicial Ciclo II) incompletos o inválidos.',
            detalles: validacionJardin.errores,
            erroresCampos: validacionJardin.erroresCampos || {},
          });
          return;
        }
        const { documento, advertencias } = await routeMod.generarDocumentoInicialJardinCore(
          validacionJardin.datos
        );
        const verificacionJardin = routeMod.validarDocumentoInicialJardin(documento);
        if (!verificacionJardin.valido) {
          res.status(422).json({
            ok: false,
            success: false,
            code: 'CURRICULAR_VALIDATION_FAILED',
            error: 'El documento generado no cumplió la integridad estructural de Inicial — Ciclo II.',
            detalles: verificacionJardin.errores,
          });
          return;
        }
        res.status(200).json({
          ok: true,
          success: true,
          documento,
          data: documento,
          advertencias: Array.from(new Set([...validacionJardin.advertencias, ...advertencias])),
        });
        return;
      }

      // Rama independiente exclusiva: Educación Secundaria (Ciclos VI y VII: PCA, UNIDAD, SESION)
      if (routeMod.esSolicitudSecundaria(req.body)) {
        const validacionSecundaria = routeMod.validarPayloadSecundaria(req.body);
        if (!validacionSecundaria.valido || !validacionSecundaria.datos) {
          res.status(400).json({
            ok: false,
            success: false,
            error: 'Datos de planificación de Educación Secundaria incompletos o inválidos.',
            detalles: validacionSecundaria.errores,
            erroresCampos: validacionSecundaria.erroresCampos || {},
          });
          return;
        }
        const { documento, advertencias } = await routeMod.generarDocumentoSecundariaCore(
          validacionSecundaria.datos
        );
        const verificacionSecundaria = routeMod.validarDocumentoSecundaria(documento);
        if (!verificacionSecundaria.valido) {
          res.status(422).json({
            ok: false,
            success: false,
            code: 'CURRICULAR_VALIDATION_FAILED',
            error: 'El documento generado no cumplió la integridad estructural de Educación Secundaria.',
            detalles: verificacionSecundaria.errores,
          });
          return;
        }
        res.status(200).json({
          ok: true,
          success: true,
          documento,
          data: documento,
          advertencias: Array.from(new Set([...validacionSecundaria.advertencias, ...advertencias])),
        });
        return;
      }

      const {
        generarDocumentoCurricularCore,
        validarDocumentoCurricularCompleto,
        validarPayloadCurricular,
      } = routeMod;
      const validacion = validarPayloadCurricular(req.body);

      if (!validacion.valido || !validacion.datos) {
        res.status(400).json({
          ok: false,
          success: false,
          error: 'Datos de planificación incompletos o inválidos.',
          detalles: validacion.errores,
          erroresCampos: validacion.erroresCampos || {},
        });
        return;
      }

      const documento = await generarDocumentoCurricularCore(validacion.datos);
      const verificacionIntegridad = validarDocumentoCurricularCompleto(documento);

      if (!verificacionIntegridad.valido) {
        throw new Error(
          `Documento curricular incompleto: ${verificacionIntegridad.errores.join(' | ')}`
        );
      }

      // Compatibilidad progresiva: el documento V1 sigue siendo la respuesta principal
      // que consume el editor/PDF. PCA V2 se adjunta como candidato y nunca bloquea
      // la generación V1 si la migración encuentra campos ausentes o no verificables.
      let documentoV2: unknown = null;
      let migracionV2: unknown = null;
      const tipoDocumento = String(documento?.tipoDocumento ?? '').trim().toUpperCase();

      if (tipoDocumento === 'PCA') {
        try {
          const { adaptPcaV1ToV2 } = await import(
            './src/lib/migration/v1-to-v2/pca-v1-to-v2.adapter.ts'
          );
          const resultadoMigracion = adaptPcaV1ToV2(documento);
          documentoV2 = resultadoMigracion.document;
          migracionV2 = resultadoMigracion.report;
        } catch (migrationError) {
          const detail = migrationError instanceof Error
            ? migrationError.message
            : 'Error desconocido durante la conversión PCA V1 → V2.';
          console.error('[Server] No se pudo generar el candidato PCA V2:', detail);
          migracionV2 = {
            readyForV2: false,
            convertedFields: [],
            pendingFields: ['conversion'],
            issues: [{
              code: 'PCA-MIG-004',
              path: 'document',
              message: 'La generación V1 se completó, pero no fue posible construir el candidato V2.',
              severity: 'error',
            }],
            debugError: detail,
          };
        }
      }

      res.status(200).json({
        ok: true,
        success: true,
        documento,
        data: documento,
        // Campos aditivos: no cambian los nombres ni la estructura V1 existente.
        documentoV2,
        migracionV2,
      });
    } catch (error) {
      const err = error as {
        name?: string;
        message?: string;
        status?: number;
        debugError?: string;
        diagnosticoClaves?: Record<string, string | undefined>;
      } | null;
      const mensajeInterno = error instanceof Error ? error.message : String(error);
      const esInconsistenciaCurricular =
        err?.name === 'ErrorInconsistenciaCurricular' ||
        /La sesión intenta incorporar una competencia no heredada|La sesión incluye capacidades que no pertenecen/i.test(mensajeInterno);
      const esAltaDemanda = err?.name === 'ErrorAltaDemandaIA' || err?.status === 503;

      // Los detalles técnicos y diagnósticos de proveedores permanecen exclusivamente
      // en los logs del servidor. Nunca se devuelven al navegador del docente.
      console.error('[API generar-documento] Fallo controlado', {
        category: esInconsistenciaCurricular ? 'CURRICULAR_VALIDATION' : esAltaDemanda ? 'AI_PROVIDER' : 'INTERNAL',
        message: mensajeInterno,
        providerDiagnostics: err?.diagnosticoClaves,
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (esInconsistenciaCurricular) {
        res.status(422).json({
          ok: false,
          success: false,
          status: 422,
          code: 'CURRICULAR_VALIDATION_FAILED',
          error: 'No pudimos completar esta sesión porque la respuesta generada no respetó la planificación de la unidad. Inténtalo nuevamente; tus documentos anteriores se mantienen guardados.',
          message: 'No se pudo validar la coherencia curricular de la sesión.',
        });
        return;
      }

      if (esAltaDemanda) {
        res.status(503).json({
          ok: false,
          success: false,
          status: 503,
          code: 'AI_TEMPORARILY_UNAVAILABLE',
          error: 'En este momento no podemos completar la generación. Tus documentos guardados no se han modificado. Inténtalo nuevamente en unos momentos.',
          message: 'Servicio de generación temporalmente no disponible.',
        });
        return;
      }

      res.status(500).json({
        ok: false,
        success: false,
        status: 500,
        code: 'DOCUMENT_GENERATION_FAILED',
        error: 'Ocurrió un inconveniente al generar el documento. Tus avances guardados se mantienen. Inténtalo nuevamente.',
        message: 'No se pudo completar la generación del documento.',
      });
    }
  });

  // 4. Servir interfaz SPA: Vite middleware en desarrollo y dist/ en producción
  const distPath = path.resolve(__dirname, 'dist');
  const distIndexHtml = path.join(distPath, 'index.html');

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexHtml);
    });
  }

  // 5. Escuchar explícitamente en 0.0.0.0 y process.env.PORT || 3000 de forma inmediata
  app.listen(PORT, HOST, () => {
    console.log(`CNEB Planificador Curricular ejecutándose en http://${HOST}:${PORT}`);
  });
}

startServer();
