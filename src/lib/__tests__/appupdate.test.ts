import { describe, expect, it } from 'vitest';
import { canReload } from '../appupdate';

describe('switching to a new version', () => {
  it('reloads on list pages that were just opened', () => {
    for (const p of ['/', '/cards', '/quick', '/tools', '/calendar', '/timetable']) expect(canReload(p, false, false)).toBe(true);
  });
  it('never reloads during study, typing or an open dialog', () => {
    for (const p of ['/cards/review/x', '/quick/x/test', '/quick/x/match', '/tools/blurt', '/tools/mark', '/cards/add', '/settings']) expect(canReload(p, false, false)).toBe(false);
    expect(canReload('/cards', true, false)).toBe(false);
    expect(canReload('/cards', false, true)).toBe(false);
  });
});
