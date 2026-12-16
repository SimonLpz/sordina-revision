# Plan de validación de SORDINA — fase 8

## Objetivo

Comprobar el funcionamiento del corpus, el simulador, el flujo de revisión, la telemetría y la exportación, con énfasis en la ausencia de contenido de los textos en los registros. Las pruebas son exclusivamente de desarrollo; no representan sesiones de participantes.

| Grupo | Archivo | Qué comprueba |
|---|---|---|
| Corpus | `tests/test_generador.py` | 26 plantillas, 30 documentos, categorías, valores, offsets, texto entre marcadores, ausencia de solapamiento y reproducibilidad en directorios temporales. |
| Datos congelados | `tests/test_datos_versionados.py` | Verdad, propuestas, errores y distribución experimental de los archivos versionados. |
| Simulador | `tests/test_simulador.py` (existente) | Semilla, formato, errores introducidos y distribución. |
| Preparación | `interfaz/tests/test_preparar_datos.py` (existente) | 85 archivos estáticos, ausencia de verdad de referencia y errores fuera del estudio, detección de archivos ausentes. |
| Lógica | `interfaz/tests/*.test.cjs` | Telemetría, evaluación, métricas, exportación, modo libre, catálogo de canarios y orden experimental. |
| Lectura | `interfaz/tests/e2e/estudio.spec.cjs` | Tiempo y scroll necesarios, bloqueo de modo y progreso sin retroceso, sesión completa con los archivos del repositorio, exportación conjunta/individual y reexportación. |
| Libre | `interfaz/tests/e2e/libre.spec.cjs` | Selector de 30 documentos, navegación, descarte, teclado y ausencia de exportación o carga de errores. |
| Privacidad | `interfaz/tests/e2e/privacidad.spec.cjs` | Sesión completa con canarios, corrección de los tres tipos de errores, evento de edición, rechazo de entrada inválida, esquemas independientes, descargas, persistencia, red y consola, limpieza entre dos sesiones. |
| Accesibilidad | `interfaz/tests/e2e/accesibilidad.spec.cjs` | Reglas automatizadas de axe, contraste, etiquetas y operaciones básicas por teclado. |

## Ejecución

Seguir las instrucciones de instalación del paquete de fase 8. Desde la raíz:

```powershell
python -m unittest discover -s tests -p "test_*.py" -v
cd interfaz
python -m unittest discover -s tests -p test_preparar_datos.py -v
python preparar_datos.py
node scripts/probar-unitarias.cjs
npm.cmd run build
npm.cmd exec -- playwright test --config=playwright.config.cjs
```

Los tiempos de Playwright se aceleran mediante el reloj de prueba. Los CSV/JSONL que genera no se usarán para el análisis del estudio. Los códigos de prueba SDN901–SDN905 deben reservarse para desarrollo si se utiliza ese mismo formato en el estudio; no son códigos de participantes.

## Criterios de aceptación

- Todas las pruebas Python y Node pasan; el build finaliza correctamente.
- Todos los escenarios Playwright pasan sin excepciones inesperadas.
- El corpus de prueba conserva 6 omisiones, 3 falsos positivos y 2 límites incorrectos en cada bloque; las correcciones se reflejan en la exportación.
- Ningún canario en los registros, el almacenamiento web inspeccionado, los mensajes de consola ni las peticiones salientes observadas. No se persisten datos de revisión y se conservan exclusivamente los campos de los esquemas permitidos en las exportaciones.
- Tras finalizar y volver al inicio, otra sesión no incorpora los eventos ni métricas anteriores.
- Las incidencias detectadas por axe se corrigen o justifican individualmente; la comprobación automática no constituye certificación de accesibilidad. Complementar con revisión manual de foco, teclado (incluida la selección de texto), zoom, resoluciones, contraste y significado de estados sin depender del color.
- El workflow de pruebas se ejecuta correctamente en GitHub Actions. Es independiente del workflow de publicación existente; no constituye por sí solo un bloqueo automático del despliegue.

## Alcance

Las pruebas no sustituyen al piloto ni a la validación ética. Se trabaja con material sintético en Chromium y un conjunto representativo de acciones; no se demuestra borrado físico de memoria ni ausencia de datos en todas las capas del navegador o del sistema operativo. Los resultados de la ejecución local y de CI deben recogerse en la memoria después de obtenerlos.
