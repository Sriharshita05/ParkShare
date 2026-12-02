// Opening hours, capacity and conflict checks. Everything is pure (no database), so it is easy to test.
// India has no daylight saving, so all wall-clock times are IST (UTC+05:30).
import { DAY_MS, MINUTE_MS, dayOfWeek, minutesOfDay, startOfDay } from './istTime.js'

export const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number)
  return h * 60 + m
}

const label = (hhmm) => {
  const total = toMinutes(hhmm)
  const h = Math.floor(total / 60) % 24
  const m = String(total % 60).padStart(2, '0')
  return `${h % 12 || 12}:${m} ${h >= 12 && total !== 1440 ? 'PM' : 'AM'}`
}

function daysLabel(days) {
  const sorted = [...new Set(days)].sort((a, b) => a - b)
  if (sorted.length === 7) return ''
  // Mon-Fri style range when the days are consecutive.
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1)
  if (consecutive && sorted.length > 2) return `${DAY_NAMES[sorted[0]]}–${DAY_NAMES[sorted[sorted.length - 1]]}`
  return sorted.map((d) => DAY_NAMES[d]).join(', ')
}

// The text shown on cards, e.g. "8:00 AM – 7:00 PM · Mon–Fri" or "24 hours".
export function windowText({ allDay, openTime, closeTime, days }) {
  const base = allDay || !openTime || !closeTime ? '24 hours' : `${label(openTime)} – ${label(closeTime)}`
  const d = daysLabel(days?.length ? days : ALL_DAYS)
  return d ? `${base} · ${d}` : base
}

// Is a space open for the whole of [startMs, endMs)? Spaces saved before opening hours existed
// have no openTime and count as open all day, every day.
export function isOpenFor(space, startMs, endMs) {
  const days = space.days?.length ? space.days : ALL_DAYS
  const allDay = space.allDay === true || !space.openTime || !space.closeTime
  const open = allDay ? 0 : toMinutes(space.openTime)
  const close = allDay ? 1440 : toMinutes(space.closeTime)

  // Walk every IST calendar day the booking touches.
  for (let dayStart = startOfDay(startMs); dayStart < endMs; dayStart += DAY_MS) {
    if (!days.includes(dayOfWeek(dayStart))) return false
    const from = Math.max(startMs, dayStart)
    const to = Math.min(endMs, dayStart + DAY_MS)
    const fromMin = minutesOfDay(from)
    const toMin = to === dayStart + DAY_MS ? 1440 : minutesOfDay(to)
    if (fromMin < open || toMin > close) return false
  }
  return true
}

// The highest number of bookings overlapping at any one moment inside [startMs, endMs).
// `bookings` need { startTime, endTime } (Dates or timestamps). A sweep line over the start/end events.
export function peakOverlap(bookings, startMs, endMs) {
  const events = []
  for (const b of bookings) {
    const s = Math.max(+new Date(b.startTime), startMs)
    const e = Math.min(+new Date(b.endTime), endMs)
    if (e <= s) continue
    events.push([s, 1], [e, -1])
  }
  // At the same instant, process ends before starts so back-to-back bookings do not clash.
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let current = 0
  let peak = 0
  for (const [, delta] of events) {
    current += delta
    if (current > peak) peak = current
  }
  return peak
}

// How many bookings use each half hour of one day, for the slot picker. Returns 48 numbers.
export function halfHourOccupancy(bookings, dayStartMs) {
  const slots = Array.from({ length: 48 }, () => 0)
  const slotMs = 30 * MINUTE_MS
  for (const b of bookings) {
    const s = +new Date(b.startTime)
    const e = +new Date(b.endTime)
    for (let i = 0; i < 48; i++) {
      const from = dayStartMs + i * slotMs
      if (s < from + slotMs && e > from) slots[i]++
    }
  }
  return slots
}
