import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('historydates', fs.readFileSync('src/content/historydates.txt', 'utf8'));

describe('History key dates deck', () => {
  it('has one card per date, all unique, across the four topics', () => {
    expect(deck.name).toBe('History::Key dates');
    expect(deck.topics).toEqual(['Medicine c1250–present', 'The British sector of the Western Front 1914–18', 'Elizabethan England 1558–88', 'Weimar and Nazi Germany 1918–39']);
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    expect(deck.notes.length).toBe(92);
    for (const n of deck.notes) { expect(n.back, n.front).toMatch(/<b>/); expect(n.type).toBe('basic'); }
    // every topic has its anchor dates in their own subdeck
    for (const t of deck.topics) expect(deck.notes.some((n) => n.topic === t && n.sub === '1 ★ Anchor dates')).toBe(true);
  });
  it('installs into Flashcards and Quick Learn', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    await autoInstallStarter([deck]);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:historydates:'))).toHaveLength(deck.notes.length);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:historydates:'))).toHaveLength(buildSets(deck).length);
  });
});
