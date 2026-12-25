# Guest details and answers in the dashboard

**Goal:** everything a guest types while booking can be read in the organizer dashboard, in two clicks.

**Where it is stored (no database change needed):** one row per booking in the `bookings` table. `buyer_name`, `buyer_email`, `buyer_phone`, `buyer_address`, `buyer_city`, `buyer_state`, `buyer_postal`, and `answers` (JSON: question id, ticket number, question text, value).

**What was missing:** `listBookings` never sent the address, city, state or PIN code, so no page or download showed them. Answers were folded away under each booking and never counted.

## Decisions
- One guest: a "Details" button on each booking opens a panel with contact, billing address, booking, payment and every answer. The same panel is used on Bookings, on the event's Bookings and attendees, and from an answer.
- All guests: a new "Answers" page in the event's menu. One card per question: how many bookings answered, a bar for each choice in the form's own order, and each guest's answer below.
- Only paid bookings are counted. Refunded ones keep their answers in their own panel.
- A question taken off the form keeps its answers, marked as no longer asked.
- Download: address columns, then one column per question.
- Same access as the bookings list today (organizers and admins; gate staff are refused).

## Tasks
- [x] Backend `src/store/store.service.ts` `listBookings`: add `address`, `city`, `state`, `postal`. Test: they are returned, and empty text when missing.
- [x] `packages/core/src/organizer.ts` `Booking`: the four fields, and `id` on each answer.
- [x] `apps/organizer/lib/answers.ts` `answersOf(questions, bookings)` and `answerColumns(bookings)`, with tests: choices nobody picked count 0, a choice containing a comma, several answers in one booking, refunded bookings left out, a removed question, a renamed choice, nobody answered yet.
- [x] `components/GuestDetails.tsx` panel; button in `EventBookings` and `BookingsHome`.
- [x] `components/EventAnswers.tsx` at `/events/<id>?tab=answers`; menu item after "Bookings and attendees" (not for drafts).
- [x] Export route: address columns and one column per question.

## Check
Practice copy with a throwaway database: book as guests, read it back on each page and in the download, at 1440 px and 375 px. Nothing is written to the shared database.
