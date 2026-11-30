// Contact Us AI agent — POST /api/ai-chat.
//
// Works with NO key configured: a local rule/template matcher answers
// from the REAL product list (from the store) and the real store facts
// (Cash on Delivery only, free delivery over $50, 14-day returns,
// authenticity check at #verify). It never invents a product, a price
// or a policy — anything it cannot answer from real data gets a polite
// pointer to the Contact Us form.
// If OPENAI_API_KEY is set in Render, the same question goes to the
// model first (grounded with the same product list and facts); any
// failure falls back to the local matcher. No key is ever hardcoded —
// the env var is read here, on the server only.

const STORE_FACTS = [
  'Payment is Cash on Delivery only. No payment is taken online yet.',
  'Delivery is free on orders over $50. For smaller orders the shop confirms any delivery charge when the order is placed.',
  '14-day easy returns.',
  'All fragrances are 100% authentic. A product can be checked with its serial code on the Verify Product page (#verify).',
  'Questions the assistant cannot answer should go through the Contact Us form — the shop replies by email.',
];

function cleanProducts(products) {
  if (!Array.isArray(products)) return [];
  return products
    .filter(p => p && p.status !== 'Disabled')
    .map(p => ({
      name: String(p.name || p.id || 'Fragrance'),
      price: Number(p.price) || 0,
      notes: String(p.notes || ''),
      stock: typeof p.stock === 'number' ? p.stock : null,
      category: String(p.category || ''),
    }));
}

function productLine(p) {
  const stock = p.stock === null ? '' : p.stock <= 0 ? ' — currently out of stock'
    : p.stock <= 5 ? ` — only ${p.stock} left in stock` : ' — in stock';
  const notes = p.notes ? ` (${p.notes})` : '';
  return `• ${p.name} — $${p.price}${notes}${stock}`;
}

function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Find a product the customer named (full or partial name match).
function findProduct(q, products) {
  const words = norm(q).split(' ').filter(w => w.length > 2);
  if (!words.length) return null;
  let best = null;
  let bestScore = 0;
  for (const p of products) {
    const name = norm(p.name);
    let score = 0;
    for (const w of words) if (name.includes(w)) score += 1;
    // A long distinctive word (e.g. "eternity", "mademoiselle") counts double.
    for (const w of words) if (w.length >= 6 && name.includes(w)) score += 1;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return bestScore > 0 ? best : null;
}

function answerLocal(message, products) {
  const q = norm(message);
  const list = products;

  // Greeting.
  if (/^(hi|hello|hey|salam|assalam|aoa|good (morning|afternoon|evening))\b/.test(q) || q === 'hi' || q === 'hello') {
    return 'Hello! I can help with our fragrances, prices, delivery, Cash on Delivery and authenticity. What would you like to know?';
  }
  // Thanks.
  if (/\b(thank|thanks|shukran|shukriya)\b/.test(q)) {
    return 'You are most welcome! Anything else about our fragrances?';
  }
  // A named product — price, notes and stock for that one.
  const named = findProduct(q, list);
  if (named && /\b(price|cost|how much|much|detail|about|stock|available|notes|smell|fragrance)\b/.test(q)) {
    return `${productLine(named)}\n${named.category ? `Collection: ${named.category}. ` : ''}Want me to tell you about another one?`;
  }
  if (named) return `${productLine(named)}`;
  // Cheapest / most expensive.
  if (/\bcheapest|lowest price|least expensive\b/.test(q) && list.length) {
    const p = [...list].sort((a, b) => a.price - b.price)[0];
    return `Our lowest-priced fragrance is ${productLine(p)}`;
  }
  if (/\b(most expensive|priciest|premium|luxury)\b/.test(q) && list.length) {
    const p = [...list].sort((a, b) => b.price - a.price)[0];
    return `Our most premium fragrance is ${productLine(p)}`;
  }
  // Full list / what do you have.
  if (/\b(list|all|show|collection|products|have|available|menu|catalogue|catalog)\b/.test(q)
    || /\bwhat (do you|you) (have|sell|offer)\b/.test(q) || /\bprice list\b/.test(q)) {
    if (!list.length) return 'Our collection is being updated — please check the shop page or send us a message through the Contact Us form.';
    return `Here is our collection:\n${list.map(productLine).join('\n')}\nAsk me about any one of them for more detail.`;
  }
  // Price in general, no product named.
  if (/\b(price|pricing|cost|how much|charges?|rate)\b/.test(q)) {
    if (!list.length) return 'Prices vary by fragrance — please tell me which one you mean.';
    return `Prices start at $${Math.min(...list.map(p => p.price))}. Here are all of them:\n${list.map(productLine).join('\n')}`;
  }
  // Delivery / shipping.
  if (/\b(deliver|delivery|shipping|ship|arrive|dispatch|when.*(get|come|receive)|how long)\b/.test(q)) {
    return 'Delivery is free on orders over $50. For smaller orders the shop confirms any delivery charge when your order is placed. Payment is Cash on Delivery — you pay when your order arrives.';
  }
  // Payment / COD.
  if (/\b(pay|payment|cod|cash|card|online pay|stripe|paypal)\b/.test(q)) {
    return 'We take Cash on Delivery only — no payment is taken online yet. You pay when your order arrives. Online payment (Stripe / PayPal) is coming soon.';
  }
  // Authenticity / real / fake / verify.
  if (/\b(authentic|real|original|genuine|fake|verify|verification|serial)\b/.test(q)) {
    return 'All our fragrances are 100% authentic. You can check any product with its serial code on the Verify Product page (#verify) — an exact match means Authentic.';
  }
  // Returns / refund.
  if (/\b(return|refund|exchange|replace)\b/.test(q)) {
    return 'We offer 14-day easy returns. If something is not right with your order, send us a message through the Contact Us form with your order number and we will help.';
  }
  // Order status / tracking.
  if (/\b(order|track|tracking|status|where.*order|my order)\b/.test(q)) {
    return 'To check an order, please send us your order number through the Contact Us form below and the shop will look it up for you.';
  }
  // Human / contact.
  if (/\b(human|agent|person|someone|contact|email|call|whatsapp|phone)\b/.test(q)) {
    return 'You can reach the shop through the Contact Us form on this page — send your question there and we will reply to your email as soon as we can.';
  }
  // Fallback — never invent.
  return 'I am not sure about that one. Please send your question through the Contact Us form below and the shop will reply to your email — or ask me about a fragrance, its price, delivery, Cash on Delivery or authenticity.';
}

// ------------------------------------------------------------------
// Optional live AI (OpenAI). Same grounding, same fallback.
// ------------------------------------------------------------------
async function callOpenAI(message, products) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const productText = products.map(p => `${p.name}: $${p.price}${p.notes ? ` (${p.notes})` : ''}${p.stock !== null ? `, stock ${p.stock}` : ''}`).join('\n') || 'No products listed.';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: [
              'You are the Fragrances In shop assistant on the Contact Us page. Answer in short, simple, friendly English.',
              'Answer ONLY from the product list and store facts below. Never invent a product, price or policy. If the question cannot be answered from them, say you are not sure and ask the customer to use the Contact Us form.',
              '',
              'Products:',
              productText,
              '',
              'Store facts:',
              ...STORE_FACTS,
            ].join('\n'),
          },
          { role: 'user', content: String(message).slice(0, 500) },
        ],
        temperature: 0.3,
        max_tokens: 300,
      }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    const reply = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    return reply && typeof reply === 'string' && reply.trim() ? reply.trim().slice(0, 1000) : null;
  } catch (err) {
    console.error('Contact AI (OpenAI) failed, using local answers:', err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function answerChat({ message, products }) {
  const list = cleanProducts(products);
  const q = String(message || '').trim();
  if (!q) return 'Please type a question — for example, ask about a fragrance or its price.';
  try {
    const live = await callOpenAI(q, list);
    if (live) return live;
  } catch (err) {
    console.error('Contact AI (OpenAI) error, using local answers:', err.message);
  }
  return answerLocal(q, list);
}

module.exports = { answerChat };
