/**
 * Files of the micro-frontends, from the same origin as the page. In production a CDN sits in front of this.
 * A published file never changes, so each server keeps it in memory and does not need the register again.
 */
interface File { body: ArrayBuffer; type: string }
const files = new Map<string, Promise<File | null>>();
const MAX_FILES = 200;

async function download(path: string): Promise<File | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(`${process.env.CONTROL_URL}/files/${path}`, { signal: AbortSignal.timeout(4000) });
      if (answer.ok) return { body: await answer.arrayBuffer(), type: answer.headers.get("content-type") ?? "" };
      if (answer.status === 404) return null;
      throw new Error(`HTTP ${answer.status}`);
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}

export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }): Promise<Response> {
  const { path } = await params;
  // The server parts stay on the server.
  if (path.length !== 3 || !/\.(js|css)$/.test(path[2]!)) return new Response(null, { status: 404 });
  const name = path.map(encodeURIComponent).join("/");
  let loading = files.get(name);
  if (!loading) {
    loading = download(name);
    files.set(name, loading);
    // Only what exists is worth remembering.
    loading.then((file) => { if (!file) files.delete(name); }, () => files.delete(name));
    if (files.size > MAX_FILES) files.delete(files.keys().next().value!);
  }
  const file = await loading.catch(() => undefined);
  if (!file) return new Response(null, { status: file === null ? 404 : 502 });
  return new Response(file.body, { headers: { "content-type": file.type, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
}
