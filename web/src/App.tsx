import { lazy, Suspense, useEffect, useState } from "react";
import { Home } from "./home/Home.tsx";
import { LanguageProvider } from "./i18n/index.tsx";
import { DAY0 } from "./sim/scenario.ts";

const Room = lazy(async () => ({ default: (await import("./app/Room.tsx")).Room }));
const inRoom = () => location.hash.startsWith("#operacao");

/** Duas páginas num arquivo só: o estudo de caso e a operação completa, separados pelo que vem depois do #. */
export function App() {
  const [room, setRoom] = useState(inRoom);

  useEffect(() => {
    const read = () => setRoom(inRoom());
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    const target = room ? null : document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
    else if (location.hash) scrollTo(0, 0);
  }, [room]);

  return (
    <LanguageProvider day0={DAY0}>
      {room ? (
        <Suspense fallback={null}>
          <Room />
        </Suspense>
      ) : (
        <Home />
      )}
    </LanguageProvider>
  );
}
