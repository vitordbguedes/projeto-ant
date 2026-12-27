import { NONE } from "../web/src/core/desk.ts";
import { round, sum } from "../web/src/core/num.ts";
import { type Decider, type Operation, run } from "../web/src/sim/operation.ts";
import { companyOf, draw, type Scenario, SECTORS, type Sector } from "../web/src/sim/scenario.ts";

export const DAYS = 150;
const CHANNELS = ["instagram", "x", "tiktok", "complaints", "desk"];

/** Operações sorteadas em oito setores e sete níveis de reclamação, para nenhum resultado depender de um exemplo só. */
export function scenarios(name: string, count: number): Scenario[] {
  const sectors = Object.keys(SECTORS) as Sector[];
  return Array.from({ length: count }, (_, i) => {
    const seed = `${name}-${i}`;
    const sector = sectors[i % sectors.length] ?? "food";
    const input = { name: seed, sector, size: "medium", channels: CHANNELS, negative: 0.12 + (i % 7) * 0.02 } as const;
    return draw(companyOf(input, seed), seed, 0, DAYS);
  });
}

export const idle: Decider = () => NONE;
export const simulate = (scenario: Scenario, decide: Decider = idle): Operation => run(scenario, DAYS, decide);

export const mean = (values: readonly number[]): number => (values.length > 0 ? sum(values, (value) => value) / values.length : 0);
export const median = (values: readonly number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
export const spread = (values: readonly number[]): number => {
  const middle = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - middle) ** 2)));
};
export const share = (count: number, total: number): number => (total > 0 ? round((count / total) * 100, 1) : 0);
export const tidy = (value: number, digits = 1): number => round(value, digits);
