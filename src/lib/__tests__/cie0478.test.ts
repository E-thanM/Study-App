import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { deckPath } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, buildSets, parseStarter } from '../starter';
import { all, clearAll, put } from '../store';

const deck = parseStarter('cie0478', fs.readFileSync('src/content/cie0478.txt', 'utf8'));
const NAME = 'Computer Science::Cambridge IGCSE 0478';
const plain = deck.notes.map((n) => `${n.front} ${n.back}`).join('\n').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

describe('Cambridge IGCSE Computer Science 0478 deck', () => {
  it('covers all ten syllabus topics, plus the fixes section, with unique cards', () => {
    expect(deck.name).toBe(NAME);
    expect(deck.topics.map((t) => t.split(' ')[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Knowledge']);
    const fronts = deck.notes.map((n) => n.front);
    expect(new Set(fronts).size).toBe(fronts.length);
    expect(deck.notes.length).toBeGreaterThan(250);
    for (const n of deck.notes) expect(n.back.length, n.front).toBeGreaterThan(0);
  });

  it('includes the key syllabus content', () => {
    for (const term of [
      'two\'s complement', 'overflow', 'logical left shift', 'Unicode', 'sample rate', 'colour depth', 'KiB', 'run-length encoding',
      'header', 'trailer', 'packet switching', 'half-duplex', 'USB', 'parity', 'checksum', 'echo check', 'check digit', 'ARQ', 'asymmetric',
      'Von Neumann', 'MAR', 'MDR', 'CIR', 'Program Counter', 'address bus', 'cache', 'embedded', 'QR code', 'capacitive', 'DLP', 'laser printer', 'accelerometer',
      'virtual memory', 'cloud storage', 'MAC address', 'IPv6', 'router', 'interrupt', 'firmware', 'compiler', 'interpreter', 'IDE', 'prettyprint',
      'DNS', 'session cookie', 'blockchain', 'DDoS', 'pharming', 'proxy server', 'SSL', 'actuator', 'robot', 'expert system', 'machine learning',
      'decomposition', 'structure diagram', 'linear search', 'bubble sort', 'boundary', 'trace table', 'double entry', 'SUBSTRING', 'MOD', 'PROCEDURE', 'FUNCTION',
      'ARRAY[1:3, 1:4]', 'OPENFILE', 'primary key', 'ORDER BY', 'COUNT', 'NAND', 'XOR',
    ]) expect(plain.toLowerCase(), term).toContain(term.toLowerCase());
  });

  it('is added to Flashcards and Quick Learn under Computer Science', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    await autoInstallStarter([deck]);
    expect(all('deck').map((d) => deckPath(d))).toContain(NAME);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:cie0478:'))).toHaveLength(deck.notes.length);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:cie0478:'))).toHaveLength(buildSets(deck).length);
  });
});
