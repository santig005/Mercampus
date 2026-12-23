import { describe, expect, it } from 'vitest';

import { contactWindows } from '@/lib/contact-windows';

const iso = windows =>
  Object.fromEntries(Object.entries(windows).map(([name, date]) => [name, date.toISOString()]));

// Midnight in Bogotá is 05:00 UTC. 2026-12-21 is a Monday.
describe('contactWindows (T-144)', () => {
  it('starts the week on Monday, at midnight in Bogotá', () => {
    expect(iso(contactWindows(new Date('2026-12-23T15:30:00Z')))).toEqual({
      thisWeek: '2026-12-21T05:00:00.000Z',
      lastWeek: '2026-12-14T05:00:00.000Z',
      last30Days: '2026-11-24T05:00:00.000Z',
    });
  });

  it('is still Sunday, and last week, at 23:59 in Bogotá when it is Monday in UTC', () => {
    expect(contactWindows(new Date('2026-12-21T04:59:59Z')).thisWeek.toISOString()).toBe(
      '2026-12-14T05:00:00.000Z'
    );
    expect(contactWindows(new Date('2026-12-21T05:00:00Z')).thisWeek.toISOString()).toBe(
      '2026-12-21T05:00:00.000Z'
    );
  });

  it('counts today as one of the 30 days', () => {
    const { last30Days } = contactWindows(new Date('2026-12-30T06:00:00Z'));
    expect(last30Days.toISOString()).toBe('2026-12-01T05:00:00.000Z');
  });
});
