import { describe, expect, it } from "vitest";
import { NONE } from "../src/core/desk.ts";
import { verify } from "../src/core/ledger.ts";
import { replay, run } from "../src/sim/operation.ts";
import { PRESETS, preset, TODAY } from "../src/sim/presets.ts";

const cafe = preset("cafe-serra");
const launch = { id: `align:gelado:${TODAY}`, day: TODAY };

describe("operação simulada", () => {
  it("dá sempre a mesma operação para a mesma semente", () => {
    for (const id of PRESETS) {
      const [a, b] = [replay(preset(id), TODAY, []).view(), replay(preset(id), TODAY, []).view()];
      expect(a.ledger.at(-1)?.hash).toBe(b.ledger.at(-1)?.hash);
      expect(a.mentions).toEqual(b.mentions);
      expect(verify(a.ledger)).toEqual({ ok: true });
    }
  });

  it("nunca decide pelo visitante", () => {
    const world = replay(cafe, TODAY + 10, []);
    expect(world.pending.map((item) => item.id)).toContain(launch.id);
    expect(world.cases.filter((item) => item.opened >= TODAY && item.decision)).toEqual([]);
  });

  it("refaz a mesma história a partir das escolhas", () => {
    const live = run(cafe, TODAY + 17, (item) => item.options[0]?.id ?? NONE);
    expect(replay(cafe, TODAY + 17, live.choices).view().ledger).toEqual(live.view().ledger);
  });

  it("isola o efeito da decisão: antes dela as duas operações são idênticas", () => {
    const acts = replay(cafe, TODAY + 17, [{ ...launch, option: "fasttrack" }]).view();
    const waits = replay(cafe, TODAY + 17, [{ ...launch, option: NONE }]).view();
    const history = (snapshot: typeof acts) => snapshot.mentions.filter((row) => row.day <= TODAY);
    expect(history(acts)).toEqual(history(waits));
    expect(acts.mentions).not.toEqual(waits.mentions);
  });
});

describe("a história que abre o site", () => {
  const aired = (option: string) => {
    const { ledger, cases } = replay(cafe, TODAY + 17, [{ ...launch, option }]).view();
    const entry = ledger.find((item) => item.kind === "aired" && item.data["campaign"] === "gelado");
    return {
      empty: entry?.data["days_without_stock"],
      alarm: cases.some((item) => item.module === "nest" && item.opened > TODAY),
    };
  };

  it("liga o atraso de uma área à reclamação em outra", () => {
    expect(aired(NONE)).toEqual({ empty: 4, alarm: true });
    expect(aired("split")).toEqual({ empty: 3, alarm: true });
    expect(aired("fasttrack")).toEqual({ empty: 1, alarm: false });
  });

  it("usa a data do estoque para dizer quanto a falta de produto ainda dura", () => {
    const world = replay(cafe, TODAY + 10, [{ ...launch, option: NONE }]);
    const item = world.pending.find((other) => other.module === "nest" && other.line === "iced");
    const ahead = world.ahead(item?.id ?? "");
    // Faltam 3 dias para o produto chegar: a projeção fica no alto por 3 dias e só depois desce.
    expect(ahead[0]).toBe(ahead[2]);
    expect(ahead[3]).toBeLessThan(ahead[2] ?? 0);
  });
});
