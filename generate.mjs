import { createRequire } from "node:module";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
const require = createRequire(import.meta.url);
const live = require("./src/live.js");
const payload = await live._buildPayload();

// Somió: cada ciclo es un proceso nuevo y la memoria de live.js no
// sobrevive entre ciclos. Si el feed de Meteoclimatic falla un ciclo,
// se conserva la última copia buena guardada en data/ (con su hora
// real, sin inventar); caduca a las 2 h de su medición, igual que en
// live.js. Al arrancar un robot nuevo, la semilla es la bandeja
// anterior publicada en la rama datos.
mkdirSync("data", { recursive: true });
const citizenCacheFile = "data/citizen-cache.json";
let citizenCached = null;
if (existsSync(citizenCacheFile)) {
  try { citizenCached = JSON.parse(readFileSync(citizenCacheFile, "utf8")); } catch {}
}
// Bandeja anterior publicada: semilla de Somió y del bundle cuando
// arranca un robot nuevo sin caché local. Sin esto, un relevo dejaba
// piezas vacías y Cloudflare caía al respaldo estático viejo (cartel
// CTA de las 03:13 la noche de la mudanza).
let prevPayload = null;
try {
  const r = await fetch("https://raw.githubusercontent.com/eliamgl/gijonaldia/datos/live.json?t=" + Date.now());
  if (r.ok) prevPayload = await r.json();
} catch {}
if (!citizenCached && prevPayload) citizenCached = prevPayload.citizen || null;
// Última copia buena entre ciclos: cada ciclo es un proceso nuevo y
// la memoria de live.js no sobrevive; si IHM/AEMET/tiempo fallan un
// ciclo, la bandeja anterior rellena el hueco con su hora real en
// vez de pintar tarjetas en blanco (marea vacía el 2 ene 08:00).
if (prevPayload) {
  if (!payload.tides && prevPayload.tides && prevPayload.tides.extrema
      && prevPayload.tides.extrema.some(e => e.ts > Date.now())) payload.tides = prevPayload.tides;
  if (!payload.weather && prevPayload.weather && prevPayload.weather.fetchedAt
      && Date.now() - prevPayload.weather.fetchedAt < 3 * 3600e3) payload.weather = prevPayload.weather;
  if (!payload.airMeasured && prevPayload.airMeasured && prevPayload.airMeasured.latest
      && Date.now() - prevPayload.airMeasured.latest < 6 * 3600e3) payload.airMeasured = prevPayload.airMeasured;
  // Avisos: solo sembrar si la fuente falló (null); vacío confirmado
  // significa que AEMET ya no tiene aviso y no debe resucitar.
  if (payload.alerts == null && prevPayload.alerts)
    payload.alerts = prevPayload.alerts.filter(a => a.expires > Date.now());
  if ((!payload.stories || !payload.stories.length) && prevPayload.stories
      && prevPayload.generatedAt && Date.now() - prevPayload.generatedAt < 30 * 60e3) {
    payload.stories = prevPayload.stories;
    payload.headlines = prevPayload.headlines;
    payload.diag = prevPayload.diag;
  }
}
// Somió caducado (>2 h de medición) no manda aunque venga en payload.
if (payload.citizen && payload.citizen.latest
  && Date.now() - payload.citizen.latest > 2 * 3600e3) payload.citizen = null;
if (payload.citizen) {
  writeFileSync(citizenCacheFile, JSON.stringify(payload.citizen));
} else if (citizenCached && citizenCached.latest
  && Date.now() - citizenCached.latest <= 2 * 3600e3) {
  payload.citizen = citizenCached;
  console.log("somio: feed falló, conservada copia de", new Date(citizenCached.latest).toISOString());
}

// Bundle de transporte para Cloudflare Pages (ene 2027): el GTFS
// completo no cabe en los 10 ms de CPU de Workers gratis, así que lo
// genera este robot y viaja dentro de live.json. Cada pieza se
// regenera con su cadencia y se cachea en data/ entre ciclos del
// mismo robot; si una fuente falla, queda la última buena.
async function runHandler(path) {
  const handler = require(path);
  let out = null;
  const res = {
    setHeader() {},
    status() { return this; },
    json(o) { out = o; },
  };
  await handler({ query: {} }, res);
  return out;
}
const PIECES = [
  ["transport", "./src/transport.js", 2 * 3600e3],
  ["emtusaSchedule", "./src/emtusa-schedule.js", 6 * 3600e3],
  ["emtusaNotices", "./src/emtusa-notices.js", 3600e3],
  ["ctaNotices", "./src/cta-notices.js", 3600e3],
];
mkdirSync("data", { recursive: true });
const bundle = {};
for (const [key, path, ttl] of PIECES) {
  const cacheFile = `data/bundle-${key}.json`;
  let cached = null;
  if (existsSync(cacheFile)) {
    try { cached = JSON.parse(readFileSync(cacheFile, "utf8")); } catch {}
  }
  if (!cached && prevPayload && prevPayload.transportBundle
      && prevPayload.transportBundle[key]) {
    cached = { _at: prevPayload.transportBundle[key].checkedAt || prevPayload.transportBundle[key].generatedAt || prevPayload.generatedAt || 0, data: prevPayload.transportBundle[key] };
  }
  const age = cached && cached._at ? Date.now() - cached._at : Infinity;
  // Una pieza con fecha (horario EMTUSA) no cruza de día en caché:
  // el laborable del viernes no puede servirse el sábado de madrugada.
  const todayMadrid = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const staleDate = !!(cached && cached.data && cached.data.date && cached.data.date !== todayMadrid);
  if (age < ttl && cached.data && !staleDate) { bundle[key] = cached.data; continue; }
  try {
    const data = await runHandler(path);
    const good = data && data.auto !== false && (key !== "transport"
      || ((data.renfe && data.renfe.departures && data.renfe.departures.length)
       || (data.cta && data.cta.departures && data.cta.departures.length)));
    if (good) {
      bundle[key] = data;
      writeFileSync(cacheFile, JSON.stringify({ _at: Date.now(), data }));
    } else if (cached && cached.data && !staleDate) {
      bundle[key] = cached.data;
    } else if (data) {
      bundle[key] = data;
    }
  } catch (e) {
    console.log("bundle", key, "falló:", String(e && e.message || e));
    if (cached && cached.data && !staleDate) bundle[key] = cached.data;
  }
}
payload.transportBundle = bundle;

// Filtro final de noticias en el generador (defensa en profundidad,
// mismo criterio que docs/app.js): apellido Sánchez-Gijón no es la
// ciudad y medio no local sin marcador gijonés en titular/enlace,
// fuera. La de ABC «Las famosas…» entraba en la bandeja y solo la
// quitaba la pantalla; ya no viaja ni en los datos.
const MEDIOS_GIJON = new Set(['El Comercio','La Nueva España','miGijón','La Voz de Asturias','RTPA','Radiotelevisión del Principado de Asturias','Cadena SER','COPE','Onda Cero','Real Sporting','Ayuntamiento','El Folio','Gijón Radio TV','Nortes','La Voz de Gijón','EFE','Europa Press']);
const noticiaFuera = i => {
  if (!i) return true;
  const texto = ((i.title || '') + ' ' + (i.desc || '') + ' ' + (i.cats || '') + ' ' + (i.link || ''));
  const sinApellido = texto.replace(/s[áa]nchez[\s\-–—]+gij[óo]n/gi, 'Sánchez');
  if (/s[áa]nchez[\s\-–—]+gij[óo]n/i.test(texto) && !/gij[óo]n|xix[óo]n/i.test(sinApellido)) return true;
  if (MEDIOS_GIJON.has(i.source)) return false;
  const norm = sinApellido.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return !/\b(gijon|xixon|gijones|sporting|molinon|musel|cimavilla|san lorenzo|emtusa|arbeyal|poniente)\b/.test(norm);
};
if (payload.headlines) payload.headlines = payload.headlines.filter(i => !noticiaFuera(i));
if (payload.stories) payload.stories = payload.stories.filter(st => {
  const items = (st.items && st.items.length ? st.items : [st.lead]).filter(i => !noticiaFuera(i));
  if (!items.length) return false;
  st.items = items;
  if (noticiaFuera(st.lead)) st.lead = items[0];
  return true;
});
writeFileSync("data/live.json", JSON.stringify(payload));
console.log("live.json generado", new Date(payload.generatedAt).toISOString(),
  "bundle:", Object.keys(bundle).join(","));
