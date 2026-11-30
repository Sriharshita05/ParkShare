/** @type {import('tailwindcss').Config} */
const scale = (name, steps) =>
  Object.fromEntries(steps.map((n) => [n, `rgb(var(--${name}-${n}) / <alpha-value>)`]))

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: scale('navy', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
        brand: scale('brand', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
        emerald: scale('emerald', [50, 100, 200, 300, 400, 500, 600, 700]),
        ink: scale('ink', [800, 900, 950]),
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        accent: 'rgb(var(--accent) / <alpha-value>)',
      },
      fontFamily: {
        sans: [
          'Inter', '"Noto Sans Devanagari"', '"Noto Sans Telugu"', '"Noto Sans Gurmukhi"',
          'ui-sans-serif', 'system-ui', 'sans-serif',
        ],
        display: [
          '"Playfair Display"', '"Times New Roman"', 'Times', '"Noto Serif Devanagari"', '"Noto Serif Telugu"', '"Noto Serif Gurmukhi"',
          'serif',
        ],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(32,43,39,.04)',
        card: '0 1px 3px rgba(32,43,39,.05), 0 8px 24px -12px rgba(32,43,39,.10)',
        lift: '0 2px 6px rgba(32,43,39,.05), 0 16px 32px -16px rgba(32,43,39,.16)',
        glow: '0 1px 2px rgba(36,92,70,.20)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: 0, transform: 'translateY(14px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' },
        },
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        pulseRing: {
          '0%': { transform: 'scale(.8)', opacity: 0.6 },
          '100%': { transform: 'scale(2.2)', opacity: 0 },
        },
        drift: {
          '0%,100%': { transform: 'translate3d(0,0,0) scale(1)' },
          '50%': { transform: 'translate3d(40px,28px,0) scale(1.08)' },
        },
        dash: {
          to: { strokeDashoffset: '-14' },
        },
        breathe: {
          '0%,100%': { transform: 'scale(.92)', opacity: 0.55 },
          '50%': { transform: 'scale(1.08)', opacity: 1 },
        },
      },
      animation: {
        'fade-up': 'fade-up .6s cubic-bezier(.2,.7,.2,1) both',
        float: 'float 6s ease-in-out infinite',
        'pulse-ring': 'pulseRing 2s ease-out infinite',
        drift: 'drift 16s ease-in-out infinite',
        'drift-slow': 'drift 24s ease-in-out infinite reverse',
        dash: 'dash 1.2s linear infinite',
        breathe: 'breathe 3.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}