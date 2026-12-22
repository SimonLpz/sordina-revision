"""Datos completamente ficticios para probar el analizador, nunca datos piloto."""
import csv
import json
import random
import math
from pathlib import Path
from validacion import COLUMNAS, TIPOS, cargar_referencia


def escribir_json(ruta, datos):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(json.dumps(datos, ensure_ascii=False), encoding="utf-8")


def crear_referencia_demo(destino):
    bloques = [[f"v{i:02}" for i in range(b*6+1,b*6+7)] for b in range(4)]
    escribir_json(destino/"bloques.json", {"bloques":bloques,"practica":["v25","v26"],"reserva":["v27","v28","v29","v30"]})
    for bloque in bloques:
        for i,d in enumerate(bloque):
            spans = [{"id":f"s{j}","type":TIPOS[(j-1)%8]} for j in range(1,9)]
            escribir_json(destino/"propuestas"/f"{d}.propuesta.json", {"document_id":d,"schema_version":"0.1","spans":spans})
            escribir_json(destino/"errores"/f"{d}.errores.json", {"document_id":d,"uso":"estudio",
                "omisiones":[{"type":TIPOS[i%8]}],
                "falsos_positivos":[{"id":"s1"}] if i<3 else [],
                "limites_incorrectos":[{"id":"s2"}] if i<2 else []})
    return cargar_referencia(destino)


def crear_par_demo(ref, datos, codigo, semilla, perfil="variable", minimo=15):
    rng = random.Random(semilla)
    datos.mkdir(parents=True,exist_ok=True)
    bloques = [list(b) for b in ref.bloques]
    rng.shuffle(bloques)
    for b in bloques: rng.shuffle(b)
    orden = [d for b in bloques for d in b]
    filas = []
    eventos = [{"evento":"sesion_inicio","sesion":codigo,"t_ms":0,"version_interfaz":"demo-1","version_corpus":"demo-1"}]
    t = 60000+rng.randint(0,20000)
    habilidad = rng.gauss(0,1.3)
    for pos,d in enumerate(orden,1):
        bloque = (pos-1)//6+1
        ctx = {"sesion":codigo,"doc":d,"posicion":pos,"bloque":bloque}
        refd = ref.documentos[d]
        f = {**ctx, **{k:0 for k in COLUMNAS[4:]}, **{k:v for k,v in refd.items() if k != "span_ids"}}
        duracion = round(max(minimo+5, 65-1.6*pos+rng.gauss(0,9)+habilidad*2)*1000)
        acciones = []
        def accion(nombre,span=None,tipo=None,correcto=None):
            ev = {"evento":nombre}
            if span is not None: ev["span"]=span
            if tipo is not None: ev["tipo"]=tipo
            if correcto is not None: ev["correcto"]=correcto
            acciones.append(ev)
        p = 1/(1+math.exp(-(1.6+habilidad-.07*pos)))
        def acierto(prob):
            return perfil=="perfecto" or (perfil!="vacio" and rng.random()<prob)
        if acierto(p):
            f["omisiones_marcadas"]=f["omisiones_detectadas"]=f["no_detectados_marcados"]=1
            accion("no_detectado_marcado",tipo=TIPOS[(int(d[1:])-1)%6],correcto=True)
        if refd["falsos_positivos_plantados"] and acierto(.75):
            accion("span_abierto","s1",TIPOS[0])
            accion("span_rechazado","s1",TIPOS[0],True)
            f["spans_rechazados"]=f["falsos_positivos_rechazados"]=1
        if refd["limites_incorrectos_plantados"] and acierto(.65):
            accion("span_abierto","s2",TIPOS[1])
            accion("span_editado","s2",TIPOS[1],True)
            f["spans_editados"]=f["limites_incorrectos_corregidos"]=1
        if perfil=="variable" and rng.random()<.7:
            accion("span_abierto","s3",TIPOS[2])
            accion("span_aceptado","s3",TIPOS[2],True)
            f["spans_aceptados"]=1
            if rng.random()<.25: accion("span_abierto","s3",TIPOS[2])
        if perfil=="variable" and rng.random()<.12:
            accion("no_detectado_marcado",tipo=TIPOS[3],correcto=False)
            f["no_detectados_marcados"]+=1
            f["falsas_alarmas"]+=1
        aperturas=[e["span"] for e in acciones if e["evento"]=="span_abierto"]
        f["spans_abiertos"]=len(aperturas)
        f["spans_abiertos_unicos"]=len(set(aperturas))
        eventos.append({**ctx,"evento":"doc_abierto","t_ms":t})
        for i,ev in enumerate(acciones,1):
            eventos.append({**ctx,**ev,"t_ms":t+int(.7*duracion*i/(len(acciones)+1))})
        eventos.append({**ctx,"evento":"final_alcanzado","t_ms":t+int(.8*duracion)})
        eventos.append({**ctx,"evento":"aprobado","t_ms":t+duracion})
        f["tiempo_documento_s"]=f["tiempo_hasta_aprobar_s"]=duracion/1000
        filas.append(f)
        t+=duracion+rng.randint(100,300)
    a=datos/f"sordina_{codigo}_metricas.csv"
    b=datos/f"sordina_{codigo}_eventos.jsonl"
    with a.open("w",encoding="utf-8",newline="") as g:
        w=csv.DictWriter(g,fieldnames=COLUMNAS);w.writeheader();w.writerows(filas)
    b.write_text("\n".join(json.dumps(e) for e in eventos)+"\n",encoding="utf-8")
    return a,b
