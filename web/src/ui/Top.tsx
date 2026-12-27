import type { Lang } from "../core/guard.ts";
import { LANG_NAMES, LANGS, portfolio, useLanguage } from "../i18n/index.tsx";

export const REPO = "https://github.com/vitordbguedes/projeto-ant";

export function Top({ page = "home" }: { page?: "home" | "room" }) {
  const { t, lang, setLang } = useLanguage();
  return (
    <header className="top">
      <a className="skip" href="#conteudo">
        {t.top.skip}
      </a>
      <p>
        <a href={portfolio(lang)}>Vitor Guedes</a>
        <a href="#inicio" className="name" aria-current="page">
          {t.top.project}
        </a>
      </p>
      <nav>
        <a href={page === "home" ? "#operacao" : "#inicio"} className="wide">
          {page === "home" ? t.top.room : t.top.case}
        </a>
        <a href={REPO}>{t.top.code}</a>
        <label>
          <span className="hidden">{t.top.language}</span>
          <select value={lang} onChange={(event) => setLang(event.target.value as Lang)}>
            {LANGS.map((item) => (
              <option key={item} value={item} lang={item} aria-label={LANG_NAMES[item]}>
                {item.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
      </nav>
    </header>
  );
}
