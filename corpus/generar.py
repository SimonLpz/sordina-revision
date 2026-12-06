import csv
import json
import random
import re
from pathlib import Path


BASE = Path(__file__).resolve().parent
CSV = BASE / "VALORES.csv"
PLANTILLAS = BASE / "plantillas"
DOCUMENTOS = BASE / "documentos"
SEMILLA = 42

# Correspondencia entre marcadores y columnas del CSV.
COLUMNAS = {
    "EDAD": "EDAD",
    "FECHA": "FECHA",
    "LOCALIDAD": "LOCALIDAD",
    "CENTRO": "CENTROS",
    "PROFESION": "PROFESION",
    "CONTACTO": "CONTACTO",
    "ID": "ID",
}


# Categorización del tipo de {CENTRO} dependiendo de su uso en las plantillas
CENTROS_PLANTILLA = {
    1: ["trabajo"], 2: ["trabajo"], 3: ["trabajo"], 4: ["trabajo"],
    5: ["trabajo"], 6: ["trabajo"], 7: ["trabajo"],
    8: ["trabajo", "trabajo"], 9: ["colegio"],
    10: ["hospital", "salud"], 11: ["trabajo"],
    12: ["trabajo", "colegio"],
    13: ["trabajo"], 14: ["trabajo"], 15: ["trabajo"], 16: ["trabajo"],
    17: [], 18: ["trabajo"], 19: ["trabajo"], 20: ["colegio"],
    21: [], 22: ["trabajo"], 23: ["trabajo", "trabajo"], 24: [],
    25: ["trabajo"], 26: [],
}

# Tipo de contacto según su orden de aparición en cada plantilla.
# "cualquiera" permite tanto teléfonos como correos electrónicos.
CONTACTOS_PLANTILLA = {
    1: ["cualquiera"], 2: ["cualquiera"], 3: ["cualquiera"], 4: ["cualquiera"],
    5: [], 6: ["telefono"], 7: [], 8: ["cualquiera"],
    9: [], 10: ["telefono"], 11: [], 12: ["cualquiera"],
    13: ["telefono"], 14: ["correo"], 15: ["telefono"],
    16: ["correo", "telefono"], 17: ["telefono", "correo"],
    18: ["correo"], 19: ["telefono"], 20: ["correo"],
    21: ["correo"], 22: ["telefono"], 23: ["correo"],
    24: ["telefono", "correo"],
    25: ["correo"], 26: ["telefono"],
}

# Profesiones del CSV que permiten trabajar a distancia con un ordenador.
PROFESIONES_TELETRABAJO = [
    "analista de datos", "especialista de marketing", "responsable de RRHH",
    "ingeniera de telecomunicaciones", "diseñadora gráfica", "programadora",
    "contable", "asesora financiera",
]

# Concordancia del género del trabajo dependiendo de nombre utilizado
PROFESIONES_GENERO = {
    "agente inmobiliaria": ("agente inmobiliario", "agente inmobiliaria"),
    "auxiliar administrativo": ("auxiliar administrativo", "auxiliar administrativa"),
    "tecnica de mantenimiento": ("técnico de mantenimiento", "técnica de mantenimiento"),
    "ingeniera de telecomunicaciones": ("ingeniero de telecomunicaciones", "ingeniera de telecomunicaciones"),
    "diseñadora gráfica": ("diseñador gráfico", "diseñadora gráfica"),
    "programadora": ("programador", "programadora"),
    "arquitecta": ("arquitecto", "arquitecta"),
    "dependiente": ("dependiente", "dependienta"),
    "enfermera": ("enfermero", "enfermera"),
    "mecanica": ("mecánico", "mecánica"),
    "carpintera": ("carpintero", "carpintera"),
    "fontanera": ("fontanero", "fontanera"),
    "cocinera": ("cocinero", "cocinera"),
    "repartidora": ("repartidor", "repartidora"),
    "operaria de almacén": ("operario de almacén", "operaria de almacén"),
    "veterinaria": ("veterinario", "veterinaria"),
    "farmaceutica": ("farmacéutico", "farmacéutica"),
    "asesora financiera": ("asesor financiero", "asesora financiera"),
    "fotógrafa": ("fotógrafo", "fotógrafa"),
    "tecnica de laboratorio": ("técnico de laboratorio", "técnica de laboratorio"),
}


def cargar_valores():
    with open(CSV, encoding="utf-8-sig", newline="") as archivo:
        lector = csv.DictReader(archivo, delimiter=";")
        valores = {columna: [] for columna in lector.fieldnames}
        for fila in lector:
            for columna in valores:
                texto = (fila[columna] or "").strip()
                if texto:
                    valores[columna].append(texto)

    necesarias = ["HOMBRES", "MUJERES", "APELLIDOS"] + list(COLUMNAS.values())
    for columna in necesarias:
        if not valores.get(columna):
            raise ValueError(f"La columna {columna} no existe o está vacía.")
    # Se ordenan los centros en función de como están separados en el CSV
    centros = valores["CENTROS"]
    if len(centros) != 40:
        raise ValueError("Se esperaban 40 centros, en cuatro grupos de 10.")
    valores["hospital"] = centros[0:10]
    valores["salud"] = centros[10:20]
    valores["colegio"] = centros[20:30]
    valores["empresa"] = centros[30:40]
    # Separamos contactos usando @, sin depender de su posición en el CSV.
    valores["correo"] = [c for c in valores["CONTACTO"] if "@" in c]
    valores["telefono"] = [c for c in valores["CONTACTO"] if "@" not in c]
    if not valores["correo"] or not valores["telefono"]:
        raise ValueError("El CSV debe contener teléfonos y correos electrónicos.")
    return valores

# Adapta el género de la profesión al género de la persona atendida.
def adaptar_profesion(profesion, genero):
    profesion = profesion.lower()
    masculino, femenino = PROFESIONES_GENERO.get(profesion, (profesion, profesion))
    return masculino if genero == "HOMBRES" else femenino

# Selección del tipo de centro en función del trabajo de la persona.
def centro_de_trabajo(profesion):
    if profesion == "docente":
        return "colegio"
    if profesion in ("enfermero", "enfermera", "auxiliar de enfermería",
                     "fisioterapeuta", "logopeda", "terapeuta",
                     "técnico de laboratorio", "técnica de laboratorio"):
        return random.choice(["hospital", "salud"])
    if profesion == "higienista dental":
        return "salud"
    return "empresa"

# Añade un artículo en función de si el centro lo necesita.
def añadir_articulo(texto, categoria):
    if categoria == "empresa":
        return texto

    # Evitamos duplicar un artículo que ya aparezca en la plantilla.
    if re.search(r"\b(el|del|al)\s+$", texto, re.IGNORECASE):
        return texto
    # Las preposiciones de y a se contraen con el artículo el.
    if re.search(r"\bde $", texto):
        return texto[:-3] + "del "
    if re.search(r"\ba $", texto):
        return texto[:-2] + "al "
    return texto + "el "

# Selección de valores.
def elegir_valor(tipo, valores, ids_disponibles, genero):
    if tipo == "NOMBRE":
        nombre = random.choice(valores[genero])
        apellidos = random.sample(valores["APELLIDOS"], 2)
        return " ".join([nombre] + apellidos).title()

    if tipo == "ID":
        # Cada historia recibe un identificador distinto.
        if not ids_disponibles:
            raise ValueError("No hay suficientes identificadores distintos en el CSV.")
        return ids_disponibles.pop()

    return random.choice(valores[COLUMNAS[tipo]])


def generar_documento(plantilla, valores, ids_disponibles, numero_plantilla):
    texto = ""
    spans = []
    anterior = 0

    # En la plantilla 6 aparece «instalada», por lo que el paciente es mujer.
    genero = "MUJERES" if numero_plantilla == 6 else random.choice(["HOMBRES", "MUJERES"])
    # En la plantilla 11 el primer nombre es otra persona, no el paciente.
    nombre_paciente = 2 if numero_plantilla == 11 else 1
    numero_nombre = 0
    numero_centro = 0
    # La plantilla 23 no tiene {PROFESION}, pero el trabajo interno
    # se elige entre profesiones que permiten teletrabajar.
    profesiones = valores["PROFESION"]
    if numero_plantilla == 23:
        profesiones = [p for p in profesiones if p in PROFESIONES_TELETRABAJO]
        if not profesiones:
            raise ValueError("No hay profesiones compatibles con el teletrabajo en el CSV.")
    profesion = adaptar_profesion(random.choice(profesiones), genero)
    # Para el teletrabajo, ambos centros son la misma empresa.
    categoria_trabajo = "empresa" if numero_plantilla == 23 else centro_de_trabajo(profesion)
    centro_trabajo = random.choice(valores[categoria_trabajo])
    categorias = CENTROS_PLANTILLA[numero_plantilla]
    if plantilla.count("{CENTRO}") != len(categorias):
        raise ValueError("Ha cambiado el número de centros de la plantilla. Revisa CENTROS_PLANTILLA.")
    centros_usados = []
    localidades_usadas = []
    numero_contacto = 0
    contactos = CONTACTOS_PLANTILLA[numero_plantilla]
    if plantilla.count("{CONTACTO}") != len(contactos):
        raise ValueError("Ha cambiado el número de contactos. Revisa CONTACTOS_PLANTILLA.")

    for marcador in re.finditer(r"\{([^{}]+)\}", plantilla):
        tipo = marcador.group(1)
        if tipo != "NOMBRE" and tipo not in COLUMNAS:
            raise ValueError(f"Marcador desconocido: {tipo}")

        texto += plantilla[anterior:marcador.start()]

        # Insertamos el valor y anotamos su intervalo [start, end).
        if tipo == "NOMBRE":
            numero_nombre += 1
            genero_nombre = genero if numero_nombre == nombre_paciente else random.choice(["HOMBRES", "MUJERES"])
            valor = elegir_valor(tipo, valores, ids_disponibles, genero_nombre)
        elif tipo == "PROFESION":
            valor = profesion
        elif tipo == "LOCALIDAD" and numero_plantilla in (6, 24):
            # Origen y destino deben ser distintos en una mudanza o viaje.
            disponibles = [l for l in valores["LOCALIDAD"] if l not in localidades_usadas]
            valor = random.choice(disponibles)
            localidades_usadas.append(valor)
        elif tipo == "CONTACTO":
            clase = contactos[numero_contacto]
            numero_contacto += 1
            if clase == "cualquiera":
                valor = random.choice(valores["CONTACTO"])
            else:
                valor = random.choice(valores[clase])
        elif tipo == "CENTRO":
            categoria = categorias[numero_centro]
            numero_centro += 1
            if categoria == "trabajo":
                # El mismo lugar de trabajo se reutiliza en las plantillas 8 y 23.
                valor = centro_trabajo
            else:
                disponibles = [c for c in valores[categoria] if c != centro_trabajo and c not in centros_usados]
                valor = random.choice(disponibles)
            centros_usados.append(valor)
            # Añadimos el artículo antes de calcular start (no se anota en .verdad.json).
            categoria_real = categoria_trabajo if categoria == "trabajo" else categoria
            texto = añadir_articulo(texto, categoria_real)
        else:
            valor = elegir_valor(tipo, valores, ids_disponibles, genero)
        start = len(texto)
        texto += valor
        end = len(texto)
        spans.append({"start": start, "end": end, "type": tipo})

        anterior = marcador.end()

    texto += plantilla[anterior:]
    return texto, spans


def main():
    random.seed(SEMILLA)
    valores = cargar_valores()
    archivos = sorted(PLANTILLAS.glob("*.txt"))
    if len(archivos) != 26:
        raise ValueError(f"Se esperaban 26 plantillas, pero se encontraron {len(archivos)}.")
    if [int(a.name.split("_")[0]) for a in archivos] != list(range(1, 27)):
        raise ValueError("Las plantillas deben estar numeradas del 01 al 26.")

    # v01-v24: estudio, una plantilla distinta por documento.
    # v25-v26: práctica, dos plantillas exclusivas.
    # v27-v30: reserva, cuatro plantillas distintas del estudio reutilizadas.
    estudio = archivos[:24]
    practica = archivos[24:26]
    reserva = random.sample(estudio, 4)

    # Asociamos cada plantilla a la finalidad del documento que genera.
    seleccion = [(archivo, "estudio") for archivo in estudio]
    seleccion += [(archivo, "practica") for archivo in practica]
    seleccion += [(archivo, "reserva") for archivo in reserva]

    ids_disponibles = list(dict.fromkeys(valores["ID"]))
    random.shuffle(ids_disponibles)

    # Validamos todos los documentos antes de escribir ningún fichero.
    resultados = []
    for numero, (archivo, uso) in enumerate(seleccion, start=1):
        plantilla = archivo.read_text(encoding="utf-8-sig")
        numero_plantilla = int(archivo.name.split("_")[0])
        texto, spans = generar_documento(plantilla, valores, ids_disponibles, numero_plantilla)
        document_id = f"v{numero:02d}"

        palabras = len(texto.split())
        # Las notas de práctica son más cortas; estudio y reserva mantienen
        # el intervalo original de 200 a 300 palabras.
        minimo, maximo = (120, 199) if uso == "practica" else (200, 300)
        if not minimo <= palabras <= maximo or not 8 <= len(spans) <= 12:
            raise ValueError(
                f"{archivo.name} ({uso}): {palabras} palabras, {len(spans)} identificadores. "
                "Revisa la plantilla."
            )

        verdad = {"document_id": document_id, "uso": uso, "spans": spans}
        resultados.append((document_id, texto, verdad, archivo.name))

    DOCUMENTOS.mkdir(exist_ok=True)
    for document_id, texto, verdad, nombre_plantilla in resultados:
        # UTF-8 y saltos LF para mantener los mismos índices en todos los equipos.
        (DOCUMENTOS / f"{document_id}.txt").write_bytes(texto.encode("utf-8"))
        (DOCUMENTOS / f"{document_id}.verdad.json").write_bytes(
            (json.dumps(verdad, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        )
        print(f"{document_id} [{verdad['uso']}]: {nombre_plantilla} ({len(verdad['spans'])} identificadores)")

    print(f"\nGenerados {len(resultados)} documentos y sus verdades de referencia.")
    print("Estudio: v01-v24 | Práctica: v25-v26 | Reserva: v27-v30")


if __name__ == "__main__":
    main()
