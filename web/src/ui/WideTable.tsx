import { type ReactNode, useEffect, useRef, useState } from "react";

/** Tabela que rola para o lado na tela estreita. Só vira parada do teclado quando há mesmo o que rolar. */
export function WideTable({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const watch = new ResizeObserver(() => setCut(element.scrollWidth > element.clientWidth));
    watch.observe(element);
    return () => watch.disconnect();
  }, []);
  return (
    <section ref={ref} className="wide-table" aria-label={label} tabIndex={cut ? 0 : undefined}>
      {children}
    </section>
  );
}
