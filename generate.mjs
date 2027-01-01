import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const live = require("./src/live.js");
const payload = await live._buildPayload();
mkdirSync("data", { recursive: true });
writeFileSync("data/live.json", JSON.stringify(payload));
console.log("live.json generado", new Date(payload.generatedAt).toISOString());
