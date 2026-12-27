import { clamp, sum } from "./num.ts";
import { rules, SOURCES, type Source } from "./rules.ts";

/** Prioridade = impacto ÷ esforço × 10. */
export const priority = (impact: number, effort: number): number => (impact / effort) * 10;

/** Uma recomendação acerta quando entrega ao menos 70% do que estimou. */
export const delivered = (estimate: number, actual: number): boolean => actual >= estimate * rules.trust.hitAt;

export interface Measured {
  source: Source;
  estimate: number;
  actual: number;
}

export interface SourceRecord {
  source: Source;
  measured: number;
  hits: number;
  /** Taxa de acerto observada, de 0 a 1. Nula sem medição. */
  rate: number | null;
  /** Intervalo de Wilson de 90% para a taxa. */
  low: number;
  high: number;
  /** Quanto a fonte costuma entregar de cada ponto prometido. Começa em 1 e se move com as medições. */
  delivery: number;
}

/** Intervalo de Wilson: diz entre quais valores a taxa real cabe, mesmo com poucas medições. */
export function wilson(hits: number, measured: number, z = rules.trust.z): [low: number, high: number] {
  if (measured === 0) return [0, 1];
  const p = hits / measured;
  const zz = z * z;
  const middle = p + zz / (2 * measured);
  const margin = z * Math.sqrt((p * (1 - p)) / measured + zz / (4 * measured * measured));
  const scale = 1 + zz / measured;
  return [clamp((middle - margin) / scale, 0, 1), clamp((middle + margin) / scale, 0, 1)];
}

export function recordOf(source: Source, history: readonly Measured[]): SourceRecord {
  const own = history.filter((item) => item.source === source);
  const hits = own.filter((item) => delivered(item.estimate, item.actual)).length;
  const [low, high] = wilson(hits, own.length);
  const weight = rules.trust.deliveryPriorWeight;
  const share = sum(own, (item) => (item.estimate > 0 ? clamp(item.actual / item.estimate, 0, 1.5) : 0));
  return {
    source,
    measured: own.length,
    hits,
    rate: own.length > 0 ? hits / own.length : null,
    low,
    high,
    delivery: (weight + share) / (weight + own.length),
  };
}

/** Ordena pelo pior caso do intervalo: duas de duas não passa na frente de catorze de dezoito. */
export function ranking(history: readonly Measured[]): SourceRecord[] {
  return SOURCES.map((source) => recordOf(source, history)).sort((a, b) => b.low - a.low || b.measured - a.measured);
}

/** Estimativa corrigida pelo histórico da fonte. */
export const calibrated = (estimate: number, record: SourceRecord): number => estimate * record.delivery;

/** Prioridade corrigida: a mesma conta, com o desconto de quem costuma prometer mais do que entrega. */
export const weighted = (impact: number, effort: number, record: SourceRecord): number =>
  priority(impact, effort) * record.delivery;

export interface Raised {
  id: string;
  key: string;
  day: number;
  /** Número que motivou a recomendação. */
  evidence: number;
}

/** Sugestão: a maior prioridade corrigida. É ponto de partida para quem decide, nunca a decisão. */
export function suggested<T extends { source: Source; impact: number; effort: number }>(
  options: readonly T[],
  history: readonly Measured[],
): T | undefined {
  const score = (option: T) => weighted(option.impact, option.effort, recordOf(option.source, history));
  return [...options].sort((a, b) => score(b) - score(a))[0];
}

/** O que dá para dizer de uma fonte hoje: pouca medição, costuma entregar, costuma não entregar ou ainda incerto. */
export type Confidence = "few" | "good" | "weak" | "mixed";

export function confidence({ measured, low, high }: SourceRecord): Confidence {
  if (measured < rules.trust.fewMeasured) return "few";
  if (low >= 0.5) return "good";
  return high <= 0.5 ? "weak" : "mixed";
}

/** Aponta a recomendação que volta em até 28 dias sem o número que a motivou ter mudado ao menos 10%. */
export function repeated(previous: readonly Raised[], next: Raised): Raised | undefined {
  return previous.findLast(
    (item) =>
      item.key === next.key &&
      next.day - item.day <= rules.trust.repeatWithin &&
      Math.abs(next.evidence - item.evidence) < Math.abs(item.evidence) * rules.trust.newDataAt,
  );
}

/** Efeito real = o que a projeção registrada antes da decisão previa menos o que aconteceu. */
export function effect(projection: readonly number[], observed: number): number {
  return projection.length > 0 ? sum(projection, (value) => value) / projection.length - observed : 0;
}
