import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('elizatop50', fs.readFileSync('src/content/elizatop50.txt', 'utf8'));

describe('Elizabethan top 50', () => {
  it('is 50 pieces of evidence plus 4 judgements in one set', () => {
    expect(deck.notes.filter((n) => !n.front.startsWith('Judgement'))).toHaveLength(50);
    expect(deck.notes).toHaveLength(54);
    expect(new Set(deck.notes.map((n) => n.front)).size).toBe(54);
    const sets = buildSets(deck);
    expect(sets).toHaveLength(1);
    expect(sets[0].terms).toHaveLength(54);
  });

  it('is added to Quick Learn under History automatically', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    expect(await autoInstallStarter([deck])).toBe(54);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:elizatop50:')).map((s) => [s.folder, s.title])).toEqual([['History', 'Elizabethan top 50']]);
  });
});

describe('Elizabethan top 50 explanations', () => {
  it('explains the impact under every card, and updates an installed set in place', async () => {
    for (const n of deck.notes) expect(n.back, n.front).toMatch(/<b>(Impact|Explain):<\/b>/);
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    const v1 = { ...deck, notes: deck.notes.map((n) => ({ ...n, back: n.back.split('<br>')[0] })) };
    await autoInstallStarter([v1]);
    const before = all('set').find((s) => s.id.startsWith('starter-set:elizatop50:'))!;
    await autoInstallStarter([deck]);
    const after = all('set').find((s) => s.id.startsWith('starter-set:elizatop50:'))!;
    expect(after.id).toBe(before.id);
    expect(after.terms.filter((t) => !/Impact:|Explain:/.test(t.definition)).map((t) => t.term)).toEqual([]);
  });
});
