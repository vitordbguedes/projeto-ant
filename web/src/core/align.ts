import { clamp, round } from "./num.ts";
import { type Media, rules } from "./rules.ts";

/** Os times do simulador têm chave de tradução ("agency"). Quem usa os próprios dados escreve o nome que quiser. */
export type Team = string;
export type Report = "waiting" | "on_time" | "late" | "blocked" | "done";

/** Dias são inteiros. Uma tarefa que começa no dia 4 e dura 3 ocupa os dias 4, 5 e 6 e libera a próxima no dia 7. */
export interface Task {
  id: string;
  team: Team;
  days: number;
  after: string[];
  started?: number;
  finished?: number;
  /** Dias que faltam, segundo o time. Numa tarefa que não começou, é a duração revista depois de uma decisão. */
  remaining?: number;
  /** O que o time responsável diz sobre a própria tarefa. */
  report?: Report;
}

export interface Campaign {
  id: string;
  /** Nome escrito por quem importou ou chave de tradução nas empresas de exemplo. */
  name: string;
  media: Media;
  /** Linha de produto anunciada. É ela que liga o cronograma ao índice de detração. */
  line: string;
  start: number;
  /** Dia combinado de entrada no ar. */
  launch: number;
  /** Dias de veiculação comprados. */
  flight: number;
  /** Mídia comprada, em reais. */
  booked: number;
  tasks: Task[];
  aired?: number;
}

export interface Slot {
  id: string;
  team: Team;
  state: "done" | "doing" | "next";
  plan: [start: number, finish: number];
  forecast: [start: number, finish: number];
  /** Dias que a tarefa pode escorregar sem mexer na entrada no ar prevista. */
  slack: number;
  /** Dias além do plano. */
  late: number;
  critical: boolean;
}

export interface Schedule {
  slots: Slot[];
  /** Entrada no ar prevista. */
  end: number;
  delay: number;
  /** Do briefing à entrada no ar, sempre pela dependência que termina por último. */
  path: string[];
}

type Extra = Readonly<Record<string, number>>;

/** Ordem em que as tarefas podem acontecer. Falha se uma dependência não existe ou se há um ciclo. */
export function order(tasks: readonly Task[]): Task[] {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const waiting = new Map(tasks.map((task) => [task.id, new Set(task.after)]));
  for (const task of tasks) {
    for (const id of task.after) if (!byId.has(id)) throw new Error(`dependência inexistente: ${task.id} depende de ${id}`);
  }
  const sorted: Task[] = [];
  while (sorted.length < tasks.length) {
    const ready = tasks.filter((task) => waiting.get(task.id)?.size === 0);
    if (ready.length === 0) throw new Error("dependência circular no cronograma");
    for (const task of ready) {
      sorted.push(task);
      waiting.delete(task.id);
      for (const pending of waiting.values()) pending.delete(task.id);
    }
  }
  return sorted;
}

/**
 * Caminho crítico (CPM). O plano sai das durações combinadas; a previsão usa o que já aconteceu
 * e o que falta segundo cada time. `extra` soma dias a uma tarefa para simular um atraso.
 */
export function schedule(campaign: Campaign, today: number, extra: Extra = {}): Schedule {
  const tasks = order(campaign.tasks);
  const plan = new Map<string, [number, number]>();
  const forecast = new Map<string, [number, number]>();

  for (const task of tasks) {
    const planStart = Math.max(campaign.start, ...task.after.map((id) => plan.get(id)?.[1] ?? 0));
    plan.set(task.id, [planStart, planStart + task.days]);

    const more = extra[task.id] ?? 0;
    if (task.finished !== undefined && task.started !== undefined) {
      forecast.set(task.id, [task.started, task.finished]);
    } else if (task.started !== undefined) {
      const left = Math.max(1, task.remaining ?? task.days - (today - task.started));
      forecast.set(task.id, [task.started, today + Math.max(1, left + more)]);
    } else {
      const start = Math.max(today, campaign.start, ...task.after.map((id) => forecast.get(id)?.[1] ?? 0));
      forecast.set(task.id, [start, start + Math.max(1, (task.remaining ?? task.days) + more)]);
    }
  }

  const finishOf = (id: string) => forecast.get(id)?.[1] ?? 0;
  const end = Math.max(...tasks.map((task) => finishOf(task.id)));

  const latest = new Map<string, number>();
  for (const task of [...tasks].reverse()) {
    const next = tasks.filter((other) => other.after.includes(task.id));
    const limit = next.map((other) => {
      const [start, finish] = forecast.get(other.id) ?? [0, 0];
      return (latest.get(other.id) ?? end) - (finish - start);
    });
    latest.set(task.id, limit.length > 0 ? Math.min(...limit) : end);
  }

  const path: string[] = [];
  let step = tasks.filter((task) => finishOf(task.id) === end).at(-1);
  while (step) {
    path.unshift(step.id);
    const previous = tasks.filter((task) => step?.after.includes(task.id));
    step = previous.sort((a, b) => finishOf(b.id) - finishOf(a.id) || b.days - a.days)[0];
  }

  const slots = campaign.tasks.map((task): Slot => {
    const planned = plan.get(task.id) ?? [0, 0];
    const expected = forecast.get(task.id) ?? [0, 0];
    const state = task.finished !== undefined ? "done" : task.started !== undefined ? "doing" : "next";
    return {
      id: task.id,
      team: task.team,
      state,
      plan: planned,
      forecast: expected,
      slack: state === "done" ? 0 : Math.max(0, (latest.get(task.id) ?? end) - expected[1]),
      late: Math.max(0, expected[1] - planned[1]),
      critical: path.includes(task.id),
    };
  });

  return { slots, end, delay: Math.max(0, end - campaign.launch), path };
}

/** Mídia que vai ao ar sem a campanha pronta: dias de atraso vezes a verba diária comprada. */
export function exposed(campaign: Campaign, delay: number): number {
  return round((Math.min(Math.max(0, delay), campaign.flight) * campaign.booked) / campaign.flight);
}

export interface Impact {
  /** Quanto a entrada no ar se move. */
  end: number;
  delay: number;
  exposed: number;
  moved: { id: string; team: Team; days: number }[];
}

/** Quem é atingido, e em quantos dias, se uma tarefa atrasar mais `days`. */
export function impact(campaign: Campaign, today: number, taskId: string, days: number): Impact {
  const before = schedule(campaign, today);
  const after = schedule(campaign, today, { [taskId]: days });
  const moved = after.slots.flatMap((slot, i) => {
    const shift = slot.forecast[1] - (before.slots[i]?.forecast[1] ?? 0);
    return slot.id !== taskId && shift > 0 ? [{ id: slot.id, team: slot.team, days: shift }] : [];
  });
  return { end: after.end - before.end, delay: after.delay, exposed: exposed(campaign, after.delay), moved };
}

export interface Risk {
  /** Cada parte vai de 0 a 100 antes do peso. */
  delay: number;
  channel: number;
  deadline: number;
  score: number;
  level: "low" | "medium" | "high" | "critical";
}

/** Score = atraso × 0,40 + criticidade do canal × 0,35 + proximidade do prazo × 0,25. */
export function risk(input: { delay: number; media: Media; daysToLaunch: number }): Risk {
  const { weights, fullDelayDays, horizonDays, channel, levels } = rules.align;
  const parts = {
    delay: clamp((input.delay / fullDelayDays) * 100, 0, 100),
    channel: channel[input.media],
    deadline: clamp(100 - (input.daysToLaunch / horizonDays) * 100, 0, 100),
  };
  const score = round(parts.delay * weights.delay + parts.channel * weights.channel + parts.deadline * weights.deadline);
  const level =
    score >= levels.critical ? "critical" : score >= levels.high ? "high" : score >= levels.medium ? "medium" : "low";
  return { ...parts, score, level };
}

export interface Disagreement {
  upstream: string;
  downstream: string;
  /** Dias que o segundo time ainda não sabe que vai perder. */
  days: number;
}

/** Dois times contando histórias diferentes: quem depende diz "no prazo" e quem entrega já passou do plano. */
export function disagreements(campaign: Campaign, today: number): Disagreement[] {
  const { slots } = schedule(campaign, today);
  const slotOf = new Map(slots.map((slot) => [slot.id, slot]));
  const taskOf = new Map(campaign.tasks.map((task) => [task.id, task]));
  return campaign.tasks.flatMap((task) => {
    if (task.finished !== undefined || task.report !== "on_time") return [];
    return task.after.flatMap((id) => {
      const from = slotOf.get(id);
      const report = taskOf.get(id)?.report;
      const days = (from?.forecast[1] ?? 0) - (slotOf.get(task.id)?.plan[0] ?? 0);
      const told = from?.state !== "done" && (report === "late" || report === "blocked");
      return told && days > 0 ? [{ upstream: id, downstream: task.id, days }] : [];
    });
  });
}
