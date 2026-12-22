# Auditoría de implementación — Educación Inicial en NEXUS

Versión de auditoría: `0.3.0-audit`  
Fuente curricular cotejada: `Programa curricular de Educación Inicial`, MINEDU, primera edición marzo de 2017, RM N.° 281-2016-ED y modificación RM N.° 159-2017-ED.

## Hallazgo funcional sobre el ZIP recibido

La implementación específica ya existente corresponde a **Planificación de Contexto de Educación Inicial — Ciclo I (Cuna)**. Se conservan sus contratos `ContextPlanningInicialV1`, su validador, prompt, modal, visor y rama independiente del endpoint `PLANIFICACION_CONTEXTO`.

No debe interpretarse que el ZIP ya contiene una implementación curricular completa para PCA, Unidad Didáctica y Sesión de Inicial. Esos tipos pasan por el generador curricular general. En su contingencia se detectan referencias a materiales y recursos de Primaria y competencias pedagógicas genéricas; por ello no se deben declarar curricularmente validados para Inicial sin una integración específica del catálogo. Además, el selector visual `cicloInicial` en `page.tsx` solo actualiza su estado visual: no se consume al construir el payload ni cambia el flujo del modal de Planificación de Contexto, que permanece fijo en Ciclo I. Debe conectarse correctamente cuando se implemente el flujo correspondiente o retirarse temporalmente para no inducir a error.

## Correcciones aplicadas en esta fase

- Separación física de los datos: `competencies` contiene únicamente las 19 competencias de área; `transversalCompetencies` contiene los 2 registros transversales como objetos independientes.
- El adaptador devuelve competencias de área y transversales en propiedades distintas. La función de compatibilidad `getInicialCicloICatalogStatus()` conserva la forma de consumo usada por el flujo existente de Ciclo I.
- Se actualizan pruebas para comprobar 7 competencias / 4 áreas en Ciclo I, 12 competencias / 6 áreas en Ciclo II y 2 competencias transversales independientes.
- Se completa la referencia a página física del PDF de la edición adjunta. En el archivo proporcionado se verificó la correspondencia `página física = página impresa + 2`; esta regla no debe extrapolarse a otra edición o PDF recompuesto.
- El catálogo permanece en estado `pending-extraction`. No se marca como verificado: estándares y desempeños por edad siguen pendientes de cotejo completo.

## Validaciones ejecutadas

- JSON parseable para catálogo, metadatos, mapa de fuente y estado de extracción.
- Conteos estructurales: 19 competencias de área, distribuidas 7/12 por ciclo; 2 transversales; 4/6 áreas.
- Compilación aislada del adaptador TypeScript: correcta.
- Prueba de ejecución del adaptador: correcta para ambos ciclos y la función de compatibilidad de Ciclo I.
- `npm ci --ignore-scripts --no-audit --no-fund` no terminó dentro del tiempo disponible. En consecuencia, no se declara ejecutada la suite completa del proyecto ni el build integral.

## Pendientes para cerrar la validación curricular y funcional

1. Cotejar visualmente y completar descripciones, capacidades y estándares de las 21 competencias.
2. Extraer desempeños de Ciclo I por las edades y tramos que efectivamente aparecen en la fuente; no fabricar desempeños para menores de 9 meses.
3. Extraer desempeños de Ciclo II por 3, 4 y 5 años, separando los ejemplos del texto curricular.
4. Integrar el catálogo de Inicial en los flujos PCA, Unidad y Sesión; impedir que el fallback de Primaria se presente como contenido CNEB de Inicial. Resolver el selector de ciclo actualmente solo visual.
5. Ejecutar pruebas completas, build y pruebas de generación, persistencia, reapertura y exportación PDF.

**Regla de publicación:** el estado del catálogo solo podrá cambiar a `verified` cuando todos los controles curriculares y técnicos estén aprobados.
