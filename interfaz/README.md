# SORDINA — Interfaz (fase 1)

Primera entrega de desarrollo, no apta para realizar el estudio todavía.

## Instalación en el repositorio

Extrae la carpeta `interfaz` en la raíz de `sordina-revision`, al lado de `corpus`, `simulador`, `tests` y `docs`. No sustituye ni modifica esos directorios. Necesitas Node.js (recomendado 22 LTS) y npm. Desde PowerShell, en la raíz:

```powershell
cd interfaz
python preparar_datos.py
npm install
npm run dev
```

Abre la URL que muestre Vite (habitualmente http://localhost:5173). Prueba un código ficticio como `TEST01`. No introduzcas nombres. Pulsa Iniciar sesión, Empezar y comprueba la primera práctica. Puedes pulsar los fragmentos de ambos cuadros para consultar el panel, cerrarlo con X o pulsando fuera, y probar el scroll. Volver al inicio es un control de desarrollo, no se permitirá durante el estudio real.

`preparar_datos.py` utiliza los documentos y propuestas existentes; no ejecuta `generar.py` ni `simular.py`. Copia 26 textos, 26 propuestas y el manifiesto a `public/datos/`. No modifica originales. Vuelve a ejecutarlo si actualizas los datos. Esta carpeta derivada no se incluye en Git por defecto. Los datos se sirven como archivos estáticos y no se envían resultados a ningún backend.

Para comprobar la compilación:

```powershell
npm run build
npm run preview
```

El resultado está en `dist/`. No se debe publicar esta fase como versión de estudio. Vite usa un servidor local de archivos para desarrollo, no un backend de revisión. Para la publicación en GitHub Pages será necesario preparar los datos antes de compilar.

## Implementado

- Cabecera, logotipos locales y estilo a partir de los bocetos.
- Inicio con código de sesión (validación sintáctica, sin autenticación ni almacenamiento persistente), modo estudio y modo libre indicado como pendiente.
- Instrucciones provisionales y carga de la primera práctica real.
- Adaptador del contrato v0 con índices Unicode; propuestas en ambos cuadros; panel lateral consultable con campos bloqueados, sin confianza; scroll proporcional bidireccional.
- Algoritmo determinista para ordenar los cuatro bloques y sus documentos desde el código, todavía sin recorrer el estudio completo.
- Datos copiados localmente desde las salidas del simulador.

## Siguiente fase

Implementar decisiones, edición con selección y guardado, adición, solapamientos, criterio de lectura, progreso irreversible, práctica completa y estudio. Después telemetría, exportación, pantalla final, accesibilidad y tests de extremo a extremo/privacidad. El modo libre se implementará después de la lógica del estudio. Los botones Añadir y Aprobar están deliberadamente deshabilitados. Las instrucciones deben validarse con el tutor antes de usar la aplicación con participantes. La longitud/formato del código (4–24 letras, dígitos o guiones) es provisional. La imagen UPM procede del boceto y se puede reemplazar por un recurso oficial de mejor resolución.

No se incluyen `node_modules`, `dist`, ni el corpus generado. Conserva `package-lock.json` cuando `npm install` lo cree en tu equipo.
