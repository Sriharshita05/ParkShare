import { useEffect, useRef, useState } from 'react'
import { Search, Crosshair, MapPin, Loader2 } from 'lucide-react'
import { L, makeTileLayer, dotIcon, DEFAULT_VIEW, MAPBOX_TOKEN } from './leafletBase'
import Button from '../ui/Button'
import useTheme from '../../hooks/useTheme'
import { geocode, reverseGeocode, getMyPosition } from '../../services/geocode'

// Lets an owner pin the space on a map: search an address, use their location, or click / drag the pin.
//   value     { lat, lng } or null
//   onChange  ({ lat, lng }) => void
//   onAddress (text) => void   called with the street address found for the pin (to fill the address field)
export default function LocationPicker({ value, onChange, onAddress, initialQuery = '' }) {
  const box = useRef(null)
  const map = useRef(null)
  const tiles = useRef(null)
  const pin = useRef(null)
  const theme = useTheme()
  const cb = useRef({ onChange, onAddress })
  cb.current = { onChange, onAddress }
  const [query, setQuery] = useState(initialQuery)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const place = (lat, lng, { zoom, lookup = true } = {}) => {
    const m = map.current
    if (!m) return
    if (!pin.current) {
      pin.current = L.marker([lat, lng], { icon: dotIcon('pick'), draggable: true, keyboard: true, title: 'Drag to adjust' }).addTo(m)
      pin.current.on('dragend', () => {
        const p = pin.current.getLatLng()
        update(p.lat, p.lng)
      })
    } else pin.current.setLatLng([lat, lng])
    if (zoom) m.setView([lat, lng], zoom)
    cb.current.onChange({ lat: +lat.toFixed(6), lng: +lng.toFixed(6) })
    if (lookup) reverseGeocode(lat, lng).then((a) => a && cb.current.onAddress?.(a))
  }
  const update = (lat, lng) => place(lat, lng)

  useEffect(() => {
    const m = L.map(box.current, { scrollWheelZoom: false }).setView(value ? [value.lat, value.lng] : DEFAULT_VIEW.center, value ? 16 : DEFAULT_VIEW.zoom)
    map.current = m
    m.on('click', (e) => place(e.latlng.lat, e.latlng.lng))
    if (value) place(value.lat, value.lng, { lookup: false })
    const resize = new ResizeObserver(() => m.invalidateSize())
    resize.observe(box.current)
    return () => {
      resize.disconnect()
      m.remove()
      map.current = pin.current = tiles.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!map.current) return
    tiles.current?.remove()
    tiles.current = makeTileLayer(theme).addTo(map.current)
    tiles.current.bringToBack()
  }, [theme])

  const search = async () => {
    if (query.trim().length < 2) return
    setBusy(true)
    setNote('')
    const hit = await geocode(query)
    setBusy(false)
    if (!hit) return setNote('We could not find that place. Try a nearby landmark, or click on the map.')
    place(hit.lat, hit.lng, { zoom: 17, lookup: false })
    cb.current.onAddress?.(hit.label)
  }

  const locate = async () => {
    setBusy(true)
    setNote('')
    try {
      const p = await getMyPosition()
      place(p.lat, p.lng, { zoom: 17 })
    } catch {
      setNote('Location is blocked. Allow it in your browser, or search for the address.')
    }
    setBusy(false)
  }

  return (
    <div>
      <div className="flex gap-2">
        <label className="flex flex-1 items-center gap-2 rounded-xl border border-navy-200 bg-surface px-3 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
          <Search className="h-4 w-4 text-brand-600 dark:text-accent" />
          <span className="sr-only">Search for the address</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                search()
              }
            }}
            placeholder="Search the address to place the pin"
            className="w-full bg-transparent py-2.5 text-sm focus:outline-none"
          />
        </label>
        <Button type="button" variant="secondary" size="sm" onClick={search} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Find'}
        </Button>
        <Button type="button" variant="secondary" size="sm" onClick={locate} disabled={busy} aria-label="Use my current location" title="Use my current location">
          <Crosshair className="h-4 w-4" />
        </Button>
      </div>
      <div className={`mt-2 h-64 overflow-hidden rounded-xl border border-navy-100 ${MAPBOX_TOKEN ? 'ps-mapbox' : ''}`}>
        <div ref={box} className="h-full w-full" role="application" aria-label="Map: click to place the pin" />
      </div>
      <p className="mt-2 flex items-center gap-1.5 text-xs text-navy-500" aria-live="polite">
        <MapPin className="h-3.5 w-3.5" />
        {note || (value ? `Pinned at ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}. Drag the pin to fine-tune.` : 'Click the map, search an address, or use your location to place the pin.')}
      </p>
    </div>
  )
}
