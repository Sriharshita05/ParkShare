// Loads the 6 sample parking spaces from the old mock data into MongoDB so the Find Parking page
// has something to show.
//
//   node src/db/seedSpaces.js owner@example.com
//   (or: npm run seed:spaces -- owner@example.com)
//
// The email must belong to an existing account registered as an "owner" (sign up with "List my space").
// All sample spaces are assigned to that owner. Running it again does not create duplicates;
// it refreshes the samples (map location, opening hours) instead.
import '../config/env.js'
import { connectDb, mongoose } from './connect.js'
import User from '../models/User.js'
import Space from '../models/Space.js'

const SAMPLE = [
  { title: 'Covered Garage Bay', type: 'Covered garage', address: 'Sector 17, Chandigarh', location: { lat: 30.7398, lng: 76.7827 }, landmark: 'ABC Company', pricePerHour: 30, pricePerDay: 180, rating: 4.7, reviewCount: 128, spots: 2, allDay: false, openTime: '08:00', closeTime: '19:00', amenities: ['CCTV', 'Covered', 'Gated', 'EV-ready'], vehicle: ['Car', 'SUV'], demand: 'high', tone: 'blue', verified: true },
  { title: 'Private Driveway', type: 'Driveway', address: 'Sector 22, Chandigarh', location: { lat: 30.7333, lng: 76.7685 }, landmark: 'ABC Company', pricePerHour: 20, pricePerDay: 120, rating: 4.5, reviewCount: 64, spots: 1, allDay: false, openTime: '07:00', closeTime: '21:00', amenities: ['CCTV', 'Easy access'], vehicle: ['Car'], demand: 'medium', tone: 'emerald', verified: true },
  { title: 'Society Basement Slot', type: 'Basement', address: 'Phase 3, Mohali', location: { lat: 30.7106, lng: 76.7185 }, landmark: 'Tech Park', pricePerHour: 25, pricePerDay: 150, rating: 4.8, reviewCount: 212, spots: 6, allDay: true, amenities: ['Security guard', 'CCTV', 'Covered', 'Lift access'], vehicle: ['Car', 'SUV', 'Bike'], demand: 'low', tone: 'navy', verified: true },
  { title: 'Open Courtyard Space', type: 'Open lot', address: 'Sector 35, Chandigarh', location: { lat: 30.7236, lng: 76.7565 }, landmark: 'City Market', pricePerHour: 15, pricePerDay: 90, rating: 4.2, reviewCount: 37, spots: 3, allDay: false, openTime: '06:00', closeTime: '22:00', amenities: ['Open air', 'Easy access'], vehicle: ['Car', 'Bike'], demand: 'low', tone: 'emerald', verified: false },
  { title: 'Office Tower Visitor Bay', type: 'Corporate', address: 'Industrial Area Phase 1, Chandigarh', location: { lat: 30.706, lng: 76.801 }, landmark: 'Orion Hub', pricePerHour: 40, pricePerDay: 240, rating: 4.9, reviewCount: 305, spots: 12, allDay: false, openTime: '08:00', closeTime: '20:00', days: [1, 2, 3, 4, 5], amenities: ['Security guard', 'CCTV', 'Covered', 'EV-ready'], vehicle: ['Car', 'SUV'], demand: 'high', tone: 'blue', verified: true },
  { title: 'Home Garage, Quiet Lane', type: 'Covered garage', address: 'Sector 8, Chandigarh', location: { lat: 30.747, lng: 76.788 }, landmark: 'Rock Garden', pricePerHour: 22, pricePerDay: 130, rating: 4.6, reviewCount: 51, spots: 1, allDay: false, openTime: '09:00', closeTime: '18:00', instantBook: false, amenities: ['Covered', 'Gated'], vehicle: ['Car'], demand: 'medium', tone: 'navy', verified: true },
]

const email = (process.argv[2] || '').trim().toLowerCase()

async function main() {
  if (!email) {
    console.error('Usage: node src/db/seedSpaces.js owner@example.com')
    return 1
  }
  await connectDb()

  const owner = await User.findOne({ email })
  if (!owner) {
    console.error(`No account found for ${email}. Register it first (choose "List my space").`)
    return 1
  }
  if (owner.role !== 'owner') {
    console.error(`${email} is registered as "${owner.role}". Use an account registered as an owner.`)
    return 1
  }

  // The coordinates are approximate points around Chandigarh and Mohali, enough for a map demo.
  let created = 0
  let updated = 0
  for (const sample of SAMPLE) {
    const existing = await Space.findOne({ owner: owner._id, title: sample.title })
    if (existing) {
      // Older runs of this script had no map location or opening hours; bring those spaces up to date.
      existing.set(sample)
      await existing.save()
      updated++
    } else {
      await Space.create({ ...sample, owner: owner._id })
      created++
    }
  }
  console.log(`Done. Added ${created} and refreshed ${updated} sample space(s) for ${email}.`)
  return 0
}

main()
  .then((code) => mongoose.disconnect().finally(() => process.exit(code)))
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
