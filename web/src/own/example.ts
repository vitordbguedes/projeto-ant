import { NONE } from "../core/desk.ts";
import { blank, dayOf, type Own, type OwnCampaign, type OwnTask } from "../core/own.ts";
import { replay } from "../sim/operation.ts";
import { preset, TODAY } from "../sim/presets.ts";
import { NETWORKS, networkDays } from "../sim/scenario.ts";

/** Rede de lançamento com briefing, criação, jurídico, peças e estoque: um começo para trocar pelos próprios dados. */
const launchTasks = (): OwnTask[] => NETWORKS.launch.map((task) => ({ ...task, after: [...task.after] }));

export function template(today: number, name: string, line: string): Omit<OwnCampaign, "id"> {
  const start = today;
  const launch = today + networkDays("launch") + 5;
  return { name, media: "digital", line, start, launch, flight: 14, booked: 50_000, tasks: launchTasks() };
}

/** O dia da crise do café gelado quando ninguém age, trazido para a véspera de hoje. */
const CRISIS = TODAY + 14;
const SPAN = 70;

/** Uma operação de exemplo já em andamento: o jurídico atrasado e a reclamação subindo, nas datas de hoje. */
export function example(date: string, company: string, name: string): Own {
  const own = blank(date);
  const today = dayOf(date, own.day0);
  const start = today - 13;
  const facts: Record<string, Partial<OwnTask>> = {
    brief: { started: start, finished: start + 3 },
    creative: { started: start + 3, finished: start + 9 },
    page: { started: start + 9, finished: start + 13 },
    legal: { started: start + 9, due: today + 4 },
  };
  const tasks = launchTasks().map((task) => ({ ...task, ...facts[task.id] }));
  const world = replay(preset("cafe-serra"), CRISIS, [{ id: `align:gelado:${TODAY}`, day: TODAY, option: NONE }]).view();
  const mentions = world.mentions
    .filter(({ day, line }) => day > CRISIS - SPAN && day <= CRISIS && line !== "ground")
    .map((row) => ({ ...row, day: row.day - CRISIS + today - 1 }));
  return {
    ...own,
    company,
    contingency: 60_000,
    example: true,
    campaigns: [
      {
        id: "c1",
        name,
        media: "tv",
        line: "iced",
        start,
        launch: start + networkDays("launch"),
        flight: 14,
        booked: 200_000,
        tasks,
      },
    ],
    mentions,
  };
}
