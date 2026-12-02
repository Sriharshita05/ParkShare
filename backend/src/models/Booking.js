import mongoose from 'mongoose'

// pending   : waiting for the owner to accept (only for spaces with instant booking switched off)
// confirmed : accepted, or booked instantly
// cancelled : cancelled by the driver, the owner, or automatically when the owner never answered
// completed : the booked time has ended
export const BOOKING_STATUSES = ['pending', 'confirmed', 'cancelled', 'completed']

const bookingSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true }, // public id, e.g. "BK-4F2A91"
    space: { type: mongoose.Schema.Types.ObjectId, ref: 'Space', required: true },
    driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }, // copied from the space for fast dashboard queries
    vehicle: { type: String, required: true },
    hours: { type: Number, required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    base: { type: Number, required: true }, // what the owner earns
    fee: { type: Number, required: true }, // platform fee
    total: { type: Number, required: true }, // what the driver pays
    status: { type: String, enum: BOOKING_STATUSES, default: 'confirmed' },
    cancelledBy: { type: String, enum: ['driver', 'owner', 'system', null], default: null },
  },
  { timestamps: true }
)

// Speeds up the "is this slot free?" check and the status clean-up.
bookingSchema.index({ space: 1, status: 1, startTime: 1, endTime: 1 })
bookingSchema.index({ status: 1, endTime: 1 })

const populatedSpace = (space) => space && typeof space === 'object' && space.title !== undefined

// What a driver sees.
export function bookingToClient(booking) {
  const space = booking.space
  const populated = populatedSpace(space)
  return {
    id: booking.code,
    status: booking.status,
    cancelledBy: booking.cancelledBy || null,
    spaceId: String(populated ? space._id : space),
    ...(populated
      ? {
          space: {
            id: String(space._id),
            title: space.title,
            address: space.address,
            location: space.location?.lat != null ? { lat: space.location.lat, lng: space.location.lng } : null,
          },
        }
      : {}),
    hours: booking.hours,
    vehicle: booking.vehicle,
    base: booking.base,
    fee: booking.fee,
    total: booking.total,
    startTime: booking.startTime.toISOString(),
    endTime: booking.endTime.toISOString(),
  }
}

export default mongoose.model('Booking', bookingSchema)
