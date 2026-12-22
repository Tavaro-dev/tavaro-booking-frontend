# Tavaro Booking

Tickets for Tavaro Experiences. Three apps share one database and one set of booking rules:

- `apps/customer`: the booking website (built)
- `apps/organizer`: the team's dashboard for events, prices, sales, bookings and staff (built)
- `apps/scanner`: the gate, on a phone: scans a ticket's QR code, lets each one in once, counts arrivals (built)
- `packages/core`: database, prices, holds, payments, tickets and staff sign-in, with tests
- `packages/ui`: the Tavaro fonts, styles and theme

## Run it on a Mac

Needs Node 24 and Postgres (`brew install postgresql@18`).

    npm install
    cp apps/customer/.env.example apps/customer/.env.local
    cp apps/organizer/.env.example apps/organizer/.env.local
    cp apps/scanner/.env.example apps/scanner/.env.local
    npm run db        # this project's own database, with a sample event (stop: npm run db stop)
    npm run dev       # booking site: http://localhost:3001
    npm run dev:organizer   # dashboard: http://localhost:3012
    npm run dev:scanner     # gate scanner: http://localhost:3013 (camera: localhost or HTTPS only)

The local dashboard sign-in is `LOCAL_ADMIN` in `packages/core/scripts/seed.ts`; it is never created in production.
Published events show on the landing site (port 3000) within a minute or so.
Checks: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`.

## Put it on the server

See `deploy/docker-compose.yml`. Back up the database daily, and copy the file off the server:

    docker compose exec -T db pg_dump -U tavaro tavaro_booking | gzip > tavaro-booking-$(date +%F).sql.gz
