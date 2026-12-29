import { type Campaign, schedule, type Team } from "../../core/align.ts";
import type { Kind } from "../../core/ledger.ts";
import { type DailyPoint, daily, detect, rate } from "../../core/nest.ts";
import { CAUSES, type Cause } from "../../core/rules.ts";
import type { Snapshot } from "../../core/snapshot.ts";

/**
 * O que a cena desenha, sem nada de 3D: três andares sobre a mesma linha do tempo. Tudo aqui sai do
 * `Snapshot`, o mesmo que alimenta o quadro e as tabelas.
 */
export interface Scene {
  from: number;
  to: number;
  today: number;
  launch: number;
  aired: number | undefined;
  teams: readonly Team[];
  tasks: readonly Block[];
  /** Dependências por onde o atraso passa. */
  links: readonly { from: string; to: string }[];
  days: readonly Day[];
  /** Índice projetado para os próximos dias se ninguém agir. */
  ahead: readonly { day: number; value: number }[];
  records: readonly Record[];
  /** Registros anteriores ao período mostrado. */
  archived: number;
}

export interface Block {
  id: string;
  row: number;
  plan: readonly [number, number];
  forecast: readonly [number, number];
  late: number;
  state: "done" | "doing" | "next";
  critical: boolean;
  /** Ordem em que o atraso chega: 0 em quem atrasou, 1 em quem depende dele e assim por diante. */
  wave: number;
}

export interface Day {
  day: number;
  /** Índice do dia, em %. */
  value: number;
  upper: number | null;
  out: boolean;
  /** Pontos do índice que vêm de cada causa. */
  causes: readonly { cause: Cause; points: number }[];
}

export interface Record {
  seq: number;
  day: number;
  kind: Kind;
  hash: string;
  /** De que andar o registro veio. */
  floor: "align" | "nest";
  /** A decisão cumpriu a promessa? Nulo enquanto não há medição. */
  hit: boolean | null;
}

export interface View {
  campaign: string;
  line: string;
  from: number;
  to: number;
  ahead?: readonly number[] | undefined;
}

export function sceneOf(snapshot: Snapshot, { campaign: id, line, from, to, ahead = [] }: View): Scene {
  const { today } = snapshot;
  const campaign = snapshot.campaigns.find((item) => item.id === id);
  if (!campaign) throw new Error(`campanha fora da operação: ${id}`);
  const shown = snapshot.ledger.filter((entry) => entry.day >= from && entry.day <= to);
  return {
    from,
    to,
    today,
    launch: campaign.launch,
    aired: campaign.aired,
    ...blocksOf(campaign, today),
    days: daysOf(daily(snapshot.mentions, 0, today, { line }), from),
    ahead: ahead.map((value, i) => ({ day: today + 1 + i, value })).filter((point) => point.day <= to),
    records: shown.map(({ seq, day, kind, hash, data }) => ({
      seq,
      day,
      kind,
      hash,
      floor: String(data["case"] ?? "").startsWith("nest") ? "nest" : "align",
      hit: typeof data["hit"] === "boolean" ? data["hit"] : null,
    })),
    archived: snapshot.ledger.filter((entry) => entry.day < from).length,
  };
}

function blocksOf(campaign: Campaign, today: number): Pick<Scene, "teams" | "tasks" | "links"> {
  const { slots } = schedule(campaign, today);
  const teams = [...new Set(campaign.tasks.map((task) => task.team))];
  const late = new Map(slots.map((slot) => [slot.id, slot.late]));
  const upstream = new Map(campaign.tasks.map((task) => [task.id, task.after.filter((id) => (late.get(id) ?? 0) > 0)]));
  const waveOf = (id: string): number => {
    const before = upstream.get(id) ?? [];
    return before.length === 0 ? 0 : 1 + Math.max(...before.map(waveOf));
  };
  return {
    teams,
    tasks: slots.map((slot) => ({
      id: slot.id,
      row: teams.indexOf(slot.team),
      plan: slot.plan,
      forecast: slot.forecast,
      late: slot.late,
      state: slot.state,
      critical: slot.critical,
      wave: waveOf(slot.id),
    })),
    links: slots
      .filter((slot) => slot.late > 0)
      .flatMap((slot) => (upstream.get(slot.id) ?? []).map((from) => ({ from, to: slot.id }))),
  };
}

function daysOf(points: readonly DailyPoint[], from: number): Day[] {
  const { limits } = detect(points);
  return points.flatMap((point, i) => {
    const value = rate(point);
    if (point.day < from || value === null) return [];
    const causes = CAUSES.map((cause) => ({ cause, points: (point.causes[cause] / point.total) * 100 }));
    return [{ day: point.day, value, upper: limits[i]?.upper ?? null, out: limits[i]?.out ?? false, causes }];
  });
}

/** Os 256 bits do hash, em 16 linhas de 16: é o relevo gravado em cada placa do livro. */
export function bitsOf(hash: string): boolean[] {
  return [...hash].flatMap((digit) => {
    const value = Number.parseInt(digit, 16);
    return [8, 4, 2, 1].map((bit) => (value & bit) !== 0);
  });
}
