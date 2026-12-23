# Auditoría de integridad de fuente — NEXUS Inicial

## Hallazgo crítico

La copia original de NEXUS contiene `src/lib/cneb-catalog.json`, pero su metadata identifica expresamente el **Programa Curricular de Educación Primaria** y el archivo fuente `6790803-programa-curricular-de-educacion-primaria.pdf`. El catálogo tiene áreas como Educación Física, Arte y Cultura, Inglés como lengua extranjera y Educación Religiosa. Por tanto, no es un catálogo de Inicial y no puede servir de fuente para completar CNEB-INICIAL.

## Impacto

- Las capacidades del catálogo de Primaria no deben copiarse a Inicial.
- Los estándares por ciclo y los desempeños por grado de Primaria no son sustituibles por los de Inicial.
- La presencia de nombres de competencias coincidentes no demuestra equivalencia de capacidades ni desempeños.
- La implementación de Inicial debe usar el PDF `programa-curricular-educacion-inicial(1).pdf` como única fuente curricular para estos registros.

## Evidencia de Inicial localizada en el PDF

El documento tiene 256 páginas. En la extracción física 70–210 se localizan, entre otras, las secciones: Personal Social (páginas impresas 70–95), Psicomotriz (96–107), Comunicación (108–138), Castellano como segunda lengua (139–146), Descubrimiento del Mundo (147–168), Matemática (169–183), Ciencia y Tecnología (185–192) y competencias transversales (195–208). Las páginas impresas pueden aparecer desplazadas respecto del índice y la extracción textual; se conserva la página física exacta en el JSON adjunto.

## Precaución sobre tablas

La extracción textual no conserva de forma fiable todas las columnas de las tablas. En particular, los desempeños por edad deben verificarse visualmente antes de asignarlos a 9, 18, 24 o 36 meses, o a 3, 4 o 5 años. No convertir ejemplos, orientaciones o desempeños «en proceso» en desempeños del nivel esperado.

## Resultado

Este bloque corrige el origen de verdad y entrega extracción por página para el siguiente trabajo de estructuración. No modifica código de producción y no debe instalarse como catálogo curricular.
