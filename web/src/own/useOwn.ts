import { useCallback, useEffect, useState } from "react";
import { blank, dayOf, localDate, type Own, parse } from "../core/own.ts";

const KEY = "ant-minha-operacao";

function stored(): Own {
  try {
    const own = parse(localStorage.getItem(KEY) ?? "");
    if (own) return own;
  } catch {
    // Navegação privada pode recusar o armazenamento. A operação vale enquanto a aba estiver aberta.
  }
  return blank(localDate());
}

const isEmpty = (own: Own) =>
  own.campaigns.length + own.mentions.length + own.ledger.length + own.contingency === 0 && own.company === "";

export interface Store {
  own: Own;
  today: number;
  empty: boolean;
  /** Falso quando o navegador recusou guardar: aí só o arquivo salva. */
  kept: boolean;
  set(own: Own): void;
  clear(): void;
}

/** A operação de quem usa, guardada a cada mudança e só neste navegador. */
export function useOwn(): Store {
  const [own, setOwn] = useState(stored);
  const [kept, setKept] = useState(true);

  const set = useCallback((next: Own) => {
    setOwn(next);
    try {
      if (isEmpty(next)) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, JSON.stringify(next));
      setKept(true);
    } catch {
      setKept(false);
    }
  }, []);

  // Outra aba mudou a mesma operação: sem isto, a próxima edição daqui apagaria a de lá.
  useEffect(() => {
    const read = (event: StorageEvent) => {
      if (event.key === KEY || event.key === null) setOwn(stored());
    };
    addEventListener("storage", read);
    return () => removeEventListener("storage", read);
  }, []);

  const clear = useCallback(() => set(blank(localDate())), [set]);
  return { own, today: own.at ?? dayOf(localDate(), own.day0), empty: isEmpty(own), kept, set, clear };
}
