# DONET

DONET is a monochrome web platform for creator donations and live interaction. This repository contains:

- React + Vite + Tailwind frontend
- Express + Prisma + MySQL API
- Socket.IO realtime notifications and OBS overlays
- QRIS payments through KiPay
- Creator dashboard and admin console

Design direction: strict black-and-white palette (`#111111`, `#080808`, `#F4F4F2`, `#FFFFFF`, `#8B8B8B`), Inter / Plus Jakarta Sans / JetBrains Mono typography, restrained status colors, and a monochrome WebGL ambient background.

## Features

- Landing page, creator directory, public donation pages at `/@username`
- Auth: register, email OTP verification via Gmail SMTP, login, refresh token rotation, forgot/reset password
- Roles: `ADMIN` and `USER` — public registration always creates `USER` accounts; viewers do not need an account
- QRIS donations with realtime status (`PENDING` → `PAID` / `EXPIRED` / `FAILED`)
- Multi-currency display (IDR/USD/MYR/SGD/EUR/GBP/JPY); QRIS always settles in IDR and stores the rate used
- Creator wallet ledger (`pending` / `available` / `reserved`), payout requests, admin bank account verification
- Goals & milestones, supporter levels/leaderboard, achievements, media sharing with moderation and replay queue
- Media attachments: device uploads (JPG/JPEG/PNG/WEBP/MP4/WEBM) stored on Cloudinary with server-side MIME/signature/size validation, plus YouTube/Shorts/TikTok links
- Per-creator media permissions: image uploads, video uploads, links, and max upload size
- OBS overlays via transparent token URL: donation alert, goal, media, playlist, top supporter, recent donor, achievement, challenge, leaderboard
- Creator webhook endpoints (HMAC-SHA256, retries)
- Admin: users/creators, payments, payouts, bank accounts, media moderation, reports, webhooks, settings, activity logs

## Stack

- React 19, Vite 7, Tailwind CSS 3, TanStack Query, Zustand, Socket.IO client, Framer Motion
- Node.js, Express 5, Prisma 6, MySQL 8, Socket.IO, Zod, JWT, bcryptjs, Multer
- QR codes: `qrcode` / `qrcode.react`
- Dev runner: `nodemon` (API) + `concurrently` + Vite

## Project structure

```text
.
├─ prisma/                 # schema + clean-database reset script
├─ server/src/             # Express API, routes, services, realtime
├─ shared/                 # currency + zod schemas
├─ src/                    # React app (pages/components/lib/stores)
├─ tests/                  # vitest unit + API smoke tests
├─ .env.example
└─ package.json
```

## Requirements

- Node.js 20+ (latest LTS recommended)
- MySQL 8 running locally on `127.0.0.1:3306`

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy the environment file:

```bash
cp .env.example .env
```

On PowerShell:

```powershell
Copy-Item .env.example .env
```

3. Fill in the minimum `.env` values:

```env
DATABASE_URL="mysql://root@127.0.0.1:3306/donet"
PORT=4000
APP_URL="https://donet-stream.vercel.app"
API_URL="https://donet-stream.vercel.app"
JWT_ACCESS_SECRET="random-string-at-least-32-characters"
JWT_REFRESH_SECRET="random-string-at-least-32-characters"
PAYMENT_PROVIDER="sandbox"
SANDBOX_ENABLED=true
SANDBOX_AUTO_SETTLE_MINUTES=1
DEV_EXPOSE_OTP=true
```

Notes:
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are required (minimum 32 characters).
- `SANDBOX_ENABLED` is always disabled when `NODE_ENV=production`.
- `DEV_EXPOSE_OTP=true` only works outside production. With `SEND_OTP_IN_RESPONSE=false`, OTP codes are never included in API responses — they are emailed through Gmail SMTP or printed to the API console in development.

4. Generate the Prisma client and push the schema:

```bash
npm run db:generate
npm run db:push
```

5. Optional — reset to a completely empty database (zero users, creators, donations, or settings):

```bash
npm run db:seed
```

## Running the app

Start API and web together:

```bash
npm run dev
```

`npm run dev` runs the API through `nodemon` (auto-restarts when files in `server/src`, `shared`, or `prisma/schema.prisma` change) and Vite on port 5173.

Or separately:

```bash
npm run dev:api   # https://donet-stream.vercel.app
npm run dev:web   # https://donet-stream.vercel.app
```

Build the frontend:

```bash
npm run build
```

Run production (API + built `dist/`):

```bash
npm run build
npm run start
```

## First admin bootstrap

A clean database has no accounts and no seeded demo data. Public registration (`/register`) always creates a standard `USER` account.

To create the first administrator while no `ADMIN` exists:

```bash
curl https://donet-stream.vercel.app/api/setup/status
```

```bash
curl -X POST https://donet-stream.vercel.app/api/setup/admin ^
  -H "Content-Type: application/json" ^
  -H "x-setup-token: YOUR_SETUP_TOKEN" ^
  -d "{\"name\":\"Admin\",\"email\":\"admin@example.com\",\"password\":\"YourPassword123!\"}"
```

- Set `SETUP_TOKEN` in `.env` to require the `x-setup-token` header.
- In production (`NODE_ENV=production`), `SETUP_TOKEN` is required for bootstrap.
- The endpoint returns `409` once any administrator exists.

All local URLs use `APP_URL` (`https://donet-stream.vercel.app`), e.g.:

- `https://donet-stream.vercel.app/@username`
- `https://donet-stream.vercel.app/receipt/<reference>`
- `https://donet-stream.vercel.app/overlay/<slug>/<token>`

## Payments — KiPay QRIS

- `PAYMENT_PROVIDER="kipay"` uses KiPay (`KIPAY_BASE_URL`, `KIPAY_API_KEY`, `KIPAY_PAYMENT_URL`, `KIPAY_WEBHOOK_SECRET`).
- `PAYMENT_PROVIDER="sandbox"` creates simulated QRIS payments for local development (auto-disabled in production).
- Webhook endpoint: `POST /api/webhooks/kipay` — authenticated with the configured HMAC/webhook secret; unverified payloads are rejected.
- Donation status is **never** marked paid by the frontend redirect or button. The checkout page polls `GET /api/public/donations/:reference`, and payment confirmation only comes from a verified webhook (or the explicit sandbox simulation endpoint in non-production).
- All balance changes are written to the append-only `WalletTransaction` ledger.

## Media uploads — Cloudinary

- Client uploads call `POST /api/uploads/media` (multipart fields: `username`, `file`).
- Server checks the creator's permissions (`imageUploadAllowed`, `videoUploadAllowed`, `mediaUploadMaxMb`) and validates the MIME type, magic-byte signature, and file size.
- Allowed types: JPG, JPEG, PNG, WEBP, MP4, WEBM (hard cap 50 MB; default per-creator limit 25 MB).
- When `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are configured, files are uploaded to Cloudinary folder `donet/media`. Without Cloudinary in non-production, files fall back to `server/uploads/` and are served from `${API_URL}/uploads/<file>`.
- Link attachments (YouTube, YouTube Shorts, TikTok) are validated separately and require `mediaLinkAllowed`.

## OBS overlays

Creators generate overlay URLs from the dashboard (`/dashboard/overlays`). Format:

```text
https://donet-stream.vercel.app/overlay/<slug>/<token>
```

Slugs: `donation`, `goals`, `media`, `playlist`, `top-supporter`, `recent-donor`, `achievement`, `challenge`, `leaderboard`.

Tokens can be rotated or themes reset from the dashboard. The overlay page is transparent (`.overlay-page`) and receives Socket.IO events without refreshing OBS.

## Tests

```bash
npm test
```

Available Vitest suites:

- Unit: currency conversion, crypto, schema validation, fee calculation, payment webhook verification
- API smoke: health, route 404, auth guards for creator/admin, donation payload validation

## Scripts

```bash
npm run dev          # nodemon API + Vite web
npm run dev:api      # API only (nodemon)
npm run dev:web      # Vite only
npm run typecheck    # tsc web + server
npm run build        # vite build
npm test             # vitest run
npm run db:push      # sync schema to MySQL
npm run db:seed      # wipe all data (clean database)
npm run db:studio    # Prisma Studio
```

## Production notes

- Replace all JWT secrets and provider credentials.
- Never enable sandbox in production.
- Use HTTPS, strict CORS origins (`APP_URL`), and real SMTP.
- Webhook signature verification is always enforced; never process unverified payloads.
- Payouts require an admin-verified bank account and balances cannot go negative.
