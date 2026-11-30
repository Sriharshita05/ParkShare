import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { wrap } from '../utils/asyncHandler.js'
import { mailConfigured, sendContactEmail } from '../utils/mailer.js'

const router = Router()

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

// Public endpoint, so keep it tight: a handful of messages per IP every 15 minutes.
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { detail: 'Too many requests. Please try again in a few minutes.' },
})

const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\r\n]+/g, ' ').trim().slice(0, max) : '')

// POST /api/contact  { name, email, subject, message }
router.post(
  '/',
  limiter,
  wrap(async (req, res) => {
    const name = clean(req.body?.name, 100)
    const email = clean(req.body?.email, 200).toLowerCase()
    const subject = clean(req.body?.subject, 150)
    const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : ''

    if (name.length < 2) return res.status(400).json({ detail: 'Please enter your name.' })
    if (!EMAIL_RX.test(email)) return res.status(400).json({ detail: 'Please enter a valid email address.' })
    if (subject.length < 3) return res.status(400).json({ detail: 'Please enter a subject.' })
    if (message.length < 10) return res.status(400).json({ detail: 'Please write a longer message.' })

    if (!mailConfigured()) return res.status(503).json({ detail: 'Email sending is not set up on the server yet.' })

    try {
      await sendContactEmail({ name, email, subject, message })
    } catch (err) {
      console.error('Contact email failed:', err.message)
      return res.status(502).json({ detail: 'We could not send the email. Please check the address and try again.' })
    }
    res.status(201).json({ ok: true })
  })
)

export default router
