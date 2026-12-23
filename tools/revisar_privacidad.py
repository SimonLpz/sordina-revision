"""Comprueba rutas y formatos de telemetría en Git sin imprimir códigos ni contenido."""
import re
import subprocess
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parents[1]
PRIVADAS = ("analisis/datos/", "analisis/resultados/")
PRUEBAS = ("analisis/datos/ejemplo.bin", "analisis/resultados/x/informe.html",
           "sordina_DEMO001_metricas.csv", "otra/sordina_DEMO001_eventos.jsonl")


def git(base, *args, entrada=None):
    return subprocess.run(["git", *args], cwd=base, input=entrada,
                          stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                          check=True).stdout


def sensible(ruta):
    nombre = ruta.lower()
    if nombre.startswith(PRIVADAS):
        return nombre not in {d+".gitkeep" for d in PRIVADAS}
    return bool(re.search(r"(^|/)sordina_[^/]+_(metricas|eventos)( \(\d+\))?\.(csv|jsonl)$", nombre))


def formato(datos):
    inicio = datos[:8192].decode("utf-8-sig", "ignore").lstrip()
    linea = inicio.splitlines()[0] if inicio else ""
    return (linea.startswith("sesion,doc,posicion,bloque,tiempo_documento_s,") or
            (linea.startswith("{") and '"sesion_inicio"' in linea and '"t_ms"' in linea
             and '"version_corpus"' in linea) or
            ("SORDINA · Análisis" in inicio and inicio.lower().startswith("<!doctype html") and "/* ESTILOS */" not in inicio))


def revisar(base=BASE):
    if Path(git(base,"rev-parse","--show-toplevel").decode().strip()).resolve()!=base.resolve():
        raise ValueError("Ejecuta la comprobación en la raíz correcta.")
    problemas=[]
    if git(base,"rev-parse","--is-shallow-repository").strip()==b"true":
        problemas.append("Historial incompleto. Usa un clon completo para la revisión.")
    ignorados=set(git(base,"check-ignore","--no-index","-z","--stdin",
                       entrada=b"".join(x.encode()+b"\0" for x in PRUEBAS)).split(b"\0")) if any(
        subprocess.run(["git","check-ignore","--no-index","-q",x],cwd=base).returncode==0
        for x in PRUEBAS) else set()
    if not all(x.encode() in ignorados for x in PRUEBAS):
        problemas.append("Faltan reglas de exclusión para entradas, resultados o exportaciones.")
    indice=git(base,"ls-files","-s","-z").split(b"\0")
    rutas=set()
    blobs=set()
    for registro in filter(None,indice):
        meta,ruta=registro.split(b"\t",1)
        modo,oid,etapa=meta.split()
        if etapa!=b"0":
            problemas.append("Hay conflictos en el índice.")
        if modo==b"160000":
            continue
        ruta=ruta.decode("utf-8","replace")
        rutas.add(ruta)
        blobs.add(oid)
        if ruta in [d+".gitkeep" for d in PRIVADAS] and git(base,"cat-file","-s",oid.decode()).strip()!=b"0":
            problemas.append("Un marcador .gitkeep contiene datos.")
    historial=git(base,"log","--all","--format=","--name-only","--no-renames","-z")
    rutas.update(x.decode("utf-8","replace").lstrip("\n") for x in historial.split(b"\0") if x)
    n=sum(sensible(r) for r in rutas)
    if n:
        problemas.append(f"Rutas privadas en el índice o historial local: {n}. Revisa en privado antes de subir.")
    # Examina también las versiones antiguas de archivos con nombres diferentes.
    objetos=git(base,"rev-list","--objects","--all","--no-object-names").splitlines()
    ids=set(objetos)|blobs
    if ids:
        info=git(base,"cat-file","--batch-check=%(objectname) %(objecttype) %(objectsize)",
                 entrada=b"\n".join(ids)+b"\n")
        candidatos=[]
        for linea in info.splitlines():
            oid,tipo,tam=linea.split()
            if tipo==b"blob" and int(tam)>0:
                candidatos.append(oid)
        detectados=0
        with subprocess.Popen(["git","cat-file","--batch"],cwd=base,stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE,stderr=subprocess.DEVNULL) as proc:
            for oid in candidatos:
                proc.stdin.write(oid+b"\n")
                proc.stdin.flush()
                cab=proc.stdout.readline().split()
                restante=int(cab[2])
                inicio=proc.stdout.read(min(restante,8192))
                restante-=len(inicio)
                while restante:
                    trozo=proc.stdout.read(min(restante,65536))
                    if not trozo:
                        raise ValueError("Objeto Git incompleto.")
                    restante-=len(trozo)
                if proc.stdout.read(1)!=b"\n":
                    raise ValueError("Respuesta de Git inválida.")
                if formato(inicio):
                    detectados+=1
            proc.stdin.close()
            if proc.wait()!=0:
                raise ValueError("No se pudieron leer todos los objetos.")
        if detectados:
            problemas.append(f"Versiones compatibles con exportaciones o informes en Git: {detectados}.")
    return problemas


if __name__=="__main__":
    try:
        problemas=revisar()
    except (OSError,ValueError,subprocess.CalledProcessError,IndexError):
        sys.exit("Comprobación incompleta. Revisa Git, la ubicación y el estado del repositorio.")
    for aviso in problemas:
        print(aviso)
    if problemas:
        sys.exit(1)
    print("OK. Exclusiones activas. No se detectaron rutas ni formatos privados conocidos en el índice o historial disponible.")
