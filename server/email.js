// Order emails for Fragrances In.
// Sends one email per order to ORDER_EMAIL_TO. Two ways out, tried in
// this order: Resend's HTTPS API (RESEND_API_KEY + RESEND_FROM_EMAIL),
// then SMTP (SMTP_HOST / SMTP_USER / SMTP_PASS). If neither is
// configured, it logs and skips — the order is still saved, never
// lost because of email.
//
// The SMTP fallback is chosen ONLY by the Render environment
// variables below — no provider host or login is hardcoded here.
// Switching SMTP provider = changing the env vars in Render, no code
// change. Current provider: Resend (free tier, 3000 emails/month,
// max 100/day) via its HTTPS API — SMTP is only the fallback.
//
// Render environment variables for the SMTP fallback:
//   ORDER_EMAIL_TO   — your email, e.g. rajputfaraz086@gmail.com
//   SMTP_HOST        — the SMTP host for that provider
//   SMTP_PORT        — e.g. 587 (STARTTLS)
//   SMTP_USER        — the SMTP login for that provider
//   SMTP_PASS        — the SMTP password/key for that provider.
//                      Enter it in Render yourself — never paste it
//                      in chat.
//   SMTP_FROM        — optional, the address the email appears from.
//                      Defaults to SMTP_USER when not set.
//
// Resend HTTPS API (preferred when set — one HTTPS call through the
// official `resend` package, no outbound SMTP connection, so no
// "Connection timeout" like the one seen in Render logs):
//   RESEND_API_KEY   — Resend API key (starts with re_), made in the
//                      Resend dashboard under API Keys. A send-only
//                      key is enough. Enter it in Render yourself —
//                      never paste it in chat.
//   RESEND_FROM_EMAIL — the sender address, e.g. onboarding@resend.dev.
//                      Until a domain is verified in Resend, its test
//                      sender only delivers to the Resend account
//                      owner's own email — the account is under
//                      rajputfaraz086@gmail.com and every recipient
//                      here is that same address, so this works for
//                      now. A verified domain (FragrancesIn.com) is a
//                      later step for customer-facing mail.
// When RESEND_API_KEY is set, order / reset / contact emails go
// through the Resend API. When it is not set, the SMTP variables
// above are used exactly as before.
//
// Gmail also works with the same variables (SMTP_HOST=smtp.gmail.com,
// SMTP_PORT=587, SMTP_PASS = a Gmail App Password, not your normal
// Gmail password). SendGrid can also be used — it gives you an SMTP
// host, user and password in the same way.
const nodemailer = require('nodemailer');
const { Resend } = require('resend');

// Email must never block an order or a password reset: SMTP can hang
// for minutes when the host is slow or wrong, so every send is capped
// at 15 seconds. Callers reply to the user first and send in the
// background; this timeout only stops a stuck send from hanging
// forever (and logs it).
const EMAIL_TIMEOUT_MS = 15000;
function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
function makeTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: EMAIL_TIMEOUT_MS,
  });
}

function isResendConfigured() {
  return Boolean(process.env.RESEND_API_KEY);
}

function isSmtpConfigured() {
  return Boolean(process.env.ORDER_EMAIL_TO && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isConfigured() {
  // Either way out counts as configured: Resend's HTTPS API, or SMTP.
  return isResendConfigured() || isSmtpConfigured();
}

// One send, two transports. Resend's HTTPS API first when its key is
// set (no outbound SMTP connection, so it cannot hit the "Connection
// timeout" seen in Render logs); otherwise the existing SMTP path.
// `to`, `subject` and `text` are the same for both.
async function deliver({ to, subject, text, replyTo }, label) {
  if (isResendConfigured()) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { data, error } = await withTimeout(resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL || 'onboarding@resend.dev',
      to,
      subject,
      text,
      ...(replyTo ? { replyTo } : {}),
    }), EMAIL_TIMEOUT_MS, label);
    if (error) throw new Error(`Resend: ${error.message || 'send failed'}`);
    return data;
  }
  const transporter = makeTransporter();
  return withTimeout(transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    ...(replyTo ? { replyTo } : {}),
  }), EMAIL_TIMEOUT_MS, label);
}

async function sendOrderEmail(order) {
  if (!isConfigured() || !process.env.ORDER_EMAIL_TO) {
    console.log(`Order #${order.id} saved — email skipped (ORDER_EMAIL_TO / SMTP not configured)`);
    return { sent: false, reason: 'email not configured' };
  }
  try {
    const lines = (order.items || []).map(i => `- ${i.name || 'Product'} x${i.qty || 1} — $${(i.price || 0) * (i.qty || 1)}`).join('\n');
    const customer = order.customer || {};
    const text = [
      `New order #${order.id} — Fragrances In`,
      ``,
      `Total: $${order.total || 0}`,
      `Customer: ${customer.name || ''} ${customer.email || ''} ${customer.phone || ''}`,
      `Address: ${customer.address || ''}`,
      ``,
      `Items:`,
      lines,
      ``,
      `Placed at: ${order.createdAt || ''}`,
    ].join('\n');
    await deliver({
      to: process.env.ORDER_EMAIL_TO,
      subject: `New order #${order.id} — Fragrances In ($${order.total || 0})`,
      text,
    }, 'Order email');
    console.log(`Order #${order.id} email sent to ${process.env.ORDER_EMAIL_TO}`);
    return { sent: true };
  } catch (err) {
    console.error(`Order #${order.id} email failed:`, err.message);
    return { sent: false, reason: err.message };
  }
}

async function sendResetEmail(to, link) {
  if (!isConfigured()) {
    return { sent: false, reason: 'email not configured (set ORDER_EMAIL_TO, SMTP_HOST, SMTP_USER and SMTP_PASS in Render)' };
  }
  try {
    await deliver({
      to,
      subject: 'Reset your Fragrances In admin password',
      text: [
        'You asked to reset your Fragrances In admin password.',
        '',
        `Reset it here (valid for 1 hour): ${link}`,
        '',
        'If you did not ask for this, ignore this email — your password has not changed.',
      ].join('\n'),
    }, 'Reset email');
    return { sent: true };
  } catch (err) {
    console.error('Reset email failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

async function sendContactEmail({ name, email, message }) {
  if (!isConfigured() || !process.env.ORDER_EMAIL_TO) {
    return { sent: false, reason: 'email not configured (set ORDER_EMAIL_TO, SMTP_HOST, SMTP_USER and SMTP_PASS in Render)' };
  }
  try {
    await deliver({
      to: process.env.ORDER_EMAIL_TO,
      replyTo: email,
      subject: `Contact Us — message from ${name || email}`,
      text: [
        `New Contact Us message — Fragrances In`,
        ``,
        `From: ${name || ''} <${email || ''}>`,
        ``,
        message || '',
      ].join('\n'),
    }, 'Contact email');
    console.log(`Contact message from ${email} sent to ${process.env.ORDER_EMAIL_TO}`);
    return { sent: true };
  } catch (err) {
    console.error('Contact email failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendOrderEmail, sendResetEmail, sendContactEmail, isConfigured };
