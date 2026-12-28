import { describe, expect, it } from "vitest";
import { type Campaign, disagreements, exposed, impact, order, risk, schedule, type Task } from "../src/core/align.ts";

/** Rede feita à mão: A libera B e C, e D espera as duas. O caminho longo é A, B, D. */
const tasks = (): Task[] => [
  { id: "A", team: "marketing", days: 3, after: [] },
  { id: "B", team: "agency", days: 4, after: ["A"] },
  { id: "C", team: "crm", days: 2, after: ["A"] },
  { id: "D", team: "legal", days: 5, after: ["B", "C"] },
];
const campaign = (change: Partial<Campaign> = {}): Campaign => ({
  id: "x",
  name: "Teste",
  media: "tv",
  line: "beans",
  start: 10,
  launch: 22,
  flight: 14,
  booked: 140_000,
  tasks: tasks(),
  ...change,
});

describe("caminho crítico", () => {
  it("monta o plano pelas durações combinadas", () => {
    const { slots, end, delay, path } = schedule(campaign(), 10);
    expect(slots.map((slot) => slot.plan)).toEqual([
      [10, 13],
      [13, 17],
      [13, 15],
      [17, 22],
    ]);
    expect({ end, delay, path }).toEqual({ end: 22, delay: 0, path: ["A", "B", "D"] });
  });

  it("empurra a entrada no ar quando uma tarefa do caminho atrasa e mostra a folga das outras", () => {
    const late = campaign();
    late.tasks[0] = { id: "A", team: "marketing", days: 3, after: [], started: 10, finished: 14 };
    const { slots, delay } = schedule(late, 14);
    expect(delay).toBe(1);
    expect(slots.find((slot) => slot.id === "C")?.slack).toBe(2);
    expect(slots.find((slot) => slot.id === "B")).toMatchObject({ slack: 0, late: 1, critical: true });
  });

  it("usa o que o time diz que falta para uma tarefa em andamento", () => {
    const running = campaign();
    running.tasks[0] = { id: "A", team: "marketing", days: 3, after: [], started: 10, finished: 13 };
    running.tasks[1] = { id: "B", team: "agency", days: 4, after: ["A"], started: 13, remaining: 6 };
    expect(schedule(running, 15)).toMatchObject({ end: 26, delay: 4 });
  });

  it("diz quem é atingido por um atraso e em quantos dias", () => {
    expect(impact(campaign(), 10, "C", 3)).toEqual({
      end: 1,
      delay: 1,
      exposed: 10_000,
      moved: [{ id: "D", team: "legal", days: 1 }],
    });
    expect(impact(campaign(), 10, "C", 2)).toMatchObject({ end: 0, moved: [] });
  });

  it("recusa cronograma com ciclo ou com dependência que não existe", () => {
    const [a, b] = tasks();
    if (!a || !b) throw new Error("rede de teste incompleta");
    expect(() => order([{ ...a, after: ["B"] }, b])).toThrow("circular");
    expect(() => order([{ ...a, after: ["Z"] }])).toThrow("Z");
  });
});

describe("dinheiro e risco", () => {
  it("cobra a verba diária por dia de atraso, até o fim da veiculação", () => {
    expect(exposed(campaign(), 4)).toBe(40_000);
    expect(exposed(campaign(), 90)).toBe(140_000);
  });

  it("calcula o score com os pesos da fórmula aberta", () => {
    // 4 de 6 dias = 66,7 × 0,40; TV = 92 × 0,35; faltam 9 de 30 dias = 70 × 0,25. Soma 76,4.
    const score = risk({ delay: 4, media: "tv", daysToLaunch: 9 });
    expect(score).toMatchObject({ channel: 92, deadline: 70, score: 76, level: "critical" });
    expect(score.delay).toBeCloseTo(66.67, 2);
  });

  it("satura as três partes entre 0 e 100", () => {
    expect(risk({ delay: 60, media: "social", daysToLaunch: -5 })).toMatchObject({ delay: 100, deadline: 100, score: 81 });
    expect(risk({ delay: 0, media: "social", daysToLaunch: 45 })).toMatchObject({
      delay: 0,
      deadline: 0,
      score: 16,
      level: "low",
    });
  });
});

describe("desalinhamento", () => {
  it("aponta quem diz no prazo enquanto depende de quem já avisou que atrasou", () => {
    const split = campaign();
    split.tasks[0] = { id: "A", team: "marketing", days: 3, after: [], started: 10, remaining: 3, report: "late" };
    split.tasks[1] = { id: "B", team: "agency", days: 4, after: ["A"], report: "on_time" };
    split.tasks[2] = { id: "C", team: "crm", days: 2, after: ["A"], report: "waiting" };
    expect(disagreements(split, 13)).toEqual([{ upstream: "A", downstream: "B", days: 3 }]);
  });
});
