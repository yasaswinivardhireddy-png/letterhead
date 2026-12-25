import { type Server, createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test } from "vitest";
import { Operations } from "../src/server.ts";

let register: Server;
let url: string;
let requests = 0;
let published: Record<string, string> = {};

beforeEach(async () => {
  [requests, published] = [0, {}];
  register = createServer((_, response) => {
    requests++;
    setTimeout(() => response.end(JSON.stringify(published)), 100);
  });
  await new Promise<void>((resolve) => register.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${(register.address() as AddressInfo).port}/`;
});
afterEach(() => void register.close());

test("everyone who opens a new release at the same moment gets its operations", async () => {
  published = { fresh: "query Fresh { me }" };
  const operations = new Operations({}, url);
  const found = await Promise.all(Array.from({ length: 50 }, () => operations.find("fresh")));
  expect(new Set(found)).toEqual(new Set(["query Fresh { me }"]));
  expect(requests).toBe(1);
});

test("a release that is published right after a refresh is found too", async () => {
  const operations = new Operations({}, url);
  expect(await operations.find("fresh")).toBeNull();
  published = { fresh: "query Fresh { me }" };
  expect(await operations.find("fresh")).toBe("query Fresh { me }");
});

test("made-up ids cannot flood the register", async () => {
  const operations = new Operations({ own: "query Own { me }" }, url);
  const until = Date.now() + 1500;
  let asked = 0;
  await Promise.all(Array.from({ length: 20 }, async () => {
    while (Date.now() < until) { expect(await operations.find(`made up ${asked++}`)).toBeNull(); }
  }));
  expect(requests).toBeLessThanOrEqual(3);
  expect(await operations.find("own")).toBe("query Own { me }");
});

test("without the register, known operations keep working", async () => {
  register.close();
  const operations = new Operations({ own: "query Own { me }" }, url);
  expect(await operations.find("own")).toBe("query Own { me }");
  expect(await operations.find("fresh")).toBeNull();
});
