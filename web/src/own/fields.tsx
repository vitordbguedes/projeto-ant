import { type InputHTMLAttributes, type ReactNode, useState } from "react";
import { dayOf, isoOf } from "../core/own.ts";

type Rest = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">;

interface BaseProps extends Rest {
  label: ReactNode;
  /** Esconde o rótulo de quem vê, quando a coluna já tem título. */
  quiet?: boolean;
}

function Labelled({ label, quiet, children }: { label: ReactNode; quiet: boolean | undefined; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: o campo vem em children
    <label className={quiet ? "field quiet" : "field"}>
      <span>{label}</span>
      {children}
    </label>
  );
}

/** Texto que só vale quando a pessoa sai do campo: no meio da digitação "Jur" não é um time. */
export function TextField({
  label,
  quiet,
  value,
  onCommit,
  ...rest
}: BaseProps & { value: string; onCommit(text: string): void }) {
  const [draft, setDraft] = useState<string>();
  const commit = () => {
    if (draft !== undefined && draft.trim() !== value) onCommit(draft.trim());
    setDraft(undefined);
  };
  return (
    <Labelled label={label} quiet={quiet}>
      <input
        type="text"
        autoComplete="off"
        maxLength={80}
        {...rest}
        value={draft ?? value}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && commit()}
      />
    </Labelled>
  );
}

/** Número inteiro, aplicado enquanto se digita. Campo vazio ou fora do limite volta ao último valor ao sair. */
export function NumberField({
  label,
  quiet,
  value,
  min = 0,
  max = 999_999_999,
  onCommit,
  ...rest
}: BaseProps & { value: number; min?: number; max?: number; onCommit(value: number): void }) {
  const [draft, setDraft] = useState<string>();
  return (
    <Labelled label={label} quiet={quiet}>
      <input
        type="number"
        inputMode="numeric"
        step={1}
        {...rest}
        min={min}
        max={max}
        value={draft ?? value}
        onChange={(event) => {
          setDraft(event.target.value);
          const next = Number(event.target.value);
          if (event.target.value !== "" && Number.isSafeInteger(next) && next >= min && next <= max) onCommit(next);
        }}
        onBlur={() => setDraft(undefined)}
      />
    </Labelled>
  );
}

/** Data do calendário para quem vê, dia inteiro para o motor. */
export function DateField({
  label,
  quiet,
  day0,
  value,
  min = 0,
  max = 6_000,
  onCommit,
  ...rest
}: BaseProps & {
  day0: string;
  value: number | undefined;
  min?: number;
  max?: number;
  onCommit(day: number | undefined): void;
}) {
  const [draft, setDraft] = useState<string>();
  return (
    <Labelled label={label} quiet={quiet}>
      <input
        type="date"
        {...rest}
        min={isoOf(min, day0)}
        max={isoOf(max, day0)}
        value={draft ?? (value === undefined ? "" : isoOf(value, day0))}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          if (text === "") return rest.required ? undefined : onCommit(undefined);
          const day = dayOf(text, day0);
          if (day >= min && day <= max) onCommit(day);
        }}
        onBlur={() => setDraft(undefined)}
      />
    </Labelled>
  );
}
