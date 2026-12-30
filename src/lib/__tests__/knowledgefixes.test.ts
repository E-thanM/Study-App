import fs from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteNotes } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS, getSettings } from '../seed';
import { autoInstallStarter, installStarter, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const load = (key: string) => parseStarter(key, fs.readFileSync(`src/content/${key}.txt`, 'utf8'));
const decks = [load('biology'), load('physics')];
const TOPIC = 'Knowledge fixes';
const AUTO = [TOPIC, '0 Must know (key stuff)', '0 Must know (normal)', '0 Must learn: nitrogen and carbon cycles', '0 Must learn: fermenters'];
const want = decks.flatMap((d) => d.notes.filter((n) => AUTO.includes(n.topic))).length;
const installed = () => all('note').filter((n) => /^starter:(biology|physics):/.test(n.guid || ''));

describe('Knowledge fixes (the student\'s own exam mistakes)', () => {
  beforeEach(async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
  });

  it('has unique questions with answers in both decks', () => {
    for (const d of decks) {
      const fronts = d.notes.map((n) => n.front);
      expect(fronts.filter((f, i) => fronts.indexOf(f) !== i)).toEqual([]);
      for (const n of d.notes.filter((x) => x.topic === TOPIC)) expect(n.type === 'cloze' || n.back.length > 0).toBe(true);
    }
  });

  it('adds only that section, once, to Flashcards and Quick Learn', async () => {
    expect(await autoInstallStarter(decks)).toBeGreaterThan(0);
    expect(installed()).toHaveLength(want);
    expect(all('set').every((s) => AUTO.some((t) => s.title.startsWith(t)))).toBe(true);
    expect(all('set').filter((s) => s.title.startsWith(TOPIC)).length).toBe(7);
    expect(getSettings().starterSig?.['cards:physics']).toBeUndefined();
    expect(await autoInstallStarter(decks)).toBe(0);
  });

  it('adds nothing twice when the whole deck is already there', async () => {
    installStarter(decks[1]);
    const seen = getSettings().starterSig?.['cards:physics'];
    await autoInstallStarter(decks);
    expect(installed().filter((n) => n.guid!.startsWith('starter:physics:'))).toHaveLength(decks[1].notes.length);
    expect(getSettings().starterSig?.['cards:physics']).toBe(seen);
  });

  it('never brings back a card the student deleted, even after an update', async () => {
    await autoInstallStarter(decks);
    deleteNotes([installed()[0].id]);
    const extra = parseStarter('physics', fs.readFileSync('src/content/physics.txt', 'utf8') + '\nA new test question? :: Yes\n');
    await autoInstallStarter([decks[0], extra]);
    expect(installed()).toHaveLength(want);
  });
});
