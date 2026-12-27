import { type Campaign, exposed, type Task } from "../core/align.ts";
import { type Desk, historyOf, NONE, openDesk, type Seen, type Series, series } from "../core/desk.ts";
import { daily, type MentionRow } from "../core/nest.ts";
import { clamp, round, sum } from "../core/num.ts";
import { CAUSES, type Cause, nestPlays, type Source } from "../core/rules.ts";
import type { Case, Option, Snapshot } from "../core/snapshot.ts";
import { type Measured, suggested } from "../core/trust.ts";
import { between, chance, normal, pick, poisson, stream } from "./rng.ts";
import { NETWORKS, networkDays, type PlannedCampaign, type PlannedEvent, type Scenario } from "./scenario.ts";

/** Decide um caso aberto. `undefined` deixa o caso esperando. */
export type Decider = (item: Case, history: readonly Measured[]) => string | undefined;

export interface TrueEvent extends PlannedEvent {
  /** Campanha que causou o evento, quando ele nasceu de um atraso. */
  campaign?: string;
  /** Parte do evento que sobra depois das decisões. */
  left: number;
}

/** O que só o simulador sabe. As telas nunca leem isto, a não ser para mostrar onde o ANT acertou e errou. */
export interface Truth {
  events: TrueEvent[];
  reliability: Record<Source, number>;
  /** Parte da promessa que cada decisão entregou de verdade. */
  quality: Record<string, number>;
}

/** Uma operação que anda um dia por vez e para quando alguém precisa decidir. */
export interface Operation {
  readonly scenario: Scenario;
  readonly day: number;
  /** Decisões do visitante, na ordem. Com o cenário, bastam para refazer tudo. */
  readonly choices: readonly Choice[];
  readonly truth: Truth;
  readonly cases: readonly Case[];
  readonly pending: readonly Case[];
  step(): void;
  /** Projeção sem ação de um caso aberto. */
  ahead(id: string): number[];
  decide(id: string, option: string): void;
  view(): Snapshot;
}

export interface Choice {
  id: string;
  day: number;
  option: string;
}

interface Live {
  plan: PlannedCampaign;
  campaign: Campaign;
  /** Duração real de cada tarefa. */
  real: Map<string, number>;
  told: boolean;
}

const FIXED_MEDIA = ["tv", "ooh"];
/** Sem estas tarefas a mídia fixa ainda consegue ir ao ar. É assim que o anúncio roda sem produto na loja. */
const NOT_NEEDED_TO_AIR = ["stock", "page", "crm"];
/** Dias antes do início em que a campanha já aparece no calendário. */
const NOTICE = 14;
const WEEK = [1.04, 1.06, 1.03, 1.02, 1, 0.9, 0.86];
/** Crise nenhuma vem de uma causa só: quem não achou o produto também reclama do atendimento. */
const SPILL: Record<Cause, Partial<Record<Cause, number>>> = {
  price: { message: 0.12, service: 0.06 },
  service: { digital: 0.1, delivery: 0.08 },
  quality: { service: 0.18, availability: 0.05 },
  availability: { service: 0.14, message: 0.1 },
  delivery: { service: 0.2, digital: 0.05 },
  digital: { service: 0.18 },
  message: { price: 0.1, quality: 0.08 },
};

/** Força de um evento num dia: sobe em um dia, fica de pé enquanto a causa existe e esfria aos poucos. */
function strength(event: TrueEvent, day: number): number {
  const age = day - event.start;
  if (age < 0) return 0;
  if (age < 1) return 0.55;
  const cooling = age - 1 - event.hold;
  return cooling <= 0 ? 1 : Math.exp(-cooling / event.fade);
}

function liveOf(plan: PlannedCampaign): Live {
  const tasks = NETWORKS[plan.network].map((task): Task => ({ ...task, after: [...task.after] }));
  const { id, media, line, start, flight, booked } = plan;
  return {
    plan,
    campaign: { id, name: plan.name, media, line, start, launch: start + networkDays(plan.network), flight, booked, tasks },
    real: new Map(tasks.map((task) => [task.id, task.days + (plan.slips[task.id] ?? 0)])),
    told: false,
  };
}

/** Um dia de trabalho: tarefas terminam, a próxima começa e cada time relata o que quer relatar. */
function work(live: Live, day: number): void {
  const { campaign, plan, real } = live;
  const done = (id: string) => (campaign.tasks.find((task) => task.id === id)?.finished ?? Infinity) <= day;
  for (const task of campaign.tasks) {
    if (task.finished !== undefined) continue;
    if (task.started === undefined && day >= campaign.start && task.after.every(done)) task.started = day;
    if (task.started === undefined) {
      task.report = live.told ? "waiting" : "on_time";
      continue;
    }
    const length = real.get(task.id) ?? task.days;
    const elapsed = day - task.started;
    if (elapsed >= length) {
      task.finished = task.started + length;
      task.report = "done";
      delete task.remaining;
      continue;
    }
    const slipping = length > task.days;
    const says = slipping && (elapsed >= task.days || (elapsed >= 1 && !plan.silent.includes(task.id)));
    task.report = says ? "late" : "on_time";
    task.remaining = Math.max(1, says ? length - elapsed : task.days - elapsed);
  }
}

/** O time simulado do histórico: quase sempre segue a sugestão, às vezes vai no instinto, às vezes não age. */
export const team =
  (seed: string): Decider =>
  (item, history) => {
    const random = stream(seed, "team", item.id);
    const mood = random();
    if (mood < 0.12) return NONE;
    if (mood < 0.35) return pick(random, item.options).id;
    return suggested(item.options, history)?.id ?? NONE;
  };

export function operation(scenario: Scenario): Operation {
  const { company, seed } = scenario;
  const lineWeight = sum(company.lines, (line) => line.weight);
  const lineTilt = sum(company.lines, (line) => line.weight * line.tilt) / lineWeight;
  const channelWeight = sum(company.channels, (channel) => channel.weight);
  const channelTilt = sum(company.channels, (channel) => channel.weight * channel.tilt) / channelWeight;
  const mix = new Map(
    company.lines.map(({ id }) => {
      const random = stream(seed, "mix", id);
      const weights = CAUSES.map((cause) => (company.causes[cause] ?? 0.25) * between(random, 0.7, 1.3));
      const total = sum(weights, (weight) => weight);
      return [id, new Map(CAUSES.map((cause, i) => [cause, (weights[i] ?? 0) / total]))];
    }),
  );

  const desk: Desk = openDesk(company.contingency);
  const lines = new Map<string, Series>(company.lines.map(({ id }) => [id, series()]));
  const drift = new Map<string, number>();
  const rows: MentionRow[] = [];
  const live: Live[] = [];
  const choices: Choice[] = [];
  const truth: Truth = { events: [], reliability: scenario.reliability, quality: {} };
  const history = team(seed);
  let day = -1;

  const seen = (): Seen => ({ day, campaigns: live.map((item) => item.campaign), lines });

  const air = (item: Live) => {
    const { campaign, plan, real } = item;
    if (campaign.aired !== undefined || day < campaign.launch) return;
    const open = campaign.tasks.filter((task) => task.finished === undefined);
    const fixed = FIXED_MEDIA.includes(campaign.media);
    if (open.length > 0 && !(fixed && open.every((task) => NOT_NEEDED_TO_AIR.includes(task.id)))) return;
    campaign.aired = day;
    const late = day - campaign.launch;
    const stock = open.find((task) => task.id === "stock");
    const empty = stock ? (stock.started ?? day) + (real.get("stock") ?? stock.days) - day : 0;
    desk.note(day, "aired", { campaign: plan.id, late, lost: exposed(campaign, late), days_without_stock: empty });
    if (empty <= 0) return;
    // Cada dia de anúncio sem produto na prateleira soma gente procurando e reclamando.
    const size = { size: Math.min(0.24, 0.05 * empty), hold: empty - 1, fade: 3.5, volume: 1 + Math.min(1.4, 0.3 * empty) };
    truth.events.push({ start: day, line: campaign.line, cause: "availability", ...size, campaign: plan.id, left: 1 });
  };

  const campaigns = () => {
    for (const plan of scenario.campaigns) if (Math.max(0, plan.start - NOTICE) === day) live.push(liveOf(plan));
    for (const item of live) {
      work(item, day);
      air(item);
    }
    // Enquanto o produto não chega, a causa continua de pé.
    for (const event of truth.events) {
      const stock = live.find((item) => item.plan.id === event.campaign)?.campaign.tasks.find((task) => task.id === "stock");
      if (stock) event.hold = Math.max(0, (stock.finished ?? day + 1) - event.start - 1);
    }
  };

  const mentions = () => {
    for (const event of scenario.events) if (event.start === day) truth.events.push({ ...event, left: 1 });
    for (const line of company.lines) {
      const random = stream(seed, "line", line.id, day);
      const moved = (drift.get(line.id) ?? 0) * 0.92 + normal(random) * 0.0045;
      drift.set(line.id, moved);
      const active = truth.events.filter((event) => event.line === line.id && strength(event, day) > 0.01);
      const onAir = live.some(({ campaign }) => {
        const aired = campaign.aired ?? Infinity;
        return campaign.line === line.id && day >= aired && day < aired + campaign.flight;
      });
      const crowd = 1 + sum(active, (event) => (event.volume - 1) * strength(event, day) * event.left);
      const usual = (company.volume * line.weight) / lineWeight;
      const volume = usual * (WEEK[day % 7] ?? 1) * Math.exp(normal(random) * 0.1) * crowd * (onAir ? 1.25 : 1);
      const wobble = Math.exp(normal(random) * 0.07);
      const base = clamp(((company.negative * line.tilt) / lineTilt + moved) * wobble, 0.01, 0.6);
      const extra = new Map<Cause, number>();
      const raise = (cause: Cause, by: number) => extra.set(cause, (extra.get(cause) ?? 0) + by);
      for (const event of active) {
        const size = event.size * event.left * strength(event, day);
        const spilled = Object.entries(SPILL[event.cause]) as [Cause, number][];
        for (const [cause, share] of spilled) raise(cause, size * share);
        raise(event.cause, size * (1 - sum(spilled, ([, share]) => share)));
      }

      const today = company.channels.map((channel): MentionRow => {
        const draw = stream(seed, "row", line.id, channel.id, day);
        const total = poisson(draw, (volume * channel.weight) / channelWeight);
        const causes: Partial<Record<Cause, number>> = {};
        let negative = 0;
        for (const cause of CAUSES) {
          const share = Math.min(0.95, (base * channel.tilt) / channelTilt) * (mix.get(line.id)?.get(cause) ?? 0);
          const count = Math.min(total - negative, poisson(draw, total * (share + (extra.get(cause) ?? 0))));
          if (count > 0) causes[cause] = count;
          negative += count;
        }
        const good = clamp(0.42 - negative / Math.max(1, total) / 2 + (onAir ? 0.05 : 0), 0.03, 0.9);
        const positive = Math.min(total - negative, poisson(draw, total * good));
        return { day, line: line.id, channel: channel.id, total, positive, causes };
      });
      rows.push(...today);
      for (const point of daily(today, day, day)) lines.get(line.id)?.push(point);
    }
  };

  /** O que a decisão muda no mundo. A promessa da opção só se cumpre na medida da fonte que a sustenta. */
  const act = (item: Case, option: Option) => {
    const random = stream(seed, "quality", item.id, option.id);
    const works = chance(random, scenario.reliability[option.source]);
    const quality = works ? between(random, 0.85, 1.2) : between(random, 0, 0.5);
    truth.quality[item.id] = quality;
    if (item.module === "nest") {
      const share = nestPlays[item.cause].find((play) => play.id === option.id)?.share ?? 0;
      for (const event of truth.events) {
        if (event.line === item.line && event.cause === item.cause) event.left *= 1 - clamp(share * quality, 0, 0.95);
      }
      return;
    }
    const owner = live.find(({ campaign }) => campaign.id === item.campaign);
    const target = owner?.campaign.tasks.find((task) => task.id === option.target);
    if (!owner || !target) return;
    const elapsed = target.started === undefined ? 0 : day - target.started;
    const length = owner.real.get(target.id) ?? target.days;
    owner.real.set(target.id, Math.max(elapsed + 1, length - round(option.estimate * quality)));
  };

  const settle = (id: string, choice: string, by: "team" | "visitor") => {
    const item = desk.decide(seen(), id, choice, by);
    const option = item.options.find((candidate) => candidate.id === choice);
    const owner = item.module === "align" ? live.find(({ campaign }) => campaign.id === item.campaign) : undefined;
    if (owner) owner.told = true;
    if (option) act(item, option);
  };

  return {
    scenario,
    truth,
    choices,
    get day() {
      return day;
    },
    get cases() {
      return desk.cases;
    },
    get pending() {
      return desk.cases.filter((item) => !item.decision);
    },
    step() {
      day += 1;
      campaigns();
      mentions();
      desk.review(seen());
      if (day >= scenario.today) return;
      for (const item of desk.cases) {
        if (!item.decision) settle(item.id, history(item, historyOf(desk.cases)) ?? NONE, "team");
      }
    },
    ahead: (id) => desk.ahead(seen(), id),
    decide(id, option) {
      settle(id, option, "visitor");
      choices.push({ id, day, option });
    },
    view() {
      const spent = sum(desk.cases, (item) => (item.decision?.by === "visitor" ? item.decision.cost : 0));
      return {
        version: 1,
        origin: "simulated",
        company: company.name,
        day0: scenario.day0,
        today: day,
        lines: company.lines.map(({ id }) => id),
        channels: company.channels.map(({ id }) => id),
        mentions: [...rows],
        campaigns: structuredClone(live.map((item) => item.campaign)),
        cases: [...desk.cases],
        ledger: [...desk.ledger],
        contingency: { total: company.contingency, left: company.contingency - spent },
      };
    },
  };
}

/** Roda até um dia, com um decisor respondendo a cada caso que ficar aberto. */
export function run(scenario: Scenario, until: number, decide: Decider): Operation {
  const world = operation(scenario);
  while (world.day < until) {
    world.step();
    for (const item of world.pending) {
      const choice = decide(item, historyOf(world.cases));
      if (choice !== undefined) world.decide(item.id, choice);
    }
  }
  return world;
}

/** Refaz uma operação a partir das escolhas. Sustenta o link compartilhado, que pode chegar com escolha que não existe mais. */
export function replay(scenario: Scenario, until: number, choices: readonly Choice[]): Operation {
  const world = operation(scenario);
  while (world.day < until) {
    world.step();
    for (const { id, day, option } of choices) {
      const item = day === world.day ? world.pending.find((other) => other.id === id) : undefined;
      if (item && (option === NONE || item.options.some((other) => other.id === option))) world.decide(id, option);
    }
  }
  return world;
}
