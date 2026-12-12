import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter, type StarterDeck } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('historyrows', fs.readFileSync('src/content/historyrows.txt', 'utf8'));

describe('updating an installed paragraph-evidence deck', () => {
  it('replaces the evidence on existing cards and Quick Learn terms, keeping every card and set', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    // an earlier version: same fronts, shorter backs
    const v1: StarterDeck = { ...deck, notes: deck.notes.map((n) => ({ ...n, back: n.back.split('<br>')[0] })) };
    await autoInstallStarter([v1]);
    const notes = () => all('note').filter((n) => n.guid?.startsWith('starter:historyrows:'));
    const sets = () => all('set').filter((s) => s.id.startsWith('starter-set:historyrows:'));
    const noteIds = notes().map((n) => n.id).sort();
    const setIds = sets().map((s) => s.id).sort();

    await autoInstallStarter([deck]);
    expect(notes().map((n) => n.id).sort()).toEqual(noteIds);
    expect(sets().map((s) => s.id).sort()).toEqual(setIds);
    const backs = new Set(deck.notes.map((n) => n.back));
    expect(notes().every((n) => backs.has(n.fields.Back))).toBe(true);
    const defs = new Set(buildSets(deck).flatMap((s) => s.terms.map((t) => t.definition)));
    expect(sets().every((s) => s.terms.every((t) => defs.has(t.definition)))).toBe(true);
    expect(await autoInstallStarter([deck])).toBe(0);
  });

  it('shows book and film titles in italics, with no stray asterisks', () => {
    const text = deck.notes.map((n) => n.front + n.back).join('\n');
    expect(text).not.toContain('*');
    expect(text).toContain('<i>Canon of Medicine</i>');
    expect(text).toContain('<i>The Fabric of the Human Body</i>');
    expect((text.match(/<i>/g) || []).length).toBe(19);
    expect(text).toContain('<b><i>Regnans in Excelsis</i></b>');
    expect(text).not.toMatch(/<i>[^<]*<\/b>/);
  });

  it('leaves multiplication in other decks alone', () => {
    const cs = parseStarter('cs82', fs.readFileSync('src/content/cs82.txt', 'utf8'));
    expect(cs.notes.some((n) => n.back.includes('Price * VATRate'))).toBe(true);
  });
});
