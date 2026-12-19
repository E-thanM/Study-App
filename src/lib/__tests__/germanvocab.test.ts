import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('germanvocab', fs.readFileSync('src/content/germanvocab.txt', 'utf8'));

describe('German necessary vocab', () => {
  it('has one section per Wörter double page, Kapitel 1 to 8', () => {
    expect(deck.name).toBe('German::German necessary vocab');
    expect(deck.topics).toHaveLength(8);
    deck.topics.forEach((t, i) => expect(t).toMatch(new RegExp(`^Kapitel ${i + 1}: .+ \\(pages \\d+–\\d+\\)$`)));
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    expect(deck.notes.every((n) => n.back.length > 0 && !n.sub)).toBe(true);
    for (const t of deck.topics) expect(deck.notes.filter((n) => n.topic === t).length, t).toBeGreaterThan(90);
  });

  it('marks Higher-only words in bold', () => {
    expect(deck.notes.find((n) => n.back === 'refugee')?.front).toBe('der <b>Flüchtling</b>');
  });

  it('goes into Flashcards (one subdeck per chapter) and Quick Learn (one set per chapter)', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    expect(await autoInstallStarter([deck])).toBeGreaterThan(1000);
    const decks = all('deck').map((d) => d.name);
    for (const t of deck.topics) expect(decks).toContain(t);
    expect(decks).toContain('German necessary vocab');
    expect(all('note').filter((n) => n.guid?.startsWith('starter:germanvocab:'))).toHaveLength(deck.notes.length);
    expect(buildSets(deck).map((s) => s.title)).toEqual(deck.topics);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:germanvocab:'))).toHaveLength(8);
    expect(await autoInstallStarter([deck])).toBe(0);
  });
});
