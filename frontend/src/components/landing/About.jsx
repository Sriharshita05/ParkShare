import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Car, Home, Timer, Wallet, ShieldCheck, Leaf, Search, CalendarCheck, KeyRound, Target, Eye } from 'lucide-react'
import useReveal from '../../hooks/useReveal'

export default function About() {
  const { t } = useTranslation()
  const ref = useReveal()

  const steps = [
    { icon: Search, title: t('about.step1Title'), text: t('about.step1Text') },
    { icon: CalendarCheck, title: t('about.step2Title'), text: t('about.step2Text') },
    { icon: KeyRound, title: t('about.step3Title'), text: t('about.step3Text') },
  ]
  const cards = [
    { icon: Car, title: t('about.driversTitle'), text: t('about.driversText') },
    { icon: Home, title: t('about.ownersTitle'), text: t('about.ownersText') },
  ]
  const benefits = [
    { icon: Timer, text: t('about.benefit1') },
    { icon: Wallet, text: t('about.benefit2') },
    { icon: ShieldCheck, text: t('about.benefit3') },
    { icon: Leaf, text: t('about.benefit4') },
  ]
  const purpose = [
    { icon: Target, title: t('about.missionTitle'), text: t('about.missionText') },
    { icon: Eye, title: t('about.visionTitle'), text: t('about.visionText') },
  ]

  return (
    <section id="about" className="scroll-target container-page py-16 lg:py-20">
      <div ref={ref} className="reveal">
        <div className="mx-auto max-w-2xl text-center">
          <span className="eyebrow">{t('about.eyebrow')}</span>
          <h2 className="mt-4 text-3xl font-bold text-navy-900 sm:text-4xl">{t('about.title')}</h2>
          <p className="mt-4 text-base leading-relaxed text-navy-500 sm:text-lg">{t('about.intro')}</p>
        </div>

        {/* How it works */}
        <div className="mt-10">
          <h3 className="text-center text-xl font-bold text-navy-900">{t('about.howTitle')}</h3>
          <ol className="mt-5 grid gap-4 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="card flex gap-4 p-5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:text-accent">
                  <s.icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">{i + 1}</p>
                  <h4 className="font-sans text-base font-semibold text-navy-900">{s.title}</h4>
                  <p className="mt-1 text-sm leading-relaxed text-navy-500">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* Drivers / owners */}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {cards.map((c) => (
            <article key={c.title} className="card card-hover p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
                <c.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-xl font-bold text-navy-900">{c.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-navy-500">{c.text}</p>
            </article>
          ))}
        </div>

        {/* Benefits */}
        <div className="card mt-4 p-6">
          <h3 className="text-xl font-bold text-navy-900">{t('about.benefitsTitle')}</h3>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {benefits.map((b) => (
              <li key={b.text} className="flex items-start gap-3 text-[15px] font-medium text-navy-800">
                <b.icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-600 dark:text-accent" aria-hidden="true" />
                {b.text}
              </li>
            ))}
          </ul>
        </div>

        {/* Mission / vision */}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {purpose.map((p) => (
            <article key={p.title} className="rounded-2xl border border-brand-200 bg-brand-50 p-6">
              <p.icon className="h-6 w-6 text-brand-600 dark:text-accent" aria-hidden="true" />
              <h3 className="mt-3 text-xl font-bold text-navy-900">{p.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-navy-600">{p.text}</p>
            </article>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/find" className="rounded-xl bg-brand-600 px-6 py-2.5 text-[15px] font-semibold text-white shadow-glow transition hover:bg-brand-700">
            {t('nav.findParking')}
          </Link>
          <Link to="/auth?mode=signup" className="rounded-xl border border-navy-200 bg-surface px-6 py-2.5 text-[15px] font-semibold text-navy-900 transition hover:border-brand-300">
            {t('nav.listYourSpace')}
          </Link>
        </div>
      </div>
    </section>
  )
}
