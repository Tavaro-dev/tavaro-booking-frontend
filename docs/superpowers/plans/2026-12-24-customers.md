# Customers from real bookings

**Goal:** the Customers page lists everyone who booked, and each person has a page with all their bookings.

**No new table.** A customer is everyone's bookings grouped by email (phone when there is no email). Names, city and phone come from their newest booking.

## Decisions
- One request, `GET store/manage/bookings`: the same rows as an event's bookings plus the event's id and title, limited to the signed-in person's own organizer. Gate staff are refused.
- The existing but unconnected `CustomersList`, `CustomerPage` and `Year` are reused. VIP is left out: nothing sets it.
- Refunded bookings stay on the person's page but don't count towards bookings or money spent.
- The web address holds a booking id, never an email or phone number.
- A booking on the customer page opens the same Details panel as everywhere else.

## Tasks
- [x] Backend: `listAllBookings(user)` sharing its rows with `listBookings`. Test: only own organizer's events are asked for; rows carry the event.
- [x] Core: `listAllBookings()`. `guestsOf` keeps extra fields.
- [x] `lib/customers.ts` `guestBook(list, now)` with tests: grouping, email case, no email, refunds, came back / once / quiet / none, search and order.
- [x] Connect the list and the customer page.
- [x] Practice copy: list, search, page, Details, unknown address, gate staff, 375 px.
