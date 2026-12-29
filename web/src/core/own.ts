import { type Campaign, order, schedule, type Task } from "./align.ts";
import { draftAlign, draftNest, lengthOf, NONE, projection, resultOf, type Seen, series } from "./desk.ts";
import { append, decimal, type Entry, type Value, verify } from "./ledger.ts";
import { daily, type MentionRow } from "./nest.ts";
import { sum } from "./num.ts";
import { CAUSES, MEDIA, RULES_VERSION, SOURCES, type Source } from "./rules.ts";
import type { AlignCase, Case, NestCase, Option, Result, Snapshot } from "./snapshot.ts";

/** Tarefa preenchida por quem usa. Guarda datas, e não "faltam 3 dias": a data continua certa amanhã. */
export interface OwnTask extends Omit<Task, "remaining" | "report"> {
  /** Previsão de término dita pelo time, para tarefa em andamento. */
  due?: number;
  /** Dias que uma decisão prometeu tirar da tarefa. */
  cut?: number;
}
export interface OwnCampaign extends Omit<Campaign, "tasks"> {
  tasks: OwnTask[];
}

/** A operação de quem usa. Mora só no navegador e cabe num arquivo. */
export interface Own {
  version: 1;
  company: string;
  /** Data do dia 0, em ISO. */
  day0: string;
  contingency: number;
  /** Dia escolhido para simular. Sem ele vale a data de hoje. */
  at?: number;
  /** Preenchida com o exemplo, para ninguém confundir com dado de verdade. */
  example?: boolean;
  campaigns: OwnCampaign[];
  mentions: MentionRow[];
  cases: Case[];
  ledger: Entry[];
}

/** Quanto passado cabe: dois anos de menções antes do dia em que a operação foi criada. */
const PAST = 730;
const DAY = 86_400_000;

export const dayOf = (iso: string, day0: string): number => Math.round((Date.parse(iso) - Date.parse(day0)) / DAY);
export const isoOf = (day: number, day0: string): string => new Date(Date.parse(day0) + day * DAY).toISOString().slice(0, 10);

/** A data de quem usa, no fuso de quem usa. */
export function localDate(now = new Date()): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export const blank = (date: string): Own => ({
  version: 1,
  company: "",
  day0: isoOf(-PAST, date),
  contingency: 0,
  campaigns: [],
  mentions: [],
  cases: [],
  ledger: [],
});

export const newId = (campaigns: readonly OwnCampaign[]): string => {
  const used = campaigns.map(({ id }) => Number(id.slice(1)) || 0);
  return `c${Math.max(0, ...used) + 1}`;
};

/** Troca as datas guardadas pelos dias que faltam hoje, que é o que o motor lê. */
export function resolve(campaign: OwnCampaign, today: number): Campaign {
  const tasks = campaign.tasks.map(({ due, cut = 0, ...task }): Task => {
    if (task.finished !== undefined) return task;
    if (task.started === undefined) return { ...task, remaining: Math.max(1, task.days - cut) };
    const end = due ?? task.started + task.days - cut;
    return { ...task, remaining: Math.max(1, end - today) };
  });
  return { ...campaign, tasks };
}

/** Uma tarefa só pode depender de outra que não dependa dela, nem de longe. */
export function reaches(tasks: readonly OwnTask[], from: string, to: string): boolean {
  if (from === to) return true;
  return tasks.find(({ id }) => id === from)?.after.some((id) => reaches(tasks, id, to)) ?? false;
}

/** Troca o nome de uma tarefa em tudo que aponta para ela. O livro não muda: guarda o nome que ela tinha. */
export function renameTask(own: Own, campaignId: string, from: string, to: string): Own {
  const swap = (id: string) => (id === from ? to : id);
  return {
    ...own,
    campaigns: own.campaigns.map((campaign) =>
      campaign.id === campaignId
        ? { ...campaign, tasks: campaign.tasks.map((task) => ({ ...task, id: swap(task.id), after: task.after.map(swap) })) }
        : campaign,
    ),
    cases: own.cases.map((item) =>
      item.module === "align" && item.campaign === campaignId
        ? {
            ...item,
            task: swap(item.task),
            options: item.options.map((option) => (option.target ? { ...option, target: swap(option.target) } : option)),
          }
        : item,
    ),
  };
}

/** Último dia com menção em cada linha. A leitura para nele: dia sem planilha não é dia sem reclamação. */
function lastDays(own: Own, today: number): Map<string, number> {
  const last = new Map<string, number>();
  for (const { line, day } of own.mentions) if (day <= today) last.set(line, Math.max(day, last.get(line) ?? 0));
  return last;
}

export interface Reading {
  snapshot: Snapshot;
  /** O que ainda espera decisão, com o maior valor exposto primeiro. */
  pending: Case[];
  /** Todo alerta já aberto nas menções importadas, para ler a causa de cada um. */
  alerts: NestCase[];
  /** Decisões que já podem ser conferidas. */
  due: { item: Case; result: Result }[];
  /** Último dia lido de cada linha. */
  last: ReadonlyMap<string, number>;
  lines: Seen["lines"];
}

/** Lê a operação inteira num dia: o retrato que as telas usam, o que espera decisão e o que já dá para medir. */
export function read(own: Own, today: number): Reading {
  const campaigns = own.campaigns.map((campaign) => resolve(campaign, today));
  const last = lastDays(own, today);
  const first = Math.min(...own.mentions.map(({ day }) => day));
  const linesUntil = (limit: (line: string) => number) =>
    new Map(
      [...last.keys()].map((line) => {
        const one = series();
        for (const point of daily(own.mentions, first, limit(line), { line })) one.push(point);
        return [line, one] as const;
      }),
    );
  const seen = (day: number, lines: Seen["lines"]): Seen => ({ day, campaigns, lines });
  const now = linesUntil((line) => last.get(line) ?? today);
  const left = Math.max(0, own.contingency - sum(own.cases, (item) => item.decision?.cost ?? 0));

  const late = campaigns.flatMap((campaign): AlignCase[] => {
    if (campaign.aired !== undefined) return [];
    const waiting = own.cases.some(
      (item) => item.module === "align" && item.campaign === campaign.id && item.decision && !item.result,
    );
    const item = waiting || schedule(campaign, today).delay === 0 ? undefined : draftAlign(campaign, today, own.contingency);
    if (!item) return [];
    // Medir e decidir de novo no mesmo dia é outro caso, e não o mesmo por cima.
    const again = own.cases.filter(({ id }) => id === item.id || id.startsWith(`${item.id}:`)).length;
    return [again > 0 ? { ...item, id: `${item.id}:${again + 1}` } : item];
  });

  const alerts: NestCase[] = [];
  const open: NestCase[] = [];
  for (const [line, { detection, points }] of now) {
    for (const alert of detection.alerts) {
      const running = alert.end === undefined;
      const day = running ? (last.get(line) ?? today) : alert.opened;
      const until = series();
      for (const point of points) if (point.day <= day) until.push(point);
      const item = draftNest(seen(day, new Map([...now, [line, until]])), line, own.contingency);
      if (!item) continue;
      const named = { ...item, id: `nest:${line}:${alert.start}` };
      alerts.push(named);
      if (running && !own.cases.some(({ id }) => id === named.id)) open.push(named);
    }
  }
  alerts.sort((a, b) => a.opened - b.opened);

  const due = own.cases.flatMap((item) => {
    if (!item.decision || item.result) return [];
    const day = item.module === "nest" ? (last.get(item.line) ?? 0) : today;
    const result = resultOf(item, seen(day, now));
    return result ? [{ item, result: { ...result, day: today } }] : [];
  });

  const lines = [...new Set([...last.keys(), ...campaigns.map(({ line }) => line)])].filter(Boolean);
  return {
    snapshot: {
      version: 1,
      origin: "imported",
      company: own.company,
      day0: own.day0,
      today,
      lines,
      channels: [...new Set(own.mentions.map(({ channel }) => channel))],
      mentions: own.mentions,
      campaigns,
      cases: own.cases,
      ledger: own.ledger,
      contingency: { total: own.contingency, left },
    },
    pending: [...late.sort((a, b) => b.exposed - a.exposed), ...open],
    alerts,
    due,
    last,
    lines: now,
  };
}

/** Projeção sem ação de um caso do Nest, a partir do último dia lido da linha. */
export function aheadOf({ snapshot, last, lines }: Reading, item: NestCase): number[] {
  const day = last.get(item.line) ?? snapshot.today;
  return projection({ day, campaigns: snapshot.campaigns, lines }, item.line, item.cause);
}

export interface Choice {
  /** Chave de uma saída do catálogo ou o texto escrito por quem decide. */
  option: string;
  source: Source;
  cost: number;
  estimate: number;
  target?: string | undefined;
}

const write = (own: Own, entry: Pick<Entry, "day" | "actor" | "kind" | "data">): Own => ({
  ...own,
  ledger: append(own.ledger, entry),
});
const text = (item: Case, value: number): Value => (item.module === "nest" ? decimal(value) : value);

/** Registra o caso e a escolha, com a projeção sem ação guardada antes de qualquer efeito. `null` é não agir. */
export function decide(own: Own, item: Case, choice: Choice | null, today: number): Own {
  const target = choice?.target ?? (item.module === "align" ? item.task : undefined);
  const campaign = item.module === "align" ? own.campaigns.find(({ id }) => id === item.campaign) : undefined;
  const without =
    item.module === "nest"
      ? aheadOf(read(own, today), item)
      : campaign && target
        ? [lengthOf(resolve(campaign, today), today, target)]
        : [];
  const { option, cost, estimate } = choice ?? { option: NONE, cost: 0, estimate: 0 };
  const chosen: Option[] = choice
    ? [{ id: option, source: choice.source, impact: 1, effort: 1, cost, estimate, ...(target ? { target } : {}) }]
    : [];
  // A conferência conta sete dias a partir do último dia lido, que é de onde a projeção parte.
  const from = item.module === "nest" ? item.opened : today;
  const decided: Case = {
    ...item,
    options: [...item.options.filter(({ id }) => id !== option), ...chosen],
    decision: { day: from, by: "visitor", option, cost, estimate, projection: without },
  };
  const evidence: Record<string, Value> =
    item.module === "nest"
      ? { cause: item.cause, index: decimal(item.value), limit: decimal(item.upper), points: decimal(item.points) }
      : { task: item.task, delay: item.delay, score: item.score, exposed: item.exposed };
  let next: Own = { ...own, cases: [...own.cases.filter(({ id }) => id !== item.id), decided] };
  next = write(next, {
    day: today,
    actor: "system",
    kind: "opened",
    data: { case: item.id, ...evidence, rules: RULES_VERSION },
  });
  next = write(next, {
    day: today,
    actor: "visitor",
    kind: "decided",
    data: {
      case: item.id,
      option,
      source: choice?.source ?? null,
      cost,
      estimate: text(item, estimate),
      projection: without.map((value) => text(item, value)),
    },
  });
  if (!campaign || !choice || estimate <= 0) return next;
  return {
    ...next,
    campaigns: next.campaigns.map((other) => (other.id === campaign.id ? shorten(other, target, estimate) : other)),
  };
}

/** A promessa entra no cronograma na hora. Se ela não se cumprir, a data de término conta. */
const shorten = (campaign: OwnCampaign, target: string | undefined, days: number): OwnCampaign => ({
  ...campaign,
  tasks: campaign.tasks.map((task) => {
    if (task.id !== target) return task;
    return { ...task, cut: (task.cut ?? 0) + days, ...(task.due === undefined ? {} : { due: task.due - days }) };
  }),
});

/** Fecha a conta de uma decisão: o que a projeção dizia, o que aconteceu e se a promessa se cumpriu. */
export function measure(own: Own, id: string, result: Result, today: number): Own {
  const item = own.cases.find((other) => other.id === id);
  if (!item || item.result) return own;
  const next = { ...own, cases: own.cases.map((other) => (other.id === id ? { ...other, result } : other)) };
  return write(next, {
    day: today,
    actor: "system",
    kind: "measured",
    data: {
      case: id,
      expected: text(item, result.expected),
      observed: text(item, result.observed),
      effect: text(item, result.effect),
      hit: result.hit,
    },
  });
}

/** Junta menções novas às que já existem. O mesmo dia, linha e canal fica com o número mais novo. */
export function addMentions(own: Own, rows: readonly MentionRow[]): Own {
  const key = ({ day, line, channel }: MentionRow) => JSON.stringify([day, line, channel]);
  return { ...own, mentions: [...new Map([...own.mentions, ...rows].map((row) => [key(row), row])).values()] };
}

/** Campanha com o mesmo nome é atualizada, com as decisões já tomadas. As outras ficam como estão. */
export function addCampaigns(own: Own, incoming: readonly Omit<OwnCampaign, "id">[]): Own {
  let campaigns = [...own.campaigns];
  for (const item of incoming) {
    const old = campaigns.find(({ name }) => name === item.name);
    campaigns = old
      ? campaigns.map((other) => (other === old ? { ...item, id: old.id } : other))
      : [...campaigns, { ...item, id: newId(campaigns) }];
  }
  return { ...own, campaigns };
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const isDay = (value: unknown) => Number.isSafeInteger(value) && Math.abs(value as number) < 40_000;
const isText = (value: unknown): value is string => typeof value === "string" && value.length <= 200;
const isCount = (value: unknown) => Number.isSafeInteger(value) && (value as number) >= 0;
const maybe = (check: (value: unknown) => boolean) => (value: unknown) => value === undefined || check(value);
const all = (value: unknown, check: (item: Json) => boolean) =>
  Array.isArray(value) && value.every((item) => isObject(item) && check(item));

const isTask = (task: Json) =>
  isText(task["id"]) &&
  task["id"] !== "" &&
  isText(task["team"]) &&
  isCount(task["days"]) &&
  Array.isArray(task["after"]) &&
  task["after"].every(isText) &&
  ["started", "finished", "due", "cut"].every((key) => maybe(isDay)(task[key]));

function isCampaign(item: Json): boolean {
  const fields =
    isText(item["id"]) &&
    isText(item["name"]) &&
    isText(item["line"]) &&
    MEDIA.includes(item["media"] as never) &&
    isDay(item["start"]) &&
    isDay(item["launch"]) &&
    isCount(item["flight"]) &&
    item["flight"] !== 0 &&
    isCount(item["booked"]) &&
    maybe(isDay)(item["aired"]) &&
    all(item["tasks"], isTask) &&
    (item["tasks"] as Json[]).length > 0;
  if (!fields) return false;
  const { tasks } = item as unknown as OwnCampaign;
  if (new Set(tasks.map(({ id }) => id)).size < tasks.length) return false;
  try {
    order(tasks);
    return true;
  } catch {
    return false;
  }
}

const isMention = (row: Json) =>
  isCount(row["day"]) &&
  isDay(row["day"]) &&
  isText(row["line"]) &&
  isText(row["channel"]) &&
  isCount(row["total"]) &&
  isCount(row["positive"]) &&
  isObject(row["causes"]) &&
  Object.entries(row["causes"]).every(([cause, count]) => CAUSES.includes(cause as never) && isCount(count));

const isNumber = (value: unknown) => typeof value === "number" && Number.isFinite(value);
const isOption = (option: Json) =>
  isText(option["id"]) &&
  SOURCES.includes(option["source"] as never) &&
  ["impact", "effort", "cost", "estimate"].every((key) => isNumber(option[key])) &&
  maybe(isText)(option["target"]);
const isDecision = (value: unknown) =>
  isObject(value) &&
  isDay(value["day"]) &&
  isText(value["option"]) &&
  isNumber(value["cost"]) &&
  isNumber(value["estimate"]) &&
  Array.isArray(value["projection"]) &&
  value["projection"].every(isNumber);
const isResult = (value: unknown) =>
  isObject(value) &&
  ["day", "expected", "observed", "effect"].every((key) => isNumber(value[key])) &&
  (value["hit"] === null || typeof value["hit"] === "boolean");
const isCase = (item: Json) =>
  isText(item["id"]) &&
  isDay(item["opened"]) &&
  isText(item["line"]) &&
  all(item["options"], isOption) &&
  isDecision(item["decision"]) &&
  maybe(isResult)(item["result"]) &&
  (item["module"] === "align"
    ? isText(item["campaign"]) && isText(item["task"]) && isNumber(item["delay"])
    : item["module"] === "nest" && CAUSES.includes(item["cause"] as never) && isNumber(item["value"]));

/** Lê um arquivo salvo. Qualquer coisa fora do formato, ou um livro mexido, devolve nada em vez de abrir pela metade. */
export function parse(source: string): Own | undefined {
  try {
    const own: unknown = JSON.parse(source);
    if (!isObject(own) || own["version"] !== 1 || !isText(own["company"]) || !isText(own["day0"])) return undefined;
    const sound =
      /^\d{4}-\d\d-\d\d$/.test(own["day0"]) &&
      !Number.isNaN(Date.parse(own["day0"])) &&
      isCount(own["contingency"]) &&
      maybe(isDay)(own["at"]) &&
      all(own["campaigns"], isCampaign) &&
      all(own["mentions"], isMention) &&
      all(own["cases"], isCase) &&
      all(own["ledger"], (entry) => isDay(entry["day"]) && isObject(entry["data"]) && isText(entry["hash"]));
    return sound && verify((own as unknown as Own).ledger).ok ? (own as unknown as Own) : undefined;
  } catch {
    return undefined;
  }
}
