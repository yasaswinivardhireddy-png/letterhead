/** Publishes built micro-frontends: node scripts/publish.ts profile@1.1.0 … Versions that are already there are skipped. */
const { CONTROL_URL, CONTROL_TOKEN } = process.env;
const known = (await (await fetch(`${CONTROL_URL}/v1/releases`)).json()) as { app: string; version: string }[];
for (const release of process.argv.slice(2)) {
  const [app, version] = release.split("@");
  if (known.some((k) => k.app === app && k.version === version)) { console.log(`${release} is already published`); continue; }
  const answer = await fetch(`${CONTROL_URL}/v1/releases`, { method: "POST", headers: { authorization: `Bearer ${CONTROL_TOKEN}` }, body: JSON.stringify({ app, version }) });
  if (!answer.ok) throw new Error(`${release}: HTTP ${answer.status} ${await answer.text()}`);
  console.log(`${release} is ${((await answer.json()) as { status: string }).status}`);
}
export {};
