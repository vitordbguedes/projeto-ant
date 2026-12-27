import type { Campaign } from "./align.ts";
import type { Entry } from "./ledger.ts";
import type { MentionRow } from "./nest.ts";
import type { Cause, Source } from "./rules.ts";

export type Origin = "simulated" | "imported" | "api";

/** Uma saída possível para um caso, com a fonte que a sustenta e o que ela promete. */
export interface Option {
  id: string;
  source: Source;
  impact: number;
  effort: number;
  /** Custo em reais, tirado da verba de contingência. */
  cost: number;
  /** Dias recuperados (Align) ou pontos do índice (Nest). */
  estimate: number;
  /** Tarefa que a ação encurta. Só existe no Align. */
  target?: string;
}

export interface Decision {
  day: number;
  by: "team" | "visitor";
  /** Id da opção escolhida ou "none", quando a escolha foi não agir. */
  option: string;
  cost: number;
  estimate: number;
  /** O que aconteceria sem ação, registrado antes de agir: 7 dias de índice (Nest) ou a duração da tarefa em dias (Align). */
  projection: number[];
}

export interface Result {
  day: number;
  expected: number;
  observed: number;
  /** Efeito medido, na unidade da estimativa. */
  effect: number;
  /** Nulo quando a escolha foi não agir: não há promessa para conferir. */
  hit: boolean | null;
}

interface CaseBase {
  id: string;
  opened: number;
  line: string;
  options: Option[];
  /** Caso anterior com a mesma recomendação e sem dado novo que a justifique. */
  repeats?: string;
  decision?: Decision;
  result?: Result;
}
export interface AlignCase extends CaseBase {
  module: "align";
  campaign: string;
  /** Tarefa que segura o caminho crítico no dia em que o caso abriu. */
  task: string;
  delay: number;
  score: number;
  exposed: number;
}
export interface NestCase extends CaseBase {
  module: "nest";
  cause: Cause;
  value: number;
  upper: number;
  center: number;
  /** Pontos que a causa principal somou ao índice. */
  points: number;
}
export type Case = AlignCase | NestCase;

/** Contrato único entre quem produz os dados (simulador, planilha importada, API) e quem os lê (as telas). */
export interface Snapshot {
  version: 1;
  origin: Origin;
  company: string;
  /** Data do dia 0, em ISO. */
  day0: string;
  today: number;
  lines: string[];
  channels: string[];
  mentions: MentionRow[];
  campaigns: Campaign[];
  cases: Case[];
  ledger: Entry[];
  contingency: { total: number; left: number };
}
