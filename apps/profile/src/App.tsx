import { type FieldRule, NAMES, type Problems, type Values, checkFields, rulesFor } from "@letterhead/core";
import { Button, Notice, useForm } from "@letterhead/kit";
import { type ChangeAnswer, ChangeFeedback, RuleErrors, RuleField, drill, useChange, useHost, useI18n, useVariant } from "@letterhead/sdk";
import { useState } from "react";
import type en from "../messages/en.json";
import { ConfirmDetails, type ProfilePartsFragment, type ProfileSettingsQuery, SaveProfile } from "./generated.ts";

type Settings = ProfilePartsFragment;
const EXPERIMENT = "validation-timing";

export function App({ data }: { data: ProfileSettingsQuery }) {
  const { t } = useI18n<keyof typeof en>();
  const [settings, setSettings] = useState<Settings>(data.settings);
  const { profile, viewer } = settings;
  drill("render", typeof document !== "undefined");
  const owner = viewer.role === "OWNER";
  return (
    <>
      {owner ? <Confirmation settings={settings} onSaved={setSettings} /> : <Notice><p>{t("readOnly")}</p></Notice>}
      {profile.legalNameInReview && <Notice tone="warn"><p>{t("legalName.inReview", { name: profile.legalNameInReview })}</p></Notice>}
      {owner ? <Editor settings={settings} onSaved={setSettings} /> : <ReadOnly settings={settings} />}
    </>
  );
}

function Confirmation({ settings, onSaved }: { settings: Settings; onSaved: (settings: Settings) => void }) {
  const { t } = useI18n<keyof typeof en>();
  const change = useChange<Settings>({ onSaved });
  const { dueAt, overdue } = settings.confirmation;
  const soon = overdue || Date.parse(dueAt) - Date.now() < 45 * 86_400_000;
  if (!soon && change.state.at !== "saved") return null;
  return (
    <section>
      {soon && (
        <Notice tone={overdue ? "bad" : "warn"}>
          <p>{t(overdue ? "confirm.overdue" : "confirm.due", { date: dueAt })}</p>
          <p><Button kind="quiet" busy={change.busy} onClick={() => change.run(async (host, key) =>
            (await host.graph(ConfirmDetails, { input: { key } })).confirmDetails as ChangeAnswer<Settings>)}>{t("confirm.action")}</Button></p>
        </Notice>
      )}
      <ChangeFeedback change={change} onLatest={onSaved} onKeep={onSaved} />
    </section>
  );
}

const toValues = ({ profile }: Settings): Values => ({ legalName: profile.legalName, tradingName: profile.tradingName, supportEmail: profile.supportEmail,
  ...Object.fromEntries(profile.address.map(({ field, value }) => [field, value])) });

function Editor({ settings, onSaved }: { settings: Settings; onSaved: (settings: Settings) => void }) {
  const { t } = useI18n<keyof typeof en>();
  const host = useHost();
  const { address, taxId } = rulesFor(settings.merchant.country);
  const [changesTaxId, setChangesTaxId] = useState(false);
  const [version, setVersion] = useState(settings.profile.version);
  const rules: FieldRule[] = [...NAMES, ...address, ...(changesTaxId ? [taxId] : [])];
  const form = useForm<Problems[string]>({ initial: toValues(settings), check: (values) => checkFields(rules, values), secret: [taxId.id],
    draft: host.draft("profile"), validateOnBlur: useVariant(EXPERIMENT) === "on-blur" });

  drill("typing", form.values.tradingName === "crash");

  const show = (next: Settings) => { setVersion(next.profile.version); setChangesTaxId(false); form.reset(toValues(next)); onSaved(next); };
  const change = useChange<Settings>({ onSaved: (next) => { show(next); host.goal("profile-saved"); }, onRejected: form.reject });

  function submit() {
    if (change.busy) return;
    change.clear();
    const values = form.submit();
    if (!values) return;
    const { legalName = "", tradingName = "", supportEmail = "" } = values;
    const input = { version, legalName, tradingName, supportEmail, address: address.map(({ id }) => ({ field: id, value: values[id] ?? "" })),
      taxId: changesTaxId ? (values[taxId.id] ?? "") : null };
    change.run(async (h, key) => (await h.graph(SaveProfile, { input: { key, ...input } })).updateProfile as ChangeAnswer<Settings>);
  }
  const exposed = () => host.expose(EXPERIMENT);
  return (
    <>
    <form className="k-form" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <RuleErrors rules={rules} form={form} />
      <h2>{t("names.title")}</h2>
      {NAMES.map((rule) => <RuleField key={rule.id} rule={rule} form={form} onBlur={exposed} />)}
      <h2>{t("address.title")}</h2>
      {address.map((rule) => <RuleField key={rule.id} rule={rule} form={form} onBlur={exposed} />)}
      <h2>{t("tax.title")}</h2>
      {changesTaxId ? <RuleField rule={taxId} form={form} onBlur={exposed} /> : <p>{t("tax.current", { ending: settings.profile.taxIdEnding })}</p>}
      <div><Button kind="quiet" onClick={() => { form.set(taxId.id, ""); setChangesTaxId(!changesTaxId); }}>{t(changesTaxId ? "tax.keep" : "tax.change")}</Button></div>
      <div className="k-actions"><Button type="submit" busy={change.busy}>{t(change.busy ? "saving" : "save")}</Button></div>
    </form>
    <ChangeFeedback change={change} onLatest={show} onKeep={(latest) => setVersion(latest.profile.version)} />
    </>
  );
}

function ReadOnly({ settings }: { settings: Settings }) {
  const { t } = useI18n<keyof typeof en>();
  const { address, taxId } = rulesFor(settings.merchant.country);
  const values = toValues(settings);
  return (
    <section>
      <dl>
        {[...NAMES, ...address].filter((rule) => values[rule.id]).map((rule) => <div key={rule.id}><dt>{t(rule.label as "field.city")}</dt><dd>{values[rule.id]}</dd></div>)}
        <div><dt>{t(taxId.label as "field.city")}</dt><dd>{t("tax.current", { ending: settings.profile.taxIdEnding })}</dd></div>
      </dl>
    </section>
  );
}
