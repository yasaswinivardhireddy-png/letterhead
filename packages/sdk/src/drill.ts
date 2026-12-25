declare const __BREAK__: string;

/**
 * Lets tests and drills build a release that is broken in a certain way (LETTERHEAD_BREAK=load|render|typing).
 * In a normal build the condition is always false and the bundler removes the code.
 */
export function drill(mode: "load" | "render" | "typing", when = true): void {
  if (__BREAK__ === mode && when) throw new Error(`broken on purpose: ${mode}`);
}
