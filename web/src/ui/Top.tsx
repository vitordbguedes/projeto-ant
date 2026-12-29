import { LANG_NAMES, LANGS, useLanguage } from "../i18n/index.tsx";
import { ByLine } from "./Signature.tsx";

export const REPO = "https://github.com/vitordbguedes/projeto-ant";
/** Repositório público desde 29/12/2026. `false` esconde os links do código. */
export const REPO_OPEN: boolean = true;

export function Top({ page = "home" }: { page?: "home" | "room" | "own" }) {
  const { t, lang, setLang } = useLanguage();
  return (
    <header className={page === "home" ? "top night" : "top"}>
      <a className="skip" href="#conteudo">
        {t.top.skip}
      </a>
      <p className="identity">
        <a href="#inicio" className="name" aria-current="page">
          {t.top.project}
        </a>
        <ByLine />
      </p>
      <nav>
        {page !== "own" && (
          <a href="#minha" className="mine">
            {t.top.own}
          </a>
        )}
        {page !== "room" && (
          <a href="#operacao" className="wide">
            {t.top.room}
          </a>
        )}
        {REPO_OPEN && (
          <a href={REPO} className="code">
            {t.top.code}
          </a>
        )}
        <nav className="langs" aria-label={t.top.language}>
          {LANGS.map((item) => (
            <button
              key={item}
              type="button"
              lang={item}
              title={LANG_NAMES[item]}
              aria-current={item === lang ? "true" : undefined}
              onClick={() => {
                if (item !== lang) setLang(item);
              }}
            >
              {item.toUpperCase()}
            </button>
          ))}
        </nav>
      </nav>
    </header>
  );
}
