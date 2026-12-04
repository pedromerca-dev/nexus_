# NEXUS — Bloque UI05: integridad de edición y regeneración

## Cambios

- Se incorpora `src/lib/document-preservation.ts` para detectar y reaplicar los campos editados manualmente.
- Al guardar desde el editor (formulario o JSON), se registra en el propio documento un mapa interno `__nexusManualEdits` con las rutas y valores editados.
- Al regenerar PCA, Unidad o Sesión desde el editor, se combina la nueva respuesta de IA con los campos manuales registrados.
- Los campos no editados continúan actualizándose con la nueva generación.
- Los arreglos (por ejemplo, secuencias didácticas) se preservan como una unidad para no alterar el orden ni desalinear sus elementos.
- Se agrega `src/lib/tests/document-preservation.smoke.ts` como prueba de regresión.

## Archivos modificados

- `src/app/planificador/page.tsx`

## Archivos nuevos

- `src/lib/document-preservation.ts`
- `src/lib/tests/document-preservation.smoke.ts`

## Pruebas en StackBlitz

Desde la terminal del proyecto:

```bash
npm install
npm run lint
npx tsx src/lib/tests/document-preservation.smoke.ts
npm run build
```

## Comportamiento esperado

1. Abre un documento existente y modifica manualmente el título y un campo de contenido.
2. Guarda los cambios.
3. Vuelve a abrir el mismo documento y solicita una regeneración con una instrucción que cambie esos campos.
4. Los campos editados manualmente deben conservar su valor; el resto del documento puede actualizarse con la respuesta de IA.
5. Exporta el PDF y verifica que contiene la versión final combinada.

## Alcance y consideración

La protección se aplica a las ediciones realizadas y guardadas mediante el editor de NEXUS. Si el docente modifica manualmente una sección completa que es un arreglo, se preserva el arreglo completo para evitar perder su estructura. El mapa de ediciones es metadata interna del documento; el generador PDF trabaja con los campos curriculares y no necesita mostrar esa metadata.


## Corrección de instalación (04/12/2026)

Se eliminó la dependencia directa `esbuild@^0.25.0`, incompatible con el peer opcional de Vite 8.4.0. `tsx` conserva su propia dependencia compatible `esbuild ~0.28.0`. No usar `--force` ni `--legacy-peer-deps`.
