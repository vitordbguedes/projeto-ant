import { describe, expect, it } from "vitest";
import { check, type Fact, type Lang, numbersIn } from "../src/core/guard.ts";
import { append, canonical, type Entry, verify } from "../src/core/ledger.ts";
import { narrate, type Week } from "../src/core/week.ts";

const book = (): Entry[] => {
  let ledger: Entry[] = [];
  for (const [day, cost] of [4800, 14_400, 0, 16_800].entries()) {
    ledger = append(ledger, { day, actor: "visitor", kind: "decided", data: { case: `c${day}`, cost } });
  }
  return ledger;
};
const change = (ledger: Entry[], at: number, edit: (entry: Entry) => Entry) =>
  ledger.map((entry, i) => (i === at ? edit(entry) : entry));

describe("livro de auditoria", () => {
  it("confere um livro intacto", () => {
    expect(verify(book())).toEqual({ ok: true });
  });

  it("aponta o registro que teve um número trocado", () => {
    const edited = change(book(), 1, (entry) => ({ ...entry, data: { ...entry.data, cost: 4400 } }));
    expect(verify(edited)).toEqual({ ok: false, seq: 2, reason: "content" });
  });

  it("não aceita refazer só o hash do registro alterado", () => {
    const ledger = book();
    const [, second] = append(ledger.slice(0, 1), { day: 1, actor: "visitor", kind: "decided", data: { case: "c1", cost: 1 } });
    expect(verify(change(ledger, 1, () => second as Entry))).toMatchObject({ ok: false, seq: 3, reason: "link" });
  });

  it("aponta registro apagado e registro fora de ordem", () => {
    const ledger = book();
    expect(verify(ledger.filter((entry) => entry.seq !== 2))).toMatchObject({ ok: false, seq: 3 });
    expect(verify([ledger[1], ledger[0], ledger[2], ledger[3]] as Entry[])).toMatchObject({ ok: false, seq: 2 });
  });

  it("escreve o mesmo conteúdo sempre do mesmo jeito e recusa casa decimal solta", () => {
    expect(canonical({ b: 1, a: ["x", null, true] })).toBe('{"a":["x",null,true],"b":1}');
    expect(() => canonical({ a: 0.1 })).toThrow("casas decimais");
  });
});

const facts: Fact[] = [
  { value: 33, unit: "pct" },
  { value: 12.4, unit: "pts", signed: true },
  { value: 4, unit: "days" },
  { value: 148_000, unit: "brl" },
];
const kinds = (text: string, lang: Lang = "pt") => check({ text, lang, facts }).map((issue) => issue.kind);

describe("conferência de números no texto", () => {
  it("aceita o mesmo número escrito de formas diferentes", () => {
    expect(kinds("O índice subiu 12,4 pontos e está em 33%. Faltam quatro dias e R$ 148 mil.")).toEqual([]);
    expect(kinds("O índice subiu 12 pontos percentuais. A mídia exposta é R$ 148.000,00.")).toEqual([]);
    expect(kinds("The index rose 12.4 points to 33 percent, with R$ 148,000 at risk and four days left.", "en")).toEqual([]);
  });

  it("recusa número inventado, inclusive por extenso", () => {
    expect(kinds("O índice está em 35%.")).toEqual(["number"]);
    expect(kinds("Faltam cinco dias.")).toEqual(["number"]);
  });

  it("não confunde ponto percentual com por cento", () => {
    expect(kinds("O índice subiu 12,4%.")).toEqual(["unit"]);
    expect(kinds("O índice está em 33 pontos.")).toEqual(["unit"]);
  });

  it("recusa direção invertida e conta escondida em palavra", () => {
    expect(kinds("O índice caiu 12,4 pontos.")).toEqual(["direction"]);
    expect(kinds("O índice está em 33%, quase o dobro do normal.")).toEqual(["math"]);
    expect(kinds("The index is at 33%, twice the usual level.", "en")).toEqual(["math"]);
  });

  it("cobra a causa que o código apontou e o tamanho combinado", () => {
    const draft = { text: "O índice está em 33%.", lang: "pt" as const, facts, mention: ["falta de produto"], maxWords: 3 };
    expect(check(draft).map((issue) => issue.kind)).toEqual(["missing", "length"]);
  });

  it("não vê número dentro de outra palavra", () => {
    expect(numbersIn("O milho custou caro e a mídia parou.", "pt")).toEqual([]);
  });
});

describe("resumo escrito por código", () => {
  const weeks: Week[] = [
    { line: "iced", now: 33, change: 12.4, cause: "availability", points: 13.3, delay: 4, exposed: 148_000 },
    { line: "iced", now: 19, change: -1, cause: "price", points: 0.8, delay: 1, exposed: 6_286 },
    { line: "iced", now: 21, change: 0, cause: "message", points: 1, delay: 0, exposed: 0 },
  ];
  for (const lang of ["pt", "en", "es", "it", "fr"] as const) {
    it(`passa na própria conferência em ${lang}`, () => {
      for (const week of weeks) {
        const draft = narrate(week, lang, "Café");
        expect(draft.text).not.toContain("{");
        expect(check(draft)).toEqual([]);
      }
    });
  }
});
