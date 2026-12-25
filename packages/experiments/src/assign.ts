/** Deterministic assignment: the same unit always gets the same variant, on every server, without storing anything. */

/** MurmurHash3, 32 bit. */
export function hash(text: string): number {
  const bytes = new TextEncoder().encode(text);
  const mix = (k: number) => Math.imul(rotate(Math.imul(k, 0xcc9e2d51), 15), 0x1b873593);
  let h = 0;
  let i = 0;
  for (; i + 4 <= bytes.length; i += 4) {
    const k = bytes[i]! | (bytes[i + 1]! << 8) | (bytes[i + 2]! << 16) | (bytes[i + 3]! << 24);
    h = (Math.imul(rotate(h ^ mix(k), 13), 5) + 0xe6546b64) | 0;
  }
  let tail = 0;
  for (let j = bytes.length - 1; j >= i; j--) tail = (tail << 8) | bytes[j]!;
  if (i < bytes.length) h ^= mix(tail);
  h ^= bytes.length;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
const rotate = (x: number, bits: number): number => (x << bits) | (x >>> (32 - bits));

/** A number in [0, 1) for this unit. Different salts give independent numbers. */
export const position = (salt: string, unit: string): number => hash(`${salt}/${unit}`) / 2 ** 32;

export interface Experiment {
  id: string;
  /** Share of units that take part, 0 to 1. The rest sees the first variant and is not analysed. */
  share: number;
  /** The first variant is the control. */
  variants: [string, string];
}

/** Two separate draws, so raising `share` later moves nobody from one variant to the other. */
export function assign(experiment: Experiment, unit: string): { variant: string; enrolled: boolean } {
  const enrolled = position(`${experiment.id}:share`, unit) < experiment.share;
  const treated = enrolled && position(`${experiment.id}:variant`, unit) < 0.5;
  return { variant: experiment.variants[treated ? 1 : 0], enrolled };
}
