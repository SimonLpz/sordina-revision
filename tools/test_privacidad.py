import tempfile
import unittest
from pathlib import Path
from revisar_privacidad import revisar, git, formato, sensible


class Privacidad(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base=Path(tmp.name)
        git(self.base,"init","-q")
        git(self.base,"config","user.email","demo@example.invalid")
        git(self.base,"config","user.name","Demo")
        (self.base/".gitignore").write_text("analisis/datos/*\nanalisis/resultados/*\nsordina_*_metricas.csv\nsordina_*_eventos.jsonl\n")
        git(self.base,"add",".gitignore")
        git(self.base,"commit","-qm","inicio")

    def test_exclusiones(self):
        self.assertEqual(revisar(self.base),[])

    def test_falta_regla(self):
        (self.base/".gitignore").write_text("analisis/datos/*\n")
        self.assertTrue(revisar(self.base))

    def test_forzado(self):
        archivo=self.base/"analisis/resultados/prueba.bin"
        archivo.parent.mkdir(parents=True)
        archivo.write_bytes(b"demo")
        git(self.base,"add","-f","analisis/resultados/prueba.bin")
        self.assertTrue(revisar(self.base))

    def test_historial_renombrado(self):
        (self.base/"copia.txt").write_text("sesion,doc,posicion,bloque,tiempo_documento_s,otro")
        git(self.base,"add","copia.txt")
        git(self.base,"commit","-qm","copia")
        git(self.base,"rm","-q","copia.txt")
        git(self.base,"commit","-qm","borrado")
        self.assertTrue(revisar(self.base))

    def test_formatos(self):
        self.assertTrue(formato(b'{"evento":"sesion_inicio","version_corpus":"x","t_ms":0}'))
        self.assertTrue(formato("<!doctype html><title>SORDINA · Análisis</title>".encode()))
        self.assertFalse(sensible("analisis/datos/.gitkeep"))
        self.assertTrue(sensible("copia/sordina_DEMO001_metricas (1).csv"))
        self.assertFalse(sensible("corpus/VALORES.csv"))
