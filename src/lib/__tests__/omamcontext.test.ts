import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { buildSets, parseStarter } from '../starter';
import { clearAll, put } from '../store';

const deck = parseStarter('omamcontext', fs.readFileSync('src/content/omamcontext.txt', 'utf8'));

describe('OMAM essay context deck', () => {
  it('has 19 unique AO4 context cards across both essays', () => {
    expect(deck.name).toBe('English Lit::OMAM essay context');
    expect(deck.topics).toEqual(['Loneliness essay', 'Women essay']);
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    expect(deck.notes.length).toBe(19);
    for (const n of deck.notes) {
      expect(n.back, n.front).toMatch(/<b>/);
      expect(n.type).toBe('basic');
    }
  });

  it('installs into Flashcards and Quick Learn', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    expect(buildSets(deck).length).toBeGreaterThan(0);
  });
});
