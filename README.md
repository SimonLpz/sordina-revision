# SORDINA | Revisión humana de textos desidentificados

[Probar la aplicación](https://simonlpz.github.io/sordina-revision/) · [Guía de la interfaz](interfaz/README.md) · [Análisis de resultados](analisis/README.md)

Proyecto Fin de Grado de Ingeniería Telemática de la Universidad Politécnica de Madrid, integrado en el proyecto SORDINA.

La aplicación permite comparar un relato clínico sintético con una propuesta de desidentificación. El revisor puede aceptar, rechazar o editar sustituciones y señalar identificadores que el simulador haya omitido. El estudio piloto examina cómo varían el tiempo de revisión y la detección de errores a lo largo de la sesión.

## Cómo probar la herramienta

Para explorar la interfaz, abre la aplicación publicada y selecciona **Libre**. Puedes elegir cualquiera de los 30 documentos y navegar entre ellos sin introducir un código. Los cambios se descartan al cambiar de documento o finalizar.

En **Estudio**, cada participante introduce el código asignado, completa dos prácticas y revisa 24 documentos en cuatro bloques de seis. El código determina el orden de presentación. Para aprobar cada documento hay que alcanzar el final y cumplir el tiempo mínimo de lectura. Una vez aprobado, no se puede volver atrás.

Al terminar, descarga el CSV de métricas y el JSONL de eventos. Comprueba que se han guardado ambos antes de confirmar el cierre de la sesión.

## Diseño del estudio

El corpus contiene 24 documentos de estudio, 2 de práctica y 4 de reserva. Las propuestas se generan previamente con un simulador. La distribución de errores conocidos permite comparar los bloques aunque cambie el orden de los documentos.

| Tipo de error | Por bloque | Por sesión de estudio |
|---|---:|---:|
| Identificador omitido | 6 | 24 |
| Falso positivo | 3 | 12 |
| Límites incorrectos | 2 | 8 |
| **Total** | **11** | **44** |

El indicador principal es la proporción de omisiones plantadas que el participante marca durante la revisión. El análisis distingue estas marcas de las correcciones que permanecen al aprobar. También describe los tiempos, las acciones, la apertura del panel y las falsas alarmas.

## Ejecutar en local

Entorno de referencia con Git, Python 3.12 y Node.js 22. En PowerShell, desde la raíz de la copia local, ejecuta

```powershell
Set-Location interfaz
python preparar_datos.py
npm.cmd ci
npm.cmd run dev
```

Abre la dirección que muestra Vite. El preparador utiliza el corpus y las propuestas versionadas. Para reproducir las condiciones del piloto, conserva las versiones usadas durante la recogida de datos.

## Generar un informe de demostración

En otra terminal, desde la raíz del repositorio, ejecuta

```powershell
python -m pip install -r analisis/requirements.txt
python analisis/analizar.py --demo
```

Abre el archivo `informe.html` indicado por el programa. La demostración utiliza datos ficticios. La [guía del analizador](analisis/README.md) explica cómo procesar las sesiones reales, interpretar los indicadores y consultar las gráficas.

## Estructura del repositorio

| Ruta | Contenido |
|---|---|
| [corpus/](corpus/) | Plantillas, valores sintéticos, generador y anotaciones de referencia. |
| [simulador/](simulador/) | Propuestas, errores introducidos y distribución de bloques. |
| [interfaz/](interfaz/) | Aplicación web en React y TypeScript, preparación de recursos y pruebas. |
| [analisis/](analisis/) | Validación de exportaciones, métricas, estadística e informes locales. |
| [tests/](tests/) | Pruebas del corpus y el simulador. |
| [tools/](tools/) | Comprobador de privacidad y sus pruebas. |
| [docs/](docs/) | Contrato de datos, guía técnica y procedimiento de entrega. |
| [.github/workflows/](.github/workflows/) | Automatización de las pruebas y el despliegue. |

## Privacidad y publicación

La telemetría registra eventos y métricas asociados al código de sesión. Se excluyen el texto original, el texto revisado y las posiciones de los fragmentos. Los tiempos y los códigos forman parte de los datos del estudio. Mantén las exportaciones, los informes y los consentimientos fuera del repositorio público.

GitHub Pages sirve recursos estáticos, incluidos los documentos sintéticos y los errores de referencia necesarios para evaluar las revisiones. Estos recursos son accesibles desde el navegador. No incorpores documentos clínicos reales a la carpeta pública.

## Pruebas y mantenimiento

Los tres workflows de GitHub Actions funcionan de forma independiente.

| Workflow | Responsabilidad |
|---|---|
| [pruebas.yml](.github/workflows/pruebas.yml) | Valida el corpus, el simulador, la preparación de datos y la interfaz, incluidas las pruebas de navegador. |
| [analisis.yml](.github/workflows/analisis.yml) | Revisa Git, prueba el analizador y comprueba en Chromium un informe de demostración. |
| [deploy.yml](.github/workflows/deploy.yml) | Compila y publica la interfaz en GitHub Pages. |

Comprueba el resultado de los tres para el mismo commit. El despliegue puede completarse aunque falle una prueba.

Consulta el [plan de validación](docs/plan_validacion.md) para conocer la cobertura y la [guía técnica](docs/guia_tecnica.md) para reproducir las pruebas y el [procedimiento de cierre](docs/cierre_tecnico.md) antes de publicar cambios.

## Licencia

Consulta el archivo [LICENSE](LICENSE).
