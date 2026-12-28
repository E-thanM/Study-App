import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deckPath } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('omampack', fs.readFileSync('src/content/omampack.txt', 'utf8'));
const NAME = 'English Literature::Of Mice and Men – memory paragraphs';

describe('Of Mice and Men memory paragraphs deck', () => {
  it('has 12 core and 8 hooks-only paragraphs plus 31 essay-builder rows, all unique', () => {
    expect(deck.name).toBe(NAME);
    expect(deck.topics).toEqual(['Core paragraphs – learn fully', 'Hooks-only paragraphs – learn the hooks', 'Essay builder – which five paragraphs?']);
    expect(deck.notes.filter((n) => n.topic.startsWith('Core'))).toHaveLength(12);
    expect(deck.notes.filter((n) => n.topic.startsWith('Hooks'))).toHaveLength(8);
    expect(deck.notes.filter((n) => n.topic.startsWith('Essay'))).toHaveLength(31);
    expect(new Set(deck.notes.map((n) => n.front)).size).toBe(deck.notes.length);
  });
  it('shows the hooks line, then the paragraph with its E sentence in italics', () => {
    for (const n of deck.notes.filter((x) => !x.topic.startsWith('Essay'))) {
      expect(n.back, n.front).toContain('<b>Hooks:</b>');
      expect(n.back, n.front).toMatch(/<i>[^<]{20,}<\/i>/);
    }
  });
  it('is added to Flashcards and Quick Learn under English Literature', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    await autoInstallStarter([deck]);
    expect(all('deck').map((d) => deckPath(d)).some((p) => p.startsWith(NAME))).toBe(true);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:omampack:'))).toHaveLength(deck.notes.length);
  });
  it('lists the hooks-only paragraphs in order of importance', () => {
    expect(deck.notes.filter((n) => n.topic.startsWith('Hooks')).map((n) => n.front.split(' ')[0])).toEqual(['P19', 'P14', 'P7', 'P15', 'P21', 'P20', 'P16', 'P18']);
  });
  it('moves already installed cards and terms into the new order, keeping progress', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    const isHook = (t: string) => t.startsWith('Hooks');
    const num = (f: string) => Number(/^P(\d+)/.exec(f)![1]);
    const hooks = deck.notes.filter((n) => isHook(n.topic)).sort((a, b) => num(a.front) - num(b.front));
    let k = 0;
    const old = { ...deck, notes: deck.notes.map((n) => (isHook(n.topic) ? hooks[k++] : n)) };
    await autoInstallStarter([old]);
    const front = (noteId: string) => all('note').find((n) => n.id === noteId)!.fields.Front;
    const order = () => all('card').filter((c) => c.noteId.startsWith('n-starter:omampack:')).sort((a, b) => a.position - b.position).map((c) => front(c.noteId));
    expect(order()).toEqual(old.notes.map((n) => n.front));
    const p19 = all('card').find((c) => front(c.noteId).startsWith('P19 '))!;
    put({ ...p19, reps: 3 });
    await autoInstallStarter([deck]);
    expect(order()).toEqual(deck.notes.map((n) => n.front));
    expect(all('card').find((c) => c.id === p19.id)!.reps).toBe(3);
    const set = all('set').find((s) => s.terms.some((t) => t.term.startsWith('P19 ')))!;
    expect(set.terms.map((t) => t.term.split(' ')[0])).toEqual(['P19', 'P14', 'P7', 'P15', 'P21', 'P20', 'P16', 'P18']);
    // the student's own repositioning afterwards is kept
    const first = all('card').find((c) => c.id === p19.id)!;
    put({ ...first, position: 9999 });
    await autoInstallStarter([deck]);
    expect(all('card').find((c) => c.id === p19.id)!.position).toBe(9999);
  });
});
