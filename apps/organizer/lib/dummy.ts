// DUMMY DATA: the customer and activity screens run on this until the real backend is connected.
// Keep the shapes small and plain so each can be swapped for an API call later.

export type Customer = {
  id: string; name: string; email: string; phone: string; city: string;
  joined: string; // ISO date
  tags: string[];
  notes: string;
  bookings: { when: string; event: string; people: number; paid: number; status: "paid" | "refunded" }[]; // paid in paise
};

const C = (id: string, name: string, city: string, joined: string, tags: string[], notes: string, bookings: Customer["bookings"]): Customer => ({
  id, name, city, joined, tags, notes, bookings,
  email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
  phone: `+91 98${id.padStart(2, "0")}0 ${(id.padStart(2, "0") + "4821").slice(0, 5)}`,
});

const B = (when: string, event: string, people: number, rupees: number, status: "paid" | "refunded" = "paid") => ({ when, event, people, paid: rupees * 100, status });

export const CUSTOMERS: Customer[] = [
  C("1", "Ananya Reddy", "Hyderabad", "2026-03-04", ["VIP"], "Brings a group of eight. Prefers the 8:30 PM show.", [B("2026-11-14", "Sample Evening", 8, 6400), B("2026-08-02", "Rooftop Sundowner", 6, 4800), B("2026-05-19", "Sample Evening", 4, 3200)]),
  C("2", "Rohan Mehta", "Hyderabad", "2026-06-12", ["Repeat"], "", [B("2026-12-01", "Sample Evening", 2, 1600), B("2026-09-09", "Rooftop Sundowner", 2, 1800)]),
  C("3", "Sneha Iyer", "Bengaluru", "2026-10-02", ["New"], "Asked about group rates.", [B("2026-12-10", "Sample Evening", 3, 2400)]),
  C("4", "Karthik Rao", "Hyderabad", "2026-02-20", ["VIP", "Repeat"], "Corporate host. Invoice goes to his office.", [B("2026-12-05", "Sample Evening", 12, 9600), B("2026-10-11", "Rooftop Sundowner", 10, 9000), B("2026-07-21", "Sample Evening", 10, 8000), B("2026-04-03", "Spring Gala", 6, 7200)]),
  C("5", "Meera Nair", "Chennai", "2026-09-15", [], "", [B("2026-09-30", "Rooftop Sundowner", 2, 1800, "refunded")]),
  C("6", "Aditya Verma", "Hyderabad", "2026-11-01", ["New"], "", [B("2026-11-20", "Sample Evening", 1, 800)]),
  C("7", "Farah Khan", "Hyderabad", "2026-01-18", ["Repeat"], "Allergic to nuts. Mention to the kitchen.", [B("2026-11-27", "Sample Evening", 4, 3200), B("2026-06-25", "Spring Gala", 2, 2400), B("2026-03-08", "Spring Gala", 2, 2400)]),
  C("8", "Vikram Singh", "Mumbai", "2026-04-09", ["At risk"], "Asked to hear about outdoor evenings.", [B("2026-04-12", "Spring Gala", 4, 4800)]),
  C("9", "Divya Menon", "Hyderabad", "2026-07-30", ["Repeat"], "", [B("2026-10-18", "Rooftop Sundowner", 2, 1800), B("2026-08-14", "Rooftop Sundowner", 2, 1800)]),
  C("10", "Imran Sheikh", "Hyderabad", "2026-05-02", ["At risk"], "", [B("2026-05-05", "Sample Evening", 2, 1600)]),
  C("11", "Pooja Kulkarni", "Pune", "2026-12-02", ["New"], "", [B("2026-12-12", "Sample Evening", 2, 1600)]),
  C("12", "Naveen Chandra", "Hyderabad", "2026-03-27", ["VIP"], "Sponsor contact. Always comp his seat.", [B("2026-12-08", "Sample Evening", 6, 4800), B("2026-09-12", "Rooftop Sundowner", 6, 5400), B("2026-06-06", "Spring Gala", 4, 4800)]),
];

export type Activity = { at: string; text: string; who?: string; customerId?: string };
export const ACTIVITY: Activity[] = [
  { at: "2026-12-22T09:40:00+05:30", who: "Pooja Kulkarni", customerId: "11", text: "booked 2 tickets for Sample Evening" },
  { at: "2026-12-21T21:15:00+05:30", who: "Karthik Rao", customerId: "4", text: "booked 12 tickets for Sample Evening" },
  { at: "2026-12-21T14:02:00+05:30", who: "Sneha Iyer", customerId: "3", text: "asked about group rates" },
  { at: "2026-12-20T18:30:00+05:30", who: "Naveen Chandra", customerId: "12", text: "booked 6 tickets for Sample Evening" },
  { at: "2026-12-19T11:20:00+05:30", who: "Meera Nair", customerId: "5", text: "was refunded for Rooftop Sundowner" },
  { at: "2026-12-18T16:45:00+05:30", who: "Rohan Mehta", customerId: "2", text: "booked 2 tickets for Sample Evening" },
];

// Tickets sold per day for the last 14 days.
export const SALES_14D = [4, 6, 3, 9, 7, 12, 5, 8, 14, 6, 10, 18, 11, 16];
