import { portfolio, useLanguage } from "../i18n/index.tsx";

const LINKEDIN = "https://www.linkedin.com/in/vitormbguedes";

/** Símbolo do autor: V e G gravados em um disco. O mesmo desenho assina o portfólio e os outros projetos. */
export function Seal({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M25.91 8.48A48 48 0 0 1 74.09 8.48L50.00 67.83ZM18.87 13.47L50.00 90.17L62.98 58.20L97.29 58.20A48 48 0 1 1 18.87 13.47ZM81.13 13.47A48 48 0 0 1 98.00 49.80L66.38 49.80Z" />
    </svg>
  );
}

/** Autoria ao lado do nome do projeto. Leva de volta ao portfólio, na língua da página. */
export function ByLine() {
  const { t, lang } = useLanguage();
  return (
    <a className="byline" href={portfolio(lang)}>
      <Seal size={16} />
      {t.signature.by}
    </a>
  );
}

/** Assinatura e direitos, no fim de toda página. */
export function CopyrightBand() {
  const { t, lang } = useLanguage();
  return (
    <div className="copyright">
      <a className="signature" href={portfolio(lang)}>
        <Seal size={26} />
        Vitor Guedes
      </a>
      <p>{t.signature.copyright}</p>
      <nav aria-label={t.signature.links}>
        <a href={portfolio(lang)}>{t.signature.portfolio}</a>
        <a href={LINKEDIN} target="_blank" rel="noopener">
          LinkedIn
        </a>
      </nav>
    </div>
  );
}
