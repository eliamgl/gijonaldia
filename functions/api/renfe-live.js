// Portado a Cloudflare Pages Functions desde api/renfe-live.js (sin Vercel).
// Gijón al día — estado en directo de trenes Renfe Cercanías de Asturias.
// Fuente: GTFS-RT oficial de Renfe (data.renfe.com, CC BY 4.0), sin clave,
// actualizado por Renfe cada ~20 s. Solo se reenvía lo asturiano (tripId
// que empieza por 20, el núcleo de Asturias en el GTFS de Renfe) ya
// resumido por viaje: cancelado, próxima parada con hora prevista y
// posición/estado/andén si consta. El retraso lo calcula el cliente
// contra el horario programado que trae /api/transport: aquí no se
// inventa puntualidad, sin dato de Renfe no hay estado.
// Guardas de cordura (28/12/2026): cada feed debe venir fresco; un feed
// caducado no pinta retrasos, cancelaciones ni andenes aunque el otro
// responda. Horas previstas, retrasos, estados y andenes absurdos se
// descartan por campo, sin tumbar el resto del viaje.
const TU_URL = 'https://gtfsrt.renfe.com/trip_updates.json';
const VP_URL = 'https://gtfsrt.renfe.com/vehicle_positions.json';
// Larga distancia/AVE: mismo GTFS-RT oficial; aquí Renfe sí comunica delay.
const TU_LD_URL = 'https://gtfsrt.renfe.com/trip_updates_LD.json';
const VP_LD_URL = 'https://gtfsrt.renfe.com/vehicle_positions_LD.json';
const ALERTS_URL = 'https://gtfsrt.renfe.com/alerts.json';
const STATUSES = new Set(['INCOMING_AT', 'STOPPED_AT', 'IN_TRANSIT_TO']);

async function fetchJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'GijonAlDia/1.0 (panel local; datos abiertos Renfe)' }
    });
    if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(timer); }
}
function feedTs(feed) {
  const ts = feed && feed.header && feed.header.timestamp
    ? Number(feed.header.timestamp) * 1000 : null;
  return ts && isFinite(ts) ? ts : null;
}
function feedFresh(feed, now = Date.now()) {
  const ts = feedTs(feed);
  return !!ts && ts <= now + 2 * 60000 && now - ts <= 5 * 60000;
}
function sanePredTs(seconds, now = Date.now()) {
  const ts = Number(seconds) * 1000;
  return isFinite(ts) && ts >= now - 2 * 3600e3 && ts <= now + 12 * 3600e3 ? ts : null;
}
function saneDelayMin(seconds) {
  const mins = Math.round(Number(seconds) / 60);
  return isFinite(mins) && mins >= -30 && mins <= 180 ? mins : null;
}
function sanePlatform(label) {
  const m = String(label || '').match(/PLATF\.\(([^)]+)\)/);
  const platform = m ? m[1].trim() : '';
  return /^[0-9]{1,2}[A-Z]?$/.test(platform) ? platform : null;
}

// Avisos oficiales Renfe (huelgas, obras, frecuencias modificadas,
// supresiones): solo los que afectan a Asturias/Gijón, por texto o por
// ruta/viaje asturiano (prefijo 20) o parada de Gijón-Sanz Crespo.
function asturianAlerts(feed, now) {
  if (!feed || !Array.isArray(feed.entity)) return [];
  const terms = /(gijon|xixon|asturias|oviedo|aviles|langreo|laviana|sanz crespo|astc[0-9])/;
  const out = [];
  for (const e of feed.entity) {
    const a = e && e.alert;
    if (!a) continue;
    const tr = ((a.descriptionText && a.descriptionText.translation) || [])
      .find(t => t.language === 'es') || ((a.descriptionText && a.descriptionText.translation) || [])[0];
    const text = tr && tr.text ? String(tr.text).trim() : '';
    if (!text) continue;
    const norm = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const informed = a.informedEntity || [];
    const asturianEntity = informed.some(x =>
      (x.routeId && String(x.routeId).startsWith('20')) ||
      (x.trip && x.trip.tripId && String(x.trip.tripId).startsWith('20')) ||
      x.stopId === '15410');
    if (!asturianEntity && !terms.test(norm)) continue;
    const period = (a.activePeriod || [])[0] || {};
    const start = period.start ? Number(period.start) * 1000 : null;
    const end = period.end ? Number(period.end) * 1000 : null;
    if (end && end < now) continue;
    if (start && start > now + 7 * 86400e3) continue;
    out.push({ id: e.id || null, text: text.slice(0, 500), start, end, effect: a.effect || null });
  }
  out.sort((x, y) => (y.start || 0) - (x.start || 0));
  return out.slice(0, 5);
}

async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const now = Date.now();
  const settled = await Promise.allSettled([
    fetchJSON(TU_URL), fetchJSON(VP_URL), fetchJSON(TU_LD_URL), fetchJSON(VP_LD_URL), fetchJSON(ALERTS_URL)
  ]);
  const value = i => settled[i].status === 'fulfilled' ? settled[i].value : null;
  const [tu, vp, tuLd, vpLd, alertsFeed] = [value(0), value(1), value(2), value(3), value(4)];
  const feeds = {
    cercaniasTripUpdates: feedTs(tu), cercaniasVehicles: feedTs(vp),
    largaDistanciaTripUpdates: feedTs(tuLd), largaDistanciaVehicles: feedTs(vpLd)
  };
  const fresh = {
    tu: feedFresh(tu, now), vp: feedFresh(vp, now),
    tuLd: feedFresh(tuLd, now), vpLd: feedFresh(vpLd, now)
  };
  if (!fresh.tu && !fresh.vp && !fresh.tuLd && !fresh.vpLd) {
    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=300');
    return res.status(200).json({
      generatedAt: now, feedTs: null, feeds, verified: false,
      source: 'GTFS-RT oficial de Renfe Cercanías y larga distancia (datos abiertos, CC BY 4.0)',
      error: 'feeds Renfe no verificados o caducados', trips: {}, alerts: asturianAlerts(alertsFeed, now)
    });
  }
  const trips = {};
  const get = id => trips[id] || (trips[id] = {});
  if (fresh.tu) for (const e of tu.entity || []) {
    const u = e.tripUpdate;
    const id = u && u.trip && u.trip.tripId;
    if (!id || !id.startsWith('20')) continue;
    const t = get(id);
    if (u.trip.scheduleRelationship === 'CANCELED') t.canceled = true;
    const stu = (u.stopTimeUpdate || [])[0];
    if (stu && stu.stopId) {
      t.nextStop = String(stu.stopId);
      const when = stu.arrival && stu.arrival.time || stu.departure && stu.departure.time;
      const predTs = when ? sanePredTs(when, now) : null;
      if (predTs) t.predTs = predTs;
    }
  }
  if (fresh.tuLd) for (const e of tuLd.entity || []) {
    const u = e.tripUpdate;
    const id = u && u.trip && u.trip.tripId;
    if (!id) continue;
    const t = get(id);
    if (u.trip.scheduleRelationship === 'CANCELED') t.canceled = true;
    const stu = (u.stopTimeUpdate || []).find(x => x.stopId === '15410') || (u.stopTimeUpdate || [])[0];
    if (stu) {
      if (stu.stopId) t.nextStop = String(stu.stopId);
      const ev = stu.departure || stu.arrival;
      const predTs = ev && ev.time ? sanePredTs(ev.time, now) : null;
      if (predTs) t.predTs = predTs;
      const delayMin = ev && ev.delay != null ? saneDelayMin(ev.delay) : null;
      if (delayMin != null) t.delayMin = delayMin;
    }
  }
  const addVehicles = (feed, asturianOnly) => {
    for (const e of feed.entity || []) {
      const v = e.vehicle;
      const id = v && v.trip && v.trip.tripId;
      if (!id || (asturianOnly && !id.startsWith('20'))) continue;
      const vpTs = v.timestamp ? Number(v.timestamp) * 1000 : null;
      // Posición vieja no prueba «en andén» ni «en camino» ahora.
      if (!vpTs || vpTs > now + 2 * 60000 || now - vpTs > 10 * 60000) continue;
      const t = get(id);
      if (STATUSES.has(v.currentStatus)) t.status = v.currentStatus;
      if (v.stopId) t.vpStop = String(v.stopId);
      t.vpTs = vpTs;
      const platform = sanePlatform(v.vehicle && v.vehicle.label);
      if (platform) t.platform = platform;
    }
  };
  if (fresh.vpLd) addVehicles(vpLd, false);
  if (fresh.vp) addVehicles(vp, true);
  for (const [id, t] of Object.entries(trips)) if (!Object.keys(t).length) delete trips[id];
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20, stale-while-revalidate=120');
  res.setHeader('CDN-Cache-Control', 'public, s-maxage=20, stale-while-revalidate=120');
  res.status(200).json({
    generatedAt: now,
    // Compatibilidad con el cliente: feedTs solo vale si Cercanías va fresco.
    feedTs: fresh.tu ? feeds.cercaniasTripUpdates : null,
    feeds, fresh, verified: fresh.tu && fresh.tuLd,
    source: 'GTFS-RT oficial de Renfe Cercanías y larga distancia (datos abiertos, CC BY 4.0)',
    trips, alerts: asturianAlerts(alertsFeed, now)
  });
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
