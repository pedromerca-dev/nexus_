# PCA V2 — contrato inicial

Archivos:
- `pca.types.ts`: tipos TypeScript del contrato.
- `pca.schema.ts`: JSON Schema del sobre y metadatos del documento. La validación semántica de `content` se realiza en el validador TypeScript.
- `pca.validator.ts`: validación runtime estructural y algunas reglas de coherencia interna.
- `pca.example.json`: ejemplo ilustrativo; los identificadores `REEMPLAZAR-POR-ID-REAL` no son IDs oficiales del catálogo.

Uso:

```ts
import { validatePcaV2 } from '@/lib/contracts';

const result = validatePcaV2(payload);
if (!result.valid) {
  // Mostrar o registrar result.errors; no enviar el documento como válido.
}
```

Alcance actual:
- No modifica ni integra el flujo V1.
- No realiza todavía validación de pertenencia de capacidades, estándares y desempeños contra el catálogo CNEB.
- No calcula hashes ni implementa herencia; esos módulos se desarrollarán en la fase correspondiente.
- `annualOrganization` y `suggestedSessions` admiten cantidades variables. El ejemplo contiene una unidad y una sesión solo para ilustrar la forma del contrato.
- El validador distingue errores bloqueantes y advertencias pedagógicas.
