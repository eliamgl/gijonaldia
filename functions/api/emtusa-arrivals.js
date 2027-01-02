// Portado a Cloudflare Pages Functions desde api/emtusa-arrivals.js (sin Vercel).
// Gijón al día — llegadas EMTUSA en tiempo real por parada.
// EMTUSA no publica API observable; BusGijón (web independiente) muestra
// estimaciones desde la posición de los vehículos y se declara como
// fuente. El servidor lee la página pública de la parada y devuelve
// línea, destino y minutos, con caché compartida corta.
function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&aacute;/gi, 'á').replace(/&eacute;/gi, 'é').replace(/&iacute;/gi, 'í')
    .replace(/&oacute;/gi, 'ó').replace(/&uacute;/gi, 'ú').replace(/&ntilde;/gi, 'ñ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
}
function htmlToText(html) {
  return decodeEntities(String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|li|tr|h1|h2|h3|div|section|article|a)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}
function parseArrivals(html, stopId) {
  const text = htmlToText(html);
  const titleMatch = text.match(/Parada\s+\d+\s*(?:Gij[oó]n\s*)?[-:]\s*([^\n|]+)/i)
    || text.match(/Parada\s+\d+:\s*([^\n]+)/i);
  const name = titleMatch ? titleMatch[1].trim() : '';
  const updatedMatch = text.match(/Actualizado a las\s+(\d{1,2}:\d{2})/i);
  const arrivals = [];
  const updIdx = text.search(/Actualizado a las/i);
  const section = updIdx >= 0 ? text.slice(updIdx) : (text.split(/Llegadas/i).pop() || '');
  const body = section.split(/Momentos de m[aá]s afluencia|Paradas cercanas/i)[0];
  const tokens = body.split('\n').map(s => s.trim()).filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    const line = tokens[i].replace(/^[-•\s]+/, '').trim();
    // Formato real del HTML: línea / destino / dígitos / «minutos mins»
    // en líneas separadas (12 llega como «1» y «2»).
    if (/^(B\d|E71|M\d|\d{1,2})$/i.test(line) && tokens[i + 1] && !/^\d+$/.test(tokens[i + 1])) {
      let j = i + 2, digits = '';
      while (j < tokens.length && /^\d$/.test(tokens[j])) { digits += tokens[j]; j++; }
      if (digits && /^minutos/i.test(tokens[j] || '')) {
        arrivals.push({ line: line.toUpperCase(), dest: tokens[i + 1], mins: parseInt(digits, 10) });
        i = j; continue;
      }
    }
    // Respaldo en una línea: «4 Viesques 0 mins».
    const m = line.match(/^(B\d|E71|M\d|\d{1,2})\s+([^0-9]+?)\s+((?:\d\s*){1,3})(?:minutos\s*)?mins?$/i);
    if (m) arrivals.push({ line: m[1].toUpperCase(), dest: m[2].trim(),
      mins: parseInt(m[3].replace(/\s+/g, ''), 10) });
  }
  const seen = new Set();
  const clean = arrivals.filter(a => {
    const key = a.line + '|' + a.dest + '|' + a.mins;
    if (seen.has(key) || !Number.isInteger(a.mins) || a.mins < 0 || a.mins > 240 ||
        !a.dest || a.dest.length > 80) return false;
    seen.add(key); return true;
  }).sort((a, b) => a.mins - b.mins);
  return {
    stopId: String(stopId),
    stopName: name,
    updatedAt: updatedMatch ? updatedMatch[1] : null,
    // Una página sin marca de actualización ni texto explícito de vacío
    // no prueba que no haya buses: puede ser un cambio de formato.
    explicitEmpty: /sin llegadas|no hay (buses|llegadas)|sin servicio/i.test(text),
    arrivals: clean.slice(0, 12)
  };
}
async function fetchText(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal, redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GijonAlDia/1.0; panel local de Gijón)',
        'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'es-ES,es;q=0.9' }
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(timer); }
}
function sanityArrivals(data, now = Date.now()) {
  if (!data || !data.stopName) return { ok: false, reason: 'parada no verificada' };
  if (!data.arrivals.length && !data.explicitEmpty && !data.updatedAt)
    return { ok: false, reason: 'vacío no verificado' };
  if (data.updatedAt) {
    const [hh, mm] = data.updatedAt.split(':').map(Number);
    if (hh > 23 || mm > 59) return { ok: false, reason: 'hora de actualización absurda' };
    // BusGijón ha mostrado la hora UTC; se acepta la interpretación
    // (UTC o Madrid) que quede más cerca de ahora, pero no una vieja.
    const ages = [0, 1, 2].map(offset => {
      const d = new Date(now);
      let ts = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm) - offset * 3600e3;
      if (ts - now > 12 * 3600e3) ts -= 86400e3;
      if (now - ts > 12 * 3600e3) ts += 86400e3;
      return Math.abs(now - ts);
    });
    if (Math.min(...ages) > 15 * 60000) return { ok: false, reason: 'actualización caducada' };
  } else if (data.arrivals.length) return { ok: false, reason: 'sin hora de actualización' };
  return { ok: true };
}
async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const stop = String((req.query && req.query.stop) || '49').replace(/[^0-9]/g, '').slice(0, 6) || '49';
  const url = `https://busgijon.info/parada/${stop}/`;
  try {
    const html = await fetchText(url);
    const data = parseArrivals(html, stop);
    const sanity = sanityArrivals(data);
    if (!sanity.ok) {
      res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=60');
      return res.status(200).json({ auto: false, verified: false, error: sanity.reason,
        sourceUrl: url, checkedAt: Date.now(), stopId: stop, stopName: data.stopName || '', arrivals: [] });
    }
    res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=60');
    res.status(200).json({
      auto: true, verified: true,
      source: 'Estimaciones en tiempo real desde la posición de los vehículos, vía BusGijón (web independiente); EMTUSA oficial en emtusa.es',
      sourceUrl: url,
      checkedAt: Date.now(),
      ...data
    });
  } catch (e) {
    res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=60');
    res.status(200).json({ auto: false, error: String(e.message || e),
      sourceUrl: url, checkedAt: Date.now(), stopId: stop, stopName: '', arrivals: [] });
  }
};

// Adaptador Cloudflare Pages Functions: mismo handler que en Vercel,
// con caché compartida en el borde (caches.default).
export async function onRequest(context) {
  const url = new URL(context.request.url);
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: 'GET' });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  let status = 200; const headers = {};
  const res = {
    setHeader(k, v) { headers[k] = v; },
    status(c) { status = c; return this; },
    json(o) { this.body = JSON.stringify(o); }
  };
  const req = { query: Object.fromEntries(url.searchParams) };
  try { await handler(req, res); }
  catch (e) {
    return new Response(JSON.stringify({ auto: false, error: String(e && e.message || e), checkedAt: Date.now() }),
      { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, s-maxage=10' } });
  }
  headers['Content-Type'] = headers['Content-Type'] || 'application/json; charset=utf-8';
  const resp = new Response(res.body || '{}', { status, headers });
  const cc = headers['Cache-Control'] || '';
  if (status === 200 && /s-maxage=([1-9]\d*)/.test(cc)) {
    context.waitUntil(cache.put(cacheKey, resp.clone()));
  }
  return resp;
}
