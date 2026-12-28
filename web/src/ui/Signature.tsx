import { useLanguage } from "../i18n/index.tsx";

export const AUTHOR = {
  portfolio: "https://vitordbguedes.github.io/vitor-guedes-portfolio/",
  linkedin: "https://www.linkedin.com/in/vitormbguedes",
};

/** Lettering do selo, como no portfólio: Instrument Serif, V em itálico e estrela azul. */
export function SigMark({ full = false }: { full?: boolean }) {
  return (
    <span className="sig-mark">
      <i>V</i>itor{full && " Guedes"}
      <sup aria-hidden="true">✦</sup>
    </span>
  );
}

export function ByLine() {
  const { t } = useLanguage();
  return (
    <a className="byline" href={AUTHOR.portfolio} target="_blank" rel="noopener">
      {t.signature.by} <SigMark />
    </a>
  );
}

export function CopyrightBand() {
  const { t } = useLanguage();
  return (
    <div className="copyright">
      <a className="seal" href={AUTHOR.portfolio} target="_blank" rel="noopener">
        <SigMark full />
      </a>
      <p className="notice">{t.signature.copyright}</p>
      <nav aria-label={t.signature.links}>
        <a className="out" href={AUTHOR.portfolio} target="_blank" rel="noopener">
          {t.signature.portfolio} <span aria-hidden="true">↗</span>
        </a>
        <a className="out" href={AUTHOR.linkedin} target="_blank" rel="noopener">
          LinkedIn <span aria-hidden="true">↗</span>
        </a>
      </nav>
    </div>
  );
}
