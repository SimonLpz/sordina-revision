"""Copia las salidas existentes, sin regenerar el corpus ni el simulador."""
import json
from pathlib import Path
import shutil

BASE = Path(__file__).resolve().parent
REPO = BASE.parent
DESTINO = BASE / 'public' / 'datos'


def main():
    manifiesto = REPO / 'simulador' / 'bloques.json'
    documentos = REPO / 'corpus' / 'documentos'
    propuestas = REPO / 'simulador' / 'propuestas'
    errores = REPO / 'simulador' / 'errores'
    datos = json.loads(manifiesto.read_text(encoding='utf-8-sig'))
    bloques = datos['bloques']
    estudio = [doc for bloque in bloques for doc in bloque]
    esperados = [f'v{i:02d}' for i in range(1, 25)]
    if (len(bloques) != 4 or any(len(b) != 6 for b in bloques)
            or sorted(estudio) != esperados or datos['practica'] != ['v25', 'v26']
            or datos['reserva'] != ['v27', 'v28', 'v29', 'v30']):
        raise ValueError('El manifiesto no coincide con la distribución del estudio.')
    for bloque in bloques:
        if len({(int(doc[1:]) - 1) // 4 for doc in bloque}) != 6:
            raise ValueError('Un bloque no contiene un documento de cada profesional.')
    archivos = [(manifiesto, DESTINO / 'bloques.json')]
    recuentos = {}
    # Copia los 30 documentos: estudio, práctica y reserva (modo libre).
    for doc in estudio + datos['practica'] + datos['reserva']:
        original = documentos / f'{doc}.txt'
        propuesta = propuestas / f'{doc}.propuesta.json'
        archivos += [(original, DESTINO / 'documentos' / original.name),
                     (propuesta, DESTINO / 'propuestas' / propuesta.name)]
        texto = original.read_bytes().decode('utf-8')
        p = json.loads(propuesta.read_text(encoding='utf-8-sig'))
        if p['document_id'] != doc or p['schema_version'] != '0.1':
            raise ValueError(f'{doc}: propuesta incompatible con el contrato v0.')
        anterior = 0
        for s in sorted(p['spans'], key=lambda x: x['start']):
            if not anterior <= s['start'] < s['end'] <= len(texto):
                raise ValueError(f'{doc}: intervalo inválido.')
            anterior = s['end']
        # Solo los errores del estudio: ni práctica, ni reserva, ni verdad.json.
        if doc in estudio:
            archivo_error = errores / f'{doc}.errores.json'
            e = json.loads(archivo_error.read_text(encoding='utf-8-sig'))
            if e['document_id'] != doc or e['uso'] != 'estudio':
                raise ValueError(f'{doc}: registro de errores incompatible.')
            for campo in ('omisiones', 'falsos_positivos', 'limites_incorrectos'):
                if not isinstance(e.get(campo), list):
                    raise ValueError(f'{doc}: registro de errores incompleto.')
            recuentos[doc] = tuple(len(e[campo]) for campo in
                                   ('omisiones', 'falsos_positivos', 'limites_incorrectos'))
            archivos.append((archivo_error, DESTINO / 'errores' / archivo_error.name))
    # Configuración fija del experimento: 6 omisiones, 3 FP y 2 límites por bloque.
    for bloque in bloques:
        totales = tuple(sum(recuentos[doc][i] for doc in bloque) for i in range(3))
        if totales != (6, 3, 2):
            raise ValueError('Los errores no respetan la distribución del estudio.')
    # Comprueba todas las entradas antes de copiar.
    for origen, _ in archivos:
        if not origen.is_file():
            raise FileNotFoundError(origen)
    for origen, destino in archivos:
        destino.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(origen, destino)
    print(f'Preparados {len(archivos)} archivos estáticos en public/datos.')


if __name__ == '__main__':
    main()
