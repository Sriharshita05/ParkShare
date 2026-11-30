import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Mail, Headphones, Clock, MapPin, Send, CheckCircle2 } from 'lucide-react'
import { sendContactMessage } from '../../services/api'
import { validateName, validateEmail } from '../../utils/validation'
import useReveal from '../../hooks/useReveal'

// The public support address comes from env (VITE_SUPPORT_EMAIL) so it can change without a code edit.
// When it is not set, the email row is simply hidden and the form is the way to reach support.
const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL || ''

const EMPTY = { name: '', email: '', subject: '', message: '' }

export default function Contact() {
  const { t } = useTranslation()
  const ref = useReveal()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState('idle') // idle | sending | sent | error
  const [serverError, setServerError] = useState('')

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    if (errors[k]) setErrors((x) => ({ ...x, [k]: '' }))
  }

  // The shared validators return English text, so the messages here are translated locally.
  const validate = () => {
    const e = {}
    if (validateName(form.name)) e.name = t('contact.errName')
    if (validateEmail(form.email)) e.email = t('contact.errEmail')
    if (form.subject.trim().length < 3) e.subject = t('contact.errSubject')
    if (form.message.trim().length < 10) e.message = t('contact.errMessage')
    return e
  }

  const submit = async (ev) => {
    ev.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setStatus('sending')
    setServerError('')
    try {
      await sendContactMessage({
        name: form.name.trim(),
        email: form.email.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
      })
      setForm(EMPTY)
      setStatus('sent')
    } catch (err) {
      setServerError(err?.message || t('common.somethingWrong'))
      setStatus('error')
    }
  }

  const info = [
    ...(SUPPORT_EMAIL ? [{ icon: Mail, label: t('contact.emailLabel'), value: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` }] : []),
    { icon: Headphones, label: t('contact.supportLabel'), value: t('contact.supportValue') },
    { icon: Clock, label: t('contact.hoursLabel'), value: t('contact.hoursValue') },
    { icon: MapPin, label: t('contact.locationLabel'), value: t('contact.locationValue') },
  ]

  const field = (k, label, props = {}) => (
    <div>
      <label htmlFor={`contact-${k}`} className="label">{label}</label>
      {props.as === 'textarea' ? (
        <textarea
          id={`contact-${k}`}
          rows={5}
          value={form[k]}
          onChange={set(k)}
          aria-invalid={Boolean(errors[k])}
          aria-describedby={errors[k] ? `contact-${k}-err` : undefined}
          maxLength={2000}
          className="input resize-y"
        />
      ) : (
        <input
          id={`contact-${k}`}
          type={props.type || 'text'}
          value={form[k]}
          onChange={set(k)}
          aria-invalid={Boolean(errors[k])}
          aria-describedby={errors[k] ? `contact-${k}-err` : undefined}
          maxLength={props.max || 200}
          autoComplete={props.autoComplete}
          className="input"
        />
      )}
      {errors[k] && (
        <p id={`contact-${k}-err`} className="mt-1.5 text-sm text-red-600 dark:text-red-400">{errors[k]}</p>
      )}
    </div>
  )

  return (
    <section id="contact" className="scroll-target container-page pb-8 pt-4 lg:pb-12">
      <div ref={ref} className="reveal">
        <div className="mx-auto max-w-2xl text-center">
          <span className="eyebrow">{t('contact.eyebrow')}</span>
          <h2 className="mt-4 text-3xl font-bold text-navy-900 sm:text-4xl">{t('contact.title')}</h2>
          <p className="mt-4 text-lg leading-relaxed text-navy-700">{t('contact.intro')}</p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="card p-7">
            <ul className="space-y-6">
              {info.map((i) => (
                <li key={i.label} className="flex items-start gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600 dark:text-accent">
                    <i.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold uppercase tracking-wide text-navy-500">{i.label}</p>
                    {i.href ? (
                      <a href={i.href} className="break-words text-[17px] font-semibold text-navy-900 hover:text-brand-600 dark:hover:text-accent">
                        {i.value}
                      </a>
                    ) : (
                      <p className="text-[17px] font-semibold text-navy-900">{i.value}</p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <form onSubmit={submit} noValidate className="card space-y-5 p-7">
            {status === 'sent' && (
              <div role="status" className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <p className="text-[15px] font-semibold">{t('contact.sent')}</p>
              </div>
            )}
            {status === 'error' && (
              <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-[15px] font-semibold text-red-700 dark:border-red-400/40 dark:bg-red-500/10 dark:text-red-300">
                {serverError}
              </p>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              {field('name', t('contact.name'), { autoComplete: 'name', max: 100 })}
              {field('email', t('contact.email'), { type: 'email', autoComplete: 'email' })}
            </div>
            {field('subject', t('contact.subject'), { max: 150 })}
            {field('message', t('contact.message'), { as: 'textarea' })}
            <button
              type="submit"
              disabled={status === 'sending'}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-[15px] font-semibold text-white shadow-glow transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {status === 'sending' ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : (
                <Send className="h-5 w-5" aria-hidden="true" />
              )}
              {status === 'sending' ? t('contact.sending') : t('contact.send')}
            </button>
          </form>
        </div>
      </div>
    </section>
  )
}
