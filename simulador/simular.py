import json
import random
import re
from pathlib import Path


# ============================================================
# CONFIGURACIÓN DEL SIMULADOR
# ============================================================

BASE = Path(__file__).resolve().parent
DOCUMENTOS = BASE.parent / "corpus" / "documentos"
SALIDA = BASE

SEMILLA = 42
SCHEMA_VERSION = "0.1"
ENGINE_VERSION = "simulador-0.1"
ESTRATEGIA = "enmascarar"

BLOQUES = 4
DOCUMENTOS_POR_BLOQUE = 6

# Cantidades totales de errores en los 24 documentos del estudio.
OMISIONES = 24
FALSOS_POSITIVOS = 12
LIMITES_INCORRECTOS = 8

# Errores por documento fuera del estudio (no cuentan en los totales).
ERRORES_PRACTICA = {"omisiones": 1, "falsos_positivos": 1, "limites_incorrectos": 1}
ERRORES_RESERVA = {"omisiones": 1, "falsos_positivos": 1, "limites_incorrectos": 1}

# Documentos redactados por cada "profesional"
PROFESIONALES = {
    1: ["v01", "v02", "v03", "v04"],
    2: ["v05", "v06", "v07", "v08"],
    3: ["v09", "v10", "v11", "v12"],
    4: ["v13", "v14", "v15", "v16"],
    5: ["v17", "v18", "v19", "v20"],
    6: ["v21", "v22", "v23", "v24"],
}

TIPOS = ("NOMBRE", "EDAD", "FECHA", "LOCALIDAD", "CENTRO", "PROFESION", "CONTACTO", "ID")

# Palabras genéricas que el detector podría confundir con entidades.
# Solo se usan si aparecen en el texto y no pisan ningún span real.
CANDIDATOS_FP = {
    "PROFESION": ("trabajo", "actividad", "tarea", "tareas", "ejercicio", "ocupación", "estudio"),
    "CENTRO": ("consulta", "sesión", "oficina", "casa", "domicilio", "centro", "entorno"),
    "FECHA": ("día", "semana", "semanas", "mañana", "tarde", "noche", "tiempo", "momento"),
    "CONTACTO": ("contacto", "teléfono", "correo", "llamada", "mensaje", "mensajes"),
    "EDAD": ("años", "meses", "minutos", "horas"),
}


# ============================================================
# LECTURA DEL CORPUS Y VALIDACIONES
# ============================================================

def se_solapan(a, b):
    """Los intervalos [start, end) pueden tocarse, pero no solaparse."""
    return a["start"] < b["end"] and b["start"] < a["end"]


def validar_spans(texto, spans, documento):
    anterior = 0
    for span in sorted(spans, key=lambda s: s["start"]):
        inicio, fin = span["start"], span["end"]
        if type(inicio) is not int or type(fin) is not int:
            raise ValueError(f"{documento}: los índices deben ser enteros.")
        if not 0 <= inicio < fin <= len(texto) or inicio < anterior:
            raise ValueError(f"{documento}: intervalo inválido o solapado: {span}")
        if span["type"] not in TIPOS or not texto[inicio:fin].strip():
            raise ValueError(f"{documento}: tipo desconocido o fragmento vacío.")
        anterior = fin


def cargar_corpus(carpeta=DOCUMENTOS):
    """Lee cada original y su verdad, conservando los saltos de línea."""
    corpus = {}
    for archivo in sorted(Path(carpeta).glob("*.verdad.json")):
        verdad = json.loads(archivo.read_text(encoding="utf-8-sig"))
        doc = verdad["document_id"]
        if archivo.name != f"{doc}.verdad.json" or doc in corpus:
            raise ValueError(f"Identificador de documento inválido: {archivo.name}")
        texto = (Path(carpeta) / f"{doc}.txt").read_bytes().decode("utf-8")
        spans = sorted(verdad["spans"], key=lambda s: s["start"])
        validar_spans(texto, spans, doc)
        if verdad["uso"] not in ("estudio", "practica", "reserva"):
            raise ValueError(f"{doc}: uso desconocido.")
        corpus[doc] = {"texto": texto, "spans": spans, "uso": verdad["uso"]}

    esperados = {f"v{i:02d}": "estudio" if i <= 24 else "practica" if i <= 26 else "reserva"
                 for i in range(1, 31)}
    if {doc: datos["uso"] for doc, datos in corpus.items()} != esperados:
        raise ValueError("El corpus debe contener v01-v24 de estudio, v25-v26 de práctica y v27-v30 de reserva.")
    return corpus


def errores_por_bloque():
    """Divide los totales del estudio sin redondear ni perder errores."""
    totales = {"omisiones": OMISIONES, "falsos_positivos": FALSOS_POSITIVOS,
               "limites_incorrectos": LIMITES_INCORRECTOS}
    if BLOQUES <= 0 or DOCUMENTOS_POR_BLOQUE <= 0:
        raise ValueError("El número de bloques y documentos debe ser positivo.")
    for tipo, cantidad in totales.items():
        if type(cantidad) is not int or cantidad < 0 or cantidad % BLOQUES:
            raise ValueError(f"{tipo}: debe ser un entero no negativo divisible entre {BLOQUES}.")
    return {tipo: cantidad // BLOQUES for tipo, cantidad in totales.items()}


# ============================================================
# DISTRIBUCIÓN DE LOS DOCUMENTOS DEL ESTUDIO
# ============================================================

def crear_bloques(corpus, rng):
    """Reparte un documento de cada profesional en cada bloque."""
    estudio = {doc for doc, datos in corpus.items() if datos["uso"] == "estudio"}
    asignados = [doc for grupo in PROFESIONALES.values() for doc in grupo]
    if (len(PROFESIONALES) != DOCUMENTOS_POR_BLOQUE
            or any(len(grupo) != BLOQUES for grupo in PROFESIONALES.values())
            or len(asignados) != len(set(asignados)) or set(asignados) != estudio):
        raise ValueError("La distribución de profesionales no coincide con los documentos del estudio.")

    bloques = [[] for _ in range(BLOQUES)]
    for profesional in sorted(PROFESIONALES):
        documentos = PROFESIONALES[profesional].copy()
        rng.shuffle(documentos)
        for indice, doc in enumerate(documentos):
            bloques[indice].append(doc)
    return bloques


# ============================================================
# GENERACIÓN DE LOS TRES TIPOS DE ERROR
# ============================================================

def recortar_span(texto, span, rng):
    """Devuelve un intervalo incompleto de una entidad de varias palabras."""
    fragmento = texto[span["start"]:span["end"]]
    palabras = list(re.finditer(r"\S+", fragmento))
    if len(palabras) < 2:
        return None
    nuevo = span.copy()
    # Dejamos fuera la primera o la última palabra completa.
    if rng.choice([True, False]):
        nuevo["start"] += palabras[1].start()
    else:
        nuevo["end"] = span["start"] + palabras[-2].end()
    return nuevo


def candidatos_falsos_positivos(texto, verdad):
    """Busca palabras normales fuera de TODOS los identificadores reales."""
    candidatos = []
    for tipo, palabras in CANDIDATOS_FP.items():
        patron = r"\b(?:" + "|".join(re.escape(p) for p in palabras) + r")\b"
        for coincidencia in re.finditer(patron, texto, re.IGNORECASE):
            span = {"start": coincidencia.start(), "end": coincidencia.end(), "type": tipo}
            if not any(se_solapan(span, real) for real in verdad):
                candidatos.append(span)
    return candidatos


def plantar_errores(documentos, corpus, cantidades, rng):
    """Selecciona errores para un bloque completo o para un documento auxiliar."""
    for tipo, cantidad in cantidades.items():
        if type(cantidad) is not int or cantidad < 0:
            raise ValueError(f"Cantidad de {tipo} inválida: {cantidad}")

    referencias = [(doc, indice) for doc in documentos
                   for indice in range(len(corpus[doc]["spans"]))]
    elegibles_limites = [(doc, indice) for doc, indice in referencias
                         if len(corpus[doc]["texto"][corpus[doc]["spans"][indice]["start"]:
                                                    corpus[doc]["spans"][indice]["end"]].split()) >= 2]
    # Primero elegimos límites, porque no todos los identificadores se pueden recortar.
    if cantidades["limites_incorrectos"] > len(elegibles_limites):
        raise ValueError(f"{documentos}: no hay suficientes entidades para recortar.")
    limites = set(rng.sample(elegibles_limites, cantidades["limites_incorrectos"]))
    disponibles = [ref for ref in referencias if ref not in limites]
    if cantidades["omisiones"] > len(disponibles):
        raise ValueError(f"{documentos}: no hay suficientes entidades para omitir.")
    omisiones = set(rng.sample(disponibles, cantidades["omisiones"]))

    # Nunca se toma un falso positivo de una entidad real, aunque haya sido omitida.
    candidatos = [(doc, span) for doc in documentos for span in
                  candidatos_falsos_positivos(corpus[doc]["texto"], corpus[doc]["spans"])]
    rng.shuffle(candidatos)
    falsos = {doc: [] for doc in documentos}
    pendientes = cantidades["falsos_positivos"]
    for doc, span in candidatos:
        if pendientes == 0:
            break
        if not any(se_solapan(span, otro) for otro in falsos[doc]):
            falsos[doc].append(span)
            pendientes -= 1
    if pendientes:
        raise ValueError(f"{documentos}: no hay suficientes candidatos a falso positivo.")

    resultados = {}
    for doc in documentos:
        texto = corpus[doc]["texto"]
        detecciones = []
        errores = {"document_id": doc, "uso": corpus[doc]["uso"],
                   "omisiones": [], "falsos_positivos": [], "limites_incorrectos": []}
        for indice, real in enumerate(corpus[doc]["spans"]):
            ref = (doc, indice)
            if ref in omisiones:
                errores["omisiones"].append(real.copy())
            elif ref in limites:
                detecciones.append((recortar_span(texto, real, rng), "limite", real))
            else:
                detecciones.append((real.copy(), "correcto", None))
        for falso in falsos[doc]:
            detecciones.append((falso, "falso_positivo", None))

        # Los identificadores s1, s2... se asignan por posición en el original.
        # La confianza sigue la misma distribución en aciertos y errores.
        spans = []
        for numero, (span, clase, real) in enumerate(sorted(detecciones, key=lambda d: d[0]["start"]), 1):
            identificador = f"s{numero}"
            propuesta = {"id": identificador, **span,
                         "confidence": round(rng.uniform(0.75, 0.99), 2),
                         "strategy": ESTRATEGIA, "replacement": f"[{span['type']}]"}
            spans.append(propuesta)
            if clase == "falso_positivo":
                errores["falsos_positivos"].append({"id": identificador, **span})
            elif clase == "limite":
                errores["limites_incorrectos"].append({"id": identificador,
                                                        "verdad": real.copy(), "propuesta": span.copy()})
        validar_spans(texto, spans, doc)
        propuesta = {"schema_version": SCHEMA_VERSION, "engine_version": ENGINE_VERSION,
                     "document_id": doc, "spans": spans}
        resultados[doc] = {"propuesta": propuesta, "errores": errores}
    return resultados


# ============================================================
# SIMULACIÓN COMPLETA Y EXPORTACIÓN
# ============================================================

def simular(corpus, semilla=SEMILLA):
    """Genera resultados en memoria: misma entrada y semilla, misma salida."""
    if ESTRATEGIA != "enmascarar":
        raise ValueError("El estudio solo admite la estrategia enmascarar.")
    rng = random.Random(semilla)
    cantidades = errores_por_bloque()
    bloques = crear_bloques(corpus, rng)
    practica = sorted(doc for doc, datos in corpus.items() if datos["uso"] == "practica")
    reserva = sorted(doc for doc, datos in corpus.items() if datos["uso"] == "reserva")
    resultados = {}
    for bloque in bloques:
        resultados.update(plantar_errores(bloque, corpus, cantidades, rng))
    for doc in practica:
        resultados.update(plantar_errores([doc], corpus, ERRORES_PRACTICA, rng))
    for doc in reserva:
        resultados.update(plantar_errores([doc], corpus, ERRORES_RESERVA, rng))
    # La interfaz solo necesita conocer los grupos, no regenerarlos.
    manifiesto = {"bloques": bloques, "practica": practica, "reserva": reserva}
    return resultados, manifiesto


def guardar_json(ruta, contenido):
    ruta.write_bytes((json.dumps(contenido, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))


def exportar(resultados, manifiesto, carpeta=SALIDA):
    carpeta = Path(carpeta)
    propuestas = carpeta / "propuestas"
    errores = carpeta / "errores"
    propuestas.mkdir(parents=True, exist_ok=True)
    errores.mkdir(parents=True, exist_ok=True)
    for doc, datos in sorted(resultados.items()):
        guardar_json(propuestas / f"{doc}.propuesta.json", datos["propuesta"])
        guardar_json(errores / f"{doc}.errores.json", datos["errores"])
    guardar_json(carpeta / "bloques.json", manifiesto)


def mostrar_resumen(resultados, manifiesto):
    for numero, bloque in enumerate(manifiesto["bloques"], 1):
        cantidades = {tipo: sum(len(resultados[doc]["errores"][tipo]) for doc in bloque)
                      for tipo in errores_por_bloque()}
        print(f"Bloque {numero}: {', '.join(bloque)}")
        print(f"  Omisiones: {cantidades['omisiones']} | Falsos positivos: {cantidades['falsos_positivos']}"
              f" | Límites incorrectos: {cantidades['limites_incorrectos']}")
    print(f"\nGeneradas {len(resultados)} propuestas y {len(resultados)} registros de errores.")
    print("Distribución guardada en bloques.json.")


def main():
    corpus = cargar_corpus()
    resultados, manifiesto = simular(corpus)
    exportar(resultados, manifiesto)
    mostrar_resumen(resultados, manifiesto)


if __name__ == "__main__":
    main()
