# Phone bookings and offline payments

**Goal:** when someone calls to book, an organizer or admin adds them from the event's Bookings page in one form, and always knows who has paid, how, and who still owes money.

**Before:** the same thing needed a "paid guest list" made first, one ticket type at a time, and cash, UPI, bank and cheque all looked like Razorpay.

## Decisions
- **Add booking** on `/events/[id]/bookings`: name, phone, email, date, tickets of every type with an agreed price, then how they pay: cash, UPI, bank transfer, cheque (tickets emailed now) or a payment link (seats held for the time chosen).
- Reuses paid guest lists. With no list id the backend keeps them in one list per event called "Phone bookings", made the first time.
- **Waiting for payment** above the bookings: call, copy link, WhatsApp, email again, mark as paid (asks how), cancel.
- `payments.paid_by` (nullable text): `cash`, `upi`, `bank`, `cheque`. Empty on old rows and online payments. An older dashboard may leave it out, so the backend can go live first.
- `Booking.paidBy`: `online`, one of the four, `offline` (not recorded) or empty (free).
- Offline money is never sent to Razorpay as a refund.
- Not included: guests choosing "pay at the venue" themselves, a reference number, order form answers over the phone.

## Tasks
- [x] Backend (tests first): `readPaidList` items + `paidBy`; `createPaidList` finds or makes the list; `confirmStaffPaid(id, paidBy)`; `refundLoadedBooking` refuses OFFLINE; cancel can't overwrite a booking paid at the same moment; rows and holds send `paidBy`.
- [x] Migration `payments.paid_by`. Ask before applying it to the shared database.
- [x] Dashboard: `PhoneBookings.tsx` (form, waiting list, mark as paid), used by the Bookings page and `GuestLists.tsx`; label in `GuestDetails`, `EventBookings`, download and totals.
- [x] Check on the practice copy: each way to pay, two ticket types, GST, sold out, no access for gate staff, phone width.

## Watch for
- The total read out on the phone must match what is charged (GST added on top).
- Two people adding the first phone booking at once must not make two lists.
- A link paid online while someone presses Cancel or Mark as paid.

## Later the same day
- **Send tickets** works for every paid booking on the Bookings page (`POST store/manage/bookings/:id/tickets`, own organizer only).
- Guest lists are for free guests only. Paid lists still hold phone bookings in the backend, but are no longer shown there.
