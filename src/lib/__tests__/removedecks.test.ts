import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildNote, deckPath, ensureDeckPath } from '../collection';
import { BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS } from '../seed';
import { autoInstallStarter, installSets, installStarter, parseStarter, type StarterDeck } from '../starter';
import { all, clearAll, put } from '../store';

const cie = parseStarter('cie0478', fs.readFileSync('src/content/cie0478.txt', 'utf8'));
const edexcel: StarterDeck = parseStarter('computerscience', [
  '@deck Computer Science',
  '# 2 Programming',
  '## 2.2 Constructs and Python syntax',
  ...Array.from({ length: 8 }, (_, i) => `Python question ${i} :: answer ${i}`),
].join('\n'));

describe('removing the Edexcel Computer Science deck', () => {
  it('deletes its cards, sets and empty folders, and keeps Cambridge and the student\'s own cards', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    installStarter(edexcel);
    installSets(edexcel);
    // a card the student added themselves inside one of the Edexcel folders
    const own = ensureDeckPath('Computer Science::2 Programming::2.2 Constructs and Python syntax');
    const basic = all('notetype').find((t) => t.name === 'Basic')!;
    const built = buildNote({ noteTypeId: basic.id, deckId: own, fields: { Front: 'My own card', Back: 'kept' } })!;
    put([built.note, ...built.cards]);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:computerscience:'))).toHaveLength(8);

    await autoInstallStarter([cie]);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:computerscience:'))).toHaveLength(0);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:computerscience:'))).toHaveLength(0);
    expect(all('note').some((n) => n.fields.Front === 'My own card')).toBe(true);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:cie0478:'))).toHaveLength(cie.notes.length);
    const paths = all('deck').map((d) => deckPath(d));
    expect(paths).toContain('Computer Science::Cambridge IGCSE 0478');
    expect(paths).toContain('Computer Science::2 Programming::2.2 Constructs and Python syntax');
    expect(await autoInstallStarter([cie])).toBe(0);
  });

  it('removes the undone OMAM essay context deck and its English Lit folder', async () => {
    await clearAll();
    put([...BUILTIN_NOTETYPES, DEFAULT_PRESET, DEFAULT_SETTINGS], { keepUpdatedAt: true });
    const ctx = parseStarter('omamcontext', ['@deck English Lit::OMAM essay context', '# Loneliness essay', ...Array.from({ length: 6 }, (_, i) => `Point ${i} :: context ${i}`)].join('\n'));
    installStarter(ctx);
    installSets(ctx);
    await autoInstallStarter([cie]);
    expect(all('note').filter((n) => n.guid?.startsWith('starter:omamcontext:'))).toHaveLength(0);
    expect(all('set').filter((s) => s.id.startsWith('starter-set:omamcontext:'))).toHaveLength(0);
    expect(all('deck').some((d) => d.name === 'English Lit')).toBe(false);
  });
});
