import { schedule } from "../core/align.ts";
import { historyOf, NONE } from "../core/desk.ts";
import { sum } from "../core/num.ts";
import type { Case, Option, Snapshot } from "../core/snapshot.ts";
import { confidence, recordOf, suggested } from "../core/trust.ts";
import { useLanguage } from "../i18n/index.tsx";
import type { Dictionary } from "../i18n/pt.ts";
import { campaignName } from "./Board.tsx";

interface Props {
  snapshot: Snapshot;
  item: Case;
  /** Projeção sem ação para um caso do Nest que ainda espera decisão. */
  ahead?: readonly number[] | undefined;
  onDecide(option: string): void;
}

/** "Passou do prazo" só depois do fim combinado da tarefa. Antes disso o time já avisou, e ela vai atrasar. */
export function titleOf(item: Case, snapshot: Snapshot, t: Dictionary): string {
  if (item.module === "nest") return t.desk.nest(t.names.lines[item.line] ?? item.line);
  const campaign = snapshot.campaigns.find(({ id }) => id === item.campaign);
  const slot = campaign && schedule(campaign, snapshot.today).slots.find(({ id }) => id === item.task);
  return t.desk.align(t.names.tasks[item.task] ?? item.task, slot !== undefined && snapshot.today >= slot.plan[1]);
}

/** Um caso aberto: o que aconteceu, quanto custa ficar parado e as saídas, com o histórico de quem recomenda. */
export function CasePanel({ snapshot, item, ahead = [], onDecide }: Props) {
  const { t, fmt } = useLanguage();
  const history = historyOf(snapshot.cases);
  const best = suggested(item.options, history);

  return (
    <section className="case" aria-label={t.desk.choose}>
      <p className="when">{t.desk.opened(fmt.date(item.opened))}</p>
      <CaseText snapshot={snapshot} item={item} ahead={ahead} />
      <h3>{t.desk.choose}</h3>
      <ul className="options">
        {item.options.map((option) => (
          <li key={option.id}>
            <button type="button" onClick={() => onDecide(option.id)}>
              <strong>{t.names.plays[option.id] ?? option.id}</strong>
              <span>
                {promise(item, option)}, {option.cost > 0 ? fmt.money(option.cost) : t.desk.free}
              </span>
              <Record source={option.source} history={history} />
              {option.id === best?.id && <em>{t.desk.suggested}</em>}
            </button>
          </li>
        ))}
        <li>
          <button type="button" onClick={() => onDecide(NONE)}>
            <strong>{t.names.plays[NONE]}</strong>
            <span>{t.desk.noneText}</span>
          </button>
        </li>
      </ul>
    </section>
  );

  function promise(owner: Case, option: Option): string {
    return owner.module === "align"
      ? t.desk.recovers(option.estimate)
      : t.desk.removes(t.unit.points(option.estimate, fmt.points(option.estimate)));
  }
}

/** Quantas vezes quem recomenda acertou, e se já dá para confiar nisso. */
function Record({ source, history }: { source: Option["source"]; history: ReturnType<typeof historyOf> }) {
  const { t } = useLanguage();
  const record = recordOf(source, history);
  const name = t.names.sources[source];
  if (record.measured === 0) return <span>{t.desk.unmeasured(name)}</span>;
  return (
    <span>
      {t.desk.record(name, record.hits, record.measured)}
      {confidence(record) === "few" ? `, ${t.desk.few}` : ""}
    </span>
  );
}

function CaseText({ snapshot, item, ahead }: { snapshot: Snapshot; item: Case; ahead: readonly number[] }) {
  const { t, fmt } = useLanguage();
  if (item.module === "nest") {
    const mean = ahead.length > 0 ? sum(ahead, (value) => value) / ahead.length : item.value;
    return (
      <>
        <h2>{titleOf(item, snapshot, t)}</h2>
        <p>
          {t.desk.nestText(
            fmt.percent(item.value),
            fmt.percent(item.center),
            t.names.causes[item.cause],
            t.unit.points(item.points, fmt.points(item.points)),
            fmt.percent(mean),
          )}
        </p>
      </>
    );
  }
  const campaign = snapshot.campaigns.find(({ id }) => id === item.campaign);
  if (!campaign) return null;
  const { slots, end } = schedule(campaign, snapshot.today);
  const left = (slots.find((slot) => slot.id === item.task)?.forecast[1] ?? snapshot.today) - snapshot.today;
  return (
    <>
      <h2>{titleOf(item, snapshot, t)}</h2>
      <p>
        {t.desk.alignText(
          left,
          fmt.date(campaign.launch),
          fmt.date(end),
          `${campaignName(campaign, t)} (${t.names.media[campaign.media]})`,
        )}
      </p>
      <dl className="facts">
        <div>
          <dt>{t.desk.risk}</dt>
          <dd>
            {item.score}/100, {t.names.levels[levelOf(item.score)]}
          </dd>
        </div>
        <div>
          <dt>{t.desk.exposed}</dt>
          <dd>{fmt.money(item.exposed)}</dd>
        </div>
      </dl>
    </>
  );
}

const levelOf = (score: number) => (score >= 75 ? "critical" : score >= 55 ? "high" : score >= 35 ? "medium" : "low");
