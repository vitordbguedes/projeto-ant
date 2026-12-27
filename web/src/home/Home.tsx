import { useLanguage } from "../i18n/index.tsx";
import { Top } from "../ui/Top.tsx";
import { Story } from "./Story.tsx";

export function Home() {
  const { t } = useLanguage();
  return (
    <>
      <Top />
      <main id="conteudo">
        <section className="hero" id="inicio">
          <h1>{t.hero.title}</h1>
          <p>{t.hero.lead}</p>
        </section>
        <Story />
      </main>
    </>
  );
}
