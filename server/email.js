// Order emails for Fragrances In.
// Sends one email per order to ORDER_EMAIL_TO via Resend's HTTPS API
// (official `resend` package). No SMTP anywhere in this file — the
// old Brevo SMTP path was removed on 30 Nov 2026. If Resend is not
// configured, it logs and skips — the order is still saved, never
// lost because of email.
//
// Render environment variables (the only three email variables):
//   RESEND_API_KEY    — Resend API key (starts with re_), made in the
//                       Resend dashboard under API Keys. A send-only
//                       key is enough. Enter it in Render yourself —
//                       never paste it in chat.
//   RESEND_FROM_EMAIL — the sender address, e.g. onboarding@resend.dev.
//                       Until a domain is verified in Resend, its test
//                       sender only delivers to the Resend account
//                       owner's own email — the account is under
//                       rajputfaraz086@gmail.com and every recipient
//                       here is that same address, so this works for
//                       now. A verified domain (FragrancesIn.com) is a
//                       later step for customer-facing mail.
//   ORDER_EMAIL_TO    — your email, e.g. rajputfaraz086@gmail.com.
//                       Every order / reset / contact email goes here.
const { Resend } = require('resend');

// Email must never block an order or a password reset, so every send
// is capped at 15 seconds. Callers reply to the user first and send
// in the background; this timeout only stops a stuck send from
// hanging forever (and logs it).
const EMAIL_TIMEOUT_MS = 15000;
function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function isConfigured() {
  // Resend's HTTPS API is the only way out: its key must be set.
  return Boolean(process.env.RESEND_API_KEY);
}

// One send through Resend's HTTPS API (no outbound SMTP connection,
// so it cannot hit the "Connection timeout" seen in Render logs).
// `to`, `subject` and `text` are the same for every email.
async function deliver({ to, subject, text, replyTo }, label) {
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

async function sendOrderEmail(order) {
  if (!isConfigured() || !process.env.ORDER_EMAIL_TO) {
    console.log(`Order #${order.id} saved — email skipped (RESEND_API_KEY / ORDER_EMAIL_TO not configured)`);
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
    return { sent: false, reason: 'email not configured (set RESEND_API_KEY, RESEND_FROM_EMAIL and ORDER_EMAIL_TO in Render)' };
  }
  try {
    await deliver({
      to,
      subject: 'Reset your Fragrances In admin password',
      text: [
        'You asked to reset your Fragrances In admin password.',
        '',
        `Reset it here (valid for 15 minutes): ${link}`,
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
    return { sent: false, reason: 'email not configured (set RESEND_API_KEY, RESEND_FROM_EMAIL and ORDER_EMAIL_TO in Render)' };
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

async function sendAiChatSummary({ transcript, questions }) {
  if (!isConfigured() || !process.env.ORDER_EMAIL_TO) {
    return { sent: false, reason: 'email not configured (set RESEND_API_KEY, RESEND_FROM_EMAIL and ORDER_EMAIL_TO in Render)' };
  }
  try {
    const lines = (transcript || []).map(m => `${m.role === 'user' ? 'Customer' : 'Assistant'}: ${m.text || ''}`);
    const qs = (questions || []).filter(Boolean);
    await deliver({
      to: process.env.ORDER_EMAIL_TO,
      subject: 'AI chat — customer questions (Fragrances In)',
      text: [
        `A customer finished a chat with the shop assistant on the Contact Us page.`,
        ``,
        `Questions asked:`,
        ...(qs.length ? qs.map(q => `- ${q}`) : ['- (none)']),
        ``,
        `Full conversation:`,
        ...lines,
        ``,
        `Sent at: ${new Date().toISOString()}`,
      ].join('\n'),
    }, 'AI chat summary email');
    console.log(`AI chat summary sent to ${process.env.ORDER_EMAIL_TO}`);
    return { sent: true };
  } catch (err) {
    console.error('AI chat summary email failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

async function sendSubscribeEmail(email) {
  if (!isConfigured() || !process.env.ORDER_EMAIL_TO) {
    return { sent: false, reason: 'email not configured (set RESEND_API_KEY, RESEND_FROM_EMAIL and ORDER_EMAIL_TO in Render)' };
  }
  try {
    await deliver({
      to: process.env.ORDER_EMAIL_TO,
      subject: `New subscriber — ${email} (Fragrances In)`,
      text: [
        `New newsletter subscriber — Fragrances In`,
        ``,
        `Email: ${email}`,
        ``,
        `Subscribed at: ${new Date().toISOString()}`,
      ].join('\n'),
    }, 'Subscribe email');
    console.log(`New subscriber ${email} emailed to ${process.env.ORDER_EMAIL_TO}`);
    return { sent: true };
  } catch (err) {
    console.error('Subscribe email failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendOrderEmail, sendResetEmail, sendContactEmail, sendAiChatSummary, sendSubscribeEmail, isConfigured };
