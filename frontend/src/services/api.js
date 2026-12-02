// Service layer. Every function is async and returns the same shape the API returns.
// Parking spaces, bookings and the owner dashboard now come from the real backend.
// To go back to the sample data for a quick UI experiment, set USE_MOCK = true.
// Auth tokens are attached centrally in `request`.

import { spaces, ownerStats, earningsSeries, ownerListings, ownerBookings, reviews } from '../data/mockData'
import { getToken } from '../utils/session'
import i18n from '../i18n'
import { localizeServerMessage } from '../i18n/serverMessages'

const USE_MOCK = false
// Must include the /api part, e.g. VITE_API_URL=https://parkshare-backend.onrender.com/api
const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
const wait = (ms = 450) => new Promise((r) => setTimeout(r, ms))

async function request(path, options = {}) {
  const token = getToken()
  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...options,
    })
  } catch {
    throw new NetworkError()
  }
  if (!res.ok) {
    // The API returns { detail: "..." } for errors.
    // The message is shown in the visitor's language; `raw` keeps the server's original English text.
    const body = await res.json().catch(() => null)
    const raw = typeof body?.detail === 'string' ? body.detail : ''
    throw new ApiError(raw ? localizeServerMessage(raw) : i18n.t('server.requestFailed', { status: res.status }), res.status, raw)
  }
  return res.json()
}

export class ApiError extends Error {
  constructor(message, status, raw = '') {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.raw = raw
  }
}

// Thrown when the server cannot be reached at all (not running, wrong URL, CORS, offline).
export class NetworkError extends Error {
  constructor() {
    super(i18n.t('server.network'))
    this.name = 'NetworkError'
  }
}

// { q: 'sector', maxPrice: '', vehicle: 'Car' } -> "?q=sector&vehicle=Car" (empty values are skipped)
function toQuery(params) {
  const qs = new URLSearchParams()
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    qs.set(key, Array.isArray(value) ? value.join(',') : String(value))
  })
  const text = qs.toString()
  return text ? `?${text}` : ''
}

const json = (method, payload) => ({ method, body: JSON.stringify(payload) })

// ---- Parking spaces ----------------------------------------------------------------------------
// GET /spaces?lat=&lng=&radiusKm=&maxPrice=&vehicle=&type=&amenity=&sort=&q=   (public)
// With lat/lng each space also carries distanceM (metres from that point) and distanceFromSearch: true.
export async function searchSpaces(params = {}) {
  if (!USE_MOCK) return request(`/spaces${toQuery(params)}`)
  await wait()
  return spaces
}

// Returns null when the space does not exist (or cannot be loaded), so the page shows "Space not found".
export async function getSpace(id) {
  if (!USE_MOCK) {
    try {
      return await request(`/spaces/${encodeURIComponent(id)}`)
    } catch (err) {
      console.error('getSpace failed:', err)
      return null
    }
  }
  await wait(250)
  return spaces.find((s) => s.id === id) || null
}

// Free/taken half-hours of one day: { date, spots, allDay, openTime, closeTime, instantBook, slots: [{ time, taken, open }] }
export const getAvailability = (spaceId, date) =>
  request(`/spaces/${encodeURIComponent(spaceId)}/availability${toQuery({ date })}`)

// Address of a space photo. `version` changes when the owner changes the photos, so browsers refetch.
export const photoUrl = (space, index = 0) =>
  space?.photoCount > index ? `${BASE_URL}/spaces/${encodeURIComponent(space.id)}/photos/${index}?v=${space.photoVersion || 0}` : null

export async function getReviews(spaceId) {
  if (!USE_MOCK) {
    try {
      return await request(`/spaces/${encodeURIComponent(spaceId)}/reviews`)
    } catch {
      return []
    }
  }
  await wait(200)
  return reviews
}

// ---- Bookings (login required) -----------------------------------------------------------------
// POST /bookings { spaceId, startTime (ISO), hours, vehicle } -> { id, status: 'pending' | 'confirmed', ... }
// The server works out the price and checks the time is free; a clash returns 409.
export async function createBooking(payload) {
  if (!USE_MOCK) return request('/bookings', json('POST', payload))
  await wait(900)
  return { id: `BK-${Math.floor(2100 + Math.random() * 800)}`, status: 'confirmed', ...payload }
}

export const getMyBookings = () => request('/bookings/mine')
// Owner: bookings on my spaces (optionally ?status=pending), and the two actions on them.
export const getReceivedBookings = (status) => request(`/bookings/received${toQuery({ status })}`)
export const cancelBooking = (code) => request(`/bookings/${encodeURIComponent(code)}/cancel`, { method: 'POST' })
export const confirmBooking = (code) => request(`/bookings/${encodeURIComponent(code)}/confirm`, { method: 'POST' })

// ---- Owner (owner account required) ------------------------------------------------------------
export async function getOwnerDashboard() {
  if (!USE_MOCK) return request('/owner/dashboard')
  await wait()
  return { stats: ownerStats, series: earningsSeries, listings: ownerListings, bookings: ownerBookings }
}

export const getMySpaces = () => request('/spaces/mine')
export const createSpace = (payload) => request('/spaces', json('POST', payload))
export const updateSpace = (id, payload) => request(`/spaces/${encodeURIComponent(id)}`, json('PATCH', payload)) // e.g. { status: 'paused' }
export const deleteSpace = (id) => request(`/spaces/${encodeURIComponent(id)}`, { method: 'DELETE' })

// ---- Authentication ----------------------------------------------------------------------------
//   POST /auth/send-otp        { email }                       -> { message, expiresIn, resendAfter }   signup step 1
//   POST /auth/verify-otp      { email, otp }                  -> { verified, verificationToken }       signup step 2
//   POST /auth/register        { name, email, password, role, verificationToken } -> { token, user }   role: 'driver' | 'owner'
//   POST /auth/login           { email, password, remember }   -> { token, user: { id, name, email, role } }
//   POST /auth/forgot-password { email }                       -> { message }
//   GET  /auth/me                                              -> { user }
const post = (path, payload) => request(path, json('POST', payload))

export const sendSignupOtp = (payload) => post('/auth/send-otp', payload)
export const verifySignupOtp = (payload) => post('/auth/verify-otp', payload)
export const login = (payload) => post('/auth/login', payload)
export const register = (payload) => post('/auth/register', payload)
export const requestPasswordReset = (payload) => post('/auth/forgot-password', payload)
export const getCurrentUser = () => request('/auth/me')

// ---- Contact form ------------------------------------------------------------------------------
// POST /contact  { name, email, subject, message }   (public, rate limited)
export async function sendContactMessage(payload) {
  if (USE_MOCK) {
    await wait()
    return { ok: true }
  }
  return request('/contact', json('POST', payload))
}
