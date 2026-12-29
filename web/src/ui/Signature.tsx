import { portfolio, useLanguage } from "../i18n/index.tsx";

const LINKEDIN = "https://www.linkedin.com/in/vitormbguedes";

/** Símbolo do autor: V e G em um disco. O mesmo desenho assina o portfólio e os outros projetos. */
export function Seal({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M25.89 8.50A48 48 0 0 1 74.11 8.50L50.00 63.18ZM81.11 13.45A48 48 0 0 1 95.91 36.00H71.17ZM18.89 13.45L50.00 84.00A34 34 0 0 0 82.65 59.50H60.80L66.76 46.00H97.83A48 48 0 1 1 18.89 13.45Z" />
    </svg>
  );
}

/** Só o símbolo ao lado do nome do projeto: o nome completo fica no rodapé. Leva ao portfólio, na língua da página. */
export function ByLine() {
  const { t, lang } = useLanguage();
  return (
    <a className="byline" href={portfolio(lang)} aria-label={t.top.portfolio} title={t.top.portfolio}>
      <Seal size={20} />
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
