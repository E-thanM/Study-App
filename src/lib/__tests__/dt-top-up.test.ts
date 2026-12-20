import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('dt', fs.readFileSync('src/content/dt.txt', 'utf8'));

describe('OCR DT deck', () => {
  it('is for OCR J310 and has the grade 9 top-up', () => {
    expect(deck.board).toContain('OCR');
    expect(deck.topics).toContain('18 Grade 9 top-up');
    const top = deck.notes.filter((n) => n.topic === '18 Grade 9 top-up');
    expect(top.length).toBeGreaterThanOrEqual(25);
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
  });

  it('is added to Flashcards automatically, once', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    expect(await autoInstallStarter([deck])).toBeGreaterThan(900);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:dt:'))).toHaveLength(deck.notes.length);
    expect(await autoInstallStarter([deck])).toBe(0);
  });

  it('keeps only one designer (James Dyson)', () => {
    const d = deck.notes.filter((n) => n.sub === 'Designers and companies');
    expect(d.map((n) => n.front)).toEqual(['What is James Dyson known for?']);
    expect(deck.notes.some((n) => /Zaha Hadid|Dieter Rams known|Kartell known/.test(n.front))).toBe(false);
  });

  it('removes retired designer cards from an existing install', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    const full = parseStarter('dt', fs.readFileSync('src/content/dt.txt', 'utf8') + '\n' + fs.readFileSync('src/content/retired/dt.txt', 'utf8'));
    await autoInstallStarter([full]);
    const withRetired = { ...deck, retired: parseStarter('dt', fs.readFileSync('src/content/retired/dt.txt', 'utf8')).notes };
    await autoInstallStarter([withRetired]);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:dt:'))).toHaveLength(deck.notes.length);
  });
});
