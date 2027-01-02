// Gijón al día — renovación diaria de salidas EMTUSA sin claves.
// EMTUSA no publica GTFS sin clave de registro. BusGijón (web
// independiente, no oficial) publica en cada página de línea los
// «Horarios de las salidas de hoy» por sentido. Este endpoint los lee
// UNA vez al día (caché CDN s-maxage=86400) y devuelve las salidas
// reales de hoy por línea y destino, con fuente y fecha declaradas.
// Si la fuente falla, devuelve auto:false y el cliente conserva el
// último patrón verificado declarando su fecha; nunca se inventan
// salidas. Las Búho no figuran en BusGijón: siguen del patrón.
const LINES = [
  ['1', '1'], ['2', '2'], ['4', '4'], ['6', '6'], ['10', '10'],
  ['12', '12'], ['14', '14'], ['15', '15'], ['16', '16'], ['18', '18'],
  ['20', '20'], ['24', '24'], ['25', '25'], ['34', '34'], ['35', '35'],
  ['36', '36'], ['E71', '71'], ['M1', '61'], ['M2', '62'], ['M3', '63'],
  ['M4', '64']
];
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
function parseLineSchedule(html) {
  const text = htmlToText(html);
  const start = text.search(/Horarios de las salidas de hoy/i);
  if (start < 0) return [];
  let section = text.slice(start);
  const end = section.search(/L[ií]neas relacionadas/i);
  if (end > 0) section = section.slice(0, end);
  const tokens = section.split('\n').map(s => s.trim()).filter(Boolean);
  const out = [];
  let dir = null;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (/^Ida\b/i.test(tok)) { dir = 'ida'; continue; }
    if (/^Vuelta\b/i.test(tok)) { dir = 'vuelta'; continue; }
    const m = tok.match(/^(\d{1,2}):(\d{2})$/);
    if (m && dir) {
      const dest = (tokens[i + 1] || '').trim();
      if (dest && !/^\d{1,2}:\d{2}$/.test(dest) && !/^(Ida|Vuelta)\b/i.test(dest)) {
        const mins = (+m[1]) * 60 + (+m[2]);
        out.push({ mins, time: tok.padStart(5, '0'), dest, dir });
        i++;
      }
    }
  }
  // Sin duplicados exactos, ordenadas por hora.
  const seen = new Set();
  return out.filter(d => {
    const k = d.mins + '|' + d.dest + '|' + d.dir;
    if (seen.has(k)) return false;
    seen.add(k); return true;
  }).sort((a, b) => a.mins - b.mins);
}
async function fetchText(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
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
function sanitySchedule(lines, today) {
  const md = +today.slice(5, 7) * 100 + +today.slice(8, 10);
  const christmasFirst = md === 1225 || md === 101;
  let total = 0, withService = 0, earliest = Infinity, latest = -Infinity, lateCore = 0;
  for (const [line, deps] of Object.entries(lines || {})) {
    const clean = (deps || []).filter(d => Number.isInteger(d.mins) && d.mins >= 0 && d.mins < 1440 &&
      d.dest && d.dest.length <= 80 && (d.dir === 'ida' || d.dir === 'vuelta'));
    if (clean.length !== (deps || []).length) return { ok: false, reason: 'salida absurda en línea ' + line };
    total += clean.length;
    if (clean.length) withService++;
    if (line !== '34' && clean.length) {
      const first = Math.min(...clean.map(d => d.mins));
      earliest = Math.min(earliest, first);
      latest = Math.max(latest, Math.max(...clean.map(d => d.mins)));
      if (!['35', '36', 'E71'].includes(line) && first >= 510) lateCore++;
    }
  }
  if (withService < 12 || total < 200) return { ok: false, reason: 'horario incompleto' };
  // Fin de semana ninguna línea diurna sale antes de las 06:20; si la
  // fuente sirve el horario laborable de ayer (pasó el sábado
  // 2/1/2027 de madrugada: línea 12 a las 05:15), se descarta y
  // manda el patrón de sábado verificado.
  const dow = new Date(today + 'T12:00:00Z').getUTCDay();
  if ((dow === 0 || dow === 6) && earliest < 370) return { ok: false, reason: 'horario laborable en fin de semana' };
  if (!christmasFirst && earliest >= 570) return { ok: false, reason: 'primera salida festiva en día normal' };
  if (!christmasFirst && lateCore >= 6) return { ok: false, reason: 'demasiadas líneas empiezan tarde' };
  if (!christmasFirst && latest < 1200) return { ok: false, reason: 'servicio termina demasiado pronto' };
  return { ok: true, total, withService, earliest, latest };
}
function madridDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const lines = {}, errors = [];
  let total = 0, withService = 0;
  await Promise.all(LINES.map(async ([line, code]) => {
    const url = `https://busgijon.info/linea/${code}/`;
    try {
      const deps = parseLineSchedule(await fetchText(url));
      lines[line] = deps;
      total += deps.length;
      if (deps.length) withService++;
    } catch (e) {
      lines[line] = [];
      errors.push({ line, error: String(e.message || e) });
    }
  }));
  // Válido solo si la mayoría de líneas trae salidas reales; un día
  // festivo la 35/36 y alguna micro pueden venir vacías de verdad.
  // Control de cordura: un día normal ninguna línea empieza a las
  // 09:30 o más tarde; eso solo pasa el 25/12 y el 1/1 (primeras
  // salidas de Navidad/Año Nuevo). Si la fuente sirve el horario
  // festivo en un día normal (pasó el 26/12/2026: BusGijón seguía
  // con el del 25 mientras los buses ya circulaban), se descarta,
  // el cliente usa el patrón verificado y se reintenta en 15 min
  // en vez de congelar el error 24 h en caché.
  const today = madridDate();
  const sanity = sanitySchedule(lines, today);
  const ok = sanity.ok;
  // La caché vence a medianoche de Gijón, no 24 h desde la primera
  // visita: si no, al día siguiente se serviría la fecha de ayer y el
  // cliente la descartaría, cayendo al patrón sin necesidad.
  const [yy, mm2, dd] = today.split('-').map(Number);
  const offsetH = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false })
    .formatToParts(new Date(Date.UTC(yy, mm2 - 1, dd, 12))).find(x => x.type === 'hour').value) - 12;
  const secsToMidnight = Math.max(60, Math.floor((Date.UTC(yy, mm2 - 1, dd + 1) - offsetH * 3600e3 - Date.now()) / 1000));
  res.setHeader('Cache-Control', ok
    ? 'public, s-maxage=' + Math.min(86400, secsToMidnight) + ', stale-while-revalidate=3600'
    : 'public, s-maxage=900, stale-while-revalidate=3600');
  res.status(200).json({
    auto: ok,
    date: today,
    checkedAt: Date.now(),
    source: 'Salidas de hoy leídas una vez al día de BusGijón (web independiente, no oficial de EMTUSA); EMTUSA oficial en emtusa.es',
    sourceUrl: 'https://busgijon.info/lineas/',
    lines: ok ? lines : {}, total, withService, errors, verified: ok, sanity: sanity.reason || null
  });
};
module.exports._parseLineSchedule = parseLineSchedule;
module.exports._LINES = LINES;
module.exports._sanitySchedule = sanitySchedule;
