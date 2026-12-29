import { describe, expect, it } from "vitest";
import { NONE } from "../src/core/desk.ts";
import { rate } from "../src/core/nest.ts";
import { replay } from "../src/sim/operation.ts";
import { preset, TODAY } from "../src/sim/presets.ts";
import { heat } from "../src/ui/scene/engine.ts";
import { bitsOf, sceneOf } from "../src/ui/scene/model.ts";

const view = { campaign: "gelado", line: "iced", from: TODAY - 18, to: TODAY + 18 };
const opening = replay(preset("cafe-serra"), TODAY, []);
const scene = sceneOf(opening.view(), { ...view, ahead: opening.ahead(`align:gelado:${TODAY}`) });

describe("cena da primeira tela", () => {
  it("mostra o atraso na ordem em que ele chega: jurídico, peças, estoque", () => {
    const late = scene.tasks.filter((task) => task.late > 0);
    expect(late.find((task) => task.wave === 0)?.id).toBe("legal");
    for (const link of scene.links) {
      const from = scene.tasks.find((task) => task.id === link.from);
      const to = scene.tasks.find((task) => task.id === link.to);
      expect(to?.wave).toBeGreaterThan(from?.wave ?? Infinity);
    }
  });

  it("não mostra dia que ainda não aconteceu e as causas somam o índice do dia", () => {
    expect(scene.days.at(-1)?.day).toBe(TODAY);
    expect(scene.days[0]?.day).toBe(view.from);
    for (const { value, causes } of scene.days) {
      expect(causes.reduce((sum, cause) => sum + cause.points, 0)).toBeCloseTo(value, 6);
    }
    expect(rate({ total: 0, positive: 0, negative: 0, causes: {} as never })).toBeNull();
  });

  it("todo registro do livro está na cena, no período ou no arquivo", () => {
    expect(scene.records.length + scene.archived).toBe(opening.view().ledger.length);
  });

  it("a decisão de quem visita muda a cena: o registro aparece e o atraso encolhe", () => {
    const at = (option: string) => {
      const choice = { id: `align:gelado:${TODAY}`, day: TODAY, option };
      return sceneOf(replay(preset("cafe-serra"), TODAY + 1, [choice]).view(), view);
    };
    const acted = at("fasttrack");
    const waited = at(NONE);
    const stock = (result: typeof acted) => result.tasks.find((task) => task.id === "stock")?.late ?? 0;
    expect(stock(acted)).toBeLessThan(stock(waited));
    expect(acted.records.some((record) => record.kind === "decided" && record.floor === "align")).toBe(true);
  });

  it("grava o hash inteiro na placa, bit a bit", () => {
    const bits = bitsOf(`8f${"0".repeat(62)}`);
    expect(bits).toHaveLength(256);
    expect(bits.slice(0, 8)).toEqual([true, false, false, false, true, true, true, true]);
  });

  it("esquenta a cor conforme o índice sobe", () => {
    const red = [0, 0.35, 0.62, 0.82, 1].map((share) => heat(share).r);
    expect([...red.slice(0, 3)]).toEqual([...red.slice(0, 3)].sort((a, b) => a - b));
    expect(heat(1).b).toBeLessThan(heat(0).b);
    expect(heat(2).equals(heat(1))).toBe(true);
  });
});
