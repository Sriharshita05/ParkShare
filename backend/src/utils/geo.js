// Small geography helpers. Distances use the haversine formula (great-circle distance on a sphere),
// which is accurate to well under 1% at city scale.
const R = 6371000 // Earth radius, metres
const rad = (deg) => (deg * Math.PI) / 180

export const isLat = (n) => Number.isFinite(n) && n >= -90 && n <= 90
export const isLng = (n) => Number.isFinite(n) && n >= -180 && n <= 180

export function distanceMetres(lat1, lng1, lat2, lng2) {
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(a))))
}

// A rectangle that contains the circle of `radiusKm` around a point. Used to let the database
// discard far-away spaces cheaply before the exact distance is computed.
export function boundingBox(lat, lng, radiusKm) {
  const dLat = radiusKm / 111.32
  const dLng = radiusKm / (111.32 * Math.max(0.01, Math.cos(rad(lat))))
  return { minLat: lat - dLat, maxLat: lat + dLat, minLng: lng - dLng, maxLng: lng + dLng }
}
