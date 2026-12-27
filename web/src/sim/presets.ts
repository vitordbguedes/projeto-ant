import { type Company, companyOf, draw, type PlannedCampaign, type PlannedEvent, type Scenario } from "./scenario.ts";

export type PresetId = "cafe-serra" | "rota-delivery" | "banco-ambar";
export const PRESETS: readonly PresetId[] = ["cafe-serra", "rota-delivery", "banco-ambar"];

/** Seis meses de histórico antes de o visitante assumir e três meses para ele jogar. */
export const TODAY = 182;
export const LAST_DAY = 273;

/**
 * Café Serra tem o começo sorteado e as semanas em volta de hoje escritas à mão: é o caso que abre o site.
 * O lançamento do café gelado depende do jurídico, que deveria liberar hoje e vai levar mais quatro dias.
 */
function cafeSerra(): Scenario {
  const seed = "cafe-serra-48";
  const channels = ["instagram", "tiktok", "x", "complaints", "desk"];
  const company = companyOf({ name: "Café Serra", sector: "food", size: "medium", channels, negative: 0.16 }, seed);
  const drawn = draw(company, seed, TODAY, LAST_DAY);
  const none = { slips: {}, silent: [], flight: 14 };
  const campaigns: PlannedCampaign[] = [
    {
      ...none,
      id: "loja",
      name: "store_2",
      network: "store",
      media: "store",
      line: "ground",
      start: TODAY - 58,
      booked: 150_000,
      slips: { deal: 3, stock: 1 },
      silent: ["deal"],
    },
    {
      ...none,
      id: "criadores",
      name: "creators_1",
      network: "creators",
      media: "creators",
      line: "beans",
      start: TODAY - 38,
      booked: 124_000,
      slips: { legal: 3 },
    },
    {
      ...none,
      id: "gelado",
      name: "launch_1",
      network: "launch",
      media: "tv",
      line: "iced",
      start: TODAY - 13,
      booked: 518_000,
      slips: { legal: 4 },
      silent: ["legal"],
    },
    {
      ...none,
      id: "verao",
      name: "performance_1",
      network: "performance",
      media: "social",
      line: "beans",
      start: TODAY - 6,
      booked: 88_000,
      slips: { page: 1 },
    },
  ];
  const events: PlannedEvent[] = [
    { start: TODAY - 47, line: "ground", cause: "quality", size: 0.16, hold: 1, fade: 5, volume: 1.8 },
    { start: TODAY - 24, line: "beans", cause: "price", size: 0.14, hold: 2, fade: 4.5, volume: 1.6 },
  ];
  const outside = (start: number) => start < TODAY - 76 || start > TODAY + 9;
  return {
    ...drawn,
    campaigns: [...drawn.campaigns.filter((item) => outside(item.start)), ...campaigns],
    events: [...drawn.events.filter((item) => outside(item.start - 12)), ...events],
    reliability: { schedule: 0.82, sales: 0.74, listening: 0.5, desk: 0.62, agency: 0.4 },
  };
}

const drawn = (company: Company, seed: string): Scenario => draw(company, seed, TODAY, LAST_DAY);

export function preset(id: PresetId): Scenario {
  if (id === "cafe-serra") return cafeSerra();
  if (id === "rota-delivery") {
    const channels = ["x", "instagram", "complaints", "reviews", "desk"];
    return drawn(companyOf({ name: "Rota Delivery", sector: "delivery", size: "large", channels, negative: 0.24 }, id), id);
  }
  const channels = ["complaints", "x", "reviews", "desk", "instagram"];
  return drawn(companyOf({ name: "Banco Âmbar", sector: "bank", size: "large", channels, negative: 0.21 }, id), id);
}
