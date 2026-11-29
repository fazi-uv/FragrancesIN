# Fragrances In — Backend (Node.js)

Database name: **Fragrance Database**
Storage in this starter: `server/data/fragrance-database.json`

## Run locally

```bash
cd server
npm install
npm start
# http://localhost:3001/api/health
# http://localhost:3001/api/products
```

## API

- `GET /api/health` — server + database name
- `GET /api/products` — all products
- `GET /api/products/:id` — one product
- `POST /api/products` — add a product `{ name, price, notes, tag, shade }`
- `PUT /api/products/:id` — update a product
- `DELETE /api/products/:id` — remove a product
- `POST /api/orders` — create an order `{ items, total, customer }`
- `GET /api/orders` — all orders

## Deploy on Render (free)

1. Render dashboard → New → Web Service → connect `fazi-uv/FragrancesIN`
2. Root Directory: `server`
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Environment variable: `DATABASE_NAME` = `Fragrance Database`
6. Deploy. Your API will be at `https://<your-service>.onrender.com/api/products`

Note: the JSON file database resets if Render restarts a free service
with a fresh disk. For permanent storage, the next step is MongoDB Atlas
(free) or Render Postgres — the API routes stay the same.

## Admin panel — password + image upload

Admin writes need the password in the `x-admin-password` header:
`POST/PUT/DELETE /api/products`, `POST /api/upload`, `GET /api/orders`.
Set `ADMIN_PASSWORD` in Render (and `REACT_APP_ADMIN_PASSWORD` in Vercel
to the same value). There is no default password in the code — if neither
is set, no password will log in.
Images: `POST /api/upload` (form field `image`, max 5 MB) returns
`{ "url": "/uploads/<file>" }`, served at `/uploads/...`. On Render free
plan the disk can reset on restart, so keep your originals.

## Order emails — one email per order

`POST /api/orders` saves the order and then tries to email it to you.
Set these Render environment variables (never put keys in the repo):

- `ORDER_EMAIL_TO` — the email that receives every order
- `RESEND_API_KEY` — Resend API key (starts with `re_`), made in the
  Resend dashboard under API Keys. A send-only key is enough. Entered
  in Render by the shop owner — never paste it in chat or in the repo.
- `RESEND_FROM_EMAIL` — the sender address, e.g. `onboarding@resend.dev`.
  Until a domain is verified in Resend, its test sender only delivers
  to the Resend account owner's own email.

Current provider — **Resend** (free tier, 3000 emails/month, max
100/day) via its HTTPS API. If `RESEND_API_KEY` is not set, the
backend falls back to SMTP with these variables:

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
- `SMTP_FROM` — optional, defaults to `SMTP_USER`

Gmail also works with the same variables (`SMTP_HOST=smtp.gmail.com`,
`SMTP_PORT=587`, `SMTP_PASS` = a Gmail App Password, not your normal
Gmail password). No provider value is hardcoded in the code — the
backend reads all of the above from the environment, so switching
provider is only changing the Render env vars and redeploying.
If email is not configured, orders are still saved and the response says
`emailSent: false, emailReason: "email not configured"`.

## Next step

Connect the React front end to this API: set the front end's API URL to
your Render URL, and replace the local product list with a fetch to
`/api/products`. Then the admin panel can add products here and they will
show live on the website.
