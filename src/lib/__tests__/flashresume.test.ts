import { beforeEach, describe, expect, it } from 'vitest';
import { resumePoint, resumeSession, saveFlashSession, setKnown, stillLearning } from '../../pages/quick/common';
import { clearAll, get, put } from '../store';

const terms = ['a', 'b', 'c'].map((id) => ({ id, term: id, definition: id }));
const set = () => get('set', 's1')!;
const session = (idx: number, known: string[], learning: string[]) => ({ idx, order: null, round: null, known, learning, starredOnly: false, front: 'term' as const, track: true, at: 1 });

describe('cards still being learnt after a finished Flashcards round', () => {
  beforeEach(async () => {
    await clearAll();
    put({ id: 's1', kind: 'set', title: 'S', description: '', folder: '', terms, createdAt: 1 } as never);
    setKnown('s1', 'a', true); setKnown('s1', 'b', false); setKnown('s1', 'c', false);
  });

  it('comes back as a round after leaving the end screen', () => {
    saveFlashSession('s1', session(3, ['a'], ['b', 'c']));
    expect(resumeSession(set())).toMatchObject({ idx: 0, round: ['b', 'c'], known: [], learning: [] });
    expect(resumePoint(set())).toMatchObject({ of: 2, review: true });
  });

  it('can still be listed after the set was started again', () => {
    saveFlashSession('s1', session(1, ['a'], []));
    expect(stillLearning(set())).toEqual(['b', 'c']);
    setKnown('s1', 'b', true);
    expect(stillLearning(set())).toEqual(['c']);
  });

  it('has nothing to continue once every card is known', () => {
    setKnown('s1', 'b', true); setKnown('s1', 'c', true);
    saveFlashSession('s1', session(3, ['a', 'b', 'c'], []));
    expect(resumeSession(set())).toBeNull();
  });
});
