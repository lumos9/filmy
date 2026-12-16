import { type NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";

const LIMITS = { name: 100, email: 254, contactType: 50, subject: 200, message: 5000 };
type Field = keyof typeof LIMITS;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Emails a contact form message to CONTACT_EMAILS (comma-separated) via Resend.
 * Reports success only when Resend accepts the message. Logs never include what
 * the visitor wrote.
 */
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request", 400);
  }

  const form = {} as Record<Field, string>;
  for (const field of Object.keys(LIMITS) as Field[]) {
    const value = body?.[field];
    if (typeof value !== "string" || !value.trim()) return fail("All fields are required", 400);
    if (value.length > LIMITS[field]) return fail(`The ${field} is too long`, 400);
    form[field] = value.trim();
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return fail("Invalid email format", 400);

  const to = (process.env.CONTACT_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (!process.env.RESEND_API_KEY || !to.length) {
    console.error("Contact form: RESEND_API_KEY or CONTACT_EMAILS is not set");
    return fail("Messages can't be sent right now. Please try again later.", 503);
  }

  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      // Resend's shared sender only delivers to the Resend account's own address.
      from: process.env.SMTP_FROM || "Filmy <onboarding@resend.dev>",
      to,
      replyTo: form.email,
      subject: `Filmy contact: ${form.subject.replace(/\s+/g, " ")}`,
      text: `From: ${form.name} <${form.email}>\nType: ${form.contactType}\n\n${form.message}`,
    });
    if (error) throw new Error(`${error.name}: ${error.message}`);
  } catch (error) {
    console.error("Contact form: send failed:", error instanceof Error ? error.message : error);
    return fail("Your message couldn't be sent. Please try again later.", 502);
  }
  return NextResponse.json({ success: true, message: "Message sent" });
}
