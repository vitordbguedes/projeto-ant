import { useState } from "react";
import { historyOf } from "../core/desk.ts";
import { type Entry, verify } from "../core/ledger.ts";
import type { Snapshot } from "../core/snapshot.ts";
import { confidence, ranking } from "../core/trust.ts";
import { useLanguage } from "../i18n/index.tsx";
import { describe } from "../ui/Ledger.tsx";

const SHOWN = 7;

/** Quem acerta, com o intervalo à vista, e o livro que denuncia quem mexe num registro antigo. */
export function TrustSection({ snapshot, heading = true }: { snapshot: Snapshot; heading?: boolean }) {
  const { t, fmt } = useLanguage();
  const records = ranking(historyOf(snapshot.cases));
  const [forged, setForged] = useState<Entry[]>();
  const ledger = forged ?? snapshot.ledger;
  const check = verify(ledger);
  const shown = ledger.slice(-SHOWN);
  const target = shown.find((entry) => entry.kind === "decided" && Number(entry.data["cost"]) > 0);

  const forge = () =>
    target &&
    setForged(
      snapshot.ledger.map((entry) =>
        entry.seq === target.seq ? { ...entry, data: { ...entry.data, cost: Math.round(Number(entry.data["cost"]) / 2) } } : entry,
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
                  <Interval low={record.low} high={record.high} rate={record.rate} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div>
          <h3>{t.trust.ledger}</h3>
          <p>{t.trust.ledgerText}</p>
          <ol className="ledger">
            {shown.map((entry) => {
              const bad = !check.ok && entry.seq >= check.seq;
              return (
                <li key={entry.seq} className={bad ? "bad" : undefined}>
                  <span className="date">{entry.seq}</span>
                  <span>{describe(entry, snapshot, t, fmt)}</span>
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

function Interval({ low, high, rate }: { low: number; high: number; rate: number | null }) {
  const { t, fmt } = useLanguage();
  const text = t.trust.range(fmt.percent(low * 100), fmt.percent(high * 100));
  return (
    <svg viewBox="0 0 200 22" className="interval" role="img" aria-label={text}>
      <title>{text}</title>
      {[0, 50, 100].map((mark) => (
        <line key={mark} x1={4 + mark * 1.92} x2={4 + mark * 1.92} y1={2} y2={20} className="mark" />
      ))}
      <line x1={4 + low * 192} x2={4 + high * 192} y1={11} y2={11} className={rate === null ? "span none" : "span"} />
      {rate !== null && <circle cx={4 + rate * 192} cy={11} r={5} />}
    </svg>
  );
}
