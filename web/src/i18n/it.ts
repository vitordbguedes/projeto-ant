import { type Dictionary, pt } from "./pt.ts";

/** O texto ainda é o português; só a assinatura já fala italiano. */
export const it: Dictionary = {
  ...pt,
  signature: {
    by: "di",
    copyright: "© 2026 Vitor Guedes · Projeto ANT, progetto originale. Tutti i diritti riservati.",
    portfolio: "Portfolio",
    links: "Vitor Guedes in rete",
  },
};
