import { round, sum } from "./num.ts";
import { CAUSES, type Cause, rules } from "./rules.ts";

/** Contagem de menções de um dia, numa linha de produto e num canal. Negativa é a soma das causas. */
export interface MentionRow {
  day: number;
  line: string;
  channel: string;
  total: number;
  positive: number;
  causes: Partial<Record<Cause, number>>;
}

export interface Pool {
  total: number;
  positive: number;
  negative: number;
  causes: Record<Cause, number>;
}
export interface DailyPoint extends Pool {
  day: number;
}

export interface Filter {
  line?: string | undefined;
  channel?: string | undefined;
}

const emptyCauses = (): Record<Cause, number> => Object.fromEntries(CAUSES.map((cause) => [cause, 0])) as Record<Cause, number>;

export const emptyPool = (): Pool => ({ total: 0, positive: 0, negative: 0, causes: emptyCauses() });

function add(pool: Pool, row: { total: number; positive: number; causes: Partial<Record<Cause, number>> }): void {
  pool.total += row.total;
  pool.positive += row.positive;
  for (const cause of CAUSES) {
    const count = row.causes[cause] ?? 0;
    pool.causes[cause] += count;
    pool.negative += count;
  }
}

/** Soma dias ou grupos. O índice de um período sai das contagens somadas, nunca da média de percentuais. */
export function pool(items: readonly Pool[]): Pool {
  const total = emptyPool();
  for (const item of items) add(total, item);
  return total;
}

export function daily(rows: readonly MentionRow[], from: number, to: number, filter: Filter = {}): DailyPoint[] {
  const days = Array.from({ length: Math.max(0, to - from + 1) }, (_, i): DailyPoint => ({ day: from + i, ...emptyPool() }));
  for (const row of rows) {
    if (filter.line !== undefined && row.line !== filter.line) continue;
    if (filter.channel !== undefined && row.channel !== filter.channel) continue;
    const point = days[row.day - from];
    if (point) add(point, row);
  }
  return days;
}

/** Índice de detração = menções negativas ÷ total × 100. Sem menção não há índice. */
export const rate = (items: Pool): number | null => (items.total > 0 ? (items.negative / items.total) * 100 : null);

/** Índice de 7 dias: negativas dos últimos 7 dias ÷ total dos últimos 7 dias × 100. */
export function index(points: readonly DailyPoint[], window = rules.nest.window): (number | null)[] {
  return points.map((_, i) => (i + 1 < window ? null : rate(pool(points.slice(i + 1 - window, i + 1)))));
}

export interface Limit {
  day: number;
  value: number | null;
  /** Linha central e limite superior, em pontos do índice. Nulos enquanto não há base suficiente. */
  center: number | null;
  upper: number | null;
  /** O dia passou do limite. */
  out: boolean;
  /** Faz parte de um alerta aberto. */
  alert: boolean;
}

export interface Alert {
  /** Primeiro dos dois dias seguidos acima do limite. */
  start: number;
  /** Dia em que o alerta abriu, com dois dias de confirmação. */
  opened: number;
  /** Primeiro dia de volta ao normal, ou dia em que uma segunda onda começou. Indefinido enquanto está aberto. */
  end?: number;
  /** Dias com que o alerta é comparado para achar a causa. */
  baseline: number[];
}

export interface Detection {
  limits: Limit[];
  alerts: Alert[];
}

export interface Baseline {
  /** Proporção de negativas, de 0 a 1. */
  center: number;
  /** Quantas vezes o dia a dia varia mais do que o acaso explicaria. */
  spread: number;
}

/**
 * Linha de base da carta de controle p′: feita para proporções com volume que muda todo dia.
 * A dispersão é o desvio-padrão dos dias normais, já descontado o acaso esperado para cada volume.
 */
export function baselineOf(points: readonly DailyPoint[]): Baseline | null {
  const used = points.filter((point) => point.total > 0);
  if (used.length < rules.nest.minBaseline) return null;
  const base = pool(used);
  const center = base.negative / base.total;
  if (center === 0 || center === 1) return { center, spread: 1 };
  const scores = used.map(
    (point) => (point.negative / point.total - center) / Math.sqrt((center * (1 - center)) / point.total),
  );
  const mean = sum(scores, (score) => score) / scores.length;
  const spread = Math.sqrt(sum(scores, (score) => (score - mean) ** 2) / (scores.length - 1));
  return { center, spread: Math.max(1, spread) };
}

/**
 * Lê a série na ordem em que ela aconteceu. Cada dia é comparado com os 28 dias normais anteriores e
 * o alerta abre com dois dias seguidos acima do limite: um dia fora pode ser acaso.
 * Dias de alerta ficam fora da base para uma crise não virar o novo normal.
 */
export function detector(): Detection & { push(point: DailyPoint): Limit } {
  const { baseline, sigmas, minMentions, closeAfter, wave } = rules.nest;
  const limits: Limit[] = [];
  const alerts: Alert[] = [];
  let normal: DailyPoint[] = [];
  let doubt: DailyPoint | undefined;
  let open: Alert | undefined;
  let frozen: Baseline | null = null;
  let calm = 0;
  let peak = 0;
  let low = 0;

  const settle = (point: DailyPoint) => {
    normal = [...normal, point].slice(-baseline);
  };
  const begin = (alert: Alert, height: number) => {
    open = alert;
    alerts.push(alert);
    calm = 0;
    peak = height;
    low = height;
  };

  const read = (point: DailyPoint): Limit => {
    const base: Baseline | null = open ? frozen : baselineOf(normal);
    const value = rate(point);
    if (!base || value === null) {
      if (value !== null) settle(point);
      return { day: point.day, value, center: null, upper: null, out: false, alert: false };
    }
    const noise = base.spread * Math.sqrt((base.center * (1 - base.center)) / point.total) * 100;
    const center = base.center * 100;
    const upper = Math.min(100, center + sigmas * noise);
    const out = point.total >= minMentions && value > upper;
    const height = noise > 0 ? (value - center) / noise : 0;

    if (open) {
      const fell = low < peak * (1 - wave.fall);
      if (out && fell && point.day - open.opened >= wave.after && height - low > wave.sigmas) {
        open.end = point.day;
        begin({ start: point.day, opened: point.day, baseline: [point.day - 2, point.day - 1] }, height);
      }
      low = height > peak ? height : Math.min(low, height);
      peak = Math.max(peak, height);
      calm = value <= center + noise ? calm + 1 : 0;
      if (calm >= closeAfter) {
        open.end = point.day - closeAfter + 1;
        open = undefined;
        settle(point);
      }
    } else if (out && doubt) {
      frozen = base;
      begin({ start: doubt.day, opened: point.day, baseline: normal.map((item) => item.day) }, height);
      doubt = undefined;
    } else {
      if (doubt) settle(doubt);
      doubt = out ? point : undefined;
      if (!out) settle(point);
    }
    return { day: point.day, value, center, upper, out, alert: open !== undefined };
  };

  return {
    limits,
    alerts,
    push(point) {
      const limit = read(point);
      limits.push(limit);
      return limit;
    },
  };
}

export function detect(points: readonly DailyPoint[]): Detection {
  const { push, limits, alerts } = detector();
  for (const point of points) push(point);
  return { limits, alerts };
}

export interface Contribution {
  cause: Cause;
  /** Pontos que a causa somou ao índice. A soma de todas é a variação inteira. */
  points: number;
  now: number;
  before: number;
}

/** Causa raiz: quantos pontos da variação do índice vêm de cada causa. A conta fecha sem sobra. */
export function decompose(before: Pool, now: Pool): Contribution[] {
  if (before.total === 0 || now.total === 0) return [];
  return CAUSES.map((cause) => {
    const a = (before.causes[cause] / before.total) * 100;
    const b = (now.causes[cause] / now.total) * 100;
    return { cause, points: b - a, now: b, before: a };
  }).sort((a, b) => b.points - a.points);
}

export interface GroupEffect {
  group: string;
  /** Pontos que vêm de o grupo ter ficado mais negativo. */
  rate: number;
  /** Pontos que vêm de o grupo ter ganhado peso na conversa. */
  mix: number;
}

/**
 * Decomposição de Kitagawa por linha ou canal. Separa "falaram pior" de "falaram mais de quem já ia mal",
 * que num índice agregado parecem a mesma coisa.
 */
export function shift(before: Readonly<Record<string, Pool>>, now: Readonly<Record<string, Pool>>): GroupEffect[] {
  const totalBefore = sum(Object.values(before), (item) => item.total);
  const totalNow = sum(Object.values(now), (item) => item.total);
  if (totalBefore === 0 || totalNow === 0) return [];
  const groups = [...new Set([...Object.keys(before), ...Object.keys(now)])];
  return groups.map((group) => {
    const a = before[group] ?? emptyPool();
    const b = now[group] ?? emptyPool();
    const weightA = a.total / totalBefore;
    const weightB = b.total / totalNow;
    const rateB = rate(b) ?? rate(a) ?? 0;
    const rateA = rate(a) ?? rateB;
    return { group, rate: ((weightA + weightB) / 2) * (rateB - rateA), mix: ((rateA + rateB) / 2) * (weightB - weightA) };
  });
}

/** Excesso de cada dia desde o começo de um alerta, em pontos acima da linha central. */
export function excessSince(detection: Detection, start: number): number[] {
  return detection.limits
    .filter((limit) => limit.day >= start)
    .map(({ value, center }) => (value !== null && center !== null ? Math.max(0, value - center) : 0));
}

/** Altura de uma crise: excesso já observado ÷ o que a curva típica teria nesses mesmos dias. */
const heightOf = (excess: readonly number[], curve: readonly number[]): number =>
  sum(excess, (value) => value) /
  Math.max(
    0.05,
    sum([...excess.keys()], (i) => curve[Math.min(i, curve.length - 1)] ?? 0),
  );

/**
 * Curva típica de uma crise, dia a dia, em proporção da altura dela. Começa numa curva combinada
 * (spec/rules.json) e vai virando a da própria empresa a cada alerta encerrado.
 */
export function typicalCurve(detections: readonly Detection[]): { curve: number[]; learned: number } {
  const { curve: agreed, curveWeight } = rules.nest;
  const past = detections.flatMap((detection) =>
    detection.alerts.flatMap((alert) =>
      alert.end === undefined ? [] : [excessSince(detection, alert.start).slice(0, agreed.length)],
    ),
  );
  const height = sum(past, (excess) => heightOf(excess.slice(0, 2), agreed));
  if (past.length === 0 || height === 0) return { curve: [...agreed], learned: 0 };
  const weight = (height / past.length) * curveWeight;
  const curve = agreed.map((value, i) => (weight * value + sum(past, (excess) => excess[i] ?? 0)) / (weight + height));
  return { curve, learned: past.length };
}

/**
 * Projeção sem ação para os próximos 7 dias: linha de base + altura da crise × curva típica.
 * `hold` são os dias em que a causa ainda vai estar de pé: a crise fica no alto até lá e só depois esfria.
 * É estimativa, aparece como tal e é registrada antes da decisão.
 */
export function project(center: number, excess: readonly number[], curve: readonly number[], hold = 0): number[] {
  const height = heightOf(excess, curve);
  const top = curve.indexOf(Math.max(...curve));
  const at = (day: number) => curve[Math.min(day, curve.length - 1)] ?? 0;
  return Array.from({ length: rules.nest.horizon }, (_, i) => {
    const age = excess.length + i;
    const share = hold === 0 ? at(age) : at(Math.min(age, top + Math.max(0, i - hold + 1)));
    return round(Math.min(100, center + height * share), 4);
  });
}
