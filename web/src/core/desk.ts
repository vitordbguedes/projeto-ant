import { type Campaign, exposed, risk, schedule, type Task } from "./align.ts";
import { append, decimal, type Entry, type Kind, type Value } from "./ledger.ts";
import {
  type DailyPoint,
  type Detection,
  decompose,
  detector,
  excessSince,
  pool,
  project,
  rate,
  typicalCurve,
} from "./nest.ts";
import { round, sum } from "./num.ts";
import { alignPlays, type Cause, nestPlays, RULES_VERSION, rules } from "./rules.ts";
import type { AlignCase, Case, Decision, NestCase, Option, Result } from "./snapshot.ts";
import { delivered, effect, type Measured, repeated } from "./trust.ts";

/** A escolha de não agir. Também vai para o livro: é ela que testa se a projeção estava certa. */
export const NONE = "none";

/** Uma linha de produto: as contagens de cada dia e a carta de controle em cima delas. */
export interface Series {
  points: DailyPoint[];
  detection: Detection;
  push(point: DailyPoint): void;
}

export function series(): Series {
  const points: DailyPoint[] = [];
  const detection = detector();
  return {
    points,
    detection,
    push(point) {
      points.push(point);
      detection.push(point);
    },
  };
}

/** O que a mesa lê num dia: as campanhas como os times relatam e as menções somadas por linha. */
export interface Seen {
  day: number;
  campaigns: readonly Campaign[];
  lines: ReadonlyMap<string, Series>;
}

export interface Desk {
  readonly cases: readonly Case[];
  readonly ledger: readonly Entry[];
  /** Mede as decisões que venceram e abre os casos do dia. */
  review(seen: Seen): void;
  /** Projeção sem ação de um caso que ainda espera decisão: 7 dias de índice ou a duração da tarefa. */
  ahead(seen: Seen, id: string): number[];
  /** Registra uma decisão humana. A mesa nunca decide sozinha. */
  decide(seen: Seen, id: string, option: string, by: Decision["by"]): Case;
  note(day: number, kind: Kind, data: Record<string, Value>): void;
}

export const lengthOf = (campaign: Campaign, day: number, task: string): number => {
  const slot = schedule(campaign, day).slots.find((item) => item.id === task);
  return slot ? slot.forecast[1] - slot.forecast[0] : 0;
};

/** Tarefa que cada ação encurta: a que segura o caminho, a entrega do estoque ou a próxima peça da agência. */
function targetOf(play: string, critical: readonly Task[]): Task | undefined {
  if (play === "fasttrack") return critical[0];
  const next = critical.filter((task) => task.started === undefined);
  return next.find((task) => (play === "split" ? task.id === "stock" : task.team === "agency"));
}

function alignCase(campaign: Campaign, day: number, contingency: number): AlignCase | undefined {
  const { score, delay } = rules.align.openAt;
  const item = draftAlign(campaign, day, contingency);
  return item && item.score >= score && item.delay >= delay && item.options.length > 0 ? item : undefined;
}

/** O caso de uma campanha como ela está hoje, mesmo que o atraso ainda não passe do limite que abre um caso. */
export function draftAlign(campaign: Campaign, day: number, contingency: number): AlignCase | undefined {
  const { delay, path } = schedule(campaign, day);
  const { score } = risk({ delay, media: campaign.media, daysToLaunch: campaign.launch - day });
  const critical = path.flatMap((id) => campaign.tasks.filter((task) => task.id === id && task.finished === undefined));
  const [holding] = critical;
  if (!holding) return undefined;
  const options = alignPlays.flatMap(({ id, source, impact, effort, cost, recovers }): Option[] => {
    const target = targetOf(id, critical);
    if (!target) return [];
    const left = target.remaining ?? (target.started === undefined ? target.days : 1);
    const estimate = Math.min(Math.max(1, round(delay * recovers)), left - 1);
    return estimate > 0 ? [{ id, source, impact, effort, cost: round(cost * contingency), estimate, target: target.id }] : [];
  });
  return {
    module: "align",
    id: `align:${campaign.id}:${day}`,
    opened: day,
    line: campaign.line,
    campaign: campaign.id,
    task: holding.id,
    delay,
    score,
    exposed: exposed(campaign, delay),
    options,
  };
}

/**
 * Dias em que a falta de produto ainda vai durar. O índice sozinho não sabe disso; o cronograma sabe,
 * porque a tarefa que entrega o estoque tem data prevista. É aqui que o Align corrige o Nest.
 */
function shortage(seen: Seen, line: string): number {
  const days = seen.campaigns.flatMap((campaign) => {
    if (campaign.line !== line || campaign.aired === undefined) return [];
    const stock = schedule(campaign, seen.day).slots.find((slot) => slot.id === "stock" && slot.state !== "done");
    return stock ? [stock.forecast[1] - seen.day] : [];
  });
  return Math.max(0, ...days);
}

/** Projeção sem ação a partir de hoje, com a curva aprendida em todas as linhas da empresa. */
export function projection(seen: Seen, line: string, cause: Cause): number[] {
  const own = seen.lines.get(line)?.detection;
  const start = own?.alerts.at(-1)?.start;
  const center = own?.limits.at(-1)?.center;
  if (!own || start === undefined || center === undefined || center === null) return [];
  const { curve } = typicalCurve([...seen.lines.values()].map((item) => item.detection));
  const hold = cause === "availability" ? shortage(seen, line) : 0;
  return project(center, excessSince(own, start), curve, hold);
}

function nestCase(seen: Seen, line: string, contingency: number): NestCase | undefined {
  const alert = seen.lines.get(line)?.detection.alerts.at(-1);
  return alert?.opened === seen.day ? draftNest(seen, line, contingency) : undefined;
}

/** O caso do alerta mais recente de uma linha, com os números do último dia lido. */
export function draftNest(seen: Seen, line: string, contingency: number): NestCase | undefined {
  const own = seen.lines.get(line);
  const alert = own?.detection.alerts.at(-1);
  const limit = own?.detection.limits.at(-1);
  if (!own || !alert || !limit || limit.value === null || limit.center === null) return undefined;
  const base = new Set(alert.baseline);
  const before = pool(own.points.filter((point) => base.has(point.day)));
  const [top] = decompose(before, pool(own.points.filter((point) => point.day >= alert.start)));
  if (!top) return undefined;
  const center = limit.center;
  const ahead = projection(seen, line, top.cause);
  const excess = sum(ahead, (value) => value - center) / ahead.length;
  const options = nestPlays[top.cause].map(({ id, source, impact, effort, cost, share }): Option => {
    return { id, source, impact, effort, cost: round(cost * contingency), estimate: round(share * excess, 1) };
  });
  return {
    module: "nest",
    id: `nest:${line}:${seen.day}`,
    opened: seen.day,
    line,
    cause: top.cause,
    value: round(limit.value, 1),
    upper: round(limit.upper ?? 0, 1),
    center: round(center, 1),
    points: round(top.points, 1),
    options,
  };
}

/** O número que motivou o caso e a chave que diz se duas recomendações são a mesma. */
const raised = (item: Case) => ({
  id: item.id,
  key: item.module === "nest" ? `${item.line}|${item.cause}` : `${item.campaign}|${item.task}`,
  day: item.opened,
  evidence: item.module === "nest" ? item.value : item.delay,
});

export function resultOf(item: Case, seen: Seen): Result | undefined {
  const { decision } = item;
  if (!decision) return undefined;
  const option = item.options.find((candidate) => candidate.id === decision.option);
  if (item.module === "nest") {
    if (seen.day < decision.day + rules.nest.horizon) return undefined;
    const days = seen.lines
      .get(item.line)
      ?.points.filter(({ day }) => day > decision.day && day <= decision.day + rules.nest.horizon);
    const observed = days && rate(pool(days));
    if (observed === null || observed === undefined) return undefined;
    const expected = sum(decision.projection, (value) => value) / decision.projection.length;
    const gain = round(effect(decision.projection, observed), 1);
    const hit = option ? delivered(option.estimate, gain) : null;
    return { day: seen.day, expected: round(expected, 1), observed: round(observed, 1), effect: gain, hit };
  }
  const campaign = seen.campaigns.find((candidate) => candidate.id === item.campaign);
  const task = campaign?.tasks.find((candidate) => candidate.id === (option?.target ?? item.task));
  if (task?.finished === undefined || task.started === undefined) return undefined;
  const expected = decision.projection[0] ?? 0;
  const observed = task.finished - task.started;
  const hit = option ? delivered(option.estimate, expected - observed) : null;
  return { day: seen.day, expected, observed, effect: expected - observed, hit };
}

/** Promessa e entrega de cada decisão já medida. É o histórico que dá peso a cada fonte. */
export const historyOf = (cases: readonly Case[]): Measured[] =>
  cases.flatMap(({ options, decision, result }) => {
    const option = options.find((candidate) => candidate.id === decision?.option);
    return option && result ? [{ source: option.source, estimate: option.estimate, actual: result.effect }] : [];
  });

/** A mesa de decisão: abre caso, guarda a evidência, registra a escolha e confere o resultado. */
export function openDesk(contingency: number): Desk {
  let cases: Case[] = [];
  let ledger: Entry[] = [];

  const write = (day: number, actor: Entry["actor"], kind: Kind, data: Record<string, Value>) => {
    ledger = append(ledger, { day, actor, kind, data });
  };
  const replace = (next: Case) => {
    cases = cases.map((item) => (item.id === next.id ? next : item));
  };
  /** Dias são inteiros e pontos têm uma casa, então cada um entra no livro do seu jeito. */
  const text = (item: Case, value: number): Value => (item.module === "nest" ? decimal(value) : value);

  const open = (item: Case) => {
    const last = repeated(cases.map(raised), raised(item));
    const next = last ? { ...item, repeats: last.id } : item;
    cases = [...cases, next];
    const evidence: Record<string, Value> =
      item.module === "nest"
        ? { cause: item.cause, index: decimal(item.value), limit: decimal(item.upper), points: decimal(item.points) }
        : { task: item.task, delay: item.delay, score: item.score, exposed: item.exposed };
    write(item.opened, "system", "opened", { case: item.id, ...evidence, rules: RULES_VERSION });
  };

  const measure = (seen: Seen) => {
    for (const item of cases) {
      if (!item.decision || item.result) continue;
      const result = resultOf(item, seen);
      if (!result) continue;
      replace({ ...item, result });
      write(seen.day, "system", "measured", {
        case: item.id,
        expected: text(item, result.expected),
        observed: text(item, result.observed),
        effect: text(item, result.effect),
        hit: result.hit,
      });
    }
  };

  /** Uma campanha só volta para a mesa se o atraso cresceu desde o último caso. */
  const known = (campaign: Campaign): number => {
    const last = cases.findLast((item) => item.module === "align" && item.campaign === campaign.id);
    return last?.module === "align" ? last.delay : 0;
  };

  const find = (id: string): Case => {
    const item = cases.find((candidate) => candidate.id === id);
    if (!item) throw new Error(`caso inexistente: ${id}`);
    return item;
  };
  const ahead = (seen: Seen, item: Case, target?: string): number[] => {
    if (item.module === "nest") return projection(seen, item.line, item.cause);
    const campaign = seen.campaigns.find(({ id }) => id === item.campaign);
    return campaign ? [lengthOf(campaign, seen.day, target ?? item.task)] : [];
  };

  return {
    get cases() {
      return cases;
    },
    get ledger() {
      return ledger;
    },
    ahead: (seen, id) => ahead(seen, find(id)),
    review(seen) {
      measure(seen);
      for (const line of seen.lines.keys()) {
        const item = nestCase(seen, line, contingency);
        if (item) open(item);
      }
      for (const campaign of seen.campaigns) {
        if (seen.day < campaign.start || campaign.aired !== undefined) continue;
        const item = alignCase(campaign, seen.day, contingency);
        if (item && item.delay >= known(campaign) + rules.align.openAt.delay) open(item);
      }
    },
    decide(seen, id, choice, by) {
      const item = find(id);
      if (item.decision) throw new Error(`caso já decidido: ${id}`);
      const option = item.options.find((candidate) => candidate.id === choice);
      if (!option && choice !== NONE) throw new Error(`opção inexistente: ${choice}`);
      const without = ahead(seen, item, option?.target);
      const { cost, estimate } = option ?? { cost: 0, estimate: 0 };
      const next: Case = { ...item, decision: { day: seen.day, by, option: choice, cost, estimate, projection: without } };
      replace(next);
      write(seen.day, by, "decided", {
        case: id,
        option: choice,
        source: option?.source ?? null,
        cost,
        estimate: text(item, estimate),
        projection: without.map((value) => text(item, value)),
      });
      return next;
    },
    note(day, kind, data) {
      write(day, "system", kind, data);
    },
  };
}
