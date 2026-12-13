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
});
