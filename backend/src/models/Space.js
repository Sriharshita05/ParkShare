import mongoose from 'mongoose'
import { ALL_DAYS, TIME_RE, windowText } from '../utils/availability.js'

export const SPACE_TYPES = ['Covered garage', 'Driveway', 'Basement', 'Open lot', 'Corporate']
export const VEHICLES = ['Car', 'SUV', 'Bike']
export const AMENITIES = ['CCTV', 'Covered', 'Gated', 'EV-ready', 'Easy access', 'Security guard', 'Lift access', 'Open air']
export const MAX_PHOTOS = 5

const timeField = { type: String, validate: { validator: (v) => v == null || TIME_RE.test(v), message: 'Time must look like 08:30.' } }

const spaceSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 80 },
    type: { type: String, enum: SPACE_TYPES, required: true },
    address: { type: String, required: true, trim: true, maxlength: 160 },
    // Real position on the map. Optional in the schema so spaces saved before maps existed still load;
    // the create route requires it, and owners add it when they next edit an old listing.
    location: {
      lat: { type: Number, min: -90, max: 90 },
      lng: { type: Number, min: -180, max: 180 },
    },
    landmark: { type: String, trim: true, maxlength: 80, default: '' }, // optional "near ..." hint
    distanceM: { type: Number, min: 0, max: 50000, default: 0 }, // legacy; the search computes the real distance
    pricePerHour: { type: Number, required: true, min: 1, max: 100000 },
    pricePerDay: { type: Number, required: true, min: 1, max: 1000000 },
    spots: {
      type: Number,
      required: true,
      min: 1,
      max: 500,
      validate: { validator: Number.isInteger, message: 'Spots must be a whole number.' },
    },

    // Availability. allDay = open 24 hours; otherwise openTime–closeTime ("08:00"–"19:00", closeTime may be "24:00").
    allDay: { type: Boolean, default: true },
    openTime: timeField,
    closeTime: timeField,
    days: {
      type: [{ type: Number, min: 0, max: 6 }], // 0 = Sunday ... 6 = Saturday
      default: () => [...ALL_DAYS],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'Choose at least one day.' },
    },
    window: { type: String, trim: true, maxlength: 60, default: '24 hours' }, // display text, built from the fields above
    instantBook: { type: Boolean, default: true }, // true: bookings are confirmed at once; false: the owner approves each one

    amenities: { type: [{ type: String, enum: AMENITIES }], default: [] },
    vehicle: {
      type: [{ type: String, enum: VEHICLES }],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'Choose at least one vehicle type.' },
    },

    // Photos are stored in the database (the free hosting tiers have no permanent disk) and served by
    // GET /api/spaces/:id/photos/:index. `select: false` keeps them out of every list query.
    photos: { type: [{ data: Buffer, contentType: String, _id: false }], default: [], select: false },
    photoCount: { type: Number, default: 0, min: 0, max: MAX_PHOTOS },
    photosUpdatedAt: { type: Date, default: null }, // lets browsers cache photos until they actually change

    status: { type: String, enum: ['active', 'paused'], default: 'active', index: true },
    verified: { type: Boolean, default: false }, // set by the admin later (listing approval)
    rating: { type: Number, min: 0, max: 5, default: 0 },
    reviewCount: { type: Number, min: 0, default: 0 },
    demand: { type: String, enum: ['low', 'medium', 'high'], default: 'low' },
    tone: { type: String, enum: ['blue', 'emerald', 'navy'], default: 'blue' },

    // Used by withSpaceLock() so two bookings for the same space are checked one at a time.
    bookingLockUntil: { type: Date, default: null, select: false },
    bookingLockToken: { type: String, default: null, select: false },
  },
  { timestamps: true }
)

spaceSchema.index({ 'location.lat': 1, 'location.lng': 1 })

spaceSchema.pre('validate', function validateAvailability() {
  if (!this.allDay) {
    if (!this.openTime || !this.closeTime) {
      this.invalidate('openTime', 'Opening and closing times are required.')
    } else {
      const [oh, om] = this.openTime.split(':').map(Number)
      const [ch, cm] = this.closeTime.split(':').map(Number)
      if (oh * 60 + om >= ch * 60 + cm) this.invalidate('closeTime', 'Closing time must be after opening time.')
    }
  }
  if (this.isModified('allDay') || this.isModified('openTime') || this.isModified('closeTime') || this.isModified('days') || this.isNew) {
    this.window = windowText(this)
  }
  const hasLat = this.location?.lat != null
  const hasLng = this.location?.lng != null
  if (hasLat !== hasLng) this.invalidate('location', 'Location needs both latitude and longitude.')
})

// Same shape the frontend already uses, plus the new fields. `distanceM` is overridden by the search
// when the visitor picked a point to search around.
export function spaceToClient(space, extra = {}) {
  const owner = space.owner
  const populated = owner && typeof owner === 'object' && owner.name !== undefined
  const hasLocation = space.location?.lat != null && space.location?.lng != null
  return {
    id: String(space._id),
    ownerId: String(populated ? owner._id : owner),
    title: space.title,
    type: space.type,
    owner: { name: populated ? owner.name : 'Host', verified: Boolean(space.verified) },
    address: space.address,
    location: hasLocation ? { lat: space.location.lat, lng: space.location.lng } : null,
    distanceM: space.distanceM || 0,
    landmark: space.landmark || '',
    pricePerHour: space.pricePerHour,
    pricePerDay: space.pricePerDay,
    rating: space.rating,
    reviews: space.reviewCount,
    spots: space.spots,
    window: space.window,
    allDay: space.allDay !== false || !space.openTime,
    openTime: space.openTime || null,
    closeTime: space.closeTime || null,
    days: space.days?.length ? space.days : ALL_DAYS,
    instantBook: space.instantBook !== false,
    amenities: space.amenities,
    vehicle: space.vehicle,
    photoCount: space.photoCount || 0,
    photoVersion: space.photosUpdatedAt ? +new Date(space.photosUpdatedAt) : 0, // changes when photos change, so browsers refetch
    demand: space.demand,
    tone: space.tone,
    status: space.status,
    ...extra,
  }
}

export default mongoose.model('Space', spaceSchema)
