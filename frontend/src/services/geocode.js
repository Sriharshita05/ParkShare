// Turns an address into coordinates (and back). Free OpenStreetMap Nominatim by default; Mapbox when a token is set.
// Only called when the user presses Search / Find, never on every keystroke (Nominatim's usage policy).
const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN
// Search is biased to India because ParkShare is an Indian service. Change or remove to cover other countries.
const COUNTRY = 'in'

export async function geocode(text) {
  const q = String(text || '').trim()
  if (q.length < 2) return null
  try {
    if (TOKEN) {
      const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json?limit=1&country=${COUNTRY}&access_token=${TOKEN}`)
      if (!res.ok) return null
      const f = (await res.json()).features?.[0]
      return f ? { lat: f.center[1], lng: f.center[0], label: f.place_name } : null
    }
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=${COUNTRY}&q=${encodeURIComponent(q)}`, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return null
    const hit = (await res.json())[0]
    return hit ? { lat: Number(hit.lat), lng: Number(hit.lon), label: hit.display_name } : null
  } catch {
    return null
  }
}

export async function reverseGeocode(lat, lng) {
  try {
    if (TOKEN) {
      const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?limit=1&access_token=${TOKEN}`)
      if (!res.ok) return ''
      return (await res.json()).features?.[0]?.place_name || ''
    }
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`, { headers: { Accept: 'application/json' } })
    if (!res.ok) return ''
    return (await res.json()).display_name || ''
  } catch {
    return ''
  }
}

// Browser location ("use my location"). Resolves { lat, lng } or rejects with the browser's error.
export const getMyPosition = () =>
  new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('unsupported'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    )
  })
