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
      expect(d.notes.filter((n) => n.topic === KEY)).toHaveLength(10);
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
});
