import { useMemo } from "react";
import { verify } from "../core/ledger.ts";
import type { Snapshot } from "../core/snapshot.ts";
import { useLanguage } from "../i18n/index.tsx";
import { entryText } from "../ui/Ledger.tsx";
import { WideTable } from "../ui/WideTable.tsx";

/** O livro inteiro, do mais novo para o mais antigo, com a conferência dos hashes e o arquivo para baixar. */
export function LedgerView({ snapshot }: { snapshot: Snapshot }) {
  const { t, fmt } = useLanguage();
  const { ledger } = snapshot;
  const check = useMemo(() => verify(ledger), [ledger]);

  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(ledger, null, 1)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "livro-ant.json" }).click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="module">
      <div className="ledger-head">
        <p className={check.ok ? "verdict" : "verdict bad"} role="status">
          {check.ok ? t.trust.ok(ledger.length) : t.trust.broken(check.seq)}
        </p>
        <button type="button" className="line-button" onClick={save}>
          {t.room.download}
        </button>
      </div>
      <WideTable label={t.desk.ledger}>
        <table className="book">
          <thead>
            <tr>
              <th scope="col" className="num">
                {t.trust.seq}
              </th>
              <th scope="col">{t.board.date}</th>
              <th scope="col">{t.room.who}</th>
              <th scope="col">{t.trust.event}</th>
              <th scope="col">Hash</th>
            </tr>
          </thead>
          <tbody>
            {[...ledger].reverse().map((entry) => (
              <tr key={entry.seq}>
                <td className="num">{entry.seq}</td>
                <td>{fmt.date(entry.day)}</td>
                <td>{t.room.actors[entry.actor]}</td>
                <td>{entryText(entry, snapshot, t, fmt)}</td>
                <td>
                  <code title={entry.hash}>{entry.hash.slice(0, 12)}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </WideTable>
    </section>
  );
}
