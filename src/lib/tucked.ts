/**
 * Display-only grouping: inside some subject folders, everything except the decks/sets the
 * student uses most is tucked into one subfolder, to keep the list tidy. Nothing is moved in
 * the data, so progress, scheduling and starter-deck updates are unaffected.
 */
export const TUCKED: Record<string, { keep: string[]; into: string }> = {
  History: { keep: ['Paragraph evidence (tables)', 'Improvement essay plans'], into: 'More history' },
};

/** Folder path parts as shown, e.g. ["History", "Paper 1…"] → ["History", "More history", "Paper 1…"]. */
export function tuckParts(parts: string[]): string[] {
  const t = TUCKED[parts[0]];
  if (!t || t.keep.includes(parts[1])) return parts;
  return [parts[0], t.into, ...parts.slice(1)];
}

/** For a top-level deck: which children stay visible and which go in the tucked folder. */
export function splitTucked<T extends { name: string }>(parentName: string, kids: T[]): { shown: T[]; tucked: T[]; into: string } | null {
  const t = TUCKED[parentName];
  if (!t) return null;
  const tucked = kids.filter((k) => !t.keep.includes(k.name));
  if (!tucked.length) return null;
  return { shown: kids.filter((k) => t.keep.includes(k.name)), tucked, into: t.into };
}
