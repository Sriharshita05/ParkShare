import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Search, Crosshair, MapPinOff, Loader2, X } from 'lucide-react'
import MapView from '../components/parking/MapView'
import SpaceCard from '../components/parking/SpaceCard'
import SpaceCardSkeleton from '../components/parking/SpaceCardSkeleton'
import { searchSpaces } from '../services/api'
import { geocode, getMyPosition } from '../services/geocode'

const sorts = [
  { id: 'best', label: 'Best match' },
  { id: 'distance', label: 'Nearest' },
  { id: 'price', label: 'Cheapest' },
  { id: 'rating', label: 'Top rated' },
]
const radii = [1, 2, 5, 10, 25]
const vehicles = ['Car', 'SUV', 'Bike']
const chips = ['CCTV', 'Covered', 'EV-ready', 'Security guard']
const PRICE_ANY = 100 // slider at its right end means "no price limit"

export default function FindParking() {
  const [params] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const [center, setCenter] = useState(null) // { lat, lng, label } once a place has been found
  const [radiusKm, setRadiusKm] = useState(5)
  const [maxPrice, setMaxPrice] = useState(PRICE_ANY)
  const [vehicle, setVehicle] = useState('')
  const [amenities, setAmenities] = useState([])
  const [sort, setSort] = useState('best')
  const [textQuery, setTextQuery] = useState('') // used only when the place could not be found on the map

  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(true)
  const [locating, setLocating] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [showMap, setShowMap] = useState(false)
  const latest = useRef(0)

  // Re-run the search whenever a filter changes (server-side filtering and distance).
  useEffect(() => {
    const run = ++latest.current
    setLoading(true)
    setError('')
    const timer = setTimeout(() => {
      searchSpaces({
        lat: center?.lat,
        lng: center?.lng,
        radiusKm: center ? radiusKm : undefined,
        maxPrice: maxPrice < PRICE_ANY ? maxPrice : undefined,
        vehicle,
        amenity: amenities,
        sort: center || sort !== 'distance' ? sort : 'best', // "nearest" needs a point to measure from
        q: center ? undefined : textQuery,
      })
        .then((data) => {
          if (run !== latest.current) return
          setResults(data)
          setSelectedId((cur) => (data.some((s) => s.id === cur) ? cur : data[0]?.id ?? null))
        })
        .catch((err) => run === latest.current && setError(err.message || 'Could not load parking spaces.'))
        .finally(() => run === latest.current && setLoading(false))
    }, 250)
    return () => clearTimeout(timer)
  }, [center, radiusKm, maxPrice, vehicle, amenities, sort, textQuery])

  const submit = useCallback(async (text) => {
    const q = text.trim()
    setNotice('')
    if (!q) {
      setCenter(null)
      setTextQuery('')
      return
    }
    setLocating(true)
    const hit = await geocode(q)
    setLocating(false)
    if (hit) {
      setTextQuery('')
      setCenter(hit)
      if (sort === 'best') setSort('distance')
    } else {
      setCenter(null)
      setTextQuery(q)
      setNotice('We could not find that place on the map, so we are showing spaces whose name or address match it.')
    }
  }, [sort])

  // A search typed on the home page arrives as ?q=
  useEffect(() => {
    if (params.get('q')) submit(params.get('q'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const useMyLocation = async () => {
    setLocating(true)
    setNotice('')
    try {
      const p = await getMyPosition()
      setQuery('')
      setTextQuery('')
      setCenter({ ...p, label: 'Your location' })
      if (sort === 'best') setSort('distance')
    } catch {
      setNotice('We could not get your location. Allow location access in your browser, or type a place instead.')
    }
    setLocating(false)
  }

  const clearPlace = () => {
    setQuery('')
    setCenter(null)
    setTextQuery('')
    setNotice('')
  }

  const toggle = (c) => setAmenities((f) => (f.includes(c) ? f.filter((x) => x !== c) : [...f, c]))
  const mappable = results.filter((s) => s.location)
  const filtersOn = maxPrice < PRICE_ANY || vehicle || amenities.length

  return (
    <div className="container-page py-6 lg:py-8">
      <form
        className="card mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-center"
        onSubmit={(e) => {
          e.preventDefault()
          submit(query)
        }}
      >
        <label className="flex flex-1 items-center gap-3 rounded-xl border border-navy-200 bg-surface px-4 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-100">
          <Search className="h-5 w-5 text-brand-600 dark:text-accent" />
          <span className="sr-only">Search destination</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Where are you going? e.g. Sector 17, Chandigarh"
            className="w-full bg-transparent py-3 text-sm focus:outline-none"
          />
          {(query || center) && (
            <button type="button" onClick={clearPlace} aria-label="Clear search" className="rounded p-1 text-navy-400 hover:text-navy-700">
              <X className="h-4 w-4" />
            </button>
          )}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={locating} className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-glow transition hover:bg-brand-700 disabled:opacity-60">
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Search
          </button>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="inline-flex items-center gap-2 rounded-xl border border-navy-200 bg-surface px-4 py-3 text-sm font-semibold text-navy-700 transition hover:border-brand-300 disabled:opacity-60"
          >
            <Crosshair className="h-4 w-4" /> Near me
          </button>
        </div>
      </form>

      <div className="card mb-4 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold text-navy-600">
          Distance: {center ? `within ${radiusKm} km` : 'search a place first'}
          <select
            value={radiusKm}
            onChange={(e) => setRadiusKm(+e.target.value)}
            disabled={!center}
            className="mt-1.5 w-full rounded-xl border border-navy-200 bg-surface px-3 py-2.5 text-sm font-semibold text-navy-700 disabled:opacity-50"
          >
            {radii.map((r) => (
              <option key={r} value={r}>Within {r} km</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-navy-600">
          Price: {maxPrice < PRICE_ANY ? `up to ₹${maxPrice}/hr` : 'any'}
          <input
            type="range"
            min="10"
            max={PRICE_ANY}
            step="5"
            value={maxPrice}
            onChange={(e) => setMaxPrice(+e.target.value)}
            className="mt-3 block w-full accent-brand-600"
            aria-label="Maximum price per hour"
          />
        </label>
        <label className="text-xs font-semibold text-navy-600">
          Vehicle
          <select value={vehicle} onChange={(e) => setVehicle(e.target.value)} className="mt-1.5 w-full rounded-xl border border-navy-200 bg-surface px-3 py-2.5 text-sm font-semibold text-navy-700">
            <option value="">Any vehicle</option>
            {vehicles.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-navy-600">
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="mt-1.5 w-full rounded-xl border border-navy-200 bg-surface px-3 py-2.5 text-sm font-semibold text-navy-700" aria-label="Sort results">
            {sorts.map((s) => (
              <option key={s.id} value={s.id} disabled={s.id === 'distance' && !center}>{s.label}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {chips.map((c) => (
          <button
            key={c}
            onClick={() => toggle(c)}
            aria-pressed={amenities.includes(c)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              amenities.includes(c) ? 'border-brand-600 bg-brand-600 text-white shadow-glow' : 'border-navy-200 bg-surface text-navy-600 hover:border-brand-300'
            }`}
          >
            {c}
          </button>
        ))}
        {filtersOn ? (
          <button
            onClick={() => {
              setMaxPrice(PRICE_ANY)
              setVehicle('')
              setAmenities([])
            }}
            className="text-xs font-semibold text-brand-700 underline dark:text-accent"
          >
            Reset filters
          </button>
        ) : null}
      </div>

      {notice && <p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-400/10 dark:text-amber-200">{notice}</p>}
      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-400/10 dark:text-red-300">{error}</p>}

      <div className="mb-4 flex items-center justify-between lg:hidden">
        <p className="text-sm font-semibold text-navy-700">{results.length} spaces {center ? 'nearby' : 'found'}</p>
        <button onClick={() => setShowMap((v) => !v)} className="rounded-lg border border-navy-200 bg-surface px-3 py-1.5 text-xs font-semibold text-navy-700">
          {showMap ? 'Show list' : 'Show map'}
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,480px)_1fr]">
        <div className={`space-y-3 lg:max-h-[calc(100vh-17rem)] lg:overflow-y-auto lg:pr-2 ${showMap ? 'hidden lg:block' : ''}`}>
          <p className="hidden text-sm font-semibold text-navy-700 lg:block" aria-live="polite">
            {loading ? 'Searching…' : `${results.length} spaces ${center ? `within ${radiusKm} km of ${center.label === 'Your location' ? 'you' : 'your search'}` : 'found'}`}
          </p>
          {loading && [0, 1, 2].map((i) => <SpaceCardSkeleton key={i} />)}
          {!loading && !error && results.length === 0 && (
            <div className="card flex flex-col items-center p-10 text-center">
              <MapPinOff className="h-10 w-10 text-navy-300" />
              <h3 className="mt-3 font-bold text-navy-900">No spaces match</h3>
              <p className="mt-1 text-sm text-navy-500">
                {center ? 'Try a bigger distance, a higher price limit or fewer filters.' : 'Try another place, a higher price limit or fewer filters.'}
              </p>
            </div>
          )}
          {!loading && results.map((s) => <SpaceCard key={s.id} space={s} selected={s.id === selectedId} onSelect={setSelectedId} />)}
        </div>
        <div className={`${showMap ? '' : 'hidden'} lg:block`}>
          <MapView
            spaces={mappable}
            selectedId={selectedId}
            onSelect={setSelectedId}
            center={center}
            radiusKm={center ? radiusKm : 0}
            className="h-[460px] lg:sticky lg:top-24 lg:h-[calc(100vh-17rem)]"
          />
        </div>
      </div>
    </div>
  )
}
