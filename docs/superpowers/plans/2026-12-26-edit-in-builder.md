# Edit a published event in the event builder: plan

**Goal:** Edit, beside Bookings on the Events page, opens that event in the event builder, in any browser. "Send changes" then updates the same event.

**Architecture:** Publishing already updates an existing event when the draft carries its id (`POST /store/manage/built`). What is missing is the way back: `fromSite` in `lib/connect.ts` turns the booking system's event into a draft, the reverse of `toSite`. `/events/build?event=<id>` loads it. No backend change, no new dependency.

**Approaches considered:** (1) this one; (2) link to `/events/build` only when this browser still has the draft: nothing to open in any other browser; (3) store the draft itself on the server: keeps FAQs and agenda apart, but needs a schema change and does nothing for events already published.

## Constraints
- Sending replaces the whole event, so opening and sending without a change must leave it exactly as it was. This is the main test.
- The Manage menu stays as it is. Nothing is committed until the user asks.
- No writes to the shared database. Tests that save run on a throwaway local Postgres.

## Watch for
1. Unsent work on another event is in this browser: ask before replacing it (the way templates do).
2. This browser has unsent changes to the same event: keep them. The site copy wins only when nothing is unsent and it was changed on its own page.
3. GST differs from this browser's account settings: the event's own GST stays, until GST is changed in Settings.
4. A password event: the stored hash never reaches the browser, and an empty password keeps the current one.
5. Dates with different times or places: the builder has one of each for all dates, so it says so and links to the Dates page.
6. A length like "Till late" or a photo description written by hand: kept until the end time or photo changes.

## Task 1: The way back
**Files:** `packages/core/src/organizer.ts`, `apps/organizer/lib/{connect,publish,draft,settings}.ts`; test `lib/connect.test.ts`
**Produces:** `fromSite(e: EventAdmin, s: Settings, cover: string, now: string): Draft`; `oneShape(e: EventAdmin, now: string): boolean`; `sameOnSite(a: Draft, b: Draft): boolean`; `Publishing.kept?: { length, alt, cover, password }`; `EventAdmin.settings` has every setting, with the password as "" or "set", and `goesLiveAt`
- [ ] Failing tests: the round trip for a plain, a repeating, a several-day, an online and a full event; then one for each of 3 to 6 above
- [ ] Organizer tests pass

## Task 2: The builder opens it
**Files:** `app/events/build/page.tsx`, `components/{EventBuilder,PageStep,PublishStep}.tsx`, `lib/{image,site-events}.ts`
**Consumes:** Task 1
- [ ] `?event=` stays in the address, so refresh, Back and the refresh after sending keep the event open
- [ ] Nothing can be typed until it is open, or an empty draft would be saved over the real one
- [ ] Edit links to `/events/build?event=<id>`; a cancelled event goes to its own page
- [ ] Type-check, lint and tests pass

## Task 3: Try it on a practice copy
- [ ] Throwaway Postgres, real backend, organizer app: open an event with no draft in the browser, change the title, send, and compare the event before and after: only the title differs
- [ ] Remove the practice copy and trim the diff
