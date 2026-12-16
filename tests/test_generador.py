"""Comprueba la verdad de referencia y la reproducibilidad sin alterar el corpus."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import re
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location('generador_sordina', ROOT / 'corpus' / 'generar.py')
g = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(g)
TIPOS = {'NOMBRE', 'EDAD', 'FECHA', 'LOCALIDAD', 'CENTRO', 'PROFESION', 'CONTACTO', 'ID'}
MARCADOR = re.compile(r'\{([^{}]+)\}')


class TestGenerador(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.valores = g.cargar_valores()
        cls.plantillas = sorted(g.PLANTILLAS.glob('*.txt'))
        cls.nombres = {n.title() for n in cls.valores['HOMBRES'] + cls.valores['MUJERES']}
        cls.apellidos = {a.title() for a in cls.valores['APELLIDOS']}
        cls.profesiones = {g.adaptar_profesion(p, genero) for p in cls.valores['PROFESION'] for genero in ('HOMBRES', 'MUJERES')}

    def valor_valido(self, valor, tipo):
        if tipo == 'NOMBRE':
            # Un nombre (posiblemente compuesto) y dos apellidos distintos.
            for nombre in self.nombres:
                if not valor.startswith(nombre + ' '):
                    continue
                resto = valor[len(nombre) + 1:]
                for apellido in self.apellidos:
                    if resto.startswith(apellido + ' '):
                        segundo = resto[len(apellido) + 1:]
                        if segundo in self.apellidos and segundo != apellido:
                            return True
            return False
        if tipo == 'PROFESION':
            return valor in self.profesiones
        return valor in self.valores['CENTROS' if tipo == 'CENTRO' else tipo]

    def coincide_plantilla(self, texto, spans, plantilla):
        # Verifica también el texto ENTRE entidades: detecta un offset desplazado
        # aun cuando la subcadena pudiera ser otro valor válido del CSV.
        base = plantilla.read_text(encoding='utf-8-sig')
        marcas = list(MARCADOR.finditer(base))
        if len(marcas) != len(spans):
            return False
        p_base = p_texto = 0
        for m, s in zip(marcas, spans):
            if m.group(1) != s['type']:
                return False
            literal = base[p_base:m.start()]
            posibilidades = {literal}
            if s['type'] == 'CENTRO':
                # El generador puede añadir el artículo, o contraer de/a + el.
                posibilidades.add(literal + 'el ')
                if re.search(r'\bde $', literal):
                    posibilidades.add(literal[:-3] + 'del ')
                if re.search(r'\ba $', literal):
                    posibilidades.add(literal[:-2] + 'al ')
            if texto[p_texto:s['start']] not in posibilidades:
                return False
            p_base, p_texto = m.end(), s['end']
        return texto[p_texto:] == base[p_base:]

    def comprobar_corpus(self, carpeta):
        esperados = {f'v{i:02d}' for i in range(1, 31)}
        self.assertEqual({p.stem for p in carpeta.glob('*.txt')}, esperados)
        self.assertEqual({p.name.removesuffix('.verdad.json') for p in carpeta.glob('*.verdad.json')}, esperados)
        ids = []
        reservas = []
        for i in range(1, 31):
            doc = f'v{i:02d}'
            with self.subTest(doc=doc):
                texto = (carpeta / f'{doc}.txt').read_bytes().decode('utf-8')
                verdad = json.loads((carpeta / f'{doc}.verdad.json').read_text(encoding='utf-8-sig'))
                uso = 'estudio' if i <= 24 else 'practica' if i <= 26 else 'reserva'
                self.assertEqual(verdad['document_id'], doc)
                self.assertEqual(verdad['uso'], uso)
                spans = verdad['spans']
                self.assertTrue(8 <= len(spans) <= 12)
                minimo, maximo = (120,199) if uso == 'practica' else (200,300)
                self.assertTrue(minimo <= len(texto.split()) <= maximo)
                anterior = 0
                for s in spans:
                    self.assertIn(s['type'], TIPOS)
                    self.assertIs(type(s['start']), int)
                    self.assertIs(type(s['end']), int)
                    self.assertTrue(anterior <= s['start'] < s['end'] <= len(texto), f'{doc}: intervalo inválido o solapado')
                    valor = texto[s['start']:s['end']]
                    self.assertTrue(self.valor_valido(valor, s['type']), f'{doc}: valor no válido para {s["type"]}')
                    if s['type'] == 'ID':
                        ids.append(valor)
                    anterior = s['end']
                candidatas = [self.plantillas[i-1]] if i <= 26 else self.plantillas[:24]
                coincidencias = [p for p in candidatas if self.coincide_plantilla(texto, spans, p)]
                self.assertEqual(len(coincidencias), 1, f'{doc}: texto y offsets no coinciden con la plantilla')
                if i > 26 and coincidencias:
                    reservas.append(coincidencias[0])
        self.assertEqual(len(ids), len(set(ids)), 'IDs de historias repetidos')
        self.assertEqual(len(set(reservas)), 4, 'Las reservas deben proceder de cuatro plantillas distintas')

    def test_plantillas_y_corpus_versionado(self):
        self.assertEqual(len(self.plantillas), 26)
        self.assertEqual([int(p.name.split('_')[0]) for p in self.plantillas], list(range(1,27)))
        self.comprobar_corpus(g.DOCUMENTOS)

    def test_generacion_reproducible_aislada(self):
        with tempfile.TemporaryDirectory() as directorio:
            a = Path(directorio) / 'a'
            b = Path(directorio) / 'b'
            for destino in (a,b):
                with patch.object(g,'DOCUMENTOS',destino), contextlib.redirect_stdout(io.StringIO()):
                    g.main()
                self.comprobar_corpus(destino)
            self.assertEqual({p.name:p.read_bytes() for p in a.iterdir()}, {p.name:p.read_bytes() for p in b.iterdir()})


if __name__ == '__main__':
    unittest.main()
