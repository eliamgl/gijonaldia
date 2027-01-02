// Portado a Cloudflare Pages Functions desde api/emtusa-stops.js (sin Vercel).
// Gijón al día — buscador de paradas EMTUSA (614 paradas).
// Lee el listado público de BusGijón (web independiente) filtrado por
// nombre o código y devuelve código + nombre para elegir parada.
function decodeEntities(s) {
  return String(s || '')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&aacute;/gi, 'á').replace(/&eacute;/gi, 'é').replace(/&iacute;/gi, 'í')
    .replace(/&oacute;/gi, 'ó').replace(/&uacute;/gi, 'ú').replace(/&ntilde;/gi, 'ñ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
}
function parseStops(html) {
  const stops = [], seen = new Set();
  const re = /<a[^>]+href="[^"]*\/parada\/(\d+)\/?"[^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const id = m[1];
    if (seen.has(id)) continue;
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const name = text.replace(new RegExp('^' + id + '\\s*'), '').trim();
    if (!name || /^\d+$/.test(name)) continue;
    seen.add(id);
    stops.push({ id, name });
  }
  return stops.slice(0, 30);
}
async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const q = String((req.query && req.query.q) || '').trim().slice(0, 60);
  if (q.length < 2) { res.status(200).json({ stops: [] }); return; }
  const url = 'https://busgijon.info/paradas/todas/?q=' + encodeURIComponent(q);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    const r = await fetch(url, { signal: ctrl.signal, redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GijonAlDia/1.0; panel local de Gijón)',
        'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'es-ES,es;q=0.9' } });
    clearTimeout(timer);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const stops = parseStops(await r.text());
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json({ source: 'Listado de paradas de BusGijón (web independiente)',
      sourceUrl: url, stops });
  } catch (e) {
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=3600');
    res.status(200).json({ stops: [], error: String(e.message || e) });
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
