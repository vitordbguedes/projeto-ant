import { useEffect, useMemo, useState } from "react";
import { LedgerView } from "../app/LedgerView.tsx";
import {
  addCampaigns,
  addMentions,
  type Choice,
  dayOf,
  decide,
  localDate,
  measure,
  newId,
  type Own,
  parse,
  read,
} from "../core/own.ts";
import { MEDIA } from "../core/rules.ts";
import { readMentions, readTasks, writeMentions, writeTasks } from "../core/sheet.ts";
import type { Case, Result } from "../core/snapshot.ts";
import { TrustSection } from "../home/TrustSection.tsx";
import { Calendar, useLanguage } from "../i18n/index.tsx";
import { download } from "../ui/download.ts";
import { CopyrightBand } from "../ui/Signature.tsx";
import { Top } from "../ui/Top.tsx";
import { Decide, Due } from "./Decide.tsx";
import { example, template } from "./example.ts";
import { DateField, NumberField, TextField } from "./fields.tsx";
import { Mentions } from "./Mentions.tsx";
import { Plan, WhatIf } from "./Plan.tsx";
import { FileButton, NoticeText, useNotice } from "./Sheets.tsx";
import { SureButton } from "./SureButton.tsx";
import { type Store, useOwn } from "./useOwn.ts";

const VIEWS = ["campanha", "queixas", "livro"] as const;
type View = (typeof VIEWS)[number];
const viewOf = (): View => VIEWS.find((view) => location.hash === `#minha/${view}`) ?? "campanha";
/** No Android, o Drive e os gerenciadores de arquivo dão tipos diferentes ao mesmo CSV. */
const CSV = ".csv,text/csv,text/plain,text/comma-separated-values,application/csv,application/vnd.ms-excel";
const JSON_FILE = ".json,application/json,text/plain,application/octet-stream";

/** A sala de operação com os dados de quem usa: campanha, reclamação, decisão e livro, guardados só no navegador. */
export function OwnRoom() {
  const store = useOwn();
  return (
    <Calendar day0={store.own.day0}>
      <Page {...store} />
    </Calendar>
  );
}

function Page({ own, today, empty, kept, set, clear }: Store) {
  const { t, fmt } = useLanguage();
  const text = t.own;
  const { sheets } = text;
  const { notice, setNotice, receive } = useNotice();
  const [view, setView] = useState(viewOf);
  const [picked, setPicked] = useState<string>();
  const reading = useMemo(() => read(own, today), [own, today]);
  const { snapshot, pending } = reading;
  const campaign = own.campaigns.find(({ id }) => id === picked) ?? own.campaigns[0];
  const resolved = snapshot.campaigns.find(({ id }) => id === campaign?.id);

  useEffect(() => {
    const change = () => setView(viewOf());
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);

  const replace = (next: Own) => {
    setNotice(undefined);
    set(next);
  };
  const openFile = (source: string) => {
    const next = parse(source);
    if (next) set(next);
    setNotice({ text: next ? text.opened : text.badFile });
  };
  const importTasks = (source: string) => {
    const media = (typed: string) => {
      const name = typed.toLowerCase();
      return MEDIA.find((id) => id === name || t.names.media[id].toLowerCase() === name);
    };
    const result = readTasks(source, own.day0, today, media);
    if (result.ok) {
      const next = addCampaigns(own, result.rows);
      set(next);
      setPicked(next.campaigns.find(({ name }) => name === result.rows[0]?.name)?.id);
    }
    receive(result, (rows) => sheets.tasksDone(rows.length));
  };
  const importMentions = (source: string) => {
    const result = readMentions(source, own.day0);
    if (result.ok) set(addMentions(own, result.rows));
    receive(result, (rows) => sheets.mentionsDone(fmt.whole(rows.length)));
  };
  const addCampaign = () => {
    const names = new Set(own.campaigns.map(({ name }) => name));
    let name: string = text.newCampaign;
    for (let n = 2; names.has(name); n++) name = `${text.newCampaign} ${n}`;
    const id = newId(own.campaigns);
    replace({ ...own, campaigns: [...own.campaigns, { ...template(today, name, text.line), id }] });
    setPicked(id);
  };
  const sample = () => example(localDate(), text.sampleCompany, text.sampleCampaign);
  const model = (kind: "tasks" | "mentions") => {
    const filled = sample();
    const day = dayOf(localDate(), filled.day0);
    if (kind === "tasks") download("ant-tarefas.csv", writeTasks(filled, day), "text/csv");
    else download("ant-mencoes.csv", writeMentions(filled), "text/csv");
  };
  const choose = (item: Case) => (choice: Choice | null) => replace(decide(own, item, choice, today));
  const record = (id: string, result: Result) => replace(measure(own, id, result, today));

  const plan = pending.find((item) => item.module === "align" && item.campaign === campaign?.id);
  const complaint = pending.find((item) => item.module === "nest");
  const waiting = own.cases.some(
    (item) => item.module === "align" && item.campaign === campaign?.id && item.decision && !item.result,
  );
  const counts = {
    campanha: pending.filter(({ module }) => module === "align").length,
    queixas: pending.filter(({ module }) => module === "nest").length,
    livro: 0,
  };

  return (
    <>
      <Top page="own" />
      <main id="conteudo" className="tool own">
        <div className="own-head">
          <h1>{text.title}</h1>
          <div>
            <p>{text.lead}</p>
            <p className="small">{text.privacy}</p>
          </div>
        </div>
        {!kept && <p className="strip due">{text.unsaved}</p>}
        {own.example && <p className="strip">{text.exampleNote}</p>}
        {own.at !== undefined && <p className="strip">{text.simulated}</p>}

        {empty ? (
          <section className="module start">
            <h2>{text.start.title}</h2>
            <ul>
              <li>
                <button type="button" className="solid" onClick={addCampaign}>
                  {text.start.template}
                </button>
                <p>{text.start.templateText}</p>
              </li>
              <li>
                <FileButton accept={CSV} onText={importTasks}>
                  {text.start.sheet}
                </FileButton>
                <p>
                  {text.start.sheetText}{" "}
                  <button type="button" className="text-button" onClick={() => model("tasks")}>
                    {sheets.tasksModel}
                  </button>
                </p>
              </li>
              <li>
                <button type="button" className="line-button" onClick={() => replace(sample())}>
                  {text.start.example}
                </button>
                <p>{text.start.exampleText}</p>
              </li>
            </ul>
            <FileButton accept={JSON_FILE} className="text-button" onText={openFile}>
              {text.open}
            </FileButton>
            <NoticeText notice={notice} />
          </section>
        ) : (
          <>
            <div className="bar-top">
              <TextField label={text.company} value={own.company} onCommit={(company) => set({ ...own, company })} />
              <NumberField
                label={text.contingency}
                value={own.contingency}
                onCommit={(contingency) => set({ ...own, contingency })}
              />
              <DateField
                label={text.today}
                day0={own.day0}
                required
                value={today}
                onCommit={(at) => {
                  const { at: _, ...rest } = own;
                  set(at === undefined || at === dayOf(localDate(), own.day0) ? rest : { ...rest, at });
                }}
              />
              {own.at !== undefined && (
                <button
                  type="button"
                  className="line-button"
                  onClick={() => {
                    const { at: _, ...rest } = own;
                    set(rest);
                  }}
                >
                  {text.realToday}
                </button>
              )}
              <dl>
                <div>
                  <dt>{t.room.waiting}</dt>
                  <dd className={pending.length > 0 ? "due" : undefined}>{fmt.whole(pending.length)}</dd>
                </div>
                <div>
                  <dt>{text.left}</dt>
                  <dd>{fmt.money(snapshot.contingency.left)}</dd>
                </div>
              </dl>
            </div>

            <nav className="views" aria-label={text.title}>
              {VIEWS.map((name) => (
                <a key={name} href={`#minha/${name}`} aria-current={name === view ? "page" : undefined}>
                  {text.views[name]}
                  {counts[name] > 0 && <b> {counts[name]}</b>}
                </a>
              ))}
              <span>
                <button
                  type="button"
                  onClick={() => download("minha-operacao-ant.json", JSON.stringify(own), "application/json")}
                >
                  {text.save}
                </button>
                <FileButton accept={JSON_FILE} className="" onText={openFile}>
                  {text.open}
                </FileButton>
                <SureButton
                  sure={text.clearSure}
                  onSure={() => {
                    setNotice(undefined);
                    clear();
                  }}
                >
                  {text.clear}
                </SureButton>
              </span>
            </nav>
            <NoticeText notice={notice} />

            {view === "campanha" && (
              <>
                <div className="module own-bar">
                  {own.campaigns.length > 1 && (
                    <label className="field">
                      <span>{text.campaign}</span>
                      <select value={campaign?.id} onChange={(event) => setPicked(event.target.value)}>
                        {own.campaigns.map(({ id, name }) => (
                          <option key={id} value={id}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <button type="button" className="line-button" onClick={addCampaign}>
                    {text.addCampaign}
                  </button>
                  <FileButton accept={CSV} onText={importTasks}>
                    {sheets.tasks}
                  </FileButton>
                  <button type="button" className="text-button" onClick={() => model("tasks")}>
                    {sheets.tasksModel}
                  </button>
                  {campaign && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => download("minhas-tarefas.csv", writeTasks(own, today), "text/csv")}
                    >
                      {sheets.tasksExport}
                    </button>
                  )}
                  <p className="small">{sheets.columns}</p>
                </div>
                {campaign && resolved && (
                  <>
                    <div className="room">
                      <Plan
                        key={campaign.id}
                        own={own}
                        today={today}
                        campaign={campaign}
                        resolved={resolved}
                        lines={snapshot.lines}
                        set={set}
                        onRemove={() => replace({ ...own, campaigns: own.campaigns.filter(({ id }) => id !== campaign.id) })}
                      />
                      <aside className="side" aria-label={text.decide.title}>
                        <Due reading={reading} module="align" onMeasure={record} />
                        {plan ? (
                          <Decide key={plan.id} reading={reading} item={plan} onDecide={choose(plan)} />
                        ) : (
                          <section className="case">
                            <h2>{text.decide.calm}</h2>
                            <p>{waiting ? text.decide.waiting : text.decide.calmPlan}</p>
                          </section>
                        )}
                      </aside>
                    </div>
                    <WhatIf campaign={resolved} today={today} />
                  </>
                )}
              </>
            )}

            {view === "queixas" && (
              <>
                <div className="module own-bar">
                  <div className="own-intro">
                    <h2>{text.mentions.title}</h2>
                    <p>{text.mentions.text}</p>
                  </div>
                  <FileButton accept={CSV} className="solid" onText={importMentions}>
                    {sheets.mentions}
                  </FileButton>
                  <button type="button" className="text-button" onClick={() => model("mentions")}>
                    {sheets.mentionsModel}
                  </button>
                  {own.mentions.length > 0 && (
                    <SureButton sure={text.clearSure} onSure={() => replace({ ...own, mentions: [] })}>
                      {text.mentions.clear}
                    </SureButton>
                  )}
                  <p className="small">{sheets.columns}</p>
                </div>
                {reading.last.size > 0 && (
                  <div className="room">
                    <Mentions reading={reading} own={own} wanted={complaint?.line} />
                    <aside className="side" aria-label={text.decide.title}>
                      <Due reading={reading} module="nest" onMeasure={record} />
                      {complaint ? (
                        <Decide key={complaint.id} reading={reading} item={complaint} onDecide={choose(complaint)} />
                      ) : (
                        <section className="case">
                          <h2>{text.decide.calm}</h2>
                          <p>{text.decide.calmMentions}</p>
                        </section>
                      )}
                    </aside>
                  </div>
                )}
              </>
            )}

            {view === "livro" &&
              (own.ledger.length > 0 ? (
                <>
                  <TrustSection snapshot={snapshot} heading={false} />
                  <LedgerView snapshot={snapshot} />
                </>
              ) : (
                <p className="module own-intro">{text.ledgerEmpty}</p>
              ))}
          </>
        )}
      </main>
      <footer className="slim">
        <CopyrightBand />
      </footer>
    </>
  );
}
