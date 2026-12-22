"""Contrato de exportación v0.1. Lectura estricta y contraste con el simulador."""
from __future__ import annotations

import csv
import json
import math
import re
from dataclasses import dataclass
from pathlib import Path

COLUMNAS = (
    "sesion doc posicion bloque tiempo_documento_s tiempo_hasta_aprobar_s "
    "omisiones_plantadas omisiones_marcadas omisiones_detectadas "
    "falsos_positivos_plantados falsos_positivos_rechazados "
    "limites_incorrectos_plantados limites_incorrectos_corregidos falsas_alarmas "
    "spans_propuestos spans_abiertos spans_abiertos_unicos spans_aceptados "
    "spans_rechazados spans_editados no_detectados_marcados"
).split()
TIPOS = ("NOMBRE", "EDAD", "FECHA", "LOCALIDAD", "CENTRO", "PROFESION", "CONTACTO", "ID")
PLANTADOS = ("omisiones_plantadas", "falsos_positivos_plantados", "limites_incorrectos_plantados")
CLASES = ("omisiones", "falsos_positivos", "limites_incorrectos")
TOTALES_BLOQUE = (6, 3, 2)
DOCS = {f"v{i:02}" for i in range(1, 25)}
CODIGO = re.compile(r"[A-Za-z0-9]{4,16}", re.ASCII)
VERSION = re.compile(r"[A-Za-z0-9._-]{1,32}", re.ASCII)
SPAN = re.compile(r"s[1-9][0-9]*", re.ASCII)
NOMBRE_ARCHIVO = re.compile(r"sordina_([A-Za-z0-9]{4,16})_(metricas\.csv|eventos\.jsonl)", re.ASCII)
CAMPOS_BASE = {"evento", "sesion", "t_ms"}
CAMPOS_DOC = {"doc", "posicion", "bloque"}
CAMPOS = {
    "sesion_inicio": {"version_interfaz", "version_corpus"},
    "doc_abierto": set(), "final_alcanzado": set(), "aprobado": set(),
    "span_abierto": {"span", "tipo"},
    "span_aceptado": {"span", "tipo", "correcto"},
    "span_rechazado": {"span", "tipo", "correcto"},
    "span_editado": {"span", "tipo", "correcto"},
    "no_detectado_marcado": {"tipo", "correcto"},
}
RECUENTOS = {
    "spans_abiertos": "span_abierto", "spans_aceptados": "span_aceptado",
    "spans_rechazados": "span_rechazado", "spans_editados": "span_editado",
    "no_detectados_marcados": "no_detectado_marcado",
}


class ErrorValidacion(ValueError):
    """Mensaje sin texto libre ni contenido de campos rechazados."""


def exigir(condicion, mensaje):
    if not condicion:
        raise ErrorValidacion(mensaje)


def entero(x):
    return type(x) is int and x >= 0


def tiempo_valido(x):
    return type(x) in (int, float) and math.isfinite(x) and x >= 0


def sin_duplicados(pares):
    objeto = {}
    for clave, valor in pares:
        exigir(clave not in objeto, "JSON con clave duplicada.")
        objeto[clave] = valor
    return objeto


def cargar_json(texto):
    def constante(_):
        raise ErrorValidacion("JSON con constante no finita.")
    return json.loads(texto, object_pairs_hook=sin_duplicados, parse_constant=constante)


def json_archivo(ruta):
    return cargar_json(ruta.read_text(encoding="utf-8-sig"))


@dataclass
class Referencia:
    bloques: list
    documentos: dict


def cargar_referencia(carpeta: Path) -> Referencia:
    """Lee únicamente los JSON de referencia del simulador, nunca los .txt."""
    try:
        m = json_archivo(carpeta / "bloques.json")
        bloques = m["bloques"]
        exigir(type(bloques) is list and len(bloques) == 4, "Manifiesto: se esperaban cuatro bloques.")
        exigir(all(type(b) is list and len(b) == 6 for b in bloques), "Manifiesto: bloques de seis documentos.")
        ids = [d for b in bloques for d in b]
        exigir(all(type(d) is str for d in ids) and set(ids) == DOCS and len(set(ids)) == 24,
               "Manifiesto: documentos de estudio incorrectos o duplicados.")
        documentos = {}
        for d in sorted(DOCS):
            p = json_archivo(carpeta / "propuestas" / f"{d}.propuesta.json")
            e = json_archivo(carpeta / "errores" / f"{d}.errores.json")
            exigir(p["document_id"] == d and p["schema_version"] == "0.1" and e["document_id"] == d and e["uso"] == "estudio",
                   f"Referencia {d}: contrato o documento incorrecto.")
            spans = p["spans"]
            exigir(type(spans) is list and all(type(s) is dict and type(s.get("id")) is str and SPAN.fullmatch(s["id"])
                   and s.get("type") in TIPOS for s in spans), f"Referencia {d}: propuesta inválida.")
            span_ids = {s["id"] for s in spans}
            exigir(len(span_ids) == len(spans), f"Referencia {d}: propuestas duplicadas.")
            exigir(all(type(e[k]) is list for k in CLASES), f"Referencia {d}: lista de errores inválida.")
            errores_id = [s["id"] for k in CLASES[1:] for s in e[k]]
            exigir(all(type(x) is str for x in errores_id) and len(errores_id) == len(set(errores_id))
                   and set(errores_id) <= span_ids, f"Referencia {d}: errores no corresponden a propuestas.")
            exigir(all(type(s) is dict and s.get("type") in TIPOS for s in e["omisiones"]),
                   f"Referencia {d}: categorías de omisión inválidas.")
            documentos[d] = {**{k: len(e[c]) for k, c in zip(PLANTADOS, CLASES)},
                            "spans_propuestos": len(spans), "span_ids": span_ids}
        for b in bloques:
            exigir(tuple(sum(documentos[d][k] for d in b) for k in PLANTADOS) == TOTALES_BLOQUE,
                   "Referencia: distribución de errores distinta del protocolo (6/3/2).")
        return Referencia(bloques, documentos)
    except ErrorValidacion:
        raise
    except (OSError, UnicodeError, ValueError, KeyError, TypeError, AttributeError) as exc:
        raise ErrorValidacion("No se pudo leer la referencia del simulador. Comprueba los JSON versionados.") from exc


def leer_csv(ruta: Path, codigo: str) -> list[dict]:
    filas = []
    with ruta.open(encoding="utf-8-sig", newline="") as f:
        lector = csv.reader(f, strict=True)
        exigir(next(lector, None) == COLUMNAS, "CSV: la cabecera no coincide con los 21 campos autorizados.")
        for i, valores in enumerate(lector, 1):
            exigir(i <= 24 and len(valores) == len(COLUMNAS), f"CSV: fila {i} incompleta o sobrante.")
            fila = dict(zip(COLUMNAS, valores))
            exigir(fila["sesion"] == codigo and fila["doc"] in DOCS, f"CSV: sesión o documento inválidos en fila {i}.")
            for k in COLUMNAS[2:]:
                v = fila[k]
                if k.startswith("tiempo_"):
                    exigir(bool(re.fullmatch(r"[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?", v, re.ASCII)), f"CSV: tiempo no numérico en fila {i}.")
                    n = float(v)
                    exigir(math.isfinite(n), f"CSV: tiempo no finito en fila {i}.")
                else:
                    exigir(bool(re.fullmatch(r"[0-9]+", v, re.ASCII)), f"CSV: entero inválido en fila {i}, campo {k}.")
                    n = int(v)
                fila[k] = n
            exigir(fila["posicion"] == i and fila["bloque"] == (i-1)//6+1, f"CSV: posición o bloque no válidos en fila {i}.")
            filas.append(fila)
    exigir(len(filas) == 24 and {f["doc"] for f in filas} == DOCS, "CSV: deben existir los 24 documentos una única vez.")
    return filas


def leer_eventos(ruta: Path, codigo: str) -> list[dict]:
    eventos = []
    anterior = -1
    with ruta.open(encoding="utf-8-sig") as f:
        for i, linea in enumerate(f, 1):
            try:
                e = cargar_json(linea)
            except (ValueError, RecursionError):
                raise ErrorValidacion(f"JSONL: línea {i} no válida.") from None
            exigir(type(e) is dict and type(e.get("evento")) is str and e["evento"] in CAMPOS,
                   f"JSONL: evento desconocido en línea {i}.")
            t = e["evento"]
            campos = CAMPOS_BASE | CAMPOS[t] | (CAMPOS_DOC if t != "sesion_inicio" else set())
            exigir(set(e) == campos, f"JSONL: campos ausentes o no autorizados en línea {i}.")
            exigir(e["sesion"] == codigo and tiempo_valido(e["t_ms"]) and e["t_ms"] >= anterior,
                   f"JSONL: sesión o marca temporal inválida en línea {i}.")
            anterior = e["t_ms"]
            if t == "sesion_inicio":
                exigir(i == 1 and e["t_ms"] == 0 and all(type(e[k]) is str and VERSION.fullmatch(e[k])
                       for k in ("version_interfaz", "version_corpus")), "JSONL: inicio o versiones inválidos.")
            else:
                exigir(type(e["doc"]) is str and e["doc"] in DOCS and entero(e["posicion"]) and 1 <= e["posicion"] <= 24
                       and entero(e["bloque"]) and e["bloque"] == (e["posicion"]-1)//6+1,
                       f"JSONL: contexto documental inválido en línea {i}.")
            if "span" in e:
                exigir(type(e["span"]) is str and SPAN.fullmatch(e["span"]), f"JSONL: identificador de propuesta inválido en línea {i}.")
            if "tipo" in e:
                exigir(type(e["tipo"]) is str and e["tipo"] in TIPOS, f"JSONL: categoría inválida en línea {i}.")
            if "correcto" in e:
                exigir(type(e["correcto"]) is bool, f"JSONL: resultado no booleano en línea {i}.")
            eventos.append(e)
    exigir(bool(eventos) and eventos[0]["evento"] == "sesion_inicio", "JSONL: falta el inicio de sesión.")
    return eventos


@dataclass
class Sesion:
    codigo: str
    filas: list[dict]
    eventos: list[dict]
    versiones: tuple[str, str]
    previa_s: float
    total_s: float


def validar_par(csv_path, jsonl_path, codigo, referencia: Referencia, minimo=15.0) -> Sesion:
    exigir(bool(CODIGO.fullmatch(codigo)), "Código de sesión inválido.")
    try:
        filas = leer_csv(csv_path, codigo)
        eventos = leer_eventos(jsonl_path, codigo)
        # Permutar tanto los bloques como los documentos dentro de cada bloque es válido.
        esperados = {frozenset(b) for b in referencia.bloques}
        observados = {frozenset(f["doc"] for f in filas if f["bloque"] == b) for b in range(1, 5)}
        exigir(esperados == observados, "CSV: los bloques no corresponden al manifiesto del simulador.")
        cursor = 1
        for f in filas:
            d, pos, b = f["doc"], f["posicion"], f["bloque"]
            ref = referencia.documentos[d]
            def comprobar(ok, msg):
                exigir(ok, f"{d} (posición {pos}): {msg}")
            comprobar(all(f[k] == ref[k] for k in (*PLANTADOS, "spans_propuestos")), "recuentos plantados no coinciden con la referencia.")
            for k, total in (("omisiones_marcadas", PLANTADOS[0]), ("omisiones_detectadas", PLANTADOS[0]),
                             ("falsos_positivos_rechazados", PLANTADOS[1]), ("limites_incorrectos_corregidos", PLANTADOS[2])):
                comprobar(f[k] <= f[total], f"{k} excede su denominador.")
            comprobar(f["falsas_alarmas"] <= f["spans_propuestos"] + f["no_detectados_marcados"], "falsas alarmas fuera de rango.")
            grupo = []
            while cursor < len(eventos) and eventos[cursor].get("posicion") == pos:
                grupo.append(eventos[cursor])
                cursor += 1
            comprobar(bool(grupo) and grupo[0]["evento"] == "doc_abierto" and grupo[-1]["evento"] == "aprobado",
                      "falta apertura o aprobación, o secuencia incorrecta.")
            comprobar(all(e["doc"] == d and e["bloque"] == b for e in grupo), "contexto de eventos incoherente.")
            comprobar(all(sum(e["evento"] == k for e in grupo) == 1 for k in ("doc_abierto", "final_alcanzado", "aprobado")),
                      "apertura, final o aprobación ausentes o repetidos.")
            comprobar(all(e.get("span", "") in ref["span_ids"] for e in grupo if "span" in e), "evento con propuesta ajena al documento.")
            for k, evento in RECUENTOS.items():
                comprobar(f[k] == sum(e["evento"] == evento for e in grupo), f"CSV y JSONL difieren en {k}.")
            unicos = len({e["span"] for e in grupo if e["evento"] == "span_abierto"})
            comprobar(f["spans_abiertos_unicos"] == unicos <= f["spans_propuestos"], "aperturas únicas incoherentes.")
            comprobar(f["omisiones_marcadas"] <= f["no_detectados_marcados"], "más omisiones marcadas que acciones de marcado.")
            duracion = (grupo[-1]["t_ms"] - grupo[0]["t_ms"])/1000
            comprobar(duracion + 0.001 >= minimo, "aprobación por debajo del tiempo mínimo configurado.")
            comprobar(all(abs(f[k] - duracion) <= 0.001000001 for k in ("tiempo_documento_s", "tiempo_hasta_aprobar_s")),
                      "tiempos CSV y JSONL no coinciden.")
            fin = next(e["t_ms"] for e in grupo if e["evento"] == "final_alcanzado")
            f["tiempo_hasta_final_s"] = (fin - grupo[0]["t_ms"])/1000
            f["tiempo_despues_final_s"] = (grupo[-1]["t_ms"] - fin)/1000
        exigir(cursor == len(eventos), "JSONL: eventos sobrantes o secuencia fuera de orden.")
        v = eventos[0]
        return Sesion(codigo, filas, eventos, (v["version_interfaz"], v["version_corpus"]),
                      eventos[1]["t_ms"]/1000, eventos[-1]["t_ms"]/1000)
    except ErrorValidacion:
        raise
    except (OSError, UnicodeError, ValueError, TypeError, OverflowError, csv.Error):
        raise ErrorValidacion("No se pudo leer el par CSV/JSONL; formato, codificación o valores inválidos.") from None


def cargar_sesiones(datos: Path, referencia: Referencia, minimo=15.0):
    """Devuelve sesiones y diagnósticos. No excluye silenciosamente pares incompletos."""
    exigir(datos.is_dir(), "No existe la carpeta de datos.")
    pares, diagnosticos = {}, []
    for ruta in sorted(datos.rglob("*")):
        if not ruta.is_file() or ruta.suffix.lower() not in (".csv", ".jsonl"):
            continue
        m = NOMBRE_ARCHIVO.fullmatch(ruta.name)
        if not m:
            diagnosticos.append({"sesion": "Archivo sin código válido", "estado": "ERROR", "detalle": "CSV/JSONL con nombre no admitido; revisar la carpeta de entrada."})
            continue
        codigo, tipo = m.groups()
        p = pares.setdefault(codigo, {})
        p.setdefault(tipo, []).append(ruta)
    sesiones = []
    for codigo, p in sorted(pares.items()):
        try:
            exigir(sum(c.casefold() == codigo.casefold() for c in pares) == 1, "Código duplicado con distinta capitalización.")
            exigir(set(p) == {"metricas.csv", "eventos.jsonl"} and all(len(v) == 1 for v in p.values()),
                   "Falta un archivo del par o hay exportaciones duplicadas.")
            s = validar_par(p["metricas.csv"][0], p["eventos.jsonl"][0], codigo, referencia, minimo)
            sesiones.append(s)
            diagnosticos.append({"sesion": codigo, "estado": "OK", "detalle": "24 documentos, bloques, referencia, campos, secuencia, tiempos y recuentos coherentes."})
        except ErrorValidacion as exc:
            diagnosticos.append({"sesion": codigo, "estado": "ERROR", "detalle": str(exc)})
    if len({s.versiones for s in sesiones}) > 1:
        diagnosticos.append({"sesion": "Conjunto", "estado": "ERROR", "detalle": "Hay versiones diferentes de interfaz/corpus. Analiza versiones por separado."})
        sesiones = []
    if not pares and not diagnosticos:
        diagnosticos.append({"sesion": "Conjunto", "estado": "ERROR", "detalle": "No hay pares CSV/JSONL en la carpeta."})
    return sesiones, diagnosticos
