# Deploying RUHIRAA on Hostinger

This project includes a full-stack React + Express storefront with JSON persistence (`data/*.json`), Atelier Admin CMS, and Razorpay checkout. Because it runs an Express API backend, deploy it on **Hostinger Node.js Web App Hosting** (hPanel) or a **Hostinger VPS**.

## Option A: Hostinger hPanel (Node.js Web App)

1. **Upload or Connect Repository**:
   - Push this project to GitHub (or upload the zip excluding `node_modules`, `dist`, and `dist-server`).
   - In **hPanel → Websites → Add Website → Node.js Web App**, connect your repository.
2. **Runtime & Commands**:
   - **Node.js Version**: Select **Node 22** (or **Node 20**).
   - **Build Command**: `npm run build`
   - **Start Command**:
     - On **Node 22**: `npm start`
     - On **Node 20**: `npm run start:prod`
3. **Environment Variables (hPanel → Environment Variables)**:
   - `NODE_ENV=production`
   - `APP_URL=https://yourdomain.com`
   - `ADMIN_SESSION_SECRET=<random-64-char-hex-string>`
   - `RUHIRAA_ADMIN_PASSCODE=<your-chosen-admin-passcode>`
   - `RAZORPAY_KEY_ID=<rzp_live_... or rzp_test_...>`
   - `RAZORPAY_KEY_SECRET=<your-razorpay-secret>`
   - `DATA_DIR=/home/<your-hostinger-user>/ruhiraa-data` *(recommended so Git redeployments do not overwrite `products.json`, `orders.json`, `subscribers.json`, or uploaded images)*

## Option B: Hostinger VPS (Ubuntu + PM2 + Nginx)

```bash
# 1. Install dependencies & build frontend + server bundle
npm ci
npm run build

# 2. Configure .env from .env.example
cp .env.example .env
# Edit .env with PORT=3000, NODE_ENV=production, DATA_DIR, ADMIN_SESSION_SECRET, RUHIRAA_ADMIN_PASSCODE, and Razorpay keys

# 3. Start with PM2
pm2 start dist-server/server.mjs --name ruhiraa
pm2 save
```

Proxy your domain via Nginx/LiteSpeed to `http://127.0.0.1:3000` with HTTPS enabled (required for Razorpay Checkout). Verify health at `https://yourdomain.com/api/health`.
