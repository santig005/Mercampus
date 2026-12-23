// T-218: the table for "is this store open?". The unit test runs the rule on it
// and the integration test runs the Mongo filter and the public routes, so they
// cannot drift apart without one of them failing.
//
// `store` holds only the fields named: a seller from before T-83 and T-218 has
// neither. `listed` is whether its products belong to "Disponibles ahora".

// Wednesday 2024-01-03 in Bogotá (UTC-5), which ends at 05:00 UTC on the 4th.
const WED_10AM = new Date('2024-01-03T15:00:00.000Z');
const WED_LAST_SECOND = new Date('2024-01-04T04:59:59.000Z'); // already Thursday in UTC
const WED_END = new Date('2024-01-04T05:00:00.000Z');
const HOUR = 60 * 60 * 1000;

const slot = (day, startTime, endTime) => ({ day, startTime, endTime });
const WED_MORNING = slot(3, '08:00', '16:00');
const WED_AFTERNOON = slot(3, '14:00', '18:00');
const THU = slot(4, '08:00', '12:00');
const FRI = slot(5, '10:00', '18:00');

const closed = (day, startTime) => ({ state: 'closed', nextOpening: { day, startTime } });
const closedToday = nextOpening => ({ state: 'closed', closedToday: true, nextOpening });

export const STORE_HOURS_CASES = [
  {
    name: 'open, with neither field',
    now: WED_10AM,
    schedules: [WED_MORNING],
    store: {},
    status: { state: 'available' },
    listed: true,
  },
  {
    name: 'outside its timetable, with neither field',
    now: WED_10AM,
    schedules: [WED_AFTERNOON, THU],
    store: {},
    status: closed(3, '14:00'),
    listed: false,
  },
  {
    name: 'both fields null',
    now: WED_10AM,
    schedules: [WED_MORNING],
    store: { availabilityOverrideUntil: null, closedUntil: null },
    status: { state: 'available' },
    listed: true,
  },
  {
    name: 'extraordinary opening',
    now: WED_10AM,
    schedules: [THU],
    store: { availabilityOverrideUntil: new Date(WED_10AM.getTime() + HOUR) },
    status: { state: 'available' },
    listed: true,
  },
  {
    name: 'closed today, with a later slot today',
    now: WED_10AM,
    schedules: [WED_AFTERNOON, THU],
    store: { closedUntil: WED_END },
    status: closedToday({ day: 4, startTime: '08:00' }),
    listed: false,
  },
  {
    name: 'closed today, and tomorrow has no slot',
    now: WED_10AM,
    schedules: [WED_MORNING, FRI],
    store: { closedUntil: WED_END },
    status: closedToday({ day: 5, startTime: '10:00' }),
    listed: false,
  },
  {
    name: 'closed today, and only this weekday has slots: next week',
    now: WED_10AM,
    schedules: [WED_AFTERNOON],
    store: { closedUntil: WED_END },
    status: closedToday({ day: 3, startTime: '14:00' }),
    listed: false,
  },
  {
    name: 'closed today, and tomorrow opens at midnight',
    now: WED_10AM,
    schedules: [WED_MORNING, slot(4, '00:00', '12:00')],
    store: { closedUntil: WED_END },
    status: closedToday({ day: 4, startTime: '00:00' }),
    listed: false,
  },
  {
    name: 'both fields running: closed',
    now: WED_10AM,
    schedules: [WED_MORNING, THU],
    store: {
      availabilityOverrideUntil: new Date(WED_10AM.getTime() + HOUR),
      closedUntil: WED_END,
    },
    status: closedToday({ day: 4, startTime: '08:00' }),
    listed: false,
  },
  {
    name: 'closed today, one second before midnight in Bogotá',
    now: WED_LAST_SECOND,
    schedules: [slot(3, '08:00', '23:59'), slot(4, '00:00', '12:00')],
    store: { closedUntil: WED_END },
    status: closedToday({ day: 4, startTime: '00:00' }),
    listed: false,
  },
  {
    name: 'closed yesterday, at midnight in Bogotá: open again by itself',
    now: WED_END,
    schedules: [slot(4, '00:00', '12:00')],
    store: { closedUntil: WED_END },
    status: { state: 'available' },
    listed: true,
  },
  {
    name: 'no timetable',
    now: WED_10AM,
    schedules: [],
    store: {},
    status: { state: 'no-schedule' },
    listed: true,
  },
  {
    name: 'no timetable, closed today',
    now: WED_10AM,
    schedules: [],
    store: { closedUntil: WED_END },
    status: closedToday(null),
    listed: false,
  },
];
