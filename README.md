# Fragrances In — React front end

Luxury, minimalist fragrance store. React 18 + Create React App, ready for Vercel.

## How to upload to GitHub (fazi-uv/FragrancesIN)

1. Open https://github.com/fazi-uv/FragrancesIN
2. Click **Add file > Upload files**
3. Drag ALL files from this zip into GitHub — including `package.json`, `public/`, `src/`
   - Do NOT upload the zip file itself, and do NOT upload only the README.
   - If GitHub says README.md already exists, choose Replace / commit the upload anyway.
4. Commit to `main`.

## Deploy on Vercel

1. Vercel > your FragrancesIN project > Deployments > Redeploy, or push a new commit.
2. Framework Preset: **Create React App**
3. Root Directory: `./` (leave as it is)
4. Click **Deploy**. Vercel runs `npm install` then `npm run build`.

## Change the 10 products

Edit only `src/data/products.js` — name, price, notes, tag.
Product images: add image files to `public/images/` and add `image: '/images/your-photo.jpg'` to that product.

## What is inside

- Header: logo centred (FI monogram in a thin circle), Shop / Collection / About, Bag with count + total
- Hero: black luxury hero — "Find a scent that speaks for you."
- Shop: 10 placeholder products, filters All / Best Seller / New / Luxury
- Cart: slide-in bag, + / − quantity, remove, total, Checkout button
- Checkout is a placeholder for now — Stripe / PayPal will be connected in the next step (backend).

## Run locally (optional)

```
npm install
npm start
```
