import { useMemo, useRef, useState } from 'react'
import { X, ImagePlus, Trash2, Loader2 } from 'lucide-react'
import Button from '../ui/Button'
import LocationPicker from '../parking/LocationPicker'
import { createSpace, updateSpace, photoUrl } from '../../services/api'
import { compressImage } from '../../utils/image'

const TYPES = ['Covered garage', 'Driveway', 'Basement', 'Open lot', 'Corporate']
const VEHICLES = ['Car', 'SUV', 'Bike']
const AMENITIES = ['CCTV', 'Covered', 'Gated', 'EV-ready', 'Easy access', 'Security guard', 'Lift access', 'Open air']
const DAYS = [['Mon', 1], ['Tue', 2], ['Wed', 3], ['Thu', 4], ['Fri', 5], ['Sat', 6], ['Sun', 0]]
const MAX_PHOTOS = 5
const MAX_PHOTO_BYTES = 1.4 * 1024 * 1024 // the server allows 1.5 MB per photo

const empty = {
  title: '', type: 'Covered garage', address: '', landmark: '', location: null,
  pricePerHour: '', pricePerDay: '', spots: 1, vehicle: ['Car'], amenities: [],
  allDay: true, openTime: '08:00', closeTime: '20:00', days: [0, 1, 2, 3, 4, 5, 6], instantBook: true,
}

const fromSpace = (s) => ({
  title: s.title, type: s.type, address: s.address, landmark: s.landmark || '', location: s.location,
  pricePerHour: s.pricePerHour, pricePerDay: s.pricePerDay, spots: s.spots, vehicle: s.vehicle, amenities: s.amenities,
  allDay: s.allDay, openTime: s.openTime || '08:00', closeTime: s.closeTime || '20:00', days: s.days, instantBook: s.instantBook,
  addressEdited: true, // keep the saved address when the pin is moved
})

const toggleIn = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

// Add or edit a parking space. `space` is the existing space when editing, null when adding.
export default function SpaceForm({ space, onClose, onSaved }) {
  const editing = Boolean(space)
  const [form, setForm] = useState(space ? fromSpace(space) : empty)
  const [dayPriceTouched, setDayPriceTouched] = useState(editing)
  const [keep, setKeep] = useState(() => Array.from({ length: space?.photoCount || 0 }, (_, i) => i)) // indexes of saved photos to keep
  const [added, setAdded] = useState([]) // new photos: { id, dataUrl }
  const [photoError, setPhotoError] = useState('')
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [tried, setTried] = useState(false)
  const fileInput = useRef(null)

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const num = (k) => (e) => set(k, e.target.value)

  const problems = useMemo(() => {
    const p = {}
    if (form.title.trim().length < 3) p.title = 'Give the space a name (at least 3 letters).'
    if (!form.address.trim()) p.address = 'Enter the address.'
    if (!form.location) p.location = 'Place the pin on the map so drivers can find you.'
    if (!(Number(form.pricePerHour) > 0)) p.pricePerHour = 'Enter a price per hour.'
    if (!(Number(form.pricePerDay) > 0)) p.pricePerDay = 'Enter a price for a full day.'
    if (!(Number(form.spots) >= 1)) p.spots = 'At least 1.'
    if (form.vehicle.length === 0) p.vehicle = 'Choose at least one vehicle type.'
    if (!form.allDay && form.openTime >= form.closeTime) p.hours = 'Closing time must be after opening time.'
    if (form.days.length === 0) p.days = 'Choose at least one day.'
    return p
  }, [form])

  const addFiles = async (fileList) => {
    setPhotoError('')
    const files = [...fileList]
    const room = MAX_PHOTOS - keep.length - added.length
    if (files.length > room) setPhotoError(`You can have up to ${MAX_PHOTOS} photos. ${room > 0 ? `Only the first ${room} were added.` : ''}`)
    setReading(true)
    const next = []
    for (const file of files.slice(0, Math.max(room, 0))) {
      try {
        let dataUrl = await compressImage(file)
        if (dataUrl.length * 0.75 > MAX_PHOTO_BYTES) dataUrl = await compressImage(file, { maxSide: 1000, quality: 0.7 })
        next.push({ id: `${Date.now()}-${next.length}`, dataUrl })
      } catch (err) {
        setPhotoError(err.message)
      }
    }
    setAdded((a) => [...a, ...next])
    setReading(false)
    if (fileInput.current) fileInput.current.value = ''
  }

  const submit = async (e) => {
    e.preventDefault()
    setTried(true)
    if (Object.keys(problems).length) return
    setSaving(true)
    setError('')
    const payload = {
      title: form.title.trim(), type: form.type, address: form.address.trim(), landmark: form.landmark.trim(),
      location: form.location, pricePerHour: Number(form.pricePerHour), pricePerDay: Number(form.pricePerDay),
      spots: Number(form.spots), vehicle: form.vehicle, amenities: form.amenities, instantBook: form.instantBook,
      allDay: form.allDay, days: form.days,
      ...(form.allDay ? {} : { openTime: form.openTime, closeTime: form.closeTime }),
    }
    if (added.length) payload.addPhotos = added.map((a) => a.dataUrl)
    if (editing) {
      const removed = Array.from({ length: space.photoCount || 0 }, (_, i) => i).filter((i) => !keep.includes(i))
      if (removed.length) payload.removePhotos = removed
    }
    try {
      const saved = editing ? await updateSpace(space.id, payload) : await createSpace(payload)
      onSaved(saved, editing)
    } catch (err) {
      setError(err.message || 'Could not save the space. Please try again.')
      setSaving(false)
    }
  }

  const err = (k) => (tried && problems[k] ? <p className="mt-1 text-xs text-red-600 dark:text-red-300">{problems[k]}</p> : null)
  const chip = (on) => `rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-navy-200 bg-surface text-navy-600 hover:border-brand-300'}`
  const photoCount = keep.length + added.length

  return (
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-ink-950/50 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={editing ? 'Edit space' : 'List a new space'}>
      {/* min-h-full + flex keeps a tall form fully scrollable (centering it directly would cut off its top) */}
      <div className="flex min-h-full items-start justify-center p-4 sm:items-center">
      <form onSubmit={submit} noValidate className="card my-4 w-full max-w-2xl animate-fade-up p-6 shadow-lift">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{editing ? 'Edit parking space' : 'List a new space'}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-navy-50" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="sp-title">Space name</label>
              <input id="sp-title" className="input" value={form.title} onChange={num('title')} maxLength={80} placeholder="e.g. Covered garage bay" />
              {err('title')}
            </div>
            <div>
              <label className="label" htmlFor="sp-type">Type of space</label>
              <select id="sp-type" className="input" value={form.type} onChange={num('type')}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            </div>
            <div>
              <label className="label" htmlFor="sp-spots">Number of cars it fits</label>
              <input id="sp-spots" type="number" min="1" max="500" className="input" value={form.spots} onChange={num('spots')} />
              {err('spots')}
            </div>
          </div>

          <div>
            <p className="label">Location</p>
            <LocationPicker
              value={form.location}
              onChange={(loc) => set('location', loc)}
              onAddress={(a) => setForm((f) => (f.address.trim() && f.addressEdited ? f : { ...f, address: a.slice(0, 160) }))}
              initialQuery={space?.address || ''}
            />
            {err('location')}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="sp-addr">Address (shown to drivers)</label>
              <input id="sp-addr" className="input" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value, addressEdited: true }))} maxLength={160} placeholder="Street, sector or area" />
              {err('address')}
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="sp-land">Landmark (optional)</label>
              <input id="sp-land" className="input" value={form.landmark} onChange={num('landmark')} maxLength={80} placeholder="e.g. Opposite the metro station" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="sp-ph">Price per hour (₹)</label>
              <input
                id="sp-ph" type="number" min="1" className="input" value={form.pricePerHour}
                onChange={(e) => setForm((f) => ({ ...f, pricePerHour: e.target.value, pricePerDay: dayPriceTouched ? f.pricePerDay : e.target.value ? Math.round(Number(e.target.value) * 6) : '' }))}
              />
              {err('pricePerHour')}
            </div>
            <div>
              <label className="label" htmlFor="sp-pd">Price for a full day (₹)</label>
              <input id="sp-pd" type="number" min="1" className="input" value={form.pricePerDay} onChange={(e) => { setDayPriceTouched(true); set('pricePerDay', e.target.value) }} />
              {err('pricePerDay')}
            </div>
          </div>

          <fieldset>
            <legend className="label">Vehicles you accept</legend>
            <div className="flex flex-wrap gap-2">
              {VEHICLES.map((v) => (
                <button key={v} type="button" aria-pressed={form.vehicle.includes(v)} onClick={() => set('vehicle', toggleIn(form.vehicle, v))} className={chip(form.vehicle.includes(v))}>{v}</button>
              ))}
            </div>
            {err('vehicle')}
          </fieldset>

          <fieldset>
            <legend className="label">When is it available?</legend>
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={form.allDay} onClick={() => set('allDay', true)} className={chip(form.allDay)}>24 hours</button>
              <button type="button" aria-pressed={!form.allDay} onClick={() => set('allDay', false)} className={chip(!form.allDay)}>Set opening hours</button>
            </div>
            {!form.allDay && (
              <div className="mt-3 grid grid-cols-2 gap-4">
                <div><label className="label" htmlFor="sp-open">Opens</label><input id="sp-open" type="time" step="1800" className="input" value={form.openTime} onChange={num('openTime')} /></div>
                <div><label className="label" htmlFor="sp-close">Closes</label><input id="sp-close" type="time" step="1800" className="input" value={form.closeTime} onChange={num('closeTime')} /></div>
              </div>
            )}
            {err('hours')}
            <p className="label mt-4">Days</p>
            <div className="flex flex-wrap gap-2">
              {DAYS.map(([name, n]) => (
                <button key={n} type="button" aria-pressed={form.days.includes(n)} onClick={() => set('days', toggleIn(form.days, n))} className={chip(form.days.includes(n))}>{name}</button>
              ))}
            </div>
            {err('days')}
          </fieldset>

          <fieldset>
            <legend className="label">Amenities</legend>
            <div className="flex flex-wrap gap-2">
              {AMENITIES.map((a) => (
                <button key={a} type="button" aria-pressed={form.amenities.includes(a)} onClick={() => set('amenities', toggleIn(form.amenities, a))} className={chip(form.amenities.includes(a))}>{a}</button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">How should bookings be accepted?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {[[true, 'Instant booking', 'Drivers are confirmed straight away.'], [false, 'I approve each request', 'You confirm or decline. The time is held meanwhile.']].map(([val, title, text]) => (
                <label key={String(val)} className={`flex cursor-pointer gap-3 rounded-xl border p-3 text-sm ${form.instantBook === val ? 'border-brand-600 bg-brand-50' : 'border-navy-200'}`}>
                  <input type="radio" name="instant" className="mt-1 accent-brand-600" checked={form.instantBook === val} onChange={() => set('instantBook', val)} />
                  <span><span className="block font-semibold text-navy-900">{title}</span><span className="text-xs text-navy-500">{text}</span></span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="label">Photos ({photoCount}/{MAX_PHOTOS})</legend>
            <div className="flex flex-wrap gap-3">
              {keep.map((i) => (
                <Thumb key={`k${i}`} src={photoUrl(space, i)} onRemove={() => setKeep((k) => k.filter((x) => x !== i))} />
              ))}
              {added.map((a) => (
                <Thumb key={a.id} src={a.dataUrl} onRemove={() => setAdded((list) => list.filter((x) => x.id !== a.id))} />
              ))}
              {photoCount < MAX_PHOTOS && (
                <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-navy-200 text-xs font-semibold text-navy-500 transition hover:border-brand-400 hover:text-brand-700">
                  {reading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                  Add photo
                  <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => addFiles(e.target.files)} />
                </label>
              )}
            </div>
            {photoError && <p role="alert" className="mt-2 text-xs text-red-600 dark:text-red-300">{photoError}</p>}
            <p className="mt-2 text-xs text-navy-500">Photos get drivers to book. They are shrunk automatically before upload.</p>
          </fieldset>
        </div>

        {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-400/10 dark:text-red-300">{error}</p>}
        {tried && Object.keys(problems).length > 0 && <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">Please fix the highlighted fields.</p>}

        <div className="mt-6 flex gap-3">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>Cancel</Button>
          <Button type="submit" className="flex-1" loading={saving} disabled={reading}>{editing ? 'Save changes' : 'Publish listing'}</Button>
        </div>
      </form>
      </div>
    </div>
  )
}

function Thumb({ src, onRemove }) {
  return (
    <div className="relative h-24 w-24 overflow-hidden rounded-xl border border-navy-100">
      <img src={src} alt="" className="h-full w-full object-cover" />
      <button type="button" onClick={onRemove} aria-label="Remove photo" className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80">
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
