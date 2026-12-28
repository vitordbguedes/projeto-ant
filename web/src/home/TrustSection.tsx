import { useState } from "react";
import { historyOf } from "../core/desk.ts";
import { type Entry, verify } from "../core/ledger.ts";
import type { Source } from "../core/rules.ts";
import type { Snapshot } from "../core/snapshot.ts";
import { confidence, ranking } from "../core/trust.ts";
import { useLanguage } from "../i18n/index.tsx";
import { entryText } from "../ui/Ledger.tsx";

const SHOWN = 7;

interface Props {
  snapshot: Snapshot;
  heading?: boolean;
  /** Taxa real de cada fonte. Só o simulador conhece, e só aparece se alguém pedir o gabarito. */
  truth?: Readonly<Record<Source, number>>;
}

/** Quem acerta, com o intervalo à vista, e o livro que denuncia quem mexe num registro antigo. */
export function TrustSection({ snapshot, heading = true, truth }: Props) {
  const { t, fmt } = useLanguage();
  const records = ranking(historyOf(snapshot.cases));
  const [forged, setForged] = useState<Entry[]>();
  const [answers, setAnswers] = useState(false);
  const ledger = forged ?? snapshot.ledger;
  const check = verify(ledger);
  const shown = ledger.slice(-SHOWN);
  const target = shown.find((entry) => entry.kind === "decided" && Number(entry.data["cost"]) > 0);

  const forge = () =>
    target &&
    setForged(
      snapshot.ledger.map((entry) =>
        entry.seq === target.seq
          ? { ...entry, data: { ...entry.data, cost: Math.round(Number(entry.data["cost"]) / 2) } }
          : entry,
      ),
    );

  return (
    <section className="module" id="trust">
      {heading && (
        <div className="intro">
          <h2>{t.trust.title}</h2>
          <p>{t.trust.text}</p>
        </div>
      )}
      <div className="split even">
        <div>
          <table className="sources">
            <thead>
              <tr>
                <th scope="col">{t.trust.source}</th>
                <th scope="col" className="num">
                  {t.trust.record}
                </th>
                <th scope="col">{t.trust.interval}</th>
              </tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.source}>
                  <th scope="row">
                    {t.names.sources[record.source]}
                    <small>{t.names.confidence[confidence(record)]}</small>
                  </th>
                  <td className="num">
                    {record.hits}/{record.measured}
                  </td>
                  <td>
                    <Interval
                      low={record.low}
                      high={record.high}
                      rate={record.rate}
                      truth={answers ? truth?.[record.source] : undefined}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {truth && (
            <label className="check">
              <input type="checkbox" checked={answers} onChange={(event) => setAnswers(event.target.checked)} />
              {t.room.truth}
            </label>
          )}
        </div>
        <div>
          <h3>{t.trust.ledger}</h3>
          <p>{t.trust.ledgerText}</p>
          <ol className="ledger">
            {shown.map((entry) => {
              const bad = !check.ok && entry.seq >= check.seq;
              return (
                <li key={entry.seq} className={bad ? "bad" : undefined}>
                  <span className="date">{entry.seq}</span>
                  <span>{entryText(entry, snapshot, t, fmt)}</span>
                  <code>{entry.hash.slice(0, 8)}</code>
                </li>
              );
            })}
          </ol>
          <p className={check.ok ? "verdict" : "verdict bad"} role="status">
            {check.ok ? t.trust.ok(ledger.length) : t.trust.broken(check.seq)}
          </p>
          <p className="actions">
            {forged ? (
              <button type="button" className="solid" onClick={() => setForged(undefined)}>
                {t.trust.undo}
              </button>
            ) : (
              target && (
                <button type="button" className="solid" onClick={forge}>
                  {t.trust.tamper(target.seq)}
                </button>
              )
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

function Interval({ low, high, rate, truth }: { low: number; high: number; rate: number | null; truth?: number | undefined }) {
  const { t, fmt } = useLanguage();
  const range = t.trust.range(fmt.percent(low * 100), fmt.percent(high * 100));
  const text = truth === undefined ? range : `${range}, ${t.room.truthMark(fmt.percent(truth * 100))}`;
  return (
    <svg viewBox="0 0 200 22" className="interval" role="img" aria-label={text}>
      <title>{text}</title>
      {[0, 50, 100].map((mark) => (
        <line key={mark} x1={6 + mark * 1.88} x2={6 + mark * 1.88} y1={2} y2={20} className="mark" />
      ))}
      <line x1={6 + low * 188} x2={6 + high * 188} y1={11} y2={11} className={rate === null ? "span none" : "span"} />
      {rate !== null && <circle cx={6 + rate * 188} cy={11} r={5} />}
      {truth !== undefined && <line x1={6 + truth * 188} x2={6 + truth * 188} y1={1} y2={21} className="truth" />}
    </svg>
  );
}
