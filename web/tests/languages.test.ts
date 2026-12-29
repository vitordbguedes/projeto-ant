import { describe, expect, it } from "vitest";
import { check, type Lang } from "../src/core/guard.ts";
import { narrate, type Week } from "../src/core/week.ts";
import { en } from "../src/i18n/en.ts";
import { es } from "../src/i18n/es.ts";
import { fr } from "../src/i18n/fr.ts";
import { it as italian } from "../src/i18n/it.ts";
import { type Dictionary, pt } from "../src/i18n/pt.ts";

const others: Record<Exclude<Lang, "pt">, Dictionary> = { en, es, it: italian, fr };

/** Caminho de cada texto do dicionário, para achar o que faltou ou sobrou numa tradução. */
function leaves(value: unknown, path = ""): Map<string, unknown> {
  if (value === null || typeof value !== "object" || value instanceof RegExp) return new Map([[path, value]]);
  return new Map(Object.entries(value).flatMap(([key, child]) => [...leaves(child, path ? `${path}.${key}` : key)]));
}

/** Nomes que são iguais em mais de uma língua. */
const SAME =
  /^(names|top\.project|signature\.links|room\.views|rule\.unitTrick|room\.form\.sectors\.software|sheet\.rows\.(stack|code)|evidence\.guard\.kinds\.inventado|board\.(limit|table)|desk\.risk|align\.risk|room\.queue\.risk|own\.media)/;

describe("traduções", () => {
  const original = leaves(pt);
  for (const [lang, dictionary] of Object.entries(others)) {
    it(`${lang} tem os mesmos textos do português`, () => {
      expect([...leaves(dictionary).keys()].sort()).toEqual([...original.keys()].sort());
    });

    it(`${lang} não deixou frase em português`, () => {
      const copied = [...leaves(dictionary)].filter(
        ([path, text]) => typeof text === "string" && text.length > 14 && !SAME.test(path) && text === original.get(path),
      );
      expect(copied).toEqual([]);
    });
  }

  it("nenhum texto usa travessão de efeito", () => {
    for (const dictionary of [pt, ...Object.values(others)]) {
      const dashed = [...leaves(dictionary)].filter(([, text]) => typeof text === "string" && /[—–]/.test(text));
      expect(dashed).toEqual([]);
    }
  });
});

describe("os erros que o visitante pode provocar", () => {
  const week: Week = { line: "iced", now: 33, change: 12.4, cause: "availability", points: 13.3, delay: 4, exposed: 148_000 };
  for (const [lang, t] of Object.entries({ pt, ...others }) as [Lang, Dictionary][]) {
    it(`a troca de unidade e a conta escondida são barradas em ${lang}`, () => {
      const draft = narrate(week, lang, "x");
      const unit = draft.text.replace(...t.rule.unitTrick);
      expect(unit).not.toBe(draft.text);
      expect(check({ ...draft, text: unit }).map((issue) => issue.kind)).toContain("unit");
      expect(check({ ...draft, text: `${draft.text} ${t.rule.mathTrick}` }).map((issue) => issue.kind)).toContain("math");
    });
  }
});
