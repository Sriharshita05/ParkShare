import crypto from 'node:crypto'
import mongoose from 'mongoose'
import Space from '../models/Space.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export class LockBusyError extends Error {}

// Runs `fn` while holding a short lock on one parking space.
//
// Why: two drivers can press "Book" for the last free spot at the same moment. Both requests would
// read "one spot free" and both would insert a booking. The lock makes the "check for conflicts, then
// insert" step one-at-a-time per space. It is a single atomic update on the space document, so it works
// on any MongoDB (no replica set or transactions needed). If the server crashes while holding it, the
// lock expires on its own after `ttlMs`.
export async function withSpaceLock(spaceId, fn, { ttlMs = 8000, waitMs = 5000 } = {}) {
  const token = crypto.randomUUID()
  const deadline = Date.now() + waitMs

  for (;;) {
    const now = new Date()
    // One atomic find-and-modify: only one caller can flip the lock from free/expired to theirs.
    // The native driver is used on purpose: Mongoose would add a projection for the select:false fields.
    const got = await Space.collection.findOneAndUpdate(
      { _id: new mongoose.Types.ObjectId(String(spaceId)), $or: [{ bookingLockUntil: null }, { bookingLockUntil: { $lte: now } }] },
      { $set: { bookingLockUntil: new Date(now.getTime() + ttlMs), bookingLockToken: token } },
      { returnDocument: 'after' }
    )
    if (got) break
    if (Date.now() > deadline) throw new LockBusyError('Space is busy.')
    await sleep(30 + Math.random() * 60)
  }

  try {
    return await fn()
  } finally {
    await Space.updateOne(
      { _id: spaceId, bookingLockToken: token },
      { $set: { bookingLockUntil: null, bookingLockToken: null } },
      { timestamps: false }
    ).catch(() => {}) // never hide the real result; the lock expires by itself anyway
  }
}
