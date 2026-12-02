import { useCallback, useEffect, useState } from 'react'
import { IndianRupee, CalendarCheck, Gauge, Star, Plus, TrendingUp, Pencil, Trash2, Pause, Play, Check, X, Car, MapPinOff } from 'lucide-react'
import Button from '../components/ui/Button'
import Badge from '../components/ui/Badge'
import EarningsChart from '../components/owner/EarningsChart'
import SpaceForm from '../components/owner/SpaceForm'
import { SpaceThumb } from '../components/parking/SpaceCard'
import { getOwnerDashboard, getMySpaces, getReceivedBookings, updateSpace, deleteSpace, confirmBooking, cancelBooking } from '../services/api'
import { rupees } from '../utils/format'

function Stat({ icon: Icon, label, value, note, tone = 'blue' }) {
  const tones = { blue: 'bg-brand-50 text-brand-600 dark:text-accent', green: 'bg-emerald-50 text-emerald-600', navy: 'bg-navy-50 text-navy-700' }
  return (
    <div className="card card-hover p-5">
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tones[tone]}`}>
        <Icon className="h-5 w-5" />
      </span>
      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-navy-500">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold text-navy-900">{value}</p>
      {note && <p className="mt-1 text-xs font-semibold text-emerald-600">{note}</p>}
    </div>
  )
}

const statusTone = { Pending: 'amber', Upcoming: 'blue', Active: 'blue', Completed: 'green', Cancelled: 'navy' }
const whenText = (b) =>
  `${new Date(b.startTime).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} → ${new Date(b.endTime).toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit' })}`

export default function OwnerDashboard() {
  const [data, setData] = useState(null)
  const [spaces, setSpaces] = useState([])
  const [requests, setRequests] = useState([])
  const [form, setForm] = useState(null) // null = closed, {} = add, { space } = edit
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [busyId, setBusyId] = useState('')

  const load = useCallback(async () => {
    try {
      const [dash, mine, pending] = await Promise.all([getOwnerDashboard(), getMySpaces(), getReceivedBookings('pending')])
      setData(dash)
      setSpaces(mine)
      setRequests(pending)
      setLoadError('')
    } catch (err) {
      setLoadError(err.message || 'Could not load your dashboard.')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const run = async (id, action) => {
    setBusyId(id)
    setActionError('')
    try {
      await action()
      await load()
    } catch (err) {
      setActionError(err.message || 'That did not work. Please try again.')
    }
    setBusyId('')
  }

  const togglePause = (s) => run(s.id, () => updateSpace(s.id, { status: s.status === 'active' ? 'paused' : 'active' }))
  const remove = (s) => {
    if (window.confirm(`Delete "${s.title}"? This cannot be undone.`)) run(s.id, () => deleteSpace(s.id))
  }

  if (loadError && !data) {
    return (
      <div className="container-page py-16 text-center">
        <p role="alert" className="mx-auto max-w-md rounded-lg bg-red-50 p-4 text-sm text-red-700 dark:bg-red-400/10 dark:text-red-300">{loadError}</p>
        <Button className="mt-4" onClick={load}>Try again</Button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="container-page grid animate-pulse gap-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="card h-36" />)}
      </div>
    )
  }
  const { stats, series, bookings } = data
  const peak = series.reduce((best, d) => (d.value > (best?.value ?? 0) ? d : best), null)

  return (
    <div className="container-page py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold sm:text-3xl">Owner dashboard</h1>
          <p className="mt-1 text-sm text-navy-500">Track earnings and manage your parking spaces.</p>
        </div>
        <Button icon={Plus} onClick={() => setForm({})}>List a space</Button>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={IndianRupee} label="Earnings this month" value={rupees(stats.earningsMonth)} note={`↑ ${stats.earningsDelta}% vs last month`} />
        <Stat icon={CalendarCheck} label="Bookings" value={stats.bookingsMonth} tone="navy" />
        <Stat icon={Gauge} label="Occupancy" value={`${stats.occupancy}%`} tone="green" />
        <Stat icon={Star} label="Average rating" value={stats.rating.toFixed(1)} tone="navy" />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-5">
        <section className="card p-6 lg:col-span-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">This week</h2>
            {peak && <Badge tone="green" icon={TrendingUp}>{peak.label} is your peak</Badge>}
          </div>
          <div className="mt-6"><EarningsChart data={series} /></div>
        </section>

        <section className="card p-6 lg:col-span-2">
          <h2 className="font-bold">Bookings to confirm {requests.length > 0 && <Badge tone="amber" className="ml-1">{requests.length}</Badge>}</h2>
          {requests.length === 0 ? (
            <p className="mt-4 text-sm text-navy-500">Nothing waiting. Spaces set to "I approve each request" show new requests here.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {requests.map((r) => (
                <li key={r.id} className="rounded-xl border border-navy-100 p-3">
                  <p className="text-sm font-semibold">{r.driver} · {r.space?.title}</p>
                  <p className="text-xs text-navy-500">{whenText(r)} · {r.vehicle} · {rupees(r.total)}</p>
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="success" icon={Check} loading={busyId === r.id} onClick={() => run(r.id, () => confirmBooking(r.id))}>Confirm</Button>
                    <Button size="sm" variant="danger" icon={X} disabled={busyId === r.id} onClick={() => run(r.id, () => cancelBooking(r.id))}>Decline</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {actionError && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-400/10 dark:text-red-300">{actionError}</p>}

      <section className="card mt-5 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-bold">Your parking spaces</h2>
          <Button size="sm" variant="secondary" icon={Plus} onClick={() => setForm({})}>Add</Button>
        </div>
        {spaces.length === 0 ? (
          <div className="mt-6 flex flex-col items-center py-6 text-center">
            <Car className="h-10 w-10 text-navy-300" />
            <p className="mt-3 font-semibold text-navy-900">You have not listed a space yet</p>
            <p className="mt-1 text-sm text-navy-500">Add your first space with photos, price and opening hours to start earning.</p>
            <Button className="mt-4" icon={Plus} onClick={() => setForm({})}>List a space</Button>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {spaces.map((s) => (
              <li key={s.id} className="flex gap-3 rounded-xl border border-navy-100 p-3">
                <SpaceThumb space={s} className="h-20 w-20" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-bold">{s.title}</p>
                    <Badge tone={s.status === 'active' ? 'green' : 'navy'}>{s.status === 'active' ? 'Active' : 'Paused'}</Badge>
                  </div>
                  <p className="truncate text-xs text-navy-500">{s.address}</p>
                  <p className="mt-0.5 text-xs text-navy-500">
                    {rupees(s.pricePerHour)}/hr · {s.window} · {s.vehicle.join(', ')}
                  </p>
                  {!s.location && (
                    <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      <MapPinOff className="h-3.5 w-3.5" /> No map pin yet. Edit it so drivers can find it.
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setForm({ space: s })}>Edit</Button>
                    <Button size="sm" variant="secondary" icon={s.status === 'active' ? Pause : Play} loading={busyId === s.id} onClick={() => togglePause(s)}>
                      {s.status === 'active' ? 'Pause' : 'Resume'}
                    </Button>
                    <Button size="sm" variant="danger" icon={Trash2} disabled={busyId === s.id} onClick={() => remove(s)}>Delete</Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card mt-5 overflow-hidden">
        <h2 className="p-6 pb-3 font-bold">Recent bookings</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-navy-50 text-xs uppercase tracking-wide text-navy-500">
              <tr>
                {['Booking', 'Driver', 'Space', 'When', 'Amount', 'Status'].map((h) => (
                  <th key={h} scope="col" className="px-6 py-3 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-50">
              {bookings.map((b) => (
                <tr key={b.id} className="transition hover:bg-brand-50/40">
                  <td className="px-6 py-3.5 font-semibold text-navy-900">{b.id}</td>
                  <td className="px-6 py-3.5">{b.driver}</td>
                  <td className="px-6 py-3.5">{b.space}</td>
                  <td className="px-6 py-3.5 text-navy-600">{b.when}</td>
                  <td className="px-6 py-3.5 font-semibold">{rupees(b.amount)}</td>
                  <td className="px-6 py-3.5"><Badge tone={statusTone[b.status] || 'navy'}>{b.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {form && (
        <SpaceForm
          space={form.space || null}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null)
            load()
          }}
        />
      )}
    </div>
  )
}
