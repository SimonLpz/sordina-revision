"""Empaqueta el informe como HTML local, datos derivados y recursos relativos."""
import json
from pathlib import Path

PLANTILLA=Path(__file__).resolve().parent/"plantilla"


def generar_informe(destino, metricas, estadistica, diagnosticos, versiones, demo, minimo):
    datos={"metricas":metricas,"estadistica":estadistica,"validacion":diagnosticos,
           "versiones":list(versiones),"demo":demo,"minimo":minimo}
    # Evita que el contenido JSON cierre el elemento script.
    json_seguro=json.dumps(datos,ensure_ascii=False,allow_nan=False).replace("&","\\u0026").replace("<","\\u003c").replace(">","\\u003e")
    html=(PLANTILLA/"informe.html").read_text(encoding="utf-8")
    html=html.replace("/* ESTILOS */",(PLANTILLA/"informe.css").read_text(encoding="utf-8"))
    html=html.replace("/* JAVASCRIPT */",(PLANTILLA/"informe.js").read_text(encoding="utf-8"))
    html=html.replace("__DATOS_JSON__",json_seguro)
    (destino/"informe.html").write_text(html,encoding="utf-8")
