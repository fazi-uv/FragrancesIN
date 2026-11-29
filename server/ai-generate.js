// "Add with AI" for the Theme editor — POST /api/ai-generate.
//
// Works with NO key configured: a local template matcher covers the
// common requests (product grid, banner, offer / countdown, text
// block, trust badges, testimonials, newsletter, adding a product).
// If OPENAI_API_KEY is set in Render, the same request goes to the
// model first and the result is validated with the same sanitizer
// below; any failure falls back to the local matcher. No key is ever
// hardcoded — the env var is read here, on the server only.

const SECTION_TYPES = ['banner', 'text', 'products', 'trust', 'testimonials', 'countdown', 'newsletter'];
const ANCHORS = ['top', 'hero', 'trust', 'best', 'shop', 'story', 'subscribe', 'footer'];
// Theme fields an AI edit is allowed to change. Anything else in a
// model reply is dropped, so a bad reply can never corrupt the theme.
const THEME_PATCH_KEYS = [
  'heroHeadline', 'heroHeadlineEm', 'heroSubtext', 'heroButtonText',
  'bestHeading', 'storyHeading', 'storyText', 'subscribeEyebrow',
  'subscribeHeading', 'footerText', 'topbarText', 'logoText', 'headerBg',
  'heroHeadingSize', 'heroHeadingColor',
];
const COLOR_KEYS = ['primary', 'cream', 'gold', 'button'];
const SECTION_PATCH_KEYS = [
  'heading', 'text', 'buttonText', 'buttonLink', 'bg', 'textColor',
  'headingSize', 'headingColor', 'collection', 'count', 'endsInDays', 'items',
];

function str(v, max) {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, max || 500);
}
function isColor(v) {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
}
function cleanColor(v) {
  return isColor(v) ? v.trim().toLowerCase() : '';
}
function cleanLink(v) {
  const s = str(v, 120);
  return s.startsWith('#') || s.startsWith('http') ? s : '#shop';
}
function cleanItems(v, max) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, max || 4).map(it => ({
    title: str(it && it.title, 80),
    sub: str(it && it.sub, 120),
  })).filter(it => it.title || it.sub);
}
// One section, exactly the shape the shop renders. Unknown types,
// bad colours and over-long text are dropped or capped.
function sanitizeSection(raw, anchor) {
  if (!raw || typeof raw !== 'object') return null;
  const type = SECTION_TYPES.includes(raw.type) ? raw.type : null;
  if (!type) return null;
  const after = ANCHORS.includes(raw.after) ? raw.after : (ANCHORS.includes(anchor) ? anchor : 'hero');
  const section = {
    id: str(raw.id, 40) || `cs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    after,
    heading: str(raw.heading, 120),
    text: str(raw.text, 500),
    buttonText: str(raw.buttonText, 40),
    buttonLink: cleanLink(raw.buttonLink),
    bg: cleanColor(raw.bg),
    textColor: cleanColor(raw.textColor),
    headingSize: raw.headingSize === 'large' ? 'large' : 'normal',
    headingColor: cleanColor(raw.headingColor),
    collection: str(raw.collection, 60),
    count: Math.min(8, Math.max(1, Number(raw.count) || 4)),
    endsInDays: Math.min(30, Math.max(1, Number(raw.endsInDays) || 3)),
    items: cleanItems(raw.items, type === 'testimonials' ? 3 : 4),
  };
  if (type === 'countdown' && !section.endsInDays) section.endsInDays = 3;
  return section;
}
function sanitizeThemePatch(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const patch = {};
  for (const k of THEME_PATCH_KEYS) {
    if (k === 'heroHeadingSize') {
      if (raw[k] === 'large' || raw[k] === 'normal') patch[k] = raw[k];
    } else if (k === 'heroHeadingColor' || k === 'headerBg') {
      if (cleanColor(raw[k])) patch[k] = cleanColor(raw[k]);
    } else if (typeof raw[k] === 'string' && raw[k].trim()) {
      patch[k] = str(raw[k], k === 'storyText' || k === 'heroSubtext' ? 500 : 120);
    }
  }
  if (raw.colors && typeof raw.colors === 'object') {
    const colors = {};
    for (const k of COLOR_KEYS) if (cleanColor(raw.colors[k])) colors[k] = cleanColor(raw.colors[k]);
    if (Object.keys(colors).length) patch.colors = colors;
  }
  return Object.keys(patch).length ? patch : null;
}
function sanitizeSectionPatch(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const patch = {};
  for (const k of SECTION_PATCH_KEYS) {
    if (k === 'items') { const items = cleanItems(raw.items, 4); if (items.length) patch.items = items; }
    else if (k === 'count') { const n = Number(raw.count); if (n >= 1 && n <= 8) patch.count = Math.round(n); }
    else if (k === 'endsInDays') { const n = Number(raw.endsInDays); if (n >= 1 && n <= 30) patch.endsInDays = Math.round(n); }
    else if (k === 'headingSize') { if (raw.headingSize === 'large' || raw.headingSize === 'normal') patch.headingSize = raw.headingSize; }
    else if (k === 'bg' || k === 'textColor' || k === 'headingColor') { if (cleanColor(raw[k])) patch[k] = cleanColor(raw[k]); }
    else if (k === 'buttonLink') { if (typeof raw[k] === 'string' && raw[k].trim()) patch[k] = cleanLink(raw[k]); }
    else if (typeof raw[k] === 'string' && raw[k].trim()) patch[k] = str(raw[k], k === 'text' ? 500 : 120);
  }
  return Object.keys(patch).length ? patch : null;
}
function sanitizeProduct(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = str(raw.name, 60);
  const price = Number(raw.price);
  if (!name || !(price > 0)) return null;
  return {
    name,
    price: Math.round(price),
    notes: str(raw.notes, 120),
    tag: str(raw.tag, 20) || 'New',
    shade: isColor(raw.shade) ? raw.shade : '#3a0f14',
    category: str(raw.category, 40) || 'Signature',
    collection: str(raw.collection, 60),
    status: 'Available',
  };
}
// The model's reply may be wrapped in ```json fences or extra words.
function extractJson(text) {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = (fenced ? fenced[1] : text).trim();
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try { return JSON.parse(body.slice(start, end + 1)); } catch { return null; }
}

// ------------------------------------------------------------------
// Local template matcher — English and Roman Urdu. Runs with no key.
// ------------------------------------------------------------------
const COLOR_WORDS = {
  gold: '#c9a86a', golden: '#c9a86a', sunehra: '#c9a86a',
  burgundy: '#3a0f14', maroon: '#5c1a20', dark: '#3a0f14',
  red: '#a4133c', laal: '#a4133c', black: '#111111', kala: '#111111',
  white: '#ffffff', safed: '#ffffff', cream: '#f6efe6',
  pink: '#e8b4b8', gulabi: '#e8b4b8', green: '#1b4332', blue: '#1d3557',
};
function colorWord(p) {
  for (const [word, hex] of Object.entries(COLOR_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(p)) return hex;
  }
  return '';
}
function titleCase(s) {
  return s.replace(/\s+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());
}
// "add a product Oud Royal $55" / "product add karo Oud Royal 55" /
// 'add product "Oud Royal" for $55' — name + optional price.
function extractProduct(p) {
  if (!/\bproduct\b/.test(p)) return null;
  // Strip instruction filler first, so "product add karo Oud Royal 55"
  // becomes "product oud royal 55" instead of naming it "Add Karo…".
  const q = p.replace(/\b(add|create|banao|banayen|banado|karo|kar do|please|plz|ek|a|an|new|naya|mujhe|for me|here)\b/g, ' ').replace(/\s+/g, ' ');
  let m = q.match(/\bproduct\b\s+(?:named\s+|called\s+)?["']?([a-z][a-z0-9 '&-]{1,40}?)["']?\s*(?:for|at|price|rs\.?|pkr|\$)?\s*\$?\s*(\d{1,5})/);
  if (m) return { name: titleCase(m[1]), price: Number(m[2]) };
  const m2 = q.match(/\bproduct\b\s+(?:named\s+|called\s+)?["']?([a-z][a-z0-9 '&-]{1,40}?)["']?\s*$/);
  if (m2) return { name: titleCase(m2[1]), price: 49 };
  return null;
}
function countIn(p) {
  const m = p.match(/(\d+)\s*(products?|items?|fragrances?)/);
  return m ? Math.min(8, Math.max(1, Number(m[1]))) : 4;
}
function cleanHeading(p) {
  return titleCase(
    p.replace(/\b(add|banao|banayen|banado|create|make|please|plz|ek|a|an|the|new|naya|nayi|section|banner|wala|wali|kar|karo|do|chahiye|mujhe|for|me|here|yahan|par|mein|with|aur|ka|ki|ko)\b/g, ' ')
      .replace(/[^a-z0-9 %&'-]/g, ' ')
  ).slice(0, 60) || 'New Section';
}
// Rewrite text for an edit: strip the instruction words, keep the
// new wording the user typed (handles "change it to …", "make it …").
function rewriteText(p) {
  let s = p
    .replace(/^(change|set|make|update|edit|rewrite|likho|badlo|badal|change karo|edit karo|is ko|isko|isey|ise)\b\s*/i, '')
    .replace(/\b(this|that|the|a|an|it|heading|headline|title|text|button|is|ko|ka|ki|to|into|as|bana|banado|kardo|kar do|rakho)\b\s*/gi, ' ')
    .replace(/["']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

function matchLocal({ prompt, anchor, target, collections }) {
  const p = ` ${prompt.toLowerCase().replace(/\s+/g, ' ')} `;

  // --- Editing an existing element (theme field or AI section) ---
  if (target && (target.kind === 'theme' || target.kind === 'section')) {
    const isSection = target.kind === 'section';
    const color = colorWord(p);
    const bigger = /\b(bigger|large|bara|bari|big)\b/.test(p);
    const smaller = /\b(smaller|small|chota|choti)\b/.test(p);
    const bgWord = /\b(background|bg|peeche)\b/.test(p);
    if (isSection) {
      const patch = {};
      if (bigger) patch.headingSize = 'large';
      if (smaller) patch.headingSize = 'normal';
      if (color && bgWord) patch.bg = color;
      else if (color) patch.headingColor = color;
      const text = rewriteText(prompt);
      if (text && !color && !bigger && !smaller) {
        patch[/\b(text|paragraph|description|para)\b/.test(p) ? 'text' : 'heading'] = text.length > 120 ? text.slice(0, 120) : text;
      }
      if (!Object.keys(patch).length) return { message: 'I could not tell what to change — try e.g. "make the heading gold" or "change the heading to Summer Sale".' };
      return { sectionPatch: patch, message: 'Section updated in the preview — press Save Theme to make it live.' };
    }
    // Theme element edit.
    const key = target.key || '';
    if (key === 'colors') {
      const slot = /\bcream\b/.test(p) ? 'cream' : /\bgold\b/.test(p) ? 'gold' : /\bbutton\b/.test(p) ? 'button' : 'primary';
      if (color) return { themePatch: { colors: { [slot]: color } }, message: `Colour updated in the preview — press Save Theme to make it live.` };
      return { message: 'Tell me a colour, e.g. "make the primary colour gold".' };
    }
    if (key === 'heroImage' || key === 'storyImage') {
      return { message: 'Images cannot be generated by AI — upload a photo or paste an image link in the image editor instead.' };
    }
    if (key === 'heroHeadline') {
      const patch = {};
      if (bigger) patch.heroHeadingSize = 'large';
      if (smaller) patch.heroHeadingSize = 'normal';
      if (color) patch.heroHeadingColor = color;
      const text = rewriteText(prompt);
      if (text && !color && !bigger && !smaller) patch.heroHeadline = text.slice(0, 120);
      if (!Object.keys(patch).length) return { message: 'I could not tell what to change — try e.g. "make this heading bigger and gold".' };
      return { themePatch: patch, message: 'Headline updated in the preview — press Save Theme to make it live.' };
    }
    if (key === 'product' || key === 'menu') {
      return { message: 'Use the All Products tab for products, or the Menu tab for menu links — AI editing works on text, headings and colours in the preview.' };
    }
    if (key.startsWith('trust:')) {
      const i = Number(key.split(':')[1]);
      const text = rewriteText(prompt);
      if (!text) return { message: 'Type the new trust text, e.g. "Free delivery in Lahore".' };
      return { themePatch: {}, trustItem: { index: i, title: text.slice(0, 80) }, message: 'Trust item updated in the preview — press Save Theme to make it live.' };
    }
    const text = rewriteText(prompt);
    if (!text) return { message: 'Type the new text for this element.' };
    return { themePatch: { [key]: text.slice(0, 500) }, message: 'Text updated in the preview — press Save Theme to make it live.' };
  }

  // --- Adding something new ---
  // 1. A product: "add a product Oud Royal $55".
  const product = extractProduct(p);
  if (product) {
    return {
      product: sanitizeProduct(product),
      message: `"${product.name}" ($${product.price}) will be added to the shop — it shows in Best Sellers and the collection grid. Press Apply, then Save Theme is not needed for products.`,
    };
  }
  // 2. Product grids: new arrivals / best sellers / a named collection.
  const knownCollections = (collections || []).map(c => (c.name || '').toLowerCase()).filter(Boolean);
  let collection = '';
  for (const name of knownCollections) {
    if (name && p.includes(name)) { collection = (collections.find(c => (c.name || '').toLowerCase() === name) || {}).name || ''; break; }
  }
  if (/\bnew arrivals?\b/.test(p) || /\bnaya\b/.test(p)) {
    return {
      section: sanitizeSection({ type: 'products', after: anchor, heading: 'New Arrivals', text: 'The latest additions to the collection.', collection: 'New Arrivals', count: countIn(p) }, anchor),
      message: 'New Arrivals product grid added — it shows your newest products. Press Save Theme to make it live.',
    };
  }
  if (/\bbest ?sellers?\b/.test(p)) {
    return {
      section: sanitizeSection({ type: 'products', after: anchor, heading: 'Best Sellers', text: 'Our most-loved fragrances.', collection: 'Best Sellers', count: countIn(p) }, anchor),
      message: 'Best Sellers product grid added — press Save Theme to make it live.',
    };
  }
  if (collection) {
    return {
      section: sanitizeSection({ type: 'products', after: anchor, heading: titleCase(collection), text: `Fragrances from the ${collection} collection.`, collection, count: countIn(p) }, anchor),
      message: `${collection} product grid added — press Save Theme to make it live.`,
    };
  }
  if (/\bproducts?\b/.test(p) || /\bgrid\b/.test(p)) {
    return {
      section: sanitizeSection({ type: 'products', after: anchor, heading: cleanHeading(p), text: 'Shop the collection.', collection: '', count: countIn(p) }, anchor),
      message: 'Product grid added — press Save Theme to make it live.',
    };
  }
  // 3. Discount / offer / countdown banner.
  const pct = p.match(/(\d+)\s*%/);
  if (/\b(discount|offer|sale|countdown|deal|promo|off)\b/.test(p)) {
    const days = (p.match(/(\d+)\s*days?/) || [])[1];
    return {
      section: sanitizeSection({
        type: 'countdown', after: anchor,
        heading: pct ? `${pct[1]}% OFF — Limited Time Offer` : 'Special Offer — Limited Time',
        text: 'Shop your favourites before the offer ends.',
        buttonText: 'SHOP THE SALE', buttonLink: '#shop',
        bg: '#3a0f14', textColor: '#f6efe6', endsInDays: days ? Math.min(30, Number(days)) : 3,
      }, anchor),
      message: 'Offer banner with countdown added — press Save Theme to make it live.',
    };
  }
  // 4. Banner.
  if (/\bbanner\b/.test(p)) {
    return {
      section: sanitizeSection({ type: 'banner', after: anchor, heading: cleanHeading(p), text: '', buttonText: 'SHOP NOW', buttonLink: '#shop', bg: '#3a0f14', textColor: '#f6efe6' }, anchor),
      message: 'Banner added — press Save Theme to make it live.',
    };
  }
  // 5. Testimonials / reviews — clearly placeholders to replace.
  if (/\b(testimonials?|reviews?|feedback)\b/.test(p)) {
    return {
      section: sanitizeSection({
        type: 'testimonials', after: anchor, heading: 'What our customers say', text: '',
        items: [
          { title: '\u201CSmells amazing — my new favourite.\u201D', sub: '— A happy customer' },
          { title: '\u201CLong-lasting and so elegant.\u201D', sub: '— A happy customer' },
          { title: '\u201CBeautiful bottle, beautiful scent.\u201D', sub: '— A happy customer' },
        ],
      }, anchor),
      message: 'Testimonials added with placeholder quotes — click a quote in the preview to replace it with a real customer review, then Save Theme.',
    };
  }
  // 6. Trust badges.
  if (/\b(trust|shipping|authentic|guarantee|return|delivery)\b/.test(p)) {
    return {
      section: sanitizeSection({
        type: 'trust', after: anchor, heading: '', text: '',
        items: [
          { title: 'FREE SHIPPING', sub: 'on orders over $50' },
          { title: '100% AUTHENTIC', sub: 'products' },
          { title: 'PREMIUM QUALITY', sub: 'fragrances' },
          { title: 'EASY RETURNS', sub: 'within 14 days' },
        ],
      }, anchor),
      message: 'Trust badges added — press Save Theme to make it live.',
    };
  }
  // 7. Newsletter / subscribe.
  if (/\b(newsletter|subscribe|email list|join|sign ?up)\b/.test(p)) {
    return {
      section: sanitizeSection({ type: 'newsletter', after: anchor, heading: 'Join the Fragrances In list', text: 'Be the first to know about new arrivals and exclusive offers.' }, anchor),
      message: 'Newsletter section added — press Save Theme to make it live.',
    };
  }
  // 8. Fallback — a simple text section from the prompt itself.
  return {
    section: sanitizeSection({ type: 'text', after: anchor, heading: cleanHeading(p), text: 'Tap this text in the preview to write your own words here.' }, anchor),
    message: 'Text section added — click it in the preview to write your own words, then Save Theme.',
  };
}

// ------------------------------------------------------------------
// Optional live AI (OpenAI). Same output shape, same sanitizer.
// ------------------------------------------------------------------
async function callOpenAI({ prompt, anchor, target, theme, products, collections }) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const context = [
      `Section spot: ${anchor || 'hero'}.`,
      target ? `Editing: ${JSON.stringify(target)}.` : 'Adding a new section.',
      `Collections: ${(collections || []).map(c => c.name).join(', ') || 'none'}.`,
      `Products on the shop: ${(products || []).slice(0, 10).map(p => p.name).join(', ') || 'none'}.`,
      `Current hero headline: ${theme.heroHeadline || ''}. Best Sellers heading: ${theme.bestHeading || ''}.`,
    ].join('\n');
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 700,
        messages: [
          {
            role: 'system',
            content: 'You help a shop owner edit their fragrance store homepage. Reply with JSON only, no other text. Return exactly one of these shapes:\n'
              + '{"section": {"type": "banner"|"text"|"products"|"trust"|"testimonials"|"countdown"|"newsletter", "after": "top|hero|trust|best|shop|story|subscribe|footer", "heading": "...", "text": "...", "buttonText": "...", "buttonLink": "#shop", "bg": "#hex or empty", "textColor": "#hex or empty", "headingSize": "normal|large", "headingColor": "#hex or empty", "collection": "name or empty", "count": 4, "endsInDays": 3, "items": [{"title": "...", "sub": "..."}]}, "message": "short plain-English summary"}\n'
              + '{"product": {"name": "...", "price": 55, "notes": "...", "tag": "New", "category": "Signature", "collection": ""}, "message": "..."}\n'
              + '{"themePatch": {"heroHeadline": "...", "heroSubtext": "...", "bestHeading": "...", "storyHeading": "...", "storyText": "...", "subscribeHeading": "...", "footerText": "...", "topbarText": "...", "logoText": "...", "heroHeadingSize": "large|normal", "heroHeadingColor": "#hex", "colors": {"primary": "#hex", "gold": "#hex"}}, "message": "..."} — only when editing an existing element\n'
              + '{"sectionPatch": {"heading": "...", "text": "...", "buttonText": "...", "bg": "#hex", "headingColor": "#hex", "headingSize": "large|normal", "collection": "...", "count": 4}, "message": "..."} — only when editing an AI section\n'
              + 'The request may be in English or Roman Urdu. Never invent fake customer reviews as real — testimonials must be generic placeholder quotes. Never include an API key.',
          },
          { role: 'user', content: `${context}\n\nRequest: ${prompt}` },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    return extractJson(text);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeAiResult(raw, input) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  if (raw.section) {
    const s = sanitizeSection(raw.section, input.anchor);
    if (!s) return null;
    out.section = s;
  }
  if (raw.sectionPatch) {
    const sp = sanitizeSectionPatch(raw.sectionPatch);
    if (sp) out.sectionPatch = sp;
  }
  if (raw.themePatch) {
    const tp = sanitizeThemePatch(raw.themePatch);
    if (tp) out.themePatch = tp;
  }
  if (raw.trustItem && typeof raw.trustItem.index === 'number') {
    out.trustItem = { index: raw.trustItem.index, title: str(raw.trustItem.title, 80) };
  }
  if (raw.product) {
    const pr = sanitizeProduct(raw.product);
    if (pr) out.product = pr;
  }
  if (!out.section && !out.sectionPatch && !out.themePatch && !out.product && !out.trustItem) return null;
  out.message = str(raw.message, 200) || 'Generated — review it in the preview before saving.';
  return out;
}

async function generateSection(input) {
  const ai = await callOpenAI(input);
  if (ai) {
    const cleaned = sanitizeAiResult(ai, input);
    if (cleaned) return { ...cleaned, source: 'ai' };
  }
  return { ...matchLocal(input), source: 'template' };
}

module.exports = { generateSection, matchLocal, sanitizeSection, sanitizeThemePatch, sanitizeSectionPatch, sanitizeProduct };
