import { type FormEvent, useState } from "react";
import { useLanguage } from "../i18n/index.tsx";
import { SECTORS, type Sector, SIZES, type Size } from "../sim/scenario.ts";
import { CHANNELS, type CustomCompany } from "./link.ts";

/** Monta uma operação simulada para outra empresa. O nome só serve de semente do sorteio. */
export function CompanyForm({ onCreate, onClose }: { onCreate(company: CustomCompany): void; onClose(): void }) {
  const { t } = useLanguage();
  const { form } = t.room;
  const [channels, setChannels] = useState(["instagram", "complaints", "desk"]);
  const toggle = (channel: string) =>
    setChannels((now) =>
      now.includes(channel)
        ? now.filter((item) => item !== channel)
        : CHANNELS.filter((item) => item === channel || now.includes(item)),
    );

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name")).trim();
    if (!name || channels.length === 0) return;
    onCreate({ name, sector: data.get("sector") as Sector, size: data.get("size") as Size, channels });
  };

  return (
    <form className="company" onSubmit={submit}>
      <label>
        {form.name}
        <input name="name" type="text" required maxLength={40} autoComplete="off" />
      </label>
      <label>
        {form.sector}
        <select name="sector" defaultValue="retail">
          {(Object.keys(SECTORS) as Sector[]).map((id) => (
            <option key={id} value={id}>
              {form.sectors[id]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {form.size}
        <select name="size" defaultValue="medium">
          {(Object.keys(SIZES) as Size[]).map((id) => (
            <option key={id} value={id}>
              {form.sizes[id]}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>{form.channels}</legend>
        {CHANNELS.map((id) => (
          <label key={id}>
            <input type="checkbox" checked={channels.includes(id)} onChange={() => toggle(id)} />
            {t.names.channels[id]}
          </label>
        ))}
      </fieldset>
      <p>{form.note}</p>
      <div className="moves">
        <button type="submit" className="solid" disabled={channels.length === 0}>
          {form.create}
        </button>
        <button type="button" className="line-button" onClick={onClose}>
          {form.close}
        </button>
      </div>
    </form>
  );
}
