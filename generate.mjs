import { createRequire } from "node:module";
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
const require = createRequire(import.meta.url);
const live = require("./src/live.js");
const payload = await live._buildPayload();

// Bundle de transporte para Cloudflare Pages (ene 2027): el GTFS
// completo no cabe en los 10 ms de CPU de Workers gratis, así que lo
// genera este robot y viaja dentro de live.json. Cada pieza se
// regenera con su cadencia y se cachea en data/ entre ciclos del
// mismo robot; si una fuente falla, queda la última buena.
async function runHandler(path) {
  const handler = require(path);
  let out = null;
  const res = {
    setHeader() {},
    status() { return this; },
    json(o) { out = o; },
  };
  await handler({ query: {} }, res);
  return out;
}
const PIECES = [
  ["transport", "./src/transport.js", 3 * 3600e3],
  ["emtusaSchedule", "./src/emtusa-schedule.js", 6 * 3600e3],
  ["emtusaNotices", "./src/emtusa-notices.js", 3600e3],
  ["ctaNotices", "./src/cta-notices.js", 3600e3],
];
mkdirSync("data", { recursive: true });
const bundle = {};
for (const [key, path, ttl] of PIECES) {
  const cacheFile = `data/bundle-${key}.json`;
  let cached = null;
  if (existsSync(cacheFile)) {
    try { cached = JSON.parse(readFileSync(cacheFile, "utf8")); } catch {}
  }
  const age = cached && cached._at ? Date.now() - cached._at : Infinity;
  if (age < ttl && cached.data) { bundle[key] = cached.data; continue; }
  try {
    const data = await runHandler(path);
    const good = data && data.auto !== false;
    if (good) {
      bundle[key] = data;
      writeFileSync(cacheFile, JSON.stringify({ _at: Date.now(), data }));
    } else if (cached && cached.data) {
      bundle[key] = cached.data;
    } else if (data) {
      bundle[key] = data;
    }
  } catch (e) {
    console.log("bundle", key, "falló:", String(e && e.message || e));
    if (cached && cached.data) bundle[key] = cached.data;
  }
}
payload.transportBundle = bundle;
writeFileSync("data/live.json", JSON.stringify(payload));
console.log("live.json generado", new Date(payload.generatedAt).toISOString(),
  "bundle:", Object.keys(bundle).join(","));
