import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deckPath } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, installSets, installStarter, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('historyfixes', fs.readFileSync('src/content/historyfixes.txt', 'utf8'));

describe('Improvement essay plans', () => {
  it('is short, with unique fronts, and installs into History and Quick Learn', async () => {
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    for (const t of deck.topics) expect(deck.notes.filter((n) => n.topic === t).length, t).toBeLessThanOrEqual(5);
    expect(buildSets(deck).map((s) => s.title)).toEqual(deck.topics);
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    await autoInstallStarter([deck]);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:historyfixes:'))).toHaveLength(deck.notes.length);
    expect(all('deck').map((d) => d.name)).toContain('Improvement essay plans');
    expect(await autoInstallStarter([deck])).toBe(0);
  });
  it('renames an earlier install in place, keeping progress', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    const old = { ...deck, name: 'History::Essay mistakes to fix', notes: deck.notes.slice(0, 7).map((n) => ({ ...n, deckPath: n.deckPath.replace('Improvement essay plans', 'Essay mistakes to fix') })) };
    installStarter(old);
    installSets(old);
    const card = all('card')[0];
    put({ ...card, reps: 3 });
    await autoInstallStarter([deck]);
    expect(all('card').find((c) => c.id === card.id)!.reps).toBe(3);
    expect(all('card')).toHaveLength(deck.notes.length);
    expect(all('deck').map(deckPath).filter((x) => x.includes('Essay mistakes'))).toEqual([]);
    expect(all('card').every((c) => deckPath(all('deck').find((d) => d.id === c.deckId)).startsWith('History::Improvement essay plans::'))).toBe(true);
    expect(new Set(all('set').map((s) => s.folder))).toEqual(new Set(['History::Improvement essay plans']));
    expect(await autoInstallStarter([deck])).toBe(0);
  });
});
