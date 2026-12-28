import { type Dictionary, pt } from "./pt.ts";

/** O texto ainda é o português; só a assinatura já fala francês. */
export const fr: Dictionary = {
  ...pt,
  signature: {
    by: "par",
    copyright: "© 2026 Vitor Guedes · Projeto ANT, projet original. Tous droits réservés.",
    portfolio: "Portfolio",
    links: "Vitor Guedes en ligne",
  },
};
