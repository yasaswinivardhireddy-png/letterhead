/**
 * The agreement between the shell and every micro-frontend. Both sides are released independently, so changes here
 * have to be additive. Anything else needs a new CONTRACT number, and the shell then supports both for a while.
 */
import type { Locale, Messages } from "@letterhead/i18n";

export const CONTRACT = 1;

export interface Operation<Variables = never, Result = unknown> {
  name: string;
  kind: "query" | "mutation";
  /** SHA-256 of the operation's text. */
  id: string;
  types?: (variables: Variables) => Result;
}

/** Everything a micro-frontend gets to render. Must survive JSON, because the server sends it to the browser. */
export interface RemoteProps<Data = unknown> {
  locale: Locale;
  messages: Messages;
  data: Data;
  /** Variant of each running experiment for this user. */
  experiments: Record<string, string>;
}

/** What the shell offers in the browser. */
export interface Host {
  graph: <V, R>(operation: Operation<V, R>, variables: V) => Promise<R>;
  verifyCode: (code: string) => Promise<"ok" | "wrong" | "locked">;
  /** The user has now seen something that depends on this experiment. */
  expose: (experiment: string) => void;
  goal: (name: string) => void;
  /** Unsaved input of a form. Lives in the shell, so it survives if this release crashes and another one takes over. */
  draft: (form: string) => Record<string, string>;
}

/**
 * Thrown by `graph`. The reference is the trace id of the request. Shell and micro-frontends each have their own copy of
 * this class, so `instanceof` does not work across that border. Use `referenceOf`.
 */
export class RequestFailed extends Error {
  readonly reference: string;
  constructor(message: string, reference: string) { super(message); this.reference = reference; }
}

export const referenceOf = (error: unknown): string => (error as { reference?: string } | null)?.reference ?? "";

export interface ClientModule {
  contract: number;
  /** `onCrash` is called at most once, after which the shell removes this release and starts another one. */
  mount: (element: Element, props: RemoteProps, host: Host, options: { hydrate: boolean; onCrash: (error: unknown) => void }) => () => void;
}

export interface ServerModule {
  contract: number;
  load: (graph: Host["graph"]) => Promise<unknown>;
  messages: (locale: Locale) => Messages;
  render: (props: RemoteProps) => string;
}
