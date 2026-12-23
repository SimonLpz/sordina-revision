# Plan de validación de SORDINA

## Objetivo

Comprobar el funcionamiento del corpus, el simulador, el flujo de revisión, la telemetría y la exportación, con énfasis en la ausencia de contenido de los textos en los registros. Las pruebas son exclusivamente de desarrollo; no representan sesiones de participantes.

| Grupo | Archivo | Qué comprueba |
|---|---|---|
| Corpus | `tests/test_generador.py` | 26 plantillas, 30 documentos, categorías, valores, offsets, texto entre marcadores, ausencia de solapamiento y reproducibilidad en directorios temporales. |
| Datos congelados | `tests/test_datos_versionados.py` | Verdad, propuestas, errores y distribución experimental de los archivos versionados. |
| Simulador | `tests/test_simulador.py` | Semilla, formato, errores introducidos y distribución. |
| Preparación | `interfaz/tests/test_preparar_datos.py` | 85 archivos estáticos, ausencia de verdad de referencia y errores fuera del estudio, detección de archivos ausentes. |
| Lógica | `interfaz/tests/*.test.cjs` | Telemetría, evaluación, métricas, exportación, modo libre, catálogo de canarios y orden experimental. |
| Lectura | `interfaz/tests/e2e/estudio.spec.cjs` | Tiempo y scroll necesarios, bloqueo de modo y progreso sin retroceso, sesión completa con los archivos del repositorio, exportación conjunta/individual y reexportación. |
| Libre | `interfaz/tests/e2e/libre.spec.cjs` | Selector de 30 documentos, navegación, descarte, teclado y ausencia de exportación o carga de errores. |
| Privacidad | `interfaz/tests/e2e/privacidad.spec.cjs` | Sesión completa con canarios, corrección de los tres tipos de errores, evento de edición, rechazo de entrada inválida, esquemas independientes, descargas, persistencia, red y consola, limpieza entre dos sesiones. |
| Accesibilidad | `interfaz/tests/e2e/accesibilidad.spec.cjs` | Reglas automatizadas de axe, contraste, etiquetas y operaciones básicas por teclado. |
| Adaptación de pantalla | `interfaz/tests/e2e/responsive.spec.cjs` | Navegación, edición y lectura en diferentes tamaños de pantalla. |
| Análisis | `analisis/tests/test_analisis.py` | Coherencia entre CSV y JSONL, métricas, Wilcoxon y ajuste del modelo mixto. |
| Informe local | `analisis/tests/informe.smoke.cjs` | Pestañas, cambio de participante, teclado, recursos locales y solicitudes externas en la demostración. |
| Control de Git | `tools/test_privacidad.py` | Exclusiones, archivos añadidos a la fuerza y detección de formatos conocidos en repositorios temporales. |

## Ejecución

Sigue la [guía técnica](guia_tecnica.md) para preparar el entorno y ejecutar las pruebas desde una copia limpia. Utiliza datos ficticios para pruebas y demostraciones. No mezcles las exportaciones de desarrollo con los registros del estudio.

## Criterios de aceptación

- Las pruebas de Python y Node.js pasan y la compilación de producción termina sin errores.
- Los recorridos automatizados de Chromium se completan sin excepciones inesperadas.
- Cada bloque incluye seis omisiones, tres falsos positivos y dos límites incorrectos. Las correcciones se reflejan en los archivos exportados.
- Las cadenas de prueba no aparecen en los registros, el almacenamiento web inspeccionado, la consola ni las peticiones salientes observadas.
- Una sesión nueva no incorpora eventos ni métricas de la anterior.
- El analizador rechaza pares incompletos y genera el informe de demostración con sus recursos locales.
- Se revisan los resultados de los tres workflows para el mismo commit. El despliegue es independiente de las pruebas.

## Alcance

Complementa las comprobaciones automáticas con una revisión manual de foco, teclado, selección de texto, zoom y significado de los colores. La prueba automática de accesibilidad cubre las reglas y pantallas ejecutadas. El control de Git busca rutas y formatos conocidos en el historial disponible. Consulta el [procedimiento de privacidad](cierre_tecnico.md) para conocer sus límites.
