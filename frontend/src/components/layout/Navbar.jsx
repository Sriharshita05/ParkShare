import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { LogOut, Menu, X } from 'lucide-react'
import Logo from '../ui/Logo'
import Button from '../ui/Button'
import LanguageSwitcher from './LanguageSwitcher'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../../context/AuthContext'

function UserChip({ user, onLogout }) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-2.5 rounded-xl border border-navy-100 bg-surface py-1 pl-1 pr-3 shadow-soft">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
          {user.name[0].toUpperCase()}
        </span>
        <span className="leading-tight">
          <span className="block max-w-[140px] truncate text-sm font-semibold text-navy-900">{user.name}</span>
          <span className="block text-[11px] font-medium text-navy-500">{t(`roles.${user.role}`)}</span>
        </span>
      </div>
      <Button variant="ghost" size="sm" icon={LogOut} onClick={onLogout} className="!rounded-xl">
        {t('nav.logOut')}
      </Button>
    </div>
  )
}

// Page links depend on who is logged in, so nobody is sent to a page their role cannot open.
function linksFor(user) { // each `label` is a translation key
  if (!user) {
    return [
      { to: '/find', label: 'nav.findParking' },
      { to: '/auth?mode=signup', label: 'nav.listYourSpace' },
    ]
  }
  if (user.role === 'admin') {
    return [
      { to: '/find', label: 'nav.findParking' },
      { to: '/owner', label: 'nav.dashboard' },
    ]
  }
  if (user.role === 'owner') {
    return [
      { to: '/find', label: 'nav.findParking' },
      { to: '/owner', label: 'nav.myDashboard' },
      { to: '/bookings', label: 'nav.myBookings' },
    ]
  }
  return [
    { to: '/find', label: 'nav.findParking' },
    { to: '/bookings', label: 'nav.myBookings' },
  ]
}

// About and Contact are sections of the home page.
const SECTION_LINKS = [
  { id: 'about', label: 'nav.about' },
  { id: 'contact', label: 'nav.contact' },
]

const linkBase = 'whitespace-nowrap border-b-2 px-1 py-1.5 text-sm font-medium transition'
const linkOn = 'border-brand-600 text-navy-900 dark:border-accent'
const linkOff = 'border-transparent text-navy-500 hover:text-navy-900'

export default function Navbar() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { pathname, hash } = useLocation()
  const { user, signOut } = useAuth()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const links = linksFor(user)
  const logout = () => {
    signOut()
    navigate('/auth')
  }

  useEffect(() => setOpen(false), [pathname, hash])
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Layout scrolls when the hash changes; when we are already on that hash, scroll by hand.
  const goToSection = (id) => (e) => {
    if (pathname === '/' && hash === `#${id}`) {
      e.preventDefault()
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
      setOpen(false)
    }
  }

  const pageLink = (l, mobile) => (
    <NavLink
      key={l.to}
      to={l.to}
      className={({ isActive }) =>
        mobile
          ? `rounded-xl px-4 py-3 text-base font-semibold ${isActive ? 'bg-brand-50 text-brand-700 dark:text-accent' : 'text-navy-700'}`
          : `${linkBase} ${isActive ? linkOn : linkOff}`
      }
    >
      {t(l.label)}
    </NavLink>
  )

  const sectionLink = (l, mobile) => {
    const active = pathname === '/' && hash === `#${l.id}`
    return (
      <Link
        key={l.id}
        to={`/#${l.id}`}
        onClick={goToSection(l.id)}
        className={
          mobile
            ? `rounded-xl px-4 py-3 text-base font-semibold ${active ? 'bg-brand-50 text-brand-700 dark:text-accent' : 'text-navy-700'}`
            : `${linkBase} ${active ? linkOn : linkOff}`
        }
      >
        {t(l.label)}
      </Link>
    )
  }

  return (
    <header className="sticky top-0 z-50">
      <div className="mx-auto w-full max-w-7xl px-3 pt-3 sm:px-4 lg:px-6">
        <div
          className={`rounded-2xl border border-navy-100/80 bg-surface transition-shadow duration-300 ${
            scrolled ? 'shadow-lift' : 'shadow-card'
          }`}
        >
      <div className="flex h-[60px] items-center justify-between gap-4 px-4 lg:px-5">
        <Logo />
        <nav className="hidden items-center gap-6 lg:flex" aria-label={t('nav.mainMenu')}>
          {links.map((l) => pageLink(l, false))}
          {SECTION_LINKS.map((l) => sectionLink(l, false))}
        </nav>
        <div className="hidden items-center gap-2.5 lg:flex">
          <ThemeToggle />
          <LanguageSwitcher />
          {user ? (
            <UserChip user={user} onLogout={logout} />
          ) : (
            <>
              <Button to="/auth" variant="secondary" size="sm" className="!h-10 !rounded-full !px-5 !font-semibold !text-navy-900">
                {t('nav.logIn')}
              </Button>
              <Button
                to="/auth?mode=signup"
                size="sm"
                className="!h-10 !rounded-full !px-5 font-semibold"
              >
                {t('nav.getStarted')}
              </Button>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 lg:hidden">
          <ThemeToggle />
          <LanguageSwitcher />
          <button
            className="rounded-lg p-2 text-navy-800 hover:bg-navy-50"
            onClick={() => setOpen((o) => !o)}
            aria-label={t('nav.toggleMenu')}
            aria-expanded={open}
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="animate-fade-up px-4 pb-4 lg:hidden">
          <nav className="flex flex-col gap-1" aria-label={t('nav.mobileMenu')}>
            {links.map((l) => pageLink(l, true))}
            {SECTION_LINKS.map((l) => sectionLink(l, true))}
          </nav>
          {user ? (
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-navy-50 p-3">
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-semibold text-navy-900">{user.name}</span>
                <span className="block text-xs text-navy-500">{t(`roles.${user.role}`)}</span>
              </span>
              <Button variant="secondary" size="sm" icon={LogOut} onClick={logout} className="!rounded-xl">
                {t('nav.logOut')}
              </Button>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button to="/auth" variant="secondary" className="!rounded-full !font-semibold">
                {t('nav.logIn')}
              </Button>
              <Button to="/auth?mode=signup" className="!rounded-full font-semibold">
                {t('nav.getStarted')}
              </Button>
            </div>
          )}
        </div>
      )}
        </div>
      </div>
    </header>
  )
}
