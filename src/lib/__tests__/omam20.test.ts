import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deckPath } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('omam20', fs.readFileSync('src/content/omam20.txt', 'utf8'));
const NAME = 'English Literature::Of Mice and Men – 20 essay quotes';
const plain = (s: string) => s.replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');

describe('Of Mice and Men 20 essay quotes', () => {
  const main = deck.notes.filter((n) => n.topic === 'Of Mice and Men – 20 essay quotes');
  it('has 20 idea-led paragraphs with a short quote first, plus booster quotes', () => {
    expect(main).toHaveLength(20);
    for (const n of main) {
      const [quote, ...rest] = n.back.split('<br>');
      expect(plain(quote).replace(/["“”]/g, '').trim().split(/\s+/).length, n.front).toBeLessThanOrEqual(9);
      const para = plain(rest.join(' '));
      expect(para.startsWith(' Idea:') || para.trim().startsWith('Idea:'), n.front).toBe(true);
      expect(para.split(/\s+/).length, n.front).toBeGreaterThan(80);
      expect(para.split(/\s+/).length, n.front).toBeLessThan(160);
    }
    expect(deck.notes.length - main.length).toBeGreaterThanOrEqual(6);
    expect(new Set(deck.notes.map((n) => n.front)).size).toBe(deck.notes.length);
  });

  it('gives context in every paragraph (AO4 is assessed for this text)', () => {
    const CONTEXT = /Depression|1930s|1933|1935|1937|Steinbeck|American Dream|Burns|Salinas|Jim Crow|lynching|bindle|eugenics|civil code|capitalist|Hollywood|Ricketts|Claire Luce|Soledad|working-class/;
    for (const n of main) expect(plain(n.back), n.front).toMatch(CONTEXT);
  });

  it('is added to Flashcards and Quick Learn under English Literature', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    await autoInstallStarter([deck]);
    expect(all('deck').map((d) => deckPath(d))).toContain(NAME);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:omam20:'))).toHaveLength(deck.notes.length);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:omam20:')).length).toBe(buildSets(deck).length);
    expect(await autoInstallStarter([deck])).toBe(0);
  });
});
