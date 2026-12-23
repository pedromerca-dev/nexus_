-- Migración OPCIONAL de referencia para Neon / PostgreSQL.
-- NO se ejecutó automáticamente sobre la base de datos de producción.
--
-- Objetivo: permitir persistir documentos con document_type = 'PLANIFICACION_CONTEXTO'
-- (Educación Inicial · Ciclo I — Cuna) en la tabla public.documents.
--
-- Paso 1: Inspeccionar la restricción CHECK o tipo actual de la columna document_type.
-- SELECT conname, pg_get_constraintdef(oid)
-- FROM pg_constraint
-- WHERE conrelid = 'public.documents'::regclass
--   AND contype = 'c';
--
-- SELECT data_type, character_maximum_length
-- FROM information_schema.columns
-- WHERE table_schema = 'public'
--   AND table_name = 'documents'
--   AND column_name = 'document_type';

BEGIN;

-- Si la columna tiene longitud menor a 32 caracteres (p. ej. VARCHAR(20)), ampliarla primero:
ALTER TABLE public.documents
  ALTER COLUMN document_type TYPE VARCHAR(32);

-- Reemplazar el nombre del constraint CHECK si en tu instancia tiene otro nombre:
ALTER TABLE public.documents
  DROP CONSTRAINT IF EXISTS documents_document_type_check;

ALTER TABLE public.documents
  ADD CONSTRAINT documents_document_type_check
  CHECK (document_type IN ('PCA', 'UNIDAD', 'SESION', 'PLANIFICACION_CONTEXTO'));

COMMIT;
