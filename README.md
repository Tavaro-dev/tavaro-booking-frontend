# Tavaro Booking

Tickets for Tavaro Experiences. Three Next.js apps share booking rules and call booking-backend. Browsers never talk to booking-backend, Postgres, or Razorpay secrets.

- `apps/customer`: the booking website (built)
- `apps/organizer`: the team's dashboard for events, prices, sales, bookings and staff (built)
- `apps/scanner`: the gate, on a phone: scans a ticket's QR code, lets each one in once, counts arrivals (built)
- `packages/core`: the server-only booking-backend client, plus browser-safe prices, holds and ticket rules
- `packages/ui`: the Tavaro fonts, styles and theme

## Run it on a Mac

Needs Node 24 and a running booking-backend on port 3000.

    npm install
    cp apps/customer/.env.example apps/customer/.env.local
    cp apps/organizer/.env.example apps/organizer/.env.local
    cp apps/scanner/.env.example apps/scanner/.env.local
    npm run dev       # booking site: http://localhost:3001
    npm run dev:organizer   # dashboard: http://localhost:3012
    npm run dev:scanner     # gate scanner: http://localhost:3013 (camera: localhost or HTTPS only)

Staff accounts live on booking-backend. Published public events show on the landing site (port 3002).
Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. After a build, `npm run test:e2e` tries all three apps in a browser against a pretend booking-backend (`npx playwright install chromium` once). GitHub runs all of them on every push. `npm run test:real` plays one full evening (publish, book, scan, cancel, refund) against the real booking-backend, built, next to this folder; it needs `E2E_DATABASE_URL`, a throwaway database with "test" in its name, and never uses real payments. After a build, `npm run test:image -w @tavaro/scanner` starts the scanner from only the files its Docker image has.

## Put it on the server

See `deploy/docker-compose.yml`. Point Razorpay's webhook at booking-backend (`https://booking-api.tavaro.in/api/v1/payments/webhooks/razorpay`).
