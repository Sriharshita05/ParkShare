export const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`

export const distance = (m) => (m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`)

export const pad = (n) => String(n).padStart(2, '0')

export const clock = (totalSeconds) => {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

export const PLATFORM_FEE_RATE = 0.1

// ---- Times --------------------------------------------------------------------------------------
// Parking spaces are in India, and the server works in Indian Standard Time (UTC+5:30) whatever the
// visitor's device clock says. These helpers do the same so a "10:00 AM" slot means the same everywhere.
const IST_OFFSET_MS = 5.5 * 3600_000

// 'YYYY-MM-DD' for today (plus `addDays`) in IST.
export const istDate = (addDays = 0) => new Date(Date.now() + IST_OFFSET_MS + addDays * 86_400_000).toISOString().slice(0, 10)

// The instant (ms) of 'HH:MM' on 'YYYY-MM-DD' in IST.
export const istInstant = (date, time) => Date.parse(`${date}T${time === '24:00' ? '23:59' : time}:00+05:30`) + (time === '24:00' ? 60_000 : 0)

// '14:30' -> '2:30 PM', '24:00' -> '12:00 AM'
export const time12 = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number)
  const hour = h % 24
  return `${hour % 12 || 12}:${pad(m)} ${hour < 12 ? 'AM' : 'PM'}`
}

// 0 = Sunday ... 6 = Saturday for a 'YYYY-MM-DD' date
export const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay()
