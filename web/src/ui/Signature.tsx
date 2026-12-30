import { portfolio, useLanguage } from "../i18n/index.tsx";

const LINKEDIN = "https://www.linkedin.com/in/vitormbguedes";

/** Símbolo do autor: V e G em um disco. O mesmo desenho assina o portfólio e os outros projetos. */
export function Seal({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M23.07 10.26L50 86L66 48H97.96A48 48 0 1 1 23.07 10.26ZM38.52 3.39A48 48 0 0 1 66.32 4.86L51 50Z" />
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
