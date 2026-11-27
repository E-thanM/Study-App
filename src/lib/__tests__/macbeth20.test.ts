import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deckPath } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('macbeth20', fs.readFileSync('src/content/macbeth20.txt', 'utf8'));
const NAME = 'English Literature::Macbeth – 20 essay quotes';
const plain = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

describe('Macbeth 20 essay quotes', () => {
  it('has 20 cards: point on the front, short quote then a short paragraph on the back', () => {
    expect(deck.notes).toHaveLength(20);
    for (const n of deck.notes) {
      const [quote, ...rest] = n.back.split('<br>');
      const words = plain(quote).replace(/[“”"]/g, '').trim().split(/\s+/).filter((w) => w !== '/' && w !== '…');
      expect(words.length, n.front).toBeLessThanOrEqual(9);
      const para = plain(rest.join(' '));
      expect(para.split(/\s+/).length, n.front).toBeGreaterThan(40);
      expect(para.split(/\s+/).length, n.front).toBeLessThan(110);
    }
    expect(buildSets(deck)).toHaveLength(1);
  });

  it('is added to Flashcards and Quick Learn under English Literature', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    expect(await autoInstallStarter([deck])).toBe(40);
    expect(all('deck').map((d) => deckPath(d))).toContain(NAME);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:macbeth20:'))).toHaveLength(1);
  });

  it('updates installed cards and Quick Learn terms when a paragraph is improved', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    const v1 = { ...deck, notes: deck.notes.map((n) => ({ ...n, back: n.back.split('<br>')[0] })) };
    await autoInstallStarter([v1]);
    await autoInstallStarter([deck]);
    const set = all('set').find((s) => s.id.startsWith('starter-set:macbeth20:'))!;
    expect(set.terms.every((t) => t.definition.length > 300)).toBe(true);
    const notes = all('note').filter((n) => n.guid?.startsWith('starter:macbeth20:'));
    expect(notes.every((n) => Object.values(n.fields).join(' ').length > 300)).toBe(true);
    expect(await autoInstallStarter([deck])).toBe(0);
  });
});
