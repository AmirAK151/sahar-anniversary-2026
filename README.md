# Sahar Anniversary

A responsive Persian RTL anniversary microsite with a server-backed love-points wallet, approval-only kiss points, a four-option equal-probability gift wheel, and a private admin panel.

## Run locally

```bash
npm install
ADMIN_PASSWORD='choose-a-strong-password' SESSION_SECRET='a-long-random-secret' npm start
```

Open `http://localhost:3000`. Admin: `http://localhost:3000/admin`.

## Deploy on Render

Create a **Web Service** from this repository. Runtime: Node. Build command: `npm install`. Start command: `npm start`.

Add environment variables:
- `ADMIN_PASSWORD`: a strong private admin password.
- `SESSION_SECRET`: a long random secret, different from the admin password.
- `NODE_ENV`: `production`.

Attach a persistent disk mounted at `/data` (at least 1 GB). The app stores its state at `/data/state.json` on Render, so approval and wheel state survive restarts. The site uses `DATA_DIR=/data` automatically on Render.

Admin URL: `https://YOUR-SERVICE.onrender.com/admin`.

## Notes

- The wheel has exactly four equal-probability results: کیف، ساعت، کفش، لباس.
- A kiss action creates a pending approval; it does not add points by itself.
- Approval adds 100 points. Spinning consumes those 100 points and can happen once per deployment state.
- Replace the three files in `public/assets` if the photo order needs adjustment.
