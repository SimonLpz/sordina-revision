import json
import random
import re
from pathlib import Path

from openpyxl import load_workbook


BASE = Path(__file__).resolve().parent
EXCEL = BASE / "VALORES.xlsx"
PLANTILLAS = BASE / "plantillas"
DOCUMENTOS = BASE / "documentos"
SEMILLA = 42

# Correspondencia entre marcadores y columnas del Excel.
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
}

# Concordancia del género del trabajo dependiendo de nombre utilizado
PROFESIONES_GENERO = {
    "agente inmobiliaria": ("agente inmobiliario", "agente inmobiliaria"),
    "auxiliar administrativo": ("auxiliar administrativo", "auxiliar administrativa"),
    "tecnica de mantenimiento": ("técnico de mantenimiento", "técnica de mantenimiento"),
    "ingeniera de telecomunicaciones": ("ingeniero de telecomunicaciones", "ingeniera de telecomunicaciones"),
    "diseñadora gráfica": ("diseñador gráfico", "diseñadora gráfica"),
    "programadora": ("programador", "programadora"),
    "arquitecta": ("arquitecto", "arquitecta"),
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
    libro = load_workbook(EXCEL, data_only=True, read_only=True)
    hoja = libro.active
    filas = hoja.iter_rows(values_only=True)
    cabeceras = next(filas)
    valores = {str(c).strip(): [] for c in cabeceras if c is not None}

    for fila in filas:
        for cabecera, celda in zip(cabeceras, fila):
            if cabecera is not None and celda is not None:
                texto = str(celda).strip()
                if texto:
                    valores[str(cabecera).strip()].append(texto)
    libro.close()

    necesarias = ["HOMBRES", "MUJERES", "APELLIDOS"] + list(COLUMNAS.values())
    for columna in necesarias:
        if not valores.get(columna):
            raise ValueError(f"La columna {columna} no existe o está vacía.")
    # Se ordenan los centros en función de como están separados en el Excel
    centros = valores["CENTROS"]
    if len(centros) != 40:
        raise ValueError("Se esperaban 40 centros, en cuatro grupos de 10.")
    valores["hospital"] = centros[0:10]
    valores["salud"] = centros[10:20]
    valores["colegio"] = centros[20:30]
    valores["empresa"] = centros[30:40]
    return valores

# Adapta el genero de la profesión en función de en que columna se haya cogido el nombre
def adaptar_profesion(profesion, genero):
    profesion = profesion.lower()
    masculino, femenino = PROFESIONES_GENERO.get(profesion, (profesion, profesion))
    return masculino if genero == "HOMBRES" else femenino

# Selección del tipo de centro en función al trabajo de l apersona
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

# Añade un articulo o no en función de si el centro lo necesita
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

# Selección del valores
def elegir_valor(tipo, valores, ids_disponibles, genero):
    if tipo == "NOMBRE":
        nombre = random.choice(valores[genero])
        apellidos = random.sample(valores["APELLIDOS"], 2)
        return " ".join([nombre] + apellidos).title()

    if tipo == "ID":
        # Cada historia recibe un identificador distinto.
        if not ids_disponibles:
            raise ValueError("No hay suficientes identificadores distintos en el Excel.")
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
    profesion = adaptar_profesion(random.choice(valores["PROFESION"]), genero)
    categoria_trabajo = centro_de_trabajo(profesion)
    centro_trabajo = random.choice(valores[categoria_trabajo])
    categorias = CENTROS_PLANTILLA[numero_plantilla]
    if plantilla.count("{CENTRO}") != len(categorias):
        raise ValueError("Ha cambiado el número de centros de la plantilla. Revisa CENTROS_PLANTILLA.")
    centros_usados = []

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
        elif tipo == "CENTRO":
            categoria = categorias[numero_centro]
            numero_centro += 1
            if categoria == "trabajo":
                # El mismo lugar de trabajo se reutiliza en la plantilla 8.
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
    if len(archivos) != 12:
        raise ValueError(f"Se esperaban 12 plantillas, pero se encontraron {len(archivos)}.")

    # Dos documentos por plantilla y dos adicionales por cada estilo.
    # Los estilos corresponden a las plantillas 01-04, 05-08 y 09-12.
    seleccion = archivos * 2
    for inicio in (0, 4, 8):
        seleccion += random.sample(archivos[inicio:inicio + 4], 2)
    random.shuffle(seleccion)

    ids_disponibles = list(dict.fromkeys(valores["ID"]))
    random.shuffle(ids_disponibles)

    # Validamos todos los documentos antes de escribir ningún fichero.
    resultados = []
    for numero, archivo in enumerate(seleccion, start=1):
        plantilla = archivo.read_text(encoding="utf-8-sig")
        numero_plantilla = int(archivo.name.split("_")[0])
        texto, spans = generar_documento(plantilla, valores, ids_disponibles, numero_plantilla)
        document_id = f"v{numero:02d}"

        palabras = len(texto.split())
        if not 200 <= palabras <= 300 or not 8 <= len(spans) <= 12:
            raise ValueError(
                f"{archivo.name}: {palabras} palabras, {len(spans)} identificadores. "
                "Revisa la plantilla."
            )

        verdad = {"document_id": document_id, "spans": spans}
        resultados.append((document_id, texto, verdad, archivo.name))

    DOCUMENTOS.mkdir(exist_ok=True)
    for document_id, texto, verdad, nombre_plantilla in resultados:
        # UTF-8 y saltos LF para mantener los mismos índices en todos los equipos.
        (DOCUMENTOS / f"{document_id}.txt").write_bytes(texto.encode("utf-8"))
        (DOCUMENTOS / f"{document_id}.verdad.json").write_bytes(
            (json.dumps(verdad, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        )
        print(f"{document_id}: {nombre_plantilla} ({len(verdad['spans'])} identificadores)")

    print(f"\nGenerados {len(resultados)} documentos y sus verdades de referencia.")


if __name__ == "__main__":
    main()
