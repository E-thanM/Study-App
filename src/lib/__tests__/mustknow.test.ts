import fs from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { childDecks, deckPath } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const KEY = '0 Must know (key stuff)';
const NORMAL = '0 Must know (normal)';
const decks = ['biology', 'chemistry', 'physics'].map((k) => parseStarter(k, fs.readFileSync(`src/content/${k}.txt`, 'utf8')));

describe('Must know (exact facts for the three sciences)', () => {
  beforeEach(async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
  });

  it('has a short key section, a normal one, and unique questions', () => {
    for (const d of decks) {
      const fronts = d.notes.map((n) => n.front);
      expect(fronts.filter((f, i) => fronts.indexOf(f) !== i)).toEqual([]);
      expect(d.notes.filter((n) => n.topic === KEY)).toHaveLength(d.name === 'Chemistry' ? 8 : 10);
      const normal = d.notes.filter((n) => n.topic === NORMAL).length;
      expect(normal).toBeGreaterThan(20);
      expect(normal).toBeLessThan(35);
      // the two sections never share a Quick Learn set with anything else
      for (const s of buildSets(d).filter((x) => x.title.includes('Must know'))) expect(s.title).not.toContain(' + ');
    }
  });

  it('is added by itself to all three sciences, first in each folder, and only once', async () => {
    expect(await autoInstallStarter(decks)).toBeGreaterThan(0);
    for (const name of ['Biology', 'Chemistry', 'Physics']) {
      const top = all('deck').find((d) => deckPath(d) === name)!;
      expect(childDecks(top.id).slice(0, 2).map((d) => d.name)).toEqual([KEY, NORMAL]);
      expect(all('set').some((s) => s.folder === name && s.title.startsWith(KEY))).toBe(true);
    }
    expect(await autoInstallStarter(decks)).toBe(0);
  });

  it('adds the chemistry paper mistakes in a folder named after the paper', async () => {
    await autoInstallStarter(decks);
    const paper = all('deck').find((d) => deckPath(d) === 'Chemistry::Knowledge fixes::June 2023 Paper 1')!;
    expect(all('note').filter((n) => n.deckId === paper.id || all('card').some((c) => c.noteId === n.id && c.deckId === paper.id))).toHaveLength(18);
    expect(all('set').some((s) => s.title === 'Knowledge fixes – June 2023 Paper 1' && s.folder === 'Chemistry')).toBe(true);
    expect(all('set').find((s) => s.title === 'Knowledge fixes – June 2023 Paper 1 – linked facts')!.terms).toHaveLength(14);
  });

  it('adds the biology paper mistakes and the two topics to learn from scratch', async () => {
    await autoInstallStarter(decks);
    const terms = (title: string) => all('set').find((s) => s.folder === 'Biology' && s.title === title)?.terms.length;
    expect(terms('Knowledge fixes – June 2022 Paper 2')).toBe(15);
    expect(terms('0 Must learn: nitrogen and carbon cycles – Nitrogen cycle')).toBe(10);
    expect(terms('0 Must learn: nitrogen and carbon cycles – Carbon cycle')).toBe(6);
    expect(terms('0 Must learn: fermenters')).toBe(8);
  });

  it('takes installed cards that are not in the mock out of these sections only', async () => {
    const chem = decks[1];
    const gone = parseStarter('chemistry', fs.readFileSync('src/content/retired/chemistry.txt', 'utf8')).notes;
    const mine = gone.filter((n) => [KEY, NORMAL, 'Knowledge fixes'].includes(n.topic));
    const other = gone.filter((n) => !mine.includes(n)).slice(0, 5);
    expect(mine).toHaveLength(17);
    const fronts = () => all('note').map((n) => Object.values(n.fields)[0]);
    // before: the old sections, and some cards from the rest of the deck
    await autoInstallStarter([{ ...chem, notes: [...chem.notes, ...mine, ...other.map((n) => ({ ...n, topic: KEY }))], retired: undefined }]);
    for (const n of [...mine, ...other]) expect(fronts()).toContain(n.front);
    const kept = all('card').filter((c) => !mine.some((m) => Object.values(all('note').find((n) => n.id === c.noteId)!.fields)[0] === m.front)).map((c) => c.id);
    await autoInstallStarter([{ ...chem, retired: gone }]);
    for (const n of mine) expect(fronts()).not.toContain(n.front);
    for (const n of other) expect(fronts()).toContain(n.front);
    const now = new Set(all('card').map((c) => c.id));
    expect(kept.every((id) => now.has(id))).toBe(true);
    const terms = all('set').flatMap((s) => s.terms.map((t) => t.term));
    for (const n of mine) expect(terms).not.toContain(n.front);
  });
});
