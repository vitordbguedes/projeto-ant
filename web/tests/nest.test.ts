import { describe, expect, it } from "vitest";
import {
  baselineOf,
  type DailyPoint,
  decompose,
  detect,
  emptyPool,
  index,
  type Pool,
  pool,
  project,
  rate,
  shift,
  typicalCurve,
} from "../src/core/nest.ts";
import type { Cause } from "../src/core/rules.ts";
import { rules } from "../src/core/rules.ts";

const counts = (total: number, causes: Partial<Record<Cause, number>>): Pool => {
  const base = emptyPool();
  const negative = Object.values(causes).reduce((a, b) => a + b, 0);
  return { ...base, total, negative, causes: { ...base.causes, ...causes } };
};
const day = (at: number, total: number, negative: number): DailyPoint => ({ day: at, ...counts(total, { price: negative }) });
const steady = (days: number) => Array.from({ length: days }, (_, i) => day(i, 100, 20));

describe("índice de detração", () => {
  it("soma as contagens de 7 dias em vez de tirar a média dos percentuais", () => {
    const points = [...Array.from({ length: 6 }, (_, i) => day(i, 100, 10)), day(6, 1000, 500)];
    expect(index(points).at(-1)).toBeCloseTo(35, 10);
    expect(index(points).slice(0, 6)).toEqual([null, null, null, null, null, null]);
  });

  it("não inventa índice num dia sem menção", () => {
    expect(rate(emptyPool())).toBeNull();
  });
});

describe("alarme", () => {
  it("põe o limite a dois desvios do volume do dia", () => {
    // 20% com 100 menções: desvio de 4 pontos, limite em 28. Com 400 menções o desvio cai pela metade.
    expect(detect([...steady(28), day(28, 100, 22)]).limits.at(-1)?.upper).toBeCloseTo(28, 10);
    expect(detect([...steady(28), day(28, 400, 88)]).limits.at(-1)?.upper).toBeCloseTo(24, 10);
  });

  it("não abre com um dia fora e abre no segundo seguido", () => {
    expect(detect([...steady(28), day(28, 100, 35), day(29, 100, 20)]).alerts).toEqual([]);
    const { alerts } = detect([...steady(28), day(28, 100, 35), day(29, 100, 34)]);
    expect(alerts).toMatchObject([{ start: 28, opened: 29 }]);
  });

  it("fecha com três dias de volta ao normal e não deixa a crise virar a nova linha de base", () => {
    const crisis = [28, 29, 30, 31].map((at) => day(at, 100, 40));
    const calm = [32, 33, 34, 35].map((at) => day(at, 100, 20));
    const { alerts, limits } = detect([...steady(28), ...crisis, ...calm]);
    expect(alerts).toMatchObject([{ start: 28, opened: 29, end: 32 }]);
    expect(limits.at(-1)?.center).toBeCloseTo(20, 10);
  });

  it("espera 14 dias de base e um volume mínimo antes de falar", () => {
    expect(detect(steady(rules.nest.minBaseline)).limits.at(-1)?.upper).toBeNull();
    const thin = [28, 29].map((at) => day(at, rules.nest.minMentions - 1, 25));
    expect(detect([...steady(28), ...thin]).alerts).toEqual([]);
  });

  it("alarga o limite quando a linha oscila mais do que o acaso", () => {
    const wild = Array.from({ length: 28 }, (_, i) => day(i, 100, i % 2 ? 32 : 8));
    expect(baselineOf(wild)?.spread).toBeGreaterThan(2.9);
    expect(baselineOf(steady(28))?.spread).toBe(1);
  });
});

describe("causa raiz", () => {
  it("fecha a conta: a soma das causas é a variação do índice", () => {
    const before = counts(200, { price: 20, service: 20 });
    const now = counts(100, { price: 30, service: 5 });
    const parts = decompose(before, now);
    expect(parts[0]).toMatchObject({ cause: "price", points: 20 });
    expect(parts.find((part) => part.cause === "service")?.points).toBe(-5);
    expect(parts.reduce((sum, part) => sum + part.points, 0)).toBeCloseTo((rate(now) ?? 0) - (rate(before) ?? 0), 10);
  });

  it("separa falar pior de falar mais de quem já ia mal", () => {
    const before = { app: counts(100, { digital: 10 }), loja: counts(100, { service: 30 }) };
    const now = { app: counts(100, { digital: 10 }), loja: counts(300, { service: 90 }) };
    const [app, loja] = shift(before, now);
    expect(app).toMatchObject({ rate: 0, mix: -2.5 });
    expect(loja?.rate).toBe(0);
    expect(loja?.mix).toBeCloseTo(7.5, 10);
    const total = pool(Object.values(now));
    expect((app?.mix ?? 0) + (loja?.mix ?? 0)).toBeCloseTo((rate(total) ?? 0) - 20, 10);
  });
});

describe("projeção sem ação", () => {
  const curve = [0.5, 1, 0.8, 0.6, 0.4, 0.2, 0.1, 0, 0, 0];

  it("escala a curva típica pela altura já vista nos dois primeiros dias", () => {
    // Excesso de 5 e 10 pontos contra uma curva de 0,5 e 1: altura 10. Seguem 0,8, 0,6 e assim por diante.
    expect(project(20, [5, 10], curve)).toEqual([28, 26, 24, 22, 21, 20, 20]);
  });

  it("segura a crise no alto enquanto o cronograma diz que a causa continua", () => {
    expect(project(20, [5, 10], curve, 3)).toEqual([30, 30, 30, 28, 26, 24, 22]);
  });

  it("começa na curva combinada e aprende com os alertas encerrados", () => {
    expect(typicalCurve([])).toEqual({ curve: rules.nest.curve, learned: 0 });
    const long = [30, 40, 40, 40, 40, 40, 40, 30].map((negative, i) => day(28 + i, 100, negative));
    const calm = [36, 37, 38].map((at) => day(at, 100, 20));
    const { curve: own, learned } = typicalCurve([detect([...steady(28), ...long, ...calm])]);
    expect(learned).toBe(1);
    expect(own[5]).toBeGreaterThan(rules.nest.curve[5] ?? 1);
  });
});
