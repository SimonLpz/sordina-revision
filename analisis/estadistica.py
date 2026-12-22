"""Análisis preespecificado: Wilcoxon de diferencias pareadas y GLMM binomial."""
from __future__ import annotations

from collections import Counter
import math
import numpy as np
from scipy.special import logsumexp
from scipy.optimize import minimize
from scipy.stats import rankdata, chi2

def wilcoxon_pareado(participantes):
    """H1: B4 < B1. Permutación exacta de signos, con rangos medios y ceros fuera.

    Se usan diferencias de conteos enteros de seis omisiones por bloque.
    DP sobre rangos medios multiplicados por dos: evita error de redondeo
    y calcula la distribución exacta condicional incluso con empates.
    """
    dif = np.array([round(6*(p["omisiones_b4_pct"]-p["omisiones_b1_pct"])/100) for p in participantes], dtype=int)
    no_cero = dif[dif != 0]
    r = {"n": len(dif), "n_efectivo": len(no_cero), "ceros": int((dif == 0).sum()),
         "alternativa": "B4 < B1 (unilateral)", "metodo": "Wilcoxon, permutación exacta de signos con rangos medios; ceros excluidos",
         "mediana_diferencia_pp": float(np.median(dif)*100/6) if len(dif) else None,
         "estadistico_w_mas": None, "p": None, "rango_biserial": None,
         "aviso": ""}
    if not len(no_cero):
        r.update({"estado": "no_estimable", "motivo": "Todas las diferencias son cero o faltan pares."})
        return r
    rangos2 = np.rint(rankdata(np.abs(no_cero), method="average")*2).astype(int)
    observado = int(rangos2[no_cero > 0].sum())
    # Conteo de todas las asignaciones de signo, sin almacenar 2**n permutaciones.
    dist = Counter({0: 1})
    for rango in rangos2:
        nueva = dist.copy()
        for w, n in dist.items():
            nueva[w+int(rango)] += n
        dist = nueva
    p = sum(n for w, n in dist.items() if w <= observado)/(2**len(no_cero))
    total = int(rangos2.sum())
    r.update({"estado": "ok", "estadistico_w_mas": observado/2, "p": float(p),
              "rango_biserial": (2*observado-total)/total})
    return r


def _ajustar(filas, puntos, pendiente=True):
    """Log-verosimilitud binomial marginal, cuadratura Gauss-Hermite normal."""
    grupos = {}
    for f in filas:
        if f["omisiones_plantadas"] > 0:
            grupos.setdefault(f["sesion"], []).append(f)
    nodos, pesos = np.polynomial.hermite.hermgauss(puntos)
    logpesos = np.log(pesos) - 0.5*math.log(math.pi)
    # Posición centrada; pendiente expresada por seis posiciones (un bloque).
    datos = [(np.array([(f["posicion"]-12.5)/6 for f in fs]),
              np.array([f["omisiones_marcadas"] for f in fs]),
              np.array([f["omisiones_plantadas"] for f in fs])) for fs in grupos.values()]
    def objetivo(param):
        a = param[0]
        beta = param[1] if pendiente else 0
        sigma = np.exp(param[-1])
        valor = 0.0
        for x, y, n in datos:
            eta = a+beta*x[None,:]+math.sqrt(2)*sigma*nodos[:,None]
            # Constantes combinatorias no dependen de parámetros; se cancelan en LR.
            ll = (y*eta - n*np.logaddexp(0, eta)).sum(axis=1)
            valor += logsumexp(logpesos+ll)
        return -valor
    # Límites amplios; un óptimo pegado a ellos se considera no fiable.
    limites = [(-20,20)] + ([(-20,20)] if pendiente else []) + [(-9,3)]
    p = sum(y.sum() for _,y,_ in datos)/sum(n.sum() for _,_,n in datos)
    intercepto = math.log(p/(1-p))
    candidatos = []
    for logsd in (-3,-0.5,0.7):
        x0 = [intercepto] + ([0.0] if pendiente else []) + [logsd]
        opt = minimize(objetivo, x0, method="L-BFGS-B", bounds=limites,
                       options={"maxiter": 500, "ftol": 1e-11, "gtol": 1e-6})
        if opt.success and math.isfinite(opt.fun):
            candidatos.append(opt)
    if not candidatos:
        return None
    opt = min(candidatos,key=lambda o:o.fun)
    return {"theta": opt.x, "ll": -float(opt.fun)}


def modelo_mixto(filas):
    r = {"metodo": "GLMM binomial: intercepto aleatorio por participante, posición lineal, máxima verosimilitud marginal (Gauss-Hermite)",
         "unidad_pendiente": "6 posiciones", "n": len({f["sesion"] for f in filas if f["omisiones_plantadas"] > 0}),
         "omisiones": sum(f["omisiones_plantadas"] for f in filas),
         "marcadas": sum(f["omisiones_marcadas"] for f in filas),
         "beta": None, "odds_ratio_6_posiciones": None, "odds_ratio_por_posicion": None, "sigma_participante": None,
         "p_lrt_bilateral": None, "lr": None}
    def no(motivo):
        return {**r,"estado":"no_estimable","motivo":motivo}
    if r["n"] < 2:
        return no("Se necesitan al menos dos participantes para estimar la variabilidad entre participantes.")
    if r["marcadas"] in (0,r["omisiones"]):
        return no("No hay variación entre aciertos y errores.")
    if len({f["posicion"] for f in filas if f["omisiones_plantadas"] > 0}) < 2:
        return no("No hay variación en la posición experimental.")
    try:
        f32 = _ajustar(filas,32)
        f64 = _ajustar(filas,64)
        n64 = _ajustar(filas,64,False)
        if any(x is None for x in (f32,f64,n64)):
            return no("No se obtuvo una optimización convergente.")
        a,b,logsd = f64["theta"]
        # Comprobar estabilidad de la aproximación de la integral.
        if abs(f64["ll"]-f32["ll"]) > .01 or abs(b-f32["theta"][1]) > .05:
            return no("La solución no es estable al cambiar de 32 a 64 nodos de cuadratura.")
        if abs(a)>19 or abs(b)>19 or logsd>2.95 or abs(n64["theta"][0])>19 or n64["theta"][-1]>2.95:
            return no("Parámetros próximos a un límite: posible separación o varianza inestimable.")
        sigma = math.exp(logsd)
        lr = 2*(f64["ll"]-n64["ll"])
        if lr < -.001:
            return no("La verosimilitud del modelo completo es inferior a la del modelo nulo.")
        lr = max(0,lr)
        # Si la varianza aleatoria está en el borde, no ocultar la singularidad.
        borde = sigma < .01 or math.exp(n64["theta"][-1]) < .01
        r.update({"estado":"ok_con_aviso" if borde else "ok","beta":float(b),
                  "odds_ratio_6_posiciones":math.exp(b),"odds_ratio_por_posicion":math.exp(b/6),
                  "sigma_participante":sigma, "lr":lr,
                  "p_lrt_bilateral":None if borde else float(chi2.sf(lr,1)),
                  "motivo":"Varianza aleatoria prácticamente nula en uno de los ajustes. No se informa p asintótico." if borde else
                           "Contraste bilateral aproximado de razón de verosimilitudes; análisis complementario, no causal."})
        return r
    except (ValueError, FloatingPointError, OverflowError, np.linalg.LinAlgError):
        return no("El ajuste numérico no ha podido completarse de forma fiable.")


def analizar_estadistica(metricas):
    return {"wilcoxon":wilcoxon_pareado(metricas["participantes"]),
            "modelo":modelo_mixto(metricas["detalle"])}
