// Sin indentación a propósito: app.js debe caber en la subida del conector Vercel (<98 KB).
'use strict';
const $=id=>document.getElementById(id);
const TZ='Europe/Madrid';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmtT=ts=>new Date(ts).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit',timeZone:TZ});
const num=(v,d=1)=>v==null||isNaN(v)?'—':Number(v).toLocaleString('es-ES',{minimumFractionDigits:d,maximumFractionDigits:d});
const int=v=>v==null||isNaN(v)?'—':String(Math.round(v));
function ago(ts){
const m=Math.max(0,Math.round((Date.now()-ts)/60000));
if(m<1)return'ahora mismo';
if(m<60)return'hace '+m+' min';
const h=Math.floor(m/60);
return'hace '+h+' h'+(m%60?' '+(m%60)+' min':'');
}
function faltaTexto(ms){
const m=Math.max(0,Math.round(ms/60000));
if(m<1)return'menos de un minuto';
if(m<60)return m+' min';
const h=Math.floor(m/60);
return h+' h'+(m%60?' '+(m%60)+' min':'');
}
function faltaSegundos(ms){
// Formato reloj SIEMPRE 8 caracteres (HH:MM:SS): con fuente monoespaciada
// cada dígito ocupa su sitio fijo y nada baila al cambiar el segundo.
const s=Math.max(0,Math.ceil(ms/1000));
const h=Math.floor(s/3600),m=Math.floor(s%3600/60),ss=s%60;
return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(ss).padStart(2,'0');
}
function sunCd(targetTs){
const key=Math.round(targetTs);
return `<span class="sun-cd" data-sun-cd="${key}">${faltaSegundos(targetTs-Date.now())}</span>`;
}
function cdHMS(ms){
const s=Math.max(0,Math.floor(ms/1000));
const h=Math.floor(s/3600),m=Math.floor(s%3600/60),ss=s%60;
return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(ss).padStart(2,'0');
}
function cdMS(mins){
const s=Math.max(0,Math.floor(mins*60));
return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
}
const CARDINAL=['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSO','SO','OSO','O','ONO','NO','NNO'];
const cardinal=deg=>deg==null?'':CARDINAL[Math.round(((deg%360)+360)%360/22.5)%16];
function madridNow(){return new Date(new Date().toLocaleString('en-US',{timeZone:TZ}))}
const madridToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function dayLabel(ts){
const f=new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'});
const d=f.format(new Date(ts)),hoy=f.format(new Date());
if(d===hoy)return'hoy';
const[y,m,dd]=hoy.split('-').map(Number);
const man=new Date(Date.UTC(y,m-1,dd+1)).toISOString().slice(0,10);
if(d===man)return'mañana';
return new Date(ts).toLocaleDateString('es-ES',{weekday:'long',timeZone:TZ});
}
function madridOffsetMin(ts){
const parts=new Intl.DateTimeFormat('en-US',{timeZone:TZ,hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'}).formatToParts(new Date(ts));
const o={};for(const x of parts)o[x.type]=x.value;
const asUTC=Date.UTC(+o.year,+o.month-1,+o.day,+o.hour%24,+o.minute,+o.second);
return Math.round((asUTC-ts)/60000);
}
function parseMadrid(str){
if(!str)return NaN;
if(/[zZ]|[+-]\d\d:?\d\d$/.test(str))return Date.parse(str);
const m=String(str).match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
if(!m)return Date.parse(str);
const guess=Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0));
return guess-madridOffsetMin(guess)*60000;
}
function madridMidnightEpoch(){
const[y,mo,d]=madridToday().split('-').map(Number);
const guess=Date.UTC(y,mo-1,d);
return guess-madridOffsetMin(guess)*60000;
}
const WCODE={0:'Despejado',1:'Casi despejado',2:'Intervalos nubosos',3:'Cubierto',45:'Niebla',48:'Niebla',51:'Llovizna',53:'Llovizna',55:'Llovizna',56:'Llovizna helada',57:'Llovizna helada',61:'Lluvia débil',63:'Lluvia',65:'Lluvia fuerte',66:'Lluvia helada',67:'Lluvia helada',71:'Nieve débil',73:'Nieve',75:'Nieve fuerte',77:'Nieve',80:'Chubascos',81:'Chubascos',82:'Chubascos fuertes',85:'Chubascos de nieve',86:'Chubascos de nieve',95:'Tormenta',96:'Tormenta con granizo',99:'Tormenta con granizo'};
const ICON={
drop:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3c3.5 4.2 6 7.6 6 10.5a6 6 0 1 1-12 0C6 10.6 8.5 7.2 12 3z"/></svg>',
wind:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8h9a3 3 0 1 0-3-3M3 12h13a3 3 0 1 1-3 3M3 16h6"/></svg>',
wave:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 9c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 3.5-2 5-.8M2 15c2.5-2.5 5-2.5 7.5 0s5 2.5 7.5 0 3.5-2 5-.8"/></svg>',
air:'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 14a8 8 0 1 1 8 7M4 14l-1-5M4 14l5-1"/></svg>',
now:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg>',
sun:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.5 4.5l2 2M17.5 17.5l2 2M19.5 4.5l-2 2M6.5 17.5l-2 2"/></svg>',
transport:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="3"/><circle cx="18" cy="5" r="3"/><path d="M9 19h6a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h1"/></svg>',
news:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="15" height="15" rx="2"/><path d="M18 9h2a1 1 0 0 1 1 1v8a2 2 0 0 1-2 2M7 9h7M7 13h7M7 17h4"/></svg>'
};
let DATA=null;let freshLoaded=false;
// Apellido Sánchez-Gijón no es la ciudad: fuera en ticker, Noticias, Ahora y tarjeta de noticia nueva
const MEDIOS_GIJON=new Set(['El Comercio','La Nueva España','miGijón','La Voz de Asturias','RTPA','Radiotelevisión del Principado de Asturias','Cadena SER','COPE','Onda Cero','Real Sporting','Ayuntamiento','El Folio','Gijón Radio TV','Nortes','La Voz de Gijón','EFE','Europa Press']);
function noticiaFuera(i){
if(!i)return true;
const texto=((i.title||'')+' '+(i.desc||'')+' '+(i.cats||'')+' '+(i.link||''));
const sinApellido=texto.replace(/s[áa]nchez[\s\-–—]+gij[óo]n/gi,'Sánchez');
if(/s[áa]nchez[\s\-–—]+gij[óo]n/i.test(texto)&&!/gij[óo]n|xix[óo]n/i.test(sinApellido))return true;
if(MEDIOS_GIJON.has(i.source))return false;
const norm=sinApellido.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
return !/\b(gijon|xixon|gijones|sporting|molinon|musel|cimavilla|san lorenzo|emtusa|arbeyal|poniente)\b/.test(norm);
}
function filtrarNoticias(d){
if(!d)return d;
if(d.headlines)d.headlines=d.headlines.filter(i=>!noticiaFuera(i));
if(d.stories)d.stories=d.stories.filter(s=>{const items=(s.items&&s.items.length?s.items:[s.lead]).filter(i=>!noticiaFuera(i));if(!items.length)return false;s.items=items;if(noticiaFuera(s.lead))s.lead=items[0];return true;});
return d;
}

let TRANSPORT=null;
let view='ahora';
let transportTab='buses';
let newsFilter='';
let soundOn=false;
let seenLinks=new Set();
let firstLoad=true;
let ticketTimer=null, ticketLink='';
let nextLiveAt=0, liveStartedAt=0;
let busStopId='49', busArrivals=null, nextArrivalsAt=0;
let busArrivalsLoading=false, busArrivalsError=false, arrivalsGen=0;
const BUS_STOPS=[['49','Begoña'],['131','Plaza Europa'],['13','Acuario'],['10','Santolaya'],['73','Rey Pelayo'],['142','Fábrica del Gas'],['675','Albert Einstein'],['780','Parking']];
const NAVICON={
now:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3.2 2"/></svg>',
weather:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3.2"/><path d="M8 2.5v1.6M2.5 8h1.6M4.1 4.1l1.1 1.1M11.9 4.1l-1.1 1.1"/><path d="M10 20h7.2a3.8 3.8 0 0 0 .7-7.5A5.2 5.2 0 0 0 8 14.6 3.4 3.4 0 0 0 10 20z"/></svg>',
sea:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21l1.2-9h3.6L15 21M10.2 12h3.6M10.8 8h2.4l.5 4h-3.4zM9.5 5.5h5M12 5.5V3M5.8 6.2 8 7M18.2 6.2 16 7"/><path d="M2.5 21c2-1.7 4-1.7 6 0s4 1.7 6 0 4-1.7 6 0"/></svg>',
air:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M3 8h10a3 3 0 1 0-3-3M3 12h14a3 3 0 1 1-3 3M3 16h7"/></svg>',
bus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3.5" width="16" height="14" rx="3"/><path d="M4 10h16M7.5 20.5v-3M16.5 20.5v-3"/><circle cx="8" cy="14" r="1" fill="currentColor" stroke="none"/><circle cx="16" cy="14" r="1" fill="currentColor" stroke="none"/></svg>',
news:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M5 4h14M5 8h14M5 12h9M5 16h11M5 20h7"/></svg>'
};
const VIEWS=[['ahora','Ahora',NAVICON.now],['tiempo','Tiempo',NAVICON.weather],['mar','Mar',NAVICON.sea],['aire','Aire',NAVICON.air],['buses','Transporte',NAVICON.bus],['noticias','Noticias',NAVICON.news]];
function reconcile(oldNode,newNode){
if(oldNode.nodeType!==newNode.nodeType||oldNode.nodeName!==newNode.nodeName){
oldNode.replaceWith(newNode);return;
}
if(oldNode.nodeType===3){
if(oldNode.nodeValue!==newNode.nodeValue){
const p=oldNode.parentElement;
oldNode.nodeValue=newNode.nodeValue;
if(p&&p.dataset&&p.dataset.flash!==undefined&&!p.closest('.noflash')){
p.classList.remove('flash');void p.offsetWidth;p.classList.add('flash');
}
}
return;
}
if(oldNode.nodeType!==1)return;
for(const a of[...oldNode.attributes])if(!newNode.hasAttribute(a.name))oldNode.removeAttribute(a.name);
for(const a of[...newNode.attributes])if(oldNode.getAttribute(a.name)!==a.value)oldNode.setAttribute(a.name,a.value);
const tag=oldNode.tagName;
if(tag==='DETAILS')oldNode.open=oldNode.open;
if(tag==='INPUT'&&document.activeElement===oldNode)return;
reconcileChildren(oldNode,newNode);
}
function reconcileChildren(oldNode,newNode){
const oldKids=[...oldNode.childNodes],newKids=[...newNode.childNodes];
const keyOf=n=>n.nodeType===1?(n.dataset&&n.dataset.k)||'':'';
const oldByKey=new Map();
oldKids.forEach(n=>{const k=keyOf(n);if(k)oldByKey.set(k,n)});
let cursor=0;
for(const nk of newKids){
const k=keyOf(nk);
let match=null;
if(k&&oldByKey.has(k)){match=oldByKey.get(k);oldByKey.delete(k)}
else if(cursor<oldKids.length&&!keyOf(oldKids[cursor])&&oldKids[cursor].nodeName===nk.nodeName)match=oldKids[cursor];
if(match){
if(oldNode.childNodes[cursor]!==match)oldNode.insertBefore(match,oldNode.childNodes[cursor]||null);
reconcile(match,nk);
}else{
const fresh=nk.cloneNode(true);
if(fresh.nodeType===1&&fresh.dataset&&fresh.dataset.enter!==undefined)fresh.classList.add('enter');
oldNode.insertBefore(fresh,oldNode.childNodes[cursor]||null);
}
cursor++;
}
while(oldNode.childNodes.length>newKids.length)oldNode.lastChild.remove();
}
function paint(el,html){
if(el._painted===html)return;
const y=window.scrollY;
if(!el.childNodes.length){el.innerHTML=html}
else{
const tpl=document.createElement('template');
tpl.innerHTML=html;
const frag=document.createElement('div');
frag.append(...tpl.content.childNodes);
reconcileChildren(el,frag);
}
el._painted=html;
if(window.scrollY!==y)window.scrollTo(0,y);
}
let chartSeq=0;
function chart(points,{unit='',color='#2fb9d8',fmt=v=>num(v,1),bands=null,now=true,peak=null,axisTicks=null,horizon=null}={}){
const pts=points.filter(p=>p.v!=null&&!isNaN(p.v)).sort((a,b)=>a.ts-b.ts);
if(pts.length<3)return'';
const W=640,H=120,P=8;
const vs=pts.map(p=>p.v);let min=Math.min(...vs),max=Math.max(...vs);
if(horizon!=null){min=Math.min(min,horizon);max=Math.max(max,horizon)}
const span=(max-min)||1;
const t0=pts[0].ts,t1=pts[pts.length-1].ts,tspan=(t1-t0)||1;
const x=ts=>P+(ts-t0)/tspan*(W-2*P);
const y=v=>H-14-((v-min)/span)*(H-34);
const line=pts.map(p=>x(p.ts).toFixed(1)+','+y(p.v).toFixed(1)).join(' ');
const data=esc(JSON.stringify(pts.map(p=>[p.ts,p.v])));
const bandColor=v=>{if(!bands)return color;for(const[lim,c]of bands)if(v<=lim)return c;return bands[bands.length-1][1]};
const strokes=bands
?pts.slice(1).map((p,i)=>`<line x1="${x(pts[i].ts).toFixed(1)}" y1="${y(pts[i].v).toFixed(1)}" x2="${x(p.ts).toFixed(1)}" y2="${y(p.v).toFixed(1)}" stroke="${bandColor((pts[i].v+p.v)/2)}" stroke-width="3" stroke-linecap="round"/>`).join('')
:`<polyline points="${line}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
const nowTs=Date.now();
const showNow=now&&nowTs>=t0&&nowTs<=t1;
const pctOf=ts=>x(ts)/W*100;
const nowPct=showNow?Math.max(15,Math.min(85,pctOf(nowTs))):0;
const showPeak=peak&&peak.ts>=t0&&peak.ts<=t1;
const peakPct=showPeak?Math.max(24,Math.min(76,pctOf(peak.ts))):0;
const autoTicks=axisTicks&&axisTicks.length?axisTicks:[0,.25,.5,.75,1].map(f=>{
const ts=t0+(t1-t0)*f;
return{ts,label:(t1-t0)>36*3600e3?new Date(ts).toLocaleDateString('es-ES',{weekday:'short',day:'numeric',timeZone:TZ}):fmtT(ts)};
});
const axisHTML=`<div class="axis ticks">${autoTicks.map((tick,i)=>{
const pct=Math.max(0,Math.min(100,pctOf(tick.ts)));
const cls=i===0?' first':i===autoTicks.length-1?' last':'';
return `<span class="${cls.trim()}" style="left:${pct.toFixed(2)}%">${esc(tick.label)}</span>`;
}).join('')}</div>`;
const yScale=`<div class="yscale top">máx. ${esc(fmt(max))}${esc(unit)}</div><div class="yscale bottom">mín. ${esc(fmt(min))}${esc(unit)}</div>`;
const gridLines=[max,(max+min)/2,min].map(v=>`<line x1="${P}" y1="${y(v).toFixed(1)}" x2="${W-P}" y2="${y(v).toFixed(1)}" stroke="rgba(238,246,252,.10)" stroke-width="1"/>`).join('');
const hasHorizon=horizon!=null&&horizon>min&&horizon<max;
const hy=hasHorizon?y(horizon):0;
const clipId='hclip'+(++chartSeq);
const areaPoints=hasHorizon?`${line} ${W-P},${hy.toFixed(1)} ${P},${hy.toFixed(1)}`:`${P},${H-8} ${line} ${W-P},${H-8}`;
const horizonSVG=hasHorizon?`<defs><clipPath id="${clipId}day"><rect x="0" y="0" width="${W}" height="${hy.toFixed(1)}"/></clipPath><clipPath id="${clipId}night"><rect x="0" y="${hy.toFixed(1)}" width="${W}" height="${(H-hy).toFixed(1)}"/></clipPath></defs>
      <rect x="${P}" y="6" width="${W-2*P}" height="${(hy-6).toFixed(1)}" fill="#f5d13d" opacity="0.07"/>
      <rect x="${P}" y="${hy.toFixed(1)}" width="${W-2*P}" height="${(H-8-hy).toFixed(1)}" fill="#1d4e89" opacity="0.28"/>
      <polygon points="${areaPoints}" fill="#f5d13d" opacity="0.22" clip-path="url(#${clipId}day)"/>
      <polygon points="${areaPoints}" fill="#2b6cb0" opacity="0.45" clip-path="url(#${clipId}night)"/>
      <line x1="${P}" y1="${hy.toFixed(1)}" x2="${W-P}" y2="${hy.toFixed(1)}" stroke="#eef6fc" stroke-width="1.6" opacity="0.75"/>`:'';
return `<div class="chart${showPeak?' has-peak':''}${showNow?' has-now':''}" data-chart="${data}" data-unit="${esc(unit)}" data-ymin="${min}" data-ymax="${max}"${showPeak?` data-peak-pct="${pctOf(peak.ts).toFixed(2)}"`:''}>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
      ${gridLines}
      ${hasHorizon?horizonSVG:`<polygon points="${areaPoints}" fill="${color}" opacity="0.12"/>`}
      ${strokes}
      ${showPeak?`<line x1="${x(peak.ts).toFixed(1)}" y1="6" x2="${x(peak.ts).toFixed(1)}" y2="${H-8}" stroke="#f5d13d" stroke-width="1.6" stroke-dasharray="2 4" opacity="0.9"/>
      <circle cx="${x(peak.ts).toFixed(1)}" cy="${y(peak.v).toFixed(1)}" r="5" fill="#f5d13d" stroke="#0a1c30" stroke-width="2"/>`:''}
      ${showNow?`<line class="nowline" x1="${x(nowTs).toFixed(1)}" y1="6" x2="${x(nowTs).toFixed(1)}" y2="${H-8}" stroke="#eef6fc" stroke-width="1.6" stroke-dasharray="4 4" opacity="0.85"/>
      <circle class="nowdot" r="4.5" fill="#fff" stroke="#0a1c30" stroke-width="2"/>`:''}
      <circle class="cdot" r="5" fill="${color}" opacity="0"/>
    </svg>
    ${showNow?`<div class="nowtag" style="left:${nowPct.toFixed(2)}%">ahora ${fmtT(nowTs)}</div>`:''}
    ${showPeak?`<div class="peaktag" style="left:${peakPct.toFixed(2)}%">${esc(peak.label)}</div>`:''}
    ${hasHorizon?`<div class="horizontag" style="top:${hy.toFixed(1)}px">horizonte 0°</div>`:''}
    ${yScale}
    <div class="tip"></div>
    ${axisHTML}
  </div>`;
}
function updateNowMarkers(){
const nowTs=Date.now();
document.querySelectorAll('[data-chart]').forEach(el=>{
const tag=el.querySelector('.nowtag'),line=el.querySelector('.nowline'),dot=el.querySelector('.nowdot');
if(!tag||!line)return;
let pts=el._pts;
if(!pts){try{pts=el._pts=JSON.parse(el.dataset.chart)}catch(e){return}}
const t0=pts[0][0],t1=pts[pts.length-1][0];
if(nowTs<t0||nowTs>t1){tag.style.display='none';line.style.display='none';if(dot)dot.style.display='none';return}
tag.style.display='';line.style.display='';if(dot)dot.style.display='';
const f=(nowTs-t0)/((t1-t0)||1);
const clampTag=(pct,node)=>{const w=el.clientWidth,tw=node?node.offsetWidth:0;if(!w||!tw)return Math.max(15,Math.min(85,pct));const m=Math.min(50,(tw/2+2)/w*100);return Math.max(m,Math.min(100-m,pct))};
const tagPct=clampTag((8+f*(640-16))/640*100,tag);
tag.style.left=tagPct+'%';
tag.style.transform='translateX(-50%)';
const peakTag=el.querySelector('.peaktag'),peakPct=parseFloat(el.dataset.peakPct);
if(peakTag&&!isNaN(peakPct))peakTag.style.left=clampTag(peakPct,peakTag)+'%';
const txt='ahora '+fmtT(nowTs);
if(tag.textContent!==txt)tag.textContent=txt;
const x=8+f*(640-16);
line.setAttribute('x1',x);line.setAttribute('x2',x);
if(dot){
let i=pts.findIndex(p=>p[0]>=nowTs);if(i<1)i=1;if(i>=pts.length)i=pts.length-1;
const[ta,va]=pts[i-1],[tb,vb]=pts[i];
const v=va+(vb-va)*((nowTs-ta)/((tb-ta)||1));
const vs=pts.map(p=>p[1]),min=parseFloat(el.dataset.ymin)!=null&&!isNaN(parseFloat(el.dataset.ymin))?parseFloat(el.dataset.ymin):Math.min(...vs),ymax=parseFloat(el.dataset.ymax),span=((!isNaN(ymax)?ymax:Math.max(...vs))-min)||1;
dot.setAttribute('cx',x);
dot.setAttribute('cy',120-14-((v-min)/span)*86);
}
});
}
function bindCharts(root){
root.querySelectorAll('[data-chart]:not([data-bound])').forEach(el=>{
el.dataset.bound='1';
const pts=JSON.parse(el.dataset.chart),unit=el.dataset.unit||'';
const tip=el.querySelector('.tip'),dot=el.querySelector('.cdot'),svg=el.querySelector('svg');
const vs=pts.map(p=>p[1]),min=!isNaN(parseFloat(el.dataset.ymin))?parseFloat(el.dataset.ymin):Math.min(...vs),max=!isNaN(parseFloat(el.dataset.ymax))?parseFloat(el.dataset.ymax):Math.max(...vs),span=(max-min)||1;
const move=e=>{
const r=svg.getBoundingClientRect();
const cx=(e.touches?e.touches[0].clientX:e.clientX);
const frac=Math.max(0,Math.min(1,(cx-r.left)/r.width));
const target=pts[0][0]+frac*(pts[pts.length-1][0]-pts[0][0]);
let i=0,best=1e18;
pts.forEach((p,j)=>{const d=Math.abs(p[0]-target);if(d<best){best=d;i=j}});
const[ts,v]=pts[i];
tip.textContent=fmtT(ts)+' · '+num(v,1)+unit;
tip.style.left=((ts-pts[0][0])/((pts[pts.length-1][0]-pts[0][0])||1)*100)+'%';
tip.style.top=((120-14-((v-min)/span)*86)/120*100)+'%';
tip.classList.add('show');
dot.setAttribute('cx',8+(ts-pts[0][0])/((pts[pts.length-1][0]-pts[0][0])||1)*(640-16));
dot.setAttribute('cy',120-14-((v-min)/span)*86);
dot.setAttribute('opacity','1');
};
const hide=()=>{tip.classList.remove('show');dot.setAttribute('opacity','0')};
el.addEventListener('pointermove',move);
el.addEventListener('pointerdown',move);
el.addEventListener('pointerleave',hide);
el.addEventListener('touchmove',move,{passive:true});
el.addEventListener('touchend',hide);
});
updateNowMarkers();
}
function citizen(){return DATA&&DATA.citizen?DATA.citizen:null}
function forecast(){return DATA&&DATA.weather?DATA.weather.forecast:null}
function marine(){return DATA&&DATA.weather?DATA.weather.marine:null}
function airM(){return DATA?DATA.airMeasured:null}
function tempNow(){
const c=citizen(),a=airM();
if(c&&c.temp!=null)return{v:c.temp,src:'Somió',ts:c.latest};
if(a&&a.tempMeasured&&a.tempMeasured.value!=null)return{v:a.tempMeasured.value,src:'Ayuntamiento',ts:a.tempMeasured.latest};
const f=forecast();
return f?{v:f.current.temperature_2m,src:'modelo',ts:Date.parse(f.current.time)}:null;
}
function humNow(){
const c=citizen(),a=airM();
if(c&&c.humidity!=null)return{v:c.humidity,src:'Somió',ts:c.latest};
if(a&&a.humidityMeasured&&a.humidityMeasured.value!=null)return{v:a.humidityMeasured.value,src:'Ayuntamiento',ts:a.humidityMeasured.latest};
return null;
}
function windNow(){
const c=citizen(),a=airM();
if(c&&c.wind!=null)return{v:c.wind,dir:c.windDir,src:'Somió',ts:c.latest,gust:c.windMax};
if(a&&a.windMeasured&&a.windMeasured.value!=null)return{v:a.windMeasured.value,dir:a.windMeasured.dir,src:'Ayuntamiento',ts:a.windMeasured.latest};
return null;
}
function tideNow(){
const t=DATA&&DATA.tides;
if(!t||!t.extrema||t.extrema.length<2)return null;
const ex=t.extrema,now=Date.now();
let prev=null,next=null;
for(const e of ex){if(e.ts<=now)prev=e;else{next=e;break}}
if(!prev||!next)return{next:next||ex[0],h:null,rising:null,source:t.source};
const f=(now-prev.ts)/(next.ts-prev.ts);
const h=prev.h+(next.h-prev.h)*(1-Math.cos(Math.PI*f))/2;
return{h,next,prev,rising:next.type==='Pleamar',source:t.source,extrema:ex};
}
function airCategory(means){
const mi=typeof measuredAirIndex==='function'?measuredAirIndex():null;
if(mi){const b=eaqiBand(mi.index);if(b)return{name:b.name,color:b.color}}
if(!means)return null;
const bands=[[5,15,10,60,20,'Buena','#5fce62'],[15,45,25,100,40,'Razonablemente buena','#a3d635'],[50,120,60,120,125,'Moderada','#f5d13d'],[90,195,100,160,190,'Desfavorable','#f59e0b'],[140,270,150,180,275,'Muy desfavorable','#f97316'],[1e9,1e9,1e9,1e9,1e9,'Extremadamente desfavorable','#e11d2e']];
const vals=[means.pm25,means.pm10,means.no2,means.o3,means.so2];
for(const b of bands)if(vals.every((v,i)=>v==null||v<=b[i]))return{name:b[5],color:b[6]};
return{name:'Extremadamente desfavorable',color:'#e11d2e'};
}
const EAQI_BREAKS={
pm25:{label:'PM2,5',pts:[0,5,15,50,90,140]},
pm10:{label:'PM10',pts:[0,15,45,120,195,270]},
no2:{label:'NO₂',pts:[0,10,25,60,100,150]},
o3:{label:'Ozono O₃',pts:[0,60,100,120,160,180]},
so2:{label:'SO₂',pts:[0,20,40,125,190,275]}};
function subIndex(key,v){
const pts=EAQI_BREAKS[key].pts,idx=[0,20,40,60,80,100];
if(v==null||isNaN(v))return null;
for(let i=1;i<pts.length;i++)if(v<=pts[i])
return idx[i-1]+(idx[i]-idx[i-1])*(v-pts[i-1])/(pts[i]-pts[i-1]);
return 100+Math.min(20,(v-pts[5])/pts[5]*20);
}
function measuredAirIndex(){
const a=airM();if(!a||!a.stations)return null;
let best=null;
for(const st of a.stations)for(const key of Object.keys(EAQI_BREAKS)){
const v=st[key],si=subIndex(key,v);
if(si!=null&&(!best||si>best.index))
best={index:Math.round(si),key,label:EAQI_BREAKS[key].label,value:v,station:st.name};
}
return best;
}
function worstStation(){
const a=airM();if(!a||!a.stations)return null;
let worst=null,worstScore=-1;
for(const s of a.stations){
const score=Math.max(s.pm25||0,s.no2||0,(s.pm10||0)/2);
if(score>worstScore){worstScore=score;worst=s}
}
return worst;
}
function storyIsBreaking(story){
const items=(story.items||[]).slice().sort((a,b)=>a.ts-b.ts);
if(!items.length)return false;
const lastNovelty=Math.max(...items.map(i=>i.ts));
if(Date.now()-lastNovelty>3600e3)return false;
for(let i=0;i<items.length;i++){
const srcs=new Set();let windowEnd=items[i].ts;
for(let j=i;j<items.length&&items[j].ts-items[i].ts<=30*60000;j++){
srcs.add(items[j].source);windowEnd=items[j].ts;
}
if(srcs.size>=3&&Date.now()-windowEnd<18*3600e3)return true;
}
return false;
}
function alertLevel(a){
if(a.level)return a.level;
if(/extreme/i.test(a.severity||'')||/rojo|red/i.test((a.title||'')+(a.event||'')))return'rojo';
if(/severe/i.test(a.severity||'')||/naranja|orange/i.test((a.title||'')+(a.event||'')))return'naranja';
return'amarillo';
}
function activeAlerts(){
const now=Date.now();
return(DATA&&DATA.alerts||[]).filter(a=>a.expires>now&&(!a.onset||a.onset<=now));
}
function severeAlerts(){
return activeAlerts().filter(a=>alertLevel(a)==='naranja'||alertLevel(a)==='rojo');
}
function freshSevereAlerts(){
const now=Date.now();
return severeAlerts().filter(a=>{
const start=a.onset||a.sent;
return start&&now-start<3600e3;
});
}
function breakingStory(){
return(DATA&&DATA.stories||[]).find(s=>storyIsBreaking(s))||null;
}
function headlineClass(title){
const n=(title||'').length;
return n<=60?'lg':n<=110?'md':'sm';
}
const SOURCE_COLORS={'El Comercio':'#2fb9d8','La Nueva España':'#e4572e','miGijón':'#5fce62','Cadena SER':'#f5d13d','COPE':'#7dd3fc','Onda Cero':'#a78bfa','RTPA':'#38bdf8','Ayuntamiento':'#94a3b8','gijon.es':'#94a3b8','drupal.gijon.es':'#94a3b8','Real Sporting':'#e11d2e','La Voz de Asturias':'#f59e0b','Europa Press':'#c084fc','EFE':'#94a3b8'};
const sourceColor=s=>SOURCE_COLORS[s]||'#2fb9d8';
function storyCard(story,{hero=false}={}){
const lead=story.lead,breaking=storyIsBreaking(story);
const tag=breaking?'<span class="pill tag alert">Última hora</span>':'';
const others=(story.items||[]).filter(i=>i.link!==lead.link);
return `<article class="card story" data-k="story-${esc(lead.link)}">
    <div class="meta-line">
      <span class="pill"><i style="background:${sourceColor(lead.source)}"></i>${esc(lead.source)}</span>
      ${tag}<span class="tiny">${ago(lead.ts)}</span>
    </div>
    <a href="${esc(lead.link)}" target="_blank" rel="noopener">
      <div class="headline ${hero?headlineClass(lead.title):'md'}" data-enter>${esc(lead.title)}</div>
    </a>
    ${others.length?`<div class="also">${others.slice(0,4).map(i=>
`<a href="${esc(i.link)}" target="_blank" rel="noopener"><b>${esc(i.source)}</b><span>${esc(i.title)}</span></a>`).join('')}
      ${story.sources&&story.sources.length>1?`<span class="tiny">Lo cuentan ${story.sources.length} medios</span>`:''}
    </div>`:''}
  </article>`;
}
function alertsHTML(){return alertsMiniHTML()}
function alertsMiniHTML(){
const al=activeAlerts();
if(!al.length)return'';
const rank={rojo:3,naranja:2,amarillo:1};
return `<div class="alerts-mini">${al.slice().sort((x,y)=>(rank[alertLevel(y)]||0)-(rank[alertLevel(x)]||0)||x.expires-y.expires)
.map(a=>{const level=alertLevel(a);const mins=Math.max(0,Math.ceil((a.expires-Date.now())/60000));const left='faltan '+Math.floor(mins/60)+' h '+(mins%60)+' min';return `<div class="alert-mini alert-${level}" title="${esc(a.description||'')}"><b>AEMET ${level}</b><span>${esc(a.phenomenon||a.event||'Aviso')} · hasta las ${fmtT(a.expires)} · <span class="alert-left" data-exp="${a.expires}">${left}</span></span>${a.description?`<span>${esc(a.description)}</span>`:``}</div>`}).join('')}</div>`;
}
const BS=(t,r,x)=>({t:t||[],r:r||[],x:x||{}});
const BUS_LINES=[
['1','#169CD8','Hospital de Cabueñes','desde El Cerilleru',{lab:BS([375,395,410,1326],[[420,540,9],[540,1310,12]]),sat:BS([1330,1350],[[425,1310,15]]),sun:BS([1330,1350],[[425,1310,15]])}],
['1','#169CD8','El Cerilleru','desde Hospital de Cabueñes',{lab:BS([390,1326,1341],[[420,510,20],[510,1320,12]]),sat:BS([440,1360,1380],[[470,1340,15]]),sun:BS([440,1360,1380],[[470,1340,15]])}],
['2','#38bdf8','Hospital de Cabueñes','desde El Corte Inglés',{lab:BS([380,1290],[[420,1260,30]]),sat:BS([420,1320],[[440,1280,40]]),sun:BS([420,1320],[[440,1280,40]])}],
['2','#38bdf8','El Corte Inglés','desde Hospital de Cabueñes',{lab:BS([435,460,1330],[[495,1290,30]]),sat:BS([450,1330],[[480,1280,40]]),sun:BS([450,1330],[[480,1280,40]])}],
['4','#ff8a3d','Campus Universitario','desde El Lauredal · laborable lectivo',{lab:BS([385,405,1300,1320],[[428,1280,15]],{385:['Viñao','desde El Lauredal · laborable lectivo · parcial'],405:['Viñao','desde El Lauredal · laborable lectivo · parcial'],1300:['Viñao','desde El Lauredal · laborable lectivo · parcial']}),labNo:BS([1320],[[380,1300,20]],{}),sat:BS([1320],[[440,1300,20]]),sun:BS([1320],[[440,1300,20]])}],
['4','#ff8a3d','El Lauredal','desde Campus Universitario · laborable lectivo',{lab:BS([390,430,450,1320],[[470,1300,15]],{390:['El Lauredal','desde Viñao · laborable lectivo'],430:['El Lauredal','desde Viñao · laborable lectivo'],450:['El Lauredal','desde Viñao · laborable lectivo']}),labNo:BS([1335],[[390,1320,20]],{}),sat:BS([450,470],[[480,1340,20]]),sun:BS([450,470],[[480,1340,20]])}],
['6','#DF057E','Porceyo','desde El Musel',{lab:BS([460,480,1330],[[520,1290,20]],{1330:['La Gota Leche','desde El Musel · termina en La Gota Leche']}),sat:BS([],[ [420,1320,30]]),sun:BS([],[ [420,1320,30]])}],
['6','#DF057E','El Musel','desde Porceyo',{lab:BS([380,1340],[[510,1320,20]],{380:['El Musel','desde Santa Bárbara'],1340:['L’Humedal','desde Porceyo · termina en L’Humedal']}),sat:BS([440],[[465,1335,30]],{440:['El Musel','desde Plaza Europa']}),sun:BS([420,440],[[480,1320,30]])}],
['6','#DF057E','Zarracina','desde El Musel · por Pol. Porceyo',{lab:BS([320,390,420,440,500,620,740,860,980,1100,1200],[],{320:['El Continental','desde El Cerilleru · parcial'],390:['Zarracina','desde El Musel · 06:40 El Cerilleru · por Pol. Porceyo']}),sat:BS([]),sun:BS([])}],
['6','#DF057E','El Musel','desde Zarracina · por Pol. Porceyo',{lab:BS([420,445,470,490,550,670,790,910,1030,1150,1250]),sat:BS([]),sun:BS([])}],
['10','#c084fc','Hospital de Cabueñes','desde Pumarín · por Somió',{lab:BS([380,400,1365],[[420,1340,12]],{1365:['Plaza Villamanín','desde Pumarín · por Somió · parcial']}),sat:BS([390,1320,1340,1365],[[420,1300,15]],{390:['Plaza Villamanín','desde Pumarín · por Somió · parcial'],1320:['Candenal','desde Pumarín · por Somió · parcial'],1340:['Candenal','desde Pumarín · por Somió · parcial'],1365:['Plaza Villamanín','desde Pumarín · por Somió · parcial']}),sun:BS([390,1320,1340,1365],[[420,1300,15]],{390:['Plaza Villamanín','desde Pumarín · por Somió · parcial'],1320:['Candenal','desde Pumarín · por Somió · parcial'],1340:['Candenal','desde Pumarín · por Somió · parcial'],1365:['Plaza Villamanín','desde Pumarín · por Somió · parcial']})}],
['10','#c084fc','Pumarín','desde Hospital de Cabueñes · por Somió',{lab:BS([390,420,1340,1360,1390],[[440,1320,12]],{390:['Pumarín','desde Plaza Villamanín · por Somió']}),sat:BS([390,420,1360,1380,1395],[[450,1340,15]],{390:['Pumarín','desde Plaza Villamanín · por Somió'],420:['Pumarín','desde Plaza Villamanín · por Somió'],1360:['Pumarín','desde Candenal · por Somió'],1380:['Pumarín','desde Candenal · por Somió'],1395:['Pumarín','desde Plaza Villamanín · por Somió']}),sun:BS([390,420,1360,1380,1395],[[450,1340,15]],{390:['Pumarín','desde Plaza Villamanín · por Somió'],420:['Pumarín','desde Plaza Villamanín · por Somió'],1360:['Pumarín','desde Candenal · por Somió'],1380:['Pumarín','desde Candenal · por Somió'],1395:['Pumarín','desde Plaza Villamanín · por Somió']})}],
['12','#ff5da2','Contrueces','desde El Cerilleru',{lab:BS([315,360,380,1340,1360],[[390,1320,12]],{315:['Contrueces (Ronda Exterior)','El Musel → El Cerilleru → Contrueces (Ronda Exterior)']}),sat:BS([390,420,1365],[[440,1350,15]]),sun:BS([390,420,1380],[[440,1360,15]])}],
['12','#ff5da2','El Cerilleru','desde Contrueces',{lab:BS([325,360,390,1390],[[405,1365,12]],{325:['El Cerilleru','Contrueces → El Musel → El Cerilleru']}),sat:BS([390,1395],[[420,1380,15]]),sun:BS([390,425,1395],[[440,1380,15]])}],
['15','#FBBA13','Hospital de Cabueñes','desde Nuevo Roces',{lab:BS([330,360,375,1335],[[390,1320,12]],{330:['Plaza L’Carmen','desde Nuevo Roces · parcial'],360:['CODEMA','desde Nuevo Roces · parcial'],375:['Viesques','desde Nuevo Roces · parcial']}),sat:BS([1380],[[420,1360,15]]),sun:BS([1380],[[420,1360,15]])}],
['15','#FBBA13','Nuevo Roces','desde Hospital de Cabueñes',{lab:BS([360,410,430,450,1335],[[470,1320,12]],{360:['Nuevo Roces','desde Plaza Europa'],410:['Nuevo Roces','desde Viesques']}),sat:BS([465,480,1365],[[490,1350,15]]),sun:BS([465,480,1365],[[490,1350,15]])}],
['18','#F2A7C9','Hospital de Cabueñes','desde Nuevo Gijón',{lab:BS([380,420,1320],[[440,1300,15]]),sat:BS([390,440],[[465,1305,30]]),sun:BS([440],[[465,1305,30]])}],
['18','#F2A7C9','Nuevo Gijón','desde Hospital de Cabueñes',{lab:BS([420,1340],[[450,1320,15]]),sat:BS([430,1340],[[480,1320,30]]),sun:BS([450,1340],[[480,1320,30]])}],
['20','#B0115A','Somió','desde Nuevo Roces',{lab:BS([440],[[450,1290,30]]),sat:BS([440],[[450,1290,30]]),sun:BS([440],[[450,1290,30]])}],
['20','#B0115A','Nuevo Roces','desde Somió',{lab:BS([450,490],[[510,1320,30]]),sat:BS([450,490],[[510,1320,30]]),sun:BS([450,490],[[510,1320,30]])}],
['25','#B96A15','L’Infanzón','desde Tremañes',{lab:BS([510,630,690,870,990,1050,1170],[[450,1290,60]],{510:['La Olla','desde Tremañes · prolongación'],630:['Cementerio de Deva','desde Tremañes · todos los días'],690:['Cementerio de Deva','desde Tremañes · todos los días'],870:['La Olla','desde Tremañes · prolongación'],990:['Cementerio de Deva','desde Tremañes · todos los días'],1050:['Cementerio de Deva','desde Tremañes · todos los días'],1170:['La Olla','desde Tremañes · prolongación']}),sat:BS([630,690,990,1050],[[510,1290,60]],{630:['Cementerio de Deva','desde Tremañes · todos los días'],690:['Cementerio de Deva','desde Tremañes · todos los días'],990:['Cementerio de Deva','desde Tremañes · todos los días'],1050:['Cementerio de Deva','desde Tremañes · todos los días']}),sun:BS([630,690,990,1050],[[510,1290,60]],{630:['Cementerio de Deva','desde Tremañes · todos los días'],690:['Cementerio de Deva','desde Tremañes · todos los días'],990:['Cementerio de Deva','desde Tremañes · todos los días'],1050:['Cementerio de Deva','desde Tremañes · todos los días']})}],
['25','#B96A15','Tremañes','desde L’Infanzón',{lab:BS([415,420,440,480,685,745,1045,1105,1335],[[510,1290,60]],{415:['Tremañes','desde El Continental'],420:['Tremañes','desde Álvarez Garaya'],440:['Tremañes','desde Álvarez Garaya'],480:['Tremañes','desde Álvarez Garaya'],685:['Tremañes','desde Cementerio de Deva · todos los días'],745:['Tremañes','desde Cementerio de Deva · todos los días'],1045:['Tremañes','desde Cementerio de Deva · todos los días'],1105:['Tremañes','desde Cementerio de Deva · todos los días']}),sat:BS([480,685,745,1045,1105,1335],[[510,1290,60]],{480:['Tremañes','desde Álvarez Garaya · solo sábados'],685:['Tremañes','desde Cementerio de Deva · todos los días'],745:['Tremañes','desde Cementerio de Deva · todos los días'],1045:['Tremañes','desde Cementerio de Deva · todos los días'],1105:['Tremañes','desde Cementerio de Deva · todos los días']}),sun:BS([685,745,1045,1105,1335],[[510,1290,60]],{685:['Tremañes','desde Cementerio de Deva · todos los días'],745:['Tremañes','desde Cementerio de Deva · todos los días'],1045:['Tremañes','desde Cementerio de Deva · todos los días'],1105:['Tremañes','desde Cementerio de Deva · todos los días']})}],
['14','#ABCC5B','L’Infanzón','desde Sotiello · por Tremañes · todos los días',{lab:BS([380,1260,1320],[[420,1200,60]],{1260:['Álvarez Garaya','desde Sotiello · por Tremañes'],1320:['Álvarez Garaya','desde Sotiello · por Tremañes']}),sat:BS([380,1260,1320],[[420,1200,60]],{1260:['Álvarez Garaya','desde Sotiello · por Tremañes'],1320:['Álvarez Garaya','desde Sotiello · por Tremañes']}),sun:BS([380,1260,1320],[[420,1200,60]],{1260:['Álvarez Garaya','desde Sotiello · por Tremañes'],1320:['Álvarez Garaya','desde Sotiello · por Tremañes']})}],
['14','#ABCC5B','Sotiello','desde L’Infanzón · por Tremañes · todos los días',{lab:BS([380],[[420,1260,60]]),sat:BS([380],[[420,1260,60]]),sun:BS([380],[[420,1260,60]])}],
['16','#532911','Vega','desde Estación de Ferrocarril',{lab:BS([1380],[[440,1320,20]],{460:['Samartín','desde Estación de Ferrocarril'],600:['Samartín','desde Estación de Ferrocarril'],840:['Samartín','desde Estación de Ferrocarril'],1000:['Samartín','desde Estación de Ferrocarril'],1220:['Samartín','desde Estación de Ferrocarril'],1280:['Samartín','desde Estación de Ferrocarril']}),sat:BS([1300,1335,1365],[[435,1245,30]],{1005:['Samartín','desde Estación de Ferrocarril'],1275:['Samartín','desde Estación de Ferrocarril']}),sun:BS([1300,1335,1365],[[435,1245,30]],{1005:['Samartín','desde Estación de Ferrocarril'],1275:['Samartín','desde Estación de Ferrocarril']})}],
['16','#532911','Estación de Ferrocarril','desde Vega',{lab:BS([380,420,450,1290,1350,1380],[[440,1260,20]],{450:['Estación de Ferrocarril','desde Universidad Laboral']}),sat:BS([440,1335,1380],[[480,1320,30]],{1335:['L’Humedal','desde Vega']}),sun:BS([440,1335,1380],[[480,1320,30]],{1335:['L’Humedal','desde Vega']})}],
['24','#34d399','La Pedrera','desde Monteana',{lab:BS([],[[420,1260,120]]),sat:BS([],[[420,1260,120]]),sun:BS([],[[540,1260,120]])}],
['24','#34d399','Mareo','desde Monteana',{lab:BS([475],[[600,1200,120]]),sat:BS([],[[480,1200,120]]),sun:BS([])}],
['24','#34d399','Plaza Europa','desde Monteana · laborable',{lab:BS([450,510]),sat:BS([]),sun:BS([])}],
['24','#34d399','Monteana','desde La Pedrera',{lab:BS([1250,1310],[[480,1200,120]]),sat:BS([1250,1310],[[480,1200,120]]),sun:BS([1310],[[480,1200,120]])}],
['24','#34d399','Monteana','desde Mareo',{lab:BS([410,1250],[[540,1140,120]]),sat:BS([410,1250],[[540,1140,120]]),sun:BS([])}],
['24','#34d399','Monteana','desde San Andrés',{lab:BS([475,540,600,840,900,1200]),sat:BS([540,840]),sun:BS([])}],
['E71','#f87171','Hospital de Cabueñes','exprés · desde Gran Capitán · laborable',{lab:BS([],[[420,1290,30]]),sat:BS([]),sun:BS([])}],
['E71','#f87171','Gran Capitán','exprés · desde Hospital de Cabueñes · laborable',{lab:BS([],[[465,1335,30]]),sat:BS([]),sun:BS([])}],
['M1','#2dd4bf','La Campa Torres','microbús · desde El Muselín',{lab:BS([],[[450,1290,120]]),sat:BS([585,855,1140]),sun:BS([765])}],
['M1','#2dd4bf','El Muselín','microbús · desde La Campa Torres',{lab:BS([1335],[[510,1230,120]],{1335:['Fátima','microbús · desde La Campa Torres']}),sat:BS([630,900,1095]),sun:BS([600,1095])}],
['M2','#F4A185','Hospital de Cabueñes','microbús · desde Gota de Leche · por Deva',{lab:BS([],[[510,1230,120]]),sat:BS([480,750,990,1200]),sun:BS([660,825,990,1170])}],
['M2','#F4A185','Gota de Leche','microbús · desde Hospital de Cabueñes · por Deva',{lab:BS([],[[450,1290,120]]),sat:BS([525,795,1035,1245]),sun:BS([705,1035,1215])}],
['M3','#38bdf8','Porceyo','microbús · desde Sotiello · laborable',{lab:BS([420,660,900,1140]),sat:BS([]),sun:BS([])}],
['M3','#38bdf8','Sotiello','microbús · desde Porceyo · laborable',{lab:BS([600,840,1080]),sat:BS([]),sun:BS([])}],
['M4','#818cf8','Porceyo','microbús · desde Ruedes · laborable',{lab:BS([540,780,1020]),sat:BS([]),sun:BS([])}],
['M4','#818cf8','Ruedes','microbús · desde Porceyo · laborable',{lab:BS([480,720,960,1200]),sat:BS([]),sun:BS([])}],
['M4','#818cf8','Sotiello','microbús · desde Ruedes (Iglesia) · laborable',{lab:BS([1260]),sat:BS([]),sun:BS([])}],
['35','#a78bfa','Hospital de Cabueñes','directo · desde Nuevo Roces · solo laborable lectivo',{lab:BS([440,500]),labNo:BS([]),sat:BS([]),sun:BS([])}],
['35','#a78bfa','Nuevo Roces','directo · desde Hospital de Cabueñes · solo laborable lectivo',{lab:BS([800,860]),labNo:BS([]),sat:BS([]),sun:BS([])}],
['36','#fde047','Casa del Mar','desde La Xuveria · solo laborable lectivo',{lab:BS([480]),labNo:BS([]),sat:BS([]),sun:BS([])}],
['36','#fde047','La Xuveria','desde Casa del Mar · solo laborable lectivo',{lab:BS([885]),labNo:BS([]),sat:BS([]),sun:BS([])}],
['34','#fbbf24','El Musel','nocturna diaria · Plaza L’Humedal → Fátima → El Musel',{all:BS([1370,1440,1500])}],
['34','#fbbf24','La Gota Leche','nocturna diaria · El Musel → Fátima → La Gota Leche',{all:BS([1400,1470,1520])}],
['B1','#818cf8','L’Humedal','Búho · desde El Cerilleru',{buho:BS([],[ [1410,1770,60]])}],
['B1','#818cf8','El Cerilleru','Búho · desde L’Humedal',{buho:BS([],[ [1440,1800,60]])}],
['B2','#818cf8','L’Humedal','Búho · desde Nuevo Roces · Pumarín',{buho:BS([],[ [1410,1770,60]])}],
['B2','#818cf8','Nuevo Roces','Búho · desde L’Humedal · Pumarín',{buho:BS([],[ [1440,1800,60]])}],
['B3','#818cf8','L’Humedal','Búho · desde Montevil',{buho:BS([],[ [1410,1770,60]])}],
['B3','#818cf8','Montevil','Búho · desde L’Humedal',{buho:BS([],[ [1440,1800,60]])}],
['B4','#818cf8','L’Humedal','Búho · desde Vega · Viesques · L’Arena',{buho:BS([],[ [1410,1770,60]])}],
['B4','#818cf8','Vega','Búho · desde L’Humedal · L’Arena · Viesques',{buho:BS([],[ [1440,1800,60]])}],
['B5','#818cf8','Tremañes','Búho · desde L’Humedal',{buho:BS([1410,1530,1650,1770])}],
['B5','#818cf8','La Gota Leche','Búho · desde Tremañes',{buho:BS([1440,1560,1680,1800])}],
['B6','#818cf8','Somió','Búho · desde La Gota Leche',{buho:BS([1470,1590,1710])}],
['B6','#818cf8','L’Humedal','Búho · desde Somió',{buho:BS([1500,1620,1740])}]];
const EXTRA_LINE_COLORS={'B3':'#4A5A53','B4':'#1A3E76','B6':'#5D7D95','14':'#ABCC5B','16':'#532911','21':'#4ade80','24':'#34d399','26':'#f472b6','30':'#B80B00','35':'#a78bfa','36':'#fde047','E71':'#f87171','E72':'#fb923c','E73':'#facc15','M1':'#2dd4bf','M2':'#F4A185','M3':'#38bdf8','M4':'#818cf8'};
function lineColor(line){
if(EXTRA_LINE_COLORS[String(line)])return EXTRA_LINE_COLORS[String(line)];
const found=BUS_LINES.find(([l])=>l===String(line));
return found?found[1]:'#94a3b8';}
function lineTextColor(line){
const hex=lineColor(line).replace('#','');
const r=parseInt(hex.slice(0,2),16),g=parseInt(hex.slice(2,4),16),b=parseInt(hex.slice(4,6),16);
return (0.299*r+0.587*g+0.114*b)<140?'#fff':'#0a1a28';}
function busDestDetail(line,dest,detail,type,t,weekday){
if(line==='6'&&type==='sat'&&dest==='Porceyo')return['Alcampo','desde El Musel · sábado'];
if(line==='6'&&type==='sun'&&dest==='Porceyo')return['Plaza Europa','desde El Musel · domingo/festivo'];
if(line==='6'&&type==='sat'&&dest==='El Musel'&&detail==='desde Porceyo')return['El Musel','desde Alcampo · sábado'];
if(line==='6'&&type==='sun'&&dest==='El Musel'&&detail==='desde Porceyo')return['El Musel','desde Plaza Europa · domingo/festivo'];
if(line==='4'&&type==='labNo'&&dest==='Campus Universitario')return['Viesques (Albert Einstein)','desde El Lauredal · laborable no lectivo'];
if(line==='4'&&type==='labNo'&&dest==='El Lauredal')return['El Lauredal','desde Viesques (Albert Einstein) · laborable no lectivo'];
if(line==='4'&&weekday===0&&dest==='Campus Universitario'&&t<900)return['El Rastro','desde El Lauredal · domingo hasta las 15:00'];
if(line==='4'&&weekday===0&&dest==='El Lauredal'&&t<=900)return['El Lauredal','desde El Rastro · domingo hasta las 15:00'];
if(line==='4'&&(type==='sat'||type==='sun')&&dest==='Campus Universitario')return['Viesques (Albert Einstein)','desde El Lauredal'];
if(line==='4'&&(type==='sat'||type==='sun')&&dest==='El Lauredal')return['El Lauredal','desde Viesques (Albert Einstein)'];
return[dest,detail];}
function easterSunday(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;return new Date(y,mo-1,da)}
function isHolidayGijon(d){const y=d.getFullYear(),md=(d.getMonth()+1)*100+d.getDate();
const iso=y+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
if(['2026-11-02','2026-12-07'].includes(iso))return true;
if([101,106,501,815,908,1012,1101,1206,1208,1225,629].includes(md))return true;
const e=easterSunday(y),diff=Math.round((new Date(y,d.getMonth(),d.getDate())-e)/86400e3);
return diff===-3||diff===-2||diff===-47}
function isSchoolDayGijon(d){const iso=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
if(['2026-10-30','2026-11-03','2026-11-04','2027-02-08','2027-02-09','2027-04-30','2027-05-03'].includes(iso))return false;
if(iso>='2026-12-23'&&iso<='2027-01-10')return false;
if(iso>='2027-03-22'&&iso<='2027-03-28')return false;
const mo=d.getMonth();if(mo===6||mo===7)return false;
if(mo===11&&d.getDate()>=24)return false;if(mo===0&&d.getDate()<=6)return false;
return true}
function busDayType(d){if(isHolidayGijon(d)||d.getDay()===0)return'sun';if(d.getDay()===6)return'sat';return isSchoolDayGijon(d)?'lab':'labNo'}
function buhoNight(d){const md=(d.getMonth()+1)*100+d.getDate();
if(md===1224||md===1231)return false;
const mo=d.getMonth();if(mo===6||mo===7)return true;
if(d.getDay()===5||d.getDay()===6)return true;
const next=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1);
return isHolidayGijon(next)}
function busSpecTimes(spec){const out=[...spec.t];
for(const[a,b,h]of spec.r)for(let t=a;t<=b;t+=h)out.push(t);
return[...new Set(out)].sort((x,y)=>x-y)}
function emtusaRules(){const out=[];
for(const n of TRANSPORT?.emtusaNotices?.notices||[])for(const r of n.rules||[])out.push({...r,noticeTitle:n.title,noticeUrl:n.url});
return out}
function normPlace(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
.replace(/cerillero/g,'cerilleru').replace(/^el |^la |^l'/,'').trim()}
function ruleExceptionMins(rule,kind,line,detail0){
const originPart=normPlace(String(detail0||'').replace(/^desde\s+/i,'').split('·')[0]);
for(const e of rule.exceptions?.[kind]||[]){
if(e.line!==line)continue;
const eo=normPlace(e.origin);
if(originPart.includes(eo)||eo.includes(originPart))return e.mins;}
return null}
function useFreshSchedule(sched){
if(!sched?.auto||sched.verified===false||sched.date!==madridToday()||!sched.lines)return false;
const md=+sched.date.slice(5,7)*100+ +sched.date.slice(8,10);
let earliest=Infinity,latest=-Infinity,total=0,withService=0,lateCore=0;
for(const[line,deps]of Object.entries(sched.lines)){
const clean=(deps||[]).filter(d=>Number.isInteger(d.mins)&&d.mins>=0&&d.mins<1440&&d.dest);
if(clean.length!==(deps||[]).length)return false;
total+=clean.length;if(clean.length)withService++;
if(line!=='34'&&clean.length){
const first=Math.min(...clean.map(d=>d.mins));
earliest=Math.min(earliest,first);latest=Math.max(latest,...clean.map(d=>d.mins));
if(!['35','36','E71'].includes(line)&&first>=510)lateCore++;}}
if(withService<12||total<200)return false;
if(md===1225||md===101)return true;
// Día normal con primera salida a las 09:30 o más tarde, muchas líneas
// tardías o servicio que acaba pronto = horario festivo servido por
// error (26/12/2026); manda el patrón verificado.
const dow=new Date(sched.date+'T12:00:00Z').getUTCDay();
// Sábado/domingo ninguna diurna sale antes de las 06:20: si el
// «horario de hoy» trae salidas laborables de madrugada (2/1/2027),
// es el día anterior y manda el patrón de fin de semana.
if((dow===0||dow===6)&&earliest<370)return false;
return earliest<570&&lateCore<6&&latest>=1200}
function nextBuses(){
const now=madridNow(),minsNow=now.getHours()*60+now.getMinutes()+now.getSeconds()/60,out=[];
for(let off=-1;off<=1;off++){
const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+off);
const type=busDayType(d),buho=buhoNight(d);
const md=(d.getMonth()+1)*100+d.getDate();
const iso=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const rules=emtusaRules();
const grandes=rules.find(r=>r.type==='grandes-superficies-l6');
const christmas=rules.find(r=>r.type==='christmas');
for(const[line,color,dest0,detail0,sched]of BUS_LINES){
const grandesDates=grandes?grandes.dates:['2026-12-20','2026-12-27','2027-01-03','2027-01-10'];
const lineType=(line==='6'&&grandesDates.includes(iso))?'sat':type;
const spec=sched.all||(sched.buho?(buho?sched.buho:null):(sched[lineType]||sched.lab));
if(!spec)continue;
let times=busSpecTimes(spec);
const isLastDay=christmas?christmas.lastDates.includes(iso):(md===1224||md===1231);
const isFirstDay=christmas?christmas.firstDates.includes(iso):(md===1225||md===101);
if(isLastDay){
if(sched.all||sched.buho)times=[];
else if(times.length){const last=christmas
?(ruleExceptionMins(christmas,'last',line,detail0)??christmas.lastMins)
:((line==='2'&&dest0==='El Corte Inglés')?1185:(line==='25'?1170:1200));
times=times.filter(t=>t<=last);if(!times.includes(last))times.push(last);}}
if(isFirstDay){
if(!sched.all&&!sched.buho&&times.length){
const key=line+'|'+dest0;
const first=christmas
?(ruleExceptionMins(christmas,'first',line,detail0)??christmas.firstMins)
:({'1|Hospital de Cabueñes':620,'1|El Cerilleru':625,'2|Hospital de Cabueñes':640,'2|El Corte Inglés':640,'4|Campus Universitario':620,'4|El Lauredal':630,'10|Hospital de Cabueñes':620,'10|Pumarín':620,'12|Contrueces':615,'12|El Cerilleru':620,'15|Hospital de Cabueñes':625,'18|Hospital de Cabueñes':615}[key]??630);
times=times.filter(t=>t>=first);if(!times.includes(first))times.unshift(first);}}
for(let t of [...new Set(times)].sort((a,b)=>a-b)){
const diff=off*1440+t-minsNow;
if(diff<-1||diff>2880)continue;
const tt=((t%1440)+1440)%1440;
let[dest,detail]=busDestDetail(line,dest0,detail0,lineType,t,d.getDay());
const ov=spec.x&&spec.x[t];if(ov){dest=ov[0];detail=ov[1]}
if(isFirstDay&&line==='4'&&dest0==='Campus Universitario'&&t===620)detail='desde El Lauredal · primera salida de Navidad/Año Nuevo';
if(isFirstDay&&line==='4'&&dest0==='El Lauredal'&&t===630)detail='desde Corín Tellado · primera salida de Navidad/Año Nuevo';
if(isFirstDay&&line==='25'&&t===630){dest=dest0;detail=detail0+' · primera salida de Navidad/Año Nuevo'}
out.push({line,color,dest,detail,mins:diff,
time:String(Math.floor(tt/60)).padStart(2,'0')+':'+String(Math.floor(tt%60)).padStart(2,'0'),
tomorrow:off>0||(off===0&&t>=1440)});}}}
const sched=TRANSPORT?.emtusaSchedule;
if(useFreshSchedule(sched)){
const rules=emtusaRules();
const christmas=rules.find(r=>r.type==='christmas');
const iso=madridToday(),md=+iso.slice(5,7)*100+ +iso.slice(8,10);
const isLastDay=christmas?christmas.lastDates.includes(iso):(md===1224||md===1231);
const isFirstDay=christmas?christmas.firstDates.includes(iso):(md===1225||md===101);
const fresh=[];
for(const[line,deps]of Object.entries(sched.lines)){
if(line==='34')continue;
const entries=BUS_LINES.filter(b=>b[0]===line);
let list=(deps||[]).map(d=>({...d}));
if(isLastDay&&list.length){
const byDest={};
for(const d of list){const e=entries.find(b=>normPlace(b[2])===normPlace(d.dest))||entries[0];
const last=christmas?(ruleExceptionMins(christmas,'last',line,e?e[3]:'')??christmas.lastMins):1200;
(byDest[d.dest]=byDest[d.dest]||{last});}
list=list.filter(d=>d.mins<=byDest[d.dest].last);
for(const[dest,info]of Object.entries(byDest))
if(entries.some(b=>normPlace(b[2])===normPlace(dest))&&!list.some(d=>d.dest===dest&&d.mins===info.last))
list.push({mins:info.last,time:String(Math.floor(info.last/60)).padStart(2,'0')+':'+String(info.last%60).padStart(2,'0'),dest,dir:'ida'});}
if(isFirstDay&&list.length){
const byDest={};
for(const d of list){const e=entries.find(b=>normPlace(b[2])===normPlace(d.dest))||entries[0];
const first=christmas?(ruleExceptionMins(christmas,'first',line,e?e[3]:'')??christmas.firstMins):630;
(byDest[d.dest]=byDest[d.dest]||{first});}
list=list.filter(d=>d.mins>=byDest[d.dest].first);
for(const[dest,info]of Object.entries(byDest))
if(entries.some(b=>normPlace(b[2])===normPlace(dest))&&!list.some(d=>d.dest===dest&&d.mins===info.first))
list.push({mins:info.first,time:String(Math.floor(info.first/60)).padStart(2,'0')+':'+String(info.first%60).padStart(2,'0'),dest,dir:'ida'});}
for(const d of list){
const diff=d.mins-minsNow;
if(diff<-1)continue;
const e=entries.find(b=>normPlace(b[2])===normPlace(d.dest))||entries[0];
let dest=d.dest,detail=(e?e[3]:'desde cabecera')+' · horario de hoy';
if(line==='4'&&now.getDay()===0&&d.dir==='ida'){dest=d.mins<900?'El Rastro':'Viesques (Albert Einstein)';detail='desde El Lauredal'+(d.mins<900?' · domingo hasta las 15:00':'')+' · horario de hoy'}
if(line==='4'&&now.getDay()===0&&d.dir==='vuelta')detail=(d.mins<=900?'desde El Rastro · domingo hasta las 15:00':'desde Viesques (Albert Einstein)')+' · horario de hoy';
fresh.push({line,color:lineColor(line),dest,detail,
mins:diff,time:d.time,tomorrow:false,fresh:true});}}
if(fresh.length){
const keep=out.filter(b=>b.tomorrow||b.line==='34'||/^B\d$/.test(b.line));
return [...keep,...fresh].sort((a,b)=>a.mins-b.mins);}}
return out.sort((a,b)=>a.mins-b.mins)}
function busServiceState(buses){
if(!buses.length)return{active:false,first:null};
const first=buses[0];
return{active:first.mins<=60,first}}
function nextTrain(){
const deps=(TRANSPORT&&TRANSPORT.renfe&&TRANSPORT.renfe.departures||[])
.filter(d=>d.dest&&d.ts>Date.now()-60000&&d.ts<Date.now()+3*86400e3).sort((a,b)=>a.ts-b.ts);
if(!deps.length)return null;
const d={...deps[0],mins:(deps[0].ts-Date.now())/60000};
const lv=window.__renfeLive&&window.__renfeLive.trips&&d.trip&&window.__renfeLive.trips[d.trip];
if(lv)d.liveTxt=lv.canceled?'cancelado':(lv.delayMin>=2?'+'+lv.delayMin+' min':'en camino');
return d;
}
let homeLiveAt=0;
async function loadHomeLive(){
if(view!=='ahora'||document.hidden||Date.now()-homeLiveAt<55000)return;
homeLiveAt=Date.now();
try{const r=await fetch('/api/renfe-live',{cache:'no-store'});if(r.ok){window.__renfeLive=await r.json();if(DATA&&view==='ahora')render()}}catch(e){}
}
function nextCta(){
if(!TRANSPORT)return{dep:null,msg:''};
const cta=TRANSPORT.cta;
if(!cta||!cta.departures||!cta.departures.length||(cta.validTo&&cta.validTo<madridToday()))
return{dep:null,msg:'Interurbanos CTA: servicio no disponible temporalmente · estamos intentando recuperarlo.'};
const deps=cta.departures.filter(d=>d.dest&&d.ts>Date.now()-60000&&d.ts<Date.now()+3*86400e3).sort((a,b)=>a.ts-b.ts);
if(!deps.length)return{dep:null,msg:'Interurbanos CTA: servicio no disponible temporalmente · estamos intentando recuperarlo.'};
const d=deps[0],kind=d.kind||(/búho/i.test(d.detail||'')?'Búho':/huca/i.test(d.detail||'')?'HUCA':/circular/i.test(d.detail||'')?'Circular':/\b(directo|express|autopista)\b/i.test(d.detail||'')?'Directo':'Con paradas');
let detail=(d.detail||'').replace(/ · vía /g,' · por ');
if(detail.indexOf(kind+' · ')===0)detail=detail.slice(kind.length+3);
else if(detail===kind)detail='';
const msg=cta.checkedAt&&Date.now()-cta.checkedAt>12*3600e3?'Interurbanos CTA: no se ha podido actualizar · último horario bueno de las '+fmtT(cta.checkedAt)+'.':'';
return{dep:{time:d.time,line:'CTA',color:'#2fb9d8',dest:d.dest,kind,detail:detail||'Interurbano CTA',mins:(d.ts-Date.now())/60000,tomorrow:new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d.ts))!==madridToday()},msg};
}
function viewAhora(){
const t=tempNow(),h=humNow(),w=windNow(),tide=tideNow();
const f=forecast(),c=citizen(),a=airM();
const cat=a?airCategory(a.means):null;
const daily=f&&f.daily;
const range=daily?`previsión de hoy (modelo) ${num(daily.temperature_2m_min[0],0)}°–${num(daily.temperature_2m_max[0],0)}°`+(t&&t.v<daily.temperature_2m_min[0]-0.4?' · ahora medido por debajo de lo previsto':t&&t.v>daily.temperature_2m_max[0]+0.4?' · ahora medido por encima de lo previsto':''):'';
const feels=f?`Sensación de ${num(f.current.apparent_temperature,0)}°`:'';
const sky=f?WCODE[f.current.weather_code]||'':'';
const chips=[];
const chip=(href,icon,main,src)=>`<a class="chip" href="${href}">${icon}<span class="chip-text"><span class="chip-main">${main}</span><span class="src">${src}</span></span></a>`;
if(h)chips.push(chip('#tiempo',ICON.drop,`<b data-flash>${int(h.v)}%</b> humedad`,fmtT(h.ts)));
if(w)chips.push(chip('#tiempo',ICON.wind,`Viento <b data-flash>${int(w.v)} km/h</b> ${cardinal(w.dir)}${w.gust!=null?' · racha máx. hoy <b>'+int(w.gust)+' km/h</b>':''}`,fmtT(w.ts)));
const mi=measuredAirIndex();if(cat)chips.push(chip('#aire',ICON.air,`Aire · <b style="color:${cat.color}">${esc(cat.name)}${mi?' · índice '+mi.index:''}</b>`,`${mi?'manda '+esc(mi.label)+' · ':''}medido`));
if(tide&&tide.next)chips.push(chip('#mar',ICON.wave,`${esc(tide.next.type)} <b>${fmtT(tide.next.ts)}</b>`,`El Musel${tide.h!=null?' · '+num(tide.h,2)+' m '+(tide.rising?'subiendo':'bajando'):''}`));
const story=DATA&&DATA.stories&&DATA.stories[0];
const train=nextTrain(),buses=nextBuses(),bus=buses[0],ctaNext=nextCta();
const moverseItems=[];
if(train)moverseItems.push({time:train.time,line:train.line,color:train.color,dest:train.dest,detail:'Tren · Gijón-Sanz Crespo'+(train.liveTxt?' · '+train.liveTxt:''),mins:train.mins});
if(bus)moverseItems.push(bus);
if(ctaNext.dep)moverseItems.push(ctaNext.dep);
const moverse=moverseItems.sort((a,b)=>a.mins-b.mins).map(depRow);
return `
  <div class="card hero">
    <div class="hero-top"><div><div class="label">Gijón · ahora mismo</div>
    <div class="big" data-flash>${t?num(t.v,1):'—'}<small>°C</small></div></div>${alertsMiniHTML()}</div>
    <p class="sub">${[feels,range,sky].filter(Boolean).join(' · ')}</p>
    <div class="chips">${chips.join('')}</div>
    <p class="tiny" style="margin-top:16px">${c
?`Estación ciudadana de Somió · ${fmtT(c.latest)} · puede variar según el barrio o la zona${a&&a.tempMeasured?` · media oficial del Ayuntamiento ${num(a.tempMeasured.value,1)}° a las ${fmtT(a.tempMeasured.latest)}`:''}`
:t?`Dato de ${esc(t.src)} · ${fmtT(t.ts)}`:''}</p>
  </div>
  ${story?storyCard(story,{hero:true}):''}
  ${moverse.length||ctaNext.msg?`<div class="card moverse">
    <div class="label">Lo próximo en moverse</div>
    <div style="margin-top:8px">${moverse.join('')}</div>
    ${ctaNext.msg?`<p class="tiny" style="margin-top:6px;color:#f5c66b">${esc(ctaNext.msg)}</p>`:''}
    <p class="tiny" style="margin-top:6px"><a href="#buses" style="color:var(--acc);font-weight:600">Ver transporte →</a></p>
  </div>`:''}`;
}
function chartLabel(txt){return `<p class="tiny" style="margin-top:16px;font-weight:600;color:var(--sec)">${txt}</p>`}
function sunDecl(date){
const rad=Math.PI/180;
const start=new Date(date.getFullYear(),0,0);
const doy=Math.floor((date-start)/86400e3);
return -23.44*rad*Math.cos(2*Math.PI*(doy+10)/365);
}
function sunAltitudeAt(mins,noonMins,decl){
const rad=Math.PI/180,lat=43.54*rad;
const hourAngle=(mins-noonMins)/4*rad;
return Math.asin(Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(hourAngle))/rad;
}
function sunCrossing(altDeg,noonMins,decl,morning){
const rad=Math.PI/180,lat=43.54*rad,a=altDeg*rad;
const cosH=(Math.sin(a)-Math.sin(lat)*Math.sin(decl))/(Math.cos(lat)*Math.cos(decl));
if(cosH<-1||cosH>1)return null;
const half=Math.acos(cosH)/rad*4;
return morning?noonMins-half:noonMins+half;
}
function saneSun(daily){
if(!daily||!daily.time||daily.time[0]!==madridToday()||!daily.sunrise||!daily.sunset)return null;
const wall=s2=>{const m=String(s2||'').match(/T(\d{2}):(\d{2})/);return m?+m[1]*60+ +m[2]:null};
const rise=wall(daily.sunrise[0]),set=wall(daily.sunset[0]);
if(rise==null||set==null||rise<240||rise>660||set<960||set>1380||set-rise<420||set-rise>1020)return null;
return{rise,set,riseTomorrow:wall(daily.sunrise[1])}}
function sunPhases(rise,set){
const noon=(rise+set)/2,decl=sunDecl(madridNow());
const defs=[
['Inicio del crepúsculo astronómico',sunCrossing(-18,noon,decl,true)],
['Inicio del crepúsculo náutico',sunCrossing(-12,noon,decl,true)],
['Inicio del crepúsculo civil',sunCrossing(-6,noon,decl,true)],
['Amanecer',rise],
['Mediodía solar',noon],
['Atardecer',set],
['Fin del crepúsculo civil',sunCrossing(-6,noon,decl,false)],
['Fin del crepúsculo náutico',sunCrossing(-12,noon,decl,false)],
['Fin del crepúsculo astronómico',sunCrossing(-18,noon,decl,false)],
];
return{noon,decl,phases:defs.filter(d=>d[1]!=null).map(([name,mins])=>({name,mins}))};
}
const minsToHHMM=m=>String(Math.floor(((m%1440)+1440)%1440/60)).padStart(2,'0')+':'+String(Math.round(m%60)).padStart(2,'0');
function sunCurve(noonMins,decl){
const pts=[],base=madridMidnightEpoch();
for(let m=0;m<=1440;m+=20)
pts.push({ts:base+m*60000,v:Math.round(sunAltitudeAt(m,noonMins,decl)*10)/10});
return pts;
}
function hourlyPoints(key){
const f=forecast();if(!f||!f.hourly)return[];
const now=Date.now();
return f.hourly.time.map((t,i)=>({ts:parseMadrid(t),v:f.hourly[key][i]}))
.filter(p=>isFinite(p.ts)&&isFinite(p.v)&&p.ts>now-24*3600e3&&p.ts<now+12*3600e3);
}
function viewTiempo(){
const t=tempNow(),h=humNow(),w=windNow(),a=airM(),f=forecast(),c=citizen();
const rain=a&&a.rainMeasured;
const daily=f&&f.daily;
const sun=saneSun(daily);
const now=madridNow();
let sunHTML='';
if(sun){
const rise=sun.rise,set=sun.set;
const{noon,decl,phases}=sunPhases(rise,set);
const nowMins=now.getHours()*60+now.getMinutes()+now.getSeconds()/60;
const altNow=sunAltitudeAt(nowMins,noon,decl);
const fase=altNow>0?'Día':altNow>-6?'Crepúsculo civil':altNow>-12?'Crepúsculo náutico':altNow>-18?'Crepúsculo astronómico':'Noche cerrada';
const nextPhase=phases.find(ph=>ph.mins>nowMins);
const isDay=nowMins>=rise&&nowMins<set;
const next=isDay?set:rise;
const dayBase=madridMidnightEpoch();
const nextTarget=dayBase+next*60000+(next<nowMins?86400e3:0);
sunHTML=`<div class="card sun-card">
      <div class="label">Sol · amanecer y atardecer</div>
      <div class="mid" style="margin-top:6px">${fase}</div>
      <p class="sub" style="margin-top:6px">Sol a ${num(Math.abs(altNow),1)}° ${altNow>=0?'sobre':'bajo'} el horizonte · ${isDay?'atardece':'amanece'} a las ${minsToHHMM(next)} · faltan ${sunCd(nextTarget)}</p>
      ${nextPhase?`<p class="sub" style="margin-top:4px">Siguiente fase: <b>${esc(nextPhase.name.toLowerCase())}</b> a las ${minsToHHMM(nextPhase.mins)} · faltan ${sunCd(dayBase+nextPhase.mins*60000)}</p>`:''}
      ${chartLabel('Curva del sol hoy · toca para ver la hora')}
      ${chart(sunCurve(noon,decl),{unit:'°',color:'#f5d13d',peak:{ts:madridMidnightEpoch()+noon*60000,v:sunAltitudeAt(noon,noon,decl),label:'máximo '+minsToHHMM(noon)+' · '+num(sunAltitudeAt(noon,noon,decl),1)+'°'},horizon:0,axisTicks:[0,360,720,1080,1440].map(m=>({ts:madridMidnightEpoch()+m*60000,label:minsToHHMM(m)}))})}
      <div class="detail" style="margin-top:12px">
        ${phases.map(ph=>{
const past=ph.mins<=nowMins,isNext=nextPhase&&ph.name===nextPhase.name;
return `<div class="row${isNext?' phase-next':''}"><span class="k">${esc(ph.name)}${isNext?' · siguiente':''}</span><span class="v">${minsToHHMM(ph.mins)}${past?'':' · faltan '+sunCd(dayBase+ph.mins*60000)}</span></div>`;
}).join('')}
      </div>
      <p class="tiny" style="margin-top:10px">Amanecer y atardecer de Open-Meteo (modelo); fases calculadas para Gijón según la altura del sol.</p>
    </div>`;
}
const tempDetail=a&&a.tempMeasured?`<details><summary>Origen y detalle</summary><div class="detail">
    ${a.tempMeasured.stations.map(s=>`<div class="row"><span class="k">${esc(s.name)} · oficial</span><span class="v">${num(s.value,1)}°</span></div>`).join('')}
    ${f?`<div class="row"><span class="k">Previsión Open-Meteo (modelo)</span><span class="v">${num(f.current.temperature_2m,1)}°</span></div>`:''}
    <p class="tiny">Medido en estaciones oficiales del Ayuntamiento; Somió es estación ciudadana (Meteoclimatic, CC BY-NC-ND 3.0).</p>
  </div></details>`:'';
return `<h2 class="view-title">Tiempo</h2>
  ${alertsHTML()}
  <div class="grid2">
    <div class="card">
      <div class="label">Temperatura</div>
      <div class="big" data-flash>${t?num(t.v,1):'—'}<small>°C</small></div>
      <p class="sub">${f?esc(WCODE[f.current.weather_code]||'')+' · sensación '+num(f.current.apparent_temperature,0)+'° (modelo)':''}${daily?' · previsión de hoy (modelo) '+num(daily.temperature_2m_min[0],0)+'°–'+num(daily.temperature_2m_max[0],0)+'°'+(t&&t.v<daily.temperature_2m_min[0]-0.4?' · ahora medido por debajo de lo previsto':t&&t.v>daily.temperature_2m_max[0]+0.4?' · ahora medido por encima de lo previsto':''):''}</p>
      <p class="tiny" style="margin-top:8px">${t?esc(t.src)+' · '+fmtT(t.ts):''}${a&&a.tempMeasured?' · Ayuntamiento '+num(a.tempMeasured.value,1)+'° a las '+fmtT(a.tempMeasured.latest):''}</p>
      ${chartLabel('Temperatura · próximas horas (modelo)')}${chart(hourlyPoints('temperature_2m'),{unit:'°'})}
      ${tempDetail}
    </div>
    <div class="card">
      <div class="label">Viento</div>
      <div class="big" data-flash>${w?int(w.v):'—'}<small> km/h</small></div>
      <p class="sub">${w?'del '+cardinal(w.dir)+' ('+int(w.dir)+'°)':''}${w&&w.gust!=null?' · racha máx. hoy '+int(w.gust)+' km/h':''}</p>
      <p class="tiny" style="margin-top:8px">${w?esc(w.src)+' · '+fmtT(w.ts):''}${a&&a.windMeasured?' · Ayuntamiento '+num(a.windMeasured.value,0)+' km/h a las '+fmtT(a.windMeasured.latest):''}</p>
      ${a&&a.windMeasured&&a.windMeasured.series?chartLabel('Viento medido · últimas 24 horas')+chart(a.windMeasured.series.map(p=>({ts:p.ts,v:p.value})),{unit:' km/h',color:'#94a3b8'}):''}
      ${a&&a.windMeasured?`<details><summary>Origen y detalle</summary><div class="detail">
        ${a.windMeasured.stations.map(s=>`<div class="row"><span class="k">${esc(s.name)} · oficial</span><span class="v">${num(s.value,0)} km/h del ${cardinal(s.dir)}</span></div>`).join('')}
        ${f?`<div class="row"><span class="k">Previsión Open-Meteo (modelo)</span><span class="v">${num(f.current.wind_speed_10m,0)} km/h del ${cardinal(f.current.wind_direction_10m)}</span></div>`:''}
      </div></details>`:''}
    </div>
    <div class="card">
      <div class="label">Humedad</div>
      <div class="big" data-flash>${h?int(h.v):'—'}<small>%</small></div>
      <p class="tiny" style="margin-top:8px">${h?esc(h.src)+' · '+fmtT(h.ts):''}${a&&a.humidityMeasured?' · Ayuntamiento '+num(a.humidityMeasured.value,0)+'% a las '+fmtT(a.humidityMeasured.latest):''}</p>
      ${a&&a.humidityMeasured&&a.humidityMeasured.series?chartLabel('Humedad medida · últimas 24 horas')+chart(a.humidityMeasured.series.map(p=>({ts:p.ts,v:p.value})),{unit:'%',color:'#38bdf8'}):''}
      ${a&&a.humidityMeasured&&a.humidityMeasured.excluded&&a.humidityMeasured.excluded.length?`<details><summary>Origen y detalle</summary><div class="detail">
        <p class="tiny">Excluida de la media oficial: ${a.humidityMeasured.excluded.map(s=>esc(s.name)+' ('+num(s.value,0)+'%, sensor sin variar)').join(', ')}.</p>
      </div></details>`:''}
    </div>
    <div class="card">
      <div class="label">Lluvia</div>
      <div class="big" data-flash>${rain?num(rain.lastHour,1):'—'}<small> mm</small></div>
      <p class="sub">${rain?(rain.raining?'Está lloviendo':'Sin lluvia en la última hora')+' · hoy '+num(rain.today,1)+' mm · 24 h '+num(rain.last24,1)+' mm':''}</p>
      <p class="tiny" style="margin-top:8px">${rain?'Pluviómetros oficiales · '+fmtT(rain.latest):''}${c&&c.rainToday!=null?' · Somió hoy '+num(c.rainToday,1)+' mm':''}</p>
      ${rain&&rain.series?chartLabel('Pluviómetro · últimas 24 horas')+chart(rain.series.map(p=>({ts:p.ts,v:p.value})),{unit:' mm',color:'#60a5fa'}):''}
    </div>
  </div>
  ${sunHTML}
  ${daily?`<div class="card">
    <div class="label">Próximos días · modelo</div>
    <div class="detail" style="margin-top:8px">
    ${daily.time.map((d,i)=>`<div class="row"><span class="k">${i===0?'Hoy':new Date(d+'T12:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',timeZone:TZ})} · ${esc(WCODE[daily.weather_code[i]]||'')}</span><span class="v">${num(daily.temperature_2m_min[i],0)}° – ${num(daily.temperature_2m_max[i],0)}°${daily.precipitation_probability_max[i]!=null?' · lluvia '+daily.precipitation_probability_max[i]+'%':''}</span></div>`).join('')}
    </div>
    ${chartLabel('Temperatura máxima prevista · 4 días (modelo)')}
    ${chart(daily.time.map((d,i)=>({ts:parseMadrid(d+'T12:00'),v:daily.temperature_2m_max[i]})),{unit:'°'})}
    <p class="tiny" style="margin-top:10px">Previsión Open-Meteo, no medición.</p>
  </div>`:''}`;
}
function viewMar(){
const tide=tideNow(),m=marine();
const cur=m&&m.current;
const extrema=tide&&tide.extrema?tide.extrema.filter(e=>e.ts>Date.now()-3600e3).slice(0,6):[];
const curve=tide&&tide.extrema?(()=>{
const pts=[];
const ex=tide.extrema;
for(let i=0;i<ex.length-1;i++){
for(let k=0;k<12;k++){
const f=k/12,ts=ex[i].ts+(ex[i+1].ts-ex[i].ts)*f;
if(ts<Date.now()-6*3600e3||ts>Date.now()+18*3600e3)continue;
pts.push({ts,v:ex[i].h+(ex[i+1].h-ex[i].h)*(1-Math.cos(Math.PI*f))/2});
}
}
return pts;
})():[];
return `<h2 class="view-title">Mar y mareas</h2>
  ${alertsHTML()}
  <div class="card">
    <div class="label">Marea · El Musel</div>
    <div class="big" data-flash>${tide&&tide.h!=null?num(tide.h,2):'—'}<small> m</small></div>
    <p class="sub">${tide&&tide.next?esc(tide.next.type)+(dayLabel(tide.next.ts)?' '+dayLabel(tide.next.ts):'')+' a las '+fmtT(tide.next.ts)+' ('+num(tide.next.h,2)+' m) · faltan '+faltaTexto(tide.next.ts-Date.now()):''}</p>
    ${chartLabel('Curva de marea · altura en metros')}${chart(curve,{unit:' m',fmt:v=>num(v,2),color:'#2dd4bf'})}
    <div class="detail" style="margin-top:10px">
      ${extrema.map(e=>`<div class="row"><span class="k">${esc(e.type)}${dayLabel(e.ts)?' · '+dayLabel(e.ts):''}</span><span class="v">${fmtT(e.ts)} · ${num(e.h,2)} m</span></div>`).join('')}
    </div>
    <p class="tiny" style="margin-top:10px">${esc(tide?tide.source:'Instituto Hidrográfico de la Marina')}</p>
  </div>
  ${cur?`<div class="card">
    <div class="label">Oleaje · modelo marino</div>
    <div class="big" data-flash>${num(cur.wave_height,1)}<small> m</small></div>
    <p class="sub">del ${cardinal(cur.wave_direction)} · periodo ${num(cur.wave_period,0)} s · agua ${num(cur.sea_surface_temperature,1)}°</p>
    ${m.hourly?chartLabel('Oleaje previsto · altura de olas (modelo)')+chart(m.hourly.time.map((t,i)=>({ts:parseMadrid(t),v:m.hourly.wave_height[i]})).filter(p=>p.ts>Date.now()-12*3600e3&&p.ts<Date.now()+24*3600e3),{unit:' m',color:'#34d399'}):''}
    <p class="tiny" style="margin-top:10px">Modelo Open-Meteo Marine, no medición. La altura de marea y la de olas son cosas distintas.</p>
  </div>`:''}`;
}
const EAQI_BANDS=[
[20,'Buena','#3fae4a'],[40,'Razonablemente buena','#a3d635'],
[60,'Moderada','#f5d13d'],[80,'Desfavorable','#f59e0b'],
[100,'Muy desfavorable','#e11d2e'],[120,'Extremadamente desfavorable','#9333ea']];
const PM25_BANDS=[[5,'#3fae4a'],[15,'#a3d635'],[50,'#f5d13d'],[90,'#f59e0b'],[140,'#e11d2e'],[1e9,'#9333ea']];
const NO2_BANDS=[[10,'#3fae4a'],[25,'#a3d635'],[60,'#f5d13d'],[100,'#f59e0b'],[150,'#e11d2e'],[1e9,'#9333ea']];
function eaqiBand(v){
if(v==null||isNaN(v))return null;
for(const[lim,name,color]of EAQI_BANDS)if(v<=lim)return{name,color,lim};
return{name:'Extremadamente desfavorable',color:'#9333ea',lim:120};
}
function eaqiScaleHTML(v,label,hideName){
if(v==null||isNaN(v))return'';
const band=eaqiBand(v);
const pct=Math.max(0,Math.min(100,v/120*100));
const segs=EAQI_BANDS.map(([lim,name,color],i)=>{
const from=i?EAQI_BANDS[i-1][0]:0;
return `<span style="flex:${lim-from};background:${color}" title="${esc(name)} ${from}–${lim}"></span>`;
}).join('');
const labels=EAQI_BANDS.map(([lim,name,color])=>
`<span class="${band&&band.name===name?'on':''}" style="--c:${color}">${esc(name)}</span>`).join('');
return `<div class="eaqi">
    <div class="eaqi-head"><span>${esc(label||'Índice EAQI ahora (modelo)')}</span><b style="color:${band.color}">${num(v,0)}${hideName?'':' · '+esc(band.name)}</b></div>
    <div class="eaqi-bar">${segs}<i class="eaqi-mark" style="left:${pct.toFixed(1)}%"></i></div>
    <div class="eaqi-labels">${labels}</div>
  </div>`;
}
function viewAire(){
const a=airM();
if(!a)return`<h2 class="view-title">Aire</h2><div class="card"><p class="sub">Sin datos de estaciones ahora mismo.</p></div>`;
const mi=measuredAirIndex(),band=mi?eaqiBand(mi.index):null;
const cat=band?{name:band.name,color:band.color}:airCategory(a.means),worst=worstStation();
const rows=[['PM2,5 · partículas finas','pm25'],['PM10','pm10'],['NO₂ · tráfico','no2'],['Ozono O₃','o3'],['SO₂','so2']];
const model=DATA.weather&&DATA.weather.airModel&&DATA.weather.airModel.current;
const modelH=DATA.weather&&DATA.weather.airModel&&DATA.weather.airModel.hourly;
const modelPts=key=>modelH?modelH.time.map((t,i)=>({ts:parseMadrid(t),v:modelH[key][i]}))
.filter(p=>p.ts>Date.now()-24*3600e3&&p.ts<Date.now()+24*3600e3):[];
return `<h2 class="view-title">Calidad del aire</h2>
  <div class="card">
    <div class="label">Medición real · estaciones de Gijón</div>
    <div class="mid" style="margin-top:8px;color:${cat?cat.color:'inherit'}">${cat?esc(cat.name):'—'}${mi?' <span style="font-size:.55em;color:var(--sec)">· índice '+mi.index+' de 120</span>':''}</div>
    ${mi?`<p class="sub" style="margin-top:6px">Manda el ${esc(mi.label)}: ${num(mi.value,mi.value%1?1:0)} µg/m³ en ${esc(mi.station)}, la estación más alta${a.means&&a.means[mi.key]!=null&&Math.abs(a.means[mi.key]-mi.value)>=0.5?' · media de la ciudad '+num(a.means[mi.key],a.means[mi.key]%1?1:0)+' µg/m³':''} · medido a las ${fmtT(a.latest)}</p>
    ${eaqiScaleHTML(mi.index,'Índice EAQI medido · peor contaminante',true)}<p class="tiny" style="margin-top:6px">Escala europea EAQI, más estricta que la nacional: el ${esc(mi.label)} es ${esc(cat.name)} entre ${EAQI_BREAKS[mi.key].pts[Math.max(0,Math.ceil(mi.index/20)-1)]} y ${EAQI_BREAKS[mi.key].pts[Math.min(5,Math.ceil(mi.index/20))]} µg/m³${mi.key==='no2'?' — por eso un NO₂ de 28 ya es Moderada aquí y Buena en la tabla nacional':''}.</p>`:`<p class="sub" style="margin-top:6px">medido a las ${fmtT(a.latest)}</p>`}
    <div class="detail" style="margin-top:12px">
      ${rows.map(([k,key])=>`<div class="row"><span class="k">${k}${a.meanCounts&&a.meanCounts[key]?' · media de '+a.meanCounts[key]+(a.meanCounts[key]===1?' estación':' estaciones'):''}</span><span class="v">${num(a.means[key],a.means[key]%1?1:0)} µg/m³</span></div>`).join('')}
    </div>
    <details><summary>Estación a estación y previsión</summary><div class="detail">
      ${a.stations.map(s=>`<div class="row"><span class="k">${esc(s.name)}</span><span class="v">${[s.pm25!=null?'PM2,5 '+s.pm25:null,s.pm10!=null?'PM10 '+s.pm10:null,s.no2!=null?'NO₂ '+s.no2:null,s.o3!=null?'O₃ '+s.o3:null].filter(Boolean).join(' · ')||'—'}</span></div>`).join('')}
      ${a.particles?`<p class="tiny">Partículas de ${a.particles.stations} estaciones · fuente: ${esc(a.particles.source)}${a.particles.latest?' · última hora '+fmtT(a.particles.latest):''} · datos provisionales, pendientes de validación. La Arena y Roces no están en esta red pública.</p>`:''}
      ${model?`<div class="row"><span class="k">Previsión CAMS (modelo)</span><span class="v">PM2,5 ${num(model.pm2_5,0)} µg/m³</span></div>`:''}
      <p class="tiny">${esc(a.source||'')} · las estaciones comunican cada hora y la red publica con retraso; se muestra su hora real.</p>
      ${(a.staleStations||[]).map(s=>`<p class="tiny">${esc(s.name)} no comunica${/felgueroso/i.test(s.name)?' (desmantelada en octubre de 2021)':s.fecha?' (último dato: '+esc(s.fecha)+')':''}, aunque sigue figurando en los datos del Ayuntamiento; no entra en las medias.</p>`).join('')}
    </div></details>
  </div>
  ${modelH?`<div class="card">
    <div class="label">Contaminación · previsión CAMS (modelo)</div>
    ${eaqiScaleHTML(model?model.european_aqi:null)}
    ${chartLabel('Índice europeo de calidad del aire · EAQI')}
    ${chart(modelPts('european_aqi'),{unit:' EAQI',color:'#a3d635',fmt:v=>num(v,0),bands:EAQI_BANDS.map(([lim,,c])=>[lim,c])})}
    ${chartLabel('PM2,5 previsto · µg/m³')}
    ${chart(modelPts('pm2_5'),{unit:' µg/m³',color:'#f5d13d',bands:PM25_BANDS})}
    ${chartLabel('NO₂ previsto · µg/m³')}
    ${chart(modelPts('nitrogen_dioxide'),{unit:' µg/m³',color:'#f59e0b',bands:NO2_BANDS})}
    <p class="tiny" style="margin-top:10px">Colores según el tramo de la escala EAQI. Previsión CAMS/Open-Meteo, no medición; arriba, la medición real de las estaciones.</p>
  </div>`:''}`;
}
function depRow(d){
const soon=d.mins<2;
return `<div class="dep" data-k="dep-${esc(d.line)}-${esc(d.time)}-${esc(d.dest)}">
    <span class="time">${esc(d.time)}</span>
    <span class="line-pill" style="background:${esc(d.color||lineColor(d.line))};color:${lineTextColor(d.line)}">${esc(d.line)}</span>
    <span class="dest"><b>${esc(d.dest)}${d.kind?' <span class="kind">('+esc(d.kind)+')</span>':''}${d.tomorrow?' · mañana':''}</b><span>${esc(d.detail||'')}</span></span>
    <span class="in noflash${soon?' soon':d.mins>=60?' far':''}" data-dep="${Date.now()+d.mins*60000}">${soon?'sale ahora':'en '+faltaTexto(d.mins*60000)}</span>
  </div>`;
}
function depList(list){
let out='',prev=null;
for(const d of list){
if(prev&&d.mins-prev.mins>90)out+=`<div class="dep-sep">Sin salidas en este intervalo · siguientes a las ${esc(d.time)}${d.tomorrow?' de mañana':''}</div>`;
out+=depRow(d);prev=d;
}
return out;
}
function viewBuses(){
const buses=nextBuses(),state=busServiceState(buses);
const trains=(TRANSPORT&&TRANSPORT.renfe&&TRANSPORT.renfe.departures||[])
.filter(d=>d.dest&&d.ts>Date.now()-60000&&d.ts<Date.now()+3*86400e3)
.map(d=>({time:d.time,line:d.line,color:d.color,dest:d.dest,detail:'desde Gijón-Sanz Crespo',mins:(d.ts-Date.now())/60000,
tomorrow:new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d.ts))!==madridToday()}));
const notices=TRANSPORT&&TRANSPORT.emtusaNotices;
const sched=TRANSPORT&&TRANSPORT.emtusaSchedule;
const arrivalsData=busArrivals&&String(busArrivals.stopId)===String(busStopId)?busArrivals:null;
const arrivals=arrivalsData&&arrivalsData.arrivals||[];
const arrivalsHTML=arrivals.length
?arrivals.map(ar=>depRow({time:'',line:ar.line,color:lineColor(ar.line),dest:ar.dest,detail:'llegada estimada',mins:ar.mins})).join('')
:arrivalsData&&!busArrivalsError
?'<p class="sub">Sin llegadas estimadas ahora mismo en esta parada.</p>'
:busArrivalsError&&!arrivalsData
?'<p class="sub">Llegadas en tiempo real: servicio no disponible temporalmente · estamos intentando recuperarlo.</p>'
:arrivalsData
?'<p class="sub">Sin llegadas estimadas ahora mismo en esta parada.</p>'
:'<p class="sub">Consultando llegadas…</p>';
const arrivalsNote=busArrivalsError&&arrivalsData
?'<p class="tiny" style="margin-top:10px">No se ha podido actualizar ahora; se enseña la última lectura'+(arrivalsData.checkedAt?' de las '+fmtT(arrivalsData.checkedAt):'')+'.</p>':'';
const seg=`<div class="seg" role="tablist">
    <button type="button" data-ttab="buses" class="${transportTab==='buses'?'on':''}">Autobuses EMTUSA</button>
    <button type="button" data-ttab="trenes" class="${transportTab==='trenes'?'on':''}">Trenes Renfe</button>
  </div>`;
let body='';
if(transportTab==='trenes'){
body=`<div class="card">
      <div class="label">Próximas salidas · desde cabecera</div>
      <div style="margin-top:8px">${depList(trains.slice(0,14))||'<p class="sub">Sin salidas en el horario cargado.</p>'}</div>
      <p class="tiny" style="margin-top:12px">GTFS oficial de Renfe Cercanías, actualizado solo${TRANSPORT&&TRANSPORT.renfe&&TRANSPORT.renfe.validTo?' · vigencia hasta el '+esc(TRANSPORT.renfe.validTo):''}.</p>
    </div>`;
}else{
body=`
    <div class="card">
      <div class="label">Próximas salidas · desde cabecera</div>
      ${state.active
?`<div style="margin-top:8px">${depList(buses.slice(0,18))}</div>`
:`<p class="sub" style="margin-top:10px">Sin servicio EMTUSA ahora.${state.first?' Primera salida a las '+esc(state.first.time)+' (línea '+esc(state.first.line)+' a '+esc(state.first.dest)+').':''}</p>
          <div style="margin-top:8px">${depList(buses.slice(0,8))}</div>`}
      <details><summary>Origen y vigencia</summary><div class="detail">
        <p class="tiny">${useFreshSchedule(sched)
?'Salidas de hoy leídas una vez al día de BusGijón (web independiente, no oficial de EMTUSA), porque EMTUSA no publica horarios sin clave de registro. La 34, las Búho y las primeras de mañana salen del patrón verificado.'
:'Patrón de horarios verificado línea a línea (vigencia hasta el 20/01/2027); la lectura diaria de hoy no ha respondido o no cuadra con el día y se conserva el último horario verificado, sin inventar salidas.'}</p>
      </div></details>
    </div>
    <div class="card">
      <div class="label">Llegadas en tiempo real por parada</div>
      <p class="sub" style="margin:8px 0 14px">Parada <b>${esc(arrivalsData?arrivalsData.stopName||busStopId:busStopId)}</b> · ${esc(busStopId)}</p>
      <input type="search" id="stopSearch" placeholder="Busca tu parada: nombre o código" autocomplete="off">
      <div class="sug" id="stopSug"></div>
      <div class="stop-chips">${BUS_STOPS.map(([id,name])=>`<button type="button" data-stop="${id}" class="${id===busStopId?'on':''}">${esc(name)}</button>`).join('')}</div>
      <div style="margin-top:14px">${arrivalsHTML}${arrivalsNote}</div>
      <p class="tiny" style="margin-top:12px">Estimaciones desde la posición de los vehículos, vía BusGijón (web independiente). Oficial: <a href="https://www.emtusa.es/#tiempos_de_llegada" target="_blank" rel="noopener" style="color:var(--acc)">tiempos de llegada EMTUSA</a>.</p>
    </div>
    ${notices&&notices.notices&&notices.notices.length?`<div class="card">
      <div class="label">Avisos EMTUSA en vigor</div>
      <p class="tiny" style="margin:8px 0 4px">Se leen solos cada 15 min · comprobado a las ${fmtT(notices.checkedAt)}</p>
      ${notices.notices.map(n=>`<details class="notice" data-k="notice-${esc(n.url)}">
        <summary>${esc(n.title)}${n.lines&&n.lines.length?' <span class="lines">· Líneas '+esc(n.lines.join(', '))+'</span>':''}${n.rules&&n.rules.length?' <span class="applied">· aplicado a las salidas</span>':''}</summary>
        <div class="detail">
          <p class="tiny">${n.startDate?'Del '+esc(n.startDate):''}${n.endDate?' al '+esc(n.endDate):''}</p>
          <p class="tiny"><a href="${esc(n.url)}" target="_blank" rel="noopener" style="color:var(--acc);font-weight:600">Ver aviso completo →</a></p>
        </div>
      </details>`).join('')}
      <p class="tiny" style="margin-top:12px">${esc(notices.source||'')}</p>
    </div>`:''}`;
}
return `<h2 class="view-title">Transporte</h2>${seg}${body}`;
}
function viewNoticias(){
const all=(DATA&&DATA.stories||[]).slice().sort((a,b)=>b.updated-a.updated);
const counts={};all.forEach(s=>{counts[s.lead.source]=(counts[s.lead.source]||0)+1});
const medios=Object.keys(counts).sort((a,b)=>counts[b]-counts[a]);
const stories=newsFilter?all.filter(s=>(s.sources||[s.lead.source]).includes(newsFilter)):all;
return `<h2 class="view-title">Noticias</h2>
  ${alertsHTML()}
  <p class="tiny">Ordenadas por última actualización · solo titulares de Gijón, cada uno enlaza a su medio.</p>
  ${medios.length>1?`<div class="stop-chips" style="margin-top:0"><button type="button" data-news-filter="" class="${newsFilter?'':'on'}">Todos</button>${medios.map(m=>`<button type="button" data-news-filter="${esc(m)}" class="${newsFilter===m?'on':''}">${esc(m)}</button>`).join('')}</div>`:''}
  ${stories.length?stories.map((s,i)=>storyCard(s,{hero:i===0&&!newsFilter})).join('')
:'<div class="card"><p class="sub">Sin titulares de Gijón ahora mismo.</p></div>'}`;
}
const RENDER={ahora:viewAhora,tiempo:viewTiempo,mar:viewMar,aire:viewAire,buses:viewBuses,noticias:viewNoticias};
let lastRenderSig='';
function render(){
if(!DATA)return;
const sig=view+'|'+transportTab+'|'+busStopId+'|'+newsFilter+'|'+Math.floor(Date.now()/60000)+'|'
+JSON.stringify(DATA,(k,v)=>(k==='generatedAt'||k==='diag'||k==='generationtime_ms'||k==='via'||k==='error')?0:v)+'|'
+JSON.stringify(TRANSPORT||null)+'|'+JSON.stringify(busArrivals||null)
+'|'+(busArrivalsLoading?1:0)+'|'+(busArrivalsError?1:0);
if(sig===lastRenderSig)return;
lastRenderSig=sig;
chartSeq=0;
for(const[name]of VIEWS){
const el=$('view-'+name);
el.classList.toggle('active',name===view);
if(name===view){paint(el,RENDER[name]());bindCharts(el)}
}
$('view-info').classList.toggle('active',view==='info');
document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.view===view));
renderTicker();
const foot='Datos medidos con su hora y origen · previsión etiquetada como modelo · '
+(DATA.generatedAt?'actualizado a las '+fmtT(DATA.generatedAt):'')
+'<div class="firma">Creado por <b>Eliam</b></div>'
+'<button type="button" class="info-link" id="infoBtn">Información</button>';
if($('foot').innerHTML!==foot)$('foot').innerHTML=foot;
}
let tickerItems=[],tickerX=0,tickerW=0,tickerSig='',tickerPending=null;
function renderTicker(){
if(!DATA)return;
const t=tempNow(),h=humNow(),w=windNow(),tide=tideNow(),f=forecast(),cur=marine()&&marine().current;
const a=airM(),rain=a&&a.rainMeasured,c=citizen();
const now=madridNow();
const datos=[];
datos.push('<b>Gijón</b> hoy es '+['domingo','lunes','martes','miércoles','jueves','viernes','sábado'][now.getDay()]+' '+String(now.getDate()).padStart(2,'0')+'/'+String(now.getMonth()+1).padStart(2,'0')+'/'+now.getFullYear()+' · '+String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0'));
if(t)datos.push('<b>Temperatura</b> '+num(t.v,1)+'°'+(f?' · sensación '+num(f.current.apparent_temperature,0)+'° · '+esc(WCODE[f.current.weather_code]||''):'')+(h?' · humedad '+int(h.v)+'%':''));
if(w)datos.push('<b>Viento · Gijón</b> '+int(w.v)+' km/h del '+cardinal(w.dir)+(w.gust?' · racha máxima hoy '+int(w.gust)+' km/h':''));
if(rain)datos.push('<b>Lluvia · Gijón</b> '+(rain.raining?'está lloviendo':'sin lluvia en la última hora')+' · última hora '+num(rain.lastHour,1)+' mm · hoy '+num(rain.today,1)+' mm');
else if(c&&c.rainToday!=null)datos.push('<b>Lluvia · Gijón</b> hoy '+num(c.rainToday,1)+' mm');
if(tide&&tide.next)datos.push('<b>Mareas · El Musel</b>'+(tide.h!=null?' '+num(tide.h,2)+' m '+(tide.rising?'subiendo':'bajando')+' ·':'')+' '+esc(tide.next.type.toLowerCase())+' a las '+fmtT(tide.next.ts)+' (en '+faltaTexto(tide.next.ts-Date.now())+') · '+num(tide.next.h,2)+' m');
if(cur)datos.push('<b>Oleaje</b> '+num(cur.wave_height,1)+' m del '+cardinal(cur.wave_direction)+(cur.sea_surface_temperature!=null?' · agua a '+num(cur.sea_surface_temperature,1)+'°':''));
const sunTicker=f?saneSun(f.daily):null;
if(sunTicker){
const rise=sunTicker.rise,set=sunTicker.set;
const nowMins=now.getHours()*60+now.getMinutes()+now.getSeconds()/60;
if(nowMins<rise)datos.push('<b>Sol en Gijón</b> faltan '+faltaTexto((rise-nowMins)*60000)+' para el amanecer · a las '+minsToHHMM(rise));
else if(nowMins<set)datos.push('<b>Sol en Gijón</b> faltan '+faltaTexto((set-nowMins)*60000)+' para el atardecer · a las '+minsToHHMM(set));
else if(sunTicker.riseTomorrow!=null){const riseM=sunTicker.riseTomorrow;datos.push('<b>Sol en Gijón</b> faltan '+faltaTexto((riseM+1440-nowMins)*60000)+' para el amanecer · mañana a las '+minsToHHMM(riseM))}
}
const cat=a?airCategory(a.means):null;
const miT=measuredAirIndex();if(cat)datos.push('<b>Aire · Gijón</b> '+esc(cat.name)+(miT?' · índice '+miT.index+' de 120 · manda '+esc(miT.label):''));
for(const al of activeAlerts())datos.push('<b>Aviso AEMET · nivel '+alertLevel(al)+'</b> '+esc(al.phenomenon||al.event||'')+(al.description?' · '+esc(al.description):'')+' · hasta las '+fmtT(al.expires));
const titulares=(DATA.stories||[]).slice(0,12).map(s=>{
const breaking=storyIsBreaking(s);
return '<b>'+(breaking?'Última hora':'Noticia')+' · '+ago(s.updated)+'</b> '+esc(s.lead.source)+' — '+esc(s.lead.title);
});
const items=[];
let di=0,ti=0;
while(di<datos.length||ti<titulares.length){
if(di<datos.length)items.push(datos[di++]);
for(let k=0;k<2&&ti<titulares.length;k++)items.push(titulares[ti++]);
if(di>=datos.length&&ti<titulares.length)items.push(titulares[ti++]);
}
const sig=items.join('|');
if(sig!==tickerSig){
if(!tickerItems.length){
const track=$('tickerTrack');
tickerSig=sig;tickerItems=items;
const html=items.map(i=>'<span>'+i+'</span>').join('');
track.innerHTML=html+html;
tickerW=track.scrollWidth/2;
tickerX=0;
track.style.transform='translate3d(0,0,0)';
}else{
tickerPending={sig,items};
}
}else tickerPending=null;
const severe=freshSevereAlerts().length>0,breaking=!!breakingStory();
const tag=$('tickerTag'),txt=$('tickerTagTxt');
if(severe||breaking){tag.className='ticker-tag alert';txt.textContent='ÚLTIMA HORA'}
else{tag.className='ticker-tag';txt.textContent='EN DIRECTO'}
}
let tickerLast=0;
function tickTicker(ts){
requestAnimationFrame(tickTicker);
const track=$('tickerTrack');
if(!track||!track.children.length||document.hidden){tickerLast=ts;return}
if(!tickerW)tickerW=track.scrollWidth/2;
if(tickerW>0&&tickerLast){
const dt=Math.min(100,ts-tickerLast);
tickerX+=dt*0.08;
if(tickerX>=tickerW){
tickerX-=tickerW;
if(tickerPending){
tickerSig=tickerPending.sig;tickerItems=tickerPending.items;tickerPending=null;
const html=tickerItems.map(i=>'<span>'+i+'</span>').join('');
track.innerHTML=html+html;
tickerW=track.scrollWidth/2;
if(tickerW>0)tickerX=tickerX%tickerW;
}
}
track.style.transform='translate3d('+(-Math.round(tickerX))+'px,0,0)';
}
tickerLast=ts;
}
requestAnimationFrame(tickTicker);
function tickerRemeasure(){
const track=$('tickerTrack');if(!track||!track.children.length)return;
const w=track.scrollWidth/2;
if(w>0&&tickerW>0&&Math.abs(w-tickerW)>1)tickerX=tickerX*(w/tickerW);
if(w>0)tickerW=w;
}
window.addEventListener('resize',tickerRemeasure);
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(tickerRemeasure);
const audioCache={};
function playVoice(kind){
if(!soundOn)return;
const file=kind==='grave'?'/ultima-hora.mp3':'/noticia-nueva.mp3';
try{
const a=new Audio(file+'?v=cf6&t='+Date.now());a.preload='auto';
audioCache[file]=a;
a.play().catch(()=>{a.load();a.play().catch(()=>{})});
}catch(e){}
}
let ticketQueue=[],ticketCurrent=null,ticketSwapTimer=null;
let ticketScheduled=null,ticketExitEndsAt=0;
let ticketDeadline=0,ticketPaused=false,ticketShownAt=0,lastTicketEndAt=0,lastNormalTicketAt=0;
let lastInteract=Date.now(),ticketClosedAt=0,ticketPending=null,ticketPendingTimer=null,ticketPendingSince=0;
['scroll','touchstart','touchmove','pointerdown','wheel','keydown'].forEach(ev=>
window.addEventListener(ev,()=>{lastInteract=Date.now()},{passive:true,capture:true}));
// REGLA DEL TICKET (26/12/2026): barrita de 15 s y al vaciarse el ticket
// se cierra solo. Pausa con ratón encima, foco dentro o pestaña oculta.
const TICKET_EXIT_MS=680,TICKET_MS=15000;
let ticketRemaining=TICKET_MS;
const ticketPause={hover:false,focus:false,hidden:false};
function schedulePendingTicket(){
clearTimeout(ticketPendingTimer);
if(!ticketPending)return;
const need=ticketPending.grave?1200:3500,cap=ticketPending.grave?8000:45000;
const wait=Date.now()-ticketPendingSince>=cap?0:Math.max(0,need-(Date.now()-lastInteract));
if(wait>0){ticketPendingTimer=setTimeout(schedulePendingTicket,Math.min(wait,500));return}
const t=ticketPending;ticketPending=null;
if(!ticketCurrent&&!ticketScheduled)displayTicket(t);else showTicket(t);
}
function ticketIsPaused(){return ticketPause.hover||ticketPause.focus||ticketPause.hidden}
function syncTicketPause(){
ticketPaused=ticketIsPaused();
$('ticket').classList.toggle('paused',ticketPaused);
}
function startTicketTimer(){
clearTimeout(ticketTimer);ticketTimer=null;
if(!ticketCurrent||ticketIsPaused()){ticketDeadline=0;return}
ticketDeadline=Date.now()+ticketRemaining;
ticketTimer=setTimeout(()=>{ticketTimer=null;ticketDeadline=0;hideTicket()},ticketRemaining);
}
function armTicketTimer(){
clearTimeout(ticketTimer);ticketTimer=null;ticketDeadline=0;
ticketRemaining=TICKET_MS;
ticketPause.hover=$('ticket').matches(':hover');
ticketPause.focus=$('ticket').contains(document.activeElement);
ticketPause.hidden=document.hidden;
syncTicketPause();
startTicketTimer();
}
function pauseTicket(src){
if(ticketPause[src])return;
ticketPause[src]=true;
if(ticketTimer){ticketRemaining=Math.max(0,ticketDeadline-Date.now());clearTimeout(ticketTimer);ticketTimer=null;ticketDeadline=0}
syncTicketPause();
}
function resumeTicket(src){
if(!ticketPause[src])return;
ticketPause[src]=false;
syncTicketPause();
startTicketTimer();
}
function displayTicket(t){
const el=$('ticket');
ticketCurrent=t;ticketPaused=false;
const apply=()=>{
ticketScheduled=null;
el.className=t.grave?'alert':'';
$('ticketKind').textContent=t.kind;
const tt=$('ticketTitle');
tt.textContent=t.title;
tt.className='t-title headline '+headlineClass(t.title);
$('ticketMeta').textContent=t.meta||'';
ticketLink=t.link||'';
const topen=$('ticketOpen');topen.href=ticketLink||'#';topen.style.display=ticketLink?'':'none';
el.inert=false;ticketShownAt=Date.now();if(!t.grave)lastNormalTicketAt=ticketShownAt;
const bar=el.querySelector('.t-bar i');if(bar){bar.style.animation='none';void bar.offsetWidth;bar.style.animation=''}requestAnimationFrame(()=>requestAnimationFrame(()=>{el.classList.add('show');armTicketTimer()}));
if(document.hidden)document.title=(t.grave?'🔴 Última hora':'📰 Noticia nueva')+' · Gijón al día';
if(!t.noVoice)playVoice(t.grave?'grave':'nueva');
};
clearTimeout(ticketTimer);clearTimeout(ticketSwapTimer);
if(el.classList.contains('show')){
ticketScheduled=t;
ticketExitEndsAt=Date.now()+TICKET_EXIT_MS;
el.inert=true;el.classList.remove('show');
ticketSwapTimer=setTimeout(apply,TICKET_EXIT_MS);
}else apply();
}
function showTicket(t){
if(!t.grave&&lastNormalTicketAt&&Date.now()-lastNormalTicketAt<300000)return;
if(ticketCurrent&&ticketCurrent.title===t.title)return;
if(ticketScheduled&&ticketScheduled.title===t.title)return;
if(ticketPending&&ticketPending.title===t.title)return;
if(ticketQueue.some(q=>q.title===t.title))return;
if(ticketPending){
if(t.grave&&!ticketPending.grave){
ticketQueue.unshift(ticketPending);
ticketPending=t;ticketPendingSince=Date.now();schedulePendingTicket();
}else ticketQueue.push(t);
return;
}
if(ticketScheduled){
if(t.grave&&!ticketScheduled.grave){
ticketQueue.unshift(ticketScheduled);
clearTimeout(ticketSwapTimer);
ticketScheduled=t;ticketCurrent=t;
ticketSwapTimer=setTimeout(()=>displayTicket(t),
Math.max(0,ticketExitEndsAt-Date.now()));
}else ticketQueue.push(t);
return;
}
if(!ticketCurrent){
ticketPending=t;ticketPendingSince=Date.now();schedulePendingTicket();return;
}
// Nada interrumpe un ticket visible, ni una última hora: espera en cola
// y entra al cerrarse el que se está leyendo (✕ o fin de la barrita).
if(t.grave){ticketQueue=ticketQueue.filter(q=>q.grave);ticketQueue.unshift(t);return}
ticketQueue=ticketQueue.filter(q=>q.grave);
}
function hideTicket(){
// Se llama desde ✕ o al vaciarse la barrita (15 s). Tras cerrar, solo
// entra una última hora
// que estuviera en cola; una noticia normal encolada se descarta (ya está
// en la lista de Noticias) para que cerrar nunca encadene otro ticket.
const el=$('ticket');
lastTicketEndAt=Date.now();ticketClosedAt=Date.now();
clearTimeout(ticketTimer);clearTimeout(ticketSwapTimer);
ticketCurrent=null;ticketPaused=false;ticketScheduled=null;
ticketRemaining=TICKET_MS;ticketDeadline=0;
ticketPause.hover=ticketPause.focus=ticketPause.hidden=false;
el.classList.remove('paused');
el.inert=true;el.classList.remove('show');
const next=ticketQueue.find(q=>q.grave);
ticketQueue=[];
if(next){
ticketCurrent=next;ticketScheduled=next;
ticketExitEndsAt=Date.now()+TICKET_EXIT_MS;
ticketSwapTimer=setTimeout(()=>displayTicket(next),TICKET_EXIT_MS);
}
}
const SEEN_KEY='gijon-seen-news-v1',TICKETED_KEY='gijon-ticketed-stories-v1';
let seenLoaded=false;
function normTitle(t){
return String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
.replace(/[^a-z0-9ñ ]/g,' ').replace(/\s+/g,' ').trim();
}
function normLink(link){
try{
const u=new URL(link);
const q=[...u.searchParams.entries()]
.filter(([k])=>!/^(utm_|output|ref$|fbclid|gclid)/i.test(k)).sort();
return (u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'')+
(q.length?'?'+q.map(([k,v])=>k+'='+v).join('&'):'' )).toLowerCase();
}catch(e){return String(link||'').toLowerCase()}
}
const itemKeys=i=>['l:'+normLink(i.link),'t:'+normTitle(i.title)];
function loadSeen(){
if(seenLoaded)return;seenLoaded=true;
const now=Date.now();
for(const e of readCache(SEEN_KEY)||[])
if(e&&e.k&&now-(e.t||0)<14*86400e3)seenLinks.add(e.k);
}
function saveSeen(){
const now=Date.now();
saveCache(SEEN_KEY,[...seenLinks].slice(-800).map(k=>({k,t:now})));
}
function ticketedStories(){
const now=Date.now();
return (readCache(TICKETED_KEY)||[]).filter(e=>e&&now-(e.t||0)<7*86400e3);
}
function detectAlerts(){
const seen=new Set(readCache('gijon-alerts-seen-v1')||[]);
let shown=false;
for(const a of severeAlerts()){
const key=(a.id||a.event)+'|'+a.expires;
if(seen.has(key))continue;
seen.add(key);
const start=a.onset||a.sent;
if(!shown&&start&&Date.now()-start<3600e3){
showTicket({kind:'Última hora',
title:'Aviso AEMET de nivel '+alertLevel(a)+' · '+(a.phenomenon||a.event||''),
meta:(a.description?a.description+' · ':'')+(a.area||'Asturias')+' · hasta las '+fmtT(a.expires),
link:'https://www.aemet.es/es/eltiempo/prediccion/avisos',grave:true});
shown=true;
}
}
saveCache('gijon-alerts-seen-v1',[...seen].slice(-30));
return shown;
}
function detectNews(suppressTicket){
loadSeen();
const stories=DATA&&DATA.stories||[],now=Date.now(),fresh=[];
for(const s of stories){
const knownBefore=(s.items||[]).some(i=>itemKeys(i).some(k=>seenLinks.has(k)));
for(const i of s.items||[]){
const keys=itemKeys(i);
if(!keys.some(k=>seenLinks.has(k))){
keys.forEach(k=>seenLinks.add(k));
if(!firstLoad)fresh.push({story:s,item:i,knownBefore});
}
}
}
saveSeen();
if(firstLoad){firstLoad=false;return;}
if(!fresh.length||suppressTicket)return;
const recent=fresh.filter(({item})=>item.ts&&now-item.ts<90*60000&&item.ts-now<30*60000);
if(!recent.length)return;
recent.sort((a,b)=>(storyIsBreaking(b.story)-storyIsBreaking(a.story))||b.item.ts-a.item.ts);
const ticketed=ticketedStories();
for(const cand of recent){
const{story,item,knownBefore}=cand,breaking=storyIsBreaking(story);
const storyKeys=(story.items||[]).flatMap(itemKeys);
const prev=ticketed.find(e=>(e.keys||[]).some(k=>storyKeys.includes(k)));
if(prev&&(!breaking||prev.level>=2))continue;
if(knownBefore&&!breaking)continue;
ticketed.push({keys:storyKeys,t:now,level:breaking?2:1});
saveCache(TICKETED_KEY,ticketed.slice(-200));
showTicket({
kind:breaking?'Última hora':knownBefore?'Actualización de una historia':'Noticia nueva',
title:item.title,
meta:item.source+' · '+ago(item.ts)+(story.sources&&story.sources.length>1?' · también lo cuentan '+story.sources.length+' medios':''),
link:item.link,grave:breaking});
return;
}
}
async function fetchJSON(url,bootKey){
if(bootKey&&window.__boot&&window.__boot[bootKey]){
const p=window.__boot[bootKey];window.__boot[bootKey]=null;return p;
}
const r=await fetch(url,{cache:'no-store'});
if(!r.ok)throw new Error(url+' '+r.status);
return r.json();
}
function saveCache(key,val){try{localStorage.setItem(key,JSON.stringify({savedAt:Date.now(),val:val}))}catch(e){}}
function readCache(key,maxAge){try{const v=localStorage.getItem(key);if(!v)return null;const o=JSON.parse(v);if(o&&o.val&&o.savedAt){if(maxAge&&Date.now()-o.savedAt>maxAge)return null;return o.val}return o}catch(e){return null}}
let liveInflight=false,liveFails=0,liveCtrl=null,liveGen=0,lastStaleTry=0;
let storiesAdmittedAt=0;
function stabilizeStories(prev,fresh){
filtrarNoticias(fresh);filtrarNoticias(prev);
if(!prev||!prev.stories||!prev.stories.length||!fresh.stories||!fresh.stories.length){
storiesAdmittedAt=Date.now();return fresh;
}
const prevLinks=new Set();
(prev.headlines||[]).forEach(i=>{if(i.link)prevLinks.add(i.link)});
(prev.stories||[]).forEach(s=>(s.items||[]).forEach(i=>{if(i.link)prevLinks.add(i.link)}));
const now=Date.now();
const newRecent=(fresh.headlines||[]).some(i=>i.link&&!prevLinks.has(i.link)
&&now-i.ts<15*60000&&i.ts-now<30*60000);
const directCount=d=>(d.headlines||[]).filter(i=>!/Google|Bing/.test(i.via||'')).length;
const prevLeads=new Set(prev.stories.map(s=>s.lead&&s.lead.link));
const overlap=fresh.stories.filter(s=>s.lead&&prevLeads.has(s.lead.link)).length
/Math.max(1,Math.min(prev.stories.length,fresh.stories.length));
const upgrade=directCount(fresh)>directCount(prev)+3;
const downgrade=directCount(fresh)<directCount(prev)-3;
if(!newRecent&&!upgrade&&overlap>=0.5&&(now-storiesAdmittedAt<5*60000||(downgrade&&now-storiesAdmittedAt<15*60000))){
fresh.stories=prev.stories;fresh.headlines=prev.headlines;fresh.diag=prev.diag;
}else storiesAdmittedAt=now;
return fresh;
}
async function loadLive(force){
const now0=Date.now();
if(liveInflight){
if(now0-liveStartedAt<14000)return;
if(liveCtrl)try{liveCtrl.abort()}catch(e){}
}
const gen=++liveGen;
liveInflight=true;
liveStartedAt=now0;
nextLiveAt=liveStartedAt+60000;
try{
const ctrl=new AbortController();liveCtrl=ctrl;
const to=setTimeout(()=>ctrl.abort(),15000);
let fresh;
try{
if(window.__boot&&window.__boot.live&&!force){
fresh=await Promise.race([window.__boot.live,
new Promise((_,rej)=>setTimeout(()=>rej(new Error('boot lenta')),12000))]);
window.__boot.live=null;
}else{
window.__boot&&(window.__boot.live=null);
const stale=!DATA||Date.now()-(DATA.generatedAt||0)>360000;
/* Datos generados en GitHub cada 5 min (cupo CPU de Vercel, ene 2027):
   Vercel solo sirve la página. Si GitHub falla, respaldo /api/live. */
let r,rn;
try{
const rg=await fetch('https://raw.githubusercontent.com/eliamgl/gijonaldia/datos/live.json?t='+Date.now(),{cache:'no-store',signal:ctrl.signal});
if(!rg.ok)throw new Error('github '+rg.status);
fresh=await rg.json();
if(fresh&&fresh.generatedAt&&Date.now()-fresh.generatedAt>120000){try{const ra=await fetch('https://api.github.com/repos/eliamgl/gijonaldia/contents/live.json?ref=datos',{cache:'no-store',headers:{Accept:'application/vnd.github.raw'},signal:ctrl.signal});if(ra.ok){const alt=await ra.json();if(alt&&alt.generatedAt>fresh.generatedAt)fresh=alt;}}catch(e){}}
if(!fresh||!fresh.generatedAt||Date.now()-fresh.generatedAt>12*60000)throw new Error('github viejo');
rn={status:'rejected'};
}catch(e){
[r,rn]=await Promise.allSettled([
fetch('/api/live'+(stale?'?t='+Date.now():''),{cache:'no-store',signal:ctrl.signal}),
fetch('/api/now',{cache:'no-store',signal:ctrl.signal})]);
if(r.status!=='fulfilled'||!r.value.ok)throw new Error('live '+(r.value?r.value.status:'red'));
fresh=await r.value.json();
}
/* Vía ligera: Somió y avisos AEMET entran cada pocos minutos aunque
   lo pesado se regenere cada 15 (cupo Vercel, ene 2027). */
if(rn.status==='fulfilled'&&rn.value.ok){
try{const now=await rn.value.json();
if(now.citizen&&(!fresh.citizen||now.citizen.latest>=fresh.citizen.latest))fresh.citizen=now.citizen;
if(Array.isArray(now.alerts))fresh.alerts=now.alerts;
}catch(e){}}
}
}finally{clearTimeout(to)}
if(gen!==liveGen)return;
if(DATA&&DATA.generatedAt&&fresh.generatedAt<DATA.generatedAt){nextLiveAt=Date.now()+15000;return;}
DATA=stabilizeStories(DATA,fresh);liveFails=0;freshLoaded=true;
saveCache('gijon-live-v2',DATA);
detectNews(detectAlerts());
render();
const age=Date.now()-(DATA.generatedAt||0);
nextLiveAt=age>290000?Date.now()+15000:Math.min(Date.now()+60000,(Math.floor(Date.now()/300000)+1)*300000+12000);
}catch(e){
if(gen!==liveGen)return;
liveFails++;
nextLiveAt=Date.now()+Math.min(8000,2000*liveFails);
}finally{if(gen===liveGen){liveInflight=false;liveCtrl=null}}
}
async function loadTransport(){
try{
const[rt,rn,rs]=await Promise.allSettled([
fetchJSON('/api/transport','transport'),fetchJSON('/api/emtusa-notices','notices'),fetchJSON('/api/emtusa-schedule?v=3','schedule')]);
const next=TRANSPORT||{};
if(rt.status==='fulfilled')Object.assign(next,rt.value);
if(rn.status==='fulfilled')next.emtusaNotices=rn.value;
if(rs.status==='fulfilled')next.emtusaSchedule=rs.value;
TRANSPORT=next;
saveCache('gijon-transport-v1',TRANSPORT);
if(DATA)render();
}catch(e){}
}
async function loadArrivals(){
nextArrivalsAt=Date.now()+30000;
const stop=busStopId,gen=++arrivalsGen;
const hasData=busArrivals&&String(busArrivals.stopId)===String(stop);
if(!hasData){busArrivalsLoading=true;busArrivalsError=false;
if(DATA&&view==='buses'&&transportTab==='buses')render()}
try{
const d=await fetchJSON('/api/emtusa-arrivals?stop='+encodeURIComponent(stop));
if(gen!==arrivalsGen||stop!==busStopId)return;
if(!d||d.auto===false||d.verified===false||!d.checkedAt||Date.now()-d.checkedAt>2*60000)throw new Error('arrivals unavailable');
const seenArr=new Set();
d.arrivals=(d.arrivals||[]).filter(ar=>{const k=ar.line+'|'+ar.dest+'|'+ar.mins;
if(seenArr.has(k)||!Number.isInteger(ar.mins)||ar.mins<0||ar.mins>240||!ar.dest)return false;seenArr.add(k);return true});
busArrivals=d;busArrivalsError=false;
}catch(e){
if(gen!==arrivalsGen||stop!==busStopId)return;
busArrivalsError=true;
}finally{
if(gen===arrivalsGen){busArrivalsLoading=false;
if(DATA&&view==='buses'&&transportTab==='buses')render()}
}
}
let stopTimer=null;
async function searchStops(q){
try{
const d=await fetchJSON('/api/emtusa-stops?q='+encodeURIComponent(q));
const box=$('stopSug');
if(!box)return;
box.innerHTML=(d.stops||[]).map(s=>
`<button type="button" data-stop="${esc(s.id)}">${esc(s.id)} · ${esc(s.name)}</button>`).join('')
||'<p class="tiny">Sin paradas con ese nombre o código.</p>';
}catch(e){}
}
const workerSrc=`let t=setInterval(()=>postMessage(1),1000);onmessage=e=>{if(e.data==='stop')clearInterval(t)}`;
let worker=null;
try{worker=new Worker(URL.createObjectURL(new Blob([workerSrc],{type:'text/javascript'})))}catch(e){}
let transportDue=0;
function heartbeat(){
const now=Date.now();
const d=madridNow();
const clockTxt=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')+':'+String(d.getSeconds()).padStart(2,'0');
if($('clock').textContent!==clockTxt)$('clock').textContent=clockTxt;
const dateTxt=d.toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short',timeZone:TZ});
if($('dateLine').textContent!==dateTxt)$('dateLine').textContent=dateTxt;
const ua=$('updatedAgo');
if(ua&&freshLoaded&&DATA&&DATA.generatedAt){
const s=Math.max(0,Math.round((now-DATA.generatedAt)/1000));
const txt=(s>290||(liveInflight&&s>60))?'actualizando…':'actualizado hace '+(s<60?s+' s':Math.floor(s/60)+' min');
if(ua.textContent!==txt)ua.textContent=txt;
}
const minKey=Math.floor(now/60000);const minChanged=minKey!==heartbeat._min;heartbeat._min=minKey;
if(minChanged)document.querySelectorAll('.alert-left').forEach(el=>{const ms=+el.dataset.exp-now;if(ms<=0){const m=el.closest('.alert-mini');if(m)m.remove();return}const mins=Math.ceil(ms/60000);const txt='faltan '+Math.floor(mins/60)+' h '+(mins%60)+' min';if(el.textContent!==txt)el.textContent=txt});
document.querySelectorAll('[data-cd]').forEach(el=>{
const txt=cdHMS(+el.dataset.cd-now);
if(el.textContent!==txt)el.textContent=txt;
});
document.querySelectorAll('[data-sun-cd]').forEach(el=>{
const txt=faltaSegundos(+el.dataset.sunCd-now);
if(el.textContent!==txt)el.textContent=txt;
});
if(minChanged)document.querySelectorAll('[data-dep]').forEach(el=>{
const mins=(+el.dataset.dep-now)/60000;
const html=mins<2?'sale ahora':'en '+faltaTexto(mins*60000);
if(el.dataset.last!==html){el.dataset.last=html;el.textContent=html;el.classList.toggle('soon',mins<2);el.classList.toggle('far',mins>=60)}
});
if(now%60000<1000)updateNowMarkers();
const dataAge=DATA&&DATA.generatedAt?now-DATA.generatedAt:Infinity;
if(dataAge>360000){if(now-lastStaleTry>60000){lastStaleTry=now;loadLive(true)}}
else if(now>=nextLiveAt&&nextLiveAt)loadLive();
if(now>=transportDue){transportDue=now+15*60000;loadTransport()}
if(view==='buses'&&transportTab==='buses'&&now>=nextArrivalsAt)loadArrivals();
if(view==='ahora')loadHomeLive();
}
if(worker)worker.onmessage=heartbeat;
setInterval(heartbeat,1000);
function catchUp(){
document.title='Gijón al día · Xixón al día';
if(!DATA||Date.now()-(DATA.generatedAt||0)>300000)loadLive(true);
heartbeat();
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)catchUp()});
window.addEventListener('focus',catchUp);
window.addEventListener('pageshow',catchUp);
document.addEventListener('resume',catchUp);
window.addEventListener('online',()=>loadLive(true));
const updInfo=$('updInfo'),updPop=$('updPop');
if(updInfo&&updPop){
updInfo.addEventListener('click',e=>{e.stopPropagation();const open=updPop.hidden;updPop.hidden=!open;updInfo.setAttribute('aria-expanded',String(open))});
document.addEventListener('click',e=>{if(!updPop.hidden&&!updPop.contains(e.target)){updPop.hidden=true;updInfo.setAttribute('aria-expanded','false')}});
}
function setView(v){
if(!RENDER[v]&&v!=='info')v='ahora';
view=v;
if(location.hash!=='#'+v)history.replaceState(null,'','#'+v);
render();
window.scrollTo({top:0});
if(v==='buses')loadArrivals();
}
$('nav').innerHTML=VIEWS.map(([v,name,icon])=>
`<button type="button" data-view="${v}">${icon}<span>${name}</span></button>`).join('');
document.addEventListener('click',e=>{
if(e.target.closest('#ticket'))return;
if(Date.now()-ticketClosedAt<800)return;
const navBtn=e.target.closest('#nav button[data-view]');
if(navBtn){setView(navBtn.dataset.view);return}
const chip=e.target.closest('a.chip[href^="#"]');
if(chip){e.preventDefault();setView(chip.getAttribute('href').slice(1));return}
const link=e.target.closest('a[href^="#"]');
if(link&&RENDER[link.getAttribute('href').slice(1)]){
e.preventDefault();setView(link.getAttribute('href').slice(1));return}
const ttab=e.target.closest('[data-ttab]');
if(ttab){transportTab=ttab.dataset.ttab;render();if(transportTab==='buses')loadArrivals();return}
const nf=e.target.closest('[data-news-filter]');
if(nf){newsFilter=nf.dataset.newsFilter;render();return}
const stop=e.target.closest('[data-stop]');
if(stop){busStopId=stop.dataset.stop;busArrivals=null;busArrivalsError=false;busArrivalsLoading=true;render();loadArrivals();return}
});
document.addEventListener('input',e=>{
if(e.target.id!=='stopSearch')return;
clearTimeout(stopTimer);
const q=e.target.value.trim();
stopTimer=setTimeout(()=>{if(q.length>=2)searchStops(q);
else{const b=$('stopSug');if(b)b.innerHTML=''}},350);
});
function confirmTone(){
try{
const ctx=confirmTone.ctx||(confirmTone.ctx=new (window.AudioContext||window.webkitAudioContext)());
if(ctx.state==='suspended')ctx.resume();
const o=ctx.createOscillator(),g=ctx.createGain();
o.frequency.value=880;o.type='sine';
g.gain.setValueAtTime(0.0001,ctx.currentTime);
g.gain.exponentialRampToValueAtTime(0.04,ctx.currentTime+0.02);
g.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+0.16);
o.connect(g).connect(ctx.destination);
o.start();o.stop(ctx.currentTime+0.18);
for(const f of['/noticia-nueva.mp3','/ultima-hora.mp3'])
if(!audioCache[f]){audioCache[f]=new Audio(f);audioCache[f].preload='auto'}
}catch(e){}
}

let prevView='ahora';
document.addEventListener('click',e=>{
if(e.target.closest('#infoBtn')){if(view!=='info')prevView=view;setView('info');return}
if(e.target.closest('#infoBack')){setView(prevView||'ahora');return}
});
$('soundBtn').addEventListener('click',()=>{
soundOn=!soundOn;
$('soundBtn').textContent=soundOn?'Silenciar':'Sonidos';
$('soundBtn').classList.toggle('on',soundOn);
if(soundOn)confirmTone();
});
$('ticketX').addEventListener('click',hideTicket);
$('ticket').addEventListener('mouseenter',()=>pauseTicket('hover'));
$('ticket').addEventListener('mouseleave',()=>resumeTicket('hover'));
$('ticket').addEventListener('focusin',()=>pauseTicket('focus'));
$('ticket').addEventListener('focusout',e=>{if(!$('ticket').contains(e.relatedTarget))resumeTicket('focus')});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseTicket('hidden');else resumeTicket('hidden')});
$('ticketListen').addEventListener('click',()=>{
const was=soundOn;soundOn=true;
playVoice($('ticket').classList.contains('alert')?'grave':'nueva');
soundOn=was;
});
window.addEventListener('hashchange',()=>{
const v=location.hash.slice(1);
if(RENDER[v]&&v!==view)setView(v);
});
(async function init(){
const pct=$('loadPct'),bar=$('loadBar').firstElementChild,msg=$('loadMsg');
const t0=Date.now();
view=RENDER[location.hash.slice(1)]?location.hash.slice(1):'ahora';
transportDue=Date.now()+15*60000;
const cachedLive=readCache('gijon-live-v2',360000),cachedTransport=readCache('gijon-transport-v1',3600000);
if(cachedTransport)TRANSPORT=cachedTransport;
if(cachedLive&&cachedLive.stories&&Date.now()-(cachedLive.generatedAt||0)<120000)DATA=filtrarNoticias(cachedLive);
const liveP=loadLive();
loadTransport();
if(DATA){
render();
pct.textContent='100%';bar.style.width='100%';
$('loader').classList.add('gone');
heartbeat();
await liveP;
return;
}
const timer=setInterval(()=>{
const p=Math.min(90,Math.round((Date.now()-t0)/14));
pct.textContent=p+'%';bar.style.width=p+'%';
if(Date.now()-t0>2600)msg.textContent='Casi está: las fuentes tardan un poco más…';
else if(Date.now()-t0>900)msg.textContent='Consultando noticias, mareas y estaciones…';
},60);
await liveP;
clearInterval(timer);
pct.textContent='100%';bar.style.width='100%';msg.textContent='Entrando en Gijón…';
render();
$('loader').classList.add('gone');
heartbeat();
})();
