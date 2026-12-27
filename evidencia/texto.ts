import { check, type Fact, type Lang } from "../web/src/core/guard.ts";
import { share } from "./comum.ts";
import data from "./textos.json" with { type: "json" };

const facts = data.numeros as Fact[];
const ERRORS = ["inventado", "unidade", "direcao", "conta"];

function judge(texts: readonly { lang: string; tipo: string; texto: string }[]) {
  const blocked = (type: string) => {
    const own = texts.filter((item) => item.tipo === type);
    const caught = own.filter(({ texto: text, lang }) => check({ text, lang: lang as Lang, facts }).length > 0);
    return { textos: own.length, barrados: caught.length };
  };
  const groups = Object.fromEntries([...new Set(texts.map((item) => item.tipo))].map((type) => [type, blocked(type)]));
  const wrong = ERRORS.map(blocked);
  const total = (key: "textos" | "barrados") => wrong.reduce((sum, group) => sum + group[key], 0);
  return { erros: total("textos"), barrados: total("barrados"), parte: share(total("barrados"), total("textos")), grupos: groups };
}

/**
 * E5. A conferência pega os erros que um modelo comete com números?
 * O primeiro grupo serviu para escrever a regra. O segundo foi escrito depois, e a regra não mudou por causa dele.
 * O tipo "sentido" usa os números certos para dizer outra coisa: a conferência não foi feita para isso, e o teste mostra.
 */
export const texto = () => ({
  linguas: new Set(data.textos.map((item) => item.lang)).size,
  usado_na_regra: judge(data.textos),
  novo: judge(data.textos_novos),
});
