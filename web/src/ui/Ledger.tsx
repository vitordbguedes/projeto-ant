import { NONE } from "../core/desk.ts";
import type { Entry, Value } from "../core/ledger.ts";
import type { Snapshot } from "../core/snapshot.ts";
import { type Format, useLanguage } from "../i18n/index.tsx";
import type { Dictionary } from "../i18n/pt.ts";

const text = (value: Value | undefined): string => (value === null || value === undefined ? "" : String(value));

/** Um registro do livro em uma frase. O conteúdo original continua no hash. */
export function describe(entry: Entry, snapshot: Snapshot, t: Dictionary, fmt: Format): string {
  const { data } = entry;
  const item = snapshot.cases.find(({ id }) => id === data["case"]);
  if (entry.kind === "aired") {
    const campaign = snapshot.campaigns.find(({ id }) => id === data["campaign"]);
    return t.log.aired(campaign ? t.names.media[campaign.media] : text(data["campaign"]), Number(data["late"]), Number(data["days_without_stock"]));
  }
  if (entry.kind === "opened") {
    return item?.module === "nest"
      ? t.log.openedNest(t.names.causes[item.cause].toLowerCase(), fmt.percent(item.value))
      : t.log.openedAlign(t.names.tasks[text(data["task"])] ?? text(data["task"]), Number(data["delay"]));
  }
  if (entry.kind === "decided") {
    const cost = Number(data["cost"]);
    const name = t.names.plays[text(data["option"])] ?? text(data["option"]);
    return t.log.decided(cost > 0 ? `${name.toLowerCase()}, ${fmt.money(cost)}` : name.toLowerCase());
  }
  if (!item?.decision || item.decision.option === NONE) return t.log.measuredNone;
  const { estimate } = item.decision;
  return item.module === "nest"
    ? t.log.measuredPoints(fmt.points(Number(data["effect"])), fmt.points(estimate))
    : t.log.measuredDays(Number(data["effect"]), estimate);
}

export function LedgerList({ entries, snapshot }: { entries: readonly Entry[]; snapshot: Snapshot }) {
  const { t, fmt } = useLanguage();
  return (
    <ol className="ledger" aria-live="polite">
      {entries.map((entry) => (
        <li key={entry.seq}>
          <span className="date">{fmt.date(entry.day)}</span>
          <span>{describe(entry, snapshot, t, fmt)}</span>
          <code title={entry.hash}>{entry.hash.slice(0, 8)}</code>
        </li>
      ))}
    </ol>
  );
}
