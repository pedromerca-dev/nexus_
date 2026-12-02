/** JSON Schema Draft 2020-12 para interoperabilidad y validación externa del contrato PCA V2. */
export const PCA_V2_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://nexus.local/schemas/pca-v2.schema.json',
  title: 'NEXUS PCA V2 — metadata envelope',
  type: 'object',
  additionalProperties: false,
  required: ['metadata', 'content'],
  properties: {
    metadata: {
      type: 'object', additionalProperties: false,
      required: ['documentId', 'documentType', 'schemaVersion', 'documentRevision', 'parentDocument', 'curriculumCatalog', 'timestamps', 'generation'],
      properties: {
        documentId: { type: 'string', minLength: 1 }, documentType: { const: 'PCA' }, schemaVersion: { const: '2.0.0' },
        documentRevision: { type: 'integer', minimum: 1 }, parentDocument: { type: 'null' },
        curriculumCatalog: { type: 'object', required: ['catalogId', 'version'], properties: { catalogId: { type: 'string', minLength: 1 }, version: { type: 'string', minLength: 1 } }, additionalProperties: false },
        timestamps: { type: 'object', required: ['createdAt', 'updatedAt'], properties: { createdAt: { type: 'string', format: 'date-time' }, updatedAt: { type: 'string', format: 'date-time' } }, additionalProperties: false },
        generation: { type: 'object', required: ['provider', 'model', 'promptVersion', 'status'], properties: { provider: { enum: ['gemini', 'groq', 'openrouter', 'openai', 'local', 'unknown'] }, model: { type: 'string' }, promptVersion: { type: 'string' }, status: { enum: ['completed', 'partial', 'failed', 'manual'] } }, additionalProperties: false }
      }
    },
    content: { type: 'object', description: 'Contenido PCA V2. Su estructura y reglas internas se validan mediante validatePcaV2 en pca.validator.ts.' }
  }
} as const;
