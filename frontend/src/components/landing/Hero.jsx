import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { Search, MapPin, Crosshair, ShieldCheck, Zap, Headphones, Clock, Users, Star } from 'lucide-react'

// Turns coordinates into a place name the search can match, using OpenStreetMap's free reverse-geocoder.
async function placeNameFor(lat, lon) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=en&lat=${lat}&lon=${lon}`
  const res = await fetch(url)
  if (!res.ok) throw new Error('geocode')
  const { address = {} } = await res.json()
  return (
    address.suburb || address.neighbourhood || address.city_district || address.village ||
    address.town || address.city || address.state_district || ''
  )
}

export default function Hero() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [locating, setLocating] = useState(false)
  const [locError, setLocError] = useState('')
  const navigate = useNavigate()

  const submit = (e) => {
    e.preventDefault()
    navigate(`/find?q=${encodeURIComponent(query.trim())}`)
  }

  const detect = () => {
    setLocError('')
    if (!('geolocation' in navigator)) {
      setLocError(t('hero.locationUnsupported'))
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const name = await placeNameFor(coords.latitude, coords.longitude)
          if (name) setQuery(name)
          else setLocError(t('hero.locationFailed'))
        } catch {
          setLocError(t('hero.locationFailed'))
        } finally {
          setLocating(false)
        }
      },
      (err) => {
        setLocError(err.code === 1 ? t('hero.locationDenied') : t('hero.locationFailed'))
        setLocating(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    )
  }

  const trust = [
    { icon: ShieldCheck, text: t('hero.secure') },
    { icon: Zap, text: t('hero.instant') },
    { icon: Headphones, text: t('hero.support') },
  ]
  const stats = [
    { icon: Clock, value: t('hero.stat1Value'), label: t('hero.stat1Label') },
    { icon: Users, value: t('hero.stat2Value'), label: t('hero.stat2Label') },
    { icon: Star, value: t('hero.stat3Value'), label: t('hero.stat3Label'), filled: true },
  ]

  return (
    // The section starts under the (transparent) floating navbar so the background is one continuous surface.
    <section className="relative -mt-[72px] overflow-hidden pt-[72px]">
      {/* Soft mint shapes behind the whole hero (decorative) */}
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 hidden h-[34rem] w-[46rem] rounded-[50%] bg-brand-100/70 lg:block" style={{ borderRadius: '60% 40% 55% 45% / 55% 60% 40% 45%' }} />
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-1/3 hidden h-96 w-96 rounded-full bg-brand-100/40 blur-3xl lg:block" />

      <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-7 pb-24 pt-8 sm:px-9 lg:grid-cols-[45fr_55fr] lg:gap-8 lg:px-11 lg:pb-28 lg:pt-10">
        {/* Text + search */}
        <div className="animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-100/80 px-3.5 py-1.5 text-sm font-medium text-brand-700 dark:text-accent">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-accent" aria-hidden="true" />
            {t('hero.badge')}
          </span>

          <h1 className="mt-4 text-[2.5rem] font-bold leading-[1.08] text-navy-900 sm:text-5xl lg:text-[3.5rem] xl:text-[4.25rem]">
            {t('hero.titleLine1')}
            <br />
            <span className="text-brand-600 dark:text-accent">{t('hero.titleAccent')}</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-navy-700 sm:text-lg">{t('hero.subtitle')}</p>

          <form onSubmit={submit} className="mt-6 max-w-[540px] rounded-2xl bg-surface p-3 shadow-lift">
            <div className="flex items-center gap-3 px-2 pb-2.5 pt-1">
              <MapPin className="h-6 w-6 shrink-0 fill-brand-600 stroke-surface dark:fill-brand-500" aria-hidden="true" />
              <label className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-tight text-navy-900">{t('hero.questionLabel')}</span>
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('hero.placeholder')}
                  className="w-full bg-transparent py-0.5 text-sm text-navy-900 placeholder:text-navy-400 focus:outline-none focus-visible:ring-0"
                  autoComplete="off"
                />
              </label>
              <button
                type="button"
                onClick={detect}
                disabled={locating}
                title={t('hero.useMyLocation')}
                aria-label={t('hero.useMyLocation')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-navy-100 bg-surface text-navy-800 shadow-soft transition hover:border-brand-300 hover:text-brand-700 disabled:opacity-60"
              >
                {locating ? (
                  <span className="block h-5 w-5 animate-spin rounded-full border-2 border-navy-200 border-t-brand-600" />
                ) : (
                  <Crosshair className="h-5 w-5" />
                )}
              </button>
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-brand-600 py-3 text-[15px] font-semibold text-white transition hover:bg-brand-700"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              {t('hero.findParking')}
            </button>
            {locError && (
              <p role="status" className="px-3 pt-3 text-sm text-red-600 dark:text-red-400">
                {locError}
              </p>
            )}
          </form>

          <ul className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-navy-700 sm:gap-x-0">
            {trust.map(({ icon: Icon, text }, i) => (
              <li key={text} className={`inline-flex items-center gap-2 ${i ? 'sm:ml-5 sm:border-l sm:border-navy-200 sm:pl-5' : ''}`}>
                <Icon className="h-[18px] w-[18px] text-brand-600 dark:text-accent" aria-hidden="true" />
                {text}
              </li>
            ))}
          </ul>

          <dl className="mt-6 grid max-w-[540px] grid-cols-3 rounded-2xl bg-brand-100/60 py-4 dark:bg-brand-100/40">
            {stats.map(({ icon: Icon, value, label, filled }, i) => (
              <div key={label} className={`flex items-start gap-2.5 px-3 sm:px-4 ${i ? 'border-l border-navy-200/80' : ''}`}>
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 text-brand-600 dark:text-accent ${filled ? 'fill-brand-600 dark:fill-accent' : ''}`} aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="font-sans text-base font-bold leading-tight text-navy-900 sm:text-lg">{value}</dt>
                  <dd className="mt-0.5 text-[11px] leading-snug text-navy-500 sm:text-xs">{label}</dd>
                </div>
              </div>
            ))}
          </dl>
        </div>

        {/* Visual: curved-edge photo with mint shapes and a leaf */}
        <div className="relative mx-auto w-full max-w-2xl lg:max-w-none">
          <div aria-hidden="true" className="absolute -left-6 top-[6%] hidden h-[92%] w-[78%] bg-brand-100 lg:block" style={{ borderRadius: '58% 42% 46% 54% / 52% 48% 52% 48%' }} />
          <svg aria-hidden="true" viewBox="0 0 40 60" className="absolute -left-2 top-0 hidden h-14 w-9 rotate-[18deg] text-brand-200 lg:block">
            <path d="M20 2C32 14 36 30 20 58 4 30 8 14 20 2Z" fill="currentColor" />
          </svg>
          <img
            src="/hero-garage.webp"
            width="1200"
            height="893"
            alt={t('hero.imageAlt')}
            decoding="async"
            className="relative block h-auto w-full rounded-r-[2rem] rounded-l-2xl object-cover lg:rounded-l-none"
            style={{ filter: 'drop-shadow(0 18px 28px rgba(27, 94, 69, 0.18))' }}
          />
        </div>
      </div>

      {/* Organic transition into the next section: fades out, so there is no edge or line */}
      <svg aria-hidden="true" viewBox="0 0 1440 140" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full text-brand-100 lg:h-32">
        <defs>
          <linearGradient id="hero-wave-a" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.75" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="hero-wave-b" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity="0.45" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d="M0 78 C220 28 430 120 720 80 C1010 40 1230 18 1440 70 L1440 140 L0 140 Z" fill="url(#hero-wave-a)" />
        <path d="M0 104 C260 64 520 130 800 100 C1080 70 1260 56 1440 96 L1440 140 L0 140 Z" fill="url(#hero-wave-b)" />
      </svg>
    </section>
  )
}
