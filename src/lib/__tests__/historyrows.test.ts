import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('historyrows', fs.readFileSync('src/content/historyrows.txt', 'utf8'));

describe('History paragraph evidence (tables) deck', () => {
  it('has one card per paragraph point, all unique, across four papers', () => {
    expect(deck.name).toBe('History::Paragraph evidence (tables)');
    expect(deck.topics).toEqual(['Medicine c1250–present', 'The British sector of the Western Front 1914–18', 'Elizabethan England 1558–88', 'Weimar and Nazi Germany 1918–39']);
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    expect(deck.notes.length).toBeGreaterThanOrEqual(150);
    for (const n of deck.notes) { expect(n.back, n.front).toMatch(/<b>/); expect(n.type).toBe('basic'); }
  });
  it('installs into Flashcards and Quick Learn', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    expect(buildSets(deck).length).toBeGreaterThan(20);
    await autoInstallStarter([deck]);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:historyrows:'))).toHaveLength(deck.notes.length);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:historyrows:'))).toHaveLength(buildSets(deck).length);
  });
});
