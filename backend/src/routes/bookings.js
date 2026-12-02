import crypto from 'node:crypto'
import { Router } from 'express'
import Space from '../models/Space.js'
import Booking, { bookingToClient } from '../models/Booking.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { isObjectId, wrap } from '../utils/asyncHandler.js'
import { BOOKABLE_HOURS, priceFor } from '../utils/pricing.js'
import { ACTIVE_STATUSES, refreshBookingStatuses } from '../utils/bookingStatus.js'
import { isOpenFor, peakOverlap } from '../utils/availability.js'
import { LockBusyError, withSpaceLock } from '../utils/spaceLock.js'
import { MINUTE_MS, DAY_MS, shortName } from '../utils/istTime.js'

const router = Router()
const HOUR_MS = 60 * MINUTE_MS
const MAX_DAYS_AHEAD = 30
const CLOCK_SLACK_MS = 5 * MINUTE_MS // forgive a slow phone clock when someone books "now"

const bad = (res, detail, status = 400) => res.status(status).json({ detail })

// Short public booking id such as "BK-4F2A91". Retries on the (very rare) duplicate.
async function createWithCode(data) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await Booking.create({ ...data, code: `BK-${crypto.randomBytes(3).toString('hex').toUpperCase()}` })
    } catch (err) {
      if (err?.code !== 11000) throw err
    }
  }
  throw new Error('Could not generate a booking code.')
}

// POST /api/bookings  { spaceId, startTime (ISO date-time), hours, vehicle }
// Guests get 401 (requireAuth). The admin gets 403 (requireRole). Drivers and owners can book.
// Without startTime the booking starts now.
router.post(
  '/',
  requireAuth,
  requireRole('driver', 'owner'),
  wrap(async (req, res) => {
    const { spaceId, hours, vehicle, startTime } = req.body || {}
    const h = Number(hours)
    const now = Date.now()

    if (!BOOKABLE_HOURS.includes(h)) return bad(res, 'Please choose a valid duration.')
    if (!isObjectId(spaceId)) return bad(res, 'Space not found.', 404)

    const startMs = startTime === undefined || startTime === null || startTime === '' ? now : +new Date(startTime)
    if (!Number.isFinite(startMs)) return bad(res, 'Please choose a valid start time.')
    if (startMs < now - CLOCK_SLACK_MS) return bad(res, 'That start time has already passed. Please choose a later time.')
    if (startMs > now + MAX_DAYS_AHEAD * DAY_MS) return bad(res, `Bookings can be made up to ${MAX_DAYS_AHEAD} days ahead.`)
    const start = new Date(startMs)
    const end = new Date(startMs + h * HOUR_MS)

    const space = await Space.findById(spaceId)
    if (!space) return bad(res, 'Space not found.', 404)
    if (space.status !== 'active') return bad(res, 'This space is not accepting bookings right now.', 409)
    if (String(space.owner) === req.auth.id) return bad(res, 'You cannot book your own space.', 403)
    if (typeof vehicle !== 'string' || !space.vehicle.includes(vehicle)) return bad(res, 'Please choose a vehicle type this space accepts.')
    if (!isOpenFor(space, startMs, +end)) {
      return bad(res, 'This space is not open for the whole time you chose. Please pick a time within its opening hours.')
    }

    // Price is calculated here; any "total" sent by the browser is ignored.
    const { base, fee, total } = priceFor(space, h)

    let booking
    try {
      booking = await withSpaceLock(space._id, async () => {
        await refreshBookingStatuses()
        // Every booking that holds a spot (pending or confirmed) and overlaps the requested time.
        const overlapping = await Booking.find({
          space: space._id,
          status: { $in: ACTIVE_STATUSES },
          startTime: { $lt: end },
          endTime: { $gt: start },
        })
          .select('startTime endTime')
          .lean()

        // The space has `spots` places. The booking fits only if, at the busiest moment inside the
        // requested time, at least one place is still free.
        if (peakOverlap(overlapping, startMs, +end) >= space.spots) return null

        const created = await createWithCode({
          space: space._id,
          driver: req.auth.id,
          owner: space.owner,
          vehicle,
          hours: h,
          startTime: start,
          endTime: end,
          base,
          fee,
          total,
          status: space.instantBook === false ? 'pending' : 'confirmed',
        })

        // Safety net behind the lock: look again at the bookings that were created no later than this one.
        // If they no longer fit, this booking steps aside. Earlier bookings are never affected by later
        // ones, so even if two requests somehow got past the lock together, only one of them keeps the spot.
        const sameTime = await Booking.find({
          space: space._id,
          status: { $in: ACTIVE_STATUSES },
          startTime: { $lt: end },
          endTime: { $gt: start },
          _id: { $lte: created._id },
        })
          .select('startTime endTime')
          .lean()
        if (peakOverlap(sameTime, startMs, +end) > space.spots) {
          await Booking.deleteOne({ _id: created._id })
          return null
        }
        return created
      })
    } catch (err) {
      if (err instanceof LockBusyError) return bad(res, 'This space is busy right now. Please try again in a moment.', 503)
      throw err
    }

    if (!booking) return bad(res, 'That time is already fully booked. Please choose another time.', 409)
    res.status(201).json(bookingToClient(booking))
  })
)

// GET /api/bookings/mine : the logged-in user's own bookings, newest first.
router.get(
  '/mine',
  requireAuth,
  wrap(async (req, res) => {
    await refreshBookingStatuses({ force: true })
    const bookings = await Booking.find({ driver: req.auth.id }).populate('space', 'title address location').sort({ startTime: -1 }).limit(100)
    res.json(bookings.map(bookingToClient))
  })
)

// GET /api/bookings/received?status=pending : bookings made on the logged-in owner's spaces.
router.get(
  '/received',
  requireAuth,
  requireRole('owner'),
  wrap(async (req, res) => {
    await refreshBookingStatuses({ force: true })
    const filter = { owner: req.auth.id }
    if (['pending', 'confirmed', 'cancelled', 'completed'].includes(req.query.status)) filter.status = req.query.status
    const bookings = await Booking.find(filter)
      .populate('space', 'title address location')
      .populate('driver', 'name')
      .sort({ startTime: -1 })
      .limit(100)
    res.json(
      bookings.map((b) => ({
        ...bookingToClient(b),
        driver: shortName(b.driver?.name), // owners see a short name, not the full one
      }))
    )
  })
)

// Loads a booking by its public code and works out who the caller is: the driver who booked it,
// or the owner of the space. Anyone else gets 403.
async function loadForActor(req, res) {
  const booking = await Booking.findOne({ code: String(req.params.code || '').toUpperCase() }).populate('space', 'title address location')
  if (!booking) {
    bad(res, 'Booking not found.', 404)
    return null
  }
  const isDriver = String(booking.driver) === req.auth.id
  const isOwner = String(booking.owner) === req.auth.id
  if (!isDriver && !isOwner) {
    bad(res, 'You can only manage your own bookings.', 403)
    return null
  }
  return { booking, isDriver, isOwner }
}

// POST /api/bookings/:code/cancel
// The driver can cancel before the booking starts; the owner can cancel (or decline) until it ends.
router.post(
  '/:code/cancel',
  requireAuth,
  wrap(async (req, res) => {
    await refreshBookingStatuses({ force: true })
    const found = await loadForActor(req, res)
    if (!found) return
    const { booking, isOwner } = found
    const now = new Date()

    const cancellable = ACTIVE_STATUSES.includes(booking.status) && (isOwner ? booking.endTime > now : booking.startTime > now)
    if (!cancellable) return bad(res, 'This booking can no longer be cancelled.', 409)

    booking.status = 'cancelled'
    booking.cancelledBy = isOwner ? 'owner' : 'driver'
    await booking.save()
    res.json(bookingToClient(booking))
  })
)

// POST /api/bookings/:code/confirm : the space owner accepts a pending booking.
router.post(
  '/:code/confirm',
  requireAuth,
  requireRole('owner'),
  wrap(async (req, res) => {
    await refreshBookingStatuses({ force: true })
    const found = await loadForActor(req, res)
    if (!found) return
    const { booking, isOwner } = found
    if (!isOwner) return bad(res, 'You can only manage your own bookings.', 403)
    if (booking.status !== 'pending') return bad(res, 'Only a pending booking can be confirmed.', 409)

    booking.status = 'confirmed'
    await booking.save()
    res.json(bookingToClient(booking))
  })
)

export default router
