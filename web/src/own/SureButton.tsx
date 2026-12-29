import { type ReactNode, useState } from "react";

/** Apagar pede um segundo clique no mesmo lugar, sem janela por cima. Sair do botão cancela. */
export function SureButton({ children, sure, onSure }: { children: ReactNode; sure: string; onSure(): void }) {
  const [asked, setAsked] = useState(false);
  return (
    <button
      type="button"
      className={asked ? "line-button sure" : "line-button"}
      onBlur={() => setAsked(false)}
      onClick={() => {
        if (asked) onSure();
        setAsked(!asked);
      }}
    >
      {asked ? sure : children}
    </button>
  );
}
