# NEXUS — Implementación Integral de Educación Inicial (Ciclo I y Ciclo II)

Este paquete contiene únicamente los archivos **nuevos** y **modificados** para integrar completamente Educación Inicial en NEXUS (Ciclo I · Cunas y Ciclo II · Jardín), manteniendo intacta la generación de Educación Primaria y sin alterar el esquema de Neon.

## 1. Resumen de cambios

- **Catálogo `CNEB-INICIAL` (`v1.8.0-extracted-audit`, estado honesto `pending-visual-audit`)**:
  - Extraído fielmente desde `curriculum-audit/audit/inicial-pages-70-210.json` (correspondiente al *Programa Curricular de Educación Inicial — MINEDU, 2017*).
  - **19 competencias de área** (7 en Ciclo I / 4 áreas; 12 en Ciclo II / 6 áreas) con capacidades oficiales, estándar del ciclo, desempeños separados por edad (`9, 18, 24, 36 meses` en Ciclo I; `3, 4, 5 años` en Ciclo II), ejemplos separados en campo independiente (`example` / `examples`), referencias de página (`printedPage`, `pdfPage`, con desfase verificado `pdfPage = printedPage + 2`).
  - **2 competencias transversales** separadas estrictamente en `transversalCompetencies` (se eliminó la duplicación previa en `competencies`): `TRANSVERSAL_TIC_II` (extraída) y `TRANSVERSAL_AUTONOMOUS_II` (declarada con `pending-pdf-pages-after-210`).
  - **Ausencias oficiales preservadas explícitamente**: `COMUNICACION_II_03` (3 años: *"No se evidencian desempeños en esta edad."*) y `CASTELLANO_SEGUNDA_LENGUA_II_01` (3 y 4 años sin desempeños; 5 años presente).
  - Cero respaldo (fallback) a Primaria.
- **Ciclo I — Cunas (`Planificación de Contexto`)**:
  - Preservado e integrado de forma independiente; la tarjeta fija de Cunas siempre abre `ModalPlanificacionContextoInicial` sin depender del selector global de ciclo.
  - Estado del catálogo reflejado honestamente (`pending-visual-audit`), bloqueando `origenCatalogo: "catalogo-verificado"` mientras el catálogo no esté en `verified`.
- **Ciclo II — Jardín (PCA, Unidad Didáctica y Sesión de Aprendizaje independientes)**:
  - Nuevo configurador `ModalPlanificacionInicialJardin` de 4 pasos (sin forzar cadena PCA → Unidad → Sesión) para edades `3 años`, `4 años` y `5 años`, 6 áreas oficiales, competencias y capacidades filtradas por edad, vista previa de estándar, desempeños con ejemplos separados y avisos explícitos ante ausencias oficiales.
  - Nuevo contrato, validador estricto (`validateJardinPlanningPayload` rechaza referencias `cneb-primaria` / `R.M. 649` en cualquier campo del payload), prompt especializado (`buildInicialJardinPrompt`) y contingencia exclusiva de Inicial (`construirContingenciaInicialJardin`).
  - Enrutamiento aislado en `src/app/api/generar-documento/route.ts` y `server.ts`, reutilizando la cadena de 5 niveles de IA (Gemini → Groq → OpenRouter → OpenAI → contingencia Inicial).
- **Persistencia, regeneración y separación visual**:
  - `src/lib/persistence-client.ts` conserva `PLANIFICACION_CONTEXTO` sin coercerlo a `PCA` en envío ni en rehidratación.
  - `src/app/planificador/components/MisPlanificacionesPage.tsx` distingue claramente **Ciclo I · Cuna** y **Ciclo II · Jardín** dentro de Educación Inicial.
  - `src/app/planificador/page.tsx` enruta la regeneración de documentos Ciclo II por el flujo aislado de Jardín preservando ediciones manuales (`preservarEdicionesManuales` / `registrarEdicionesManuales`), y enruta los botones de *Mis planificaciones* en proyectos Inicial al modal correspondiente en lugar del modal de Primaria.
  - `src/lib/pdf-generator.ts` usa el nivel educativo real en los metadatos del PDF y muestra la nota de catálogo cuando `status !== 'verified'`.
- **Protección de Educación Primaria**:
  - No se modificaron `src/lib/cneb-catalog.json`, los prompts de Primaria, `adaptPcaV1ToV2` ni los contratos/validadores de Primaria.

## 2. Archivos incluidos en el paquete

### Archivos nuevos
- `src/lib/contracts/inicial/jardin-planning.types.ts`
- `src/lib/contracts/inicial/jardin-planning.validator.ts`
- `src/lib/prompts/inicial-jardin.prompt.ts`
- `src/app/planificador/components/ModalPlanificacionInicialJardin.tsx`
- `docs/migrations/add-planificacion-contexto-constraint.sql`
- `docs/README-INICIAL-INTEGRACION.md`

### Archivos modificados
- `src/lib/catalogs/inicial/catalog.json`
- `src/lib/catalogs/inicial/metadata.json`
- `src/lib/catalogs/inicial/catalog.adapter.ts`
- `src/lib/catalogs/inicial/audit/source-map.json`
- `src/lib/catalogs/inicial/audit/extraction-status.json`
- `src/lib/contracts/inicial/context-planning.types.ts`
- `src/lib/contracts/inicial/context-planning.validator.ts`
- `src/lib/prompts/context-planning.prompt.ts`
- `src/lib/prompts.ts`
- `src/app/api/generar-documento/route.ts`
- `server.ts`
- `src/lib/persistence-client.ts`
- `src/lib/pdf-generator.ts`
- `src/app/planificador/components/PanelCurricularInicialJardin.tsx`
- `src/app/planificador/components/VistaPlanificacionContextoInicial.tsx`
- `src/app/planificador/components/MisPlanificacionesPage.tsx`
- `src/app/planificador/page.tsx`

## 3. Instrucciones de integración

1. Hacer copia de seguridad del repositorio destino.
2. Descomprimir `NEXUS-INICIAL-IMPLEMENTACION-INTEGRAL.zip` sobre la raíz del proyecto NEXUS respetando la estructura de rutas.
3. No requiere instalar nuevas dependencias ni modificar `.env`.
4. Verificar tipos y build:
   ```bash
   npx tsc --noEmit
   npm run build
   ```
5. Ejecutar pruebas del catálogo y regresión:
   ```bash
   node src/lib/catalogs/inicial/tests/catalog-integrity.test.mjs
   npx tsx src/lib/catalogs/inicial/tests/catalog-integrity.test.ts
   npx tsx src/lib/catalogs/inicial/tests/cycle-isolation.test.ts
   npx tsx src/lib/catalogs/inicial/tests/source-traceability.test.ts
   npx tsx src/lib/tests/niveles-educativos.smoke.ts
   ```
6. *(Opcional — solo si deseas persistir `document_type = 'PLANIFICACION_CONTEXTO'` directamente en PostgreSQL/Neon)*: revisar y ejecutar manualmente `docs/migrations/add-planificacion-contexto-constraint.sql` tras confirmar el nombre exacto del constraint en tu instancia.

## 4. Verificaciones ejecutadas

- `node src/lib/catalogs/inicial/tests/catalog-integrity.test.mjs` — **OK**
- `npx tsx src/lib/catalogs/inicial/tests/catalog-integrity.test.ts` — **OK**
- `npx tsx src/lib/catalogs/inicial/tests/cycle-isolation.test.ts` — **OK**
- `npx tsx src/lib/catalogs/inicial/tests/source-traceability.test.ts` — **OK**
- `npx tsx src/lib/tests/niveles-educativos.smoke.ts` (regresión de Primaria y 9 áreas) — **OK**
- Smoke tests integrales de Inicial (Ciclo I, Ciclo II PCA/Unidad/Sesión en 3/4/5 años, rechazo de `R.M. 649`/`cneb-primaria`, ausencias oficiales, bloqueo de `catalogo-verificado`, preservación de ediciones manuales y no coerción de `PLANIFICACION_CONTEXTO`) — **OK**
- `compile_applet` (`npm run build`) — **OK**
- `lint_applet` (`tsc --noEmit`) — **OK**

## 5. Pendientes honestos documentados

1. **Cotejo visual del PDF original (`programa-curricular-educacion-inicial(1).pdf`)**: el archivo binario PDF no se encuentra en el contenedor; la extracción provino del volcado textual `curriculum-audit/audit/inicial-pages-70-210.json`. Por ello el catálogo se mantiene honestamente en `pending-visual-audit` (`isReady: false`).
2. **`TRANSVERSAL_AUTONOMOUS_II` (*Gestiona su aprendizaje de manera autónoma*)**: su tabla de estándar/desempeños se ubica después de la página física 210 del PDF (fuera del rango `[70, 210]` disponible en el JSON extraído). Se conserva explícitamente como `standard.text: null` y `performancesByAge: []` con estado `pending-pdf-pages-after-210`.
3. **Restricción CHECK de Neon para `PLANIFICACION_CONTEXTO`**: el esquema de Neon no fue modificado. Mientras no se aplique la migración opcional `docs/migrations/add-planificacion-contexto-constraint.sql`, las inserciones remotas con `document_type = 'PLANIFICACION_CONTEXTO'` seguirán rechazadas por el constraint actual de la tabla `public.documents`.
