"""Entrada de línea de comandos. Ejecutar desde cualquier directorio."""
import argparse
import csv
import json
import math
from datetime import datetime
from pathlib import Path
import tempfile
import sys

from validacion import cargar_referencia, cargar_sesiones, ErrorValidacion
from metricas import analizar_metricas
from estadistica import analizar_estadistica
from visualizacion import producir_graficas
from informe import generar_informe
from demo import crear_referencia_demo, crear_par_demo

BASE=Path(__file__).resolve().parent


def escribir_csv(path, filas):
    if not filas:
        raise ValueError("No hay filas para exportar.")
    with path.open("w",encoding="utf-8-sig",newline="") as f:
        escritor=csv.DictWriter(f,fieldnames=list(filas[0]))
        escritor.writeheader()
        for fila in filas:
            escritor.writerow({k:round(v,6) if isinstance(v,float) else v for k,v in fila.items()})


def ejecutar(datos, simulador, resultados, minimo, demo=False):
    """Crea un directorio nuevo por ejecución (nunca sobrescribe un informe anterior)."""
    resultados=resultados.resolve()
    datos=datos.resolve()
    simulador=simulador.resolve()
    for entrada in (datos,simulador):
        if resultados==entrada or resultados.is_relative_to(entrada) or entrada.is_relative_to(resultados):
            raise ErrorValidacion("La carpeta de resultados debe estar separada de las entradas.")
    resultados.mkdir(parents=True,exist_ok=True)
    carpeta=Path(tempfile.mkdtemp(prefix=datetime.now().strftime("%Y%m%d_%H%M%S_"),dir=resultados))
    try:
        try:
            referencia=cargar_referencia(simulador)
            sesiones,diagnosticos=cargar_sesiones(datos,referencia,minimo)
        except ErrorValidacion as e:
            sesiones=[]
            diagnosticos=[{"sesion":"Conjunto","estado":"ERROR","detalle":str(e)}]
        escribir_csv(carpeta/"validacion.csv",diagnosticos)
        if not sesiones or any(d["estado"]!="OK" for d in diagnosticos):
            print("Validación fallida. No se ha generado ningún informe de análisis para esta ejecución.")
            print("Diagnóstico:",carpeta/"validacion.csv")
            return 2,carpeta
        print(f"Sesiones válidas: {len(sesiones)} · {len(sesiones)*24} documentos.",flush=True)
        m=analizar_metricas(sesiones)
        e=analizar_estadistica(m)
        for nombre,clave in [("participantes","participantes"),("bloques","bloques"),
                ("bloques_individuales","bloques_individuales"),("posiciones","posiciones"),
                ("posiciones_individuales","posiciones_individuales"),("documentos","documentos"),
                ("detalle_documentos","detalle"),("categorias_acciones","categorias_acciones")]:
            escribir_csv(carpeta/f"{nombre}.csv",m[clave])
        escribir_csv(carpeta/"resumen_global.csv",[m["global"]])
        (carpeta/"estadistica.json").write_text(json.dumps(e,ensure_ascii=False,indent=2,allow_nan=False),encoding="utf-8")
        print("Generando gráficas PNG/SVG e informe local…",flush=True)
        producir_graficas(m,carpeta/"graficas")
        generar_informe(carpeta,m,e,diagnosticos,sesiones[0].versiones,demo,minimo)
        print("Informe:",carpeta/"informe.html")
        return 0,carpeta
    except Exception:
        # El CSV de diagnóstico validado sigue disponible. El informe HTML solo
        # se escribe una vez terminadas las exportaciones y todas las gráficas.
        print("Ejecución interrumpida; los archivos parciales no constituyen un informe completo.",file=sys.stderr)
        raise


def main():
    parser=argparse.ArgumentParser(description="SORDINA · análisis local de telemetría")
    parser.add_argument("--datos",type=Path,default=BASE/"datos",help="Carpeta con pares CSV y JSONL")
    parser.add_argument("--simulador",type=Path,default=BASE.parent/"simulador",help="Referencia original del corpus")
    parser.add_argument("--resultados",type=Path,default=BASE/"resultados",help="Carpeta raíz de salida, privada")
    parser.add_argument("--minimo-segundos",type=float,default=15.0,help="Tiempo mínimo de lectura de la versión utilizada (defecto 15)")
    parser.add_argument("--demo",action="store_true",help="Solo datos ficticios; no lee entradas reales")
    args=parser.parse_args()
    if not math.isfinite(args.minimo_segundos) or args.minimo_segundos<0:
        parser.error("El tiempo mínimo debe ser finito y no negativo.")
    try:
        if args.demo:
            with tempfile.TemporaryDirectory(prefix="sordina_demo_") as tmp:
                t=Path(tmp)
                ref=crear_referencia_demo(t/"simulador")
                for i in range(1,17):
                    crear_par_demo(ref,t/"datos",f"DEMO{i:03}",800+i,minimo=args.minimo_segundos)
                codigo,_=ejecutar(t/"datos",t/"simulador",args.resultados/"demo",args.minimo_segundos,True)
        else:
            codigo,_=ejecutar(args.datos,args.simulador,args.resultados/"estudio",args.minimo_segundos)
        return codigo
    except ErrorValidacion as e:
        print("Error:",e,file=sys.stderr)
        return 2


if __name__=="__main__":
    sys.exit(main())
