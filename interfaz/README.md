# SORDINA | Interfaz de revisión

[Aplicación publicada](https://simonlpz.github.io/sordina-revision/) · [Proyecto](../README.md) · [Guía técnica](../docs/guia_tecnica.md)

La interfaz muestra el documento sintético original a la izquierda y la propuesta desidentificada a la derecha. El panel lateral permite revisar los identificadores y sus categorías.

## Revisar un documento

1. Pulsa sobre un identificador resaltado para localizarlo en los visores y abrir el panel.
2. Acepta la propuesta si es correcta, recházala si el fragmento no debe ocultarse o edita sus límites o categoría.
3. Si falta un identificador, selecciona el fragmento del original y utiliza **Añadir**. Comprueba la categoría y el resultado en la propuesta.
4. Revisa el documento completo antes de aprobar. Las propuestas sin decisión explícita se conservan.

| Función | Estudio | Libre |
|---|---|---|
| Acceso | Código de sesión | Selección directa |
| Documentos | 2 prácticas y 24 documentos de estudio | 30 documentos disponibles |
| Navegación | Secuencial, sin volver a un documento aprobado | Anterior, siguiente y selección |
| Finalización | Final del documento y tiempo mínimo | Sin exigencia de tiempo ni de desplazamiento |
| Registros | Exportación al terminar el estudio | Sin telemetría del estudio |

## Guardar los resultados

Al finalizar el estudio, solicita las dos descargas. Si el navegador bloquea una, utiliza el botón individual del cuadro de diálogo. Confirma la finalización cuando hayas verificado que ambos archivos están guardados.

- `sordina_CODIGO_metricas.csv` contiene una fila por documento de estudio aprobado.
- `sordina_CODIGO_eventos.jsonl` contiene los eventos autorizados en orden temporal.

Los documentos de práctica quedan fuera de las métricas de estudio. Evita recargar o cerrar la pestaña antes de descargar los registros. Al confirmar el cierre se eliminan de la aplicación los datos de la sesión. Los archivos que ya hayas descargado permanecen en el equipo.

Consulta el [procedimiento de análisis local](../analisis/README.md).

## Desarrollo local

Utiliza Python 3.12 y Node.js 22 como entorno de referencia. Desde la raíz del repositorio en PowerShell

```powershell
Set-Location interfaz
python preparar_datos.py
npm.cmd ci
npm.cmd run dev
```

Abre la dirección que muestra Vite. Detén el servidor con Ctrl+C. El archivo `package.json` está en `interfaz/`, por lo que los comandos npm se ejecutan desde esa carpeta.

El preparador valida y copia a `public/datos/` el manifiesto, los 30 textos, las 30 propuestas y los 24 archivos de errores del estudio. En una preparación limpia se generan 85 archivos. No guardes allí las exportaciones de participantes.

## Compilación y vista previa

Desde `interfaz/` ejecuta

```powershell
npm.cmd run build
npm.cmd run preview
```

El comando de compilación comprueba los tipos y genera la versión estática en `dist/`. La vista previa sirve esa versión localmente.

## Pruebas

Con las dependencias y los recursos preparados, ejecuta desde `interfaz/`

```powershell
python -m unittest discover -s tests -p "test_preparar_datos.py" -v
node scripts/probar-unitarias.cjs
npm.cmd exec -- playwright install chromium
npm.cmd exec -- playwright test --config=playwright.config.cjs
```

La instalación de Chromium se necesita al preparar el entorno o cuando cambia la versión requerida por Playwright. Las pruebas de navegador cubren los recorridos de estudio y modo libre, la adaptación a distintas resoluciones, la accesibilidad automática y la detección de fugas mediante cadenas ficticias.

## Organización del código

- `src/App.tsx` coordina las pantallas y la sesión.
- `src/componentes/` contiene las vistas, el visor de documentos y los controles de revisión.
- `src/logica/` gestiona la carga, el orden experimental, la revisión, la evaluación, las métricas, la telemetría y la exportación.
- `src/estilos/` reúne la presentación, las animaciones y la adaptación a pantalla.
- `tests/` contiene las pruebas unitarias, de preparación y de navegador.

Antes de publicar cambios consulta la [guía de privacidad](../docs/cierre_tecnico.md).
