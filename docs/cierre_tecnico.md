# Cierre técnico y privacidad

## Antes de subir cambios

1. Comprueba las exclusiones con `git status --short --ignored analisis`. Conserva las reglas del archivo `.gitignore` de la raíz y de `analisis/.gitignore`.
2. Ejecuta las pruebas de la [guía técnica](guia_tecnica.md). Verifica los modos de estudio y libre, la aprobación y la descarga de los dos archivos. Usa una sesión de prueba fuera de la carpeta de participantes.
3. Comprueba `git status --short` y `git diff`. Revisa especialmente los scripts temporales de integración, ZIP, consentimientos y resultados. Conserva una copia privada antes de retirar archivos locales. No uses git clean -fdx, pues también elimina archivos ignorados.
4. Si el analizador aún no está versionado, añade los archivos de código y pruebas del analizador. Comprueba primero que las reglas están activas. No añadas toda la raíz indiscriminadamente.

Para preparar los cambios de documentación y privacidad desde la raíz

```powershell
git add -- .github/workflows/analisis.yml .gitignore README.md interfaz/README.md analisis/README.md docs/guia_tecnica.md docs/plan_validacion.md docs/cierre_tecnico.md tools/revisar_privacidad.py tools/test_privacidad.py
git diff --cached --name-only
git diff --cached --check
python tools/revisar_privacidad.py
```

Si falta el analizador, añade `git add -- analisis` después de comprobar las exclusiones y vuelve a revisar el índice. En `analisis/datos/` y `analisis/resultados/` solo deberían figurar los marcadores vacíos. Los archivos de telemetría y los informes derivados deben quedar fuera de Git.

## Alcance del control

El script revisa reglas efectivas, rutas del índice y commits alcanzables desde las referencias disponibles en el clon. Busca firmas conocidas al comienzo de los objetos de Git para reconocer CSV, JSONL e informes HTML aunque cambien de nombre. No imprime el contenido ni los identificadores. No abre los datos ignorados del directorio de trabajo. Una copia superficial no permite comprobar todo el historial.

Para actualizar referencias remotas antes de revisar, ejecuta `git fetch --all --tags`. El script no cubre archivos externos, ramas remotas no recuperadas, copias de terceros, adjuntos, ZIP, capturas, informes transformados ni cualquier otro formato desconocido. Una coincidencia requiere revisión local, incluso si se trata de una demostración sintética. El .gitignore no cifra datos ni deja de rastrear archivos ya añadidos.

Si el control falla, detén la publicación. Para retirar del índice un archivo recién añadido usa `git restore --staged -- RUTA` y conserva el original en una ubicación privada. Si se publicó información del estudio, coordina con el tutor la revisión de accesos y la retirada del historial. Borrarla del último commit no elimina copias previas. Mantén consentimientos separados de la telemetría y aplica el plazo de conservación acordado. La interfaz permite guardar archivos de sesión en el equipo. Revisa que la información facilitada al participante describa esa conservación y su finalidad.

## Publicación y versión

Solo tras revisar las rutas, las diferencias y el resultado satisfactorio del control

```powershell
git commit -m "Add analysis CI, privacy checks and technical documentation"
git push origin main
```

En Actions comprueba los tres workflows para el mismo commit. El nuevo workflow usa datos ficticios y no publica informes. El despliegue existente de Pages sigue siendo independiente. Un fallo de CI después del push no impide que el código ya enviado llegue a GitHub. Haz siempre la revisión local antes del push.

Una vez validados los tres workflows, puedes etiquetar opcionalmente el commit de entrega. Verifica primero que HEAD corresponde al commit aprobado y que la etiqueta está disponible.

```powershell
git status --short
git log -1 --oneline
git tag --list v1.0.0
git ls-remote --tags origin refs/tags/v1.0.0
```

Si no existe esa etiqueta y has elegido esa versión

```powershell
git tag -a v1.0.0 -m "SORDINA - versión de entrega del PFG"
git push origin v1.0.0
```

Guarda en la memoria el identificador de la versión efectivamente usada durante el piloto y el de la entrega si son distintos. La etiqueta no cambia las versiones internas que se exportan con la telemetría.
