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
to the same value). Default starter password is `fragrances-admin` — change it.
Images: `POST /api/upload` (form field `image`, max 5 MB) returns
`{ "url": "/uploads/<file>" }`, served at `/uploads/...`. On Render free
plan the disk can reset on restart, so keep your originals.

## Order emails — one email per order

`POST /api/orders` saves the order and then tries to email it to you.
Set these Render environment variables (never put passwords in the repo):

- `ORDER_EMAIL_TO` — the email that receives every order
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`
- `SMTP_FROM` — optional, defaults to `SMTP_USER`

Current provider — **Brevo** (free plan, 300 emails/day). In Render
set these five values (the SMTP key is entered in Render by the shop
owner — never paste it in chat or in the repo):

- `SMTP_HOST=smtp-relay.brevo.com`
- `SMTP_PORT=587`
- `SMTP_USER=` the SMTP **login** shown in Brevo under
  **Settings > SMTP & API > SMTP tab** (looks like
  `xxx@smtp-brevo.com` — it is not your Brevo account email)
- `SMTP_PASS=` the SMTP **key** (starts with `xsmtpsib-`), made on the
  same page with **Generate SMTP key**. This is not the Brevo API key
  and not your Brevo account password.
- `SMTP_FROM=` an address you verified in Brevo under
  **Settings > Senders & IPs > Senders** (e.g. your own email) —
  Brevo only sends from a verified sender.
- `ORDER_EMAIL_TO=` the email that receives orders / contact messages.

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
