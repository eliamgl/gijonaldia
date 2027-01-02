// Gijón al día — horarios de transporte actualizados solos desde el servidor.
// Renfe: GTFS oficial de Cercanías (datos abiertos, sin clave), revisado vía
// caché CDN cada 6 horas; si Renfe publica un horario nuevo, entra solo.
// Cada salida lleva su trip_id y el horario programado de sus paradas para
// cruzar en el cliente con /api/renfe-live (GTFS-RT oficial, sin clave).
// CTA: GTFS oficial del Consorcio publicado en el NAP del Ministerio; el NAP
// exige clave para descargar, así que se lee sin clave desde el espejo de
// Mobility Database (mdb-2827), que lo republica a diario. Solo horario
// oficial, sin tiempo real: el CTA no publica posiciones en abierto.
// EMTUSA: su GTFS solo está en el NAP del Ministerio, cuya API exige clave, y
// su API propia pide OAuth2; sin clave no hay vía abierta utilizable, así que
// se devuelve la vigencia del patrón incrustado y la web avisa al caducar.
const zlib = require('zlib');

const RENFE_GTFS = 'https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip';
// Alta velocidad/larga y media distancia: GTFS oficial de Renfe sin clave.
// Adif comparte la pantalla de la estación (info.adif.es/?s=15410, con vías),
// pero su CDN corta a servidores automatizados (403 probado 27/12/2026) y no
// hay API abierta de circulaciones: no se disfraza ni se salta el bloqueo.
// El andén solo sale cuando el GTFS-RT de Renfe lo comunica.
const RENFE_LD_GTFS = 'https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip';
const LD_COLORS = { AVE: '#6d28d9', AVLO: '#db2777', Alvia: '#9a3412', Intercity: '#0369a1', Regional: '#166534', MD: '#166534', Avant: '#0f766e' };
const GIJON_STOP = '15410'; // Gijón-Sanz Crespo en el GTFS de Renfe
const EMTUSA_VALID_TO = '2027-01-20';
const CTA_GTFS = 'https://files.mobilitydatabase.org/mdb-2827/latest.zip';
// Salidas CTA: cabeceras reales en Gijón. Ojo, el GTFS del CTA trae
// además viajes sintéticos truncados: el mismo bus reaparece como un
// trip nuevo empezando en cada parada intermedia (11:45 Estación ALSA,
// 11:46 Pumarín, 11:47 Puerta del Sol... es UN viaje). Un trip cuya
// secuencia parada+hora es sufijo de otro más largo de la misma ruta,
// servicio y destino es ese mismo bus contado otra vez: se descarta y
// queda solo el viaje completo, con su cabecera real.

function zipEntries(buf) {
  // Directorio central del ZIP (sin dependencias)
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP sin directorio central');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const entries = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    entries[name] = { method, data: buf.subarray(dataStart, dataStart + compSize) };
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
function entryText(entry) {
  if (!entry) return '';
  const raw = entry.method === 8 ? zlib.inflateRawSync(entry.data) : entry.data;
  return raw.toString('utf8');
}
function csvRows(text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const head = lines[0].split(',').map(s => s.trim());
  return lines.slice(1).map(line => {
    const parts = line.split(',');
    const row = {};
    head.forEach((h, i) => { row[h] = (parts[i] || '').trim(); });
    return row;
  });
}
// stop_times.txt supera los 250 MB sin comprimir: se recorre en flujo,
// quedándonos solo con las paradas de Gijón y la última parada de cada viaje.
function scanStopTimes(entry) {
  return new Promise((resolve, reject) => {
    const gijonRows = [];
    const lastStop = new Map(); // trip_id -> [seq, stop_id]
    const astSched = new Map(); // trip_id asturiano -> {stop_id: minuto llegada}
    let carry = '';
    let header = true;
    const src = entry.method === 8
      ? (() => { const s = zlib.createInflateRaw(); s.end(entry.data); return s; })()
      : (() => { const { Readable } = require('stream'); return Readable.from([entry.data]); })();
    src.setEncoding('utf8');
    src.on('data', chunk => {
      const text = carry + chunk;
      const lines = text.split('\n');
      carry = lines.pop();
      for (const line of lines) {
        if (header) { header = false; continue; }
        if (!line) continue;
        const p = line.split(',');
        if (p.length < 5) continue;
        const seq = parseInt(p[4], 10) || 0;
        const prev = lastStop.get(p[0]);
        if (!prev || seq > prev[0]) lastStop.set(p[0], [seq, p[3].trim()]);
        if (p[3].trim() === GIJON_STOP) gijonRows.push({ trip: p[0], dep: p[2].trim() });
        if (p[0].startsWith('20')) {
          const arrMins = gtfsMins(p[1]);
          if (arrMins != null) {
            let m = astSched.get(p[0]);
            if (!m) { m = {}; astSched.set(p[0], m); }
            m[p[3].trim()] = arrMins;
          }
        }
      }
    });
    src.on('end', () => resolve({ gijonRows, lastStop, astSched }));
    src.on('error', reject);
  });
}
function gtfsMins(t) {
  const m = String(t || '').trim().match(/^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?$/);
  if (!m || +m[1] > 29) return null;
  return +m[1] * 60 + +m[2];
}
function madridToday() {
  const p = madridParts(new Date());
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}
function validityOk(validFrom, validTo) {
  const today = madridToday();
  return (!validFrom || validFrom <= today) && (!validTo || validTo >= today);
}
function saneDepartures(deps, now = Date.now(), minNextDay = 10) {
  const seen = new Set(), clean = [];
  for (const d of deps || []) {
    if (!d || !d.dest || d.dest.length > 80 || !isFinite(d.ts) ||
        d.ts < now - 5 * 60000 || d.ts > now + 3 * 86400e3) continue;
    if (d.stops) {
      let prev = -1, okStops = d.stops.length <= 60;
      for (const st of d.stops) {
        const mins = Array.isArray(st) ? gtfsMins(st[1]) : null;
        if (!Array.isArray(st) || !st[0] || st[0].length > 90 || mins == null || mins < prev) { okStops = false; break; }
        prev = mins;
      }
      if (!okStops) continue;
    }
    if (d.arr && (!Array.isArray(d.arr) || !d.arr[0] || gtfsMins(d.arr[1]) == null)) continue;
    const key = (d.trip || '') + '|' + d.ts + '|' + (d.line || d.kind || '') + '|' + d.dest + '|' + (d.detail || '');
    if (seen.has(key)) continue;
    seen.add(key); clean.push(d);
  }
  clean.sort((a, b) => a.ts - b.ts);
  const nextDay = clean.filter(d => d.ts <= now + 86400e3).length;
  return { ok: nextDay >= minNextDay, departures: clean, nextDay };
}
function madridParts(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, weekday: 'short'
  }).formatToParts(date);
  const get = t => (parts.find(p => p.type === t) || {}).value;
  return { y: +get('year'), m: +get('month'), d: +get('day'), weekday: get('weekday') };
}
function madridOffsetMs(y, m, d) {
  // Desfase Europe/Madrid ese día, calculado con Intl (sin tablas a mano)
  const utcNoon = Date.UTC(y, m - 1, d, 12);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false
  }).formatToParts(new Date(utcNoon));
  const hour = +((parts.find(p => p.type === 'hour') || {}).value || 12);
  return (hour - 12) * 3600e3;
}

async function fetchZip(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'GijonAlDia/1.0 (panel local; datos abiertos Renfe)' }
    });
    if (!r.ok) throw new Error(url + ' HTTP ' + r.status);
    return Buffer.from(await r.arrayBuffer());
  } finally { clearTimeout(timer); }
}

async function renfeLdDepartures() {
  const entries = zipEntries(await fetchZip(RENFE_LD_GTFS));
  const calendar = csvRows(entryText(entries['calendar.txt']));
  const calDates = csvRows(entryText(entries['calendar_dates.txt']));
  const routes = new Map(csvRows(entryText(entries['routes.txt'])).map(r => [r.route_id, r]));
  const stops = new Map(csvRows(entryText(entries['stops.txt'])).map(s => [s.stop_id, s.stop_name]));
  const trips = new Map(csvRows(entryText(entries['trips.txt'])).map(t => [t.trip_id, t]));
  const stopTimes = csvRows(entryText(entries['stop_times.txt']));
  const lastStop = new Map(), schedAll = new Map(), gijonRows = [];
  for (const r of stopTimes) {
    const seq = parseInt(r.stop_sequence, 10) || 0;
    const prev = lastStop.get(r.trip_id);
    if (!prev || seq > prev[0]) lastStop.set(r.trip_id, [seq, r.stop_id]);
    const arrMins = gtfsMins(r.arrival_time);
    if (arrMins != null) {
      let m = schedAll.get(r.trip_id);
      if (!m) { m = {}; schedAll.set(r.trip_id, m); }
      m[r.stop_id] = arrMins;
    }
    if (r.stop_id === GIJON_STOP) gijonRows.push({ trip: r.trip_id, dep: r.departure_time });
  }
  const fmtDate = s => s ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
  const validTo = calendar.reduce((a, c) => (c.end_date > a ? c.end_date : a), '');
  const now = Date.now();
  const today = madridParts(new Date(now));
  const departures = [], sched = {};
  for (let offset = 0; offset <= 2; offset++) {
    const base = new Date(Date.UTC(today.y, today.m - 1, today.d + offset));
    const y = base.getUTCFullYear(), m = base.getUTCMonth() + 1, d = base.getUTCDate();
    const ds = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
    const wd = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][base.getUTCDay()];
    const active = new Set(calendar
      .filter(c => c.start_date <= ds && ds <= c.end_date && c[wd] === '1')
      .map(c => c.service_id));
    for (const ex of calDates) {
      if (ex.date !== ds) continue;
      if (ex.exception_type === '1') active.add(ex.service_id);
      else if (ex.exception_type === '2') active.delete(ex.service_id);
    }
    if (!active.size) continue;
    const midnightTs = Date.UTC(y, m - 1, d) - madridOffsetMs(y, m, d);
    for (const row of gijonRows) {
      const trip = trips.get(row.trip);
      if (!trip || !active.has(trip.service_id)) continue;
      const last = lastStop.get(row.trip);
      const destId = last ? last[1] : '';
      if (!destId || destId === GIJON_STOP) continue;
      const depMins = gtfsMins(row.dep);
      if (depMins == null) continue;
      const hh = Math.floor(depMins / 60), mm = depMins % 60;
      const ts = midnightTs + (hh * 60 + mm) * 60e3;
      if (ts < now - 5 * 60e3) continue;
      const route = routes.get(trip.route_id) || {};
      const line = route.route_short_name || 'Renfe';
      departures.push({
        ts, trip: row.trip, depMin: hh * 60 + mm,
        time: `${String(hh % 24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        line, color: LD_COLORS[line] || '#334155',
        dest: stops.get(destId) || destId,
        detail: 'Estación de Gijón-Sanz Crespo · horario oficial Renfe'
      });
      if (schedAll.has(row.trip)) sched[row.trip] = schedAll.get(row.trip);
    }
  }
  departures.sort((a, b) => a.ts - b.ts);
  if (!validityOk(null, fmtDate(validTo))) throw new Error('Renfe LD GTFS caducado');
  return { departures, sched, validTo: fmtDate(validTo) };
}

async function renfeDepartures() {
  const [cerR, ldR] = await Promise.allSettled([renfeCercaniasDepartures(), renfeLdDepartures()]);
  if (cerR.status === 'rejected' && ldR.status === 'rejected') throw cerR.reason;
  const cer = cerR.status === 'fulfilled' ? cerR.value : null;
  const ld = ldR.status === 'fulfilled' ? ldR.value : null;
  const sane = saneDepartures([...(cer ? cer.departures : []), ...(ld ? ld.departures : [])], Date.now(), 10);
  if (!sane.ok) throw new Error('Renfe horario no verificado');
  const departures = sane.departures.slice(0, 90);
  return {
    auto: true, verified: !!(cer && ld), partial: !(cer && ld),
    source: 'GTFS oficial de Renfe Cercanías y larga distancia (datos abiertos)',
    checkedAt: Date.now(),
    validFrom: cer ? cer.validFrom : null,
    validTo: cer ? cer.validTo : (ld ? ld.validTo : null),
    ldValidTo: ld ? ld.validTo : null,
    departures,
    sched: { ...(cer ? cer.sched : {}), ...(ld ? ld.sched : {}) }
  };
}

async function renfeCercaniasDepartures() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  let buf;
  try {
    const r = await fetch(RENFE_GTFS, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'GijonAlDia/1.0 (panel local; datos abiertos Renfe)' }
    });
    if (!r.ok) throw new Error('Renfe GTFS HTTP ' + r.status);
    buf = Buffer.from(await r.arrayBuffer());
  } finally { clearTimeout(timer); }

  const entries = zipEntries(buf);
  const calendar = csvRows(entryText(entries['calendar.txt']));
  const calDates = csvRows(entryText(entries['calendar_dates.txt']));
  const routes = new Map(csvRows(entryText(entries['routes.txt'])).map(r => [r.route_id, r]));
  const stops = new Map(csvRows(entryText(entries['stops.txt'])).map(s => [s.stop_id, s.stop_name]));
  const trips = new Map();
  for (const t of csvRows(entryText(entries['trips.txt']))) trips.set(t.trip_id, t);
  const { gijonRows, lastStop, astSched } = await scanStopTimes(entries['stop_times.txt']);

  const validFrom = calendar.reduce((a, c) => (!a || c.start_date < a ? c.start_date : a), '');
  const validTo = calendar.reduce((a, c) => (c.end_date > a ? c.end_date : a), '');
  const fmtDate = s => s ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;

  const now = Date.now();
  const today = madridParts(new Date(now));
  const departures = [];
  for (let offset = 0; offset <= 2; offset++) {
    const base = new Date(Date.UTC(today.y, today.m - 1, today.d + offset));
    const y = base.getUTCFullYear(), m = base.getUTCMonth() + 1, d = base.getUTCDate();
    const ds = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
    const wd = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][base.getUTCDay()];
    const active = new Set(calendar
      .filter(c => c.start_date <= ds && ds <= c.end_date && c[wd] === '1')
      .map(c => c.service_id));
    for (const ex of calDates) {
      if (ex.date !== ds) continue;
      if (ex.exception_type === '1') active.add(ex.service_id);
      else if (ex.exception_type === '2') active.delete(ex.service_id);
    }
    if (!active.size) continue;
    const midnightTs = Date.UTC(y, m - 1, d) - madridOffsetMs(y, m, d);
    for (const row of gijonRows) {
      const trip = trips.get(row.trip);
      if (!trip || !active.has(trip.service_id)) continue;
      const last = lastStop.get(row.trip);
      const destId = last ? last[1] : '';
      if (!destId || destId === GIJON_STOP) continue; // llegada que termina en Gijón
      const depMins = gtfsMins(row.dep);
      if (depMins == null) continue;
      const hh = Math.floor(depMins / 60), mm = depMins % 60;
      const ts = midnightTs + (hh * 60 + mm) * 60e3;
      if (ts < now - 5 * 60e3) continue;
      const route = routes.get(trip.route_id) || {};
      departures.push({
        ts,
        trip: row.trip,
        depMin: hh * 60 + mm,
        time: `${String(hh % 24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        line: route.route_short_name || '',
        color: route.route_color ? '#' + route.route_color : '#38bdf8',
        dest: stops.get(destId) || destId,
        detail: 'Estación de Gijón-Sanz Crespo · horario oficial Renfe'
      });
    }
  }
  departures.sort((a, b) => a.ts - b.ts);
  const dedup = departures.filter((d, i) => i === 0 ||
    d.ts !== departures[i - 1].ts || d.line !== departures[i - 1].line || d.dest !== departures[i - 1].dest);
  if (!validityOk(fmtDate(validFrom), fmtDate(validTo))) throw new Error('Renfe Cercanías GTFS caducado');
  const finalDeps = dedup.slice(0, 80);
  const sched = {};
  for (const d of finalDeps) if (astSched.has(d.trip)) sched[d.trip] = astSched.get(d.trip);
  return {
    auto: true,
    source: 'GTFS oficial de Renfe Cercanías (datos abiertos)',
    checkedAt: now,
    validFrom: fmtDate(validFrom),
    validTo: fmtDate(validTo),
    departures: finalDeps,
    sched
  };
}


// CSV con comillas (el GTFS del CTA entrecomilla nombres)
function csvRowsQuoted(text) {
  const rows = [];
  let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).filter(r => r.length > 1).map(r => {
    const o = {};
    head.forEach((h, i) => { o[h] = (r[i] || '').trim(); });
    return o;
  });
}

/* Límite del concejo de Gijón (INE, cumun 33024; polígono
   simplificado a ~50 m, verificado 27/12/2026 contra todas las
   paradas del GTFS CTA sin discrepancias). Hace falta porque el
   GTFS etiqueta muchas paradas por localidad, no por concejo:
   Veranes, Pinzales, Piñera, Salceo, Riera, Carbaínos y Picún
   (parroquia de L'Abadía Cenero) salían como [VERANES], [PIÑERA]…
   y el «Para en» las cortaba como si ya no fueran Gijón (Eliam:
   «Pero si Veranes es Gijón»). La parada es de Gijón si lleva la
   etiqueta [GIJÓN/XIXÓN] o sus coordenadas caen dentro del
   concejo. */
const GIJON_POLY = '-5.7031,43.5717;-5.7047,43.5716;-5.7058,43.5698;-5.7063,43.5705;-5.7074,43.5691;-5.7099,43.5689;-5.7112,43.5667;-5.7132,43.5656;-5.7139,43.5621;-5.7164,43.5587;-5.7266,43.5497;-5.7284,43.5471;-5.7356,43.5427;-5.7451,43.5408;-5.7428,43.5376;-5.7458,43.5379;-5.7581,43.532;-5.7614,43.5293;-5.7689,43.5251;-5.7747,43.5241;-5.7766,43.5228;-5.7827,43.522;-5.7838,43.5202;-5.7872,43.5205;-5.7924,43.5189;-5.7954,43.5167;-5.8086,43.5127;-5.812,43.509;-5.8151,43.5109;-5.8166,43.5105;-5.8212,43.5041;-5.8203,43.5012;-5.8153,43.4974;-5.8183,43.4911;-5.8111,43.4904;-5.8112,43.4858;-5.8036,43.4852;-5.8038,43.4826;-5.8017,43.4818;-5.8013,43.4801;-5.7977,43.4803;-5.7903,43.4751;-5.7872,43.4761;-5.7877,43.4721;-5.7871,43.4709;-5.7841,43.4681;-5.7837,43.4666;-5.7813,43.4655;-5.7797,43.4633;-5.7731,43.4629;-5.7659,43.4614;-5.7587,43.4559;-5.7567,43.4517;-5.7517,43.4504;-5.7465,43.448;-5.74,43.45;-5.7309,43.4496;-5.7297,43.4507;-5.7296,43.4541;-5.7265,43.4575;-5.721,43.4565;-5.7182,43.4536;-5.7188,43.4529;-5.7177,43.4503;-5.7153,43.451;-5.7134,43.4541;-5.7066,43.4572;-5.6983,43.4655;-5.6864,43.4561;-5.6826,43.4542;-5.6635,43.4562;-5.6605,43.4548;-5.6591,43.4558;-5.6557,43.4557;-5.6505,43.4533;-5.6455,43.4546;-5.6406,43.4502;-5.6333,43.4491;-5.6284,43.4446;-5.623,43.4427;-5.6175,43.4425;-5.6124,43.4435;-5.6048,43.4417;-5.597,43.443;-5.5841,43.4425;-5.585,43.4436;-5.5848,43.4481;-5.5815,43.4512;-5.5832,43.4564;-5.5807,43.4617;-5.5831,43.465;-5.5832,43.4666;-5.586,43.4698;-5.5833,43.4711;-5.5836,43.4729;-5.5866,43.4773;-5.5847,43.4795;-5.585,43.4858;-5.5745,43.4948;-5.5705,43.5027;-5.5659,43.5008;-5.5629,43.5015;-5.5654,43.5042;-5.5652,43.5065;-5.5683,43.5089;-5.5689,43.5127;-5.5728,43.5179;-5.5728,43.519;-5.5751,43.5188;-5.5758,43.5199;-5.5756,43.5218;-5.574,43.5234;-5.5743,43.5258;-5.5752,43.5259;-5.5771,43.5285;-5.5812,43.5291;-5.5816,43.5301;-5.5854,43.5313;-5.5871,43.533;-5.5866,43.5342;-5.5873,43.5353;-5.5826,43.5381;-5.587,43.5403;-5.5879,43.543;-5.5902,43.5446;-5.5896,43.5459;-5.5911,43.5484;-5.5938,43.5489;-5.5958,43.5478;-5.5982,43.5477;-5.6015,43.549;-5.6041,43.5486;-5.6053,43.5495;-5.6062,43.5488;-5.6096,43.5495;-5.613,43.5516;-5.6127,43.5534;-5.6142,43.5535;-5.6149,43.5547;-5.614,43.5561;-5.6174,43.5572;-5.6217,43.5567;-5.6218,43.5527;-5.6288,43.5495;-5.6371,43.5522;-5.6391,43.5513;-5.6379,43.5488;-5.643,43.5481;-5.6434,43.5449;-5.6471,43.5438;-5.6467,43.5418;-5.6443,43.5407;-5.6448,43.5403;-5.6547,43.541;-5.6598,43.5426;-5.6614,43.5437;-5.6616,43.5449;-5.6601,43.5458;-5.6596,43.5477;-5.6608,43.549;-5.6638,43.5497;-5.6701,43.5466;-5.6668,43.5474;-5.6664,43.5468;-5.6674,43.5462;-5.666,43.5467;-5.6643,43.5452;-5.6652,43.5441;-5.6664,43.5459;-5.6654,43.5441;-5.6663,43.5434;-5.6676,43.5456;-5.6681,43.545;-5.6668,43.5432;-5.6678,43.5426;-5.6688,43.5432;-5.6687,43.5455;-5.6687,43.5445;-5.6712,43.545;-5.6688,43.5441;-5.6697,43.5426;-5.6718,43.5422;-5.6754,43.5427;-5.6776,43.5442;-5.6754,43.5452;-5.6771,43.5452;-5.6787,43.5444;-5.6771,43.5435;-5.678,43.5429;-5.6773,43.5417;-5.6792,43.5412;-5.6812,43.5423;-5.6813,43.5436;-5.6812,43.5448;-5.6794,43.5455;-5.6856,43.5443;-5.6877,43.5455;-5.6869,43.5448;-5.6884,43.5436;-5.6912,43.544;-5.6917,43.5434;-5.6952,43.5454;-5.6945,43.5466;-5.6885,43.5522;-5.6862,43.5505;-5.6887,43.5524;-5.6837,43.5573;-5.6864,43.5605;-5.6859,43.56;-5.6867,43.5599;-5.6847,43.5575;-5.6862,43.5561;-5.6879,43.5574;-5.6954,43.5497;-5.6976,43.5526;-5.6964,43.5551;-5.6985,43.5579;-5.6967,43.5575;-5.6957,43.556;-5.6949,43.5563;-5.6927,43.5552;-5.6962,43.5582;-5.6965,43.5577;-5.6986,43.5581;-5.6989,43.5585;-5.6964,43.5596;-5.6992,43.5586;-5.6996,43.559;-5.6959,43.5615;-5.6964,43.5622;-5.6997,43.5609;-5.701,43.563;-5.697,43.5646;-5.6978,43.5655;-5.7002,43.5646;-5.6999,43.566;-5.7013,43.5662;-5.7009,43.5682;-5.6961,43.5668;-5.6916,43.5611;-5.6912,43.5624;-5.6931,43.5651;-5.6844,43.5674;-5.6817,43.5648;-5.685,43.5685;-5.6762,43.571;-5.6895,43.5675;-5.6959,43.5672;-5.7008,43.569;-5.699,43.5719;-5.7011,43.5708;-5.7031,43.5717'.split(';').map(s => s.split(',').map(Number));
function enGijon(st) {
  if (!st) return false;
  if (st.stop_name.startsWith('[GIJ')) return true;
  const x = parseFloat(st.stop_lon), y = parseFloat(st.stop_lat);
  if (isNaN(x) || isNaN(y)) return false;
  let dentro = false;
  for (let i = 0, j = GIJON_POLY.length - 1; i < GIJON_POLY.length; j = i++) {
    const [xi, yi] = GIJON_POLY[i], [xj, yj] = GIJON_POLY[j];
    if (((yi > y) !== (yj > y)) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

async function ctaDepartures() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  let buf;
  try {
    const r = await fetch(CTA_GTFS, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'GijonAlDia/1.0 (panel local; GTFS CTA via Mobility Database)' }
    });
    if (!r.ok) throw new Error('CTA GTFS HTTP ' + r.status);
    buf = Buffer.from(await r.arrayBuffer());
  } finally { clearTimeout(timer); }

  const entries = zipEntries(buf);
  const routes = new Map(csvRowsQuoted(entryText(entries['routes.txt'])).map(r => [r.route_id, r]));
  const stops = new Map(csvRowsQuoted(entryText(entries['stops.txt'])).map(st => [st.stop_id, st]));
  const originName = id => {
    const st = stops.get(id);
    if (!st) return 'Gijón';
    return st.stop_name.replace(/^\[[^\]]*\]\s*/, '').replace(/\s*\[CTA[^\]]*\]\s*$/, '').trim() || 'Gijón';
  };
  const trips = new Map(csvRowsQuoted(entryText(entries['trips.txt'])).map(t => [t.trip_id, t]));
  const calDates = csvRows(entryText(entries['calendar_dates.txt']));
  const servicesByDate = new Map();
  let validFrom = '', validTo = '';
  for (const c of calDates) {
    if (!validFrom || c.date < validFrom) validFrom = c.date;
    if (c.date > validTo) validTo = c.date;
    if (c.exception_type === '1') {
      if (!servicesByDate.has(c.date)) servicesByDate.set(c.date, new Set());
      servicesByDate.get(c.date).add(c.service_id);
    }
  }
  // stop_times del CTA: cabeceras en Gijón (secuencia 1) y la secuencia
  // parada+hora de cada viaje candidato, para detectar los truncados.
  const gijonRows = [];
  const tripSeq = new Map(); // trip_id -> 'parada@hora\nparada@hora...'
  await new Promise((resolve, reject) => {
    const entry = entries['stop_times.txt'];
    let carry = '', header = true;
    const src = entry.method === 8
      ? (() => { const s = zlib.createInflateRaw(); s.end(entry.data); return s; })()
      : (() => { const { Readable } = require('stream'); return Readable.from([entry.data]); })();
    src.setEncoding('utf8');
    src.on('data', chunk => {
      const lines = (carry + chunk).split('\n');
      carry = lines.pop();
      for (const line of lines) {
        if (header) { header = false; continue; }
        if (!line) continue;
        const p = line.split(',');
        if (p.length < 5) continue;
        const tripId = p[0].trim();
        const trip = trips.get(tripId);
        if (!trip || /gij/i.test(trip.trip_headsign || '')) continue;
        const token = p[3].trim() + '@' + p[2].trim();
        tripSeq.set(tripId, tripSeq.has(tripId) ? tripSeq.get(tripId) + '\n' + token : token);
        if ((parseInt(p[4], 10) || 0) === 1) {
          const st = stops.get(p[3].trim());
          if (st && st.stop_name.startsWith('[GIJ')) {
            gijonRows.push({ trip: tripId, dep: p[2].trim(), origin: originName(p[3].trim()) });
          }
        }
      }
    });
    src.on('end', resolve);
    src.on('error', reject);
  });
  // Viajes reales: dentro de cada ruta+servicio+destino, de más largo a
  // más corto; si la secuencia de un viaje es sufijo (o copia exacta) de
  // uno ya aceptado, es el mismo bus truncado y no genera salida.
  const realTrips = new Set();
  const byGroup = new Map();
  for (const row of gijonRows) {
    const trip = trips.get(row.trip);
    const key = trip.route_id + '|' + trip.service_id + '|' + trip.trip_headsign;
    if (!byGroup.has(key)) byGroup.set(key, []);
    byGroup.get(key).push(row.trip);
  }
  for (const ids of byGroup.values()) {
    const unique = [...new Set(ids)].sort((a, b) =>
      (tripSeq.get(b) || '').length - (tripSeq.get(a) || '').length);
    const kept = [];
    for (const id of unique) {
      const seq = tripSeq.get(id) || '';
      if (seq && kept.some(k => k === seq || k.endsWith('\n' + seq))) continue;
      kept.push(seq);
      realTrips.add(id);
    }
  }

  const fmtDate = s => s ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
  const now = Date.now();
  const today = madridParts(new Date(now));
  const departures = [];
  const seenTrips = new Set(); // un viaje GTFS = una salida, nunca dos
  for (let offset = 0; offset <= 2; offset++) {
    const base = new Date(Date.UTC(today.y, today.m - 1, today.d + offset));
    const y = base.getUTCFullYear(), m = base.getUTCMonth() + 1, d = base.getUTCDate();
    const ds = `${y}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
    const active = servicesByDate.get(ds);
    if (!active || !active.size) continue;
    const midnightTs = Date.UTC(y, m - 1, d) - madridOffsetMs(y, m, d);
    for (const row of gijonRows) {
      if (!realTrips.has(row.trip)) continue; // truncado: mismo bus otra vez
      const trip = trips.get(row.trip);
      if (!trip || !active.has(trip.service_id)) continue;
      const tripKey = ds + '|' + row.trip;
      if (seenTrips.has(tripKey)) continue;
      seenTrips.add(tripKey);
      const dest = (trip.trip_headsign || '').trim();
      if (!dest || /gij/i.test(dest)) continue; // llegada que termina en Gijón
      const depMins = gtfsMins(row.dep);
      if (depMins == null) continue;
      const hh = Math.floor(depMins / 60), mm = depMins % 60;
      const ts = midnightTs + (hh * 60 + mm) * 60e3;
      if (ts < now - 5 * 60e3) continue;
      const route = routes.get(trip.route_id) || {};
      const variant = [...(route.route_long_name || '').matchAll(/\[([^\]]+)\]/g)]
        .map(x => x[1].trim()).filter(v => v && !/^gij/i.test(v)).join(' · ');
      /* «Para en» (propuesta de Eliam, 27/12/2026): paradas gijonesas
         del viaje completo con su hora, desde la cabecera hasta salir
         de Gijón (segmento inicial [GIJÓN/XIXÓN] del GTFS; en las
         circulares que vuelven a Gijón no se repite la vuelta), más
         la parada final si está fuera. Solo GTFS, nada inventado. */
      const seqToks = (tripSeq.get(row.trip) || '').split('\n').filter(Boolean)
        .map(tok => { const i = tok.lastIndexOf('@'); return [tok.slice(0, i), tok.slice(i + 1)]; });
      let prevSeqMins = -1, seqOk = seqToks.length >= 2;
      for (const [, depT] of seqToks) {
        const mins = gtfsMins(depT);
        if (mins == null || mins < prevSeqMins || mins > depMins + 8 * 60) { seqOk = false; break; }
        prevSeqMins = mins;
      }
      if (!seqOk) continue;
      const hhmm = t => { const [a, b] = String(t).split(':').map(Number); return isNaN(a) ? '' : `${String(a % 24).padStart(2, '0')}:${String(b || 0).padStart(2, '0')}`; };
      const stopsGijon = [];
      let tagGijon = 0;
      for (const [sid, depT] of seqToks) {
        const st = stops.get(sid);
        if (!enGijon(st)) break;
        if (st.stop_name.startsWith('[GIJ')) tagGijon++;
        stopsGijon.push([originName(sid), hhmm(depT)]);
      }
      let arr = null;
      if (seqToks.length) {
        const [lastId, lastT] = seqToks[seqToks.length - 1];
        const lastSt = stops.get(lastId);
        if (lastSt && !enGijon(lastSt)) {
          const lastName = lastSt.stop_name.replace(/^\[[^\]]*\]\s*/, '').replace(/\s*\[CTA[^\]]*\]\s*$/, '').trim();
          if (lastName) arr = [lastName, hhmm(lastT)];
        }
      }
      /* Etiqueta humana (Eliam, 27/12/2026: «pon directo o con
         paradas como la vida real», y del resto de buses igual):
         Directo / Con paradas según variante y paradas reales del
         viaje, conservando nombres especiales (Búho, HUCA, Circular)
         y el «vía …» cuando aclara (Tazones, Cabueñes, Campus…).
         Autopista/Directo/Express = Directo; Paradas y variantes de
         pueblo/campus = Con paradas; viajes cortos de pocas paradas
         (Mieres, Pola de Siero por autovía minera) = Directo; sin
         variante y una sola parada en Gijón (Luanco, Pajares) =
         Directo. Aeropuerto para en Avilés/Castrillón: Con paradas. */
      const totalStops = seqToks.length;
      let kind;
      if (/búho/i.test(variant)) kind = 'Búho';
      else if (/huca/i.test(variant)) kind = 'HUCA';
      else if (/circular/i.test(variant)) kind = 'Circular';
      else if (/\b(directo|express|autopista)\b/i.test(variant)) kind = 'Directo';
      else if (!variant && tagGijon <= 1) kind = 'Directo';
      else if (totalStops <= 6 && dest !== 'Aeropuerto') kind = 'Directo';
      else kind = 'Con paradas';
      const dropTok = /^(autopista|paradas|directo|express|búho|circular|autovía minera|ezcurdia|universidad laboral|el gobernador|gobernador|la tabla)$/i;
      let descToks = variant.split(' · ').map(s => s.trim()).filter(s =>
        s && !dropTok.test(s) && !/^(GO|OG|AG)\d$/i.test(s) &&
        !(s === 'Plaza Europa' && /plaza europa/i.test(row.origin)));
      descToks = descToks.map(s => s.replace(/^consejerias$/i, 'Consejerías'));
      /* Clasificación por camino (Eliam, 27/12/2026, aprobado con
         «Sii»): el Oviedo GO1 de Ezcurdia no es el Con paradas de la
         estación por Roces/Veranes —él ha usado ese del Corte Inglés
         (Costa Verde) a Veranes— y termina en Consejerías: etiqueta
         «Consejerías». Mismo criterio donde el destino final real es
         otro: Oviedo Campus del Cristo (termina en Facultad de
         Derecho) y Avilés Campus (Universidad Laboral → Pruneda).
         Directo/Con paradas se mantiene donde es la distinción. */
      if (kind === 'Con paradas' && descToks.some(s => /^campus del cristo$/i.test(s))) {
        kind = 'Campus del Cristo';
        descToks = descToks.filter(s => !/^(campus del cristo|consejerías|nueva españa)$/i.test(s));
      } else if (kind === 'Con paradas' && descToks.some(s => /^consejerías$/i.test(s))) {
        kind = 'Consejerías';
        descToks = descToks.filter(s => !/^consejerías$/i.test(s));
      } else if (kind === 'Con paradas' && descToks.some(s => /^campus viesques$/i.test(s))) {
        kind = 'Campus';
        descToks = descToks.filter(s => !/^campus viesques$/i.test(s));
      }
      if (descToks.length > 2) descToks = descToks.slice(0, 2);
      const desc = descToks.join(' · ');
      const detail = kind +
        (desc ? (/^(campus|consejerías|turnos|viernes)/i.test(desc) ? ' · ' + desc : ' · vía ' + desc) : '') +
        ' · desde ' + row.origin;
      departures.push({
        ts,
        time: `${String(hh % 24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
        dest,
        kind,
        detail,
        stops: stopsGijon,
        arr
      });
    }
  }
  departures.sort((a, b) => a.ts - b.ts);
  const dedup = departures.filter((d, i) => i === 0 ||
    d.ts !== departures[i - 1].ts || d.dest !== departures[i - 1].dest || d.detail !== departures[i - 1].detail);
  const sane = saneDepartures(dedup, Date.now(), 20);
  if (!sane.ok || !validityOk(fmtDate(validFrom), fmtDate(validTo))) throw new Error('CTA horario no verificado');
  return {
    auto: true, verified: true,
    source: 'GTFS oficial del CTA vía NAP (MITRAMS), espejo Mobility Database sin clave',
    checkedAt: now,
    validFrom: fmtDate(validFrom),
    validTo: fmtDate(validTo),
    departures: sane.departures.slice(0, 900)
  };
}

/* Caché en memoria con regeneración en segundo plano: descargar y
   recorrer el GTFS de Renfe tarda segundos y nadie debe esperarlo.
   Con caché de menos de 30 min se sirve al instante (las salidas
   pasadas las filtra el cliente) y se regenera por detrás. */
let memCache = null, memCacheAt = 0, memInflight = null;
async function buildPayload() {
  const [renfeR, ctaR] = await Promise.allSettled([renfeDepartures(), ctaDepartures()]);
  if (renfeR.status === 'rejected' && ctaR.status === 'rejected') throw renfeR.reason;
  /* Si una lectura falla, se conserva la última buena (con su
     checkedAt): un fallo transitorio no debe vaciar trenes o
     interurbanos media hora. Las salidas pasadas las filtra el
     cliente y la vigencia se sigue declarando. */
  const prev = memCache || {};
  const retained = (old, minNextDay) => {
    if (!old || !old.checkedAt || Date.now() - old.checkedAt > 6 * 3600e3 ||
        !validityOk(old.validFrom, old.validTo)) return null;
    const sane = saneDepartures(old.departures, Date.now(), minNextDay);
    return sane.ok ? { ...old, departures: sane.departures, stale: true, verified: false } : null;
  };
  const renfe = renfeR.status === 'fulfilled' ? renfeR.value
    : (retained(prev.renfe, 5) ||
      { auto: false, verified: false, error: String(renfeR.reason && renfeR.reason.message || renfeR.reason), departures: [] });
  const cta = ctaR.status === 'fulfilled' ? ctaR.value
    : (retained(prev.cta, 10) ||
      { auto: false, verified: false, error: String(ctaR.reason && (ctaR.reason.message + (ctaR.reason.cause ? ' / ' + (ctaR.reason.cause.code || ctaR.reason.cause.message || ctaR.reason.cause) : '')) || ctaR.reason), departures: [] });
  return {
    generatedAt: Date.now(),
    renfe,
    cta,
    emtusa: {
      auto: false,
      validTo: EMTUSA_VALID_TO,
      note: 'EMTUSA no publica GTFS sin clave: patrón oficial incrustado con vigencia; al caducar, la web avisa en vez de enseñar salidas caducadas.'
    }
  };
}
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const age = Date.now() - memCacheAt;
  if (!memCache || age > 30 * 60000) {
    if (!memInflight) memInflight = buildPayload()
      .then(p => { memCache = p; memCacheAt = Date.now(); return p; })
      .finally(() => { memInflight = null; });
    if (!memCache || age > 6 * 3600e3) {
      try { await memInflight; } catch (e) {
        if (!memCache) {
          res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=3600');
          return res.status(200).json({
            generatedAt: Date.now(),
            renfe: { auto: false, error: String(e.message || e), departures: [] },
            cta: { auto: false, error: String(e.message || e), departures: [] },
            emtusa: { auto: false, validTo: EMTUSA_VALID_TO }
          });
        }
      }
    }
  }
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=1800, stale-while-revalidate=3600');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
  res.status(200).json(memCache);
};
module.exports._saneDepartures = saneDepartures;
module.exports._validityOk = validityOk;
module.exports._gtfsMins = gtfsMins;
