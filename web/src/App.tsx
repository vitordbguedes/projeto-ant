import { lazy, Suspense, useEffect, useState } from "react";
import { Home } from "./home/Home.tsx";
import { LanguageProvider } from "./i18n/index.tsx";
import { DAY0 } from "./sim/scenario.ts";

const Room = lazy(async () => ({ default: (await import("./app/Room.tsx")).Room }));
const OwnRoom = lazy(async () => ({ default: (await import("./own/OwnRoom.tsx")).OwnRoom }));
type Page = "home" | "room" | "own";
const pageOf = (): Page =>
  location.hash.startsWith("#operacao") ? "room" : /^#minha(\/|$)/.test(location.hash) ? "own" : "home";

/** Três páginas num arquivo só, separadas pelo que vem depois do #: o caso, a operação simulada e a de quem usa. */
export function App() {
  const [page, setPage] = useState(pageOf);

  useEffect(() => {
    const read = () => setPage(pageOf());
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);

  // A barra do navegador no celular acompanha a cor do topo de cada página.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", page === "home" ? "#0c1512" : "#e6eee8");
  }, [page]);

  useEffect(() => {
    const target = page !== "home" ? null : document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
    else if (location.hash) scrollTo(0, 0);
  }, [page]);

  return (
    <LanguageProvider day0={DAY0}>
      {page === "home" ? <Home /> : <Suspense fallback={null}>{page === "room" ? <Room /> : <OwnRoom />}</Suspense>}
    </LanguageProvider>
  );
}
