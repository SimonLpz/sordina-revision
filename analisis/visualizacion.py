"""Gráficos locales, sin conexiones ni dependencias JavaScript externas."""
from pathlib import Path
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.ticker import MaxNLocator

AZUL="#004aad"
ORO="#b49a69"
VERDE="#18866d"
ROJO="#c24c4c"
GRIS="#6e7c91"
PALETA=[AZUL,VERDE,ORO,ROJO]
plt.rcParams.update({"font.family":"DejaVu Sans","font.size":10,"axes.spines.top":False,
                     "axes.spines.right":False,"axes.labelcolor":"#293e58","axes.titleweight":"bold",
                     "axes.titlecolor":"#183a64","axes.grid":True,"grid.alpha":.18,
                     "axes.axisbelow":True,"figure.facecolor":"white","svg.hashsalt":"sordina"})


def producir_graficas(m, carpeta):
    carpeta.mkdir(parents=True,exist_ok=True)
    def figura(titulo,ancho=8.5,alto=4.2):
        fig,ax=plt.subplots(figsize=(ancho,alto))
        ax.set_title(titulo,loc="left",pad=16)
        return fig,ax
    def guardar(fig,nombre):
        fig.tight_layout()
        fig.savefig(carpeta/f"{nombre}.png",dpi=135,bbox_inches="tight")
        fig.savefig(carpeta/f"{nombre}.svg",bbox_inches="tight",metadata={"Date":None})
        plt.close(fig)
    def linea_tiempo(fs,nombre,individual=False):
        fig,ax=figura("Tiempo por posición de aparición")
        xs=np.arange(1,25)
        ys=np.array([f["tiempo_media_s"] for f in fs])
        for b in range(4):
            ax.axvspan(b*6+.5,b*6+6.5,color=PALETA[b],alpha=.07)
        ax.plot(xs,ys,"o-",color=AZUL,lw=2,ms=4,label="Tiempo" if individual else "Media")
        if not individual:
            ax.plot(xs,[f["tiempo_mediana_s"] for f in fs],"s--",color=VERDE,ms=3,label="Mediana")
        pendiente,intercepto=np.polyfit(xs,ys,1)
        ax.plot(xs,intercepto+pendiente*xs,":",color=ORO,lw=2,label=f"Tendencia ({pendiente:+.2f} s/posición)")
        ax.set(xlabel="Posición experimental",ylabel="Tiempo (s)",xlim=(.5,24.5),ylim=(0,None),xticks=xs)
        ax.legend(loc="best",frameon=False)
        guardar(fig,nombre)
    def barras_bloque(fs,nombre,clave,titulo,ylabel,porcentaje=False):
        fig,ax=figura(titulo)
        vals=[f[clave] for f in fs]
        ax.bar(range(1,5),[v if v is not None else 0 for v in vals],color=PALETA,width=.62)
        ax.set(xticks=range(1,5),xticklabels=["B1","B2","B3","B4"],ylabel=ylabel,ylim=(0,105 if porcentaje else None))
        for i,v in enumerate(vals,1):
            ax.annotate("—" if v is None else f"{v:.1f}",(i,v or 0),xytext=(0,5),textcoords="offset points",ha="center")
        guardar(fig,nombre)
    def correcciones(r,nombre):
        fig,ax=figura("Corrección final por tipo de error")
        claves=["tasa_omisiones_final_pct","tasa_fp_pct","tasa_limites_pct"]
        vals=[r[k] for k in claves]
        ax.bar(["Omisiones","Falsos positivos","Límites"],[v or 0 for v in vals],color=PALETA[:3],width=.55)
        ax.set(ylabel="Corregidos / plantados (%)",ylim=(0,110))
        for i,v in enumerate(vals):ax.text(i,(v or 0)+3,"—" if v is None else f"{v:.1f}%",ha="center")
        guardar(fig,nombre)
    def acciones(r,nombre):
        fig,ax=figura("Acciones registradas")
        vals=[r[k] for k in ("spans_aceptados","spans_rechazados","spans_editados","no_detectados_marcados","spans_abiertos")]
        ax.bar(["Aceptar","Rechazar","Editar","Marcar","Abrir panel"],vals,color=[AZUL,ROJO,ORO,VERDE,GRIS])
        ax.set(ylabel="Número de eventos");ax.yaxis.set_major_locator(MaxNLocator(integer=True))
        guardar(fig,nombre)
    linea_tiempo(m["posiciones"],"global_tiempo_posicion")
    barras_bloque(m["bloques"],"global_omisiones_bloque","tasa_omisiones_marcadas_pct","Omisiones marcadas por bloque","Marcadas / plantadas (%)",True)
    barras_bloque(m["bloques"],"global_tiempo_bloque","tiempo_media_s","Tiempo medio por documento y bloque","Tiempo (s)")
    barras_bloque(m["bloques"],"global_panel_bloque","panel_pct","Propuestas abiertas por bloque","Propuestas únicas abiertas (%)",True)
    correcciones(m["global"],"global_correcciones")
    acciones(m["global"],"global_acciones")
    ps=m["participantes"]
    fig,ax=figura("Evolución pareada: primer y último bloque")
    for p in ps:
        a,b=p["omisiones_b1_pct"],p["omisiones_b4_pct"]
        ax.plot([1,4],[a,b],"o-",alpha=.5,color=ROJO if b<a else VERDE if b>a else GRIS,lw=1.5)
    ax.set(xticks=[1,4],xticklabels=["Bloque 1","Bloque 4"],ylabel="Omisiones marcadas (%)",ylim=(-4,104))
    guardar(fig,"global_pareado")
    fig,ax=figura("Distribución del tiempo por bloque")
    ax.boxplot([[f["tiempo_documento_s"] for f in m["detalle"] if f["bloque"]==b] for b in range(1,5)],tick_labels=["B1","B2","B3","B4"],patch_artist=True,boxprops={"facecolor":"#dde9f6"})
    ax.set_ylabel("Tiempo por documento (s)");guardar(fig,"global_cajas_tiempo")
    for k,nombre,xlabel in [("tiempo_media_s","global_scatter_tiempo","Tiempo medio por documento (s)"),("panel_pct","global_scatter_panel","Propuestas únicas abiertas (%)")]:
        fig,ax=figura("Relación descriptiva con la detección de omisiones")
        for p in ps:
            ax.scatter(p[k],p["tasa_omisiones_marcadas_pct"],color=AZUL,alpha=.8)
        ax.set(xlabel=xlabel,ylabel="Omisiones marcadas (%)",ylim=(-4,104))
        guardar(fig,nombre)
    fig,ax=figura("Omisiones marcadas por participante y posición",ancho=10,alto=max(3.2,.3*len(ps)+1.9))
    ids=[p["sesion"] for p in ps]
    tabla={(f["sesion"],f["posicion"]):f for f in m["detalle"]}
    matriz=np.array([[100*tabla[s,i]["omisiones_marcadas"]/tabla[s,i]["omisiones_plantadas"] if tabla[s,i]["omisiones_plantadas"] else np.nan for i in range(1,25)] for s in ids])
    cmap=plt.get_cmap("RdYlGn").copy();cmap.set_bad("#dbe0e6")
    im=ax.imshow(matriz,aspect="auto",cmap=cmap,vmin=0,vmax=100)
    ax.grid(False);ax.set(xticks=range(24),xticklabels=range(1,25),yticks=range(len(ids)),yticklabels=ids,xlabel="Posición experimental")
    for i in (5.5,11.5,17.5):ax.axvline(i,color="white",lw=2)
    fig.colorbar(im,ax=ax,label="Omisiones marcadas (%)",shrink=.8);guardar(fig,"global_calor")
    cats=[c for c in m["categorias_acciones"] if c["nivel"]=="global"]
    fig,ax=figura("Acciones por categoría de identificador",alto=4.5)
    x=np.arange(len(cats));ok=[c["correctas"] for c in cats];mal=[c["incorrectas"] for c in cats]
    ax.bar(x,ok,color=VERDE,label="Correctas");ax.bar(x,mal,bottom=ok,color=ROJO,label="Incorrectas")
    ax.set(xticks=x,xticklabels=[c["tipo"] for c in cats],ylabel="Acciones (no identificadores únicos)")
    ax.tick_params(axis="x",labelrotation=30);ax.legend(frameon=False);guardar(fig,"global_categorias")
    for i,p in enumerate(ps,1):
        codigo=p["sesion"];pref=f"p{i:03}"
        linea_tiempo([f for f in m["posiciones_individuales"] if f["sesion"]==codigo],f"{pref}_tiempo_posicion",True)
        bs=[f for f in m["bloques_individuales"] if f["sesion"]==codigo]
        barras_bloque(bs,f"{pref}_omisiones_bloque","tasa_omisiones_marcadas_pct","Omisiones marcadas por bloque","Marcadas / plantadas (%)",True)
        acciones(p,f"{pref}_acciones")
        correcciones(p,f"{pref}_correcciones")
        barras_bloque(bs,f"{pref}_tiempo_bloque","tiempo_media_s","Tiempo medio por bloque","Tiempo (s)")
