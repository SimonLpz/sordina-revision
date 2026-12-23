"""Verifica los límites temporales con sesiones ficticias y marcas conocidas."""
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
import json

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from demo import crear_par_demo, crear_referencia_demo
from validacion import validar_par
from metricas import analizar_metricas


class TestDuracionEstudio(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base=Path(tmp.name)
        self.ref=crear_referencia_demo(self.base/"sim")

    def sesion(self, codigo, previo, intervalo):
        csv, eventos=crear_par_demo(self.ref,self.base/"datos",codigo,42,"vacio")
        secuencia=[json.loads(linea) for linea in eventos.read_text(encoding="utf-8").splitlines()]
        cursor=previo
        for e in secuencia[1:]:
            if e["evento"]=="doc_abierto":
                desplazamiento=cursor-e["t_ms"]
            e["t_ms"]+=desplazamiento
            if e["evento"]=="aprobado":
                cursor=e["t_ms"]+intervalo
        eventos.write_text("".join(json.dumps(e)+"\n" for e in secuencia),encoding="utf-8")
        return validar_par(csv,eventos,codigo,self.ref)

    def test_preparacion_no_cambia_duracion(self):
        a,b=analizar_metricas([self.sesion("TEST01",30000,500),
                               self.sesion("TEST02",150000,500)])["participantes"]
        self.assertEqual(a["duracion_estudio_s"],b["duracion_estudio_s"])
        self.assertAlmostEqual(b["duracion_sesion_s"]-a["duracion_sesion_s"],120)

    def test_incluye_las_23_transiciones(self):
        p=analizar_metricas([self.sesion("TEST01",60000,1500)])["participantes"][0]
        self.assertAlmostEqual(p["duracion_estudio_s"],p["tiempo_total_s"]+23*1.5)
        self.assertAlmostEqual(p["duracion_estudio_s"],p["duracion_sesion_s"]-60)

    def test_media_de_duraciones_individuales(self):
        m=analizar_metricas([self.sesion("TEST01",40000,0),self.sesion("TEST02",90000,2000)])
        self.assertAlmostEqual(m["global"]["duracion_estudio_media_s"],
                               m["participantes"][0]["tiempo_total_s"]+23)
