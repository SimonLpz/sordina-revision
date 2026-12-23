"use strict";
const D=JSON.parse(document.getElementById("datos").textContent), M=D.metricas, G=M.global;
const $=id=>document.getElementById(id);
const fmt=(x,d=1)=>x==null?"—":Number(x).toLocaleString("es-ES",{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=x=>x==null?"—":fmt(x)+" %";
const secs=x=>x==null?"—":fmt(x)+" s";
const duracionEstudio=x=>{
 const segundos=Math.round(x);
 return Math.floor(segundos/60)+" min "+String(segundos%60).padStart(2,"0")+" s";
};
const entero=x=>fmt(x,0);
const pval=x=>x==null?"—":x<.0001?"< 0,0001":fmt(x,4);
const signo=(v,d=1)=>v==null?"—":(v>0?"+":"")+fmt(v,d);
const el=(tag,cls,txt)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(txt!==undefined)a.textContent=txt;return a;};
const contenido=$("contenido");
let seleccionado=M.participantes[0].sesion, actual="General", chartObserver=null;
const secciones=["General","Participantes","Bloques","Estadística","Validación"];
$("estado").textContent=(D.demo?"Datos ficticios · ":"Análisis local · ")+G.participantes+" participantes";
if(D.demo){$("aviso").hidden=false;$("aviso").textContent="DEMOSTRACIÓN — Estos resultados son ficticios y no representan participantes del estudio.";}
function titulo(t,sub){contenido.append(el("h1","",t),el("p","muted",sub));}
function tarjetas(r,individual=false){
 const datos=[["Omisiones marcadas",pct(r.tasa_omisiones_marcadas_pct)],["Omisiones corregidas al aprobar",pct(r.tasa_omisiones_final_pct)],["Errores corregidos",pct(r.tasa_correccion_pct)],["Tiempo medio por documento",secs(r.tiempo_media_s)],["Propuestas únicas abiertas",pct(r.panel_pct)],["Falsas alarmas",entero(r.falsas_alarmas)]];
 if(individual)datos.push(["Duración del estudio",duracionEstudio(r.duracion_estudio_s)],["Acciones",entero(r.acciones)]);
 else datos.unshift(["Participantes",entero(r.participantes)],["Documentos revisados",entero(r.documentos)]);
 const section=el("div","tarjetas");
 for(const [k,v] of datos){const c=el("div","tarjeta");c.append(el("span","",k),el("strong","",v));section.append(c);}contenido.append(section);
}
function panel(t){const s=el("div","panel");s.append(el("h2","",t));contenido.append(s);return s;}
function tabla(padre,filas,cols){
 const wrap=el("div","tabla"),t=el("table"),head=el("thead"),tr=el("tr");
 cols.forEach(c=>{const h=el("th","",c[0]);h.scope="col";tr.append(h);});head.append(tr);t.append(head);
 const body=el("tbody");for(const r of filas){const row=el("tr");for(const c of cols){row.append(el("td","",c[2]?c[2](r[c[1]]):String(r[c[1]]??"—")));}body.append(row);}
 t.append(body);wrap.append(t);padre.append(wrap);
}
function descargas(padre,nombre){const links=el("div","descargas");for(const ext of ["png","svg"]){const a=el("a","",ext.toUpperCase());a.href="graficas/"+nombre+"."+ext;a.download=nombre+"."+ext;links.append(a);}padre.append(links);}
function galeria(items){const g=el("div","grid");for(const [nombre,t] of items){const p=el("div","grafica");p.append(el("h2","",t));const img=el("img");img.src="graficas/"+nombre+".png";img.alt=t;img.loading="lazy";p.append(img);descargas(p,nombre);g.append(p);}contenido.append(g);}
function trend(ys){const xs=ys.map((_,i)=>i+1),xbar=12.5,ybar=ys.reduce((a,b)=>a+b,0)/24;const m=xs.reduce((a,x,i)=>a+(x-xbar)*(ys[i]-ybar),0)/xs.reduce((a,x)=>a+(x-xbar)**2,0);return [m,ybar-m*xbar];}
function tiempo(fs,ind,pref,detalle){
 const p=panel("Tiempo por posición de aparición"),ys=fs.map(f=>f.tiempo_media_s),med=fs.map(f=>f.tiempo_mediana_s),[m,b]=trend(ys);
 const delta=ys[23]-ys[0],r=el("div","resumen-linea");
 for(const [k,v] of [["Primero",secs(ys[0])],["Último",secs(ys[23])],["Cambio",signo(delta)+" s ("+signo(delta/ys[0]*100)+" %)"],["Pendiente",signo(m,2)+" s/posición"]]){const e=el("span","",k+": ");e.append(el("strong","",v));r.append(e);}p.append(r);
 const legend=el("div","leyenda");for(const [c,k] of [["azul",ind?"Tiempo":"Media"],...(!ind?[["verde","Mediana"]]:[]),["oro","Tendencia lineal"]]){const s=el("span");s.append(el("i","muestra "+c),document.createTextNode(k));legend.append(s);}p.append(legend);
 const w=el("div","chart-wrap"),canvas=el("canvas"),tip=el("div","tooltip");tip.hidden=true;canvas.setAttribute("role","img");canvas.setAttribute("aria-label","Gráfico de tiempos por posición. Los valores exactos están en la tabla de debajo.");w.append(canvas,tip);p.append(w);let geom;
 function pintar(){
  const W=canvas.clientWidth,H=canvas.clientHeight;if(!W||!H)return;const dpr=window.devicePixelRatio||1;canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
  const c=canvas.getContext("2d");c.scale(dpr,dpr);const L=55,R=15,T=30,B=46,gw=W-L-R,gh=H-T-B;
  const max=Math.max(...ys,...med,b+m,b+24*m,1);const paso=Math.max(1,Math.ceil(max/5/5)*5),lim=paso*5;
  const x=i=>L+(i-.5)*gw/24,y=v=>T+gh-(v/lim)*gh;geom={x,y,L,gw,W};
  c.font="11px system-ui";c.textAlign="center";c.textBaseline="middle";
  const bg=["#eff5fc","#edf7f3","#fbf7ef","#fbf0ef"];
  for(let i=0;i<4;i++){c.fillStyle=bg[i];c.fillRect(L+i*gw/4,T,gw/4,gh);c.fillStyle="#52647a";c.fillText("B"+(i+1),L+(i+.5)*gw/4,T-11);}
  for(let i=0;i<=5;i++){const v=i*paso,yy=y(v);c.strokeStyle="#dbe4ee";c.beginPath();c.moveTo(L,yy);c.lineTo(W-R,yy);c.stroke();c.fillStyle="#52647a";c.textAlign="right";c.fillText(v,L-8,yy);}
  c.textAlign="center";for(let i=1;i<=24;i++){c.fillStyle="#52647a";c.fillText(i,x(i),T+gh+14);}
  c.fillText("Posición de aparición",L+gw/2,H-9);c.save();c.translate(13,T+gh/2);c.rotate(-Math.PI/2);c.fillText("Tiempo (s)",0,0);c.restore();
  function line(a,color,dash,dot){c.strokeStyle=color;c.lineWidth=2;c.setLineDash(dash);c.beginPath();a.forEach((v,i)=>i?c.lineTo(x(i+1),y(v)):c.moveTo(x(i+1),y(v)));c.stroke();c.setLineDash([]);if(dot){c.fillStyle=color;a.forEach((v,i)=>{c.beginPath();c.arc(x(i+1),y(v),3,0,Math.PI*2);c.fill();});}}
  c.save();c.beginPath();c.rect(L,T,gw,gh);c.clip();if(!ind)line(med,"#18866d",[5,4],true);line(ys,"#004aad",[],true);line(ys.map((_,i)=>b+m*(i+1)),"#b49a69",[3,5],false);c.restore();
 }
 chartObserver=new ResizeObserver(pintar);chartObserver.observe(canvas);pintar();
 canvas.addEventListener("pointermove",e=>{if(!geom)return;const pos=Math.max(1,Math.min(24,Math.round((e.offsetX-geom.L)/geom.gw*24+.5)));const f=fs[pos-1],d=detalle&&detalle[pos-1];tip.textContent="Posición "+pos+" · B"+Math.ceil(pos/6)+(d?" · "+d.doc:"")+"\n"+(ind?"Tiempo: ":"Media: ")+secs(f.tiempo_media_s)+(ind?"":"\nMediana: "+secs(f.tiempo_mediana_s));tip.hidden=false;tip.style.left=Math.max(4,Math.min(geom.W-tip.offsetWidth-5,geom.x(pos)+8))+"px";tip.style.top=Math.max(5,Math.min(260,geom.y(ys[pos-1])-35))+"px";});
 canvas.addEventListener("pointerleave",()=>{tip.hidden=true;});
 descargas(p,pref+"_tiempo_posicion");
 const det=el("details");det.append(el("summary","","Ver valores por posición"));tabla(det,fs.map((f,i)=>({...f,doc:detalle?.[i].doc})),[["Posición","posicion"],...(ind?[["Documento","doc"]]:[]),[ind?"Tiempo":"Media (s)","tiempo_media_s",secs],...(!ind?[["Mediana","tiempo_mediana_s",secs]]:[]),["Omisiones marcadas","tasa_omisiones_marcadas_pct",pct]]);p.append(det);
}
const colsBloque=[["Bloque","bloque"],["Omisiones plantadas","omisiones_plantadas"],["Marcadas","omisiones_marcadas"],["Tasa marcadas","tasa_omisiones_marcadas_pct",pct],["Tasa final","tasa_omisiones_final_pct",pct],["FP corregidos","tasa_fp_pct",pct],["Límites corregidos","tasa_limites_pct",pct],["Panel","panel_pct",pct],["Tiempo medio","tiempo_media_s",secs],["Falsas alarmas","falsas_alarmas"],["Acciones","acciones"]];
function general(){
 titulo("Resumen del estudio","Duración media del estudio por participante: "+duracionEstudio(G.duracion_estudio_media_s)+". Desde la apertura del primer documento hasta la aprobación del último.");
 tarjetas(G);tiempo(M.posiciones,false,"global");
 const p=panel("Comparación del inicio y el final");p.append(el("p","","Mejoran: "+G.mejoran+" · Empeoran: "+G.empeoran+" · Sin cambios: "+G.iguales+" (omisiones marcadas, B4 frente a B1)."));
 tabla(p,M.participantes,[["Participante","sesion"],["B1","omisiones_b1_pct",pct],["B4","omisiones_b4_pct",pct],["Cambio (pp)","cambio_omisiones_pp",v=>signo(v)],["Duración del estudio","duracion_estudio_s",duracionEstudio],["Media por documento","tiempo_media_s",secs],["Tiempo 1→24 (%)","cambio_tiempo_posicion_pct",v=>signo(v)+" %"],["Evolución","evolucion"]]);
 galeria([["global_omisiones_bloque","Detección por bloque"],["global_correcciones","Correcciones finales"],["global_tiempo_bloque","Tiempo medio por bloque"],["global_acciones","Acciones realizadas"],["global_categorias","Tipos de identificador"],["global_calor","Mapa de calor por posición"],["global_scatter_tiempo","Tiempo y detección"],["global_scatter_panel","Panel y detección"]]);
 const c=panel("Resultados por documento del corpus");
 tabla(c,M.documentos,[["Documento","doc"],["Revisiones","documentos"],["Tiempo medio","tiempo_media_s",secs],["Omisiones marcadas","tasa_omisiones_marcadas_pct",pct],["Corrección final","tasa_correccion_pct",pct],["Panel","panel_pct",pct]]);
}
function participante(){
 titulo("Participantes","Selecciona un código para explorar el recorrido individual.");
 const row=el("div","selector"),l=el("label","","Código de sesión"),sel=el("select");sel.id="participante";l.htmlFor=sel.id;
 for(const p of M.participantes){const o=el("option","",p.sesion);o.value=p.sesion;sel.append(o);}sel.value=seleccionado;sel.addEventListener("change",()=>{seleccionado=sel.value;render("Participantes");$("participante").focus();});row.append(l,sel);contenido.append(row);
 const i=M.participantes.findIndex(p=>p.sesion===seleccionado),r=M.participantes[i],pref="p"+String(i+1).padStart(3,"0"),fs=M.detalle.filter(f=>f.sesion===seleccionado);
 tarjetas(r,true);tiempo(M.posiciones_individuales.filter(f=>f.sesion===seleccionado),true,pref,fs);
 const p=panel("Resultados por bloque");tabla(p,M.bloques_individuales.filter(f=>f.sesion===seleccionado),colsBloque);
 galeria([[pref+"_omisiones_bloque","Omisiones marcadas"],[pref+"_tiempo_bloque","Tiempo medio"],[pref+"_correcciones","Correcciones finales"],[pref+"_acciones","Acciones registradas"]]);
 const x=panel("Detalle de los 24 documentos");tabla(x,fs,[["Posición","posicion"],["Documento","doc"],["Bloque","bloque"],["Tiempo","tiempo_documento_s",secs],["Hasta final","tiempo_hasta_final_s",secs],["Tras final","tiempo_despues_final_s",secs],["Omisiones plantadas","omisiones_plantadas"],["Marcadas","omisiones_marcadas"],["Corregidas al aprobar","omisiones_detectadas"],["FP corregidos","falsos_positivos_rechazados"],["Límites corregidos","limites_incorrectos_corregidos"],["Panel único","spans_abiertos_unicos"],["Falsas alarmas","falsas_alarmas"]]);
}
function bloques(){
 titulo("Bloques","Cada bloque agrupa seis documentos consecutivos según el orden de presentación.");
 const p=panel("Indicadores por bloque");tabla(p,M.bloques,colsBloque);
 galeria([["global_omisiones_bloque","Omisiones marcadas"],["global_pareado","Cambio pareado B1–B4"],["global_tiempo_bloque","Tiempo medio"],["global_cajas_tiempo","Distribución del tiempo"],["global_panel_bloque","Apertura del panel"]]);
 const q=panel("Participante y bloque");tabla(q,M.bloques_individuales,[["Participante","sesion"],...colsBloque]);
}
function estadistica(){
 titulo("Estadística","Análisis principal pareado y modelo complementario sobre las omisiones marcadas.");
 const w=D.estadistica.wilcoxon,m=D.estadistica.modelo,p=panel("Wilcoxon · B4 frente a B1");
 p.append(el("p","muted","Hipótesis unilateral: se marcan menos omisiones en el cuarto bloque que en el primero. "+w.metodo+"."));
 const r=el("div","tarjetas");for(const [k,v] of [["Pares",w.n],["Diferencias no nulas",w.n_efectivo],["W+",fmt(w.estadistico_w_mas,1)],["p unilateral",pval(w.p)],["Mediana diferencia (pp)",signo(w.mediana_diferencia_pp)],["Correlación biserial por rangos",fmt(w.rango_biserial,3)]]){const c=el("div","tarjeta");c.append(el("span","",k),el("strong","",v));r.append(c);}p.append(r);
 p.append(el("p","",w.estado==="ok"?(w.p<.05?"El contraste resulta compatible con una disminución en B4 (p < 0,05).":"No se obtiene evidencia suficiente de disminución en B4 (p ≥ 0,05).")+" Esto no demuestra causalidad ni ausencia de efecto.":w.motivo));
 const q=panel("Modelo logístico de efectos mixtos");q.append(el("p","muted",m.metodo+"."));
 tabla(q,[m],[["Estado","estado"],["Participantes","n"],["β / 6 posiciones","beta",v=>fmt(v,4)],["OR / posición","odds_ratio_por_posicion",v=>fmt(v,4)],["OR / 6 posiciones","odds_ratio_6_posiciones",v=>fmt(v,4)],["DE intercepto","sigma_participante",v=>fmt(v,4)],["p LR bilateral","p_lrt_bilateral",pval]]);
 q.append(el("p","",m.motivo||""));q.append(el("p","muted","OR inferior a 1 indica menores odds de marcar una omisión al avanzar. El contraste del modelo es aproximado. Con pocos participantes, la estimación de la variabilidad entre ellos y el valor p pueden ser poco fiables."));
 galeria([["global_pareado","Diferencias pareadas"],["global_scatter_tiempo","Tiempo y detección"],["global_scatter_panel","Panel y detección"]]);
}
function validacion(){
 titulo("Validación","El informe se genera solo después de comprobar todos los pares de archivos de entrada.");
 const p=panel("Sesiones comprobadas");tabla(p,D.validacion,[["Sesión","sesion"],["Estado","estado"],["Resultado","detalle"]]);
 const q=panel("Configuración y límites");q.append(el("p","","Versión interfaz: "+D.versiones[0]+" · Corpus: "+D.versiones[1]+". Tiempo mínimo configurado: "+D.minimo+" s."));
 q.append(el("p","muted","Se verifica estructura, lista blanca de campos, referencia del simulador, orden experimental, tiempos y recuentos. No se puede reconstruir el texto, las selecciones ni la corrección final exacta desde los eventos: se usan los agregados exportados por la aplicación."));
 const t=panel("Archivos de resultados");const lista=el("ul");for(const n of ["resumen_global.csv","participantes.csv","bloques.csv","bloques_individuales.csv","posiciones.csv","posiciones_individuales.csv","documentos.csv","detalle_documentos.csv","categorias_acciones.csv","estadistica.json","validacion.csv"]){const li=el("li"),a=el("a","",n);a.href=n;a.download=n;li.append(a);lista.append(li);}t.append(lista);
}
const vistas={General:general,Participantes:participante,Bloques:bloques,"Estadística":estadistica,"Validación":validacion};
function render(t){
 if(chartObserver){chartObserver.disconnect();chartObserver=null;}actual=t;contenido.replaceChildren();contenido.setAttribute("aria-labelledby","tab-"+secciones.indexOf(t));
 for(const b of $("pestanas").children){const activo=b.textContent===t;b.setAttribute("aria-selected",String(activo));b.tabIndex=activo?0:-1;}
 vistas[t]();
}
secciones.forEach((t,i)=>{const b=el("button","",t);b.type="button";b.id="tab-"+i;b.setAttribute("role","tab");b.setAttribute("aria-controls","contenido");b.addEventListener("click",()=>render(t));b.addEventListener("keydown",e=>{let j;if(e.key==="ArrowRight")j=(i+1)%secciones.length;else if(e.key==="ArrowLeft")j=(i+secciones.length-1)%secciones.length;else if(e.key==="Home")j=0;else if(e.key==="End")j=secciones.length-1;else return;e.preventDefault();render(secciones[j]);$("tab-"+j).focus();});$("pestanas").append(b);});
render(actual);
