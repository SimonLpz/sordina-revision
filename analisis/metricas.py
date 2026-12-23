"""Agregaciones descriptivas; una fila por documento y participante."""
from __future__ import annotations

from collections import defaultdict
from statistics import mean, median, stdev
import numpy as np

from validacion import TIPOS, COLUMNAS, PLANTADOS

CONTEOS = COLUMNAS[6:]
ACIERTO = ("omisiones_detectadas", "falsos_positivos_rechazados", "limites_incorrectos_corregidos")
ACCIONES = ("spans_aceptados", "spans_rechazados", "spans_editados", "no_detectados_marcados")


def porcentaje(n, d):
    return 100 * n / d if d else None


def distribucion(xs):
    xs = list(xs)
    if not xs:
        return {k: None for k in ("media", "mediana", "desviacion", "q1", "q3", "minimo", "maximo")}
    q1, q3 = np.percentile(xs, [25, 75])
    return {"media": mean(xs), "mediana": median(xs), "desviacion": stdev(xs) if len(xs) > 1 else None,
            "q1": float(q1), "q3": float(q3), "minimo": min(xs), "maximo": max(xs)}


def resumir(filas):
    filas = list(filas)
    c = {k: sum(f[k] for f in filas) for k in CONTEOS}
    plantados = sum(c[k] for k in PLANTADOS)
    corregidos = sum(c[k] for k in ACIERTO)
    tiempos = distribucion(f["tiempo_documento_s"] for f in filas)
    return {
        "documentos": len(filas), "participantes": len({f["sesion"] for f in filas}),
        **c, "errores_plantados": plantados, "errores_corregidos": corregidos,
        "errores_residuales": plantados-corregidos,
        "tasa_omisiones_marcadas_pct": porcentaje(c["omisiones_marcadas"], c["omisiones_plantadas"]),
        "tasa_omisiones_final_pct": porcentaje(c["omisiones_detectadas"], c["omisiones_plantadas"]),
        "tasa_fp_pct": porcentaje(c["falsos_positivos_rechazados"], c["falsos_positivos_plantados"]),
        "tasa_limites_pct": porcentaje(c["limites_incorrectos_corregidos"], c["limites_incorrectos_plantados"]),
        "tasa_correccion_pct": porcentaje(corregidos, plantados),
        "panel_pct": porcentaje(c["spans_abiertos_unicos"], c["spans_propuestos"]),
        "aperturas_repetidas": c["spans_abiertos"] - c["spans_abiertos_unicos"],
        "acciones": sum(c[k] for k in ACCIONES),
        "documentos_sin_acciones": sum(not any(f[k] for k in ACCIONES) for f in filas),
        "documentos_sin_panel": sum(f["spans_abiertos"] == 0 for f in filas),
        "tiempo_total_s": sum(f["tiempo_documento_s"] for f in filas),
        **{f"tiempo_{k}_s": v for k, v in tiempos.items()},
        "tiempo_hasta_final_medio_s": mean(f["tiempo_hasta_final_s"] for f in filas),
        "tiempo_despues_final_medio_s": mean(f["tiempo_despues_final_s"] for f in filas),
        "tiempo_hasta_aprobar_medio_s": mean(f["tiempo_hasta_aprobar_s"] for f in filas),
    }


def agrupar(filas, clave):
    grupos = defaultdict(list)
    for f in filas:
        grupos[f[clave]].append(f)
    return [{clave: k, **resumir(v)} for k, v in sorted(grupos.items())]


def por_categoria(sesiones):
    # No confundir acciones correctas con omisiones únicas corregidas.
    salida = []
    for nivel, codigo, ss in [("global", "", sesiones), *[("participante", s.codigo, [s]) for s in sesiones]]:
        eventos = [e for s in ss for e in s.eventos if "tipo" in e]
        for tipo in TIPOS:
            t = [e for e in eventos if e["tipo"] == tipo]
            acciones = [e for e in t if "correcto" in e]
            salida.append({"nivel": nivel, "sesion": codigo, "tipo": tipo,
                           "aperturas": sum(e["evento"] == "span_abierto" for e in t),
                           "acciones": len(acciones), "correctas": sum(e["correcto"] for e in acciones),
                           "incorrectas": sum(not e["correcto"] for e in acciones),
                           "marcaciones": sum(e["evento"] == "no_detectado_marcado" for e in acciones),
                           "marcaciones_correctas": sum(e["evento"] == "no_detectado_marcado" and e["correcto"] for e in acciones)})
    return salida


def analizar_metricas(sesiones):
    filas = [f for s in sesiones for f in s.filas]
    globales = resumir(filas)
    particip, bloques_ind, posiciones_ind = [], [], []
    for s in sesiones:
        fs = s.filas
        b = agrupar(fs, "bloque")
        p = agrupar(fs, "posicion")
        r = resumir(fs)
        delta = b[3]["tasa_omisiones_marcadas_pct"] - b[0]["tasa_omisiones_marcadas_pct"]
        t0, t1 = fs[0]["tiempo_documento_s"], fs[-1]["tiempo_documento_s"]
        # El validador garantiza inicio, apertura del primer documento y aprobación del último.
        duracion_estudio = (s.eventos[-1]["t_ms"] - s.eventos[1]["t_ms"]) / 1000
        particip.append({"sesion": s.codigo, **r, "eventos": len(s.eventos),
                         "duracion_estudio_s": duracion_estudio, "duracion_sesion_s": s.total_s, "previa_estudio_s": s.previa_s,
                         "transiciones_s": max(0.0, duracion_estudio-r["tiempo_total_s"]),
                         "tiempo_posicion_1_s": t0, "tiempo_posicion_24_s": t1,
                         "cambio_tiempo_posicion_s": t1-t0, "cambio_tiempo_posicion_pct": porcentaje(t1-t0,t0),
                         "pendiente_tiempo_s_por_posicion": float(np.polyfit(range(1,25), [f["tiempo_documento_s"] for f in fs], 1)[0]),
                         "cambio_tiempo_bloque_pct": porcentaje(b[3]["tiempo_media_s"]-b[0]["tiempo_media_s"],b[0]["tiempo_media_s"]),
                         "omisiones_b1_pct": b[0]["tasa_omisiones_marcadas_pct"], "omisiones_b4_pct": b[3]["tasa_omisiones_marcadas_pct"],
                         "cambio_omisiones_pp": delta, "evolucion": "Mejora" if delta > 0 else "Empeora" if delta < 0 else "Igual"})
        bloques_ind.extend({"sesion": s.codigo, **x} for x in b)
        posiciones_ind.extend({"sesion": s.codigo, **x} for x in p)
    globales.update({"eventos": sum(len(s.eventos) for s in sesiones),
                     "duracion_estudio_media_s": mean(p["duracion_estudio_s"] for p in particip),
                     "duracion_sesion_media_s": mean(s.total_s for s in sesiones),
                     "previa_estudio_media_s": mean(s.previa_s for s in sesiones),
                     "mejoran": sum(p["evolucion"] == "Mejora" for p in particip),
                     "empeoran": sum(p["evolucion"] == "Empeora" for p in particip),
                     "iguales": sum(p["evolucion"] == "Igual" for p in particip)})
    posiciones = agrupar(filas, "posicion")
    t0, t1 = posiciones[0]["tiempo_media_s"], posiciones[-1]["tiempo_media_s"]
    globales.update({"tiempo_posicion_1_s": t0, "tiempo_posicion_24_s": t1,
                     "cambio_tiempo_posicion_s": t1-t0, "cambio_tiempo_posicion_pct": porcentaje(t1-t0,t0),
                     "pendiente_tiempo_s_por_posicion": float(np.polyfit(range(1,25), [p["tiempo_media_s"] for p in posiciones], 1)[0])})
    return {"global": globales, "participantes": particip, "bloques": agrupar(filas, "bloque"),
            "bloques_individuales": bloques_ind, "posiciones": posiciones,
            "posiciones_individuales": posiciones_ind, "documentos": agrupar(filas, "doc"),
            "detalle": filas, "categorias_acciones": por_categoria(sesiones)}
