import type { Choice } from "../sim/operation.ts";
import { LAST_DAY, PRESETS, type PresetId, preset, TODAY } from "../sim/presets.ts";
import { CHANNEL_TILT, companyOf, draw, type Scenario, SECTORS, type Sector, SIZES, type Size } from "../sim/scenario.ts";

export const VIEWS = ["sala", "align", "nest", "trust", "livro"] as const;
export type View = (typeof VIEWS)[number];

/** Empresa montada por quem visita. A operação é sorteada a partir destes campos, sem buscar nada de fora. */
export interface CustomCompany {
  name: string;
  sector: Sector;
  size: Size;
  channels: string[];
}

/** Tudo que é preciso para refazer uma operação: a empresa, o dia e as decisões. */
export interface Setup {
  company: PresetId | CustomCompany;
  day: number;
  choices: Choice[];
}

export const CHANNELS = Object.keys(CHANNEL_TILT);
const NAME_LIMIT = 40;

export function scenarioOf(company: Setup["company"]): Scenario {
  if (typeof company === "string") return preset(company);
  const { name, sector, size, channels } = company;
  const seed = [name, sector, size, ...channels].join("|");
  return draw(companyOf({ name, sector, size, channels }, seed), seed, TODAY, LAST_DAY);
}

export function toHash(view: View, { company, day, choices }: Setup): string {
  const query = new URLSearchParams();
  if (typeof company === "string") query.set("empresa", company);
  else {
    query.set("nome", company.name);
    query.set("setor", company.sector);
    query.set("porte", company.size);
    query.set("canais", company.channels.join(" "));
  }
  if (day !== TODAY) query.set("dia", String(day));
  if (choices.length > 0)
    query.set("decisoes", choices.map((choice) => `${choice.id}~${choice.day}~${choice.option}`).join(" "));
  return `#operacao/${view}?${query}`;
}

/** Lê o endereço. Campo que não existe ou não faz sentido cai no valor padrão, para um link cortado ainda abrir. */
export function fromHash(hash: string): { view: View; setup: Setup } {
  const [path = "", search = ""] = hash.split("?");
  const query = new URLSearchParams(search);
  const view = VIEWS.find((item) => item === path.split("/")[1]) ?? "sala";
  const day = Number(query.get("dia"));
  const choices = (query.get("decisoes") ?? "").split(" ").flatMap((item): Choice[] => {
    const [id, on, option] = item.split("~");
    return id && option && Number.isInteger(Number(on)) ? [{ id, day: Number(on), option }] : [];
  });
  return {
    view,
    setup: {
      company: companyFrom(query),
      day: Number.isInteger(day) && day >= TODAY && day <= LAST_DAY ? day : TODAY,
      choices,
    },
  };
}

function companyFrom(query: URLSearchParams): Setup["company"] {
  const name = query.get("nome")?.trim().slice(0, NAME_LIMIT);
  if (!name) return PRESETS.find((id) => id === query.get("empresa")) ?? "cafe-serra";
  const sector = query.get("setor") ?? "";
  const size = query.get("porte") ?? "";
  const channels = (query.get("canais") ?? "").split(" ").filter((channel) => CHANNELS.includes(channel));
  return {
    name,
    sector: sector in SECTORS ? (sector as Sector) : "retail",
    size: size in SIZES ? (size as Size) : "medium",
    channels: channels.length > 0 ? channels : ["instagram", "complaints", "desk"],
  };
}
