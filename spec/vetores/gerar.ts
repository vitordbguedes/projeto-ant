/**
 * Casos de conferência entre o motor do site (TypeScript) e o da API (Python), e as planilhas de exemplo.
 * `node spec/vetores/gerar.ts` grava; com `--conferir`, falha se o que está gravado não é o que o código produz.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { exposed, risk, schedule } from "../../web/src/core/align.ts";
import { daily, decompose, detect, pool } from "../../web/src/core/nest.ts";
import { CAUSES } from "../../web/src/core/rules.ts";
import { replay } from "../../web/src/sim/operation.ts";
import { PRESETS, preset, TODAY } from "../../web/src/sim/presets.ts";
import { DAY0 } from "../../web/src/sim/scenario.ts";

const files = new Map<string, string>();
const json = (name: string, cases: readonly unknown[]) =>
  files.set(`spec/vetores/${name}.json`, `[\n${cases.map((item) => JSON.stringify(item)).join(",\n")}\n]\n`);

const companies = PRESETS;
const views = companies.flatMap((id) => [60, 120, TODAY].map((day) => replay(preset(id), day, []).view()));

json(
  "align",
  views.flatMap((view) =>
    view.campaigns.map((campaign) => {
      const plan = schedule(campaign, view.today);
      const daysToLaunch = campaign.launch - view.today;
      const { score } = risk({ delay: plan.delay, media: campaign.media, daysToLaunch });
      return { today: view.today, campaign, plan, exposed: exposed(campaign, plan.delay), score };
    }),
  ),
);

json(
  "nest",
  companies.flatMap((id) => {
    const view = replay(preset(id), TODAY, []).view();
    return view.lines.map((line) => {
      const points = daily(view.mentions, 0, view.today, { line });
      const { limits, alerts } = detect(points);
      return {
        company: id,
        line,
        points: points.map((point) => [point.total, ...CAUSES.map((cause) => point.causes[cause])]),
        limits: limits.map(({ value, center, upper, out, alert }) => [value, center, upper, out, alert]),
        alerts: alerts.map((alert) => {
          const base = new Set(alert.baseline);
          const last = alert.end === undefined ? Infinity : alert.end - 1;
          const before = pool(points.filter((point) => base.has(point.day)));
          const now = pool(points.filter((point) => point.day >= alert.start && point.day <= last));
          return { ...alert, causes: decompose(before, now).map((part) => [part.cause, part.points]) };
        }),
      };
    });
  }),
);

const decided = replay(preset("cafe-serra"), TODAY + 17, [{ id: `align:gelado:${TODAY}`, day: TODAY, option: "fasttrack" }]);
json("livro", decided.view().ledger);

const iso = (day: number | undefined) =>
  day === undefined ? "" : new Date(Date.parse(`${DAY0}T00:00:00Z`) + day * 86_400_000).toISOString().slice(0, 10);
const csv = (name: string, rows: readonly (readonly (string | number)[])[]) =>
  files.set(`api/exemplos/${name}.csv`, `${rows.map((row) => row.join(";")).join("\n")}\n`);
const cafe = replay(preset("cafe-serra"), TODAY, []).view();

csv("mencoes", [
  ["data", "linha", "canal", "total", "positivas"].concat(
    "preco,atendimento,qualidade,falta_de_produto,entrega,app_e_site,mensagem".split(","),
  ),
  ...cafe.mentions
    .filter((row) => row.day > TODAY - 90)
    .map((row) => [iso(row.day), row.line, row.channel, row.total, row.positive, ...CAUSES.map((cause) => row.causes[cause] ?? 0)]),
]);
csv("tarefas", [
  "campanha,midia,linha,inicio,entrada_no_ar,dias_no_ar,verba".split(",").concat(
    "tarefa,time,duracao,depende_de,iniciada,terminada,faltam".split(","),
  ),
  ...cafe.campaigns
    .filter((item) => item.aired === undefined)
    .flatMap((item) =>
      item.tasks.map((task) => [
        ...[item.id, item.media, item.line, iso(item.start), iso(item.launch), item.flight, item.booked],
        ...[task.id, task.team, task.days, task.after.join("|"), iso(task.started), iso(task.finished), task.remaining ?? ""],
      ]),
    ),
]);

const root = new URL("../../", import.meta.url);
let stale = 0;
for (const [name, text] of files) {
  const url = new URL(name, root);
  if (!process.argv.includes("--conferir")) writeFileSync(url, text);
  else if (readFileSync(url, "utf8") !== text) {
    console.error(`${name} não confere com o código. Rode: node spec/vetores/gerar.ts`);
    stale++;
  }
}
console.log(stale ? `${stale} arquivo(s) velho(s)` : `${files.size} arquivos conferem`);
process.exitCode = stale ? 1 : 0;
