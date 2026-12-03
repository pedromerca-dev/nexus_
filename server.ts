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

  app.use(express.json({ limit: '2mb' }));

  // 1. Ruta exclusiva para la prueba de salud (Health Check) en Cloud Run
  app.get('/health', (_req, res) => {
    res.status(200).send('OK');
  });

  app.get(['/healthz', '/_ah/health'], (_req, res) => {
    res.status(200).send('OK');
  });

  // 2. Validación explícita del contrato PCA V2 (sin alterar el flujo legacy de generación).
  app.post('/api/validar-pca-v2', async (req, res) => {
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
      console.error('[Server] Error en POST /api/validar-pca-v2:', error);
      res.status(500).json({
        ok: false,
        success: false,
        error: 'No se pudo ejecutar la validación del PCA V2.',
        debugError: message,
      });
    }
  });

  // 3. Ruta API existente: POST /api/generar-documento (se conserva sin cambios).
  app.post('/api/generar-documento', async (req, res) => {
    try {
      const {
        generarDocumentoCurricularCore,
        validarDocumentoCurricularCompleto,
        validarPayloadCurricular,
      } = await getRouteModule();
      const validacion = validarPayloadCurricular(req.body);

      if (!validacion.valido || !validacion.datos) {
        res.status(400).json({
          ok: false,
          success: false,
          error: 'Datos de planificación incompletos o inválidos.',
          detalles: validacion.errores,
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
      console.warn('[Server] Controlando excepción en POST /api/generar-documento.');
      const mensajeSaturacion503 =
        'Todos los proveedores de IA se encuentran saturados. Por favor, reintenta en unos segundos.';
      const mensajeError =
        error instanceof Error && error.message ? error.message : mensajeSaturacion503;
      const errConDebug = error as {
        debugError?: string;
        diagnosticoClaves?: { GEMINI: string; GROQ: string; OPENROUTER: string };
      } | null;
      const debugError =
        typeof errConDebug?.debugError === 'string' && errConDebug.debugError.length > 0
          ? errConDebug.debugError
          : mensajeError;

      res.status(503).json({
        ok: false,
        success: false,
        status: 503,
        error: mensajeError.includes('saturados') ? mensajeError : mensajeSaturacion503,
        message: mensajeSaturacion503,
        debugError,
        diagnosticoClaves: errConDebug?.diagnosticoClaves,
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
