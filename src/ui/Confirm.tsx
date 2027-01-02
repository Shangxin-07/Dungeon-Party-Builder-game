import { Modal } from "./Controls";
/**
 * In-game "are you sure?" dialogs (M9.19), instead of the browser's own
 * confirm(), which looks foreign and can be switched off by the player. Call
 * askConfirm() anywhere; <ConfirmHost /> (mounted once, in App) shows it.
 */
import { type ReactNode, useEffect, useRef, useState } from "react";

export type ConfirmAsk = {
  message: string;
  detail?: ReactNode;
  /** The yes button: "OK" if left out. */
  ok?: string;
  /** The no button: "Cancel" if left out. */
  cancel?: string;
  /** The yes button is a destructive one (delete, dismiss, start over). */
  danger?: boolean;
  /** A tick box under the message, such as "Don't warn me again". */
  check?: ConfirmCheck;
  /** Several tick boxes, in order (after `check`, if both are given). */
  checks?: ConfirmCheck[];
  /** Short lines under the message, such as the risks of a departure. */
  notes?: string[];
  conditions?: {label:string;text:string}[];
  preview?: () => Pick<ConfirmAsk, "message" | "detail" | "notes" | "conditions" | "danger" | "ok">;
};

/** A tick box in the dialog; `checked` is how it starts (unticked if left out). */
export type ConfirmCheck = { label: string; disabled?: () => boolean; checked?: boolean; onChange: (checked: boolean) => void };

type Pending = ConfirmAsk & { answer: (yes: boolean) => void };

const boxes = (p: ConfirmAsk): ConfirmCheck[] => [...(p.check ? [p.check] : []), ...(p.checks ?? [])];

const listeners = new Set<(p: Pending) => void>();

/** Ask the player; resolves true for yes. Falls back to yes if no host is mounted. */
export function askConfirm(ask: ConfirmAsk): Promise<boolean> {
  if (!listeners.size) return Promise.resolve(true);
  return new Promise((answer) => listeners.forEach((f) => f({ ...ask, answer })));
}

/** The dialog itself: over everything, Escape or the backdrop says no. */
export function ConfirmHost() {
  const [request, setPending] = useState<Pending>();
  const pending = request && { ...request, ...request.preview?.() };
  const [checked, setChecked] = useState<boolean[]>([]);
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const on = (p: Pending) => {
      setChecked(boxes(p).map((c) => !!c.checked));
      setPending(p);
    };
    listeners.add(on);
    return () => {
      listeners.delete(on);
    };
  }, []);
  useEffect(() => {
    if (!pending) return;
    (pending.danger ? cancelRef : okRef).current?.focus();
  }, [request]);
  if (!pending) return null;
  function close(yes: boolean) {
    pending?.answer(yes);
    setPending(undefined);
  }
  return (
    <Modal kind="confirm" name={pending.message} close={()=>close(false)}>
      <div className="confirm-box">
        <div className="confirm-copy">
        <p>{pending.message}</p>
        {pending.detail}
        {pending.notes?.length ? (
          <ul className="small confirm-notes">
            {pending.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        ) : null}
        {pending.conditions?.length ? (
          <details className="small">
            <summary>Standing conditions · {pending.conditions.map(c=>c.label).join(" · ")}</summary>
            <ul className="confirm-notes">
              {pending.conditions.map(c=><li key={c.label}>{c.text}</li>)}
            </ul>
          </details>
        ) : null}
        {boxes(pending).map((c, i) => (
          <label key={i} className="small confirm-check">
            <input
              type="checkbox"
              disabled={c.disabled?.()}
              checked={!c.disabled?.() && !!checked[i]}
              onChange={(e) => {
                const on = e.target.checked;
                setChecked((all) => all.map((v, j) => (j === i ? on : v)));
                c.onChange(on);
              }}
            />{" "}
            {c.label}
          </label>
        ))}
        </div>
        <div className="row-buttons">
          <button
            ref={okRef}
            type="button"
            className={`btn ${pending.danger ? "btn-danger" : "btn-main"}`}
            onClick={() => close(true)}
          >
            {pending.ok ?? "OK"}
          </button>
          <button ref={cancelRef} type="button" className="btn" onClick={() => close(false)}>
            {pending.cancel ?? "Cancel"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
