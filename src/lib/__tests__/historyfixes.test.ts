import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('historyfixes', fs.readFileSync('src/content/historyfixes.txt', 'utf8'));

describe('Essay mistakes to fix', () => {
  it('is short, with unique fronts, and installs into History and Quick Learn', async () => {
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    for (const t of deck.topics) expect(deck.notes.filter((n) => n.topic === t).length, t).toBeLessThanOrEqual(5);
    expect(buildSets(deck).map((s) => s.title)).toEqual(deck.topics);
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    await autoInstallStarter([deck]);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:historyfixes:'))).toHaveLength(deck.notes.length);
    expect(all('deck').map((d) => d.name)).toContain('Essay mistakes to fix');
    expect(await autoInstallStarter([deck])).toBe(0);
  });
});
