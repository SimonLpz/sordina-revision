"""Pruebas aisladas: nunca modifican los archivos del corpus real."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from unittest.mock import patch

RUTA = Path(__file__).resolve().parents[1] / 'preparar_datos.py'
spec = importlib.util.spec_from_file_location('preparar_datos', RUTA)
modulo = importlib.util.module_from_spec(spec)
spec.loader.exec_module(modulo)


class PrepararDatosTest(unittest.TestCase):
    def setUp(self):
        self.temporal = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporal.cleanup)
        self.repo = Path(self.temporal.name)
        self.destino = self.repo / 'interfaz' / 'public' / 'datos'
        self.documentos = self.repo / 'corpus' / 'documentos'
        self.propuestas = self.repo / 'simulador' / 'propuestas'
        self.errores = self.repo / 'simulador' / 'errores'
        for carpeta in (self.documentos, self.propuestas, self.errores):
            carpeta.mkdir(parents=True)
        bloques = [[f'v{4*p+b+1:02d}' for p in range(6)] for b in range(4)]
        self.guardar(self.repo / 'simulador' / 'bloques.json', {
            'bloques': bloques, 'practica': ['v25', 'v26'],
            'reserva': ['v27', 'v28', 'v29', 'v30']
        })
        for i in range(1, 31):
            doc = f'v{i:02d}'
            (self.documentos / f'{doc}.txt').write_text('Texto ficticio.', encoding='utf-8')
            self.guardar(self.documentos / f'{doc}.verdad.json', {'document_id': doc})
            self.guardar(self.propuestas / f'{doc}.propuesta.json', {
                'document_id': doc, 'schema_version': '0.1',
                'spans': [{'start': 0, 'end': 5}]
            })
            # Solo se comprueba la preparación de archivos, no el evaluador.
            profesional = (i - 1) // 4
            self.guardar(self.errores / f'{doc}.errores.json', {
                'document_id': doc,
                'uso': 'estudio' if i <= 24 else 'practica' if i <= 26 else 'reserva',
                'omisiones': [{}], 'falsos_positivos': [{}] if profesional < 3 else [],
                'limites_incorrectos': [{}] if profesional < 2 else []
            })

    @staticmethod
    def guardar(ruta, datos):
        ruta.write_text(json.dumps(datos), encoding='utf-8')

    def preparar(self):
        with patch.object(modulo, 'REPO', self.repo), patch.object(modulo, 'DESTINO', self.destino), redirect_stdout(StringIO()):
            modulo.main()

    def test_copia_85_archivos_y_solo_los_errores_del_estudio(self):
        self.preparar()
        archivos = [p for p in self.destino.rglob('*') if p.is_file()]
        self.assertEqual(len(archivos), 85)
        self.assertEqual(len(list((self.destino / 'documentos').glob('*.txt'))), 30)
        self.assertEqual(len(list((self.destino / 'propuestas').glob('*.json'))), 30)
        self.assertEqual(len(list((self.destino / 'errores').glob('*.json'))), 24)
        self.assertFalse(list(self.destino.rglob('*.verdad.json')))
        for i in range(1, 31):
            doc = f'v{i:02d}'
            for carpeta, nombre in [(self.documentos, f'{doc}.txt'), (self.propuestas, f'{doc}.propuesta.json')]:
                self.assertEqual((self.destino / carpeta.name / nombre).read_bytes(), (carpeta / nombre).read_bytes())
            self.assertEqual((self.destino / 'errores' / f'{doc}.errores.json').exists(), i <= 24)
        self.assertEqual((self.destino / 'bloques.json').read_bytes(), (self.repo / 'simulador' / 'bloques.json').read_bytes())

    def test_falta_una_propuesta_de_reserva(self):
        (self.propuestas / 'v30.propuesta.json').unlink()
        with self.assertRaises(FileNotFoundError):
            self.preparar()
        self.assertFalse(self.destino.exists())

    def test_faltan_errores_del_estudio(self):
        (self.errores / 'v01.errores.json').unlink()
        with self.assertRaises(FileNotFoundError):
            self.preparar()
        self.assertFalse(self.destino.exists())

    def test_reparto_de_errores_incorrecto_sigue_rechazandose(self):
        ruta = self.errores / 'v01.errores.json'
        datos = json.loads(ruta.read_text(encoding='utf-8'))
        datos['omisiones'] = []
        self.guardar(ruta, datos)
        with self.assertRaisesRegex(ValueError, 'distribución del estudio'):
            self.preparar()
        self.assertFalse(self.destino.exists())


if __name__ == '__main__':
    unittest.main()
