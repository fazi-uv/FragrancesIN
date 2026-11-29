// Order emails for Fragrances In.
// Sends one email per order to ORDER_EMAIL_TO, using SMTP settings
// from environment variables. If email is not configured, it logs
// and skips — the order is still saved, never lost because of email.
//
// Render environment variables to set:
//   ORDER_EMAIL_TO   — your email, e.g. you@example.com
//   SMTP_HOST        — e.g. smtp.gmail.com
//   SMTP_PORT        — e.g. 587
//   SMTP_USER        — your SMTP / Gmail address
//   SMTP_PASS        — your SMTP password / Gmail App Password (never commit this)
//   SMTP_FROM        — optional, defaults to SMTP_USER
//
// Gmail note: use an App Password, not your normal Gmail password.
// SendGrid / Resend can also be used — they give you an SMTP host,
// user and password in the same way.
const nodemailer = require('nodemailer');

function isConfigured() {
  return Boolean(process.env.ORDER_EMAIL_TO && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function sendOrderEmail(order) {
  if (!isConfigured()) {
    console.log(`Order #${order.id} saved — email skipped (ORDER_EMAIL_TO / SMTP not configured)`);
    return { sent: false, reason: 'email not configured' };
  }
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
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
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: process.env.ORDER_EMAIL_TO,
      subject: `New order #${order.id} — Fragrances In ($${order.total || 0})`,
      text,
    });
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
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await transporter.sendMail({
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
    });
    return { sent: true };
  } catch (err) {
    console.error('Reset email failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

module.exports = { sendOrderEmail, sendResetEmail, isConfigured };
