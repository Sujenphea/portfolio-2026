import type { APIRoute } from "astro"
import { Resend } from "resend"

export const prerender = false

export const POST: APIRoute = async ({ request }) => {
  const apiKey = import.meta.env.RESEND_API_KEY ?? process.env.RESEND_API_KEY
  const resend = new Resend(apiKey)

  try {
    const { name, email, enquiry, message } = await request.json()

    if (!name || !email || !enquiry || !message) {
      return new Response(JSON.stringify({ error: "All fields are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(email)) {
      return new Response(JSON.stringify({ error: "Invalid email address" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      })
    }

    await resend.emails.send({
      from: "Portfolio <hello@sujen.co>",
      to: "hello@sujen.co",
      replyTo: email,
      subject: `Portfolio Contact: ${enquiry}`,
      text: `Name: ${name}\nEmail: ${email}\nEnquiry: ${enquiry}\n\n${message}`,
    })

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  } catch (err) {
    console.error("Contact form error:", err)
    return new Response(JSON.stringify({ error: "Failed to send email" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    })
  }
}
