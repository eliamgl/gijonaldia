// Gijón al día — avisos EMTUSA leídos en Cloudflare cada 15 min.
// Antes viajaban en el bundle del robot de GitHub (cadencia horaria y
// la fuente dejó de responderle el 2 ene 2027: la hora quedó congelada
// en las 02:43). Aquí se lee la fuente al caducar la caché compartida
// del borde, como las llegadas; si la lectura directa falla, se sirve
// la última copia buena del bundle con su hora real, sin inventar.
const LIVE = 'https://raw.githubusercontent.com/eliamgl/gijonaldia/datos/live.json';
// Gijón al día — avisos oficiales EMTUSA/Ayuntamiento leídos solos.
// Fuente editorial oficial: https://www.gijon.es/es/avisos (categoría
// «Novedades bus»). No hay RSS/API público observable, así que el servidor
// lee el listado HTML oficial, abre cada aviso de bus y extrae título,
// fechas, líneas y cuerpo. Las reglas especiales que se pueden leer con
// seguridad (retiradas/entradas de Navidad y L6 de grandes superficies)
// se devuelven estructuradas para aplicarlas a las salidas; el resto de
// avisos se devuelve para mostrarlos enlazados, sin inventar horarios.
const LIST_URL = 'https://www.gijon.es/es/avisos';
const MONTHS = { enero:1, febrero:2, marzo:3, abril:4, mayo:5, junio:6, julio:7,
  agosto:8, septiembre:9, setiembre:9, octubre:10, noviembre:11, diciembre:12,
  ene:1, feb:2, mar:3, abr:4, may:5, jun:6, jul:7, ago:8, sep:9, sept:9, oct:10, nov:11, dic:12 };

function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&aacute;/gi, 'á').replace(/&eacute;/gi, 'é').replace(/&iacute;/gi, 'í')
    .replace(/&oacute;/gi, 'ó').replace(/&uacute;/gi, 'ú').replace(/&ntilde;/gi, 'ñ')
    .replace(/&uuml;/gi, 'ü').replace(/&iexcl;/gi, '¡').replace(/&iquest;/gi, '¿')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}
function htmlToText(html) {
  return decodeEntities(String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|li|tr|h1|h2|h3|div|section|article)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}
function norm(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/cerillero/g, 'cerilleru').replace(/[^a-z0-9]+/g, ' ').trim();
}
function iso(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function validIsoDate(s) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(s || '')) return false;
  const d = new Date(s + 'T12:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
function saneRule(rule, today) {
  if (!rule) return null;
  const year = +today.slice(0, 4);
  if (rule.type === 'christmas') {
    const dates = [...rule.lastDates, ...rule.firstDates];
    if (!dates.every(validIsoDate) || +rule.lastDates[0].slice(0, 4) < year - 1 || +rule.lastDates[0].slice(0, 4) > year + 1) return null;
    if (!(rule.lastMins >= 720 && rule.lastMins <= 1439 && rule.firstMins >= 240 && rule.firstMins <= 900)) return null;
    for (const kind of ['last', 'first']) {
      rule.exceptions[kind] = (rule.exceptions[kind] || []).filter(e =>
        /^(B\d|E71|M\d|\d{1,2})$/i.test(e.line) && e.origin && e.origin.length <= 40 &&
        e.mins >= 240 && e.mins <= 1439);
    }
    return rule;
  }
  if (rule.type === 'grandes-superficies-l6') {
    rule.dates = (rule.dates || []).filter(d => validIsoDate(d) && +d.slice(0, 4) >= year - 1 && +d.slice(0, 4) <= year + 1);
    return rule.dates.length ? rule : null;
  }
  return null;
}
function parseSpanishDate(text) {
  const t = norm(text);
  let m = t.match(/(\d{1,2}) de ([a-z]+) de (\d{4})/);
  if (m && MONTHS[m[2]]) return iso(+m[3], MONTHS[m[2]], +m[1]);
  m = t.match(/(\d{1,2}) ([a-z]{3,4}) (\d{4})/);
  if (m && MONTHS[m[2]]) return iso(+m[3], MONTHS[m[2]], +m[1]);
  return null;
}
function extractLinks(html) {
  const out = [], seen = new Set();
  const unescaped = String(html || '').replace(/\\\//g, '/').replace(/&quot;/g, '"');
  const re = /\/es\/avisos\/([a-z0-9][a-z0-9-]{2,})/gi;
  let m;
  while ((m = re.exec(unescaped))) {
    const slug = m[1].replace(/-+$/, '');
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ slug, url: `https://www.gijon.es/es/avisos/${slug}` });
  }
  return out;
}
function extractTitle(html, text) {
  const heads = [...html.matchAll(/<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi)]
    .map(m => htmlToText(m[1]).replace(/\s+/g, ' ').trim())
    .filter(t => t && !/^avisos$/i.test(t));
  if (heads.length) return heads.sort((a, b) => b.length - a.length)[0];
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (title) return htmlToText(title[1]).split('|')[0].trim();
  return (text.split('\n').find(Boolean) || '').trim();
}
function extractLines(text, title) {
  const lines = new Set();
  const hay = `${title}\n${text.slice(0, 4000)}`;
  for (const m of hay.matchAll(/\bL(?:ínea|inea)?\s?(B\d|E71|M\d|\d{1,2})\b/gi)) lines.add(m[1].toUpperCase());
  const list = hay.match(/l[ií]neas?\s+((?:B\d|E71|M\d|\d{1,2})(?:\s*,\s*(?:B\d|E71|M\d|\d{1,2}|\d{1,2}))*(?:\s+y\s+(?:B\d|E71|M\d|\d{1,2}))?)/i);
  if (list) for (const m of list[1].matchAll(/\b(B\d|E71|M\d|\d{1,2})\b/gi)) lines.add(m[1].toUpperCase());
  return [...lines];
}
function timeToMins(hh, mm) { return (+hh) * 60 + (+mm); }

// Regla Navidad: últimas salidas 24/31 dic y primeras 25 dic/1 ene,
// con excepciones por línea y cabecera tal como las escribe el aviso.
function parseChristmasRule(title, text, startDate, endDate) {
  const n = norm(`${title} ${text}`);
  if (!/nochebuena/.test(n) || !/nochevieja/.test(n)) return null;
  if (!/ultim/.test(n) || !/primer/.test(n)) return null;
  const years = [...`${title} ${text}`.matchAll(/\b(20\d{2})\b/g)].map(m => +m[1]);
  const year = years.find(y => y >= 2025 && y <= 2035) || (endDate ? +endDate.slice(0, 4) - 1 : null);
  if (!year) return null;
  const lastGeneric = text.match(/[uú]ltimas salidas de todas las cabeceras[^.]*?(\d{1,2}):(\d{2})/i);
  const firstGeneric = text.match(/primeras salidas de cabecera[^.]*?(\d{1,2}):(\d{2})/i);
  if (!lastGeneric || !firstGeneric) return null;
  const exceptions = { last: [], first: [] };
  const cleanOrigin = s => s.replace(/\s*(?::|a las\b|\().*$/i, '').replace(/\s+/g, ' ').trim();
  // Recorre el texto por bloques «Línea X.» para no perder la segunda
  // frase de una misma línea («Última salida desde Infanzón: 19:30»).
  const blocks = text.split(/l[ií]nea\s+(B\d|E71|M\d|\d{1,2})\b\.?\s*/i);
  for (let i = 1; i < blocks.length; i += 2) {
    const line = blocks[i].toUpperCase();
    const block = blocks[i + 1] || '';
    for (const sentence of block.split(/(?:\.\s+|\n+)/)) {
      const kind = /[uú]ltima/i.test(sentence) ? 'last' : (/primera/i.test(sentence) ? 'first' : null);
      if (!kind) continue;
      const times = [...sentence.matchAll(/(\d{1,2}):(\d{2})/g)];
      if (!times.length) continue;
      // «Primeras salidas de A y B: 10:40» vale para ambas cabeceras.
      const both = sentence.match(/salidas de (.+?) y (.+?)(?::| a las)/i);
      if (both && times.length === 1) {
        exceptions[kind].push({ line, origin: cleanOrigin(both[1]), mins: timeToMins(times[0][1], times[0][2]) });
        exceptions[kind].push({ line, origin: cleanOrigin(both[2]), mins: timeToMins(times[0][1], times[0][2]) });
        continue;
      }
      // «Primera salida de A a las 10:20 y de B: 10:25» / «Última salida desde A: 19:30»
      const parts = sentence.split(/\s+y\s+(?:de|desde)\s+/i);
      parts.forEach((part, j) => {
        const t = part.match(/(\d{1,2}):(\d{2})/) || times[Math.min(j, times.length - 1)];
        const origin = cleanOrigin(part
          .replace(/^(primera|primeras|[uú]ltima|[uú]ltimas)\s+salidas?\s+(de|desde)\s+/i, ''));
        if (origin && origin.length <= 40 && !/salidas|cabecera/i.test(origin) && t)
          exceptions[kind].push({ line, origin, mins: timeToMins(t[1], t[2]) });
      });
    }
  }
  return {
    type: 'christmas',
    lastDates: [iso(year, 12, 24), iso(year, 12, 31)],
    firstDates: [iso(year, 12, 25), iso(year + 1, 1, 1)],
    lastMins: timeToMins(lastGeneric[1], lastGeneric[2]),
    firstMins: timeToMins(firstGeneric[1], firstGeneric[2]),
    exceptions
  };
}

// Regla grandes superficies: domingos concretos con L6 de sábado/Alcampo.
function parseGrandesRule(title, text) {
  const n = norm(`${title} ${text}`);
  if (!/grandes superficies/.test(n)) return null;
  if (!/linea 6/.test(n) || !/alcampo/.test(n) || !/sabado/.test(n)) return null;
  const dates = new Set();
  // «domingos, 20 - 27 de diciembre y 3 - 10 de enero» + años en el cuerpo
  const years = [...text.matchAll(/\b(20\d{2})\b/g)].map(m => +m[1]);
  const decYear = years[0], janYear = years.find(y => y > decYear) || decYear + 1;
  const titleN = title.toLowerCase();
  for (const m of titleN.matchAll(/(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s+de\s+(diciembre|enero)/g)) {
    const month = MONTHS[m[3]], year = month === 12 ? decYear : janYear;
    if (!year) continue;
    dates.add(iso(year, month, +m[1]));
    if (m[2]) dates.add(iso(year, month, +m[2]));
  }
  // Cuerpo: «20 y 27 de diciembre de 2026» / «3 y 10 de enero de 2027»
  for (const m of text.matchAll(/(\d{1,2})(?:\s*(?:,|y|-)\s*(\d{1,2}))?\s+de\s+(diciembre|enero)\s+de\s+(20\d{2})/gi)) {
    dates.add(iso(+m[4], MONTHS[norm(m[3])], +m[1]));
    if (m[2]) dates.add(iso(+m[4], MONTHS[norm(m[3])], +m[2]));
  }
  if (!dates.size) return null;
  return { type: 'grandes-superficies-l6', dates: [...dates].sort(), line: '6', dayType: 'sat' };
}

function parseNotice(html, url) {
  const text = htmlToText(html);
  const title = extractTitle(html, text);
  const categoryMatch = text.match(/Novedades bus/i);
  const startMatch = text.match(/Fecha de inicio[:\s]*([^\n]+)/i) || text.match(/Desde:\s*([^\n(]+)/i);
  const endMatch = text.match(/Fecha de fin[:\s]*([^\n]+)/i) || text.match(/Hasta:\s*([^\n(]+)/i);
  const startDate = startMatch ? parseSpanishDate(startMatch[1]) : null;
  const endDate = endMatch ? parseSpanishDate(endMatch[1]) : null;
  const isBus = !!categoryMatch || /emtusa|autob[uú]s|grandes superficies|nochebuena/i.test(`${title} ${text.slice(0, 2000)}`);
  if (!isBus) return null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  if ((startDate && !validIsoDate(startDate)) || (endDate && !validIsoDate(endDate)) ||
      (startDate && endDate && endDate < startDate)) return null;
  const rules = [parseChristmasRule(title, text, startDate, endDate),
    parseGrandesRule(title, text)].map(r => saneRule(r, today)).filter(Boolean);
  return {
    title, url, startDate, endDate,
    lines: extractLines(text, title),
    rules
  };
}

async function fetchText(url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs || 12000);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal, redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GijonAlDia/1.0; panel local de Gijón)',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'es-ES,es;q=0.9' }
    });
    if (!r.ok) throw new Error('HTTP ' + r.status + ' en ' + url);
    return await r.text();
  } finally { clearTimeout(timer); }
}

async function emtusaNotices() {
  // www.gijon.es a veces sirve una página de redirección al servidor;
  // drupal.gijon.es es el mismo portal municipal sin ese paso.
  const listUrls = [LIST_URL, 'https://drupal.gijon.es/es/avisos'];
  const linkMap = new Map();
  for (const u of listUrls) {
    try {
      const html = await fetchText(u, 8000);
      for (const l of extractLinks(html)) if (!linkMap.has(l.slug)) linkMap.set(l.slug, l);
      if (linkMap.size >= 5) break;
    } catch (e) { /* se prueba la siguiente vía oficial */ }
  }
  let links = [...linkMap.values()].slice(0, 12);
  let source = 'Avisos oficiales del Ayuntamiento de Gijón / EMTUSA (gijon.es)';
  let sourceUrl = LIST_URL;
  if (!links.length) {
    // Respaldo: busgijon.info reproduce los avisos EMTUSA con fechas y
    // líneas estructuradas. Es independiente/no oficial, así que se
    // declara como tal; la vía oficial sigue probándose primero.
    try {
      const html = await fetchText('https://busgijon.info/avisos/', 8000);
      const seen = new Set();
      links = [];
      for (const m of html.replace(/\\\//g, '/').matchAll(/\/aviso\/(\d+)\/?/g)) {
        if (seen.has(m[1])) continue;
        seen.add(m[1]);
        links.push({ slug: m[1], url: `https://busgijon.info/aviso/${m[1]}/`, mirror: true });
      }
      if (links.length) {
        source = 'Avisos EMTUSA reproducidos por BusGijón (web independiente); oficial en gijon.es';
        sourceUrl = 'https://busgijon.info/avisos/';
      }
    } catch (e) { /* sin respaldo esta vez */ }
  }
  const notices = [];
  for (let i = 0; i < links.length; i += 8) {
    const batch = links.slice(i, i + 8);
    const results = await Promise.allSettled(batch.map(async l => {
      let html = await fetchText(l.url, 8000);
      let parsed = parseNotice(html, l.url);
      if (!parsed && !l.mirror) {
        html = await fetchText(`https://drupal.gijon.es/es/avisos/${l.slug}`, 8000);
        parsed = parseNotice(html, l.url);
      }
      return parsed;
    }));
    for (const r of results) if (r.status === 'fulfilled' && r.value) notices.push(r.value);
  }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const current = notices.filter(n => (!n.endDate || n.endDate >= today) &&
    (!n.startDate || n.startDate <= iso(+today.slice(0, 4) + 1, 12, 31)));
  current.sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
  return {
    auto: links.length > 0,
    verified: links.length > 0,
    source,
    sourceUrl,
    checkedAt: Date.now(),
    linksFound: links.length,
    notices: current.slice(0, 12)
  };
}

// Lectura ligera para Cloudflare: solo el listado de BusGijón y el
// detalle de cada aviso activo (hoy 2). La vía oficial completa
// (listado municipal + hasta 12 páginas) es demasiado pesada para el
// CPU gratuito de Workers y hacía caer la función al respaldo viejo.
async function emtusaNoticesDirect() {
  const html = await fetchText('https://busgijon.info/avisos/', 8000);
  const seen = new Set();
  const links = [];
  for (const m of html.replace(/\\\//g, '/').matchAll(/\/aviso\/(\d+)\/?/g)) {
    if (seen.has(m[1])) continue;
    seen.add(m[1]);
    links.push({ slug: m[1], url: `https://busgijon.info/aviso/${m[1]}/`, mirror: true });
    if (links.length >= 12) break;
  }
  if (!links.length) return { auto: false, verified: false, linksFound: 0, notices: [] };
  // El listado trae líneas que el detalle a veces no repite
  // (p. ej. la B4 del corte de Emilio Tuya): se fusionan.
  const listLines = new Map();
  const parts = html.split(/\/aviso\/(\d+)\/?/);
  for (let i = 1; i < parts.length; i += 2) {
    const seg = htmlToText(parts[i + 1] || '');
    const m = seg.match(/L[ií]neas afectadas:?([\s\S]*?)(Desde:|Hasta:|$)/i);
    if (!m) continue;
    const lines = [...m[1].matchAll(/\b(B\d|E71|M\d|\d{1,2})\b/g)].map(x => x[1].toUpperCase());
    if (lines.length && !listLines.has(parts[i])) listLines.set(parts[i], lines);
  }
  const results = await Promise.allSettled(links.map(async l => {
    const detail = await fetchText(l.url, 8000);
    const parsed = parseNotice(detail, l.url);
    if (parsed && listLines.has(l.slug))
      parsed.lines = [...new Set([...parsed.lines, ...listLines.get(l.slug)])];
    return parsed;
  }));
  const notices = results.filter(r => r.status === 'fulfilled' && r.value).map(r => r.value);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const current = notices.filter(n => (!n.endDate || n.endDate >= today) &&
    (!n.startDate || n.startDate <= iso(+today.slice(0, 4) + 1, 12, 31)));
  current.sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
  return {
    auto: notices.length > 0,
    verified: notices.length > 0,
    source: 'Avisos EMTUSA reproducidos por BusGijón (web independiente); oficial en gijon.es',
    sourceUrl: 'https://busgijon.info/avisos/',
    checkedAt: Date.now(),
    linksFound: links.length,
    notices: current.slice(0, 12)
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
    const direct = await emtusaNoticesDirect();
    if (direct && direct.auto) { data = direct; fresh = true; }
  } catch (e) { /* se cae al respaldo del bundle */ }
  if (!data) {
    try {
      const r = await fetch(LIVE, { cf: { cacheTtl: 60, cacheEverything: true } });
      if (r.ok) { const live = await r.json(); data = live && live.transportBundle && live.transportBundle.emtusaNotices; }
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
