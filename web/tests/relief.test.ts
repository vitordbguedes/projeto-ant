import { describe, expect, it } from "vitest";
import { schedule } from "../src/core/align.ts";
import { replay } from "../src/sim/operation.ts";
import { preset, TODAY } from "../src/sim/presets.ts";
import {
  buildModel,
  dayX,
  LOOP,
  momentAt,
  paintOrder,
  place,
  project,
  reach,
  SIZE,
  STILL,
  sheetOf,
  toScreen,
} from "../src/ui/relief.ts";

/** O caso que abre o site: o jurídico do café gelado precisa de mais quatro dias. */
const launch = replay(preset("cafe-serra"), TODAY, [])
  .view()
  .campaigns.find((item) => item.id === "gelado");
if (!launch) throw new Error("o lançamento do café gelado sumiu do cenário");
const plan = schedule(launch, TODAY);
const model = buildModel(launch, plan, TODAY);
const sheet = sheetOf(model);

describe("maquete do cronograma", () => {
  it("põe um time por faixa, na ordem em que entram no trabalho", () => {
    expect(model.teams).toEqual(["marketing", "agency", "ecommerce", "legal", "crm", "trade"]);
    expect(model.cause).toBe("legal");
    expect(model.last).toBe("stock");
  });

  it("divide a tarefa em andamento no que foi feito e no que falta", () => {
    const legal = model.blocks.filter((block) => block.task === "legal");
    expect(legal.map(({ plan, forecast, done }) => ({ plan, forecast, done }))).toEqual([
      { plan: [178, 182], forecast: [178, 182], done: true },
      { plan: [182, 182], forecast: [182, 186], done: false },
    ]);
  });

  it("faz o atraso chegar primeiro em quem atrasou e depois em quem depende", () => {
    const wave = Object.fromEntries(model.blocks.map((block) => [block.task, block.wave]));
    expect(wave).toMatchObject({ legal: 0, crm: 1, assets: 1, stock: 1 });
    expect(model.waves).toBe(2);
    expect(reach(0.3, 1, model.waves)).toBe(0);
    expect(reach(0.3, 0, model.waves)).toBeGreaterThan(0);
    expect(reach(1, 1, model.waves)).toBe(1);
  });

  it("sai do plano e chega à previsão, subindo na medida dos dias de atraso", () => {
    const flat = place(model, sheet, 0);
    const relief = place(model, sheet, 1);
    const stock = (placed: typeof flat) => placed.find((item) => item.block.task === "stock");
    expect(stock(flat)).toMatchObject({ x0: dayX(sheet, 182), x1: dayX(sheet, 191), height: SIZE.base });
    expect(stock(relief)).toMatchObject({ x0: dayX(sheet, 186), x1: dayX(sheet, 195), height: SIZE.base + 4 * SIZE.lift });
    // O que falta do jurídico não existe no plano: ele deveria liberar hoje.
    expect(flat.filter((item) => item.block.task === "legal")).toHaveLength(1);
    for (const item of relief.filter((other) => other.block.late === 0)) expect(item.height).toBe(SIZE.base);
  });

  it("encaixa a folha inteira na tela, de cima e de lado", () => {
    for (const tilt of [0, 0.5, 1]) {
      const camera = { tilt, width: 800, height: 360, top: 36 };
      const projection = project(sheet, camera);
      const corners = [
        toScreen(projection, 0, 0, tilt === 0 ? 0 : sheet.peak),
        toScreen(projection, sheet.width, 0, tilt === 0 ? 0 : sheet.peak),
        toScreen(projection, sheet.width, sheet.depth, -SIZE.slab),
        toScreen(projection, 0, sheet.depth, -SIZE.slab),
      ];
      for (const [x, y] of corners) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(camera.width);
        expect(y).toBeGreaterThanOrEqual(camera.top);
        expect(y).toBeLessThanOrEqual(camera.height);
      }
    }
  });

  it("gira com o ponteiro em torno do centro, sem mudar de tamanho nem sair da tela", () => {
    const camera = { tilt: 1, width: 800, height: 360, top: 36 };
    const still = project(sheet, camera);
    const middle = (projection: typeof still) => toScreen(projection, sheet.width / 2, sheet.depth / 2);
    const reach = (3 * Math.PI) / 180;
    for (const lean of [
      { tilt: 0.07, turn: reach },
      { tilt: -0.07, turn: -reach },
      { tilt: 0.07, turn: -reach },
      { tilt: -0.07, turn: reach },
    ]) {
      const leaned = project(sheet, { ...camera, lean });
      expect(Math.hypot(leaned.plane[0], leaned.plane[2])).toBeCloseTo(Math.hypot(still.plane[0], still.plane[2]), 6);
      expect(middle(leaned)[0]).toBeCloseTo(middle(still)[0], 6);
      expect(middle(leaned)[1]).toBeCloseTo(middle(still)[1], 6);
      for (const [x, y, z] of [
        [0, 0, sheet.peak],
        [sheet.width, 0, sheet.peak],
        [sheet.width, sheet.depth, -SIZE.slab],
        [0, sheet.depth, -SIZE.slab],
      ] as const) {
        const [px, py] = toScreen(leaned, x, y, z);
        expect(px).toBeGreaterThanOrEqual(0);
        expect(px).toBeLessThanOrEqual(camera.width);
        expect(py).toBeGreaterThanOrEqual(0);
        expect(py).toBeLessThanOrEqual(camera.height);
      }
    }
  });

  it("pinta do fundo para a frente", () => {
    const projection = project(sheet, { tilt: 1, width: 800, height: 360, top: 36 });
    const rows = paintOrder(place(model, sheet, 1), projection).map((item) => item.block.row);
    expect(rows).toEqual([...rows].sort((a, b) => a - b));
  });

  it("dá a volta inteira e, parada, mostra o atraso inteiro de lado", () => {
    expect(momentAt(0)).toEqual({ tilt: 0, share: 0 });
    expect(momentAt(LOOP)).toEqual(momentAt(0));
    expect(momentAt(2600 + 900 + 3600 + 1000)).toEqual({ tilt: 1, share: 1 });
    expect(STILL).toEqual({ tilt: 1, share: 1 });
  });
});
