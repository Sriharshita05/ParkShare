import { Router } from 'express'
import Space, { AMENITIES, MAX_PHOTOS, SPACE_TYPES, VEHICLES, spaceToClient } from '../models/Space.js'
import Booking from '../models/Booking.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { isObjectId, wrap } from '../utils/asyncHandler.js'
import { ACTIVE_STATUSES, refreshBookingStatuses } from '../utils/bookingStatus.js'
import { halfHourOccupancy, isOpenFor } from '../utils/availability.js'
import { boundingBox, distanceMetres, isLat, isLng } from '../utils/geo.js'
import { DAY_MS, MINUTE_MS, istMidnight } from '../utils/istTime.js'

const router = Router()

// Fields an owner may send. Everything else (owner, verified, rating...) is set by the server.
const EDITABLE = [
  'title', 'type', 'address', 'landmark', 'pricePerHour', 'pricePerDay', 'spots',
  'allDay', 'openTime', 'closeTime', 'days', 'instantBook', 'amenities', 'vehicle',
]

const LABELS = {
  title: 'Title',
  type: 'Space type',
  address: 'Address',
  landmark: 'Landmark',
  pricePerHour: 'Hourly price',
  pricePerDay: 'Daily price',
  spots: 'Number of spots',
  allDay: 'Availability',
  openTime: 'Opening time',
  closeTime: 'Closing time',
  days: 'Days',
  amenities: 'Amenities',
  vehicle: 'Vehicle types',
  location: 'Location',
  status: 'Status',
}

const pick = (body, keys) => Object.fromEntries(keys.filter((k) => body?.[k] !== undefined).map((k) => [k, body[k]]))
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const bad = (res, detail, status = 400) => res.status(status).json({ detail })

// Turns a Mongoose validation error into one friendly sentence for the { detail } error format.
function validationDetail(err) {
  const first = Object.values(err.errors || {})[0]
  if (!first) return 'Please check the details and try again.'
  const label = LABELS[String(first.path).split('.')[0]] || first.path
  if (first.kind === 'required') return `${label} is required.`
  if (first.name === 'CastError' || first.kind === 'enum') return `${label} is not valid.`
  if (first.kind === 'min' || first.kind === 'minlength') return `${label} is too low or too short.`
  if (first.kind === 'max' || first.kind === 'maxlength') return `${label} is too high or too long.`
  return first.message
}

// ---- Photos -------------------------------------------------------------------------------------
const MAX_PHOTO_BYTES = 1_500_000
const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/

// Checks the first bytes of the file, so a renamed .exe cannot be stored as "image/png".
function looksLike(contentType, buf) {
  if (contentType === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
  if (contentType === 'image/png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  if (contentType === 'image/webp') return buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP'
  return false
}

// Returns { data, contentType } or { error }.
function decodePhoto(dataUrl) {
  const match = typeof dataUrl === 'string' ? DATA_URL.exec(dataUrl) : null
  if (!match) return { error: 'Photos must be JPEG, PNG or WebP images.' }
  const data = Buffer.from(match[2], 'base64')
  if (data.length > MAX_PHOTO_BYTES) return { error: 'Each photo must be under 1.5 MB.' }
  if (!looksLike(match[1], data)) return { error: 'Photos must be JPEG, PNG or WebP images.' }
  return { data, contentType: match[1] }
}

// Applies `removePhotos` (positions) and `addPhotos` (data URLs) from the request. Returns an error text or null.
function applyPhotoChanges(space, body) {
  const remove = new Set(Array.isArray(body?.removePhotos) ? body.removePhotos.map(Number).filter(Number.isInteger) : [])
  const add = Array.isArray(body?.addPhotos) ? body.addPhotos : []
  if (remove.size === 0 && add.length === 0) return null

  const decoded = []
  for (const url of add) {
    const photo = decodePhoto(url)
    if (photo.error) return photo.error
    decoded.push(photo)
  }
  const kept = space.photos.filter((_, i) => !remove.has(i)).map((p) => ({ data: p.data, contentType: p.contentType }))
  if (kept.length + decoded.length > MAX_PHOTOS) return `You can add up to ${MAX_PHOTOS} photos.`

  space.photos = [...kept, ...decoded]
  space.photoCount = space.photos.length
  space.photosUpdatedAt = new Date()
  return null
}

// ---- Location -------------------------------------------------------------------------------------
// Returns { value } (a clean { lat, lng }), { value: undefined } when not sent, or { error }.
function readLocation(body) {
  if (body?.location === undefined) return { value: undefined }
  const lat = Number(body.location?.lat)
  const lng = Number(body.location?.lng)
  if (!isLat(lat) || !isLng(lng)) return { error: 'Please pin the space on the map.' }
  return { value: { lat, lng } }
}

async function loadOwnedSpace(req, res, { withPhotos = false } = {}) {
  if (!isObjectId(req.params.id)) {
    bad(res, 'Space not found.', 404)
    return null
  }
  const query = Space.findById(req.params.id)
  if (withPhotos) query.select('+photos')
  const space = await query
  if (!space) {
    bad(res, 'Space not found.', 404)
    return null
  }
  if (String(space.owner) !== req.auth.id) {
    bad(res, 'You can only change your own spaces.', 403)
    return null
  }
  return space
}

// ---- Public: search and details ---------------------------------------------------------------
// GET /api/spaces?lat=30.74&lng=76.78&radiusKm=5&maxPrice=30&vehicle=Car&type=Basement&amenity=CCTV,Covered&sort=distance
// Or, without a map point: GET /api/spaces?q=sector
router.get(
  '/',
  wrap(async (req, res) => {
    const { q, vehicle, type, maxPrice, amenity, sort } = req.query
    const filter = { status: 'active' }

    const lat = Number(req.query.lat)
    const lng = Number(req.query.lng)
    const center = req.query.lat !== undefined && req.query.lng !== undefined && isLat(lat) && isLng(lng) ? { lat, lng } : null
    const radiusKm = Math.min(100, Math.max(0.2, Number(req.query.radiusKm) || 10))

    if (center) {
      // Let the database drop far-away spaces first; the exact circle is applied below.
      const box = boundingBox(center.lat, center.lng, radiusKm)
      filter['location.lat'] = { $gte: box.minLat, $lte: box.maxLat }
      filter['location.lng'] = { $gte: box.minLng, $lte: box.maxLng }
    } else if (typeof q === 'string' && q.trim()) {
      const rx = new RegExp(escapeRegex(q.trim().slice(0, 60)), 'i')
      filter.$or = [{ title: rx }, { address: rx }, { landmark: rx }]
    }
    if (VEHICLES.includes(vehicle)) filter.vehicle = vehicle
    if (SPACE_TYPES.includes(type)) filter.type = type
    const max = Number(maxPrice)
    if (Number.isFinite(max) && max > 0) filter.pricePerHour = { $lte: max }
    if (typeof amenity === 'string') {
      const wanted = amenity.split(',').filter((a) => AMENITIES.includes(a))
      if (wanted.length) filter.amenities = { $all: wanted }
    }

    const docs = await Space.find(filter).populate('owner', 'name').sort({ createdAt: -1 }).limit(300)

    let items = docs.map((doc) => ({
      doc,
      dist: center && doc.location?.lat != null ? distanceMetres(center.lat, center.lng, doc.location.lat, doc.location.lng) : null,
    }))
    if (center) items = items.filter((i) => i.dist !== null && i.dist <= radiusKm * 1000)

    const score = ({ doc, dist }) => doc.rating * 20 - (dist ?? doc.distanceM ?? 0) / 50 - doc.pricePerHour
    const order = ['best', 'distance', 'price', 'rating'].includes(sort) ? sort : center ? 'distance' : 'best'
    const sorters = {
      best: (a, b) => score(b) - score(a),
      distance: (a, b) => (a.dist ?? a.doc.distanceM ?? 0) - (b.dist ?? b.doc.distanceM ?? 0),
      price: (a, b) => a.doc.pricePerHour - b.doc.pricePerHour,
      rating: (a, b) => b.doc.rating - a.doc.rating,
    }
    items.sort(sorters[order])

    res.json(items.slice(0, 100).map(({ doc, dist }) => spaceToClient(doc, dist !== null ? { distanceM: dist, distanceFromSearch: true } : {})))
  })
)

// Must be declared before "/:id", otherwise "mine" would be treated as an id.
router.get(
  '/mine',
  requireAuth,
  requireRole('owner'),
  wrap(async (req, res) => {
    const spaces = await Space.find({ owner: req.auth.id }).populate('owner', 'name').sort({ createdAt: -1 })
    res.json(spaces.map((s) => spaceToClient(s)))
  })
)

router.get(
  '/:id',
  wrap(async (req, res) => {
    if (!isObjectId(req.params.id)) return bad(res, 'Space not found.', 404)
    const space = await Space.findById(req.params.id).populate('owner', 'name')
    if (!space) return bad(res, 'Space not found.', 404)
    res.json(spaceToClient(space))
  })
)

// GET /api/spaces/:id/availability?date=2026-12-05
// For one day (IST): how many spots are taken in each half hour, and whether the space is open then.
// The booking page uses this to grey out times that are closed or full. The booking route re-checks everything.
router.get(
  '/:id/availability',
  wrap(async (req, res) => {
    if (!isObjectId(req.params.id)) return bad(res, 'Space not found.', 404)
    const dayStart = istMidnight(req.query.date)
    if (dayStart === null) return bad(res, 'Please choose a valid date.')
    const space = await Space.findById(req.params.id)
    if (!space) return bad(res, 'Space not found.', 404)

    await refreshBookingStatuses()
    const bookings = await Booking.find({
      space: space._id,
      status: { $in: ACTIVE_STATUSES },
      startTime: { $lt: new Date(dayStart + DAY_MS) },
      endTime: { $gt: new Date(dayStart) },
    })
      .select('startTime endTime')
      .lean()

    const taken = halfHourOccupancy(bookings, dayStart)
    const slots = taken.map((count, i) => {
      const from = dayStart + i * 30 * MINUTE_MS
      const hh = String(Math.floor(i / 2)).padStart(2, '0')
      return { time: `${hh}:${i % 2 ? '30' : '00'}`, taken: count, open: isOpenFor(space, from, from + 30 * MINUTE_MS) }
    })

    res.json({
      date: req.query.date,
      spots: space.spots,
      allDay: space.allDay !== false || !space.openTime,
      openTime: space.openTime || null,
      closeTime: space.closeTime || null,
      instantBook: space.instantBook !== false,
      slots,
    })
  })
)

// GET /api/spaces/:id/photos/0 : the image itself. The URL carries ?v=<photoVersion>, so it can be cached for a year.
router.get(
  '/:id/photos/:index',
  wrap(async (req, res) => {
    const index = Number(req.params.index)
    if (!isObjectId(req.params.id) || !Number.isInteger(index) || index < 0) return bad(res, 'Not found.', 404)
    const space = await Space.findById(req.params.id).select('+photos')
    const photo = space?.photos?.[index]
    if (!photo) return bad(res, 'Not found.', 404)
    res.set({
      'Content-Type': photo.contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Cross-Origin-Resource-Policy': 'cross-origin', // the site and the API live on different domains
      'X-Content-Type-Options': 'nosniff',
    })
    res.send(Buffer.from(photo.data))
  })
)

// Reviews are a later feature; the page just needs a list.
router.get('/:id/reviews', (_req, res) => res.json([]))

// ---- Owner: create, edit, delete --------------------------------------------------------------
router.post(
  '/',
  requireAuth,
  requireRole('owner'),
  wrap(async (req, res) => {
    const loc = readLocation(req.body)
    if (loc.error || !loc.value) return bad(res, 'Please pin the space on the map.')

    const space = new Space({ ...pick(req.body, EDITABLE), location: loc.value, owner: req.auth.id })
    const photoError = applyPhotoChanges(space, { addPhotos: req.body?.addPhotos })
    if (photoError) return bad(res, photoError)
    try {
      await space.validate()
    } catch (err) {
      if (err.name === 'ValidationError') return bad(res, validationDetail(err))
      throw err
    }
    await space.save()
    await space.populate('owner', 'name')
    res.status(201).json(spaceToClient(space))
  })
)

router.patch(
  '/:id',
  requireAuth,
  requireRole('owner'),
  wrap(async (req, res) => {
    const changesPhotos = Array.isArray(req.body?.addPhotos) || Array.isArray(req.body?.removePhotos)
    const space = await loadOwnedSpace(req, res, { withPhotos: changesPhotos })
    if (!space) return

    const loc = readLocation(req.body)
    if (loc.error) return bad(res, loc.error)

    Object.assign(space, pick(req.body, [...EDITABLE, 'status'])) // status: 'active' | 'paused'
    if (loc.value) space.location = loc.value
    const photoError = changesPhotos ? applyPhotoChanges(space, req.body) : null
    if (photoError) return bad(res, photoError)

    try {
      await space.save()
    } catch (err) {
      if (err.name === 'ValidationError') return bad(res, validationDetail(err))
      throw err
    }
    await space.populate('owner', 'name')
    res.json(spaceToClient(space))
  })
)

router.delete(
  '/:id',
  requireAuth,
  requireRole('owner'),
  wrap(async (req, res) => {
    const space = await loadOwnedSpace(req, res)
    if (!space) return
    await refreshBookingStatuses({ force: true })
    const live = await Booking.exists({ space: space._id, status: { $in: ACTIVE_STATUSES }, endTime: { $gt: new Date() } })
    if (live) return bad(res, 'This space has active or upcoming bookings. Pause it instead of deleting it.', 409)
    await space.deleteOne()
    res.json({ message: 'Space deleted.' })
  })
)

export default router
