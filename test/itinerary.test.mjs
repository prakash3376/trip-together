import assert from 'node:assert/strict';
import { test } from 'node:test';

import { directionsUrl, itineraryPage, todaySchedule, tripDayCount, tripLocalClock } from '../src/trips/itinerary.ts';

function activity(id, date, time) {
  return { id, date, time, title: id, location: 'Panjim', notes: '', version: 0 };
}

const itinerary = {
  trip: { name: 'Goa', startDate: '2028-02-28', endDate: '2028-03-06', timeZone: 'Asia/Kolkata' },
  activities: [activity('Breakfast', '2028-02-29', '09:00'), activity('Walk', '2028-02-29', '10:30')],
};

test('itinerary pages include leap day, empty dates, and the final day', () => {
  assert.equal(tripDayCount(itinerary.trip.startDate, itinerary.trip.endDate), 8);
  const firstPage = itineraryPage(itinerary, 0);
  assert.deepEqual(firstPage.map((day) => day.date), [
    '2028-02-28', '2028-02-29', '2028-03-01', '2028-03-02', '2028-03-03', '2028-03-04', '2028-03-05',
  ]);
  assert.deepEqual(firstPage[0].activities, []);
  assert.deepEqual(firstPage[1].activities, itinerary.activities);
  assert.deepEqual(itineraryPage(itinerary, 1), [{ date: '2028-03-06', activities: [] }]);
});

test('Today follows the trip time zone at local midnight and finds the next activity', () => {
  const scheduleAt = (iso) => todaySchedule(itinerary, new Date(iso));
  assert.equal(scheduleAt('2028-02-27T18:29:00Z').status, 'before');
  assert.deepEqual(scheduleAt('2028-02-27T18:30:00Z'), {
    status: 'during', date: '2028-02-28', entries: [], nextId: undefined,
  });
  assert.deepEqual(tripLocalClock(new Date('2028-02-28T18:30:00Z'), 'Asia/Kolkata'), { date: '2028-02-29', time: '00:00:00.000' });
  assert.deepEqual(tripLocalClock(new Date('2028-02-28T18:30:00Z'), 'America/New_York'), { date: '2028-02-28', time: '13:30:00.000' });
  const morning = scheduleAt('2028-02-29T03:30:00Z');
  assert.deepEqual(morning.entries, itinerary.activities);
  assert.equal(morning.nextId, 'Breakfast');
  assert.equal(scheduleAt('2028-02-29T03:30:00.001Z').nextId, 'Walk');
  assert.equal(scheduleAt('2028-02-29T05:01:00Z').nextId, undefined);
  assert.equal(scheduleAt('2028-03-06T18:29:00Z').status, 'during');
  assert.equal(scheduleAt('2028-03-06T18:30:00Z').status, 'after');
});

test('directions encodes the activity location as a single Maps parameter', () => {
  const url = new URL(directionsUrl('Fort & Lighthouse, Goa'));
  assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/dir/');
  assert.equal(url.searchParams.get('api'), '1');
  assert.equal(url.searchParams.get('destination'), 'Fort & Lighthouse, Goa');
});
