import type { ReactNode } from "react";
import results from "../../../evidencia/resultados.json" with { type: "json" };
import { useLanguage } from "../i18n/index.tsx";
import { useWidth } from "../ui/Board.tsx";
import { REPO, REPO_OPEN } from "../ui/Top.tsx";
import { WideTable } from "../ui/WideTable.tsx";

const { alarme, fila, efeito, fontes, texto } = results;

/** Cinco perguntas ao método, com o que cada resposta mudou no produto. Todo número vem de evidencia/resultados.json. */
export function EvidenceSection() {
  const { t, fmt } = useLanguage();
  const { alarm, queue, effect, sources, guard } = t.evidence;
  const { percent, whole } = fmt;
  const rule = alarme.regras;
  const measured = (total: number) => fontes.medicoes.find((item) => item.total === total)?.intervalo.acerta_o_primeiro ?? 0;

  return (
    <section className="module" id="evidencia">
      <div className="intro">
        <h2>{t.evidence.title}</h2>
        <div>
          <p>{t.evidence.text}</p>
          {REPO_OPEN && (
            <p className="more">
              <a href={`${REPO}/tree/main/evidencia`}>{t.evidence.how}</a>
            </p>
          )}
        </div>
      </div>

      <Finding
        question={alarm.question}
        answer={alarm.answer({
          crises: whole(alarme.crises),
          operations: whole(alarme.operacoes),
          fixed: percent(rule.fixo.pegas_em_3_dias),
          first: percent(rule.um_dia.pegas_em_3_dias),
          right: percent(rule.um_dia.alertas_certos),
        })}
        changed={alarm.changed(percent(rule.ant.pegas_em_3_dias), percent(rule.ant.alertas_certos))}
      >
        <Tradeoff />
      </Finding>

      <Finding
        question={queue.question}
        answer={queue.answer({
          queues: whole(fila.filas),
          score: percent(fila.protege.risco),
          budget: percent(fila.protege.verba),
        })}
        changed={queue.changed(percent(fila.protege.exposta), percent(fila.protege.perfeita))}
      >
        <figure>
          <figcaption>{queue.caption}</figcaption>
          <table className="bars">
            <tbody>
              {(Object.keys(queue.orders) as (keyof typeof queue.orders)[])
                .sort((a, b) => fila.protege[b] - fila.protege[a])
                .map((order) => (
                  <tr key={order}>
                    <th scope="row">{queue.orders[order]}</th>
                    <td>
                      <Bar
                        value={fila.protege[order]}
                        kind={order === "exposta" ? "main" : order === "perfeita" ? "less" : undefined}
                      />
                    </td>
                    <td className="num">{percent(fila.protege[order])}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </figure>
      </Finding>

      <Finding
        question={effect.question}
        answer={effect.answer({
          cases: whole(efeito.sem_acao.casos),
          before: percent(efeito.sem_acao.antes_e_depois.diz_que_funcionou),
        })}
        changed={effect.changed(percent(efeito.sem_acao.projecao.diz_que_funcionou))}
      >
        <figure>
          <figcaption>{effect.caption}</figcaption>
          <table className="bars two">
            <thead>
              <tr>
                <th scope="col">{effect.method}</th>
                <th scope="col">{effect.idle}</th>
                <th scope="col">{effect.acted}</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(effect.rows) as (keyof typeof effect.rows)[]).map((row) => (
                <tr key={row}>
                  <th scope="row">{effect.rows[row]}</th>
                  {[efeito.sem_acao, efeito.com_acao].map((group, i) => {
                    const value = row === "verdade" ? group.funcionou_de_verdade : group[row].diz_que_funcionou;
                    return (
                      <td key={i ? "acted" : "idle"}>
                        <span className="number">{percent(value)}</span>
                        <Bar value={value} kind={row === "projecao" ? "main" : row === "verdade" ? "less" : undefined} />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </figure>
      </Finding>

      <Finding
        question={sources.question}
        answer={sources.answer({ ten: percent(measured(10)), luck: percent(fontes.ao_acaso), most: percent(measured(40)) })}
        changed={sources.changed}
      >
        <Learning />
      </Finding>

      <Finding
        question={guard.question}
        answer={guard.answer({
          used: whole(texto.usado_na_regra.erros),
          fresh: whole(texto.novo.erros),
          caught: whole(texto.novo.barrados),
        })}
        changed={guard.changed}
      >
        <figure>
          <figcaption>{guard.caption}</figcaption>
          <WideTable label={guard.caption}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{guard.type}</th>
                  <th scope="col" className="num">
                    {guard.used}
                  </th>
                  <th scope="col" className="num">
                    {guard.fresh}
                  </th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(guard.kinds) as (keyof typeof guard.kinds)[]).map((kind) => (
                  <tr key={kind}>
                    <th scope="row">{guard.kinds[kind]}</th>
                    {[texto.usado_na_regra.grupos, texto.novo.grupos].map((groups, i) => {
                      const group = (groups as Record<string, { textos: number; barrados: number } | undefined>)[kind];
                      return (
                        <td key={i ? "fresh" : "used"} className="num">
                          {group && guard.count(whole(group.barrados), whole(group.textos))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </WideTable>
        </figure>
      </Finding>
    </section>
  );
}

function Finding({
  question,
  answer,
  changed,
  children,
}: {
  question: string;
  answer: string;
  changed: string;
  children: ReactNode;
}) {
  return (
    <article className="finding">
      <div>
        <h3>{question}</h3>
        <p>{answer}</p>
        <p className="note">{changed}</p>
      </div>
      {children}
    </article>
  );
}

const Bar = ({ value, kind }: { value: number; kind?: "main" | "less" | undefined }) => (
  <span className={kind ? `fill ${kind}` : "fill"} style={{ width: `${value}%` }} />
);

const MARKS = [0, 50, 100];

/** Quanto cada regra percebe e quanto ela acerta. A melhor fica no alto, à direita. */
function Tradeoff() {
  const { t, fmt } = useLanguage();
  const { alarm } = t.evidence;
  const [ref, width] = useWidth<HTMLDivElement>();
  const compact = width < 480;
  const left = 40;
  const top = compact ? 56 : 34;
  const wide = Math.max(1, width - left - 14);
  const tall = Math.min(300, wide * 0.75);
  const x = (value: number) => left + (value / 100) * wide;
  const y = (value: number) => top + tall - (value / 100) * tall;

  return (
    <div ref={ref} className="board plot">
      {width > 0 && (
        <svg width={width} height={top + tall + 40} role="img" aria-label={`${alarm.y} / ${alarm.x}`}>
          {MARKS.map((mark) => (
            <g key={mark}>
              <line x1={left} x2={left + wide} y1={y(mark)} y2={y(mark)} className={mark ? "level" : "base"} />
              <line x1={x(mark)} x2={x(mark)} y1={top} y2={top + tall} className={mark ? "level" : "base"} />
              <text x={left - 7} y={y(mark) + 4} textAnchor="end" className="tick">
                {fmt.percent(mark)}
              </text>
              <text x={x(mark)} y={top + tall + 17} textAnchor={mark === 100 ? "end" : "middle"} className="tick">
                {fmt.percent(mark)}
              </text>
            </g>
          ))}
          <text x={0} y={14} className="axis">
            {alarm.y}
          </text>
          <text x={left + wide} y={top + tall + 35} textAnchor="end" className="axis">
            {alarm.x}
          </text>
          {(Object.keys(alarm.rules) as (keyof typeof alarm.rules)[]).map((name) => {
            const { pegas_em_3_dias: caught, alertas_certos: right } = alarme.regras[name];
            const side = right > 60 ? -1 : 1;
            // Em tela estreita os dois pontos do alto disputam a mesma linha: o rótulo do ANT sobe.
            const lift = compact && name === "ant" ? 25 : 0;
            const at = lift ? x(right) + 6 : x(right) + side * 12;
            return (
              <g key={name} className={name === "ant" ? "rule-point main" : "rule-point"}>
                <circle cx={x(right)} cy={y(caught)} r={6} />
                <text x={at} y={y(caught) + 1 - lift} textAnchor={side < 0 ? "end" : "start"} className="strong">
                  {alarm.rules[name]}
                </text>
                <text x={at} y={y(caught) + 17 - lift - (lift ? 2 : 0)} textAnchor={side < 0 ? "end" : "start"}>
                  {alarm.read(fmt.percent(caught), fmt.percent(right))}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
}

/** Quantas decisões medidas até o primeiro lugar merecer confiança. */
function Learning() {
  const { t, fmt } = useLanguage();
  const { sources } = t.evidence;
  const [ref, width] = useWidth<HTMLDivElement>();
  const left = 40;
  const top = 18;
  const tall = 200;
  const steps = fontes.medicoes;
  const wide = Math.max(1, width - left - 24);
  const x = (i: number) => left + 14 + (i / (steps.length - 1)) * (wide - 14);
  const y = (value: number) => top + tall - (value / 100) * tall;
  const line = (method: "simples" | "intervalo") =>
    steps.map((item, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(item[method].acerta_o_primeiro).toFixed(1)}`).join("");

  return (
    <figure>
      <figcaption>{sources.caption}</figcaption>
      <div ref={ref} className="board plot">
        {width > 0 && (
          <svg width={width} height={top + tall + 40} role="img" aria-label={sources.caption}>
            {MARKS.map((mark) => (
              <g key={mark}>
                <line x1={left} x2={left + wide} y1={y(mark)} y2={y(mark)} className={mark ? "level" : "base"} />
                <text x={left - 7} y={y(mark) + 4} textAnchor="end" className="tick">
                  {fmt.percent(mark)}
                </text>
              </g>
            ))}
            <line x1={left} x2={left + wide} y1={y(fontes.ao_acaso)} y2={y(fontes.ao_acaso)} className="limit" />
            <text x={left + wide} y={y(fontes.ao_acaso) + 17} textAnchor="end">
              {sources.lines.acaso}, {fmt.percent(fontes.ao_acaso)}
            </text>
            <path d={line("simples")} className="twin" />
            <path d={line("intervalo")} className="line main" />
            {steps.map((item, i) => (
              <g key={item.total}>
                <circle cx={x(i)} cy={y(item.intervalo.acerta_o_primeiro)} r={4.5} className="dot" />
                <text x={x(i)} y={y(item.intervalo.acerta_o_primeiro) - 11} textAnchor="middle" className="strong">
                  {fmt.percent(item.intervalo.acerta_o_primeiro)}
                </text>
                <text x={x(i)} y={top + tall + 17} textAnchor="middle" className="tick">
                  {item.total}
                </text>
              </g>
            ))}
            <text x={left + wide} y={top + tall + 35} textAnchor="end" className="axis">
              {sources.x}
            </text>
          </svg>
        )}
      </div>
      <ul className="key">
        <li>
          <i className="main" />
          {sources.lines.intervalo}
        </li>
        <li>
          <i />
          {sources.lines.simples}
        </li>
      </ul>
    </figure>
  );
}
