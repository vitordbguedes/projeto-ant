import { useEffect, useMemo, useState } from "react";
import { schedule } from "../core/align.ts";
import { clamp } from "../core/num.ts";
import type { Case, Snapshot } from "../core/snapshot.ts";
import { AlignSection } from "../home/AlignSection.tsx";
import { NestSection } from "../home/NestSection.tsx";
import { TrustSection } from "../home/TrustSection.tsx";
import { useLanguage } from "../i18n/index.tsx";
import { PRESETS, type PresetId, preset, TODAY } from "../sim/presets.ts";
import { Board, campaignName, useWidth } from "../ui/Board.tsx";
import { CasePanel, titleOf } from "../ui/CasePanel.tsx";
import { DayTable } from "../ui/DayTable.tsx";
import { LedgerList } from "../ui/Ledger.tsx";
import { CopyrightBand } from "../ui/Signature.tsx";
import { Top } from "../ui/Top.tsx";
import { CompanyForm } from "./CompanyForm.tsx";
import { LedgerView } from "./LedgerView.tsx";
import { fromHash, type Setup, toHash, VIEWS, type View } from "./link.ts";
import { Campaigns, inOrder, Lines, ScoreTable, WeekText } from "./Tables.tsx";
import { useOperation } from "./useOperation.ts";

const names = new Map(PRESETS.map((id) => [id, preset(id).company.name]));

/** A operação inteira: escolher a empresa, avançar os dias, decidir cada caso e conferir o que a decisão entregou. */
export function Room() {
  const { t, fmt } = useLanguage();
  const [first] = useState(() => fromHash(location.hash));
  const room = useOperation(first.setup);
  const { snapshot, pending, setup } = room;
  const [view, setView] = useState<View>(first.view);
  const [picked, setPicked] = useState<{ campaign?: string; line: string }>();
  const [caseId, setCaseId] = useState<string>();
  const [form, setForm] = useState(false);
  const [copied, setCopied] = useState(false);
  const [ref, width] = useWidth<HTMLDivElement>();

  /** O endereço guarda a operação inteira: recarregar ou mandar o link leva ao mesmo dia, com as mesmas decisões. */
  const hash = toHash(view, setup);
  useEffect(() => {
    history.replaceState(null, "", hash);
    setCopied(false);
  }, [hash]);

  /** Voltar, avançar ou colar outro link muda o endereço por fora. */
  useEffect(() => {
    const read = () => {
      if (!location.hash.startsWith("#operacao")) return;
      const next = fromHash(location.hash);
      setView(next.view);
      room.open(next.setup);
    };
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  });

  const item = pending.find((other) => other.id === caseId) ?? pending[0];
  const queue = useMemo(() => inOrder(snapshot), [snapshot]);
  const focus = focusOf(item) ??
    picked ?? { campaign: queue[0]?.campaign.id, line: queue[0]?.campaign.line ?? snapshot.lines[0] ?? "" };
  const shown = picked ?? focus;
  const latest = snapshot.campaigns.findLast((campaign) => campaign.line === shown.line);
  const campaign = snapshot.campaigns.find((other) => other.id === shown.campaign) ?? latest;
  const before = width < 560 ? 9 : width < 980 ? 20 : 35;
  const ready = campaign ? schedule(campaign, snapshot.today).end + 4 : 0;
  const until = snapshot.today + (width < 560 ? 9 : clamp(ready - snapshot.today, 17, 30));

  const reopen = (company: Setup["company"]) => {
    setPicked(undefined);
    setForm(false);
    room.open({ company, day: TODAY, choices: [] });
  };
  const choose = (value: string) => (value === "custom" ? setForm(true) : reopen(value as PresetId));
  const move = (action: () => void) => {
    setPicked(undefined);
    action();
  };
  const copy = async () => {
    await navigator.clipboard?.writeText(location.href);
    setCopied(true);
  };

  return (
    <>
      <Top page="room" />
      <main id="conteudo" className="tool">
        <h1 className="hidden">{t.room.title}</h1>
        <div className="bar-top">
          <label>
            {t.room.company}
            <select
              value={typeof room.company === "string" ? room.company : "own"}
              onChange={(event) => choose(event.target.value)}
            >
              {PRESETS.map((id) => (
                <option key={id} value={id}>
                  {names.get(id)}
                </option>
              ))}
              {typeof room.company !== "string" && <option value="own">{room.company.name}</option>}
              <option value="custom">{t.room.custom}</option>
            </select>
          </label>
          <dl>
            <div>
              <dt>{t.room.today}</dt>
              <dd>
                {fmt.weekday(snapshot.today)}, {fmt.date(snapshot.today)}
              </dd>
            </div>
            <div>
              <dt>{t.room.waiting}</dt>
              <dd className={pending.length > 0 ? "due" : undefined}>{fmt.whole(pending.length)}</dd>
            </div>
            <div>
              <dt>{t.room.budget}</dt>
              <dd>{fmt.money(snapshot.contingency.left)}</dd>
            </div>
          </dl>
          <div className="moves">
            <button type="button" className="line-button" disabled={room.ended} onClick={() => move(room.step)}>
              {t.room.day}
            </button>
            <button type="button" className="solid" disabled={room.ended} onClick={() => move(room.untilNext)}>
              {room.ended ? t.room.end : t.room.until}
            </button>
          </div>
        </div>
        {form && <CompanyForm onCreate={reopen} onClose={() => setForm(false)} />}

        <nav className="views" aria-label={t.room.title}>
          {VIEWS.map((name) => (
            <button key={name} type="button" aria-current={name === view ? "page" : undefined} onClick={() => setView(name)}>
              {t.room.views[name]}
            </button>
          ))}
          <span>
            <button type="button" onClick={() => reopen(room.company)}>
              {t.room.restart}
            </button>
            <button type="button" onClick={copy}>
              {copied ? t.room.copied : t.room.share}
            </button>
          </span>
        </nav>

        <div ref={ref}>
          {view === "sala" && (
            <>
              <div className="room">
                <div>
                  <Board
                    snapshot={snapshot}
                    campaign={campaign?.id ?? ""}
                    line={shown.line}
                    from={snapshot.today - before}
                    to={until}
                  />
                </div>
                <aside className="side">
                  {pending.length > 1 && (
                    <div className="waiting">
                      <h2>{t.room.queueOf(pending.length)}</h2>
                      <ul>
                        {pending.map((other) => (
                          <li key={other.id}>
                            <button type="button" aria-pressed={other.id === item?.id} onClick={() => setCaseId(other.id)}>
                              {titleOf(other, snapshot, t)}
                              <small>{ownerOf(other)}</small>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {item ? (
                    <CasePanel
                      snapshot={snapshot}
                      item={item}
                      ahead={room.ahead(item.id)}
                      onDecide={(option) => room.decide(item.id, option)}
                    />
                  ) : (
                    <section className="case">
                      <h2>{t.room.calm}</h2>
                      <p>{room.ended ? t.room.endText : t.room.calmText}</p>
                      <h3>{t.desk.ledger}</h3>
                      <LedgerList entries={snapshot.ledger.slice(-7)} snapshot={snapshot} />
                    </section>
                  )}
                </aside>
              </div>
              <DayTable snapshot={snapshot} line={shown.line} from={snapshot.today - 35} />
              <div className="desk">
                <Campaigns
                  snapshot={snapshot}
                  chosen={campaign?.id}
                  onChoose={(id, line) => setPicked({ campaign: id, line })}
                />
                <Lines snapshot={snapshot} chosen={shown.line} onChoose={(line) => setPicked({ line })} />
                <ScoreTable snapshot={snapshot} nobody={room.nobody} />
                <WeekText snapshot={snapshot} />
              </div>
            </>
          )}
          {view === "align" && <AlignView snapshot={snapshot} queue={queue} picked={picked?.campaign} onPick={setPicked} />}
          {view === "nest" && <NestSection snapshot={snapshot} heading={false} />}
          {view === "trust" && <TrustSection snapshot={snapshot} heading={false} truth={room.truth.reliability} />}
          {view === "livro" && <LedgerView snapshot={snapshot} />}
        </div>
        <p className="source">{t.room.source}</p>
      </main>
      <footer className="slim">
        <CopyrightBand />
      </footer>
    </>
  );

  function ownerOf(other: Case): string {
    const own = other.module === "align" ? snapshot.campaigns.find(({ id }) => id === other.campaign) : undefined;
    return own ? campaignName(own, t) : (t.names.lines[other.line] ?? other.line);
  }
}

const focusOf = (item: Case | undefined) =>
  item && (item.module === "align" ? { campaign: item.campaign, line: item.line } : { line: item.line });

interface AlignViewProps {
  snapshot: Snapshot;
  queue: ReturnType<typeof inOrder>;
  picked: string | undefined;
  onPick(choice: { campaign: string; line: string }): void;
}

/** O Align de uma campanha em andamento, com a lista na mesma ordem da fila: mídia exposta primeiro. */
function AlignView({ snapshot, queue, picked, onPick }: AlignViewProps) {
  const { t, fmt } = useLanguage();
  const inWork = queue.filter((row) => row.campaign.aired === undefined);
  const chosen = inWork.find((row) => row.campaign.id === picked) ?? inWork[0];
  if (!chosen) return <p className="module">{t.room.noCampaign}</p>;
  return (
    <>
      <div className="module controls">
        <label>
          {t.room.queue.campaign}
          <select
            value={chosen.campaign.id}
            onChange={(event) => {
              const next = inWork.find((row) => row.campaign.id === event.target.value);
              if (next) onPick({ campaign: next.campaign.id, line: next.campaign.line });
            }}
          >
            {inWork.map(({ campaign }) => (
              <option key={campaign.id} value={campaign.id}>
                {campaignName(campaign, t)}, {fmt.date(campaign.launch)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <AlignSection key={chosen.campaign.id} campaign={chosen.campaign} today={snapshot.today} heading={false} />
    </>
  );
}
