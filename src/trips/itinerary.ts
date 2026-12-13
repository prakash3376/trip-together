export type ActivityDraft = {
  title: string;
  date: string;
  time: string;
  location: string;
  notes: string;
};

export type Activity = ActivityDraft & { id: string; version: number };

export type Itinerary = {
  trip: { name: string; startDate: string; endDate: string; timeZone: string };
  activities: Activity[];
};

const dayMilliseconds = 86400000;
export const daysPerPage = 7;

function calendarTimestamp(date: string) {
  return Date.parse(`${date}T00:00:00.000Z`);
}

export function tripDayCount(start: string, end: string) {
  return (calendarTimestamp(end) - calendarTimestamp(start)) / dayMilliseconds + 1;
}

export function itineraryPage({ trip, activities }: Itinerary, page: number) {
  const offset = page * daysPerPage;
  const start = calendarTimestamp(trip.startDate);
  const length = Math.min(daysPerPage, tripDayCount(trip.startDate, trip.endDate) - offset);
  const days = Array.from({ length }, (_, index) => ({
    date: new Date(start + (offset + index) * dayMilliseconds).toISOString().slice(0, 10),
    activities: [] as Activity[],
  }));

  const byDate = new Map(days.map((day) => [day.date, day.activities]));
  for (const activity of activities) byDate.get(activity.date)?.push(activity);
  return days;
}

export function tripLocalClock(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone, calendar: 'gregory', numberingSystem: 'latn',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${values.year.padStart(4, '0')}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}:${values.second}.${String(now.getUTCMilliseconds()).padStart(3, '0')}`,
  };
}

export function todaySchedule({ trip, activities }: Itinerary, now: Date) {
  const clock = tripLocalClock(now, trip.timeZone);
  if (clock.date < trip.startDate) return { status: 'before' as const, date: clock.date };
  if (clock.date > trip.endDate) return { status: 'after' as const, date: clock.date };

  const entries = activities.filter((activity) => activity.date === clock.date);
  const nextId = entries.find((activity) => `${activity.time}:00.000` >= clock.time)?.id;
  return { status: 'during' as const, date: clock.date, entries, nextId };
}

export function directionsUrl(location: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(location)}`;
}
