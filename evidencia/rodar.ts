/**
 * Refaz os cinco experimentos e grava em resultados.json. O site lê os números desse arquivo.
 * Com --conferir, só compara: se o código mudou e o arquivo não, o CI para.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { RULES_VERSION } from "../web/src/core/rules.ts";
import { alarme } from "./alarme.ts";
import { efeito } from "./efeito.ts";
import { fila } from "./fila.ts";
import { fontes } from "./fontes.ts";
import { texto } from "./texto.ts";

const file = new URL("./resultados.json", import.meta.url);
const experiments = { alarme, fila, efeito, fontes, texto };
const results: Record<string, unknown> = { regras: RULES_VERSION };
for (const [name, experiment] of Object.entries(experiments)) {
  const start = performance.now();
  results[name] = experiment();
  console.log(`${name}: ${((performance.now() - start) / 1000).toFixed(1)} s`);
}
const text = `${JSON.stringify(results, null, 2)}\n`;

if (process.argv.includes("--conferir")) {
  if (readFileSync(file, "utf8") !== text) {
    console.error("resultados.json não bate com o código. Rode: npm run evidencia");
    process.exit(1);
  }
  console.log("resultados.json confere com o código");
} else {
  writeFileSync(file, text);
}
