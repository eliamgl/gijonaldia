// Respaldo: live.json generado por el robot de GitHub cada 5 min.
export async function onRequest(context) {
  const cache = caches.default;
  const cacheKey = new Request(new URL(context.request.url).origin + '/api/live-proxy', { method: 'GET' });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  const r = await fetch('https://raw.githubusercontent.com/eliamgl/gijonaldia/datos/live.json',
    { cf: { cacheTtl: 60, cacheEverything: true } });
  const resp = new Response(r.body, { status: r.status, headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' } });
  if (r.ok) context.waitUntil(cache.put(cacheKey, resp.clone()));
  return resp;
}
