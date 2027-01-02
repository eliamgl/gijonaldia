// Sirve emtusaSchedule desde el bundle que el robot de GitHub mete en
// live.json cada 5 min; si aún no hay bundle, respaldo estático
// regenerado en docs/data/emtusa-schedule.json. Caché compartida en el borde.
const LIVE = 'https://raw.githubusercontent.com/eliamgl/gijonaldia/datos/live.json';
export async function onRequest(context) {
  const url = new URL(context.request.url);
  const cache = caches.default;
  const cacheKey = new Request(url.origin + url.pathname, { method: 'GET' });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  let data = null;
  try {
    const r = await fetch(LIVE, { cf: { cacheTtl: 60, cacheEverything: true } });
    if (r.ok) { const live = await r.json(); data = live && live.transportBundle && live.transportBundle.emtusaSchedule; }
  } catch (e) {}
  if (!data) {
    try {
      const r = await fetch(url.origin + '/data/emtusa-schedule.json');
      if (r.ok) data = await r.json();
    } catch (e) {}
  }
  const resp = new Response(JSON.stringify(data || { auto: false, error: 'sin datos', checkedAt: Date.now() }),
    { headers: { 'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=0, s-maxage=900, stale-while-revalidate=3600' } });
  if (data) context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}
