import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deckPath } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, installStarter, parseStarter } from '../starter';
import { all, clearAll, get, put } from '../store';

const text = fs.readFileSync('src/content/germanvocab.txt', 'utf8');
const deck = parseStarter('germanvocab', text);

const fresh = async () => {
  await clearAll();
  put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
};

describe('German necessary vocab', () => {
  it('has one section per Wörter double page, Kapitel 1 to 8, each split into its 6 lessons', () => {
    expect(deck.name).toBe('German::German necessary vocab');
    expect(deck.topics).toHaveLength(8);
    deck.topics.forEach((t, i) => expect(t).toMatch(new RegExp(`^Kapitel ${i + 1}: .+ \\(pages \\d+–\\d+\\)$`)));
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    expect(deck.notes.every((n) => n.back.length > 0 && n.sub)).toBe(true);
    for (const t of deck.topics) {
      const subs = [...new Set(deck.notes.filter((n) => n.topic === t).map((n) => n.sub))];
      expect(subs, t).toHaveLength(6);
      subs.forEach((s, i) => expect(s).toMatch(new RegExp(`^${i + 1} .+ \\(pages \\d+–\\d+\\)$`)));
      expect(subs.join(' ')).not.toContain(' – ');
    }
    expect(deck.notes.find((n) => n.front === 'Man muss ...')?.sub).toBe('4 Sind Schulregeln wirklich nötig? (pages 12–13)');
    expect(deck.notes.find((n) => n.front === 'das Zwischenjahr')?.sub).toBe('5 Ein Zwischenjahr? Warum nicht? (pages 188–189)');
  });

  it('marks Higher-only words in bold', () => {
    expect(deck.notes.find((n) => n.back === 'refugee')?.front).toBe('der <b>Flüchtling</b>');
  });

  it('goes into Flashcards (Kapitel → lesson subdecks) and Quick Learn (a set per Kapitel and per lesson)', async () => {
    await fresh();
    expect(await autoInstallStarter([deck])).toBeGreaterThan(1000);
    const decks = all('deck').map((d) => d.name);
    for (const t of deck.topics) expect(decks).toContain(t);
    expect(decks).toContain('1 Meine Schule, deine Schule (pages 6–7)');
    expect(all('note').filter((n) => n.guid?.startsWith('starter:germanvocab:'))).toHaveLength(deck.notes.length);
    const sets = buildSets(deck);
    expect(sets.filter((s) => deck.topics.includes(s.title))).toHaveLength(8);
    expect(sets).toHaveLength(8 + 48);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:germanvocab:'))).toHaveLength(56);
    expect(await autoInstallStarter([deck])).toBe(0);
  });

  it('moves cards installed before the lessons existed into their lesson, keeping progress', async () => {
    await fresh();
    // the old version: no lessons
    const flat = parseStarter('germanvocab', text.split('\n').filter((l) => !l.startsWith('## ')).join('\n'));
    installStarter(flat);
    const id = all('note').find((n) => n.fields.Front === 'Man muss ...')!.id;
    const card = all('card').find((c) => c.noteId === id)!;
    put({ ...card, reps: 3 });
    await autoInstallStarter([deck]);
    const note = get('note', id)!;
    expect(deckPath(get('deck', note.deckId))).toBe('German::German necessary vocab::Kapitel 1: Schule (pages 28–29)::4 Sind Schulregeln wirklich nötig? (pages 12–13)');
    const moved = get('card', card.id)!;
    expect(moved.deckId).toBe(note.deckId);
    expect(moved.reps).toBe(3);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:germanvocab:'))).toHaveLength(deck.notes.length);
    // nothing left in the Kapitel folders themselves
    const kapitel = all('deck').filter((d) => deck.topics.includes(d.name)).map((d) => d.id);
    expect(all('card').filter((c) => kapitel.includes(c.deckId))).toHaveLength(0);
  });
});
