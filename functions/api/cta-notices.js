// Gijón al día — avisos CTA leídos en Cloudflare cada 15 min.
// Antes viajaban en el bundle horario del robot de GitHub y la hora
// quedó congelada el 2 ene 2027 (03:13), igual que EMTUSA. Lectura
// ligera: un listado oficial y detalle solo de avisos recientes;
// caché compartida del borde y respaldo bundle con su hora real.
const LIVE = 'https://raw.githubusercontent.com/eliamgl/gijonaldia/datos/live.json';
// Gijón al día — avisos oficiales del CTA filtrados a salidas de Gijón.
// Fuente oficial: noticias/avisos de ctaconecta.com (sin clave). Se lee el
// listado, se abre cada aviso reciente y solo entra si el texto menciona
// Gijón/Xixón o si es un aviso general de servicio (huelga, horarios
// especiales) que nombra operadores con salidas desde Gijón. Titular corto,
// fecha, fuente y enlace: no se copian textos largos ni se inventan avisos.
const LIST_URLS = [
  'https://www.ctaconecta.com/es/noticias/',
  'https://www.ctaconecta.com/es/noticias/?c=avisos'
];
const GIJON_OPERATORS = [
  'alsa', 'autobuses de langreo', 'la fresneda', 'villa excursiones',
  'autos villa', 'alcotan', 'llaneza', 'automoviles luarca'
];

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&aacute;/gi, 'á').replace(/&eacute;/gi, 'é').replace(/&iacute;/gi, 'í')
    .replace(/&oacute;/gi, 'ó').replace(/&uacute;/gi, 'ú').replace(/&ntilde;/gi, 'ñ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function htmlToText(html) {
  return decodeEntities(String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|li|tr|h1|h2|h3|h5|div|section|article)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
function iso(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function madridToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function validIsoDate(s) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = new Date(s + 'T12:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400e3);
}

function parseCards(html) {
  const out = [], seen = new Set();
  const re = /<a[^>]+class="[^"]*enlace-noticia[^"]*"[^>]+href="([^"]*\/es\/noticias\/detalle\/[^"]+)"[^>]*(?:title="([^"]*)")?[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const url = new URL(decodeEntities(m[1]), 'https://www.ctaconecta.com').href;
    if (seen.has(url)) continue;
    seen.add(url);
    const text = htmlToText(m[3]);
    const dateMatch = text.match(/(\d{1,2})\/(\d{1,2})\/(20\d{2})/);
    const date = dateMatch ? iso(+dateMatch[3], +dateMatch[2], +dateMatch[1]) : null;
    let title = decodeEntities(m[2] || '').trim();
    if (!title) {
      const head = m[3].match(/<h[35][^>]*>([\s\S]*?)<\/h[35]>/i);
      title = head ? htmlToText(head[1]).replace(/\s+/g, ' ').trim() : '';
    }
    if (title) out.push({ title, url, date });
  }
  return out;
}

function detailMainText(html) {
  // Solo el cuerpo del aviso: el pie de ctaconecta.com menciona Gijón
  // («Servicios Oviedo Gijón Avilés») y daría falsos positivos.
  const start = html.indexOf('id="contenido"');
  let main = start >= 0 ? html.slice(start) : html;
  const end = main.search(/iconCTA-facebook|Compartir en Facebook/i);
  if (end > 0) main = main.slice(0, end);
  return htmlToText(main);
}
function relevance(title, detailText, date, today, detailVerified = true) {
  const hay = norm(`${title} ${detailText}`);
  const titleN = norm(title);
  const mentionsGijon = /\b(gijon|xixon)\b/.test(hay);
  const generalService = /(huelga|servicios minimos|horarios especiales|horario especial|servicios especiales)/.test(titleN);
  const operators = GIJON_OPERATORS.filter(op => hay.includes(op));
  const serviceNotice = /(horario|huelga|servicios minimos|servicio especial|servicios especiales|linea|parada|corte|desvio|suprim|ampliacion de servicios|nueva linea|acceso)/.test(titleN);
  if (!serviceNotice) return null;
  if (date && !validIsoDate(date)) return null;
  // Si el cuerpo no se pudo leer, solo vale un titular que por sí solo
  // nombre Gijón; no se da por verificado lo que no se ha visto.
  if (!detailVerified && !/\b(gijon|xixon)\b/.test(titleN)) return null;
  if (!mentionsGijon && !(generalService && operators.length)) return null;

  // Caducidad honesta: un aviso de huelga ya pasada no se enseña; el de
  // Navidad vale hasta pasado Año Nuevo; el resto, tres semanas desde
  // su publicación si no trae fecha de fin legible.
  const age = date ? daysBetween(date, today) : 0;
  if (age < 0 || age > 60) return null;
  const eventDates = [...`${title} ${detailText}`.matchAll(/(\d{1,2})\/(\d{1,2})\/(20\d{2})/g)]
    .map(x => iso(+x[3], +x[2], +x[1])).filter(d => validIsoDate(d) && d !== date);
  if (/huelga/.test(titleN) && eventDates.length &&
      eventDates.every(d => daysBetween(d, today) > 1)) return null;
  if (/navidad/.test(titleN)) {
    const year = date ? +date.slice(0, 4) : +today.slice(0, 4);
    if (today > iso(year + 1, 1, 7)) return null;
  } else if (age > 21 && !mentionsGijon) return null;
  else if (age > 45) return null;

  return {
    reason: mentionsGijon
      ? 'Menciona Gijón en el aviso oficial del CTA'
      : 'Aviso general del CTA para operadores con salidas de Gijón'
  };
}

async function fetchText(url, timeoutMs) {
  let lastError;
  for (let attempt = 0; attempt < 1; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs || 15000);
    try {
      const r = await fetch(url, {
        signal: ctrl.signal, redirect: 'follow',
        headers: { 'User-Agent': 'GijonAlDia/1.0 (panel local; avisos oficiales CTA)',
          'Accept': 'text/html,application/xhtml+xml',
          'Accept-Language': 'es-ES,es;q=0.9' }
      });
      if (!r.ok) throw new Error('HTTP ' + r.status + ' en ' + url);
      return await r.text();
    } catch (e) {
      lastError = e;
      if (attempt < 2) await new Promise(r => setTimeout(r, 700 * (attempt + 1)));
    } finally { clearTimeout(timer); }
  }
  throw lastError;
}

async function ctaNotices() {
  const today = madridToday();
  const cardMap = new Map();
  let listOk = false;
  for (const u of LIST_URLS) {
    try {
      const html = await fetchText(u, 8000);
      listOk = true;
      for (const c of parseCards(html)) if (!cardMap.has(c.url)) cardMap.set(c.url, c);
      if ([...cardMap.values()].some(c => c.date && daysBetween(c.date, today) <= 60)) break;
    } catch (e) { /* se prueba el otro listado oficial */ }
  }
  if (!listOk) throw new Error('ctaconecta.com no ha respondido');
  const cards = [...cardMap.values()]
    .filter(c => !c.date || (daysBetween(c.date, today) >= 0 && daysBetween(c.date, today) <= 60))
    .slice(0, 12);
  const notices = [];
  for (let i = 0; i < cards.length; i += 6) {
    const batch = cards.slice(i, i + 6);
    const results = await Promise.allSettled(batch.map(async c => {
      let detail = '', detailVerified = false;
      try { detail = detailMainText(await fetchText(c.url, 8000)); detailVerified = detail.length > 80; } catch (e) { /* titular basta si menciona Gijón */ }
      const rel = relevance(c.title, detail, c.date, today, detailVerified);
      return rel ? { title: c.title, url: c.url, date: c.date, reason: rel.reason } : null;
    }));
    for (const r of results) if (r.status === 'fulfilled' && r.value) notices.push(r.value);
  }
  notices.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  return {
    auto: true,
    source: 'Avisos oficiales del Consorcio de Transportes de Asturias (ctaconecta.com), filtrados a salidas de Gijón',
    sourceUrl: 'https://www.ctaconecta.com/es/noticias/?c=avisos',
    checkedAt: Date.now(),
    notices: notices.slice(0, 3)
  };
}


export async function onRequest(context) {
  const url = new URL(context.request.url);
  const cache = caches.default;
  const cacheKey = new Request(url.origin + url.pathname + '?v=3', { method: 'GET' });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  let data = null;
  let fresh = false;
  try {
    const direct = await ctaNotices();
    if (direct && direct.auto) { data = direct; fresh = true; }
  } catch (e) { /* se cae al respaldo del bundle */ }
  if (!data) {
    try {
      const r = await fetch(LIVE, { cf: { cacheTtl: 60, cacheEverything: true } });
      if (r.ok) { const live = await r.json(); data = live && live.transportBundle && live.transportBundle.ctaNotices; }
    } catch (e) {}
  }
  const resp = new Response(JSON.stringify(data || { auto: false, error: 'sin datos', checkedAt: Date.now(), notices: [] }),
    { headers: { 'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': fresh
          ? 'public, max-age=0, s-maxage=900, stale-while-revalidate=3600'
          : 'public, max-age=0, s-maxage=120, stale-while-revalidate=900' } });
  if (data) context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}
