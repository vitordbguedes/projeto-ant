import { useState } from "react";
import { type Campaign, exposed, risk, type Schedule, schedule } from "../core/align.ts";
import { daily, detect, type Limit } from "../core/nest.ts";
import type { Snapshot } from "../core/snapshot.ts";
import { narrate, weekOf } from "../core/week.ts";
import { lower, useLanguage } from "../i18n/index.tsx";
import { campaignName } from "../ui/Board.tsx";
import { copy } from "../ui/copy.ts";
import { WideTable } from "../ui/WideTable.tsx";
import { type Score, scoreOf } from "./useOperation.ts";

interface Row {
  campaign: Campaign;
  plan: Schedule;
  exposed: number;
  score: number;
}

/**
 * Campanhas que ainda pedem atenção, em ordem de mídia exposta. O score não ordena a fila porque
 * não olha para dinheiro: o experimento em evidencia/fila.ts mostra quanto isso custa.
 */
export function inOrder(snapshot: Snapshot): Row[] {
  const { today } = snapshot;
  return snapshot.campaigns
    .filter((campaign) => campaign.aired === undefined || today < campaign.aired + campaign.flight)
    .map((campaign): Row => {
      const plan = schedule(campaign, today);
      const onAir = campaign.aired !== undefined;
      const { score } = risk({ delay: plan.delay, media: campaign.media, daysToLaunch: campaign.launch - today });
      return { campaign, plan, exposed: onAir ? 0 : exposed(campaign, plan.delay), score: onAir ? 0 : score };
    })
    .sort((a, b) => b.exposed - a.exposed || b.score - a.score);
}

export function Campaigns({
  snapshot,
  chosen,
  onChoose,
}: {
  snapshot: Snapshot;
  chosen: string | undefined;
  onChoose(id: string, line: string): void;
}) {
  const { t, fmt } = useLanguage();
  const { queue } = t.room;
  return (
    <section>
      <h2>{queue.title}</h2>
      <p>{queue.note}</p>
      <WideTable label={queue.title}>
        <table className="queue">
          <thead>
            <tr>
              <th scope="col">{queue.campaign}</th>
              <th scope="col">{queue.airs}</th>
              <th scope="col" className="extra">
                {queue.holds}
              </th>
              <th scope="col" className="num">
                {queue.delay}
              </th>
              <th scope="col" className="num">
                {queue.exposed}
              </th>
              <th scope="col" className="num extra">
                {queue.risk}
              </th>
            </tr>
          </thead>
          <tbody>
            {inOrder(snapshot).map(({ campaign, plan, exposed: value, score }) => {
              const holding = plan.path.find((id) => plan.slots.find((slot) => slot.id === id)?.state !== "done");
              const onAir = campaign.aired !== undefined;
              return (
                <tr key={campaign.id} className={campaign.id === chosen ? "chosen" : undefined}>
                  <th scope="row">
                    <button type="button" onClick={() => onChoose(campaign.id, campaign.line)}>
                      {campaignName(campaign, t)}
                    </button>
                    <small>{t.names.media[campaign.media]}</small>
                  </th>
                  <td>{onAir ? queue.onAir : fmt.date(campaign.launch)}</td>
                  <td className="extra">{holding ? (t.names.tasks[holding] ?? holding) : ""}</td>
                  <td className="num">{plan.delay > 0 && !onAir ? t.board.late(plan.delay) : onAir ? "" : queue.onTime}</td>
                  <td className="num">{value > 0 ? fmt.money(value) : ""}</td>
                  <td className="num extra">{onAir ? "" : score}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </WideTable>
    </section>
  );
}

const SPARK = { width: 150, height: 34, days: 28 };

/** Os últimos dias de uma linha. `top` é o mesmo para todas, para dar para comparar uma com a outra. */
function Spark({ limits, top }: { limits: readonly Limit[]; top: number }) {
  const { width, height } = SPARK;
  const x = (i: number) => 3 + (i / Math.max(1, limits.length - 1)) * (width - 6);
  const y = (value: number) => height - 3 - (Math.min(value, top) / top) * (height - 6);
  const path = (pick: (limit: Limit) => number | null) =>
    limits.flatMap((limit, i) => {
      const value = pick(limit);
      return value === null ? [] : [`${x(i).toFixed(1)} ${y(value).toFixed(1)}`];
    });
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="spark" aria-hidden="true">
      <polyline points={path((limit) => limit.upper).join(" ")} className="limit" />
      <polyline points={path((limit) => limit.value).join(" ")} className="line" />
      {limits.map((limit, i) =>
        limit.out && limit.alert ? <circle key={limit.day} cx={x(i)} cy={y(limit.value ?? 0)} r={2.6} /> : null,
      )}
    </svg>
  );
}

export function Lines({ snapshot, chosen, onChoose }: { snapshot: Snapshot; chosen: string; onChoose(line: string): void }) {
  const { t, fmt } = useLanguage();
  const { lines } = t.room;
  const rows = snapshot.lines.map((line) => ({ line, ...detect(daily(snapshot.mentions, 0, snapshot.today, { line })) }));
  const recent = rows.flatMap((row) => row.limits.slice(-SPARK.days));
  const top = Math.max(...recent.map((limit) => Math.max(limit.value ?? 0, limit.upper ?? 0)));
  return (
    <section>
      <h2>{lines.title}</h2>
      <p>{lines.note}</p>
      <WideTable label={lines.title}>
        <table className="queue">
          <thead>
            <tr>
              <th scope="col">{lines.line}</th>
              <th scope="col">{lines.days}</th>
              <th scope="col" className="num">
                {t.board.index}
              </th>
              <th scope="col" className="num extra">
                {t.board.limit}
              </th>
              <th scope="col">{lines.state}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ line, limits, alerts }) => {
              const last = limits.at(-1);
              const open = alerts.at(-1);
              const running = open && open.end === undefined ? snapshot.today - open.opened + 1 : 0;
              return (
                <tr key={line} className={line === chosen ? "chosen" : undefined}>
                  <th scope="row">
                    <button type="button" onClick={() => onChoose(line)}>
                      {t.names.lines[line] ?? line}
                    </button>
                  </th>
                  <td>
                    <Spark limits={limits.slice(-SPARK.days)} top={top} />
                  </td>
                  <td className="num">{fmt.percent(last?.value ?? 0)}</td>
                  <td className="num extra">{last?.upper ? fmt.percent(last.upper) : ""}</td>
                  <td className={running ? "due" : undefined}>{running ? lines.alert(running) : lines.normal}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </WideTable>
    </section>
  );
}

/** A mesma operação com e sem as decisões do visitante. Fora da simulação esta conta não existe. */
export function ScoreTable({ snapshot, nobody }: { snapshot: Snapshot; nobody: Score | undefined }) {
  const { t, fmt } = useLanguage();
  const { score } = t.room;
  const own = scoreOf(snapshot);
  const rows: [string, string, string][] = nobody
    ? [
        [score.lost, fmt.money(own.lost), fmt.money(nobody.lost)],
        [score.alert, fmt.whole(own.alertDays), fmt.whole(nobody.alertDays)],
        [score.spent, fmt.money(own.spent), fmt.money(0)],
        [score.hits, own.measured > 0 ? score.of(own.hits, own.measured) : score.none, ""],
      ]
    : [];
  return (
    <section>
      <h2>{score.title}</h2>
      <p>{nobody ? score.note : score.empty}</p>
      {nobody && (
        <table>
          <thead>
            <tr>
              <td />
              <th scope="col" className="num">
                {score.you}
              </th>
              <th scope="col" className="num">
                {score.nobody}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, mine, theirs]) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td className="num">{mine}</td>
                <td className="num">{theirs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function WeekText({ snapshot }: { snapshot: Snapshot }) {
  const { t, lang } = useLanguage();
  const [copied, setCopied] = useState("");
  const week = weekOf(snapshot);
  if (!week) return null;
  const { text } = narrate(week, lang, lower(t.names.lines[week.line] ?? week.line));
  return (
    <section>
      <h2>{t.room.week.title}</h2>
      <p>{t.room.week.note}</p>
      <blockquote>{text}</blockquote>
      <p className="actions">
        <button
          type="button"
          className="line-button"
          onClick={async () => {
            if (await copy(text)) setCopied(text);
          }}
        >
          {copied === text ? t.room.week.copied : t.room.week.copy}
        </button>
      </p>
    </section>
  );
}
