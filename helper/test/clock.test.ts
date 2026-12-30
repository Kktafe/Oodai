import { describe, expect, it } from 'vitest';
import type { DayState } from '../../shared/api';
import { dueAt, nextRing, REPEAT, zonedDay, zonedMoment } from '../../shared/clock';

const Z = 'Asia/Kolkata', MON = '2026-12-28', at = (t: string, d = MON, z = Z) => zonedMoment(d, t, z);
const S = (p: Partial<DayState> = {}): DayState => ({ times: { on: true, morning: '08:10', evening: '17:40', zone: Z }, until: 0, planned: '', closed: '', ...p });
describe('time zones', () => {
  it('follows the phone, half hours and clock changes included', () => {
    expect(new Date(at('08:10')).toISOString()).toBe('2026-12-28T02:40:00.000Z'); expect(zonedDay(Date.parse('2026-12-28T20:00:00Z'), Z)).toBe('2026-12-29');
    expect(new Date(at('08:10', '2027-03-28', 'Europe/London')).toISOString()).toBe('2027-03-28T07:10:00.000Z'); expect(new Date(at('08:10', '2027-03-27', 'Europe/London')).toISOString()).toBe('2027-03-27T08:10:00.000Z');
  });
});
describe('ringing', () => {
  it('waits for the morning, then the evening, then the next day', () => {
    expect(nextRing(S(), at('07:00'))).toBe(at('08:10')); expect(nextRing(S({ planned: MON }), at('09:00'))).toBe(at('17:40'));
    expect(nextRing(S({ planned: MON, closed: MON }), at('18:00'))).toBe(at('08:10', '2026-12-29'));
    expect(nextRing(S({ planned: MON }), at('23:30'))).toBe(at('08:10', '2026-12-29'));
  });
  it('rings on weekends too', () => { expect(nextRing(S({ planned: '2027-01-01', closed: '2027-01-01' }), at('20:00', '2027-01-01'))).toBe(at('08:10', '2027-01-02')); });
  it('obeys snooze, a chosen time and tomorrow', () => {
    expect(nextRing(S({ until: at('08:30') }), at('08:10'))).toBe(at('08:30')); expect(nextRing(S({ until: at('11:30') }), at('08:10'))).toBe(at('11:30'));
    expect(nextRing(S({ until: at('08:10', '2026-12-29') }), at('08:10'))).toBe(at('08:10', '2026-12-29'));
  });
  it('repeats an ignored alert, but one kind never delays the other', () => {
    expect(nextRing(S(), at('08:10'), { day: MON, moment: 'morning', at: at('08:10') })).toBe(at('08:10') + REPEAT);
    expect(nextRing(S(), at('17:35'), { day: MON, moment: 'morning', at: at('17:35') })).toBe(at('17:40'));
  });
  it('is silent when switched off or done', () => { expect(nextRing(S({ times: { ...S().times, on: false } }), at('07:00'))).toBeNull(); expect(dueAt(S({ planned: MON }), at('09:00'))).toBeNull(); expect(dueAt(S(), at('23:05'))).toBeNull(); });
});
