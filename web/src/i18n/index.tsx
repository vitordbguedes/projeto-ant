import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import type { Lang } from "../core/guard.ts";
import { type Dictionary, pt } from "./pt.ts";

export const LANGS: readonly Lang[] = ["pt", "en", "es", "it", "fr"];
export const LANG_NAMES: Record<Lang, string> = {
  pt: "Português",
  en: "English",
  es: "Español",
  it: "Italiano",
  fr: "Français",
};
const LOCALES: Record<Lang, string> = { pt: "pt-BR", en: "en-GB", es: "es-ES", it: "it-IT", fr: "fr-FR" };

/** Só o português vem no pacote principal. As outras línguas são baixadas quando alguém pede. */
const load: Record<Lang, () => Promise<Dictionary>> = {
  pt: async () => pt,
  en: async () => (await import("./en.ts")).en,
  es: async () => (await import("./es.ts")).es,
  it: async () => (await import("./it.ts")).it,
  fr: async () => (await import("./fr.ts")).fr,
};

/** A mesma chave que o portfólio usa: os sites moram na mesma origem e dividem a escolha. */
const KEY = "vg-lang";
const isLang = (value: string | null | undefined): value is Lang => LANGS.includes(value as Lang);

function saved(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function firstLang(): Lang {
  const asked = new URLSearchParams(location.search).get("lang");
  if (isLang(asked)) return asked;
  const kept = saved();
  if (isLang(kept)) return kept;
  const spoken = navigator.languages.map((item) => item.slice(0, 2).toLowerCase()).find(isLang);
  return spoken ?? "pt";
}

function formatters(lang: Lang, day0: string) {
  const locale = LOCALES[lang];
  const number = (digits: number) =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
      useGrouping: "always",
    } as Intl.NumberFormatOptions);
  const whole = number(0);
  const tenth = number(1);
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  const month = new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" });
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const at = (day: number, start = day0) => new Date(Date.parse(`${start}T00:00:00Z`) + day * 86_400_000);
  const clean = (text: string) => text.replace(".", "");
  return {
    whole: (value: number) => whole.format(value),
    points: (value: number) => tenth.format(value),
    percent: (value: number) => `${whole.format(value)}%`,
    money: (value: number) => money.format(value),
    /** "16 dez": curto e sem ponto, para caber no eixo. */
    date: (day: number, start?: string) => {
      const date = at(day, start);
      return `${date.getUTCDate()} ${clean(month.format(date))}`;
    },
    weekday: (day: number, start?: string) => clean(weekday.format(at(day, start))),
    isMonday: (day: number, start?: string) => at(day, start).getUTCDay() === 1,
  };
}

export type Format = ReturnType<typeof formatters>;
interface Language {
  lang: Lang;
  t: Dictionary;
  fmt: Format;
  setLang(lang: Lang): void;
}

const Context = createContext<Language | null>(null);

export function LanguageProvider({ day0, children }: { day0: string; children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(firstLang);
  const [loaded, setLoaded] = useState<{ lang: Lang; t: Dictionary }>();

  useEffect(() => {
    let current = true;
    load[lang]().then((t) => {
      if (!current) return;
      setLoaded({ lang, t });
      document.documentElement.lang = LOCALES[lang];
      document.title = t.meta.title;
    });
    return () => {
      current = false;
    };
  }, [lang]);

  const value = useMemo<Language | null>(() => {
    if (!loaded) return null;
    const change = (next: Lang) => {
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // Navegação privada pode recusar o armazenamento. A troca vale para esta visita.
      }
      const url = new URL(location.href);
      if (url.searchParams.has("lang")) {
        url.searchParams.set("lang", next);
        history.replaceState(null, "", url);
      }
      setLang(next);
    };
    return { ...loaded, fmt: formatters(loaded.lang, day0), setLang: change };
  }, [loaded, day0]);

  return value ? <Context value={value}>{children}</Context> : null;
}

/** O mesmo idioma com outro dia 0: a operação de quem usa conta os dias a partir da própria data. */
export function Calendar({ day0, children }: { day0: string; children: ReactNode }) {
  const outer = useLanguage();
  const value = useMemo(() => ({ ...outer, fmt: formatters(outer.lang, day0) }), [outer, day0]);
  return <Context value={value}>{children}</Context>;
}

export function useLanguage(): Language {
  const value = useContext(Context);
  if (!value) throw new Error("useLanguage precisa estar dentro de LanguageProvider");
  return value;
}

/** Nome no meio da frase: só a primeira letra baixa, para "Fluxo de CRM" não virar "fluxo de crm". */
export const lower = (name: string): string => name.replace(/^\p{Lu}(?=\p{Ll})/u, (letter) => letter.toLowerCase());

/** Endereço do portfólio na língua de quem está lendo. */
export const portfolio = (lang: Lang): string =>
  `https://vitordbguedes.github.io/vitor-guedes-portfolio/${lang === "pt" ? "" : `${lang}/`}`;
