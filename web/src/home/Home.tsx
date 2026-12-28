import { useMemo } from "react";
import { NONE } from "../core/desk.ts";
import { useLanguage } from "../i18n/index.tsx";
import { replay } from "../sim/operation.ts";
import { preset, TODAY } from "../sim/presets.ts";
import { ScaleModel } from "../ui/ScaleModel.tsx";
import { CopyrightBand } from "../ui/Signature.tsx";
import { REPO, Top } from "../ui/Top.tsx";
import { AlignSection } from "./AlignSection.tsx";
import { EvidenceSection } from "./EvidenceSection.tsx";
import { NestSection } from "./NestSection.tsx";
import { RuleSection } from "./RuleSection.tsx";
import { Story } from "./Story.tsx";
import { TrustSection } from "./TrustSection.tsx";

export function Home() {
  const { t } = useLanguage();
  const example = useMemo(() => replay(preset("cafe-serra"), TODAY, []).view(), []);
  /** A semana em que ninguém agiu: é a que tem o que contar no resumo. */
  const crisis = useMemo(
    () => replay(preset("cafe-serra"), TODAY + 12, [{ id: `align:gelado:${TODAY}`, day: TODAY, option: NONE }]).view(),
    [],
  );
  const launch = example.campaigns.find((campaign) => campaign.id === "gelado");

  return (
    <>
      <Top />
      <main id="conteudo">
        <section className="hero" id="inicio">
          <h1>{t.hero.title}</h1>
          <p>{t.hero.lead}</p>
          {launch && <ScaleModel campaign={launch} today={TODAY} />}
        </section>
        <Story />

        <section className="module" id="problema">
          <div className="intro">
            <h2>{t.problem.title}</h2>
            <p>{t.problem.lead}</p>
          </div>
          <table className="stack">
            <thead>
              <tr>
                {t.problem.head.map((name) => (
                  <th key={name} scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {t.problem.rows.map(([failure, looks, answer]) => (
                <tr key={failure}>
                  <th scope="row">{failure}</th>
                  <td data-label={t.problem.head[1]}>{looks}</td>
                  <td data-label={t.problem.head[2]}>{answer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {launch && <AlignSection campaign={launch} today={TODAY} />}
        <NestSection snapshot={example} />
        <TrustSection snapshot={example} />
        <RuleSection snapshot={crisis} />
        <EvidenceSection />

        <section className="module" id="limites">
          <div className="split even">
            <div>
              <h2>{t.limits.title}</h2>
              <ul className="lines">
                {t.limits.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h2>{t.limits.next}</h2>
              <p>{t.limits.nextText}</p>
            </div>
          </div>
        </section>
      </main>

      <footer id="ficha">
        <h2>{t.sheet.title}</h2>
        <dl>
          {Object.entries(t.sheet.rows).map(([key, [name, value]]) => (
            <div key={key}>
              <dt>{name}</dt>
              <dd>{key === "code" ? <a href={REPO}>{value}</a> : value}</dd>
            </div>
          ))}
        </dl>
        <p>{t.sheet.footer}</p>
        <CopyrightBand />
      </footer>
    </>
  );
}
