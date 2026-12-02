import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, BadgeCheck, Clock, Car, MapPin, ShieldCheck, Check, Navigation, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import Rating from '../components/ui/Rating'
import MapView from '../components/parking/MapView'
import { directionsUrl } from '../components/parking/leafletBase'
import { useAuth } from '../context/AuthContext'
import { ApiError, getSpace, getReviews, getAvailability, createBooking, photoUrl } from '../services/api'
import { rupees, PLATFORM_FEE_RATE, istDate, istInstant, time12, weekdayOf } from '../utils/format'

const durations = [
  { id: 1, hours: 1 },
  { id: 2, hours: 2 },
  { id: 4, hours: 4 },
  { id: 8, hours: 8 },
  { id: 'day', hours: 24 },
]

export default function SpaceDetails() {
  const { t } = useTranslation()
  const durationLabel = (d) => (d.id === 'day' ? t('time.fullDay') : t('time.hours', { count: d.hours }))
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, ready } = useAuth()
  const [space, setSpace] = useState(null)
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [duration, setDuration] = useState(durations[1])
  const [vehicle, setVehicle] = useState('Car')
  const [booking, setBooking] = useState(false)
  const [error, setError] = useState('')
  const [date, setDate] = useState(() => istDate(0))
  const [avail, setAvail] = useState(null) // availability of `date`: { slots: [...], spots, ... }
  const [availError, setAvailError] = useState('')
  const [start, setStart] = useState('') // chosen start time 'HH:MM'
  const [photoIdx, setPhotoIdx] = useState(0)

  // Guests can browse, but only logged-in drivers and owners can book. The admin cannot.
  const isGuest = ready && !user
  const isAdmin = user?.role === 'admin'

  useEffect(() => {
    setLoading(true)
    Promise.all([getSpace(id), getReviews(id)]).then(([s, r]) => {
      setSpace(s)
      setReviews(r)
      setLoading(false)
    })
  }, [id])

  const loadAvailability = () => {
    if (!space) return Promise.resolve()
    setAvailError('')
    return getAvailability(space.id, date)
      .then(setAvail)
      .catch((err) => {
        setAvail(null)
        setAvailError(err.message || t('space.availabilityError', 'Could not load the available times.'))
      })
  }
  useEffect(() => {
    setAvail(null)
    setStart('')
    loadAvailability()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [space?.id, date])

  // A start time is allowed when every half hour from it to the end of the booking is open and has a free spot.
  const startable = useMemo(() => {
    const ok = {}
    if (!avail) return ok
    const need = duration.hours * 2
    const now = Date.now()
    avail.slots.forEach((slot, i) => {
      if (!slot.open || slot.taken >= avail.spots) return
      if (istInstant(date, slot.time) < now - 5 * 60_000) return
      if (i + need > 48 && !avail.allDay) return // cannot run past midnight; the server checks the next day for 24-hour spaces
      for (let k = i; k < Math.min(i + need, 48); k++) {
        if (!avail.slots[k].open || avail.slots[k].taken >= avail.spots) return
      }
      ok[slot.time] = true
    })
    return ok
  }, [avail, duration, date])

  useEffect(() => {
    if (start && !startable[start]) setStart('')
  }, [startable, start])

  const price = useMemo(() => {
    if (!space) return { base: 0, fee: 0, total: 0 }
    const base = duration.id === 'day' ? space.pricePerDay : space.pricePerHour * duration.hours
    const fee = Math.round(base * PLATFORM_FEE_RATE)
    return { base, fee, total: base + fee }
  }, [space, duration])

  // Send the visitor to login and bring them back to this page afterwards.
  const goToLogin = () => navigate('/auth', { state: { from: location.pathname } })

  const confirm = async () => {
    if (!ready) return
    if (!user) {
      goToLogin()
      return
    }
    if (isAdmin) {
      setError(t('space.adminCannotBook'))
      return
    }
    if (!start) {
      setError(t('space.pickTimeFirst', 'Please choose a start time.'))
      return
    }

    setBooking(true)
    setError('')
    try {
      // Payment (Razorpay test mode) will be opened here in a later phase.
      const b = await createBooking({ spaceId: space.id, startTime: new Date(istInstant(date, start)).toISOString(), hours: duration.hours, vehicle })
      navigate('/bookings', { state: { justBooked: b.id, status: b.status } })
    } catch (err) {
      // The server rejected the saved login (expired or invalid): ask the user to log in again.
      if (err instanceof ApiError && err.status === 401) {
        goToLogin()
        return
      }
      setError(err instanceof ApiError && err.message ? err.message : t('common.somethingWrong'))
      if (err instanceof ApiError && err.status === 409) loadAvailability() // someone else got the slot: show what is free now
      setBooking(false)
    }
  }

  if (loading) {
    return (
      <div className="container-page grid animate-pulse gap-6 py-10 lg:grid-cols-[1fr_380px]">
        <div className="card h-96" />
        <div className="card h-96" />
      </div>
    )
  }

  if (!space) {
    return (
      <div className="container-page py-24 text-center">
        <h1 className="text-2xl font-bold">{t('space.notFound')}</h1>
        <Button to="/find" className="mt-6">{t('space.backToSearch')}</Button>
      </div>
    )
  }

  return (
    <div className="container-page py-8">
      <Link to="/find" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-brand-700 dark:hover:text-accent">
        <ArrowLeft className="h-4 w-4" /> {t('space.backToResults')}
      </Link>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_390px]">
        <div className="space-y-6">
          <section className="card overflow-hidden">
            <Gallery space={space} idx={photoIdx} setIdx={setPhotoIdx} typeLabel={t(`spaceTypes.${space.type}`, space.type)} />
            <div className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-extrabold text-navy-900">{space.title}</h1>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-navy-500">
                    <MapPin className="h-4 w-4 shrink-0" /> {space.address}{space.landmark ? ` · ${space.landmark}` : ''}
                  </p>
                </div>
                <Rating value={space.rating} count={space.reviews} size="md" />
              </div>
              <dl className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  [t('space.price'), t('space.perHour', { price: rupees(space.pricePerHour) })],
                  [t('space.available'), space.window === '24 hours' ? t('space.allDay') : space.window],
                  [t('space.spaceLabel'), t('space.cars', { count: space.spots })],
                  [t('space.dailyRate'), rupees(space.pricePerDay)],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-navy-50 p-3">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">{k}</dt>
                    <dd className="mt-1 text-sm font-bold text-navy-900">{v}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-6 flex flex-wrap gap-2">
                {space.amenities.map((a) => (
                  <Badge key={a} tone="navy" icon={Check}>{t(`amenities.${a}`, a)}</Badge>
                ))}
              </div>
            </div>
          </section>

          {space.location && (
            <section className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
                <h2 className="text-lg font-bold">{t('space.location', 'Location')}</h2>
                <a
                  href={directionsUrl(space.location.lat, space.location.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-navy-200 bg-surface px-3 py-1.5 text-sm font-semibold text-navy-700 transition hover:border-brand-300 hover:text-brand-700 dark:hover:text-accent"
                >
                  <Navigation className="h-4 w-4" /> {t('space.directions', 'Get directions')}
                </a>
              </div>
              <MapView spaces={[space]} selectedId={space.id} interactive className="h-64 !rounded-none !border-x-0 !border-b-0 !shadow-none" />
            </section>
          )}

          <section className="card p-6">
            <h2 className="text-lg font-bold">{t('space.hostedBy')}</h2>
            <div className="mt-4 flex items-center gap-4">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-ink-800 font-bold text-white">
                {space.owner.name[0]}
              </span>
              <div>
                <p className="font-semibold text-navy-900">{space.owner.name}</p>
                {space.owner.verified ? (
                  <Badge tone="green" icon={BadgeCheck}>{t('space.verifiedOwner')}</Badge>
                ) : (
                  <Badge tone="amber">{t('space.pendingVerification')}</Badge>
                )}
              </div>
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-lg font-bold">{t('space.reviews')}</h2>
            <ul className="mt-4 divide-y divide-navy-50">
              {reviews.map((r) => (
                <li key={r.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-navy-900">{r.name}</span>
                    <span className="text-xs text-navy-400">{r.when}</span>
                  </div>
                  <div className="mt-1"><Rating value={r.rating} /></div>
                  <p className="mt-2 text-sm leading-relaxed text-navy-600">{r.text}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Booking panel */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-6 shadow-card">
            <div className="flex items-end justify-between">
              <h2 className="text-lg font-bold">{t('space.bookThisSpace')}</h2>
              <span className="font-display text-2xl font-extrabold text-brand-700 dark:text-accent">
                {rupees(space.pricePerHour)}<span className="text-sm font-medium text-navy-500">{t('space.perHour', { price: '' })}</span>
              </span>
            </div>

            <div className="mt-5">
              <label htmlFor="date" className="label">{t('space.date', 'Date')}</label>
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-navy-400" />
                <input
                  id="date"
                  type="date"
                  className="input"
                  value={date}
                  min={istDate(0)}
                  max={istDate(30)}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                />
              </div>
            </div>

            <fieldset className="mt-5">
              <legend className="label">{t('space.duration')}</legend>
              <div className="grid grid-cols-3 gap-2">
                {durations.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDuration(d)}
                    aria-pressed={duration.id === d.id}
                    className={`rounded-xl border px-2 py-2.5 text-sm font-semibold transition ${
                      duration.id === d.id
                        ? 'border-brand-600 bg-brand-50 text-brand-700 dark:text-accent ring-2 ring-brand-200'
                        : 'border-navy-200 text-navy-700 hover:border-brand-300'
                    }`}
                  >
                    {durationLabel(d)}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-5">
              <legend className="label">{t('space.startTime', 'Start time')}</legend>
              <SlotGrid avail={avail} error={availError} startable={startable} start={start} setStart={setStart} date={date} days={space.days} t={t} />
              {start && (
                <p className="mt-2 text-xs font-semibold text-brand-700 dark:text-accent">
                  {time12(start)} → {endText(date, start, duration.hours)}
                </p>
              )}
            </fieldset>

            <div className="mt-5">
              <label htmlFor="vehicle" className="label">{t('space.vehicle')}</label>
              <select id="vehicle" className="input" value={vehicle} onChange={(e) => setVehicle(e.target.value)}>
                {space.vehicle.map((v) => <option key={v} value={v}>{t(`vehicles.${v}`, v)}</option>)}
              </select>
            </div>

            <dl className="mt-6 space-y-2.5 border-t border-navy-100 pt-5 text-sm">
              <div className="flex justify-between text-navy-600">
                <dt>{t('space.parkingFor', { duration: durationLabel(duration) })}</dt><dd className="font-semibold text-navy-900">{rupees(price.base)}</dd>
              </div>
              <div className="flex justify-between text-navy-600">
                <dt>{t('space.platformFee', { percent: Math.round(PLATFORM_FEE_RATE * 100) })}</dt><dd className="font-semibold text-navy-900">{rupees(price.fee)}</dd>
              </div>
              <div className="flex justify-between border-t border-dashed border-navy-200 pt-3 text-base">
                <dt className="font-bold">{t('space.total')}</dt><dd className="font-display text-xl font-extrabold text-navy-900">{rupees(price.total)}</dd>
              </div>
            </dl>

            {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-400/10 dark:text-red-300">{error}</p>}

            <Button size="lg" className="mt-5 w-full" onClick={confirm} loading={booking}>
              {booking
                ? t('space.confirming')
                : isGuest
                  ? t('space.loginToBook')
                  : space.instantBook
                    ? t('space.bookNow', { amount: rupees(price.total) })
                    : t('space.requestNow', { amount: rupees(price.total), defaultValue: 'Request to book · {{amount}}' })}
            </Button>
            {isGuest && (
              <p className="mt-3 text-center text-xs text-navy-500">
                {t('space.browseNote')}
              </p>
            )}
            <p className="mt-3 text-center text-xs text-navy-500">
              {space.instantBook
                ? t('space.instantNote', 'Instant booking: confirmed as soon as you book.')
                : t('space.approvalNote', 'The owner approves each request. Track it in My bookings.')}
            </p>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-navy-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> {t('space.secureCheckout')}
            </p>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-navy-400">
              <Clock className="h-3.5 w-3.5" /> {t('space.freeCancel')}
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
const endText = (date, start, hours) => {
  const end = new Date(istInstant(date, start) + hours * 3600_000 + 5.5 * 3600_000)
  const hhmm = `${String(end.getUTCHours()).padStart(2, '0')}:${String(end.getUTCMinutes()).padStart(2, '0')}`
  const sameDay = end.toISOString().slice(0, 10) === date
  return `${time12(hhmm)}${sameDay ? '' : ' (+1 day)'}`
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function SlotGrid({ avail, error, startable, start, setStart, date, days, t }) {
  if (error) return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-400/10 dark:text-red-300">{error}</p>
  if (!avail) return <div className="grid animate-pulse grid-cols-4 gap-2" aria-label="Loading times">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-9 rounded-lg bg-navy-100" />)}</div>

  const openSlots = avail.slots.filter((s) => s.open)
  if (openSlots.length === 0) {
    const open = (days || []).map((d) => DAY_NAMES[d]).join(', ')
    return (
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-400/10 dark:text-amber-200">
        {t('space.closedDay', { defaultValue: 'This space is closed on {{day}}.', day: DAY_NAMES[weekdayOf(date)] })}
        {open ? ` ${t('space.opensOn', { defaultValue: 'It is open on {{days}}.', days: open })}` : ''}
      </p>
    )
  }
  const anyFree = openSlots.some((s) => startable[s.time])
  return (
    <>
      <div className="grid max-h-52 grid-cols-4 gap-2 overflow-y-auto pr-1" role="group" aria-label="Start times">
        {openSlots.map((slot) => {
          const free = Boolean(startable[slot.time])
          const full = slot.taken >= avail.spots
          return (
            <button
              key={slot.time}
              type="button"
              disabled={!free}
              onClick={() => setStart(slot.time)}
              aria-pressed={start === slot.time}
              title={full ? t('space.slotTaken', 'Already booked') : undefined}
              className={`rounded-lg border px-1 py-2 text-xs font-semibold transition ${
                start === slot.time
                  ? 'border-brand-600 bg-brand-600 text-white shadow-glow'
                  : free
                    ? 'border-navy-200 text-navy-700 hover:border-brand-300'
                    : `cursor-not-allowed border-navy-100 bg-navy-50 text-navy-300 ${full ? 'line-through' : ''}`
              }`}
            >
              {time12(slot.time).replace(':00 ', ' ')}
            </button>
          )
        })}
      </div>
      {!anyFree && <p className="mt-2 text-xs text-navy-500">{t('space.noSlots', 'No free start times for this length on this day. Try another date or a shorter time.')}</p>}
    </>
  )
}

function Gallery({ space, idx, setIdx, typeLabel }) {
  const count = space.photoCount || 0
  const src = photoUrl(space, idx)
  return (
    <div className="relative">
      {src ? (
        <img src={src} alt={space.title} className="h-56 w-full object-cover sm:h-80" />
      ) : (
        <div className="scheme-light relative flex h-56 items-center justify-center bg-gradient-to-br from-ink-800 to-ink-900 sm:h-72">
          <div className="dot-grid absolute inset-0 opacity-20 invert" />
          <div className="relative flex h-28 w-48 items-end justify-center rounded-t-2xl border-x-4 border-t-4 border-white/30 bg-white/5 pb-3">
            <Car className="h-14 w-14 text-white" />
          </div>
        </div>
      )}
      <span className="absolute left-4 top-4 rounded-full bg-surface/90 px-3 py-1 text-xs font-bold text-navy-800">{typeLabel}</span>
      {count > 1 && (
        <>
          <button type="button" onClick={() => setIdx((idx - 1 + count) % count)} aria-label="Previous photo" className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-surface/90 p-2 text-navy-800 shadow-soft hover:bg-surface">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => setIdx((idx + 1) % count)} aria-label="Next photo" className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-surface/90 p-2 text-navy-800 shadow-soft hover:bg-surface">
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
            {Array.from({ length: count }, (_, i) => (
              <button key={i} type="button" onClick={() => setIdx(i)} aria-label={`Photo ${i + 1}`} aria-current={i === idx} className={`h-2 rounded-full transition-all ${i === idx ? 'w-5 bg-white' : 'w-2 bg-white/60'}`} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
