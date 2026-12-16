"""Verifica las salidas congeladas del repositorio, además de las recién simuladas."""
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
SIM = ROOT / 'simulador'
CORPUS = ROOT / 'corpus' / 'documentos'

def leer(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))

def clave(s):
    return (s['start'], s['end'], s['type'])

class TestDatosVersionados(unittest.TestCase):
    def test_propuestas_y_errores_corresponden_a_verdad(self):
        docs = [f'v{i:02d}' for i in range(1,31)]
        self.assertEqual({p.name for p in (SIM/'propuestas').glob('*.json')}, {f'{d}.propuesta.json' for d in docs})
        self.assertEqual({p.name for p in (SIM/'errores').glob('*.json')}, {f'{d}.errores.json' for d in docs})
        manifiesto = leer(SIM/'bloques.json')
        self.assertEqual(len(manifiesto['bloques']),4)
        self.assertTrue(all(len(b)==6 for b in manifiesto['bloques']))
        self.assertEqual(sorted(d for b in manifiesto['bloques'] for d in b), docs[:24])
        self.assertEqual(manifiesto['practica'],docs[24:26])
        self.assertEqual(manifiesto['reserva'],docs[26:])
        recuentos = {}
        for i,d in enumerate(docs):
            with self.subTest(doc=d):
                verdad = leer(CORPUS/f'{d}.verdad.json')
                propuesta = leer(SIM/'propuestas'/f'{d}.propuesta.json')
                error = leer(SIM/'errores'/f'{d}.errores.json')
                self.assertEqual(verdad['document_id'],d)
                self.assertEqual(propuesta['document_id'],d)
                self.assertEqual(error['document_id'],d)
                uso = 'estudio' if i<24 else 'practica' if i<26 else 'reserva'
                self.assertEqual(verdad['uso'],uso)
                self.assertEqual(error['uso'],uso)
                self.assertEqual(propuesta['schema_version'],'0.1')
                original = {clave(s) for s in verdad['spans']}
                p = {s['id']:clave(s) for s in propuesta['spans']}
                self.assertEqual(len(p),len(propuesta['spans']))
                longitud = len((CORPUS/f'{d}.txt').read_bytes().decode('utf-8'))
                anterior = 0
                for s in sorted(propuesta['spans'],key=lambda x:x['start']):
                    self.assertTrue(anterior<=s['start']<s['end']<=longitud)
                    self.assertEqual(s['strategy'],'enmascarar')
                    self.assertEqual(s['replacement'],f'[{s["type"]}]')
                    anterior=s['end']
                omisiones = [clave(s) for s in error['omisiones']]
                self.assertEqual(len(set(omisiones)),len(omisiones))
                for o in omisiones:
                    self.assertIn(o,original)
                    self.assertNotIn(o,p.values())
                excluidos = set()
                for f in error['falsos_positivos']:
                    self.assertNotIn(f['id'],excluidos)
                    excluidos.add(f['id'])
                    self.assertEqual(p[f['id']],clave(f))
                    self.assertNotIn(clave(f),original)
                    self.assertTrue(all(f['end']<=v[0] or f['start']>=v[1] for v in original))
                correcciones = []
                for l in error['limites_incorrectos']:
                    self.assertNotIn(l['id'],excluidos)
                    excluidos.add(l['id'])
                    v,q = clave(l['verdad']),clave(l['propuesta'])
                    self.assertIn(v,original)
                    self.assertEqual(p[l['id']],q)
                    self.assertNotEqual(v,q)
                    self.assertTrue(v[0]<=q[0]<q[1]<=v[1] and v[2]==q[2])
                    correcciones.append(v)
                reconstruida = [v for k,v in p.items() if k not in excluidos] + omisiones + correcciones
                self.assertEqual(len(reconstruida),len(original))
                self.assertEqual(set(reconstruida),original)
                recuentos[d] = tuple(len(error[k]) for k in ('omisiones','falsos_positivos','limites_incorrectos'))
        for b in manifiesto['bloques']:
            self.assertEqual(len({(int(d[1:])-1)//4 for d in b}),6)
            self.assertEqual(tuple(sum(recuentos[d][k] for d in b) for k in range(3)),(6,3,2))
        for d in docs[24:]:
            self.assertEqual(recuentos[d],(1,1,1))

if __name__ == '__main__':
    unittest.main()
