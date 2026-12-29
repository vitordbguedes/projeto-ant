import { type ReactNode, useRef, useState } from "react";
import type { Problem, Read } from "../core/sheet.ts";
import { decode } from "../core/sheet.ts";
import { useLanguage } from "../i18n/index.tsx";

/** Botão que abre um arquivo. O campo nativo fica escondido porque o texto dele não muda de língua. */
export function FileButton({
  children,
  accept,
  className = "line-button",
  onText,
}: {
  children: ReactNode;
  accept: string;
  className?: string;
  onText(text: string): void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={async (event) => {
          const { currentTarget } = event;
          const file = currentTarget.files?.[0];
          if (file) onText(decode(await file.arrayBuffer()));
          // Sem limpar, escolher o mesmo arquivo corrigido não dispara nada.
          currentTarget.value = "";
        }}
      />
    </>
  );
}

const SHOWN = 8;
export type Notice = { text: string } | { problems: Problem[] };

/** O que a importação fez, ou cada linha que precisa de conserto. */
export function useNotice() {
  const [notice, setNotice] = useState<Notice>();
  const receive = <T,>(read: Read<T>, done: (rows: T[]) => string) =>
    setNotice(read.ok ? { text: done(read.rows) } : { problems: read.problems });
  return { notice, setNotice, receive };
}

export function NoticeText({ notice }: { notice: Notice | undefined }) {
  const { t } = useLanguage();
  const { sheets } = t.own;
  const say = ({ line, kind, value }: Problem) => {
    const text = sheets.problems[kind](value);
    return line === undefined ? text : sheets.at(line, text);
  };
  return (
    <div role="status" className="notice">
      {notice && "text" in notice && <p>{notice.text}</p>}
      {notice && "problems" in notice && (
        <>
          <p className="due">{sheets.failed}</p>
          <ul>
            {notice.problems.slice(0, SHOWN).map((problem) => (
              <li key={`${problem.line}${problem.kind}${problem.value}`}>{say(problem)}</li>
            ))}
            {notice.problems.length > SHOWN && <li>{sheets.more(notice.problems.length - SHOWN)}</li>}
          </ul>
        </>
      )}
    </div>
  );
}
