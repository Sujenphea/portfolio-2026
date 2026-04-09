import type { APIRoute } from "astro"
import { Resend } from "resend"

export const prerender = false

/* -------------------------------- rate limit ------------------------------- */
const WINDOW_MS = 60_000 // 1 minute
const MAX_REQUESTS = 3

const hits = new Map<string, { count: number; resetAt: number }>()

function isRateLimited(ip: string): boolean {
  const now = Date.now()
  const entry = hits.get(ip)

  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return false
  }

  entry.count++
  return entry.count > MAX_REQUESTS
}

/* --------------------------------- handler --------------------------------- */
const JSON_HEADERS = { "Content-Type": "application/json" }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const POST: APIRoute = async ({ request, clientAddress }) => {
  // rate limit by IP
  if (isRateLimited(clientAddress)) {
    return new Response(JSON.stringify({ error: "Too many requests. Please try again later." }), {
      status: 429,
      headers: JSON_HEADERS,
    })
  }

  const apiKey = import.meta.env.RESEND_API_KEY ?? process.env.RESEND_API_KEY
  const resend = new Resend(apiKey)

  try {
    const body = await request.json()

    // honeypot - if filled, silently succeed (bots won't know)
    if (body.website) {
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS })
    }

    const { name, email, enquiry, message } = body

    if (!name || !email || !enquiry || !message) {
      return new Response(JSON.stringify({ error: "All fields are required" }), {
        status: 400,
        headers: JSON_HEADERS,
      })
    }

    if (!EMAIL_RE.test(email)) {
      return new Response(JSON.stringify({ error: "Invalid email address" }), {
        status: 400,
        headers: JSON_HEADERS,
      })
    }

    await resend.emails.send({
      from: "Portfolio <hello@sujen.co>",
      to: "hello@sujen.co",
      replyTo: email,
      subject: `Portfolio Contact: ${enquiry}`,
      text: `Name: ${name}\nEmail: ${email}\nEnquiry: ${enquiry}\n\n${message}`,
    })

    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: JSON_HEADERS })
  } catch {
    return new Response(JSON.stringify({ error: "Failed to send email" }), {
      status: 500,
      headers: JSON_HEADERS,
    })
  }
}
