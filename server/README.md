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

## Next step

Connect the React front end to this API: set the front end's API URL to
your Render URL, and replace the local product list with a fetch to
`/api/products`. Then the admin panel can add products here and they will
show live on the website.
