import { useMemo, useState } from "react";
import { exposed } from "../core/align.ts";
import { NONE } from "../core/desk.ts";
import { daily, detect } from "../core/nest.ts";
import { sum } from "../core/num.ts";
import type { Case, Snapshot } from "../core/snapshot.ts";
import { type Operation, replay, run, type Truth } from "../sim/operation.ts";
import { LAST_DAY, TODAY } from "../sim/presets.ts";
import { type Setup, scenarioOf } from "./link.ts";

interface Session {
  company: Setup["company"];
  world: Operation;
  snapshot: Snapshot;
}

const start = ({ company, day, choices }: Setup): Session => {
  const world = replay(scenarioOf(company), day, choices);
  return { company, world, snapshot: world.view() };
};

/** O que uma operação custou até hoje, contado do dia em que o visitante assumiu. */
export interface Score {
  /** Mídia que não foi ao ar por atraso, mais a que foi ao ar sem produto na loja. */
  lost: number;
  alertDays: number;
  spent: number;
  hits: number;
  measured: number;
}

export function scoreOf(snapshot: Snapshot): Score {
  const mine = snapshot.cases.filter((item) => item.decision?.by === "visitor");
  const measured = mine.filter((item) => item.result && item.result.hit !== null);
  const aired = snapshot.ledger.filter((entry) => entry.kind === "aired" && entry.day >= TODAY);
  const alerts = snapshot.lines.map((line) => detect(daily(snapshot.mentions, 0, snapshot.today, { line })).limits);
  return {
    lost: sum(aired, (entry) => {
      const campaign = snapshot.campaigns.find((item) => item.id === entry.data["campaign"]);
      return Number(entry.data["lost"]) + (campaign ? exposed(campaign, Number(entry.data["days_without_stock"])) : 0);
    }),
    alertDays: sum(alerts, (limits) => limits.filter((limit) => limit.day >= TODAY && limit.alert).length),
    spent: sum(mine, (item) => item.decision?.cost ?? 0),
    hits: measured.filter((item) => item.result?.hit).length,
    measured: measured.length,
  };
}

export interface Room {
  company: Setup["company"];
  snapshot: Snapshot;
  pending: readonly Case[];
  truth: Truth;
  ended: boolean;
  setup: Setup;
  /** A mesma operação, no mesmo dia, sem nenhuma decisão do visitante. Só existe porque é simulação. */
  nobody: Score | undefined;
  open(setup: Setup): void;
  step(): void;
  untilNext(): void;
  decide(id: string, option: string): void;
  ahead(id: string): number[];
}

export function useOperation(initial: Setup): Room {
  const [session, setSession] = useState<Session>(() => start(initial));
  const { company, world, snapshot } = session;
  const refresh = () => setSession({ company, world, snapshot: world.view() });
  const { today } = snapshot;
  const decided = world.choices.length;
  const nobody = useMemo(
    () => (decided > 0 && today > TODAY ? scoreOf(run(world.scenario, today, () => NONE).view()) : undefined),
    [world, decided, today],
  );

  return {
    company,
    snapshot,
    nobody,
    pending: world.pending,
    truth: world.truth,
    ended: today >= LAST_DAY,
    setup: { company, day: today, choices: [...world.choices] },
    open: (setup) => setSession(start(setup)),
    step() {
      if (world.day < LAST_DAY) world.step();
      refresh();
    },
    untilNext() {
      const known = world.cases.length;
      while (world.day < LAST_DAY && world.cases.length === known) world.step();
      refresh();
    },
    decide(id, option) {
      world.decide(id, option);
      refresh();
    },
    ahead: (id) => world.ahead(id),
  };
}
