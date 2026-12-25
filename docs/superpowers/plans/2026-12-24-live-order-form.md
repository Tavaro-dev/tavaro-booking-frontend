# Order form on published events: plan

**Goal:** Organizers can change an event's questions and form settings from its own page (`/events/<id>?tab=form`), in any browser, without the builder's draft.

**Architecture:** The builder's `OrderForm` is reused as it is, fed with the live event's settings. A new backend route saves only the form's five settings (`questions`, `each`, `canEdit`, `minutes`, `formNote`) and leaves every other setting, date and ticket alone.

**Approaches considered:** (1) this one; (2) load a live event back into the builder's draft: bigger, and publishing replaces dates and tickets; (3) save the whole settings object from the page: could overwrite the password, promo codes or add-ons changed elsewhere.

## Constraints
- No schema change, no new dependency. Nothing is committed until the user asks.
- No writes to the shared booking-test database. Tests run on a throwaway local Postgres.
- The real joy event is changed only after the user says yes.

## Watch for
1. A ticket edited on the live Tickets page keeps its key, or questions for "only some tickets" stop being asked.
2. A ticket with no key (`TABLE OF 12` has none) can still be chosen.
3. A cancelled event can't be changed.
4. A "pick one" question with fewer than two choices is refused: a required one would block every booking.
5. Another organizer can't change the event (`requireManagedEvent`).

## Task 1: Backend save
**Files:** `booking-backend/src/store/dto/manage.dto.ts`, `store.controller.ts`, `store.service.ts`; test `store.service.spec.ts`
**Produces:** `PATCH /store/manage/events/:id/form`, body `ManageFormDto { questions, each, canEdit, minutes (5-60), formNote (max 1000) }`; `StoreService.saveForm(user, slug, dto): Promise<void>`
- [ ] Failing tests: writes only the five settings; refuses a cancelled event; refuses one choice or a repeated question id; DTO refuses an unknown kind; `updateTicket` keeps the saved key
- [ ] `saveForm`: one transaction, `settings = settings || <form>::jsonb` (so nothing else is overwritten), and keyless tickets get their own id as key
- [ ] `updateTicket`: keep the ticket's saved key when it has one
- [ ] `npx vitest run src/store` passes

## Task 2: Organizer page
**Files:** `packages/core/src/{offer,organizer}.ts`, `apps/organizer/lib/{connect,events}.ts`, `app/actions.ts`, `app/events/[id]/page.tsx`, new `components/LiveOrderForm.tsx`; tests `lib/connect.test.ts`, `lib/events.test.ts`
**Consumes:** the Task 1 route
**Produces:** `FormSchema`, `saveForm(staffId, id, input)`; `formOf(form)` and `formFrom(settings)` in `lib/connect.ts`; `saveFormAction(eventId, input)`
- [ ] Failing tests: `formFrom(formOf(x))` gives `x` back; the event menu lists "Order form" except when cancelled
- [ ] `LiveOrderForm`: changes stay on the page until **Send changes**; warns before leaving with unsent changes; says what people who already booked will see
- [ ] Organizer tests, type-check and lint pass

## Task 3: Try it for real, on a practice copy
- [ ] Throwaway Postgres + the real backend + both sites: add the question, send it, book as a guest, see the answer under Bookings
- [ ] Password, promos, dates and tickets unchanged after sending; phone width; other-organizer save refused
- [ ] Remove the practice copy, trim the diff, then ask the user before changing joy
