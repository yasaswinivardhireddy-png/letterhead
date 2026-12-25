import type { Problems } from "@letterhead/core";
import { Announcer, Button, Dialog, Notice, TextField } from "@letterhead/kit";
import { useRef, useState } from "react";
import { type Host, referenceOf } from "./contract.ts";
import { useHost, useI18n } from "./root.tsx";

/** The answer of every mutation, see ChangeResult in the schema. */
export type ChangeAnswer<Settings> =
  | { __typename: "Saved"; inReview: boolean; settings: Settings }
  | { __typename: "Rejected"; problems: { field: string; problem: Problems[string] }[] }
  | { __typename: "Conflict"; settings: Settings }
  | { __typename: "StepUpRequired" }
  | { __typename: "NotAllowed" };

type State<S> = { at: "idle" | "saving" | "notAllowed" } | { at: "saved"; inReview: boolean } | { at: "stepUp" } | { at: "conflict"; settings: S } | { at: "failed"; reference: string };
type Send<S> = (host: Host, key: string) => Promise<ChangeAnswer<S>>;

export interface Change<S> { state: State<S>; busy: boolean; run: (send: Send<S>) => void; again: () => void; clear: () => void }

/**
 * Sends a change and deals with everything that can come back.
 *
 * Each change gets one key, which stays the same for every retry. Whether the first attempt was lost on the way there
 * or on the way back, trying again never applies it twice.
 */
export function useChange<S>({ onSaved, onRejected }: { onSaved: (settings: S) => void; onRejected?: (problems: Problems) => void }): Change<S> {
  const host = useHost();
  const [state, setState] = useState<State<S>>({ at: "idle" });
  const current = useRef<{ send: Send<S>; key: string } | null>(null);

  async function attempt(): Promise<void> {
    const { send, key } = current.current!;
    setState({ at: "saving" });
    try {
      const answer = await send(host, key);
      if (answer.__typename === "Saved") { setState({ at: "saved", inReview: answer.inReview }); onSaved(answer.settings); }
      else if (answer.__typename === "Rejected") { setState({ at: "idle" }); onRejected?.(Object.fromEntries(answer.problems.map((p) => [p.field, p.problem]))); }
      else if (answer.__typename === "Conflict") setState({ at: "conflict", settings: answer.settings });
      else setState({ at: answer.__typename === "StepUpRequired" ? "stepUp" : "notAllowed" });
    } catch (error) {
      setState({ at: "failed", reference: referenceOf(error) });
    }
  }
  return {
    state, busy: state.at === "saving",
    run(send) { current.current = { send, key: crypto.randomUUID() }; void attempt(); },
    again: () => void attempt(),
    clear: () => setState({ at: "idle" }),
  };
}

/**
 * Shows the outcome of a change. `onLatest` replaces the user's version, `onKeep` moves it on top of the new one.
 * Belongs after the form, not into it: the code dialog has a form of its own, and submitting that would submit both.
 */
export function ChangeFeedback<S>({ change, onLatest, onKeep }: { change: Change<S>; onLatest: (settings: S) => void; onKeep: (settings: S) => void }) {
  const { t, rich } = useI18n();
  const { state } = change;
  const choose = (how: (settings: S) => void) => () => { if (state.at === "conflict") { how(state.settings); change.clear(); } };
  return (
    <>
      <Announcer>
        {state.at === "saved" && <Notice tone={state.inReview ? "warn" : "good"}><p>{t(state.inReview ? "savedInReview" : "saved")}</p></Notice>}
        {state.at === "notAllowed" && <Notice tone="bad"><p>{t("notAllowed")}</p></Notice>}
        {state.at === "failed" && (
          <Notice tone="bad">
            <p>{t("failed")}</p>
            {state.reference && <p>{rich("failedReference", { reference: state.reference }, (_, children, i) => <code key={i}>{children}</code>)}</p>}
            <p><Button kind="quiet" onClick={change.again}>{t("tryAgain")}</Button></p>
          </Notice>
        )}
        {state.at === "conflict" && (
          <Notice tone="warn">
            <p>{t("conflict.title")}</p>
            <p className="k-actions">
              <Button onClick={choose(onLatest)}>{t("conflict.latest")}</Button>
              <Button kind="quiet" onClick={choose(onKeep)}>{t("conflict.keep")}</Button>
            </p>
          </Notice>
        )}
      </Announcer>
      {state.at === "stepUp" && <StepUp onDone={change.again} onClose={change.clear} />}
    </>
  );
}

function StepUp({ onDone, onClose }: { onDone: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const host = useHost();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function confirm() {
    if (busy) return;
    setBusy(true);
    const answer = await host.verifyCode(code.replace(/\s/g, "")).catch(() => "failed" as const);
    setBusy(false);
    if (answer === "ok") onDone();
    else { setError(t(answer === "failed" ? "failed" : `stepUp.${answer}`)); setCode(""); document.getElementById("step-up-code")?.focus(); }
  }
  return (
    <Dialog title={t("stepUp.title")} onClose={onClose}>
      <form className="k-form" noValidate onSubmit={(event) => { event.preventDefault(); void confirm(); }}>
        <p>{t("stepUp.text", { minutes: 10 })}</p>
        <TextField id="step-up-code" label={t("stepUp.code")} value={code} onChange={setCode} error={error} code numeric autoComplete="one-time-code" />
        <div className="k-actions">
          <Button type="submit" busy={busy}>{t("stepUp.confirm")}</Button>
          <Button kind="quiet" onClick={onClose}>{t("cancel")}</Button>
        </div>
      </form>
    </Dialog>
  );
}
