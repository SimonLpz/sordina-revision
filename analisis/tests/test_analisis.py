"""Pruebas reproducibles sin datos de participantes."""
import csv
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from validacion import cargar_referencia, cargar_sesiones, validar_par, ErrorValidacion
from demo import crear_referencia_demo, crear_par_demo
from metricas import analizar_metricas, porcentaje
from estadistica import wilcoxon_pareado, modelo_mixto, analizar_estadistica
from analizar import ejecutar
from informe import generar_informe


class TestAnalisis(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.base=Path(self.tmp.name)
        self.ref_dir=self.base/"simulador"
        self.ref=crear_referencia_demo(self.ref_dir)
        self.datos=self.base/"datos"
        self.a,self.b=crear_par_demo(self.ref,self.datos,"DEMO001",55,"perfecto")

    def tearDown(self):
        self.tmp.cleanup()

    def par(self):
        return validar_par(self.a,self.b,"DEMO001",self.ref)

    def cambiar_csv(self,func):
        with self.a.open(encoding="utf-8",newline="") as f: r=list(csv.reader(f))
        func(r)
        with self.a.open("w",encoding="utf-8",newline="") as f: csv.writer(f).writerows(r)

    def cambiar_eventos(self,func):
        e=[json.loads(l) for l in self.b.read_text(encoding="utf-8").splitlines()]
        func(e)
        self.b.write_text("\n".join(json.dumps(x) for x in e)+"\n",encoding="utf-8")

    def test_sesion_completa_y_bloques_permutados(self):
        s=self.par()
        self.assertEqual(len(s.filas),24)
        self.assertEqual({f["doc"] for f in s.filas},{f"v{i:02}" for i in range(1,25)})
        self.assertNotEqual([f["doc"] for f in s.filas],sorted(f["doc"] for f in s.filas))

    def test_metricas_perfectas(self):
        m=analizar_metricas([self.par()])
        g=m["global"]
        self.assertEqual((g["errores_plantados"],g["errores_corregidos"],g["errores_residuales"]),(44,44,0))
        self.assertEqual(g["omisiones_marcadas"],24)
        self.assertEqual(g["tasa_fp_pct"],100)
        self.assertEqual(g["tasa_limites_pct"],100)
        self.assertEqual(len(m["posiciones"]),24)
        self.assertEqual(len(m["categorias_acciones"]),16)
        self.assertAlmostEqual(sum(f["tiempo_documento_s"] for f in m["detalle"]),g["tiempo_total_s"])
        self.assertEqual(g["cambio_tiempo_posicion_s"],m["posiciones"][-1]["tiempo_media_s"]-m["posiciones"][0]["tiempo_media_s"])

    def test_ninguna_accion(self):
        crear_par_demo(self.ref,self.datos,"DEMO001",55,"vacio")
        g=analizar_metricas([self.par()])["global"]
        self.assertEqual(g["errores_corregidos"],0)
        self.assertEqual(g["errores_residuales"],44)
        self.assertEqual(g["documentos_sin_acciones"],24)
        self.assertEqual(g["panel_pct"],0)
        self.assertIsNone(porcentaje(0,0))

    def test_falta_archivo(self):
        self.b.unlink()
        ss,d=cargar_sesiones(self.datos,self.ref)
        self.assertFalse(ss);self.assertEqual(d[0]["estado"],"ERROR")

    def test_duplicado(self):
        d=self.datos/"copia";d.mkdir();shutil.copyfile(self.a,d/self.a.name)
        ss,d=cargar_sesiones(self.datos,self.ref)
        self.assertFalse(ss);self.assertEqual(d[0]["estado"],"ERROR")

    def test_csv_campo_extra(self):
        self.cambiar_csv(lambda r:[fila.append("CANARIO_TEST") for fila in r])
        with self.assertRaises(ErrorValidacion):self.par()

    def test_jsonl_campo_extra_sin_reproducir_canario(self):
        self.cambiar_eventos(lambda es:es[1].update(texto="CANARIO_TEST"))
        with self.assertRaises(ErrorValidacion) as e:self.par()
        self.assertNotIn("CANARIO_TEST",str(e.exception))

    def test_evento_categoria_invalida(self):
        self.cambiar_eventos(lambda es:next(e for e in es if "tipo" in e).update(tipo="CANARIO_TEST"))
        with self.assertRaises(ErrorValidacion):self.par()

    def test_json_clave_duplicada(self):
        s=self.b.read_text(encoding="utf-8");self.b.write_text(s.replace('"t_ms": 0','"t_ms": 0, "t_ms": 0',1),encoding="utf-8")
        with self.assertRaises(ErrorValidacion):self.par()

    def test_recuento_incoherente(self):
        self.cambiar_csv(lambda r:r[1].__setitem__(15,"999"))
        with self.assertRaises(ErrorValidacion):self.par()

    def test_plantados_incorrectos(self):
        self.cambiar_csv(lambda r:r[1].__setitem__(6,"7"))
        with self.assertRaises(ErrorValidacion):self.par()

    def test_tiempo_incoherente(self):
        self.cambiar_csv(lambda r:r[1].__setitem__(4,"999"))
        with self.assertRaises(ErrorValidacion):self.par()

    def test_aprobacion_ausente(self):
        self.cambiar_eventos(lambda es:es.pop(next(i for i,e in enumerate(es) if e["evento"]=="aprobado")))
        with self.assertRaises(ErrorValidacion):self.par()

    def test_orden_temporal(self):
        self.cambiar_eventos(lambda es:es[2].update(t_ms=0))
        with self.assertRaises(ErrorValidacion):self.par()

    def test_span_no_pertenece_documento(self):
        self.cambiar_eventos(lambda es:next(e for e in es if "span" in e).update(span="s999"))
        with self.assertRaises(ErrorValidacion):self.par()

    def test_versiones_mixtas(self):
        _,b=crear_par_demo(self.ref,self.datos,"DEMO002",56)
        s=b.read_text(encoding="utf-8").replace('"version_interfaz": "demo-1"','"version_interfaz": "demo-2"',1)
        b.write_text(s,encoding="utf-8")
        ss,d=cargar_sesiones(self.datos,self.ref)
        self.assertFalse(ss);self.assertTrue(any(x["estado"]=="ERROR" for x in d))

    def test_no_informe_si_hay_un_par_incompleto(self):
        crear_par_demo(self.ref,self.datos,"DEMO002",56)[1].unlink()
        with patch("analizar.analizar_metricas",side_effect=AssertionError("No debe calcular")):
            codigo,p=ejecutar(self.datos,self.ref_dir,self.base/"resultados",15)
        self.assertEqual(codigo,2)
        self.assertEqual({x.name for x in p.iterdir()},{"validacion.csv"})

    def test_html_local_sin_eventos_crudos(self):
        s=self.par();m=analizar_metricas([s]);e={"wilcoxon":wilcoxon_pareado(m["participantes"]),"modelo":modelo_mixto(m["detalle"])}
        generar_informe(self.base,m,e,[{"sesion":s.codigo,"estado":"OK","detalle":"Válido"}],s.versiones,True,15)
        h=(self.base/"informe.html").read_text(encoding="utf-8")
        self.assertIn("connect-src 'none'",h)
        self.assertNotIn('"t_ms"',h)
        self.assertNotIn('"evento":',h)
        self.assertNotIn("https://",h)
        self.assertIn("DEMOSTRACIÓN",h)

    def test_informe_sin_umbral_de_participantes(self):
        s=self.par()
        m=analizar_metricas([s])
        generar_informe(self.base,m,analizar_estadistica(m),
                        [{"sesion":s.codigo,"estado":"OK","detalle":"Válido"}],
                        s.versiones,False,15)
        h=(self.base/"informe.html").read_text(encoding="utf-8")
        self.assertNotIn("Muestra inferior a 12 participantes",h)
        self.assertNotIn("Exploratorio: menos de 12 participantes",h)
        self.assertNotIn("G.participantes<12",h)
        self.assertIn('if(D.demo){$("aviso").hidden=false;',h)

    def test_resultados_no_pueden_pisar_entradas(self):
        with self.assertRaises(ErrorValidacion):ejecutar(self.datos,self.ref_dir,self.datos,15)


class TestEstadistica(unittest.TestCase):
    @staticmethod
    def pares(diferencias):
        return [{"omisiones_b1_pct":50,"omisiones_b4_pct":50+d*100/6} for d in diferencias]

    def test_wilcoxon_conocido(self):
        r=wilcoxon_pareado(self.pares([-1,-2,-3]))
        self.assertEqual(r["estadistico_w_mas"],0)
        self.assertEqual(r["p"],1/8)
        self.assertEqual(r["rango_biserial"],-1)

    def test_empates_y_ceros(self):
        # Rangos 1.5, 1.5 y 3; W+=1.5. De 8 asignaciones, 3 <= 1.5.
        r=wilcoxon_pareado(self.pares([-1,1,-2,0]))
        self.assertEqual(r["n_efectivo"],3)
        self.assertEqual(r["estadistico_w_mas"],1.5)
        self.assertEqual(r["p"],3/8)

    def test_sin_variacion(self):
        r=wilcoxon_pareado(self.pares([0,0]))
        self.assertIsNone(r["p"])

    def test_modelo_no_estimable_con_un_participante(self):
        filas=[{"sesion":"D1","omisiones_plantadas":1,"omisiones_marcadas":y,"posicion":i}
               for i,y in enumerate([1,0,1,0],1)]
        r=modelo_mixto(filas)
        self.assertEqual(r["estado"],"no_estimable")
        self.assertIsNone(r["beta"])
        self.assertIn("al menos dos",r["motivo"])

    def test_wilcoxon_muestras_de_2_5_y_7(self):
        for n in (2,5,7):
            with self.subTest(n=n):
                r=wilcoxon_pareado(self.pares([-1]*n))
                self.assertEqual(r["estado"],"ok")
                self.assertEqual(r["n"],n)
                self.assertEqual(r["p"],2**(-n))
                self.assertEqual(r["aviso"],"")

    def test_modelo_muestras_de_2_5_y_7(self):
        with tempfile.TemporaryDirectory() as d:
            base=Path(d);ref=crear_referencia_demo(base/"simulador")
            for i in range(1,8):crear_par_demo(ref,base/"datos",f"DEMO{i:03}",800+i)
            ss,_=cargar_sesiones(base/"datos",ref)
            for n in (2,5,7):
                with self.subTest(n=n):
                    m=analizar_metricas(ss[:n])
                    e=analizar_estadistica(m)
                    self.assertEqual(m["global"]["participantes"],n)
                    self.assertEqual(m["global"]["documentos"],24*n)
                    self.assertEqual(e["wilcoxon"]["n"],n)
                    r=e["modelo"]
                    self.assertEqual(r["n"],n)
                    self.assertIn(r["estado"],("ok","ok_con_aviso"))
                    self.assertIsNotNone(r["beta"])
                    self.assertLess(r["beta"],0)

    def test_modelo_no_estimable_sin_variacion(self):
        filas=[{"sesion":s,"omisiones_plantadas":1,"omisiones_marcadas":1,"posicion":i}
               for s in ("D1","D2") for i in range(1,25)]
        r=modelo_mixto(filas)
        self.assertEqual(r["estado"],"no_estimable")
        self.assertIsNone(r["p_lrt_bilateral"])
        self.assertIn("No hay variación",r["motivo"])

    def test_modelo_demo_con_variacion(self):
        with tempfile.TemporaryDirectory() as d:
            base=Path(d);ref=crear_referencia_demo(base/"simulador")
            for i in range(1,17):crear_par_demo(ref,base/"datos",f"DEMO{i:03}",800+i)
            ss,diag=cargar_sesiones(base/"datos",ref)
            self.assertEqual(len(ss),16)
            r=modelo_mixto([f for s in ss for f in s.filas])
            self.assertEqual(r["estado"],"ok")
            self.assertLess(r["beta"],0)
            self.assertTrue(0<r["odds_ratio_por_posicion"]<1)
            self.assertTrue(0<=r["p_lrt_bilateral"]<=1)
