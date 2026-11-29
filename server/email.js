// Order emails for Fragrances In.
// Sends one email per order to ORDER_EMAIL_TO, using SMTP settings
// from environment variables. If email is not configured, it logs
// and skips — the order is still saved, never lost because of email.
//
// The SMTP provider is chosen ONLY by the Render environment
// variables below — no provider host or login is hardcoded here.
// Switching provider = changing the env vars in Render, no code
// change. Current provider: Brevo (free plan, 300 emails/day).
//
// Render environment variables to set:
//   ORDER_EMAIL_TO   — your email, e.g. rajputfaraz086@gmail.com
//   SMTP_HOST        — Brevo: smtp-relay.brevo.com
//   SMTP_PORT        — Brevo: 587 (STARTTLS)
//   SMTP_USER        — Brevo SMTP login, shown on the SMTP & API page
//                      (looks like xxx@smtp-brevo.com — NOT your
//                      Brevo account email, NOT the API key)
//   SMTP_PASS        — Brevo SMTP key (starts with xsmtpsib-), made
//                      under Settings > SMTP & API > SMTP tab >
//                      "Generate SMTP key". NOT the Brevo API key and
//                      NOT your Brevo account password. Enter it in
//                      Render yourself — never paste it in chat.
//   SMTP_FROM        — optional, the address the email appears from.
//                      Brevo only sends from a verified sender, so
//                      set this to an address you verified in Brevo
//                      under Settings > Senders & IPs > Senders
//                      (e.g. rajputfaraz086@gmail.com). Defaults to
//                      SMTP_USER when not set.
//
// Gmail also works with the same variables (SMTP_HOST=smtp.gmail.com,
// SMTP_PORT=587, SMTP_PASS = a Gmail App Password, not your normal
// Gmail password). SendGrid / Resend can also be used — they give
// you an SMTP host, user and password in the same way.
const nodemailer = require('nodemailer');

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

function isConfigured() {
  return Boolean(process.env.ORDER_EMAIL_TO && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function sendOrderEmail(order) {
  if (!isConfigured()) {
    console.log(`Order #${order.id} saved — email skipped (ORDER_EMAIL_TO / SMTP not configured)`);
    return { sent: false, reason: 'email not configured' };
  }
  try {
    const transporter = makeTransporter();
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
    await withTimeout(transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: process.env.ORDER_EMAIL_TO,
      subject: `New order #${order.id} — Fragrances In ($${order.total || 0})`,
      text,
    }), EMAIL_TIMEOUT_MS, 'Order email');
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
    const transporter = makeTransporter();
    await withTimeout(transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to,
      subject: 'Reset your Fragrances In admin password',
      text: [
        'You asked to reset your Fragrances In admin password.',
        '',
        `Reset it here (valid for 1 hour): ${link}`,
        '',
        'If you did not ask for this, ignore this email — your password has not changed.',
      ].join('\n'),
    }), EMAIL_TIMEOUT_MS, 'Reset email');
    return { sent: true };
  } catch (err) {
    console.error('Reset email failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

async function sendContactEmail({ name, email, message }) {
  if (!isConfigured()) {
    return { sent: false, reason: 'email not configured (set ORDER_EMAIL_TO, SMTP_HOST, SMTP_USER and SMTP_PASS in Render)' };
  }
  try {
    const transporter = makeTransporter();
    await withTimeout(transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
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
    }), EMAIL_TIMEOUT_MS, 'Contact email');
    console.log(`Contact message from ${email} sent to ${process.env.ORDER_EMAIL_TO}`);
    return { sent: true };
  } catch (err) {
    console.error('Contact email failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendOrderEmail, sendResetEmail, sendContactEmail, isConfigured };
