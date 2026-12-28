import { useEffect, useMemo, useState } from "react";
import { check, type Issue } from "../core/guard.ts";
import type { Snapshot } from "../core/snapshot.ts";
import { narrate, type Week, weekOf } from "../core/week.ts";
import { lower, useLanguage } from "../i18n/index.tsx";

type Trick = "number" | "unit" | "direction" | "math" | "reset";
const TRICKS: readonly Trick[] = ["number", "unit", "direction", "math", "reset"];

/** A regra que veio antes do código, com a conferência aberta para quem quiser tentar enganar. */
export function RuleSection({ snapshot }: { snapshot: Snapshot }) {
  const { t, lang } = useLanguage();
  const week = useMemo(() => weekOf(snapshot), [snapshot]) as Week;
  const line = lower(t.names.lines[week.line] ?? week.line);
  const original = useMemo(() => narrate(week, lang, line), [week, lang, line]);
  const [text, setText] = useState(original.text);
  useEffect(() => setText(original.text), [original]);
  const issues = check({ ...original, text });

  /** Cada erro é o mesmo resumo escrito a partir de um número ou de uma direção que o código não calculou. */
  const spoil = (trick: Trick): string => {
    if (trick === "number") return narrate({ ...week, now: week.now + 7 }, lang, line).text;
    if (trick === "direction") return narrate({ ...week, change: -week.change }, lang, line).text;
    if (trick === "unit") return original.text.replace(...t.rule.unitTrick);
    if (trick === "math") return `${original.text} ${t.rule.mathTrick}`;
    return original.text;
  };

  return (
    <section className="module" id="regra">
      <div className="intro">
        <h2>{t.rule.title}</h2>
        <p>{t.rule.text}</p>
      </div>
      <div className="split even">
        <div className="play">
          <h3>{t.rule.play}</h3>
          <p id="resumo">{t.rule.playText}</p>
          <textarea
            aria-labelledby="resumo"
            rows={5}
            value={text}
            onChange={(event) => setText(event.target.value)}
            spellCheck={false}
          />
          <ul className="tricks">
            {TRICKS.map((trick) => (
              <li key={trick}>
                <button type="button" onClick={() => setText(spoil(trick))}>
                  {t.rule.tricks[trick]}
                </button>
              </li>
            ))}
          </ul>
          <div role="status" className={issues.length > 0 ? "verdict bad" : "verdict"}>
            {issues.length === 0 ? (
              t.rule.pass
            ) : (
              <>
                <strong>{t.rule.fail}</strong>
                <ul>
                  {issues.map((issue: Issue) => (
                    <li key={`${issue.kind}${issue.at}${issue.text}`}>{t.rule.issues[issue.kind](issue.text)}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
        <div>
          <h3>{t.rule.formulas}</h3>
          <dl className="formulas">
            {t.rule.formula.map(([name, formula]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{formula}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
