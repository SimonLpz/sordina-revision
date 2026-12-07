import sys
import tempfile
import unittest
from pathlib import Path

# Permite ejecutar los tests desde la raíz del repositorio.
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "simulador"))
import simular as s


def intervalo(span):
    return span["start"], span["end"], span["type"]


class TestSimulador(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.corpus = s.cargar_corpus()
        cls.resultados, cls.manifiesto = s.simular(cls.corpus)

    def test_reproducibilidad(self):
        otros, manifiesto = s.simular(self.corpus, s.SEMILLA)
        self.assertEqual(self.resultados, otros)
        self.assertEqual(self.manifiesto, manifiesto)
        # Comprobación adicional de igualdad byte a byte de los archivos.
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            s.exportar(self.resultados, self.manifiesto, a)
            s.exportar(otros, manifiesto, b)
            archivos_a = {p.relative_to(a): p.read_bytes() for p in Path(a).rglob("*.json")}
            archivos_b = {p.relative_to(b): p.read_bytes() for p in Path(b).rglob("*.json")}
            self.assertEqual(archivos_a, archivos_b)
            self.assertEqual(len(archivos_a), 61)

    def test_bloques_y_profesionales(self):
        bloques = self.manifiesto["bloques"]
        self.assertEqual(len(bloques), s.BLOQUES)
        todos = []
        for bloque in bloques:
            self.assertEqual(len(bloque), s.DOCUMENTOS_POR_BLOQUE)
            for grupo in s.PROFESIONALES.values():
                self.assertEqual(len(set(grupo) & set(bloque)), 1)
            todos.extend(bloque)
        self.assertEqual(len(todos), len(set(todos)))
        self.assertEqual(set(todos), {d for d, v in self.corpus.items() if v["uso"] == "estudio"})

    def test_cantidades_y_equilibrio(self):
        esperados = s.errores_por_bloque()
        for bloque in self.manifiesto["bloques"]:
            for tipo, cantidad in esperados.items():
                self.assertEqual(sum(len(self.resultados[d]["errores"][tipo]) for d in bloque), cantidad)
        totales = {"omisiones": s.OMISIONES, "falsos_positivos": s.FALSOS_POSITIVOS,
                   "limites_incorrectos": s.LIMITES_INCORRECTOS}
        for tipo, total in totales.items():
            self.assertEqual(sum(len(r["errores"][tipo]) for d, r in self.resultados.items()
                                 if self.corpus[d]["uso"] == "estudio"), total)

    def test_practica_y_reserva(self):
        for uso, config in (("practica", s.ERRORES_PRACTICA), ("reserva", s.ERRORES_RESERVA)):
            documentos = self.manifiesto[uso]
            self.assertEqual(set(documentos), {d for d, v in self.corpus.items() if v["uso"] == uso})
            for doc in documentos:
                for tipo, cantidad in config.items():
                    self.assertEqual(len(self.resultados[doc]["errores"][tipo]), cantidad)

    def test_contrato_e_intervalos(self):
        self.assertEqual(set(self.resultados), set(self.corpus))
        for doc, resultado in self.resultados.items():
            with self.subTest(doc=doc):
                propuesta = resultado["propuesta"]
                self.assertEqual(set(propuesta), {"schema_version", "engine_version", "document_id", "spans"})
                self.assertEqual(propuesta["document_id"], doc)
                self.assertEqual(propuesta["schema_version"], "0.1")
                s.validar_spans(self.corpus[doc]["texto"], propuesta["spans"], doc)
                ids = []
                for span in propuesta["spans"]:
                    self.assertEqual(set(span), {"id", "start", "end", "type", "confidence", "strategy", "replacement"})
                    self.assertEqual(span["strategy"], "enmascarar")
                    self.assertEqual(span["replacement"], f"[{span['type']}]")
                    self.assertTrue(0 <= span["confidence"] <= 1)
                    ids.append(span["id"])
                self.assertEqual(len(ids), len(set(ids)))

    def test_errores_reales(self):
        # Comparamos los registros de errores con la verdad y la propuesta,
        # no solo el número de elementos de cada lista.
        for doc, resultado in self.resultados.items():
            with self.subTest(doc=doc):
                verdad = self.corpus[doc]["spans"]
                reales = {intervalo(v) for v in verdad}
                propuesta = {p["id"]: p for p in resultado["propuesta"]["spans"]}
                errores = resultado["errores"]
                omitidos = {intervalo(o) for o in errores["omisiones"]}
                self.assertTrue(omitidos <= reales)
                for o in errores["omisiones"]:
                    self.assertFalse(any(s.se_solapan(o, p) for p in propuesta.values()))
                recortados = set()
                falsos_ids = set()
                limites_ids = set()
                for error in errores["limites_incorrectos"]:
                    real = error["verdad"]
                    p = propuesta[error["id"]]
                    self.assertIn(intervalo(real), reales)
                    self.assertEqual(intervalo(p), intervalo(error["propuesta"]))
                    self.assertEqual(p["type"], real["type"])
                    self.assertTrue(real["start"] <= p["start"] < p["end"] <= real["end"])
                    self.assertNotEqual(intervalo(real), intervalo(p))
                    recortados.add(intervalo(real))
                    limites_ids.add(error["id"])
                for error in errores["falsos_positivos"]:
                    p = propuesta[error["id"]]
                    self.assertEqual(intervalo(p), intervalo(error))
                    self.assertFalse(any(s.se_solapan(p, v) for v in verdad))
                    falsos_ids.add(error["id"])
                self.assertTrue(omitidos.isdisjoint(recortados))
                self.assertTrue(falsos_ids.isdisjoint(limites_ids))
                correctos = {intervalo(p) for id_, p in propuesta.items()
                             if id_ not in falsos_ids | limites_ids}
                self.assertEqual(correctos, reales - omitidos - recortados)
                self.assertEqual(len(omitidos), len(errores["omisiones"]))
                self.assertEqual(len(recortados), len(errores["limites_incorrectos"]))
                self.assertEqual(len(falsos_ids), len(errores["falsos_positivos"]))


if __name__ == "__main__":
    unittest.main()
