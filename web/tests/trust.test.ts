import { describe, expect, it } from "vitest";
import type { Source } from "../src/core/rules.ts";
import {
  calibrated,
  confidence,
  delivered,
  effect,
  type Measured,
  priority,
  ranking,
  recordOf,
  repeated,
  suggested,
  wilson,
} from "../src/core/trust.ts";

const history = (source: Source, hits: number, misses: number): Measured[] => [
  ...Array.from({ length: hits }, () => ({ source, estimate: 10, actual: 10 })),
  ...Array.from({ length: misses }, () => ({ source, estimate: 10, actual: 0 })),
];

describe("acerto e intervalo", () => {
  it("conta como acerto quem entrega 70% do que prometeu", () => {
    expect(delivered(10, 7)).toBe(true);
    expect(delivered(10, 6.9)).toBe(false);
  });

  it("dá o intervalo de Wilson de 90%", () => {
    const [low, high] = wilson(8, 10);
    expect(low).toBeCloseTo(0.5408, 4);
    expect(high).toBeCloseTo(0.9314, 4);
    expect(wilson(0, 0)).toEqual([0, 1]);
  });

  it("não deixa duas de duas passar na frente de seis de sete", () => {
    const order = ranking([...history("sales", 2, 0), ...history("schedule", 6, 1)]).map((item) => item.source);
    expect(order.indexOf("schedule")).toBeLessThan(order.indexOf("sales"));
  });

  it("diz quando ainda não dá para dizer", () => {
    expect(confidence(recordOf("sales", history("sales", 2, 0)))).toBe("few");
    expect(confidence(recordOf("sales", history("sales", 9, 1)))).toBe("good");
    expect(confidence(recordOf("sales", history("sales", 1, 9)))).toBe("weak");
    expect(confidence(recordOf("sales", history("sales", 3, 3)))).toBe("mixed");
  });
});

describe("fila", () => {
  it("prioriza por impacto dividido por esforço", () => {
    expect(priority(4, 2)).toBe(20);
    expect(priority(5, 4)).toBe(12.5);
  });

  it("desconta da promessa o que a fonte costuma deixar de entregar", () => {
    // Três medições com peso igual ao da partida: (3 + 0) ÷ (3 + 3) = metade.
    const record = recordOf("agency", history("agency", 0, 3));
    expect(record.delivery).toBe(0.5);
    expect(calibrated(8, record)).toBe(4);
  });

  it("muda a sugestão quando a fonte da primeira opção perde crédito", () => {
    const options = [
      { id: "a", source: "agency" as const, impact: 4, effort: 2 },
      { id: "b", source: "desk" as const, impact: 5, effort: 3 },
    ];
    expect(suggested(options, [])?.id).toBe("a");
    expect(suggested(options, history("agency", 0, 3))?.id).toBe("b");
  });
});

describe("medição", () => {
  it("compara o que aconteceu com a projeção registrada antes, e não com o pico", () => {
    expect(effect([30, 28, 26, 24, 22, 20, 18], 20)).toBeCloseTo(4, 10);
  });

  it("avisa quando a mesma recomendação volta sem dado novo", () => {
    const before = [{ id: "1", key: "beans|price", day: 10, evidence: 24 }];
    expect(repeated(before, { id: "2", key: "beans|price", day: 30, evidence: 25 })?.id).toBe("1");
    expect(repeated(before, { id: "2", key: "beans|price", day: 30, evidence: 28 })).toBeUndefined();
    expect(repeated(before, { id: "2", key: "beans|price", day: 39, evidence: 24 })).toBeUndefined();
    expect(repeated(before, { id: "2", key: "beans|service", day: 30, evidence: 24 })).toBeUndefined();
  });
});
