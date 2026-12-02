# Validación curricular PCA V2 contra catálogo CNEB v3.8

## Archivos
- `catalog/catalog.adapter.ts`: reutiliza las funciones del `src/lib/cneb-catalog.ts` existente.
- `validators/pca-curricular.validator.ts`: valida área, grado/ciclo, competencia, capacidades, estándar y desempeños.
- `tests/curriculum/catalog-validation.smoke.ts`: pruebas ejecutables de integración.

## Instalación
Copiar `curriculum/` y `tests/curriculum/` dentro de `src/lib/`, conservando las rutas.
Además, reemplazar `contracts/pca/pca.types.ts` por la versión incluida: ahora `entityId` es opcional y `sourceLocator` permite registrar la procedencia de capacidades, estándares y desempeños sin inventar IDs.
No reemplazar `cneb-catalog.ts` ni `cneb-catalog.json`.

## Ejecución
Desde la terminal del proyecto:

```bash
npx tsx src/lib/tests/curriculum/catalog-validation.smoke.ts
```

Resultado esperado: `OK: validación curricular smoke tests superados.`

## Uso desde código

```ts
import { validatePcaCurricular } from '@/lib/curriculum/validators/pca-curricular.validator';

const result = validatePcaCurricular(pcaV2);
if (!result.valid) {
  console.error(result.errors);
}
```

## Criterios de integridad
- Competencias: se resuelven por ID o nombre dentro del área declarada.
- Capacidades: comparación exacta normalizada contra la competencia.
- Estándares: comparación exacta normalizada contra el estándar del ciclo del grado.
- Desempeños: se buscan dentro de los segmentos devueltos para el grado. Si la fuente no contiene segmento verificable, no se certifica el texto como oficial.
- No se inventan IDs para capacidades, estándares ni desempeños. Los campos `entityId` en esos elementos pueden omitirse en los datos del PCA hasta que exista un identificador estable real.

Esta validación certifica correspondencia con el catálogo local cargado; no reemplaza la auditoría normativa de la fuente MINEDU ni una revisión pedagógica experta.
