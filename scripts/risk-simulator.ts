/** Stand-in for the risk team's service. Can be told to be slow, to fail, or to want a closer look at everything. */
import { createServer } from "node:http";

let behaviour = { delayMs: 20, down: false, review: false };
createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  if (request.url === "/healthz") return void response.end("ok");
  if (request.method === "PUT" && request.url === "/behaviour") { behaviour = { delayMs: 20, down: false, review: false, ...JSON.parse(body) }; return void response.end(); }
  await new Promise((resolve) => setTimeout(resolve, behaviour.delayMs));
  if (behaviour.down) { response.statusCode = 500; return void response.end(); }
  const { fields } = JSON.parse(body) as { fields: string[] };
  response.setHeader("content-type", "application/json").end(JSON.stringify({ decision: behaviour.review || fields.includes("legalName") ? "review" : "allow" }));
}).listen(Number(process.env.PORT ?? 4103));
