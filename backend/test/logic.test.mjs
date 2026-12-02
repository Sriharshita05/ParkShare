// Pure logic: opening hours, overlap counting, distances. Needs no database.
import test from 'node:test'
import assert from 'node:assert/strict'
import { isOpenFor, peakOverlap, halfHourOccupancy, windowText } from '../src/utils/availability.js'
import { distanceMetres, boundingBox } from '../src/utils/geo.js'
import { istMidnight, minutesOfDay, dayOfWeek } from '../src/utils/istTime.js'

const HOUR = 3600_000
const day = istMidnight('2026-12-07') // a Monday, midnight IST

test('istMidnight understands dates and rejects impossible ones', () => {
  assert.equal(new Date(day).toISOString(), '2026-12-06T18:30:00.000Z')
  assert.equal(istMidnight('2026-02-31'), null)
  assert.equal(istMidnight('tomorrow'), null)
  assert.equal(dayOfWeek(day), 1)
  assert.equal(minutesOfDay(day + 9.5 * HOUR), 570)
})

test('windowText builds the label shown on cards', () => {
  assert.equal(windowText({ allDay: true }), '24 hours')
  assert.equal(windowText({ allDay: false, openTime: '08:00', closeTime: '19:00' }), '8:00 AM – 7:00 PM')
  assert.equal(windowText({ allDay: false, openTime: '09:00', closeTime: '18:30', days: [1, 2, 3, 4, 5] }), '9:00 AM – 6:30 PM · Mon–Fri')
  assert.equal(windowText({ allDay: false, openTime: '06:00', closeTime: '24:00' }), '6:00 AM – 12:00 AM')
})

test('isOpenFor respects hours and weekdays', () => {
  const shop = { allDay: false, openTime: '08:00', closeTime: '19:00', days: [1, 2, 3, 4, 5] }
  assert.equal(isOpenFor(shop, day + 8 * HOUR, day + 10 * HOUR), true)
  assert.equal(isOpenFor(shop, day + 17 * HOUR, day + 19 * HOUR), true) // ends exactly at closing
  assert.equal(isOpenFor(shop, day + 18 * HOUR, day + 20 * HOUR), false) // runs past closing
  assert.equal(isOpenFor(shop, day + 7 * HOUR, day + 9 * HOUR), false) // starts before opening
  const sunday = day + 6 * 24 * HOUR
  assert.equal(isOpenFor(shop, sunday + 10 * HOUR, sunday + 11 * HOUR), false)
  const always = { allDay: true }
  assert.equal(isOpenFor(always, day + 22 * HOUR, day + 46 * HOUR), true) // 24h booking across midnight
  assert.equal(isOpenFor({}, day, day + HOUR), true) // old listing without hours
})

test('a windowed space cannot take an overnight booking', () => {
  const shop = { allDay: false, openTime: '08:00', closeTime: '19:00' }
  assert.equal(isOpenFor(shop, day + 18 * HOUR, day + 26 * HOUR), false)
})

test('peakOverlap counts the busiest moment, not the number of bookings', () => {
  const b = (s, e) => ({ startTime: day + s * HOUR, endTime: day + e * HOUR })
  // Three bookings, but never more than two at once.
  const list = [b(9, 11), b(10, 12), b(12, 14)]
  assert.equal(peakOverlap(list, day + 9 * HOUR, day + 14 * HOUR), 2)
  assert.equal(peakOverlap(list, day + 12 * HOUR, day + 14 * HOUR), 1)
  // Back-to-back bookings do not clash.
  assert.equal(peakOverlap([b(9, 10), b(10, 11)], day + 9 * HOUR, day + 11 * HOUR), 1)
  assert.equal(peakOverlap([], day, day + HOUR), 0)
})

test('halfHourOccupancy fills the right slots', () => {
  const slots = halfHourOccupancy([{ startTime: day + 9 * HOUR, endTime: day + 10.5 * HOUR }], day)
  assert.equal(slots.length, 48)
  assert.deepEqual(slots.slice(17, 22), [0, 1, 1, 1, 0])
})

test('distanceMetres is close to known distances', () => {
  // Sector 17 plaza to Sector 22 in Chandigarh is roughly 1.4 km as the crow flies.
  const d = distanceMetres(30.7398, 76.7827, 30.7333, 76.7685)
  assert.ok(d > 1300 && d < 1700, `got ${d}`)
  assert.equal(distanceMetres(10, 10, 10, 10), 0)
  const box = boundingBox(30.74, 76.78, 5)
  assert.ok(box.minLat < 30.74 && box.maxLat > 30.74 && box.minLng < 76.78 && box.maxLng > 76.78)
})
