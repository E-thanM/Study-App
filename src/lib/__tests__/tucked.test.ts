import { describe, expect, it } from 'vitest';
import { splitTucked, tuckParts } from '../tucked';

describe('tucking History decks and sets into "More history"', () => {
  it('keeps Paragraph evidence and Improvement essay plans at the top of History and tucks everything else', () => {
    expect(tuckParts(['History', 'Paragraph evidence (tables)', 'Medicine c1250–present'])).toEqual(['History', 'Paragraph evidence (tables)', 'Medicine c1250–present']);
    expect(tuckParts(['History', 'Improvement essay plans'])).toEqual(['History', 'Improvement essay plans']);
    expect(tuckParts(['History', 'Essay evidence (12 & 16 markers)'])).toEqual(['History', 'More history', 'Essay evidence (12 & 16 markers)']);
    expect(tuckParts(['History'])).toEqual(['History', 'More history']);
    expect(tuckParts(['Biology', 'Cells'])).toEqual(['Biology', 'Cells']);
  });

  it('splits the long-term History deck the same way, and leaves other subjects alone', () => {
    const kids = [{ name: 'Essay evidence (12 & 16 markers)' }, { name: 'Paragraph evidence (tables)' }, { name: 'Paper 1 Medicine in Britain c1250–present' }];
    const s = splitTucked('History', kids)!;
    expect(s.shown.map((k) => k.name)).toEqual(['Paragraph evidence (tables)']);
    expect(s.tucked).toHaveLength(2);
    expect(s.into).toBe('More history');
    expect(splitTucked('Biology', kids)).toBeNull();
    expect(splitTucked('History', [{ name: 'Paragraph evidence (tables)' }])).toBeNull();
  });
});
