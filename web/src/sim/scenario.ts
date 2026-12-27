import type { Task } from "../core/align.ts";
import type { Cause, Media, Source } from "../core/rules.ts";
import { between, chance, pick, type Random, stream, whole } from "./rng.ts";

export type Sector = "food" | "delivery" | "retail" | "bank" | "fitness" | "beauty" | "auto" | "software";
export type Size = "small" | "medium" | "large";

export interface Share {
  id: string;
  weight: number;
  /** Quanto o grupo é mais negativo (acima de 1) ou menos negativo que a média. */
  tilt: number;
}

export interface Company {
  name: string;
  sector: Sector;
  /** Menções por dia. */
  volume: number;
  /** Proporção de menções negativas num dia comum. */
  negative: number;
  contingency: number;
  lines: Share[];
  channels: Share[];
  causes: Partial<Record<Cause, number>>;
}

export type NetworkId = "launch" | "creators" | "performance" | "store";

export interface PlannedCampaign {
  id: string;
  /** Chave do nome, traduzida na tela. */
  name: string;
  network: NetworkId;
  media: Media;
  line: string;
  start: number;
  flight: number;
  booked: number;
  /** Dias a mais que cada tarefa vai levar de verdade. A tela nunca vê isto, só o que os times relatam. */
  slips: Record<string, number>;
  /** Times que só avisam do atraso depois que o prazo passou. */
  silent: string[];
}

export interface PlannedEvent {
  start: number;
  line: string;
  cause: Cause;
  /** Quanto a proporção de negativas sobe no auge, de 0 a 1. */
  size: number;
  /** Dias em que a causa continua de pé antes de a conversa esfriar. */
  hold: number;
  /** Quanto demora para esfriar, em dias. */
  fade: number;
  /** Multiplicador de volume no auge. */
  volume: number;
}

export interface Scenario {
  seed: string;
  company: Company;
  /** Data do dia 0. Sempre uma segunda-feira, para a semana do simulador bater com a do calendário. */
  day0: string;
  /** Dia em que o visitante assume. Antes dele quem decide é o time simulado. */
  today: number;
  campaigns: PlannedCampaign[];
  events: PlannedEvent[];
  /** Chance de cada fonte acertar. É a verdade que o Trust tenta descobrir só pelas medições. */
  reliability: Record<Source, number>;
}

const task = (id: string, team: Task["team"], days: number, ...after: string[]): Task => ({ id, team, days, after });

/** Redes de tarefas por tipo de campanha. A última dependência de todas é a entrada no ar. */
export const NETWORKS: Record<NetworkId, readonly Task[]> = {
  launch: [
    task("brief", "marketing", 3),
    task("creative", "agency", 6, "brief"),
    task("page", "ecommerce", 4, "creative"),
    task("legal", "legal", 4, "creative"),
    task("crm", "crm", 3, "legal"),
    task("assets", "agency", 5, "legal"),
    task("stock", "trade", 9, "legal"),
  ],
  creators: [
    task("brief", "marketing", 3),
    task("casting", "agency", 5, "brief"),
    task("kit", "trade", 4, "casting"),
    task("legal", "legal", 4, "casting"),
    task("page", "ecommerce", 3, "legal"),
    task("content", "agency", 6, "legal", "kit"),
  ],
  performance: [
    task("brief", "marketing", 2),
    task("creative", "agency", 4, "brief"),
    task("crm", "crm", 3, "creative"),
    task("page", "ecommerce", 3, "creative"),
    task("legal", "legal", 2, "creative"),
    task("assets", "agency", 3, "legal"),
  ],
  store: [
    task("brief", "marketing", 2),
    task("deal", "trade", 6, "brief"),
    task("creative", "agency", 4, "brief"),
    task("legal", "legal", 3, "creative"),
    task("assets", "agency", 4, "legal"),
    task("stock", "trade", 5, "deal"),
  ],
};

export const networkDays = (id: NetworkId): number => {
  const finish = new Map<string, number>();
  for (const item of NETWORKS[id]) {
    finish.set(item.id, Math.max(0, ...item.after.map((dep) => finish.get(dep) ?? 0)) + item.days);
  }
  return Math.max(...finish.values());
};

const MEDIA_OF: Record<NetworkId, readonly Media[]> = {
  launch: ["tv", "ooh"],
  creators: ["creators"],
  performance: ["digital", "social"],
  store: ["store"],
};

/** Chance de atraso e tamanho máximo, por área. São hipóteses do simulador, não medições. */
const SLIP: Record<Task["team"], { chance: number; max: number; silent: number }> = {
  marketing: { chance: 0.12, max: 2, silent: 0.2 },
  agency: { chance: 0.3, max: 3, silent: 0.35 },
  legal: { chance: 0.42, max: 6, silent: 0.5 },
  trade: { chance: 0.28, max: 4, silent: 0.45 },
  ecommerce: { chance: 0.2, max: 3, silent: 0.3 },
  crm: { chance: 0.15, max: 2, silent: 0.3 },
};

export const CHANNEL_TILT: Record<string, number> = {
  instagram: 0.8,
  tiktok: 0.75,
  x: 1.15,
  youtube: 0.7,
  complaints: 3.2,
  reviews: 1.3,
  desk: 1.5,
};

export const SECTORS: Record<Sector, { lines: string[]; causes: Partial<Record<Cause, number>> }> = {
  food: { lines: ["beans", "ground", "iced"], causes: { availability: 5, price: 4, quality: 3, message: 2, service: 1 } },
  delivery: { lines: ["restaurants", "grocery", "pharmacy"], causes: { delivery: 6, digital: 3, service: 3, price: 2, message: 1 } },
  retail: { lines: ["stores", "online", "card"], causes: { availability: 4, price: 4, service: 3, delivery: 3, digital: 1 } },
  bank: { lines: ["account", "card", "credit"], causes: { digital: 5, service: 4, price: 3, message: 1 } },
  fitness: { lines: ["gyms", "plans", "app"], causes: { service: 5, quality: 3, price: 3, digital: 2, message: 1 } },
  beauty: { lines: ["skincare", "makeup", "hair"], causes: { quality: 5, price: 3, delivery: 3, message: 2, service: 1 } },
  auto: { lines: ["cars", "services", "parts"], causes: { quality: 5, service: 4, price: 3, availability: 2 } },
  software: { lines: ["core", "mobile", "support"], causes: { digital: 6, service: 4, price: 2, quality: 1, message: 1 } },
};

export const SIZES: Record<Size, { volume: number; contingency: number; booked: number }> = {
  small: { volume: 260, contingency: 30_000, booked: 60_000 },
  medium: { volume: 1_100, contingency: 120_000, booked: 420_000 },
  large: { volume: 6_800, contingency: 700_000, booked: 2_400_000 },
};

export function drawCampaign(random: Random, id: string, start: number, line: string, booked: number): PlannedCampaign {
  const network = pick(random, ["launch", "creators", "performance", "store"] as const);
  const slips: Record<string, number> = {};
  const silent: string[] = [];
  for (const item of NETWORKS[network]) {
    const odds = SLIP[item.team];
    if (chance(random, odds.chance)) slips[item.id] = whole(random, 1, odds.max);
    if (chance(random, odds.silent)) silent.push(item.id);
  }
  const share = { launch: 1, creators: 0.35, performance: 0.3, store: 0.45 }[network];
  const cost = Math.round((booked * share * between(random, 0.7, 1.3)) / 1000) * 1000;
  return {
    id,
    name: `${network}_${whole(random, 1, 3)}`,
    network,
    media: pick(random, MEDIA_OF[network]),
    line,
    start,
    flight: 14,
    booked: cost,
    slips,
    silent,
  };
}

export function drawEvent(random: Random, start: number, company: Company): PlannedEvent {
  const causes = Object.entries(company.causes) as [Cause, number][];
  const weighted = causes.flatMap(([cause, weight]) => Array.from({ length: weight }, () => cause));
  return {
    start,
    line: pick(random, company.lines).id,
    cause: pick(random, weighted),
    size: between(random, 0.07, 0.24),
    hold: whole(random, 0, 3),
    fade: between(random, 3, 7),
    volume: between(random, 1.2, 3.2),
  };
}

export function drawReliability(random: Random): Record<Source, number> {
  const odds = () => Math.round(between(random, 0.35, 0.9) * 100) / 100;
  return { schedule: odds(), sales: odds(), listening: odds(), desk: odds(), agency: odds() };
}

/** Segunda-feira, 8 de junho de 2026. A data é fixa para a mesma semente dar sempre a mesma operação. */
export const DAY0 = "2026-06-08";

/** Monta uma operação inteira a partir da empresa e de uma semente. */
export function draw(company: Company, seed: string, today: number, until: number): Scenario {
  const random = stream(seed, "scenario");
  const events: PlannedEvent[] = [];
  for (let day = whole(random, 16, 34); day < until; day += whole(random, 13, 30)) events.push(drawEvent(random, day, company));
  const campaigns: PlannedCampaign[] = [];
  let line = 0;
  for (let day = whole(random, 4, 12); day < until - 8; day += whole(random, 9, 17)) {
    const target = company.lines[line++ % company.lines.length]?.id ?? "";
    const booked = company.contingency * 3.6;
    campaigns.push(drawCampaign(random, `c${campaigns.length + 1}`, day, target, booked));
  }
  return { seed, company, day0: DAY0, today, campaigns, events, reliability: drawReliability(random) };
}

export function companyOf(
  input: { name: string; sector: Sector; size: Size; channels: string[]; negative?: number },
  seed: string,
): Company {
  const random = stream(seed, "company");
  const size = SIZES[input.size];
  const sector = SECTORS[input.sector];
  return {
    name: input.name,
    sector: input.sector,
    volume: size.volume,
    negative: input.negative ?? 0.17,
    contingency: size.contingency,
    lines: sector.lines.map((id, i) => ({ id, weight: [0.45, 0.32, 0.23][i] ?? 0.2, tilt: between(random, 0.8, 1.25) })),
    channels: input.channels.map((id, i) => ({ id, weight: 1 / (i + 1.6), tilt: CHANNEL_TILT[id] ?? 1 })),
    causes: sector.causes,
  };
}
