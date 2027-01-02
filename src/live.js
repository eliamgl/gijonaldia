// Gijón al día · Xixón al día — API en directo (función serverless de Vercel)
// Todas las fuentes se consultan desde el servidor, nunca desde el navegador.
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', 'Accept-Language': 'es-ES,es;q=0.9' };
async function get(url, ms = 9000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { headers: UA, signal: c.signal, redirect: 'follow' }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); }
  finally { clearTimeout(t); }
}
// Fuentes medidas (Somió, Ayuntamiento): un fallo o un timeout suelto no
// puede dejar la web con la copia vieja horas; se reintenta una vez.
async function getRetry(url, ms = 12000) {
  try { return await get(url, ms); }
  catch (e) { return await get(url, ms); }
}
const dec = s => (s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
function parseRSS(xml, fallbackSource) {
  const items = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1];
    const tag = n => { const x = b.match(new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>')); return x ? dec(x[1]) : ''; };
    let title = tag('title'); const link = tag('link'); const date = tag('pubDate') || tag('dc:date');
    const desc = tag('description');
    const cats = [...b.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map(x => dec(x[1])).join(' ');
    let source = tag('source') || fallbackSource;
    // Google News: "Titular - Medio"
    const dash = title.lastIndexOf(' - ');
    if (dash > 20 && !fallbackSource) { source = title.slice(dash + 3); title = title.slice(0, dash); }
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    const ts = Date.parse(date);
    if (title && link && ts) items.push({ title, link, source, ts, desc, cats });
  }
  return items;
}

function parseAtom(xml, fallbackSource) {
  const items = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const b = m[1];
    const tag = n => { const x = b.match(new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>')); return x ? dec(x[1]) : ''; };
    const link = (b.match(/<link[^>]*href="([^"]+)"/) || [])[1] || tag('link');
    const ts = Date.parse(tag('published') || tag('updated'));
    if (tag('title') && link && ts) items.push({ title: tag('title'), link: dec(link), source: fallbackSource, ts, desc: tag('summary'), cats: '' });
  }
  return items;
}
function parseWP(txt, fallbackSource) {
  try {
    const arr = JSON.parse(txt); if (!Array.isArray(arr)) return [];
    return arr.map(post => ({
      title: dec(post.title?.rendered || ''), link: post.link || '', source: fallbackSource,
      ts: Date.parse(post.date_gmt ? post.date_gmt + 'Z' : post.date),
      desc: dec(post.excerpt?.rendered || ''), cats: ''
    })).filter(i => i.title && i.link && i.ts);
  } catch (e) { return []; }
}
function parseAyto(txt) {
  try {
    const arr = JSON.parse(txt); if (!Array.isArray(arr)) return [];
    return arr.map(r => ({
      title: dec(r.titulo || ''), link: r.enlace || '', source: 'Ayuntamiento',
      // Datos abiertos solo dan el día: mediodía local, sin fingir la hora exacta
      ts: Date.parse((r.fecha || '') + 'T11:00:00Z'), // mediodía de Gijón todo el año
      desc: dec(r.descripcion || ''), cats: 'Gijón ' + (r.field_area || '')
    })).filter(i => i.title && i.link && i.ts);
  } catch (e) { return []; }
}
const SITES = [
  ['El Comercio', 'elcomercio.es'], ['La Nueva España', 'lne.es'], ['RTPA', 'rtpa.es'],
  ['miGijón', 'migijon.com'], ['El Folio', 'elfolio.es'], ['Gijón Radio TV', 'gijonradiotv.com'],
  ['Cadena SER', 'cadenaser.com'], ['COPE', 'cope.es'], ['Onda Cero', 'ondacero.es'],
  ['EFE', 'efe.com'], ['Europa Press', 'europapress.es'], ['Real Sporting', 'realsporting.com'],
  ['Ayuntamiento', 'gijon.es'], ['La Voz de Asturias', 'lavozdeasturias.es'], ['Nortes', 'nortes.me'],
  ['WebGijón', 'webgijon.com'], ['La Voz de Gijón', 'lavozdegijon.es'], ['Asturias 24 Horas', 'asturias24horas.es'], ['Asturias Mundial', 'asturiasmundial.com'],
  ['El Mundo', 'elmundo.es'], ['ABC', 'abc.es'], ['RTVE', 'rtve.es'], ['elDiario.es', 'eldiario.es']
];
// Vías directas desde servidor, en orden de preferencia. Google News y Bing
// quedan solo como refuerzo de las fuentes que no entren bien por aquí.
const WP = (host, q = 'Gijón') => `https://${host}/wp-json/wp/v2/posts?per_page=20&search=${encodeURIComponent(q)}&_fields=title,link,date,date_gmt,excerpt`;
const DIRECT = [
  ['El Comercio', 'https://www.elcomercio.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['El Comercio', 'https://www.elcomercio.es/gijon/sitemap-news.xml', 'Sitemap de noticias'],
  ['El Comercio', 'https://www.elcomercio.es/rss/2.0/portada.xml', 'RSS directo'],
  ['El Comercio', 'https://www.elcomercio.es/gijon/rss/2.0/', 'RSS directo'],
  ['La Nueva España', 'https://www.lne.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['La Nueva España', 'https://www.lne.es/gijon/sitemap-news.xml', 'Sitemap de noticias'],
  ['La Nueva España', 'https://www.lne.es/rss/', 'RSS directo'],
  ['La Nueva España', 'https://www.lne.es/gijon/rss/', 'RSS directo'],
  ['RTPA', 'https://www.rtpa.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['RTPA', 'https://www.rtpa.es/feed/', 'RSS directo'],
  ['RTPA', 'https://www.rtpa.es/noticias/rss', 'RSS directo'],
  ['miGijón', 'https://migijon.com/feed/', 'RSS directo'],
  ['miGijón', WP('migijon.com'), 'WordPress directo'],
  ['El Folio', 'https://elfolio.es/feed/', 'RSS directo'],
  ['El Folio', WP('elfolio.es'), 'WordPress directo'],
  ['Gijón Radio TV', 'https://gijonradiotv.com/feed/', 'RSS directo'],
  ['Gijón Radio TV', WP('gijonradiotv.com'), 'WordPress directo'],
  ['Cadena SER', 'https://cadenaser.com/sitemap-news.xml', 'Sitemap de noticias'],
  ['Cadena SER', 'https://cadenaser.com/asturias/sitemap-news.xml', 'Sitemap de noticias'],
  ['Cadena SER', 'https://cadenaser.com/rss/', 'RSS directo'],
  ['COPE', 'https://www.cope.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['COPE', 'https://www.cope.es/api/es/actualidad/rss.xml', 'RSS directo'],
  ['COPE', 'https://www.cope.es/rss', 'RSS directo'],
  ['Onda Cero', 'https://www.ondacero.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['Onda Cero', 'https://www.ondacero.es/rss/', 'RSS directo'],
  ['EFE', 'https://efe.com/feed/', 'RSS directo'],
  ['EFE', 'https://efe.com/sitemap-news.xml', 'Sitemap de noticias'],
  ['Europa Press', 'https://www.europapress.es/asturias/rss/rss.aspx', 'RSS directo'],
  ['Europa Press', 'https://www.europapress.es/rss/rss.aspx', 'RSS directo'],
  ['Europa Press', 'https://www.europapress.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['Real Sporting', 'https://www.realsporting.com/sitemap.xml', 'Sitemap directo'],
  ['Real Sporting', 'https://www.realsporting.com/sitemap-news.xml', 'Sitemap de noticias'],
  ['Ayuntamiento', 'https://opendata.gijon.es/descargar.php?id=977&tipo=JSON', 'Datos abiertos'],
  ['La Voz de Asturias', 'https://www.lavozdeasturias.es/feed/', 'RSS directo'],
  ['La Voz de Asturias', WP('www.lavozdeasturias.es'), 'WordPress directo'],
  ['Nortes', 'https://nortes.me/feed/', 'RSS directo'],
  ['Nortes', WP('nortes.me'), 'WordPress directo'],
  ['WebGijón', 'https://webgijon.com/feed/', 'RSS directo'],
  ['WebGijón', WP('webgijon.com'), 'WordPress directo'],
  ['La Voz de Gijón', 'https://lavozdegijon.es/feed/', 'RSS directo'],
  ['La Voz de Gijón', WP('lavozdegijon.es'), 'WordPress directo'],
  ['Asturias 24 Horas', 'https://asturias24horas.es/feed/', 'RSS directo'],
  ['Asturias 24 Horas', WP('asturias24horas.es'), 'WordPress directo'],
  ['Asturias Mundial', 'https://asturiasmundial.com/feed/', 'RSS directo'],
  ['Asturias Mundial', WP('asturiasmundial.com'), 'WordPress directo'],
  ['El Mundo', 'https://e00-elmundo.uecdn.es/elmundo/rss/portada.xml', 'RSS directo'],
  ['El Mundo', 'https://www.elmundo.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['ABC', 'https://www.abc.es/rss/2.0/portada/', 'RSS directo'],
  ['ABC', 'https://www.abc.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['RTVE', 'https://www.rtve.es/sitemap-news.xml', 'Sitemap de noticias'],
  ['RTVE', 'https://api2.rtve.es/api/noticias.json?size=30', 'API directa'],
  ['elDiario.es', 'https://www.eldiario.es/asturias/rss/', 'RSS directo'],
  ['elDiario.es', 'https://www.eldiario.es/rss/', 'RSS directo']
];
function parseSitemap(xml, fallbackSource) {
  const items = [];
  for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const b = m[1];
    const loc = dec((b.match(/<loc>([\s\S]*?)<\/loc>/) || [])[1] || '');
    let title = dec((b.match(/<news:title>([\s\S]*?)<\/news:title>/) || [])[1] || '');
    if (!title && /\/noticias\//.test(loc)) {
      const slug = decodeURIComponent(loc.split('/').filter(Boolean).pop() || '').replace(/[-_]+/g, ' ').trim();
      if (slug.length > 18) title = slug.charAt(0).toUpperCase() + slug.slice(1);
    }
    const date = dec((b.match(/<news:publication_date>([\s\S]*?)<\/news:publication_date>/) || [])[1]
      || (b.match(/<lastmod>([\s\S]*?)<\/lastmod>/) || [])[1] || '');
    const ts = Date.parse(date);
    if (title && loc && ts) items.push({ title, link: loc, source: fallbackSource, ts, desc: '', cats: '' });
  }
  return items;
}
// Filtro de relevancia local estricto: solo Gijón/Xixón o lo que le afecta directamente.
// Un medio asturiano no basta: fuera sucesos de otros sitios y política nacional sin vínculo gijonés.
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, ' ');
const has = (text, re) => re.test(' ' + norm(text) + ' ');
// Entidades inequívocamente gijonesas (barrios, lugares, instituciones, eventos)
const CORE = /\b(gijon|xixon|gijones(a|es|as)?|xixones(a|es|as)?|el musel|musel|puerto de gijon|cimavilla|cerro de santa catalina|elogio del horizonte|el molinon|molinon|emtusa|emulsa|divertia|fidma|semana negra|ficx|brilla gijon|tsunami xixon|gijon sound|universidad laboral|laboral ciudad de la cultura|jardin botanico atlantico|acuario de gijon|talasoponiente|playa de poniente|playa del arbeyal|el arbeyal|rinconin|campa torres|escuela de mareo|concejo de gijon|ayuntamiento de gijon|conseyu de la moceda)\b/;
const BARRIOS = /\b(ceares|viesques|contruces|nuevo gijon|montevil|tremanes|el natahoyo|natahoyo|verina|somio|cabuenes|porceyo|cenero|serin|valdornon|caldones|ruedes|leorio|santurio|bernueces|pinzales|poago)\b/;
// Nombres ambiguos: barrios/lugares de Gijón que también existen fuera.
// Moreda (Aller), Pumarín (Oviedo), L'Arena (Soto del Barco), El Llano
// (Carreño/Corvera/Mieres/Oviedo), El Coto (Somiedo), Llavandera
// (Siero/Morcín/Corvera/Villaviciosa), Peñarrubia (Cantabria) y genéricos
// (La Calzada, La Pedrera, puerto deportivo).
// Solo valen con contexto gijonés explícito y sin otro lugar en título/descripción.
const AMBIGUOUS = /\b(moreda|pumarin|l arena|la arena|el llano|el coto|la calzada|lavandera|llavandera|la pedrera|penarrubia|puerto deportivo)\b/;
const SAN_LORENZO = /\b(playa|paseo|muro|bahia|rompeolas|espigon) de san lorenzo\b|\bsan lorenzo\b[^.]{0,40}\b(gijon|oleaje|marea|temporal|playa)\b/;
const SPORTING = /\b(real sporting|sporting de gijon|sporting atletico|sporting b|sporting juvenil|juvenil a del sporting)\b|\bsporting\b(?![^.]{0,25}\b(cp|lisboa|portugal|club de portugal)\b)/;
const COAST_ALERT = /\blitoral asturiano\b[^.]{0,80}\b(fenomenos costeros|temporal|oleaje|alerta|aviso|mar combinada)\b|\b(fenomenos costeros|temporal|oleaje|alerta|aviso)\b[^.]{0,80}\blitoral asturiano\b/;
// Otros lugares: si el titular es de allí y no nombra Gijón, fuera aunque la descripción lo roce
const ELSEWHERE = /\b(malaga|burela|madrid|barcelona|valencia|sevilla|bilbao|santander|oviedo|aviles|langreo|mieres|siero|llanes|ribadesella|luanco|candas|carreno|corvera|villaviciosa|colunga|navia|luarca|tapia de casariego|vegadeo|grandas|cangas|pola de siero|noreña|norena|lugones|el entrego|la felguera|turon|figaredo|pola de lena|lena|aller|moreda de aller|cabanaquinta|collanzo|oyanco|pinon|conforcos|tineo|arriondas|infiesto|pola de laviana|laviana|san martin del rey aurelio|llanera|posada de llanera|lugo de llanera|gozon|nava|cabranes|parres|ponga|sobrescobio|bimenes|pilona|amieva|cabrales|caravia|ribadedeva|penamellera|coana|el franco|boal|illano|pesoz|ibias|degana|villayon|las regueras|proaza|santo adriano|yernes|tameza|illas|candamo|san tirso de abres|villanueva de oscos|santa eulalia de oscos|sariego|ribera de arriba|cangas del narcea|pravia|belmonte|somiedo|teverga|quiros|riosa|morcin|soto del barco|sotu l barcu|grado|grau|muros de nalon|cudillero|castropol|taramundi|san martin de oscos|galicia|coruna|vigo|pontevedra|leon|burgos|valladolid|zaragoza|alicante|murcia|granada|cadiz|huelva|almeria|jaen|cordoba|toledo|cuenca|guadalajara|segovia|soria|teruel|huesca|lerida|girona|tarragona|castellon|albacete|ciudad real|badajoz|caceres|salamanca|zamora|palencia|avila|logrono|pamplona|vitoria|san sebastian|donostia|euskadi|pais vasco|cantabria|cataluna|catalunya|andalucia|extremadura|castilla y leon|castilla la mancha|comunidad valenciana|baleares|canarias|aragon|la rioja|navarra|murcia)\b/;
// Medios inherentemente gijoneses: pasan salvo que el titular sea claramente de otro sitio o nacional
const LOCAL_SOURCES = new Set(['ayuntamiento', 'real sporting']);
// Fuera páginas de retransmisión y SEO de plataformas: no son noticias, aunque
// mencionen al Sporting («Watch Real Sporting - CD Leganés Live Stream Online | DAZN ES»).
// Se mantienen crónicas y previas periodísticas de medios.
const STREAM_SOURCES = /\b(dazn|espn|movistar( plus)?|prime video|amazon prime|laliga ?tv|gol (play|mundial)|bein ?sports?|eurosport|discovery ?\+|hbo max|max\.com|netflix|apple tv|paramount|skysports?|sky sports|tnt sports|flashscore|sofascore|onefootball|fotmob|livescore|resultados futbol|futbolenlatv|donde ver|ver futbol)\b/;
const STREAM_DOMAINS = /(^|\.)(dazn\.com|espn\.(com|es|deportes)|movistarplus\.es|primevideo\.com|amazon\.(es|com)|laligatv\.com|golplay\.es|beinsports\.com|eurosport\.(es|com)|max\.com|netflix\.com|tv\.apple\.com|skysports\.com|tntsports\.co\.uk|flashscore\.(es|com)|sofascore\.com|onefootball\.com|fotmob\.com|livescore\.com|resultados-futbol\.com|futbolenlatv\.com)$/;
const STREAM_TITLE = /\b(watch|live stream(ing)?|stream(ing)? online|live score|live scores|live blog score|match centre|match center|play by play|starting lineups?|line ?ups?|head to head|h2h|odds|betting|prediction(s)?|preview and prediction)\b|\bvs\.?\b[^.]{0,60}\blive\b|\blive\b[^.]{0,40}\b(stream|score|online)\b|\b(ver|mirar) (el )?(partido|encuentro) en (directo|vivo|streaming|online)\b|\b(donde|dónde) ver\b|\ba que hora (es|juega|empieza)\b|\bhorario(s)? (y|de) (tv|television|canal)\b|\bcanal(es)? (de tv|para ver)\b|\bpartido en directo online\b|\ben directo online\b|\bstreaming (en directo|online|gratis)\b|\bgratis (en directo|online)\b|\bminuto a minuto\b|\bsigue el partido\b|\bhorario\b[^.]{0,40}\balineaciones\b|\balineaciones\b[^.]{0,40}\b(minuto|horario)\b|\ben directo\s*\|/;
const STREAM_PATH = /\/(watch|live-stream|live_score|livescore|streaming|ver-en-directo|partido-en-directo|donde-ver|horario-tv|match-centre|match-center|scoreboard)(\/|-|_|$)/;
function isStreamSEO(it) {
  const title = norm(it.title), source = norm(it.source);
  let host = '', path = '';
  try { const u = new URL(it.link); host = u.hostname.toLowerCase(); path = u.pathname.toLowerCase(); } catch (e) {}
  if (STREAM_DOMAINS.test(host)) return true;
  if (STREAM_SOURCES.test(' ' + source + ' ')) return true;
  if (STREAM_PATH.test(path)) return true;
  if (STREAM_TITLE.test(' ' + title + ' ')) return true;
  return false;
}
function isLocal(it) {
  // Apellido Sánchez-Gijón no es la ciudad: fuera antes de filtrar
  const sinApellido = s => (s || '').replace(/s[áa]nchez[\s\-–—]+gij[óo]n/gi, 'Sánchez');
  const title = sinApellido(it.title), desc = sinApellido(it.desc), cats = sinApellido(it.cats);
  let path = '';
  try { path = decodeURIComponent(new URL(it.link).pathname); } catch (e) { path = it.link || ''; }
  path = sinApellido(path);
  const elsewhere = has(title, ELSEWHERE);
  const elsewhereContext = elsewhere || has(desc, ELSEWHERE) || has(path.replace(/[-_/]/g, ' '), ELSEWHERE) || has(cats, ELSEWHERE);
  const explicitTitle = has(title, CORE) || has(title, SAN_LORENZO) || has(title, SPORTING) || has(title, COAST_ALERT);
  if (explicitTitle) return true;
  // Barrio gijonés en el titular: vale solo si ni título ni descripción sitúan
  // la historia en otro concejo (Moreda de Aller se colaba por el barrio Moreda)
  const gijonContext = has(desc, CORE) || has(path.replace(/[-_/]/g, ' '), /\b(gijon|xixon)\b/) || has(cats, /\b(gijon|xixon)\b/);
  if (has(title, BARRIOS) && (!elsewhereContext || gijonContext)) return true;
  // Nombre ambiguo (Moreda, Pumarín…): exige contexto gijonés explícito fuera del titular
  if (has(title, AMBIGUOUS) && gijonContext && !elsewhereContext) return true;
  // Sección Gijón del medio (ruta o categoría), si la historia no es de otro sitio
  const section = has(path.replace(/[-_/]/g, ' '), /\b(gijon|xixon)\b/) || has(cats, /\b(gijon|xixon)\b/);
  if (section && !elsewhere) return true;
  // Titular general de España / política nacional sin Gijón en el titular: fuera
  if (has(title, /\b(espana|nacional|congreso de los diputados|gobierno central|la moncloa|senado)\b/)) return false;
  // Descripción con entidad gijonesa: vale solo si nada sitúa la historia en otro lugar
  const descStrong = has(desc, CORE) || has(desc, BARRIOS) || has(desc, SAN_LORENZO) || has(desc, COAST_ALERT);
  if (descStrong && (!elsewhereContext || has(desc, CORE))) return true;
  // Medio inherentemente gijonés sin titular de otro sitio: su ámbito es Gijón
  if (LOCAL_SOURCES.has(norm(it.source).trim()) && !elsewhere) return true;
  return false;
}
// Atribución clara: si el enlace es directo (o Bing lo envuelve), manda el dominio
// real, no la etiqueta que traiga el agregador (pasaba «CD Leganés» para El Comercio).
const HOST_SOURCE = {
  'elcomercio.es': 'El Comercio', 'lne.es': 'La Nueva España', 'rtpa.es': 'RTPA',
  'migijon.com': 'miGijón', 'elfolio.es': 'El Folio', 'gijonradiotv.com': 'Gijón Radio TV',
  'cadenaser.com': 'Cadena SER', 'cope.es': 'COPE', 'ondacero.es': 'Onda Cero',
  'efe.com': 'EFE', 'europapress.es': 'Europa Press', 'realsporting.com': 'Real Sporting',
  'gijon.es': 'Ayuntamiento', 'lavozdeasturias.es': 'La Voz de Asturias', 'nortes.me': 'Nortes',
  'webgijon.com': 'WebGijón', 'lavozdegijon.es': 'La Voz de Gijón',
  'asturias24horas.es': 'Asturias 24 Horas', 'asturiasmundial.com': 'Asturias Mundial',
  'elmundo.es': 'El Mundo', 'abc.es': 'ABC', 'rtve.es': 'RTVE', 'eldiario.es': 'elDiario.es'
};
const SOURCE_ALIAS = {
  'elfolio.es': 'El Folio', 'rtve stories': 'RTVE', 'rtve.es': 'RTVE',
  'efe - agencia de noticias': 'EFE', 'agencia efe': 'EFE',
  'sede electronica - ayuntamiento de gijon': 'Ayuntamiento',
  'ayuntamiento de gijon': 'Ayuntamiento', 'drupal.gijon.es': 'Ayuntamiento',
  'www.drupal.gijon.es': 'Ayuntamiento', 'gijon.es': 'Ayuntamiento'
};
function canonicalSource(it) {
  let host = '';
  try {
    const u = new URL(it.link);
    host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host.endsWith('bing.com')) {
      const inner = u.searchParams.get('url');
      if (inner) host = new URL(inner).hostname.toLowerCase().replace(/^www\./, '');
    }
  } catch (e) {}
  for (const [domain, name] of Object.entries(HOST_SOURCE))
    if (host === domain || host.endsWith('.' + domain)) return name;
  const alias = SOURCE_ALIAS[norm(it.source).trim()];
  if (alias) return alias;
  if (/drupal\.gijon\.es|gijon\.es/.test(norm(it.source))) return 'Ayuntamiento';
  return it.source || host || 'Medio local';
}
const VIA_RANK = v => /Google|Bing/.test(v || '') ? 1 : 0;
// Titular de resultado/crónica manda sobre el «en directo» del mismo partido:
// El Comercio actualiza el titular de su directo al acabar («El Sporting
// cierra el año con una trabajada victoria…») pero el RSS conserva la fecha
// de apertura (18:06) y el sitemap da el título viejo con lastmod nuevo.
// Sin fusionar por enlace, el resultado quedaba enterrado y fechado viejo.
const RESULT_TITLE = /\b(victoria|gana|gano|pierde|perdio|empata|empato|resultado|cronica|goles|gol de|remontada|derrota|triunfo|sentencia|condenad|fallece|muere|detenid|rescatad|evacuad|desalojad)\b|\b\d+\s*-\s*\d+\b/;
function titleQuality(t) {
  let q = Math.min((t || '').length, 110);
  if (RESULT_TITLE.test(norm(t))) q += 60;
  if (/^\s*(en directo|directo)\b/i.test(t || '')) q -= 70;
  if (/^\s*previa\b/i.test(t || '')) q -= 30;
  return q;
}
function mergeSameLink(items) {
  const byLink = new Map();
  for (const i of items) {
    const k = (i.link || '').split(/[?#]/)[0].toLowerCase();
    const prev = byLink.get(k);
    if (!prev) { byLink.set(k, i); continue; }
    const keep = titleQuality(i.title) > titleQuality(prev.title) ? i : prev;
    const other = keep === i ? prev : i;
    keep.ts = Math.max(i.ts, prev.ts); // la actualización más reciente manda en hora
    if (VIA_RANK(other.via) < VIA_RANK(keep.via)) keep.via = other.via;
    if (!keep.desc && other.desc) keep.desc = other.desc;
    byLink.set(k, keep);
  }
  return [...byLink.values()];
}
// Páginas genéricas de sección/etiqueta/sede que el agregador resuelve como
// si fueran el artículo (ABC «página-186», El Mundo /andalucia/cadiz.html,
// sede electrónica doEvent): no son la noticia, fuera.
function isGenericPage(it) {
  let host = '', path = '';
  try { const u = new URL(it.link); host = u.hostname.toLowerCase(); path = u.pathname.toLowerCase(); } catch (e) { return false; }
  if (/\/pagina-\d+(\.html)?$/.test(path)) return true;
  if (/\/(tag|category|categoria|author|autor)\//.test(path)) return true;
  if (/\/page\/\d+\/?$/.test(path)) return true;
  if (/archivos - pagina \d+/.test(norm(it.title))) return true;
  if (/\/doevent$/.test(path)) return true;
  if (/\/listados\//.test(path)) return true;
  const segs = path.split('/').filter(Boolean);
  if (host.endsWith('elmundo.es') && segs.length <= 2) return true;
  if (/^(detalle de|datos del|sede electronica)\b/.test(norm(it.title))) return true;
  if (/ultimas noticias.*pagina \d+/.test(norm(it.title))) return true;
  return false;
}
function cleanItems(all) {
  const now = Date.now(); const seen = new Set();
  all.forEach(i => { i.source = canonicalSource(i); });
  return mergeSameLink(all).filter(i => i.title && i.title.length <= 300 && i.ts <= now + 15 * 60000 && i.ts > now - 4 * 86400e3 &&
      /^https?:\/\//i.test(i.link || ''))
    .filter(i => !isStreamSEO(i))
    .filter(i => !isGenericPage(i))
    .filter(isLocal)
    // Al duplicar el mismo titular, manda la vía directa sobre Google/Bing
    .sort((a, b) => VIA_RANK(a.via) - VIA_RANK(b.via) || b.ts - a.ts)
    .filter(i => { const k = norm(i.title).replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').slice(0, 90); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => b.ts - a.ts)
    .map(({ desc, cats, ...rest }) => rest);
}

/* Nunca exponer enlaces de Google News/Bing al usuario: se resuelve la
   URL real del medio en servidor; si no se puede, el titular se descarta.
   Google News: la página del artículo trae firma (data-n-a-sg) y marca
   (data-n-a-ts); con ellas, batchexecute devuelve la URL del medio. */
const resolvedLinks = new Map();
async function resolveAggregatorLink(link) {
  if (resolvedLinks.has(link)) return resolvedLinks.get(link);
  let out = null;
  try {
    const u = new URL(link);
    if (u.hostname.endsWith('bing.com')) {
      const inner = u.searchParams.get('url');
      if (inner && !/bing\.com|google\.com/.test(new URL(inner).hostname)) out = inner;
    } else if (u.hostname === 'news.google.com') {
      const aid = (u.pathname.split('/articles/')[1] || '').split('/')[0];
      if (aid) {
        const page = await get(link, 6000);
        const sg = (page.match(/data-n-a-sg="([^"]+)"/) || [])[1];
        const ts = (page.match(/data-n-a-ts="([^"]+)"/) || [])[1];
        if (sg && ts) {
          const inner = JSON.stringify(['garturlreq',
            [['X', 'X', ['X', 'X'], null, null, 1, 1, 'ES:es', null, 1, null, null, null, null, null, 0, 1],
             'X', 'X', 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], aid, +ts, sg]);
          const body = new URLSearchParams({ 'f.req': JSON.stringify([[['Fbv4je', inner, null, 'generic']]]) });
          const c = new AbortController(); const t = setTimeout(() => c.abort(), 6000);
          try {
            const r = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute',
              { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
                body, signal: c.signal });
            const txt = await r.text();
            const urls = [...txt.matchAll(/https?:\\?\/\\?\/[^"\\\s]+/g)]
              .map(m => m[0].replace(/\\\//g, '/'))
              .filter(x => !/google\.com|gstatic\.com|googleusercontent\.com/.test(x));
            if (urls.length) out = urls[0];
          } finally { clearTimeout(t); }
        }
      }
    } else out = link;
  } catch (e) { out = null; }
  if (resolvedLinks.size > 500) resolvedLinks.clear();
  resolvedLinks.set(link, out);
  return out;
}
async function resolveLinks(items) {
  const settled = await Promise.all(items.map(async i => {
    if (!/news\.google\.com|bing\.com/.test(i.link)) return i;
    const real = await resolveAggregatorLink(i.link);
    return real ? { ...i, link: real } : null; /* sin URL real: fuera */
  }));
  // Tras resolver, la URL real puede ser una página genérica: también fuera
  return settled.filter(Boolean).filter(i => !isGenericPage(i));
}

/* Última vía directa buena por medio: si en una ronda la directa falla
   (timeout intermitente), se reutiliza la de hace minutos en vez de caer
   a Google con otros titulares y otro orden. Alternar directa/Google
   entre rondas e instancias hacía saltar ticker y lista cada 15 s. */
const lastDirect = new Map();
async function news() {
  const diag = {}; const all = [];
  for (const [name] of SITES) diag[name] = { ok: false, via: 'Sin respuesta', latest: null, count: 0, vias: {} };
  // 1) Vías directas primero, todas en paralelo
  await Promise.allSettled(DIRECT.map(([name, url, via]) => get(url, 8000).then(txt => {
    let it = [];
    if (url.includes('opendata.gijon.es')) it = parseAyto(txt);
    else if (url.includes('wp-json') || url.includes('api2.rtve.es')) it = parseWP(txt, name);
    else if (txt.includes('<urlset')) it = parseSitemap(txt, name);
    else if (txt.includes('<feed')) it = parseAtom(txt, name);
    else it = parseRSS(txt, name);
    it = it.slice(0, 60); it.forEach(i => i.via = via); all.push(...it);
    if (it.length) diag[name].directOk = true;
  }).catch(() => {})));
  // Conservar la última directa buena (15 min) donde esta ronda falló
  for (const [name] of SITES) {
    const mine = all.filter(i => i.source === name);
    if (mine.length) lastDirect.set(name, { at: Date.now(), items: JSON.parse(JSON.stringify(mine)) });
    else {
      const cached = lastDirect.get(name);
      if (cached && Date.now() - cached.at < 15 * 60000) {
        all.push(...JSON.parse(JSON.stringify(cached.items)));
        diag[name].directOk = true;
      }
    }
  }
  // 2) Google/Bing solo como refuerzo donde la vía directa entra floja:
  //    menos de 3 titulares de Gijón o el más reciente de hace más de 6 h
  const directItems = cleanItems([...all]);
  const weak = SITES.filter(([name]) => {
    const mine = directItems.filter(i => i.source === name);
    return mine.length < 3 || (Date.now() - Math.max(...mine.map(i => i.ts))) > 6 * 3600e3;
  });
  const jobs = [];
  for (const [name, domain] of weak) {
    const q = encodeURIComponent(`site:${domain} (Gijón OR Xixón OR Sporting) when:1d`);
    jobs.push(get(`https://news.google.com/rss/search?q=${q}&hl=es&gl=ES&ceid=ES:es`, 6000)
      .then(xml => { const it = parseRSS(xml, name).slice(0, 40); it.forEach(i => i.via = 'Google News'); all.push(...it);
        if (it.length) diag[name].googleOk = true; })
      .catch(e => { diag[name].error = String(e.message || e); }));
  }
  // Tema general solo si en conjunto entra poco por vías directas
  if (directItems.length < 25) {
    jobs.push(get('https://news.google.com/rss/search?q=' + encodeURIComponent('Gijón OR Xixón when:1d') + '&hl=es&gl=ES&ceid=ES:es', 6000)
      .then(xml => { const it = parseRSS(xml, null).slice(0, 60); it.forEach(i => i.via = 'Google News tema'); all.push(...it); }).catch(() => {}));
    jobs.push(get('https://www.bing.com/news/search?q=' + encodeURIComponent('Gijón') + '&format=rss', 6000)
      .then(xml => { const it = parseRSS(xml, null).slice(0, 30); it.forEach(i => i.via = 'Bing News'); all.push(...it); }).catch(() => {}));
  }
  await Promise.allSettled(jobs);
  const items = await resolveLinks(cleanItems(all));
  // Diagnóstico honesto tras el filtro local: vía real de cada medio
  for (const name of Object.keys(diag)) {
    const mine = items.filter(i => i.source === name);
    diag[name].count = mine.length;
    diag[name].latest = mine.length ? Math.max(...mine.map(i => i.ts)) : null;
    const vias = {};
    mine.forEach(i => { vias[i.via] = (vias[i.via] || 0) + 1; });
    diag[name].vias = vias;
    const directVias = Object.keys(vias).filter(v => !/Google|Bing/.test(v));
    const aggVias = Object.keys(vias).filter(v => /Google|Bing/.test(v));
    diag[name].ok = mine.length > 0 || !!diag[name].directOk || !!diag[name].googleOk;
    diag[name].via = directVias.length && aggVias.length ? directVias.join(' + ') + ' · refuerzo ' + aggVias.join('/')
      : directVias.length ? directVias.join(' + ')
      : aggVias.length ? aggVias.join('/') + ' (sin vía directa)'
      : diag[name].directOk ? 'Vía directa, sin titulares de Gijón ahora'
      : diag[name].googleOk ? 'Google News, sin titulares de Gijón ahora' : 'Sin respuesta';
    delete diag[name].directOk; delete diag[name].googleOk;
  }
  return { items, diag };
}
// Agrupación por historia: similitud de palabras significativas
const STOP = new Set('de la el en y a los las un una del al con por para que se su es lo como más tras ante sobre entre hasta desde gijon xixon asturias gijones gijonesa navidad nochebuena nochevieja reyes semana dia hoy ano fiesta'.split(' '));
const tokens = t => new Set(t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w)).map(w => w.length > 5 && w.endsWith('es') ? w.slice(0,-2) : w.length > 4 && w.endsWith('s') ? w.slice(0,-1) : w));
function group(items) {
  // Agrupar solo con solape fuerte contra UN titular concreto de la
  // historia, nunca contra la unión de palabras de todos (eso encadenaba
  // historias distintas: «Cuento de Navidad» acabó con un detenido por
  // cuchillo solo por compartir «Navidad», 28/12/2026). Palabras de
  // temporada (navidad, nochevieja…) son genéricas y no cuentan.
  // Falso grupo es peor que dos tarjetas de la misma historia.
  // Además hacen falta ≥2 palabras que discriminen la historia: club,
  // rival, estadio y «entradas/partido» son el contexto del partido, no
  // la historia. El sorteo de dos entradas Sporting–Barcelona y la
  // venta a simpatizantes para ese partido compartían solo Sporting +
  // entradas + Barcelona y se agruparon siendo historias distintas
  // (captura de Eliam, 29/12/2026).
  const WEAK = new Set('sporting real barcelona barca oviedo aviles madrid molinon entrada partido copa futbol liga equipo'.split(' '));
  const normTitle = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const stories = [];
  for (const it of items) {
    const tk = tokens(it.title); let best = null, bestScore = 0;
    for (const s of stories) {
      for (let oi = 0; oi < s.tks.length; oi++) {
        const other = s.tks[oi];
        if (Math.abs(it.ts - s.items[oi].ts) > 48 * 3600e3) continue;
        let inter = 0, strong = 0;
        tk.forEach(w => { if (other.has(w)) { inter++; if (!WEAK.has(w)) strong++; } });
        const score = inter / Math.max(1, Math.min(tk.size, other.size));
        const same = normTitle(it.title) === normTitle(s.items[oi].title)
          || (strong >= 2 && ((inter >= 3 && score >= 0.35) || (inter >= 2 && score >= 0.7)));
        if (same && score > bestScore) { bestScore = score; best = s; }
      }
    }
    if (best) { best.items.push(it); best.tks.push(tk); }
    else stories.push({ tks: [tk], items: [it] });
  }
  const now = Date.now();
  // Titular principal: recencia primero y titular informativo después. Antes
  // mandaba la longitud, y los titulares largos de un mismo medio ganaban
  // siempre la portada aunque fueran viejos dentro de la historia.
  const CORE_SOURCES = new Set(['El Comercio', 'La Nueva España', 'miGijón', 'La Voz de Asturias',
    'RTPA', 'Cadena SER', 'COPE', 'Onda Cero', 'Real Sporting', 'Ayuntamiento', 'El Folio',
    'Gijón Radio TV', 'Nortes', 'La Voz de Gijón', 'EFE', 'Europa Press']);
  const leadScore = it => {
    const ageH = Math.max(0, (now - it.ts) / 3600e3);
    let score = titleQuality(it.title);
    score += ageH < 2 ? 80 : ageH < 6 ? 45 : ageH < 12 ? 20 : ageH < 24 ? 0 : -70;
    score -= Math.min(ageH, 48) * 2;
    if (CORE_SOURCES.has(it.source)) score += 18;
    return score;
  };
  const mapped = stories.map(s => {
    const its = s.items.sort((a, b) => b.ts - a.ts);
    const lead = [...its].sort((a, b) => leadScore(b) - leadScore(a) || b.ts - a.ts)[0];
    const sources = [...new Set(its.map(i => i.source))];
    return { lead, latest: its[0], items: its, sources, updated: its[0].ts };
  }).sort((a, b) => b.updated - a.updated).slice(0, 28);
  // Diversidad real sin perder actualidad: la historia más reciente abre
  // siempre; después, repetir medio principal penaliza como si la historia
  // fuera más vieja, para que portada, rotación y tarjetas mezclen medios.
  // Una última hora de verdad (<30 min) penaliza poco y se queda arriba.
  const selected = [], leadCount = {}, latestCount = {};
  while (mapped.length && selected.length < 24) {
    let bestIdx = 0, bestCost = Infinity;
    mapped.forEach((s, idx) => {
      if (!selected.length) { if (idx === 0) { bestIdx = 0; bestCost = -Infinity; } return; }
      const ageMin = Math.max(0, (now - s.updated) / 60e3);
      const repeats = leadCount[s.lead.source] || 0;
      const penalty = repeats === 0 ? 0 : (ageMin < 30 ? 35 : 110) * repeats + (repeats > 1 ? 160 * (repeats - 1) : 0);
      const cost = ageMin + penalty + 30 * (latestCount[s.latest.source] || 0);
      if (cost < bestCost) { bestCost = cost; bestIdx = idx; }
    });
    const [pick] = mapped.splice(bestIdx, 1);
    selected.push(pick);
    leadCount[pick.lead.source] = (leadCount[pick.lead.source] || 0) + 1;
    latestCount[pick.latest.source] = (latestCount[pick.latest.source] || 0) + 1;
  }
  return selected;
}
const inRange = (v, lo, hi) => v == null || (isFinite(v) && v >= lo && v <= hi);
const cleanRange = (v, lo, hi) => inRange(v, lo, hi) ? v : null;
function modelTs(o, time) {
  if (!time) return null;
  const ts = Date.parse(time + (time.length === 16 ? ':00Z' : 'Z')) - (o.utc_offset_seconds || 0) * 1000;
  return isFinite(ts) ? ts : null;
}
function saneModel(o, kind, now = Date.now()) {
  if (!o || o.timezone !== 'Europe/Madrid' || Math.abs(o.latitude - 43.545) > 0.35 ||
      Math.abs(o.longitude + 5.66) > 0.35 || !o.current) return null;
  const curTs = modelTs(o, o.current.time);
  if (!curTs || curTs > now + 15 * 60000 || now - curTs > 3 * 3600e3) return null;
  const ranges = kind === 'forecast'
    ? { temperature_2m: [-15, 45], relative_humidity_2m: [0, 100], apparent_temperature: [-20, 50],
        weather_code: [0, 99], wind_speed_10m: [0, 200], wind_direction_10m: [0, 360],
        wind_gusts_10m: [0, 250], pressure_msl: [900, 1100], cloud_cover: [0, 100], precipitation: [0, 100] }
    : kind === 'marine'
    ? { wave_height: [0, 15], wave_direction: [0, 360], wave_period: [0, 30], swell_wave_height: [0, 15],
        swell_wave_direction: [0, 360], swell_wave_period: [0, 30], sea_surface_temperature: [-2, 35] }
    : { european_aqi: [0, 500], pm2_5: [0, 1000], pm10: [0, 1000], nitrogen_dioxide: [0, 1000],
        ozone: [0, 600], sulphur_dioxide: [0, 1000] };
  for (const [k, [lo, hi]] of Object.entries(ranges))
    if (k in o.current) o.current[k] = cleanRange(o.current[k], lo, hi);
  if (kind === 'forecast' && o.current.temperature_2m == null) return null;
  if (kind === 'marine' && o.current.wave_height == null) return null;
  if (kind === 'air' && o.current.european_aqi == null && o.current.pm2_5 == null) return null;
  if (o.hourly && Array.isArray(o.hourly.time)) {
    const times = o.hourly.time.map(t => modelTs(o, t));
    const hourlyOk = times.length >= 24 && times.every((ts, i) => ts && (i === 0 || ts - times[i - 1] === 3600e3));
    if (!hourlyOk) o.hourly = null;
    else for (const [k, arr] of Object.entries(o.hourly)) {
      if (k === 'time') continue;
      if (!Array.isArray(arr) || arr.length !== times.length) { o.hourly[k] = times.map(() => null); continue; }
      const r = ranges[k] || (k === 'precipitation_probability' ? [0, 100] : k === 'sea_level_height_msl' ? [-3, 3] : null);
      if (r) o.hourly[k] = arr.map(v => cleanRange(v, r[0], r[1]));
    }
  }
  if (kind === 'forecast' && o.daily) {
    const d = o.daily, today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid',
      year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
    let ok = Array.isArray(d.time) && d.time[0] === today && d.time.length >= 2;
    if (ok) for (let i = 0; i < d.time.length; i++) {
      const rise = modelTs(o, d.sunrise && d.sunrise[i]), set = modelTs(o, d.sunset && d.sunset[i]);
      const mins = t => { const m = String(t || '').match(/T(\d{2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
      const riseM = mins(d.sunrise && d.sunrise[i]), setM = mins(d.sunset && d.sunset[i]);
      if (!rise || !set || rise >= set || set - rise < 7 * 3600e3 || set - rise > 17 * 3600e3 ||
          riseM < 240 || riseM > 660 || setM < 960 || setM > 1380 ||
          !inRange(d.temperature_2m_min && d.temperature_2m_min[i], -15, 45) ||
          !inRange(d.temperature_2m_max && d.temperature_2m_max[i], -15, 45) ||
          d.temperature_2m_min[i] > d.temperature_2m_max[i]) { ok = false; break; }
    }
    if (!ok) o.daily = null;
  }
  o.fetchedAt = now;
  return o;
}
async function weather() {
  const [f, m, aq] = await Promise.allSettled([
    get('https://api.open-meteo.com/v1/forecast?latitude=43.545&longitude=-5.66&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,cloud_cover,precipitation&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m&daily=sunrise,sunset,temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&timezone=Europe%2FMadrid&forecast_days=4'),
    get('https://marine-api.open-meteo.com/v1/marine?latitude=43.57&longitude=-5.68&current=wave_height,wave_direction,wave_period,swell_wave_height,swell_wave_direction,swell_wave_period,sea_surface_temperature&hourly=wave_height,wave_direction,wave_period,sea_level_height_msl,sea_surface_temperature&timezone=Europe%2FMadrid&past_days=1&forecast_days=3'),
    get('https://air-quality-api.open-meteo.com/v1/air-quality?latitude=43.545&longitude=-5.66&current=european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone&hourly=european_aqi,pm2_5,pm10,nitrogen_dioxide,ozone,sulphur_dioxide&timezone=Europe%2FMadrid&forecast_days=2')
  ]);
  const j = r => {
    if (r.status !== 'fulfilled') return null;
    const o = JSON.parse(r.value);
    delete o.generationtime_ms; /* volátil: no debe disparar repintados */
    return o;
  };
  return { forecast: saneModel(j(f), 'forecast'), marine: saneModel(j(m), 'marine'),
    airModel: saneModel(j(aq), 'air'), fetchedAt: Date.now() };
}

async function airMeasured() {
  try {
    const txt = await getRetry('https://opendata.gijon.es/descargar.php?id=1&tipo=JSON', 12000);
    const parsed = JSON.parse(txt); const findArr=o=>Array.isArray(o)?o:(o&&typeof o==='object'?Object.values(o).map(findArr).find(Boolean):null); const rows=findArr(parsed)||[];
    // Último valor válido POR CONTAMINANTE, no la última fila: el
    // Ayuntamiento publica primero NO2/O3 de la hora nueva con las
    // partículas aún en blanco, y tomar esa fila tapaba el PM de la
    // hora anterior (así se perdió el PM2,5 105 de Santa Bárbara la
    // noche de Navidad de 2026, que sí estaba en el fichero).
    const LIMITS = { pm25: 1000, pm10: 1000, no2: 1000, o3: 600, so2: 1000 };
    const byStation = {};
    for (const r of rows) {
      const periodo = Number(r.periodo);
      if (!Number.isInteger(periodo) || periodo < 0 || periodo > 23) continue;
      const ts = Date.parse(r.fecha + 'T00:00:00Z') + periodo * 3600e3;
      if (!isFinite(ts) || ts > Date.now()) continue;
      const st = byStation[r.estacion] ||= { name: (r['título'] || r.titulo || '').replace(/^Estación\s*/i, ''), ts: 0, fecha: r.fecha, periodo: r.periodo, fieldTs: {} };
      for (const k of Object.keys(LIMITS)) {
        const v = num(r[k]);
        if (v != null && v >= 0 && v <= LIMITS[k] && ts >= (st.fieldTs[k] || 0)) { st[k] = v; st.fieldTs[k] = ts; }
      }
      const FIELD_RANGES = { tmp: [-15, 45], hr: [0, 100], vv: [0, 60], dd: [0, 360] };
      for (const k of Object.keys(FIELD_RANGES)) {
        const v = num(r[k]);
        if (v != null && v >= FIELD_RANGES[k][0] && v <= FIELD_RANGES[k][1] && ts >= (st.fieldTs[k] || 0)) { st[k] = v; st.fieldTs[k] = ts; }
      }
      const newest = Math.max(0, ...Object.values(st.fieldTs));
      if (newest >= st.ts) { st.ts = newest; st.fecha = r.fecha; st.periodo = r.periodo; }
    }
    for (const st of Object.values(byStation)) {
      for (const k of Object.keys(LIMITS)) if (st[k] === undefined) st[k] = null;
      // Cada campo caduca por su cuenta: una estación actual en NO2 no
      // puede arrastrar partículas de hace un día como si fueran de ahora.
      for (const k of [...Object.keys(LIMITS), 'tmp', 'hr', 'vv', 'dd'])
        if (st.fieldTs[k] && Date.now() - st.fieldTs[k] > 6 * 3600e3) st[k] = null;
      st.ts = Math.max(0, ...Object.entries(st.fieldTs)
        .filter(([k]) => st[k] != null).map(([, ts]) => ts));
    }
    const allStations = Object.values(byStation).sort((a, b) => b.ts - a.ts);
    // Una estación cuyo último dato no es de hoy (p. ej. Hermanos Felgueroso,
    // desmantelada en octubre de 2021 y aún en el fichero oficial) no entra
    // en ninguna media: se excluye y se declara, no se promedia un fantasma.
    const todayStart = (() => { const n = new Date(); return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()) - 3600e3; })();
    const stations = allStations.filter(s => s.ts >= todayStart);
    const staleStations = allStations.filter(s => s.ts < todayStart)
      .map(s => ({ name: s.name, ts: s.ts, fecha: s.fecha }));
    // Partículas solo del Ayuntamiento (datos abiertos). La Arena y
    // Roces no están en esta red pública: no se inventan.
    for (const st of stations) {
      st.pmSource = 'Ayuntamiento de Gijón (datos abiertos)';
      st.pmTs = Math.max(st.fieldTs.pm25 || 0, st.fieldTs.pm10 || 0) || null;
    }
    stations.sort((a, b) => b.ts - a.ts);
    const particles = { source: 'Ayuntamiento de Gijón (datos abiertos)', latest: Math.max(0, ...stations.map(s => s.pmTs || 0)) || null, stations: stations.filter(s => s.pm25 != null || s.pm10 != null).length, provisional: true };
    const avg = k => { const v = stations.map(s => s[k]).filter(x => x != null); return v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : null; };
    const cnt = k => stations.filter(s => s[k] != null).length;
    // Temperatura medida: estaciones oficiales que miden tmp, en su hora más reciente
    const withTmp = stations.filter(s => s.tmp != null && s.fieldTs.tmp);
    let tempMeasured = null;
    if (withTmp.length) {
      const latestTs = Math.max(...withTmp.map(s => s.fieldTs.tmp));
      const current = withTmp.filter(s => s.fieldTs.tmp >= latestTs - 3600e3);
      tempMeasured = {
        value: +(current.reduce((a, s) => a + s.tmp, 0) / current.length).toFixed(1),
        latest: latestTs,
        stations: current.map(s => ({ name: s.name, value: s.tmp, ts: s.fieldTs.tmp, hr: s.hr })),
        source: 'Estaciones oficiales de Gijón · Ayuntamiento de Gijón (datos abiertos)'
      };
    }
    // Humedad medida (campo hr): serie horaria de las últimas 24 h. Una
    // estación con el sensor clavado (casi sin variación en 48 h, como
    // Montevil a 94 %) se excluye de la media y se declara, no se promedia.
    const hrRows = rows.map(r => {
      const hr = num(r.hr), periodo = Number(r.periodo);
      const ts = Date.parse(r.fecha + 'T00:00:00Z') + periodo * 3600e3;
      return { id: r.estacion, name: (r['título'] || r.titulo || '').replace(/^Estación\s*/i, ''),
        ts, hr, tmp: num(r.tmp) };
    }).filter(r => r.hr != null && r.hr >= 0 && r.hr <= 100 && r.ts <= Date.now());
    const hrByStation = {};
    for (const r of hrRows) (hrByStation[r.id] ||= []).push(r);
    const stuck = [], validIds = new Set();
    for (const [id, list] of Object.entries(hrByStation)) {
      const recent = list.filter(r => r.ts > Date.now() - 48 * 3600e3);
      const distinct = new Set(recent.map(r => r.hr));
      if (recent.length >= 12 && distinct.size <= 2)
        stuck.push({ name: list[0].name, value: recent[recent.length - 1].hr });
      else validIds.add(id);
    }
    const validHr = hrRows.filter(r => validIds.has(String(r.id)));
    const byHour = {};
    for (const r of validHr) (byHour[r.ts] ||= []).push(r);
    const series = Object.entries(byHour).map(([ts, list]) => ({
      ts: Number(ts),
      value: +(list.reduce((a, r) => a + r.hr, 0) / list.length).toFixed(1),
      stations: list.map(r => ({ name: r.name, value: r.hr, tmp: r.tmp }))
    })).sort((a, b) => a.ts - b.ts).filter(p => p.ts > Date.now() - 25 * 3600e3).slice(-24);
    let humidityMeasured = null;
    if (series.length && Date.now() - series[series.length - 1].ts <= 6 * 3600e3) {
      const last = series[series.length - 1];
      humidityMeasured = { value: last.value, latest: last.ts, stations: last.stations,
        series, excluded: stuck,
        source: 'Estaciones oficiales de Gijón · Ayuntamiento de Gijón (datos abiertos)' };
    }
    // Pluviómetro medido (campo ll, mm caídos en esa hora): mismas
    // estaciones oficiales. Solo algunas miden lluvia (las demás traen ll
    // vacío y no cuentan). Un sensor clavado en un valor >0 hora tras hora
    // durante 48 h, o con valores imposibles, se excluye y se declara;
    // 0 constante no se excluye: es lo normal cuando no llueve.
    const llRows = rows.map(r => {
      const ll = num(r.ll), periodo = Number(r.periodo);
      const ts = Date.parse(r.fecha + 'T00:00:00Z') + periodo * 3600e3;
      return { id: r.estacion, fecha: r.fecha,
        name: (r['título'] || r.titulo || '').replace(/^Estación\s*/i, '').replace(/^de\s+/i, ''),
        ts, ll };
    }).filter(r => r.ll != null && r.ll >= 0 && r.ts <= Date.now());
    const llByStation = {};
    for (const r of llRows) (llByStation[r.id] ||= []).push(r);
    const rainExcluded = [], rainValidIds = new Set();
    for (const [id, list] of Object.entries(llByStation)) {
      const recent = list.filter(r => r.ts > Date.now() - 48 * 3600e3);
      const distinct = new Set(recent.map(r => r.ll));
      const impossible = recent.some(r => r.ll > 150);
      if (impossible || (recent.length >= 24 && distinct.size === 1 && recent[0].ll > 0))
        rainExcluded.push({ name: list[0].name, value: recent.length ? recent[recent.length - 1].ll : null });
      else if (recent.length) rainValidIds.add(id);
    }
    const validLl = llRows.filter(r => rainValidIds.has(String(r.id)));
    const rainByHour = {};
    for (const r of validLl) (rainByHour[r.ts] ||= []).push(r);
    const rainSeries = Object.entries(rainByHour).map(([ts, list]) => ({
      ts: Number(ts),
      value: +(list.reduce((a, r) => a + r.ll, 0) / list.length).toFixed(2),
      stations: list.map(r => ({ name: r.name, value: r.ll }))
    })).sort((a, b) => a.ts - b.ts).filter(p => p.ts > Date.now() - 25 * 3600e3).slice(-24);
    let rainMeasured = null;
    if (rainSeries.length && Date.now() - rainSeries[rainSeries.length - 1].ts <= 6 * 3600e3) {
      const last = rainSeries[rainSeries.length - 1];
      const lastFecha = validLl.filter(r => r.ts === last.ts)[0].fecha;
      const stationStats = [...rainValidIds].map(id => {
        const list = llByStation[id].filter(r => r.ts <= last.ts);
        const sum = arr => +arr.reduce((a, r) => a + r.ll, 0).toFixed(2);
        const lastRow = list.filter(r => r.ts === last.ts)[0];
        return { name: list[0].name, ts: lastRow ? lastRow.ts : null,
          lastHour: lastRow ? lastRow.ll : null,
          today: sum(list.filter(r => r.fecha === lastFecha)),
          last24: sum(list.filter(r => r.ts > last.ts - 24 * 3600e3)) };
      }).filter(s => s.lastHour != null);
      const meanOf = k => stationStats.length
        ? +(stationStats.reduce((a, s) => a + s[k], 0) / stationStats.length).toFixed(2) : null;
      rainMeasured = {
        lastHour: last.value, latest: last.ts,
        today: meanOf('today'), last24: meanOf('last24'),
        raining: last.value > 0,
        stations: stationStats, series: rainSeries, excluded: rainExcluded,
        source: 'Estaciones oficiales de Gijón · Ayuntamiento de Gijón (datos abiertos)'
      };
    }
    // Viento medido (vv en m/s y dd en grados desde el norte, según la
    // descripción oficial de parámetros del Ayuntamiento): se convierte a
    // km/h para mostrarlo junto al modelo. Dirección media vectorial
    // ponderada por velocidad. Sensor clavado (vv y dd idénticos 24 h
    // seguidas con vv>0) o imposible (>60 m/s) se excluye y se declara.
    const windRows = rows.map(r => {
      const vv = num(r.vv), dd = num(r.dd), periodo = Number(r.periodo);
      const ts = Date.parse(r.fecha + 'T00:00:00Z') + periodo * 3600e3;
      return { id: r.estacion,
        name: (r['título'] || r.titulo || '').replace(/^Estación\s*/i, '').replace(/^de\s+/i, ''),
        ts, vv, dd, kmh: vv == null ? null : +(vv * 3.6).toFixed(1) };
    }).filter(r => r.vv != null && r.vv >= 0 && r.ts <= Date.now());
    const windByStation = {};
    for (const r of windRows) (windByStation[r.id] ||= []).push(r);
    const windExcluded = [], windValidIds = new Set();
    for (const [id, list] of Object.entries(windByStation)) {
      const recent = list.filter(r => r.ts > Date.now() - 48 * 3600e3);
      const distinct = new Set(recent.map(r => r.vv + '/' + r.dd));
      const impossible = recent.some(r => r.vv > 60 || (r.dd != null && (r.dd < 0 || r.dd > 360)));
      if (impossible || (recent.length >= 24 && distinct.size === 1 && recent[0].vv > 0))
        windExcluded.push({ name: list[0].name, value: recent.length ? recent[recent.length - 1].kmh : null });
      else if (recent.length) windValidIds.add(id);
    }
    const validWind = windRows.filter(r => windValidIds.has(String(r.id)));
    const windDirMean = list => {
      let x = 0, y = 0;
      for (const r of list) if (r.dd != null) {
        const rad = r.dd * Math.PI / 180, w = Math.max(r.vv, 0.01);
        x += Math.sin(rad) * w; y += Math.cos(rad) * w;
      }
      if (!x && !y) return null;
      return +(((Math.atan2(x, y) * 180 / Math.PI) + 360) % 360).toFixed(0);
    };
    const windByHour = {};
    for (const r of validWind) (windByHour[r.ts] ||= []).push(r);
    const windSeries = Object.entries(windByHour).map(([ts, list]) => ({
      ts: Number(ts),
      value: +(list.reduce((a, r) => a + r.kmh, 0) / list.length).toFixed(1),
      dir: windDirMean(list),
      stations: list.map(r => ({ name: r.name, value: r.kmh, ms: r.vv, dir: r.dd }))
    })).sort((a, b) => a.ts - b.ts).filter(p => p.ts > Date.now() - 25 * 3600e3).slice(-24);
    let windMeasured = null;
    if (windSeries.length && Date.now() - windSeries[windSeries.length - 1].ts <= 6 * 3600e3) {
      const last = windSeries[windSeries.length - 1];
      windMeasured = { value: last.value, dir: last.dir, latest: last.ts,
        stations: last.stations, series: windSeries, excluded: windExcluded,
        unit: 'km/h (convertido de m/s, campo vv oficial)',
        source: 'Estaciones oficiales de Gijón · Ayuntamiento de Gijón (datos abiertos)' };
    }
    return { stations, staleStations, latest: stations.length ? stations[0].ts : null,
      means: { pm25: avg('pm25'), pm10: avg('pm10'), no2: avg('no2'), o3: avg('o3'), so2: avg('so2') },
      meanCounts: { pm25: cnt('pm25'), pm10: cnt('pm10'), no2: cnt('no2'), o3: cnt('o3'), so2: cnt('so2') },
      tempMeasured, humidityMeasured, rainMeasured, windMeasured, particles,
      source: 'Partículas: ' + particles.source + ' · resto: Ayuntamiento de Gijón (datos abiertos). Datos provisionales, pendientes de validación.' };
  } catch (e) { return { error: String(e.message || e), stations: [] }; }
}
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
// Avisos AEMET vía Meteoalarm (CAP). Solo en vigor (onset <= ahora <
// expires): un aviso futuro no ocupa banda ni pone la etiqueta roja.
// Nivel: Moderate=amarillo, Severe=naranja, Extreme=rojo. El detalle
// (olas/viento/lluvia) sale de la descripción CAP en español del enlace
// de cada aviso; si no responde, se muestra el fenómeno sin inventar.
const ALERT_LEVELS = { moderate: 'amarillo', severe: 'naranja', extreme: 'rojo' };
const ALERT_PHENOMENA = [
  [/coastal/i, 'Fenómenos costeros'], [/wind/i, 'Viento'], [/rain/i, 'Lluvia'],
  [/snow|ice/i, 'Nieve y hielo'], [/thunder/i, 'Tormentas'], [/fog/i, 'Niebla'],
  [/high.?temperature|heat/i, 'Temperaturas altas'], [/low.?temperature|cold/i, 'Temperaturas bajas'],
  [/avalanche/i, 'Aludes'], [/flood/i, 'Inundaciones'], [/fire/i, 'Incendios forestales']
];
async function alerts() {
  try {
    const xml = await getRetry('https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-spain', 15000);
    const now = Date.now();
    const out = [];
    for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const b = m[1];
      if (!/asturian/i.test(b)) continue;
      const cap = n => { const x = b.match(new RegExp('<cap:' + n + '>([\\s\\S]*?)</cap:' + n + '>')); return x ? dec(x[1]) : ''; };
      const title = dec((b.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
      const onset = Date.parse(cap('onset') || cap('effective')); const expires = Date.parse(cap('expires'));
      const sent = Date.parse(cap('sent'));
      const severity = cap('severity'); const event = cap('event');
      const area = cap('areaDesc');
      // Gijón es litoral ORIENTAL asturiano (Eliam, 1 ene 2027): solo
      // esa zona pinta avisos en la web. Ojo: el área llega como
      // «Costa - Litoral oriental asturiano», no «litoral asturiano» a
      // secas; exigir eso literal descartaba el naranja en vigor.
      // Salvavidas: un aviso naranja o rojo asturiano en vigor entra
      // aunque AEMET renombre la zona, salvo que sea otra zona conocida
      // que no es Gijón (occidental, suroccidental, cordillera…).
      const grave = /severe|extreme/i.test(severity) || /\b(orange|red)\b/i.test(title);
      const otraZona = /occidental|suroccidental|cordillera|picos|central|valles/i.test(area + ' ' + title);
      if (!/litoral oriental asturian/i.test(area + ' ' + title)
          && !(grave && /asturian/i.test(area + ' ' + title) && !otraZona)) continue;
      if (!expires || expires <= now || expires > now + 72 * 3600e3 || (onset && onset > now) ||
          (onset && expires - onset > 72 * 3600e3) ||
          (sent && (sent > now + 15 * 60000 || now - sent > 48 * 3600e3))) continue;
      const level = ALERT_LEVELS[String(severity).toLowerCase()]
        || (/\bred\b/i.test(title) ? 'rojo' : /\borange\b/i.test(title) ? 'naranja' : /\byellow\b/i.test(title) ? 'amarillo' : null);
      if (!level) continue;
      const phenomenon = (ALERT_PHENOMENA.find(([re]) => re.test(event + ' ' + title)) || [null, 'Fenómeno meteorológico'])[1];
      const capLink = (b.match(/<link type="application\/cap\+xml" href="([^"]+)"/) || [])[1] || '';
      out.push({
        id: cap('identifier') || (event + severity + expires),
        title, event, phenomenon, level, severity,
        onset: onset || null, sent: sent || null, expires,
        area, description: '', capLink
      });
    }
    // Verificación de vigencia contra AEMET oficial: el feed Meteoalarm
    // reemitió el 24/12/2026 a las 18:52 el texto costero viejo de Diane
    // (mar combinado 4 a 5 m) con onset/expires de ese día, mientras la
    // predicción marítima oficial de AEMET decía «No hay aviso» y mar de
    // fondo de 3 a 4 m bajando. El aviso costero solo se descarta si la
    // marítima oficial de AEMET dice expresamente que no hay aviso; si
    // AEMET no responde desde Vercel, se cree el CAP en vigor de
    // Meteoalarm (1 ene 2027: así se perdió un naranja real).
    if (out.some(a => a.phenomenon === 'Fenómenos costeros')) {
      let maritimeSinAviso = false;
      try {
        // XML oficial del boletín marítimo de Asturias/Cantabria/País
        // Vasco: su <aviso><texto> dice si hay aviso en vigor. La página
        // HTML va en ISO-8859-15 y «válidos» llega con la á rota al
        // leerla como UTF-8, lo que descartaba el aviso costero naranja
        // en vigor como no verificado (1 ene 2027).
        const xmlMar = await getRetry('https://www.aemet.es/xml/maritima/FQXX41MM.xml', 10000);
        const textoAviso = dec((xmlMar.match(/<aviso[\s\S]*?<texto>([\s\S]*?)<\/texto>/) || [])[1] || '');
        maritimeSinAviso = /no hay aviso/i.test(textoAviso);
      } catch (e) {
        try {
          const mar = await get('https://www.aemet.es/es/eltiempo/prediccion/maritima?area=can1&opc1=0&opc3=1', 10000);
          const plain = dec(mar);
          maritimeSinAviso = /No hay aviso/i.test(plain) && /Asturias/i.test(plain);
        } catch (e2) { maritimeSinAviso = false; }
      }
      if (maritimeSinAviso) {
        for (let i = out.length - 1; i >= 0; i--)
          if (out[i].phenomenon === 'Fenómenos costeros') out.splice(i, 1);
      }
    }
    // Detalle CAP en español (descripción real de AEMET), en paralelo
    await Promise.allSettled(out.map(async a => {
      if (!a.capLink) return;
      const capXml = await get(a.capLink, 4000);
      const es = (capXml.match(/<info>[\s\S]*?<language>es-ES<\/language>([\s\S]*?)<\/info>/) || [])[1] || capXml;
      const tag = n => dec((es.match(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>')) || [])[1] || '');
      a.description = tag('description');
      const ev = tag('event');
      if (ev) a.headline = tag('headline');
    }));
    // Mismo aviso en litoral oriental/occidental: una banda, áreas juntas
    const merged = [];
    for (const a of out) {
      const k = a.phenomenon + '|' + a.level + '|' + a.expires + '|' + a.description;
      const prev = merged.find(x => x._k === k);
      if (prev) { if (a.area && !prev.area.includes(a.area)) prev.area += ' · ' + a.area; }
      else merged.push({ ...a, _k: k });
    }
    const rank = { rojo: 3, naranja: 2, amarillo: 1 };
    return merged.map(({ capLink, _k, ...rest }) => rest)
      .sort((a, b) => (rank[b.level] || 0) - (rank[a.level] || 0) || a.expires - b.expires).slice(0, 6);
  } catch (e) { return []; }
}

// Mareas oficiales del IHM (Instituto Hidrográfico de la Marina), estación
// Gijón id 6, API pública sin clave. Horas en UTC, alturas sobre el cero
// hidrográfico. El modelo marino queda solo como respaldo si la API falla.
async function tidesIHM() {
  const day = offset => {
    const d = new Date(Date.now() + offset * 86400e3);
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    return parts.replace(/-/g, '');
  };
  const results = await Promise.allSettled([-1, 0, 1, 2].map(o =>
    get(`https://ideihm.covam.es/api-ihm/getmarea?request=gettide&id=6&format=json&date=${day(o)}`, 6000)
      .then(txt => JSON.parse(txt))));
  const extrema = [];
  for (const r of results) {
    if (r.status !== 'fulfilled') continue;
    const m = r.value?.mareas; if (!m) continue;
    const list = Array.isArray(m.datos?.marea) ? m.datos.marea : [m.datos?.marea].filter(Boolean);
    for (const e of list) {
      const ts = Date.parse(`${m.fecha}T${e.hora}:00Z`); // hora UTC del IHM
      const h = parseFloat(e.altura);
      const type = /plea/i.test(e.tipo) ? 'Pleamar' : /baja/i.test(e.tipo) ? 'Bajamar' : null;
      if (type && ts && isFinite(h) && h >= -1 && h <= 7) extrema.push({ type, ts, h });
    }
  }
  extrema.sort((a, b) => a.ts - b.ts);
  const clean = [];
  for (const e of extrema) {
    const prev = clean[clean.length - 1];
    if (prev && e.ts - prev.ts < 3 * 3600e3) continue; // duplicado o extremo imposible
    if (prev && (e.type === prev.type || e.ts - prev.ts > 9 * 3600e3)) continue;
    clean.push(e);
  }
  if (clean.length < 4 || !clean.some(e => e.ts > Date.now())) return null;
  return { extrema: clean, source: 'Instituto Hidrográfico de la Marina (IHM) · estación Gijón · cero hidrográfico', fetchedAt: Date.now() };
}
// Estación ciudadana de Somió (Meteoclimatic ESAST3300000033203A, sello de
// calidad destacada): feed XML público sin clave ni caducidad, licencia
// CC BY-NC-ND 3.0. Se muestran sus valores tal cual, citando la fuente y
// enlazando su ficha; nunca se mezclan en medias con lo oficial. Si la
// estación deja de comunicar más de 2 h, el panel desaparece solo.
async function citizenStation() {
  try {
    const xml = await getRetry('https://www.meteoclimatic.net/feed/xml/ESAST3300000033203A', 12000);
    const tag = (block, n) => { const x = block.match(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>')); return x ? dec(x[1]) : ''; };
    const st = (xml.match(/<station>([\s\S]*?)<\/station>/) || [])[1] || '';
    const section = n => (st.match(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>')) || [])[1] || '';
    const latest = Date.parse(tag(st, 'pubDate'));
    if (!latest || latest > Date.now() + 10 * 60000 || Date.now() - latest > 2 * 3600e3) return null;
    const temp = section('temperature'), hum = section('humidity'),
      bar = section('barometre'), wind = section('wind'), rain = section('rain');
    const out = {
      name: 'Gijón (Somió)', latest,
      temp: num(tag(temp, 'now')), tempMax: num(tag(temp, 'max')), tempMin: num(tag(temp, 'min')),
      humidity: num(tag(hum, 'now')), pressure: num(tag(bar, 'now')),
      wind: num(tag(wind, 'now')), windDir: num(tag(wind, 'azimuth')), windMax: num(tag(wind, 'max')),
      rainToday: num(tag(rain, 'total')),
      source: 'Estación ciudadana Gijón (Somió) · Meteoclimatic (CC BY-NC-ND 3.0)',
      link: 'https://www.meteoclimatic.net/perfil/ESAST3300000033203A'
    };
    out.temp = cleanRange(out.temp, -15, 45);
    out.tempMax = cleanRange(out.tempMax, -15, 45);
    out.tempMin = cleanRange(out.tempMin, -15, 45);
    if (out.tempMin != null && out.tempMax != null && out.tempMin > out.tempMax) { out.tempMin = null; out.tempMax = null; }
    if (out.temp != null && out.tempMin != null && out.temp < out.tempMin - 1) out.tempMin = null;
    if (out.temp != null && out.tempMax != null && out.temp > out.tempMax + 1) out.tempMax = null;
    out.humidity = cleanRange(out.humidity, 0, 100);
    out.pressure = cleanRange(out.pressure, 900, 1100);
    out.wind = cleanRange(out.wind, 0, 200);
    out.windMax = cleanRange(out.windMax, 0, 250);
    if (out.wind != null && out.windMax != null && out.windMax < out.wind) out.windMax = null;
    out.windDir = cleanRange(out.windDir, 0, 360);
    out.rainToday = cleanRange(out.rainToday, 0, 300);
    return out.temp == null ? null : out;
  } catch (e) { return null; }
}
// Caché en memoria + CDN (31 Dec 2026, aprobado por Eliam): el plan
// gratuito de Vercel iba por 3 h 21 min de 4 h de CPU y al llegar al
// límite se pausaban las tres webs. La ronda completa a las fuentes se
// regenera como mucho cada 15 min entre todos los visitantes (5 a 10
// el 31 Dec 2026 y a 15 el 1 Jan 2027 al avisar Vercel del 90% de CPU,
// hasta que el gasto empiece a liberarse el 19-20 Jan 2027) y la CDN
// sirve la copia 300 s; noticias/tiempo/mareas van como mucho unos
// minutos por detrás (su hora se declara en pantalla). Autobuses y
// trenes van por APIs aparte y siguen en tiempo real.
let memCache = null, memCacheAt = 0, memInflight = null;
async function buildPayload() {
  const [n, w, air, al, td, cs] = await Promise.allSettled([news(), weather(), airMeasured(), alerts(), tidesIHM(), citizenStation()]);
  const nv = n.status === 'fulfilled' ? n.value : { items: [], diag: {} };
  const prev = memCache || {};
  /* Si una sección falla en esta ronda se conserva la anterior:
     mejor el dato de hace un minuto, con su hora, que un hueco. */
  return {
    /* Hora de finalización de la ronda, no de inicio: si la ronda tarda
       varios segundos, el contador no debe nacer ya viejo. */
    generatedAt: Date.now(),
    stories: nv.items.length ? group(nv.items)
      : (prev.generatedAt && Date.now() - prev.generatedAt <= 30 * 60000 ? prev.stories || [] : []),
    headlines: nv.items.length ? nv.items.slice(0, 60)
      : (prev.generatedAt && Date.now() - prev.generatedAt <= 30 * 60000 ? prev.headlines || [] : []),
    diag: nv.items.length ? nv.diag
      : (prev.generatedAt && Date.now() - prev.generatedAt <= 30 * 60000 ? prev.diag || {} : {}),
    weather: w.status === 'fulfilled' && w.value && w.value.forecast ? w.value
      : (prev.weather && prev.weather.forecast && prev.weather.fetchedAt
        && Date.now() - prev.weather.fetchedAt < 3 * 3600e3 ? prev.weather : null),
    airMeasured: air.status === 'fulfilled' && air.value && air.value.stations && air.value.stations.length ? air.value
      : (prev.airMeasured && prev.airMeasured.latest && Date.now() - prev.airMeasured.latest < 6 * 3600e3 ? prev.airMeasured : null),
    alerts: al.status === 'fulfilled' ? al.value : (prev.alerts || []).filter(a => a.expires > Date.now() && (!a.sent || Date.now() - a.sent <= 48 * 3600e3)),
    tides: td.status === 'fulfilled' && td.value ? td.value
      : (prev.tides && prev.tides.extrema && prev.tides.extrema.some(e => e.ts > Date.now()) ? prev.tides : null),
    /* Somió: si deja de comunicar >2 h desaparece también la copia
       anterior; conservarla la congelaría como si siguiera midiendo. */
    citizen: cs.status === 'fulfilled' && cs.value ? cs.value
      : (prev.citizen && prev.citizen.latest && Date.now() - prev.citizen.latest <= 2 * 3600e3 ? prev.citizen : null)
  };
}
module.exports = async (req, res) => {
  const age = Date.now() - memCacheAt;
  if (!memCache || age > 15 * 60000) {
    if (!memInflight) memInflight = buildPayload()
      .then(p => { memCache = p; memCacheAt = Date.now(); return p; })
      .finally(() => { memInflight = null; });
    /* Copia de hasta 30 min: se sirve al instante y la regeneración
       sigue en segundo plano. Sin copia o más vieja que eso, se espera
       a lo fresco. */
    if (!memCache || age > 30 * 60000) {
      try { await memInflight; } catch (e) { if (!memCache) throw e; }
    }
  }
  /* CDN 300 s + stale-while-revalidate: los sondeos de los visitantes
     los absorbe la CDN sin invocar la función (antes 60 s). */
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.status(200).json(memCache);
};
module.exports._buildPayload = buildPayload;
module.exports._saneModel = saneModel;
module.exports._cleanItems = cleanItems;
module.exports._group = group;
