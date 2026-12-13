import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, PencilLine, Search, SquarePen, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type Ref } from "react";

import { ask, type Card, type ChatMessage, type Line, type Tool } from "../lib/copilot";

const OPENROUTER_LINE = "Your questions, and the records Copilot reads to answer them, go to OpenRouter.";
const STARTER =
  "Ask about your deals, contacts and follow-ups, or ask for a change: moving a deal, logging a note, call or " +
  "email, or marking a follow-up done.";

type CardEntry = { kind: "card"; card: Card; answer?: (confirmed: boolean) => void; outcome?: string };
type NewEntry = Line | { kind: "question"; text: string } | CardEntry;
type Entry = NewEntry & { id: number };

type Props = { open: boolean; tools: Tool[]; onClose: () => void };

/**
 * The Copilot's panel: a dialog that isn't modal, so the page behind it keeps working (CP2).
 * It stays mounted while closed, so the conversation lasts across pages and until a reload (CP3).
 */
export function Copilot({ open, tools, onClose }: Props) {
  const client = useQueryClient();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const lastId = useRef(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) box.current?.focus();
  }, [open]);

  // Escape closes it wherever focus is, unless a dialog, picker or drag on the page has used that Escape.
  useEffect(() => {
    if (!open) return;
    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open, onClose]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [entries]);

  function add(line: NewEntry) {
    lastId.current += 1;
    const entry = { ...line, id: lastId.current };
    setEntries((all) => [...all, entry]);
  }

  /** An outcome takes the place of its card's buttons. A saved change shows on every screen at once. */
  function show(line: Line) {
    if (line.kind !== "outcome") return add(line);
    if (line.saved) void client.invalidateQueries();
    setEntries((all) => {
      const at = all.findLastIndex((entry) => entry.kind === "card");
      return all.map((entry, index) => (index === at ? { ...entry, outcome: line.text } : entry));
    });
  }

  function confirm(card: Card) {
    return new Promise<boolean>((resolve) => add({ kind: "card", card, answer: resolve }));
  }

  function answer(id: number, confirmed: boolean) {
    setEntries((all) => all.map((entry) => (entry.id === id ? { ...entry, answer: undefined } : entry)));
    const entry = entries.find((item) => item.id === id);
    if (entry?.kind === "card") entry.answer?.(confirmed);
  }

  async function send(question: string) {
    setBusy(true);
    add({ kind: "question", text: question });
    setHistory(await ask({ history, question, tools, show, confirm }));
    setBusy(false);
  }

  function startAgain() {
    setEntries([]);
    setHistory([]);
    box.current?.focus();
  }

  const waiting = entries.some((entry) => entry.kind === "card" && entry.answer);

  return (
    <dialog
      id="copilot"
      aria-label="Copilot"
      open={open}
      className="fixed top-20 right-5 bottom-3 left-auto z-30 m-0 hidden h-auto w-[400px] animate-fade-in flex-col rounded-panel border-0 bg-raised p-0 text-ink shadow-(--shadow-dialog) open:flex"
    >
      <div className="flex-none px-5 pt-4">
        <div className="flex items-center justify-between">
          <h2>Copilot</h2>
          <div className="-mr-2 flex gap-1">
            <button
              type="button"
              aria-label="New conversation"
              disabled={busy}
              onClick={startAgain}
              className="icon-btn hover:bg-page disabled:opacity-60"
            >
              <SquarePen size={17} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Close Copilot" onClick={onClose} className="icon-btn hover:bg-page">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="mt-1 text-[13px] leading-[18px] text-muted">{OPENROUTER_LINE}</p>
      </div>
      <div
        ref={log}
        role="log"
        aria-label="Conversation"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4"
      >
        {entries.length === 0 && <p className="text-muted">{STARTER}</p>}
        {entries.map((entry) => (
          <EntryView key={entry.id} entry={entry} onAnswer={(confirmed) => answer(entry.id, confirmed)} />
        ))}
        {busy && !waiting && <p className="text-muted">Working on it</p>}
      </div>
      <QuestionBox ref={box} canSend={!busy} onSend={send} />
    </dialog>
  );
}

function EntryView({ entry, onAnswer }: { entry: Entry; onAnswer: (confirmed: boolean) => void }) {
  switch (entry.kind) {
    case "question":
      return (
        <p className="max-w-[85%] self-end rounded-card bg-page px-3 py-2 break-words whitespace-pre-wrap">
          {entry.text}
        </p>
      );
    case "answer":
      return <p className="break-words whitespace-pre-wrap">{entry.text}</p>;
    case "tool":
      return <ToolLine text={entry.text} change={entry.change} />;
    case "problem":
      return <p className="text-raspberry-text">{entry.text}</p>;
    case "card":
      return <CardView entry={entry} onAnswer={onAnswer} />;
  }
}

function ToolLine({ text, change }: { text: string; change: boolean }) {
  const Icon = change ? PencilLine : Search;
  return (
    <p className="flex gap-2 text-[13px] leading-[18px] text-muted">
      <Icon size={14} aria-hidden="true" className="mt-0.5 flex-none" />
      <span className="break-words">{text}</span>
    </p>
  );
}

/** Focus goes to the card, not its confirm button, so a stray Enter can't make the change. */
function CardView({ entry, onAnswer }: { entry: CardEntry; onAnswer: (confirmed: boolean) => void }) {
  const card = useRef<HTMLDivElement>(null);
  const { question, details, confirmLabel } = entry.card;

  useEffect(() => {
    card.current?.focus();
  }, []);

  return (
    <div ref={card} tabIndex={-1} role="group" aria-label={question} className="rounded-card bg-page p-3.5">
      <p className="font-semibold break-words">{question}</p>
      {details.map((detail, index) => (
        <p key={index} className="mt-1 break-words whitespace-pre-wrap">
          {detail}
        </p>
      ))}
      {entry.answer && (
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn btn-primary" onClick={() => onAnswer(true)}>
            {confirmLabel}
          </button>
          <button type="button" className="btn btn-secondary bg-raised" onClick={() => onAnswer(false)}>
            Cancel
          </button>
        </div>
      )}
      {entry.outcome && <p className="mt-3 font-semibold">{entry.outcome}</p>}
    </div>
  );
}

type BoxProps = {
  ref: Ref<HTMLTextAreaElement>;
  canSend: boolean;
  onSend: (question: string) => void;
};

/** Enter sends, and Shift+Enter starts a new line (CP6). */
function QuestionBox({ ref, canSend, onSend }: BoxProps) {
  const [text, setText] = useState("");
  const question = text.trim();
  const ready = canSend && question !== "";

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (!ready) return;
    setText("");
    onSend(question);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  }

  return (
    // The ring goes round the whole box, which is what looks like the input.
    <form
      onSubmit={send}
      className="m-4 mt-0 flex flex-none items-end gap-2 rounded-control bg-page p-1.5 pl-3 has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-offset-2 has-[textarea:focus-visible]:outline-focus has-[textarea:focus-visible]:outline-solid"
    >
      <textarea
        ref={ref}
        rows={1}
        value={text}
        aria-label="Ask a question"
        placeholder="Ask a question"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        className="max-h-[118px] min-w-0 flex-1 resize-none bg-transparent py-1.5 text-ink field-sizing-content placeholder:text-muted focus-visible:outline-none"
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={!ready}
        className="inline-flex size-8 flex-none items-center justify-center rounded-control bg-sea-green text-midnight disabled:opacity-60"
      >
        <ArrowUp size={17} aria-hidden="true" />
      </button>
    </form>
  );
}
