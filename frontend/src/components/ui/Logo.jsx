import { Link } from 'react-router-dom'

export function LogoMark({ className = 'h-9 w-9' }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="14" className="fill-brand-600 dark:fill-brand-500" />
      <path
        d="M22 14h13.5a11 11 0 010 22H29v14h-7V14zm7 6.5v9h6a4.5 4.5 0 000-9h-6z"
        fill="#fff"
        fillRule="evenodd"
      />
    </svg>
  )
}

export default function Logo({ tagline = false, light = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="ParkShare home">
      <LogoMark />
      <span className="leading-none">
        <span className={`block font-display text-[1.4rem] font-bold ${light ? 'text-white' : 'text-navy-900'}`}>
          Park<span className={light ? 'text-brand-300' : 'text-brand-600 dark:text-accent'}>Share</span>
        </span>
        {tagline && (
          <span className={`mt-1 block text-[10px] font-medium ${light ? 'text-navy-200' : 'text-navy-500'}`}>
            Smart Parking for a Smarter Tomorrow
          </span>
        )}
      </span>
    </Link>
  )
}
