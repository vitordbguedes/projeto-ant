import { type FormEvent, useState } from "react";
import { schedule } from "../core/align.ts";
import { NONE } from "../core/desk.ts";
import { sum } from "../core/num.ts";
import { aheadOf, type Choice, type Reading } from "../core/own.ts";
import { rules, SOURCES, type Source } from "../core/rules.ts";
import type { Case, Result } from "../core/snapshot.ts";
import { useLanguage } from "../i18n/index.tsx";

interface Props {
  reading: Reading;
  item: Case;
  onDecide(choice: Choice | null): void;
}

const OWN = "own";
const STAY = "stay";

/** Uma decisão com os números de quem decide: as saídas do catálogo só preenchem o formulário. */
export function Decide({ reading, item, onDecide }: Props) {
  const { t } = useLanguage();
  const { decide } = t.own;
  const { snapshot } = reading;
  const [picked, setPicked] = useState(item.options[0]?.id ?? OWN);
  const option = item.options.find(({ id }) => id === picked);
  const align = item.module === "align";
  const campaign = align ? snapshot.campaigns.find(({ id }) => id === item.campaign) : undefined;
  const open = campaign ? schedule(campaign, snapshot.today).slots.filter(({ state }) => state !== "done") : [];
  const [target, setTarget] = useState<string>();
  const shortens = open.find(({ id }) => id === (target ?? option?.target ?? (align ? item.task : ""))) ?? open[0];
  // Uma tarefa não fica com menos de um dia: prometer mais que isso nunca se cumpriria.
  const most = shortens ? shortens.forecast[1] - Math.max(shortens.forecast[0], snapshot.today) - 1 : 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (picked === STAY) return onDecide(null);
    const data = new FormData(event.currentTarget);
    onDecide({
      option: option?.id ?? String(data.get("what")).trim(),
      source: data.get("source") as Source,
      cost: Number(data.get("cost")),
      estimate: Number(data.get("gain")),
      target: align ? shortens?.id : undefined,
    });
  };
  const choices = [
    ...item.options.map(({ id }) => [id, t.names.plays[id] ?? id] as const),
    [OWN, decide.own] as const,
    [STAY, t.names.plays[NONE] ?? NONE] as const,
  ];

  return (
    <form className="case decide" onSubmit={submit}>
      <CaseText reading={reading} item={item} />
      <fieldset>
        <legend>{decide.options}</legend>
        {choices.map(([id, name]) => (
          <label key={id} className="pick">
            <input
              type="radio"
              name="option"
              value={id}
              checked={picked === id}
              onChange={() => {
                setPicked(id);
                setTarget(undefined);
              }}
            />
            {name}
          </label>
        ))}
      </fieldset>
      {picked !== STAY && (
        // A chave refaz os campos quando a saída muda, com os números dela.
        <div className="fields" key={picked}>
          {picked === OWN && (
            <label className="field wide">
              <span>{decide.what}</span>
              <input name="what" type="text" required maxLength={80} pattern=".*\S.*" autoComplete="off" />
            </label>
          )}
          {align && open.length > 0 && (
            <label className="field wide">
              <span>{decide.target}</span>
              <select value={shortens?.id} onChange={(event) => setTarget(event.target.value)}>
                {open.map(({ id }) => (
                  <option key={id} value={id}>
                    {t.names.tasks[id] ?? id}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            <span>{align ? decide.gainDays : decide.gainPoints}</span>
            <input
              name="gain"
              type="number"
              required
              min={0}
              max={align ? Math.max(0, most) : 100}
              step={align ? 1 : 0.1}
              key={shortens?.id}
              defaultValue={align ? Math.min(option?.estimate ?? 1, Math.max(0, most)) : (option?.estimate ?? 1)}
            />
          </label>
          <label className="field">
            <span>{decide.cost}</span>
            <input name="cost" type="number" required min={0} max={999_999_999} step={1} defaultValue={option?.cost ?? 0} />
          </label>
          <label className="field wide">
            <span>{decide.source}</span>
            <select name="source" defaultValue={option?.source ?? "schedule"}>
              {SOURCES.map((id) => (
                <option key={id} value={id}>
                  {t.names.sources[id]}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <button type="submit" className="solid">
        {decide.submit}
      </button>
      <p className="small">{decide.note}</p>
      {item.options.length > 0 && <p className="small">{decide.hint}</p>}
    </form>
  );
}

function CaseText({ reading, item }: { reading: Reading; item: Case }) {
  const { t, fmt } = useLanguage();
  const { decide } = t.own;
  if (item.module === "align") {
    return (
      <>
        <h2>{decide.late(t.names.tasks[item.task] ?? item.task)}</h2>
        <p>{decide.lateText(item.delay, fmt.money(item.exposed))}</p>
      </>
    );
  }
  const ahead = aheadOf(reading, item);
  const parts = [
    decide.alert(fmt.percent(item.value), fmt.percent(item.center), fmt.date(item.opened)),
    decide.cause(t.names.causes[item.cause], t.unit.points(item.points, fmt.points(item.points))),
    ahead.length > 0 ? decide.ahead(fmt.percent(sum(ahead, (value) => value) / ahead.length)) : "",
  ];
  return (
    <>
      <h2>{t.desk.nest(t.names.lines[item.line] ?? item.line)}</h2>
      <p>{parts.join(" ")}</p>
    </>
  );
}

/** O que já dá para conferir e o que ainda espera. Quem registra é a pessoa: uma data errada não vira histórico sozinha. */
export function Due({
  reading,
  module,
  onMeasure,
}: {
  reading: Reading;
  module: Case["module"];
  onMeasure(id: string, result: Result): void;
}) {
  const { t, fmt } = useLanguage();
  const { due } = t.own;
  const ready = reading.due.filter(({ item }) => item.module === module);
  const later = reading.snapshot.cases.filter(
    (item) => item.module === module && item.decision && !item.result && !ready.some((other) => other.item.id === item.id),
  );
  const nameOf = (item: Case) => {
    const option = item.decision?.option ?? "";
    return t.names.plays[option] ?? option;
  };
  const missing = (item: Case) =>
    Math.max(1, (item.decision?.day ?? 0) + rules.nest.horizon - (reading.last.get(item.line) ?? 0));
  const about = (item: Case) =>
    item.module === "align" ? (t.names.tasks[item.task] ?? item.task) : (t.names.lines[item.line] ?? item.line);

  return (
    <>
      {ready.length > 0 && (
        <section className="case due-list">
          <h2>{due.title}</h2>
          <ul>
            {ready.map(({ item, result }) => {
              const promised = item.decision?.estimate ?? 0;
              return (
                <li key={item.id}>
                  <strong>
                    {about(item)}: {nameOf(item)}
                  </strong>
                  <p>
                    {result.hit === null
                      ? due.none
                      : item.module === "align"
                        ? due.days(result.effect, promised)
                        : due.points(fmt.points(result.effect), fmt.points(promised))}
                  </p>
                  <button type="button" className="line-button" onClick={() => onMeasure(item.id, result)}>
                    {due.record}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {later.length > 0 && (
        <section className="case due-list">
          <h3>{due.later}</h3>
          <ul>
            {later.map((item) => (
              <li key={item.id}>
                {about(item)}: {nameOf(item)}
                <small>{item.module === "align" ? due.whenDone : due.whenRead(missing(item))}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
