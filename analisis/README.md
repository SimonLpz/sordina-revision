# SORDINA | Análisis local del estudio piloto

[Proyecto](../README.md) · [Guía técnica](../docs/guia_tecnica.md)

El analizador valida los pares CSV y JSONL de cada sesión y genera un informe local sin servidor.

## 1. Instalación desde PowerShell

Desde la raíz de `sordina-revision` (no desde `interfaz`):

```powershell
python --version
python -m pip install -r analisis/requirements.txt
python -m unittest discover -s analisis/tests -v
```

Entorno de referencia: Python 3.12 y dependencias versionadas en requirements.txt.
Las dependencias se instalan una vez; el análisis posterior es local y no necesita red.
Opcionalmente, usa un entorno virtual con `python -m venv analisis/.venv` y ejecuta
`analisis/.venv/Scripts/python.exe` en lugar de `python`.

## 2. Demostración sin datos reales

```powershell
python analisis/analizar.py --demo
```

Crea 16 sesiones ficticias deterministas en un directorio temporal independiente;
no lee la carpeta de participantes ni la referencia real. El programa imprime la
ruta completa a `informe.html` dentro de `analisis/resultados/demo/<ejecución>/`.
Abre ese HTML con doble clic. Debes mantener el HTML y su carpeta de gráficas juntos.
El informe indica explícitamente DEMOSTRACIÓN.

Prueba de navegación opcional, con el Playwright ya instalado en `interfaz`:

```powershell
node analisis/tests/informe.smoke.cjs
```

La prueba trabaja exclusivamente sobre un informe de demostración. Si falta Chromium,
instálalo desde `interfaz` (`npm.cmd exec -- playwright install chromium`).
No confundir esta prueba con las pruebas Python del cálculo y la validación.

## 3. Analizar participantes del estudio

Copia **ambos** archivos de cada sesión sin editar ni cambiar sus nombres:

```
analisis/datos/
  sordina_SDN001_metricas.csv
  sordina_SDN001_eventos.jsonl
  sordina_SDN002_metricas.csv
  sordina_SDN002_eventos.jsonl
  ...
```

El formato de código sigue siendo alfanumérico de 4–16 caracteres. El prefijo SDN es opcional. No incluimos consentimientos ni
identidades de participantes. Conserva los archivos originales, no los abras y
guardes de nuevo con Excel antes de analizarlos.

```powershell
python analisis/analizar.py
```

El módulo consulta `simulador/bloques.json` y únicamente las propuestas y errores
de los 24 documentos del estudio. Deben corresponder a la versión que se utilizó
durante la recogida; **no** regeneres el corpus o el simulador entre sesiones.
No lee los archivos de texto ni los JSON de verdad del corpus.

El tiempo mínimo por defecto es 15 segundos.
Si el estudio se efectuó con otro valor deliberado, indícalo expresamente:

```powershell
python analisis/analizar.py --minimo-segundos 20
```

No reduzcas el mínimo para ocultar un fallo de validación. Usa el valor real del estudio.

Opciones de rutas (normalmente no necesarias): `--datos`, `--simulador` y `--resultados`.
Si usas otra ubicación, verifica tú mismo sus permisos, exclusión de Git y copias.
Cada ejecución crea una carpeta nueva en `resultados/estudio/` (o `resultados/demo/`),
de modo que nunca sobrescribe resultados anteriores. Si falta un par, sobran copias,
el formato no coincide o los recuentos no cuadran, **no genera un informe parcial
de participantes válidos**. Abre el nuevo `validacion.csv`, corrige la causa y repite.
Los informes previos no se actualizan automáticamente y pueden estar desfasados.

## 4. Vista de análisis

- **General**: muestra, tiempo, detección, corrección, falsas alarmas, aperturas,
  comparación inicio/fin, gráfico de tiempo según posición de aparición, gráficos
  globales y resultados por documento del corpus.
- **Participantes**: selector de código, evolución individual por posición, tooltip
  con posición, bloque e ID de documento, tablas y gráficas correspondientes.
- **Bloques**: comparativa por bloque experimental, pares B1/B4, cajas de tiempo,
  cobertura del panel y detalle participante/bloque.
- **Estadística**: Wilcoxon y tamaño del efecto, modelo logístico de efectos mixtos
  si es estimable, avisos y resultados complementarios.
- **Validación**: diagnóstico de los pares utilizados, versiones y acceso a los
  resultados tabulares.

Los gráficos de tiempo distinguen visualmente los cuatro bloques.
El gráfico interactivo muestra media y mediana globales; a nivel individual muestra
el tiempo de ese documento. La tendencia es una recta descriptiva de mínimos cuadrados
en segundos/posición; también se muestran diferencias absoluta y porcentual entre
las posiciones 1 y 24. No equivale por sí sola a una prueba de fatiga.

## 5. Indicadores y definiciones

| Indicador | Definición |
|---|---|
| Omisiones marcadas (%) — principal | Omisiones plantadas distintas que el evaluador de la interfaz registró como marcadas / omisiones plantadas × 100. |
| Omisiones corregidas al aprobar (%) | Omisiones detectadas según el resultado final / plantadas × 100. No confundir con la marca durante la revisión. |
| Falsos positivos corregidos (%) | Falsos positivos rechazados correctamente / plantados × 100. |
| Límites corregidos (%) | Límites incorrectos corregidos / plantados × 100. |
| Corrección final (%) | Suma de los tres tipos de errores corregidos al aprobar / total plantado × 100 (sin contar falsas alarmas como errores plantados). |
| Errores residuales | Plantados menos corregidos al aprobar; no incluye nuevas falsas alarmas. |
| Falsas alarmas | Recuento que exporta el evaluador; no una tasa de falsos positivos del clasificador automático. |
| Cobertura del panel (%) | Propuestas distintas abiertas / disponibles × 100. Una apertura no implica lectura ni detección. |
| Aperturas repetidas | Eventos de apertura menos propuestas únicas abiertas. |
| Acciones | Aceptaciones + rechazos + ediciones + marcas de no detectado; las aperturas se cuentan aparte. |
| Tiempo por documento | Entre doc_abierto y aprobado, en segundos; no mide atención activa ni excluye pausas. |
| Hasta el final / después del final | Diferencias temporales respecto a final_alcanzado y aprobado; no miden tiempo de lectura ocular. |
| Duración del estudio | Desde la apertura de la posición 1 hasta la aprobación de la posición 24. Incluye las transiciones y pausas intermedias. Excluye la preparación, la práctica y la exportación. |
| Duración completa de la sesión (CSV) | Último aprobado menos sesion_inicio; incluye práctica, navegación y pausas, según el reloj de la telemetría. No incluye tiempo posterior a la última aprobación. |
| Previa al estudio | Primer doc_abierto menos sesion_inicio; incluye práctica y preparación. |
| Evolución | Tasa de omisiones marcadas en B4 menos B1, en puntos porcentuales. |

El informe muestra la duración del estudio redondeada al segundo. En `participantes.csv`, `duracion_estudio_s` se calcula restando el tiempo del primer `doc_abierto` al del último `aprobado` y convirtiendo los milisegundos a segundos. En `resumen_global.csv`, `duracion_estudio_media_s` es la media de esas duraciones individuales. La suma `tiempo_total_s` incluye solo el tiempo dentro de los documentos. Las columnas anteriores `duracion_sesion_s` y `duracion_sesion_media_s` conservan su significado para mantener la compatibilidad con los informes previos.

Las tasas globales son cocientes de sumas (no promedios de porcentajes por documento).
Cuando el denominador es cero, el dato queda vacío en CSV y se muestra como «—»
en HTML. Las medianas de tiempo son medianas de documentos, no de medias individuales.
El bloque 1 es el primero presentado a cada participante, independientemente de qué
bloque del manifiesto se haya sorteado. La posición 1 no significa documento v01.
Cada bloque contiene 6 omisiones, 3 falsos positivos y 2 límites incorrectos (11 errores).
Los 24 documentos del estudio suman 44 errores plantados por participante.
Los documentos de práctica y reserva quedan excluidos.

Las categorías de identificador se analizan a partir de los eventos con categoría y
`correcto`; los recuentos de acciones no representan entidades únicas ni son tasas
de detección por categoría. El JSONL no registra posiciones de texto, selecciones ni
el identificador de una omisión añadida: no permite reconstruir de forma independiente
la corrección exacta final ni deduplicar marcas por una entidad concreta. Para las
medidas principales se utilizan los agregados exportados por el evaluador, y se
comprueba la coherencia que puede verificarse con el JSONL.

## 6. Análisis estadístico

**Principal:** Wilcoxon de rangos con signo, unilateral (B4 < B1), usando los
pares de tasas de omisiones marcadas por participante. Las diferencias se calculan
como conteos enteros de un máximo de seis omisiones por bloque para evitar errores
de redondeo. Se excluyen diferencias cero, se asignan rangos medios a los empates y
se obtiene la distribución condicional exacta permutando signos mediante programación
dinámica. Se informa W+ (suma de rangos positivos), p, número de pares y pares no
nulos, mediana de la diferencia en puntos porcentuales y correlación biserial por
rangos (negativa = descenso). El contraste usa los pares disponibles.
Si todos los pares son iguales, no se informa p. Con dos pares no nulos, el menor
p unilateral posible es 1/4; con cinco es 1/32 y con siete es 1/128. Si hay
diferencias cero, el número efectivo de pares disminuye.

**Complementario:** modelo logístico binomial de efectos mixtos para el número
de omisiones marcadas de las plantadas, con posición experimental lineal y un
intercepto aleatorio gaussiano por participante. Se centra la posición en 12,5 y se
escala en unidades de seis posiciones. El ajuste maximiza la verosimilitud marginal
mediante cuadratura de Gauss-Hermite fija; se comparan 32 y 64 nodos, varios valores
iniciales y el modelo nulo sin pendiente. Se exportan beta, OR por seis posiciones,
OR por posición, desviación del intercepto aleatorio y contraste bilateral
aproximado de razón de verosimilitudes. No se informa p asintótico si la varianza
aleatoria es prácticamente nula. El modelo se intenta desde dos participantes con
omisiones plantadas, si los datos permiten estimarlo. No se informa como
estimado si hay separación, ausencia de variación, inestabilidad o falta de
convergencia. Con pocos participantes, la varianza entre participantes y el valor p
aproximado pueden ser poco fiables. Es un análisis complementario, no una prueba causal.

El piloto es exploratorio. Con pocos participantes, no interpretar ausencia de
significación como ausencia de cambio. El tiempo puede variar por la dificultad
de los documentos, el aprendizaje, las pausas y otras causas; las gráficas y
asociaciones no identifican por sí mismas fatiga o efecto causal.

Referencia técnica de Wilcoxon: documentación de SciPy
(https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.wilcoxon.html).
El algoritmo exacto aquí implementado usa rangos de SciPy y una distribución de
signos propia para manejar explícitamente los empates y ceros; no fuerza el modo
exacto clásico de SciPy en presencia de estos.

## 7. Archivos generados, por ejecución

| Archivo | Contenido |
|---|---|
| informe.html | Informe interactivo offline, con datos derivados incrustados. |
| resumen_global.csv | Una fila con métricas agregadas y evolución temporal. |
| participantes.csv | Una fila por código, con resultados, tiempos y evolución. |
| bloques.csv | Cuatro filas, por bloque de aparición. |
| bloques_individuales.csv | Cuatro filas por participante. |
| posiciones.csv | 24 filas globales con media, mediana y demás agregados. |
| posiciones_individuales.csv | 24 filas por participante, agrupadas por posición. |
| documentos.csv | 24 filas agrupadas por ID de documento del corpus. |
| detalle_documentos.csv | Una fila por aprobación: agregados originales más tiempos derivados. |
| categorias_acciones.csv | Recuento global e individual de acciones observadas por categoría. |
| estadistica.json | Resultados estadísticos, hipótesis, método, avisos y estado. |
| validacion.csv | Resultado de validación, sin reproducir valores rechazados. |
| graficas/*.png y *.svg | Gráficas estáticas globales e individuales (nombres p001, p002... en orden de código). |

CSV generados: UTF-8 con BOM, coma como separador y punto decimal. Para Excel,
usa Datos > Desde texto/CSV y selecciona coma y la configuración numérica adecuada.
Los datos numéricos de CSV se redondean a seis decimales; el HTML y el JSON
estadístico conservan la precisión del cálculo.

## 8. Privacidad y Git

- Todo se procesa localmente. El informe no descarga bibliotecas, fuentes ni servicios
  externos ni utiliza almacenamiento del navegador. La política CSP restringe
  conexiones desde el HTML.
- Los resultados siguen siendo datos del estudio aunque no contengan texto clínico.
  El HTML, los CSV derivados, gráficas individuales, JSON estadístico y archivos
  originales permanecen privados. No los añadas a GitHub, Pages, logs ni artefactos CI.
- El `.gitignore` dentro de `analisis` excluye toda la entrada y la salida, salvo
  los `.gitkeep`. El archivo de exclusiones de la raíz también cubre las exportaciones con el patrón de nombres del estudio en otras carpetas.
- El archivo .gitignore no cifra, no controla permisos y no elimina versiones ya rastreadas.
  Verifica `git status --short --ignored analisis`, `git ls-files analisis/datos
  analisis/resultados` y `git diff --cached --name-only` antes de hacer commit.
  No uses `git add -f` para archivos ignorados. Conserva copias privadas según
  el protocolo acordado con el tutor; no vincules los códigos a nombres en este módulo.

## 9. Código y pruebas

- `validacion.py`: contrato estricto de CSV/JSONL, contraste con referencia, parejas y diagnósticos.
- `metricas.py`: agregaciones y distribuciones descriptivas.
- `estadistica.py`: Wilcoxon y GLMM.
- `visualizacion.py`: generación de PNG y SVG.
- `informe.py` y `plantilla/`: informe HTML, estilos y controles, sin servidor.
- `demo.py`: simulación de pares de exportación ficticios para pruebas.
- `analizar.py`: orquestación, CLI, exportación y salidas independientes.
- `tests/test_analisis.py`: casos de referencia, rechazo de inconsistencias y cálculos.
- `tests/informe.smoke.cjs`: prueba de navegación, tooltip, imágenes, teclado,
  descargas y ausencia de peticiones externas en Chromium.

## 10. Integración continua

El [workflow del analizador](../.github/workflows/analisis.yml) comprueba las exclusiones y el historial de Git, ejecuta las pruebas de privacidad y análisis, genera una demostración sintética y abre su informe en Chromium. Para repetir los controles locales consulta la [guía de cierre](../docs/cierre_tecnico.md).
