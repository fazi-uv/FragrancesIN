// Live tracking via 17TRACK — Tracking API v2.4.
//
// Why 17TRACK and not the USPS API directly: the shop owner has no
// EIN and no US address, so he cannot get USPS API credentials.
// 17TRACK is an aggregator: one free account (email signup only, no
// credit card) covers USPS, FedEx, DHL, UPS and 2,100+ carriers, and
// needs no carrier account at all.
//
// How the owner gets the key (free):
//   1. Sign up at https://api.17track.net (email only).
//   2. Dashboard → Settings → Security Key — copy the key.
//   3. Set it in Render as TRACK17_API_KEY (never in chat, never in
//      code). New accounts get a one-time allocation of 200 free
//      tracking numbers; each registered number counts once.
//
// API shape (verified against the official v2.4 docs):
//   Base: https://api.17track.net/track/v2.4
//   Auth: header "17token: <key>", Content-Type: application/json,
//         every call is a POST with a JSON array body.
//   Flow: POST /gettrackinfo [{ number }] FIRST — a number already
//         tracked by 17TRACK (e.g. checked on 17track.net) answers
//         here and must never be blocked by the register step.
//         Only if gettrackinfo rejects with -18019902 (not
//         registered) do we POST /register [{ number }] (carrier
//         auto-detected; a number already registered answers
//         -18019901, which is fine), then call /gettrackinfo again.
//         If that register then rejects, we do NOT throw its error —
//         we fall through to the second gettrackinfo result (the
//         existing no-record / pendingSync handling).
//         Note: /getRealTimeTrackInfo does NOT support USPS, so the
//         gettrackinfo flow is the right one for USPS.
//   Reply: { code: 0, data: { accepted: [{ number, carrier,
//         track_info: { latest_status: { status, sub_status },
//         latest_event, time_metrics: { estimated_delivery_date:
//         { from, to } }, tracking: { providers: [{ provider:
//         { name }, events: [{ time_iso, time_utc, time_raw:
//         { date, time }, description, location, stage, address:
//         { city, state, country, postal_code } }] }] } } }],
//         rejected: [{ number, error: { code, message } }] } }
//   Rate limit: 3 requests/second.
//
// With no key set, track() reports configured: false and nothing is
// called; the front end then shows a friendly message plus a link to
// the official USPS tracking page instead of failing.

const API_BASE = 'https://api.17track.net/track/v2.4';

// 17TRACK tracking numbers are a continuous run of 5–50 letters and
// digits. Anything else is rejected before any call is made.
function cleanNumber(raw) {
  const n = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-Z0-9]{5,50}$/.test(n) ? n : null;
}

function isConfigured() {
  return Boolean(process.env.TRACK17_API_KEY);
}

// Official USPS tracking page for one number — the graceful fallback
// when 17TRACK is not set up yet (the shop ships with USPS).
function uspsTrackingUrl(number) {
  return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(number)}`;
}

function fail(message, status, number) {
  const err = new Error(message);
  err.status = status;
  err.trackingNumber = number;
  // Only link out when the number itself is well-formed.
  const clean = cleanNumber(number);
  err.uspsUrl = clean ? uspsTrackingUrl(clean) : '';
  return err;
}

async function call17(endpoint, body) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'POST',
    headers: {
      '17token': process.env.TRACK17_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { httpStatus: res.status, data };
}

// Log a raw 17TRACK rejection (code + message only — never the API
// key) so the exact code is visible in Render logs next time.
function logRejection(kind, rej) {
  const err = (rej && rej.error && typeof rej.error === 'object') ? rej.error : {};
  console.error('[track17] %s rejected', kind, { code: err.code, message: err.message });
}

// Register the number with 17TRACK (consumes one quota unit per new
// number; re-registering an already-registered number is free and
// answers -18019901, which we treat as success).
async function register(number) {
  const { httpStatus, data } = await call17('/register', [{ number }]);
  if (httpStatus === 401 || (data && data.code === -18010002)) {
    console.error('[track17] 17TRACK rejected the key', { httpStatus });
    throw fail('Could not check tracking just now — please check the number and try again.', 502, number);
  }
  if (httpStatus === 429) {
    throw fail('Tracking is busy just now — please try again in a minute.', 502, number);
  }
  if (!data || typeof data !== 'object') {
    throw fail('Could not check tracking just now — please check the number and try again.', 502, number);
  }
  if (data.code !== 0) {
    console.error('[track17] register failed', { httpStatus, code: data.code });
    throw fail('Could not check tracking just now — please check the number and try again.', 502, number);
  }
  const rejected = (data.data && Array.isArray(data.data.rejected)) ? data.data.rejected : [];
  const rej = rejected.find(r => String(r.number || '').toUpperCase() === number);
  if (rej && rej.error) {
    logRejection('register', rej);
    const code = rej.error.code;
    if (code === -18019901) return; // already registered — fine
    if (code === -18019903) {
      throw fail('Could not work out which carrier this number belongs to — check the number and try again.', 404, number);
    }
    if (code === -18019902) return; // oddly worded "not registered" on register — retry via gettrackinfo below
    throw fail('Could not check tracking just now — please check the number and try again.', 404, number);
  }
}

const STATUS_LABELS = {
  NotFound: 'Not found yet — the carrier has no record of this parcel so far',
  InfoReceived: 'Label created — the carrier has your order info and is about to pick it up',
  InTransit: 'In transit',
  Expired: 'In transit for a long time — not delivered yet',
  AvailableForPickup: 'Arrived — ready for pickup',
  OutForDelivery: 'Out for delivery',
  DeliveryFailure: 'Delivery was attempted but did not succeed',
  Delivered: 'Delivered',
  Exception: 'There is an exception with this parcel — see the events below',
};

function pick(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return '';
}

function formatEvent(ev) {
  const e = ev && typeof ev === 'object' ? ev : {};
  const raw = e.time_raw && typeof e.time_raw === 'object' ? e.time_raw : {};
  const date = pick(raw, ['date']) || (typeof e.time_iso === 'string' ? e.time_iso.slice(0, 10) : '');
  const time = pick(raw, ['time']) || (typeof e.time_iso === 'string' && e.time_iso.length > 11 ? e.time_iso.slice(11, 16) : '');
  const addr = e.address && typeof e.address === 'object' ? e.address : {};
  const place = pick(e, ['location']) || [pick(addr, ['city']), pick(addr, ['state']), pick(addr, ['country'])].filter(Boolean).join(', ');
  const translated = e.description_translation && typeof e.description_translation === 'object'
    ? pick(e.description_translation, ['description']) : '';
  return {
    date: date || '',
    time: time || '',
    place: String(place || '').trim(),
    description: translated || pick(e, ['description', 'stage']) || '',
  };
}

function normalizeTracking(entry, number) {
  const info = (entry && entry.track_info && typeof entry.track_info === 'object') ? entry.track_info : {};
  const latest = (info.latest_status && typeof info.latest_status === 'object') ? info.latest_status : {};
  const statusKey = pick(latest, ['status']) || 'NotFound';
  const providers = (info.tracking && Array.isArray(info.tracking.providers)) ? info.tracking.providers : [];
  const carrierName = entry && entry.carrierName
    || (providers[0] && providers[0].provider && providers[0].provider.name) || '';
  const events = [];
  for (const p of providers) {
    for (const ev of (Array.isArray(p.events) ? p.events : [])) {
      const f = formatEvent(ev);
      if (f.description || f.date) events.push(f);
    }
  }
  // Newest first — the API returns oldest first.
  events.reverse();
  const edd = (info.time_metrics && info.time_metrics.estimated_delivery_date) || {};
  const from = pick(edd, ['from']);
  const to = pick(edd, ['to']);
  const expectedDelivery = from && to && from !== to
    ? `${from.slice(0, 10)} to ${to.slice(0, 10)}`
    : (to || from || '').slice(0, 10);
  const sub = pick(latest, ['sub_status_descr', 'sub_status']);
  return {
    trackingNumber: (entry && entry.number) || number,
    carrier: carrierName || 'USPS',
    status: STATUS_LABELS[statusKey] || statusKey,
    statusCode: statusKey,
    subStatus: sub || '',
    expectedDelivery,
    events,
  };
}

// One /gettrackinfo lookup. Returns { entry } when 17TRACK has the
// number, or { rejected } (the rejected entry, if any) when it does
// not — the caller decides what that means. Transport, auth and
// rate-limit failures still throw, as before.
async function getTrackInfo(number) {
  let httpStatus, data;
  try {
    ({ httpStatus, data } = await call17('/gettrackinfo', [{ number }]));
  } catch (err) {
    throw fail('Could not check tracking just now — please check the number and try again.', 502, number);
  }
  if (httpStatus === 401 || (data && data.code === -18010002)) {
    console.error('[track17] 17TRACK rejected the key', { httpStatus });
    throw fail('Could not check tracking just now — please check the number and try again.', 502, number);
  }
  if (httpStatus === 429) {
    throw fail('Tracking is busy just now — please try again in a minute.', 502, number);
  }
  if (!data || data.code !== 0 || !data.data) {
    throw fail('Could not check tracking just now — please check the number and try again.', 502, number);
  }
  const accepted = Array.isArray(data.data.accepted) ? data.data.accepted : [];
  const entry = accepted.find(a => String(a.number || '').toUpperCase() === number) || accepted[0];
  if (entry) return { entry };
  const rejected = Array.isArray(data.data.rejected) ? data.data.rejected : [];
  const rej = rejected.find(r => String(r.number || '').toUpperCase() === number);
  if (rej && rej.error) logRejection('gettrackinfo', rej);
  return { rejected: rej || null };
}

// Registered a moment ago, but the carrier has not synced yet —
// 17TRACK usually has results within seconds to a few minutes.
function pendingSyncResult(number) {
  return {
    trackingNumber: number,
    carrier: 'USPS',
    status: STATUS_LABELS.NotFound,
    statusCode: 'NotFound',
    subStatus: '',
    expectedDelivery: '',
    events: [],
    configured: true,
    uspsUrl: uspsTrackingUrl(number),
    pendingSync: true,
  };
}

async function track(rawNumber) {
  const number = cleanNumber(rawNumber);
  if (!number) {
    throw fail('That does not look like a tracking number — check it and try again.', 400, String(rawNumber || ''));
  }
  if (!isConfigured()) {
    const err = fail('Live tracking is not set up yet on the shop.', 503, number);
    err.configured = false;
    throw err;
  }
  if (typeof fetch !== 'function') {
    throw fail('Live tracking is unavailable right now — please try the USPS site.', 502, number);
  }
  // Step 1: look the number up first. A number already tracked by
  // 17TRACK answers here and must never be blocked by register.
  const first = await getTrackInfo(number);
  if (first.entry) {
    return { ...normalizeTracking(first.entry, number), configured: true, uspsUrl: uspsTrackingUrl(number) };
  }
  // Only "not registered" (-18019902) earns a register attempt.
  // Any other rejection means 17TRACK has no record of the number.
  if (!first.rejected || !first.rejected.error || first.rejected.error.code !== -18019902) {
    throw fail('There is no record of that number yet — it may be too new, or check the number and try again.', 404, number);
  }
  // Step 2: register, best effort. If register rejects, do NOT throw
  // its error — fall through to the second lookup below, which
  // decides the outcome (a result, pendingSync, or no-record).
  try {
    await register(number);
  } catch (err) {
    console.error('[track17] register failed before retry', { number, status: err.status, message: err.message });
  }
  // Step 3: fetch the details again.
  const second = await getTrackInfo(number);
  if (second.entry) {
    return { ...normalizeTracking(second.entry, number), configured: true, uspsUrl: uspsTrackingUrl(number) };
  }
  if (second.rejected && second.rejected.error && second.rejected.error.code === -18019902) {
    return pendingSyncResult(number);
  }
  throw fail('There is no record of that number yet — it may be too new, or check the number and try again.', 404, number);
}

module.exports = { track, cleanNumber, isConfigured, uspsTrackingUrl };
