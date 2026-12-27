import raw from "../../../spec/rules.json" with { type: "json" };

/** Pesos, limites e catálogo de ações ficam em spec/rules.json e valem para o site e para a API. */
export const rules = raw;
export const RULES_VERSION = raw.version;

export type Media = keyof typeof raw.align.channel;
export type Cause = "price" | "service" | "quality" | "availability" | "delivery" | "digital" | "message";
export type Source = "schedule" | "sales" | "listening" | "desk" | "agency";

export const CAUSES = raw.nest.causes as readonly Cause[];
export const SOURCES: readonly Source[] = ["schedule", "sales", "listening", "desk", "agency"];
export const MEDIA = Object.keys(raw.align.channel) as Media[];

export interface Play {
  id: string;
  source: Source;
  impact: number;
  effort: number;
  /** Fração da verba de contingência. */
  cost: number;
}
export interface AlignPlay extends Play {
  /** Parte do atraso que a ação promete recuperar. */
  recovers: number;
  needs?: string;
}
export interface NestPlay extends Play {
  /** Parte do excesso de detração que a ação promete tirar nos 7 dias seguintes. */
  share: number;
}

export const alignPlays = raw.playbook.align as readonly AlignPlay[];
export const nestPlays = raw.playbook.nest as unknown as Record<Cause, readonly NestPlay[]>;
