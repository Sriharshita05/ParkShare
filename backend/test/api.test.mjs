// End-to-end API test: starts the real server against a throwaway database and drives it over HTTP.
//
//   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/parkshare_test npm test
//
// It is skipped when TEST_MONGODB_URI is not set. Use a database you do not mind losing:
// every collection used by the app is emptied at the start.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const URI = process.env.TEST_MONGODB_URI
const PORT = 5057
const BASE = `http://127.0.0.1:${PORT}/api`
const HOUR = 3600_000
const DAY = 24 * HOUR
const IST = 5.5 * HOUR

const skip = !URI && 'set TEST_MONGODB_URI to run the API tests'

let server
let mongoose, User, Space, Booking, signToken, istMidnight
const tokens = {}
const users = {}

// A tiny valid 1x1 PNG, as a data URL.
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* image or empty */ }
  return { status: res.status, json, headers: res.headers, text }
}

// "Tomorrow at HH:MM" in IST, as an ISO string.
const tomorrowAt = (hour, plusDays = 1) => {
  const dateText = new Date(Date.now() + plusDays * DAY + IST).toISOString().slice(0, 10)
  return new Date(istMidnight(dateText) + hour * HOUR).toISOString()
}
const tomorrowDate = (plusDays = 1) => new Date(Date.now() + plusDays * DAY + IST).toISOString().slice(0, 10)

const baseSpace = (over = {}) => ({
  title: 'Test Garage', type: 'Covered garage', address: 'Sector 17, Chandigarh',
  location: { lat: 30.7398, lng: 76.7827 },
  pricePerHour: 30, pricePerDay: 180, spots: 1, vehicle: ['Car', 'SUV'], amenities: ['CCTV'],
  allDay: false, openTime: '08:00', closeTime: '19:00', ...over,
})

before(async () => {
  if (skip) return
  process.env.MONGODB_URI = URI
  process.env.JWT_SECRET = 'x'.repeat(48)
  process.env.CLIENT_ORIGIN = 'http://localhost:5173'
  ;({ default: mongoose } = await import('mongoose'))
  if (process.env.FERRET_COMPAT) await import('./helpers/ferret-compat.mjs')
  await mongoose.connect(URI)
  ;({ default: User } = await import('../src/models/User.js'))
  ;({ default: Space } = await import('../src/models/Space.js'))
  ;({ default: Booking } = await import('../src/models/Booking.js'))
  ;({ signToken } = await import('../src/middleware/auth.js'))
  ;({ istMidnight } = await import('../src/utils/istTime.js'))

  await Promise.all([User.deleteMany({}), Space.deleteMany({}), Booking.deleteMany({})])
  for (const [key, role] of [['owner', 'owner'], ['other', 'owner'], ['d1', 'driver'], ['d2', 'driver'], ['d3', 'driver'], ['admin', 'admin']]) {
    users[key] = await User.create({ name: `${key} person`, email: `${key}@example.com`, passwordHash: 'x', role })
    tokens[key] = signToken(users[key])
  }

  server = spawn(process.execPath, [...(process.env.FERRET_COMPAT ? ['--import', fileURLToPath(new URL('./helpers/ferret-compat.mjs', import.meta.url))] : []), fileURLToPath(new URL('../src/server.js', import.meta.url))], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stderr.on('data', (d) => process.stderr.write(d))
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/health`)).ok) return
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error('Server did not start')
})

after(async () => {
  server?.kill()
  await mongoose?.disconnect()
})

test('owner creates a space with a location and a photo', { skip }, async () => {
  const noPin = await call('POST', '/spaces', { token: tokens.owner, body: { ...baseSpace(), location: undefined } })
  assert.equal(noPin.status, 400)
  assert.match(noPin.json.detail, /pin the space on the map/i)

  const badPhoto = await call('POST', '/spaces', { token: tokens.owner, body: { ...baseSpace(), addPhotos: ['data:text/html;base64,PGI+aGk8L2I+'] } })
  assert.equal(badPhoto.status, 400)
  assert.match(badPhoto.json.detail, /JPEG, PNG or WebP/)

  const fake = await call('POST', '/spaces', { token: tokens.owner, body: { ...baseSpace(), addPhotos: ['data:image/png;base64,' + Buffer.from('not really a png').toString('base64')] } })
  assert.equal(fake.status, 400, 'a non-image renamed to image/png must be rejected')

  const tooMany = await call('POST', '/spaces', { token: tokens.owner, body: { ...baseSpace(), addPhotos: Array(6).fill(PNG) } })
  assert.equal(tooMany.status, 400)
  assert.match(tooMany.json.detail, /up to 5 photos/)

  const driver = await call('POST', '/spaces', { token: tokens.d1, body: baseSpace() })
  assert.equal(driver.status, 403)

  const ok = await call('POST', '/spaces', { token: tokens.owner, body: { ...baseSpace(), title: 'Covered Garage Bay', addPhotos: [PNG] } })
  assert.equal(ok.status, 201, JSON.stringify(ok.json))
  assert.equal(ok.json.photoCount, 1)
  assert.equal(ok.json.window, '8:00 AM – 7:00 PM')
  assert.deepEqual(ok.json.location, { lat: 30.7398, lng: 76.7827 })
  assert.equal(Object.hasOwn(ok.json, 'photos'), false, 'raw photo bytes must never be in the JSON')

  const img = await call('GET', `/spaces/${ok.json.id}/photos/0`)
  assert.equal(img.status, 200)
  assert.equal(img.headers.get('content-type'), 'image/png')
  assert.match(img.headers.get('cache-control'), /immutable/)
  assert.equal((await call('GET', `/spaces/${ok.json.id}/photos/3`)).status, 404)
  users.spaceId = ok.json.id
})

test('opening hours are validated', { skip }, async () => {
  const reversed = await call('POST', '/spaces', { token: tokens.owner, body: baseSpace({ openTime: '19:00', closeTime: '08:00' }) })
  assert.equal(reversed.status, 400)
  assert.match(reversed.json.detail, /after opening/i)
  const missing = await call('POST', '/spaces', { token: tokens.owner, body: baseSpace({ openTime: undefined }) })
  assert.equal(missing.status, 400)
})

test('owner edits a space: change price, add and remove photos, pause', { skip }, async () => {
  const id = users.spaceId
  const edit = await call('PATCH', `/spaces/${id}`, { token: tokens.owner, body: { pricePerHour: 35, addPhotos: [PNG, PNG] } })
  assert.equal(edit.status, 200)
  assert.equal(edit.json.pricePerHour, 35)
  assert.equal(edit.json.photoCount, 3)
  const versionAfterAdd = edit.json.photoVersion

  const remove = await call('PATCH', `/spaces/${id}`, { token: tokens.owner, body: { removePhotos: [0, 1] } })
  assert.equal(remove.json.photoCount, 1)
  assert.ok(remove.json.photoVersion >= versionAfterAdd)

  const plain = await call('PATCH', `/spaces/${id}`, { token: tokens.owner, body: { title: 'Covered Garage Bay' } })
  assert.equal(plain.json.photoCount, 1, 'editing text must keep photos')
  assert.equal(plain.json.photoVersion, remove.json.photoVersion, 'editing text must not change the photo cache version')

  const someoneElse = await call('PATCH', `/spaces/${id}`, { token: tokens.other, body: { pricePerHour: 1 } })
  assert.equal(someoneElse.status, 403)

  const pause = await call('PATCH', `/spaces/${id}`, { token: tokens.owner, body: { status: 'paused' } })
  assert.equal(pause.json.status, 'paused')
  assert.equal((await call('GET', '/spaces?lat=30.74&lng=76.78')).json.length, 0, 'paused spaces are not searchable')
  await call('PATCH', `/spaces/${id}`, { token: tokens.owner, body: { status: 'active', pricePerHour: 30 } })
})

test('search by location, radius, price and sort', { skip }, async () => {
  await call('POST', '/spaces', { token: tokens.owner, body: baseSpace({ title: 'Far Away Lot', location: { lat: 30.9, lng: 76.9 }, pricePerHour: 10 }) })
  await call('POST', '/spaces', { token: tokens.owner, body: baseSpace({ title: 'Near Cheap Drive', location: { lat: 30.7405, lng: 76.7835 }, pricePerHour: 12, allDay: true, openTime: undefined, closeTime: undefined }) })
  await Space.create({ owner: users.owner._id, title: 'Old listing', type: 'Open lot', address: 'Somewhere old', pricePerHour: 9, pricePerDay: 50, spots: 1, vehicle: ['Car'] }) // no location

  const near = await call('GET', '/spaces?lat=30.7398&lng=76.7827&radiusKm=3')
  assert.equal(near.status, 200)
  assert.deepEqual(near.json.map((s) => s.title), ['Covered Garage Bay', 'Near Cheap Drive'].sort((a, b) => near.json.findIndex((s) => s.title === a) - near.json.findIndex((s) => s.title === b)))
  assert.ok(near.json.every((s) => s.distanceFromSearch === true && typeof s.distanceM === 'number'))
  assert.ok(near.json[0].distanceM <= near.json[1].distanceM, 'sorted by distance by default')
  assert.ok(!near.json.some((s) => s.title === 'Far Away Lot'))
  assert.ok(!near.json.some((s) => s.title === 'Old listing'), 'spaces with no location cannot be found by distance')

  const wide = await call('GET', '/spaces?lat=30.7398&lng=76.7827&radiusKm=50')
  assert.ok(wide.json.some((s) => s.title === 'Far Away Lot'))

  const cheap = await call('GET', '/spaces?lat=30.7398&lng=76.7827&radiusKm=50&maxPrice=15&sort=price')
  assert.deepEqual(cheap.json.map((s) => s.title), ['Far Away Lot', 'Near Cheap Drive'])

  const text = await call('GET', '/spaces?q=old')
  assert.deepEqual(text.json.map((s) => s.title), ['Old listing'])
  assert.equal((await call('GET', '/spaces?lat=abc&lng=xyz')).status, 200, 'a garbage point falls back to a normal listing')
})

test('availability marks closed hours and free spots', { skip }, async () => {
  const res = await call('GET', `/spaces/${users.spaceId}/availability?date=${tomorrowDate()}`)
  assert.equal(res.status, 200)
  assert.equal(res.json.slots.length, 48)
  const at = (t) => res.json.slots.find((s) => s.time === t)
  assert.equal(at('07:30').open, false)
  assert.equal(at('08:00').open, true)
  assert.equal(at('18:30').open, true)
  assert.equal(at('19:00').open, false)
  assert.equal(at('10:00').taken, 0)
  assert.equal((await call('GET', `/spaces/${users.spaceId}/availability?date=2026-02-31`)).status, 400)
})

test('booking: success, conflicts, back-to-back, hours and validation', { skip }, async () => {
  const id = users.spaceId // 1 spot, open 08:00-19:00
  const book = (who, over = {}) => call('POST', '/bookings', { token: tokens[who], body: { spaceId: id, hours: 2, vehicle: 'Car', startTime: tomorrowAt(10), ...over } })

  const first = await book('d1')
  assert.equal(first.status, 201, JSON.stringify(first.json))
  assert.equal(first.json.status, 'confirmed')
  assert.equal(first.json.total, 66) // 30 x 2 = 60 + 10% fee
  users.firstBooking = first.json.id

  assert.equal((await book('d2')).status, 409, 'same slot')
  assert.equal((await book('d2', { startTime: tomorrowAt(11), hours: 1 })).status, 409, 'overlapping the second hour')
  assert.equal((await book('d2', { startTime: tomorrowAt(9), hours: 2 })).status, 409, 'overlapping the first hour')
  const after = await book('d2', { startTime: tomorrowAt(12), hours: 2 })
  assert.equal(after.status, 201, 'back-to-back with the first booking is fine')
  users.secondBooking = after.json.id

  assert.equal((await book('d3', { startTime: tomorrowAt(18), hours: 2 })).status, 400, 'runs past closing time')
  assert.equal((await book('d3', { startTime: tomorrowAt(6), hours: 2 })).status, 400, 'before opening time')
  assert.equal((await book('d3', { hours: 24, startTime: tomorrowAt(8) })).status, 400, 'full day does not fit a 8-19 space')
  assert.equal((await book('d3', { startTime: tomorrowAt(10, -1) })).status, 400, 'in the past')
  assert.equal((await book('d3', { startTime: tomorrowAt(10, 45) })).status, 400, 'too far ahead')
  assert.equal((await book('d3', { startTime: 'soon' })).status, 400)
  assert.equal((await book('d3', { vehicle: 'Bike' })).status, 400)
  assert.equal((await book('d3', { hours: 3 })).status, 400)
  assert.equal((await book('owner')).status, 403, 'owner cannot book own space')
  assert.equal((await book('admin')).status, 403)
  assert.equal((await call('POST', '/bookings', { body: { spaceId: id } })).status, 401)

  const avail = await call('GET', `/spaces/${id}/availability?date=${tomorrowDate()}`)
  assert.equal(avail.json.slots.find((s) => s.time === '10:30').taken, 1)
  assert.equal(avail.json.slots.find((s) => s.time === '12:00').taken, 1)
  assert.equal(avail.json.slots.find((s) => s.time === '14:00').taken, 0)
})

test('booking: simultaneous requests never exceed the number of spots', { skip }, async () => {
  const two = await call('POST', '/spaces', { token: tokens.owner, body: baseSpace({ title: 'Two Bays', spots: 2, allDay: true, openTime: undefined, closeTime: undefined }) })
  assert.equal(two.status, 201)
  const attempts = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      call('POST', '/bookings', { token: tokens[['d1', 'd2', 'd3'][i % 3]], body: { spaceId: two.json.id, hours: 2, vehicle: 'Car', startTime: tomorrowAt(15) } })
    )
  )
  const ok = attempts.filter((r) => r.status === 201).length
  const full = attempts.filter((r) => r.status === 409).length
  assert.equal(ok, 2, `exactly 2 spots exist, got statuses ${attempts.map((r) => r.status)}`)
  assert.equal(full, 6)
  assert.equal(await Booking.countDocuments({ space: two.json.id, status: 'confirmed' }), 2)
})

test('approval spaces: pending blocks the slot, owner confirms or declines', { skip }, async () => {
  const sp = await call('POST', '/spaces', { token: tokens.owner, body: baseSpace({ title: 'Approval Only', instantBook: false }) })
  const spaceId = sp.json.id
  const req = (who, hour = 10) => call('POST', '/bookings', { token: tokens[who], body: { spaceId, hours: 1, vehicle: 'Car', startTime: tomorrowAt(hour) } })

  const pending = await req('d1')
  assert.equal(pending.json.status, 'pending')
  assert.equal((await req('d2')).status, 409, 'a pending request holds the slot')

  const received = await call('GET', '/bookings/received?status=pending', { token: tokens.owner })
  assert.equal(received.json.length, 1)
  assert.equal(received.json[0].driver, 'd1 P.', 'owner sees a short driver name')
  assert.equal((await call('GET', '/bookings/received', { token: tokens.d1 })).status, 403)

  assert.equal((await call('POST', `/bookings/${pending.json.id}/confirm`, { token: tokens.other })).status, 403)
  assert.equal((await call('POST', `/bookings/${pending.json.id}/confirm`, { token: tokens.d1 })).status, 403, 'drivers cannot confirm')
  const confirmed = await call('POST', `/bookings/${pending.json.id}/confirm`, { token: tokens.owner })
  assert.equal(confirmed.json.status, 'confirmed')
  assert.equal((await call('POST', `/bookings/${pending.json.id}/confirm`, { token: tokens.owner })).status, 409, 'only pending can be confirmed')

  const second = await req('d2', 13)
  assert.equal(second.json.status, 'pending')
  const declined = await call('POST', `/bookings/${second.json.id}/cancel`, { token: tokens.owner })
  assert.equal(declined.json.status, 'cancelled')
  assert.equal(declined.json.cancelledBy, 'owner')
  assert.equal((await req('d3', 13)).status, 201, 'a declined request frees the slot')
})

test('cancelling: driver before start only, stranger never, slot is freed', { skip }, async () => {
  const id = users.spaceId
  assert.equal((await call('POST', `/bookings/${users.firstBooking}/cancel`, { token: tokens.d2 })).status, 403, 'someone else’s booking')
  assert.equal((await call('POST', `/bookings/BK-NOPE00/cancel`, { token: tokens.d1 })).status, 404)

  const cancelled = await call('POST', `/bookings/${users.firstBooking}/cancel`, { token: tokens.d1 })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.json.status, 'cancelled')
  assert.equal(cancelled.json.cancelledBy, 'driver')
  assert.equal((await call('POST', `/bookings/${users.firstBooking}/cancel`, { token: tokens.d1 })).status, 409, 'already cancelled')

  const rebook = await call('POST', '/bookings', { token: tokens.d3, body: { spaceId: id, hours: 2, vehicle: 'Car', startTime: tomorrowAt(10) } })
  assert.equal(rebook.status, 201, 'the cancelled slot can be booked again')

  // A booking already in progress cannot be cancelled by the driver (but the owner can end it).
  const live = await Booking.create({
    code: 'BK-LIVE01', space: id, driver: users.d1._id, owner: users.owner._id, vehicle: 'Car', hours: 2,
    startTime: new Date(Date.now() - HOUR), endTime: new Date(Date.now() + HOUR), base: 60, fee: 6, total: 66, status: 'confirmed',
  })
  assert.equal((await call('POST', `/bookings/${live.code}/cancel`, { token: tokens.d1 })).status, 409)
  assert.equal((await call('POST', `/bookings/${live.code}/cancel`, { token: tokens.owner })).status, 200)
})

test('statuses move on by themselves: completed and expired-pending', { skip }, async () => {
  const past = (extra) => ({
    space: users.spaceId, driver: users.d1._id, owner: users.owner._id, vehicle: 'Car', hours: 1, base: 30, fee: 3, total: 33, ...extra,
  })
  await Booking.create(past({ code: 'BK-OLD001', status: 'confirmed', startTime: new Date(Date.now() - 3 * HOUR), endTime: new Date(Date.now() - 2 * HOUR) }))
  await Booking.create(past({ code: 'BK-OLD002', status: 'pending', startTime: new Date(Date.now() - 90 * 60_000), endTime: new Date(Date.now() + 30 * 60_000) }))
  const mine = await call('GET', '/bookings/mine', { token: tokens.d1 })
  const byId = Object.fromEntries(mine.json.map((b) => [b.id, b]))
  assert.equal(byId['BK-OLD001'].status, 'completed')
  assert.equal(byId['BK-OLD002'].status, 'cancelled')
  assert.equal(byId['BK-OLD002'].cancelledBy, 'system')
})

test('owner dashboard: only confirmed and completed bookings earn money', { skip }, async () => {
  const dash = await call('GET', '/owner/dashboard', { token: tokens.owner })
  assert.equal(dash.status, 200)
  const pendingNow = await Booking.countDocuments({ owner: users.owner._id, status: 'pending' })
  assert.equal(dash.json.stats.pendingRequests, pendingNow)
  const earned = await Booking.find({ owner: users.owner._id, status: { $in: ['confirmed', 'completed'] }, startTime: { $gte: new Date(Date.now() - 62 * DAY) } })
  assert.ok(dash.json.stats.earningsMonth <= earned.reduce((n, b) => n + b.base, 0))
  assert.ok(dash.json.bookings.every((b) => ['Pending', 'Upcoming', 'Active', 'Completed', 'Cancelled'].includes(b.status)))
})

test('deleting a space is blocked while it has live bookings', { skip }, async () => {
  const id = users.spaceId
  const blocked = await call('DELETE', `/spaces/${id}`, { token: tokens.owner })
  assert.equal(blocked.status, 409)
  await Booking.updateMany({ space: id }, { $set: { status: 'cancelled' } })
  assert.equal((await call('DELETE', `/spaces/${id}`, { token: tokens.owner })).status, 200)
  assert.equal((await call('GET', `/spaces/${id}`)).status, 404)
})
