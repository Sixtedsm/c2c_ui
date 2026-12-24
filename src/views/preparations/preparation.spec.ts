// @vitest-environment node
import { describe, expect, it } from 'vitest';

import {
  cleanPreparation,
  dayFigures,
  dayFromTrack,
  emptyPreparation,
  isPast,
  localDay,
  outingFromPreparation,
  type OutingPreparationContent,
} from './preparation';

const line = (count: number) => Array.from({ length: count }, (_, i) => [6 + i / 100_000, 45, 1000 + i / 10, 1e9 + i]);

const content = (changes: Partial<OutingPreparationContent> = {}): OutingPreparationContent => ({
  ...emptyPreparation('Croix de Belledonne'),
  ...changes,
});

describe('a day made from a track', () => {
  it('keeps its line and its elevations, not when it was recorded', () => {
    const day = dayFromTrack({ name: 'gps', geometry: { type: 'LineString', coordinates: line(3) } }, 1);
    expect(day.lines).toEqual([
      [
        [6, 45, 1000],
        [6.00001, 45, 1000.1],
        [6.00002, 45, 1000.2],
      ],
    ]);
    expect(day.color).toBe('#911eb4');
  });

  it('leaves out the elevation of a track that has none', () => {
    const coordinates = [
      [6, 45, 0, 0],
      [6.1, 45, 0, 0],
    ];
    const day = dayFromTrack({ name: '', geometry: { type: 'LineString', coordinates } }, 0);
    expect(day.lines[0][0]).toEqual([6, 45]);
    expect(dayFigures(day)).toMatchObject({ up: 0, down: 0 });
  });

  it('keeps fewer points of a long recording, its ends included', () => {
    const coordinates = [line(20_000), line(20_001)];
    const { lines } = dayFromTrack({ name: '', geometry: { type: 'MultiLineString', coordinates } }, 0);
    expect(lines).toHaveLength(2);
    expect(lines.flat().length).toBeLessThan(4010);
    expect(lines[1].at(-1)![0]).toBeCloseTo(6.2, 5);
  });
});

describe('the content sent to the API', () => {
  it('has no row left empty, nor the text of an empty field', () => {
    const cleaned = cleanPreparation(
      content({
        title: ' Week-end ',
        date_end: '2027-06-13',
        checks: [
          { text: ' ', done: false, who: '' },
          { text: 'Snow', done: true, who: '' },
        ],
        participants: [{ name: '', status: 'comes' }],
        days: [
          {
            title: 'Day 1',
            color: null,
            lines: [],
            // as the inputs give them, once emptied
            steps: [
              { time: '' as never, name: 'Hut', elevation: '' as never },
              { time: null, name: '', elevation: null },
            ],
          },
        ],
      })
    );
    expect(cleaned.title).toBe('Week-end');
    // an end without a start
    expect(cleaned.date_end).toBeNull();
    expect(cleaned.checks).toEqual([{ text: 'Snow', done: true, who: '' }]);
    expect(cleaned.participants).toEqual([]);
    expect(cleaned.days[0].steps).toEqual([{ time: null, name: 'Hut', elevation: null }]);
  });

  it('has the timetable in the order of its times', () => {
    const step = (time: string | null, name: string) => ({ time, name, elevation: null });
    const names = (steps: ReturnType<typeof step>[]) =>
      cleanPreparation(content({ days: [{ title: '', color: null, lines: [], steps }] })).days[0].steps.map(
        ({ name }) => name
      );
    expect(names([step('10:00', 'lake'), step('07:30', 'car park')])).toEqual(['car park', 'lake']);
    // a place without a time: where the user put it
    expect(names([step('10:00', 'lake'), step(null, 'col'), step('07:30', 'x')])).toEqual(['lake', 'col', 'x']);
  });

  it('ends on its first day when the end is before it', () => {
    expect(cleanPreparation(content({ date_start: '2027-06-12', date_end: '2027-06-01' })).date_end).toBe('2027-06-12');
  });
});

describe('the outing made from a preparation', () => {
  const day = (from: number) => ({
    title: '',
    color: null,
    lines: [
      [
        [from, 45, 1000],
        [from + 0.1, 45, 1200],
      ],
    ],
    steps: [],
  });
  const full = content({
    date_start: '2020-06-12',
    activities: ['hiking'],
    topos: [
      { document_id: 1, type: 'r', title: 'a' },
      { document_id: 2, type: 'w', title: 'b' },
      { document_id: 3, type: 'r', title: 'c' },
    ],
    participants: [
      { name: 'Camille', status: 'organizes' },
      { name: 'Alex', status: 'maybe' },
      { name: 'Lou', status: 'comes' },
    ],
    notes: 'private',
    days: [day(6), day(7)],
  });

  it('takes the title, the dates, the activities, the routes and the tracks, nothing private', () => {
    const { query, track } = outingFromPreparation(full);
    expect(query).toEqual({
      title: 'Croix de Belledonne',
      date_start: '2020-06-12',
      date_end: '2020-06-12',
      act: 'hiking',
      r: '1,3',
    });
    expect(JSON.parse(track!).coordinates).toHaveLength(2);
  });

  it('names the participants who come only when asked', () => {
    expect(outingFromPreparation(full, { participants: true }).query.participants).toBe('Camille, Lou');
  });

  it('takes only the tracks chosen, or none', () => {
    const { track } = outingFromPreparation(full, { days: [full.days[1]] });
    expect(JSON.parse(track!).coordinates.flat(Infinity)).toContain(7);
    expect(outingFromPreparation(full, { days: [] }).track).toBeNull();
  });

  it('has no date before the outing is done: the site takes no outing of the future', () => {
    const { query } = outingFromPreparation({ ...full, date_start: '2999-01-01' });
    expect(query).not.toHaveProperty('date_start');
  });

  it('is in the past from its last day', () => {
    const dates = content({ date_start: '2027-06-12', date_end: '2027-06-13' });
    expect(isPast(dates, '2027-06-12')).toBe(false);
    expect(isPast(dates, '2027-06-13')).toBe(true);
    expect(localDay(new Date(2027, 5, 3, 23, 59))).toBe('2027-06-03');
  });
});
