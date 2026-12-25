import { ACCOUNT_HOLDER, type Problems, SCHEDULES, type Schedule, checkFields, rulesFor } from "@letterhead/core";
import { Button, Choices, Notice, useForm } from "@letterhead/kit";
import { type ChangeAnswer, ChangeFeedback, RuleErrors, RuleField, drill, useChange, useHost, useI18n } from "@letterhead/sdk";
import { useState } from "react";
import type en from "../messages/en.json";
import { type PayoutPartsFragment, type PayoutSettingsQuery, ReplaceAccount, SetSchedule } from "./generated.ts";

type Settings = PayoutPartsFragment;

export function App({ data }: { data: PayoutSettingsQuery }) {
  const { t, rich } = useI18n<keyof typeof en>();
  const [settings, setSettings] = useState<Settings>(data.settings);
  drill("render", typeof document !== "undefined");
  const { account } = settings.payouts;
  const mayEdit = settings.viewer.role !== "VIEWER";
  return (
    <>
      {!mayEdit && <Notice><p>{t("readOnly")}</p></Notice>}
      <section>
        <h2>{t("account.title")}</h2>
        <p>{rich("account.current", { holder: account.holder, ending: account.ending }, (_, children, i) => <b key={i} className="k-code">{children}</b>)}</p>
        {account.status === "IN_REVIEW" ? <Notice tone="warn"><p>{t("account.inReview")}</p></Notice>
          : account.pausedUntil && <Notice tone="warn"><p>{t("account.paused", { date: account.pausedUntil })}</p></Notice>}
        {mayEdit && <AccountEditor settings={settings} onSaved={setSettings} />}
      </section>
      <section>{mayEdit ? <ScheduleEditor settings={settings} onSaved={setSettings} />
        : <><h2>{t("schedule.title")}</h2><p>{t(`schedule.${settings.payouts.schedule}`)}</p></>}</section>
    </>
  );
}

function AccountEditor({ settings, onSaved }: { settings: Settings; onSaved: (settings: Settings) => void }) {
  const { t } = useI18n<keyof typeof en>();
  const host = useHost();
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState<number | null>(null);
  const { bank } = rulesFor(settings.merchant.country);
  const rules = [ACCOUNT_HOLDER, ...bank];
  const empty = { [ACCOUNT_HOLDER.id]: settings.payouts.account.holder };
  // Account numbers are never kept outside this form, not even in the draft.
  const form = useForm<Problems[string]>({ initial: empty, check: (values) => checkFields(rules, values), secret: bank.map((rule) => rule.id), draft: host.draft("account") });
  const show = (next: Settings) => { setOpen(false); setVersion(null); form.reset({ [ACCOUNT_HOLDER.id]: next.payouts.account.holder }); onSaved(next); };
  const change = useChange<Settings>({ onSaved: show, onRejected: form.reject });

  function submit() {
    if (change.busy) return;
    change.clear();
    const values = form.submit();
    if (!values) return;
    const input = { version: version ?? settings.payouts.version, holder: values[ACCOUNT_HOLDER.id] ?? "", bank: bank.map(({ id }) => ({ field: id, value: values[id] ?? "" })) };
    change.run(async (h, key) => (await h.graph(ReplaceAccount, { input: { key, ...input } })).replaceAccount as ChangeAnswer<Settings>);
  }
  return (
    <>
      {open ? (
        <form className="k-form" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <RuleErrors rules={rules} form={form} />
          {rules.map((rule) => <RuleField key={rule.id} rule={rule} form={form} />)}
          <div className="k-actions">
            <Button type="submit" busy={change.busy}>{t(change.busy ? "saving" : "account.save")}</Button>
            <Button kind="quiet" onClick={() => { change.clear(); form.reset(empty); setOpen(false); }}>{t("cancel")}</Button>
          </div>
        </form>
      ) : <Button kind="quiet" onClick={() => { change.clear(); setOpen(true); }}>{t("account.change")}</Button>}
      <ChangeFeedback change={change} onLatest={show} onKeep={(latest) => setVersion(latest.payouts.version)} />
    </>
  );
}

function ScheduleEditor({ settings, onSaved }: { settings: Settings; onSaved: (settings: Settings) => void }) {
  const { t } = useI18n<keyof typeof en>();
  const [schedule, setSchedule] = useState<string>(settings.payouts.schedule);
  const change = useChange<Settings>({ onSaved });
  const save = () => { if (!change.busy) change.run(async (host, key) => (await host.graph(SetSchedule,
    { input: { key, version: settings.payouts.version, schedule: schedule as Schedule } })).setSchedule as ChangeAnswer<Settings>); };
  return (
    <>
    <form className="k-form" onSubmit={(event) => { event.preventDefault(); save(); }}>
      <Choices legend={t("schedule.title")} name="schedule" value={schedule} onChange={(value) => { change.clear(); setSchedule(value); }}
        options={SCHEDULES.map((value) => ({ value, label: t(`schedule.${value}`) }))} />
      <div><Button type="submit" busy={change.busy}>{t(change.busy ? "saving" : "schedule.save")}</Button></div>
    </form>
    <ChangeFeedback change={change} onLatest={(next) => { setSchedule(next.payouts.schedule); onSaved(next); }} onKeep={onSaved} />
    </>
  );
}
