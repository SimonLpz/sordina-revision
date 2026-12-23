# Guía técnica de SORDINA

## Recorrido de los datos

| Módulo | Entrada | Salida |
|---|---|---|
| corpus/generar.py | Plantillas y VALORES.csv | Documentos sintéticos y anotaciones de referencia |
| simulador/simular.py | Corpus anotado | Propuestas, errores conocidos y bloques |
| interfaz/preparar_datos.py | Salidas versionadas del simulador y documentos | 85 recursos estáticos para la aplicación |
| interfaz/src | Recursos estáticos y decisiones de revisión | CSV de métricas y JSONL de eventos en modo estudio |
| analisis/analizar.py | Pares de exportaciones y referencia del simulador | Informe HTML, tablas, estadísticas y gráficas locales |

Durante la recogida de datos conserva la misma versión de corpus, simulador e interfaz. Para ejecutar la aplicación con los archivos versionados basta con preparar los recursos. Los 85 archivos previstos son un manifiesto, 30 documentos, 30 propuestas y 24 registros de errores. Al estar publicados como recursos estáticos, los errores del simulador podrían consultarse fuera de la interfaz. Tenlo presente al describir las limitaciones del estudio.

## Preparación

Con Git, Python 3.12 y Node.js 22, desde la raíz de la copia local en PowerShell

```powershell
python -m pip install -r analisis/requirements.txt
python interfaz/preparar_datos.py
Set-Location interfaz
npm.cmd ci
npm.cmd run dev
```

Abre la URL que imprime Vite. Detén el servidor con Ctrl+C y vuelve a la raíz con `Set-Location ..`. Para probar la versión compilada, ejecuta desde interfaz primero `npm.cmd run build` y luego `npm.cmd run preview`.

## Pruebas reproducibles

Desde la raíz, después de la instalación

```powershell
python -m unittest discover -s tests -p "test_*.py" -v
python -m unittest discover -s interfaz/tests -p "test_preparar_datos.py" -v
python -m unittest discover -s analisis/tests -v
python -m unittest discover -s tools -p "test_privacidad.py" -v
python tools/revisar_privacidad.py
Set-Location interfaz
node scripts/probar-unitarias.cjs
npm.cmd run build
npm.cmd exec -- playwright install chromium
npm.cmd exec -- playwright test --config=playwright.config.cjs
Set-Location ..
python analisis/analizar.py --demo
node analisis/tests/informe.smoke.cjs
```

Si la prueba Python de preparación depende del directorio actual, ejecútala desde interfaz con `python -m unittest discover -s tests -p "test_preparar_datos.py" -v`, igual que en el workflow original. El caso de exportación incompleta del analizador provoca un rechazo deliberado. Comprueba el resultado final de unittest.

## Arquitectura de la interfaz

React y TypeScript gestionan las pantallas y el estado de revisión. App coordina la sesión. VisorDocumentos muestra el original y la propuesta, y permite modificar identificadores. En src/logica se separan la carga, el orden experimental, la revisión, el registro de eventos, la evaluación y la exportación. La prueba de canarios busca cadenas sintéticas en los canales que comprueba. Una prueba automática de accesibilidad cubre solo las reglas y pantallas ejecutadas.

## Análisis

Ejecuta `python analisis/analizar.py --demo` para practicar con sesiones ficticias. Para el piloto guarda los pares CSV y JSONL en analisis/datos y ejecuta `python analisis/analizar.py`. Abre la ruta impresa y conserva el HTML junto a sus gráficas. Una ejecución inválida genera un diagnóstico local. No reutilices un informe antiguo como si correspondiera a la ejecución fallida.

La posición corresponde al orden de presentación. El bloque B1 contiene los seis primeros documentos vistos y B4 los seis últimos. El análisis distingue omisiones marcadas y correcciones conservadas al aprobar. Wilcoxon utiliza pares por participante. El modelo mixto intenta estimar variación entre participantes desde dos sesiones. Una muestra pequeña limita la precisión y una sesión por sí sola no permite estimar esa variación. Consulta [las métricas y métodos](../analisis/README.md).
