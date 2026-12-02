import Booking from '../models/Booking.js'

// Statuses: pending (waiting for the owner), confirmed, cancelled, completed.
// Nothing runs on a timer: before bookings are read or created we move the stale ones along.
//   confirmed bookings whose end time has passed  -> completed
//   pending bookings whose start time has passed   -> cancelled (the owner never answered)
// Throttled so a busy page does not run two updates on every request.
let lastRun = 0

export async function refreshBookingStatuses({ force = false } = {}) {
  const now = Date.now()
  if (!force && now - lastRun < 10_000) return
  lastRun = now
  const at = new Date(now)
  await Booking.updateMany({ status: 'confirmed', endTime: { $lte: at } }, { $set: { status: 'completed' } })
  await Booking.updateMany({ status: 'pending', startTime: { $lte: at } }, { $set: { status: 'cancelled', cancelledBy: 'system' } })
}

// Statuses that hold a parking spot. A pending request blocks the slot so nobody else can book it meanwhile.
export const ACTIVE_STATUSES = ['pending', 'confirmed']
