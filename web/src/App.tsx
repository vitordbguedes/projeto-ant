import { Home } from "./home/Home.tsx";
import { LanguageProvider } from "./i18n/index.tsx";
import { DAY0 } from "./sim/scenario.ts";

export function App() {
  return (
    <LanguageProvider day0={DAY0}>
      <Home />
    </LanguageProvider>
  );
}
