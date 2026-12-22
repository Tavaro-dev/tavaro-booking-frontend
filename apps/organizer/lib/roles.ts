import type { Role } from "@tavaro/core/rules";

export const ROLES: Record<Role, string> = { admin: "Admin", organizer: "Organizer", gate: "Gate" };
/** What each role can open. It matches the requireStaff checks on the pages, and the scanner app lets every role in. */
export const CAN: { part: string; roles: Role[] }[] = [
  { part: "Events, organizers and guests", roles: ["admin", "organizer"] },
  { part: "Bookings, refunds and customers", roles: ["admin", "organizer"] },
  { part: "Finance and reports", roles: ["admin", "organizer"] },
  { part: "Settings and team accounts", roles: ["admin"] },
  { part: "Scanner app at the door", roles: ["admin", "organizer", "gate"] },
];
