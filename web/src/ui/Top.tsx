import { LANG_NAMES, LANGS, useLanguage } from "../i18n/index.tsx";
import { ByLine } from "./Signature.tsx";

export const REPO = "https://github.com/vitordbguedes/projeto-ant";
/** Com o repositório privado, o link daria erro para quem visita. Trocar para `true` quando ele for aberto. */
export const REPO_OPEN: boolean = false;

export function Top({ page = "home" }: { page?: "home" | "room" }) {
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
        <a href={page === "home" ? "#operacao" : "#inicio"} className="wide">
          {page === "home" ? t.top.room : t.top.case}
        </a>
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
