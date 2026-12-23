// Customer records used to be sample data. The organizer now has no customer API,
// so this file only keeps the type that the empty customer screens still import.

export type Customer = {
  id: string; name: string; email: string; phone: string; city: string;
  joined: string;
  tags: string[];
  notes: string;
  bookings: { when: string; event: string; people: number; paid: number; status: "paid" | "refunded" }[];
};
