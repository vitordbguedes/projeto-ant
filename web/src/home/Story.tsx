import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toHash } from "../app/link.ts";
import { NONE } from "../core/desk.ts";
import type { Entry } from "../core/ledger.ts";
import { type DailyPoint, daily, detect } from "../core/nest.ts";
import type { Case, Snapshot } from "../core/snapshot.ts";
import { useLanguage } from "../i18n/index.tsx";
import { type Operation, replay } from "../sim/operation.ts";
import { preset, TODAY } from "../sim/presets.ts";
import { Board, useWidth } from "../ui/Board.tsx";
import { CasePanel } from "../ui/CasePanel.tsx";
import { DayTable } from "../ui/DayTable.tsx";
import { LedgerList } from "../ui/Ledger.tsx";
import { Stage } from "../ui/scene/Stage.tsx";

const CAMPAIGN = "gelado";
const LINE = "iced";
/** 17 dias bastam para a TV entrar no ar, o índice responder e a segunda decisão ser medida. */
const END = TODAY + 17;
const PACE = 280;

const scenario = preset("cafe-serra");
const waiting = (snapshot: Snapshot): Case | undefined => snapshot.cases.find((item) => !item.decision && item.line === LINE);

/** A primeira tela: a operação para no caso do dia, espera a escolha de quem visita e segue até a medição. */
export function Story() {
  const { t } = useLanguage();
  const [ref, width] = useWidth<HTMLDivElement>();
  const world = useRef<Operation>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>(() => {
    world.current = replay(scenario, TODAY, []);
    return world.current.view();
  });
  const [twin, setTwin] = useState<readonly DailyPoint[]>();
  const [running, setRunning] = useState(false);

  const advance = useCallback(() => {
    const current = world.current;
    if (!current) return true;
    current.step();
    const next = current.view();
    setSnapshot(next);
    return waiting(next) !== undefined || next.today >= END;
  }, []);

  useEffect(() => {
    if (!running) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      while (!advance());
      setRunning(false);
      return;
    }
    const timer = setInterval(() => advance() && setRunning(false), PACE);
    return () => clearInterval(timer);
  }, [running, advance]);

  const item = running ? undefined : waiting(snapshot);
  const done = snapshot.today >= END;

  const decide = (option: string) => {
    const current = world.current;
    if (!current || !item) return;
    if (current.choices.length === 0 && option !== NONE) {
      const other = replay(scenario, END, [{ id: item.id, day: current.day, option: NONE }]);
      setTwin(daily(other.view().mentions, 0, END, { line: LINE }));
    }
    current.decide(item.id, option);
    setSnapshot(current.view());
    setRunning(true);
    // No celular as saídas ficam abaixo da cena: sem isto a decisão aconteceria fora da tela.
    if (small) document.getElementById("inicio")?.scrollIntoView();
  };

  const again = () => {
    world.current = replay(scenario, TODAY, []);
    setSnapshot(world.current.view());
    setTwin(undefined);
    setRunning(false);
  };

  const ahead = useMemo(() => (item ? world.current?.ahead(item.id) : undefined), [item]);
  const small = width > 0 && width < 980;
  const from = small ? (width < 560 ? TODAY - 7 : TODAY - 18) : TODAY - 35;
  const focus = item ? item.module : done ? "trust" : undefined;
  const mine = (entry: Entry) =>
    entry.data["campaign"] === CAMPAIGN ||
    snapshot.cases.some((other) => other.id === entry.data["case"] && other.line === LINE);
  const entries = snapshot.ledger.filter((entry) => entry.day >= TODAY && mine(entry));

  return (
    <>
      <section className="hero night" id="inicio">
        <div className="say">
          <h1>{t.hero.title}</h1>
          <p>{t.hero.lead}</p>
          <p className="go">
            <a href="#minha">{t.hero.own}</a>
          </p>
        </div>
        <Stage
          snapshot={snapshot}
          campaign={CAMPAIGN}
          line={LINE}
          from={small ? TODAY - 7 : TODAY - 18}
          to={END + 1}
          ahead={ahead}
          focus={focus}
        />
        <aside className="side">
          {item ? (
            <CasePanel snapshot={snapshot} item={item} ahead={ahead} onDecide={decide} />
          ) : (
            <section className="case">
              <h2>{done ? t.desk.outcome : t.desk.running}</h2>
              {done && <Outcome snapshot={snapshot} twin={twin} />}
              <h3>{t.desk.ledger}</h3>
              <LedgerList entries={entries} snapshot={snapshot} />
              {done && (
                <p className="actions">
                  <button type="button" className="solid" onClick={again}>
                    {t.desk.again}
                  </button>
                  <a
                    href={toHash("sala", {
                      company: "cafe-serra",
                      day: snapshot.today,
                      choices: [...(world.current?.choices ?? [])],
                    })}
                  >
                    {t.desk.open}
                  </a>
                </p>
              )}
            </section>
          )}
        </aside>
      </section>
      <div ref={ref} className="story">
        <Board snapshot={snapshot} campaign={CAMPAIGN} line={LINE} from={from} to={END + 3} twin={twin} />
        <DayTable snapshot={snapshot} line={LINE} from={from} />
      </div>
    </>
  );
}

function crisis(points: readonly DailyPoint[]): { days: number; peak: number } {
  const { limits } = detect(points);
  const after = limits.filter((limit) => limit.day > TODAY && limit.day <= END);
  return {
    days: after.filter((limit) => limit.alert && limit.out).length,
    peak: Math.max(...after.map((limit) => limit.value ?? 0)),
  };
}

function Outcome({ snapshot, twin }: { snapshot: Snapshot; twin: readonly DailyPoint[] | undefined }) {
  const { t, fmt } = useLanguage();
  const mine = snapshot.cases.filter((item) => item.decision?.by === "visitor" && item.line === LINE);
  const align = mine.find((item) => item.module === "align");
  const nest = mine.find((item) => item.module === "nest" && item.decision?.option !== NONE);
  const own = crisis(daily(snapshot.mentions, 0, snapshot.today, { line: LINE }));
  const other = twin && crisis(twin);
  const empty = Number(
    snapshot.ledger.find((entry) => entry.kind === "aired" && entry.data["campaign"] === CAMPAIGN)?.data[
      "days_without_stock"
    ] ?? 0,
  );
  const cost = mine.reduce((total, item) => total + (item.decision?.cost ?? 0), 0);
  const parts = [
    align?.result && align.decision?.option !== NONE
      ? t.outcome.aligned(align.result.effect, align.decision?.estimate ?? 0)
      : undefined,
    empty > 0 ? t.outcome.empty(empty) : undefined,
    own.days > 0 ? t.outcome.crisis(own.days, fmt.percent(own.peak)) : t.outcome.calm(fmt.percent(own.peak)),
    nest?.result ? t.outcome.nest(fmt.points(nest.result.effect), fmt.points(nest.decision?.estimate ?? 0)) : undefined,
    cost > 0 ? t.outcome.cost(fmt.money(cost)) : undefined,
  ];
  return (
    <>
      <p>{parts.filter(Boolean).join(" ")}</p>
      {other && <p className="against">{t.outcome.twin(other.days, fmt.percent(other.peak))}</p>}
    </>
  );
}
