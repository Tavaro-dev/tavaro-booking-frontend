import { customersOf } from "@/lib/customer-page";
import { csvFile } from "@/lib/csv";
import { requireStaff } from "@/lib/session";
import { showTime } from "@/lib/tickets";

const PER = 500;
const day = (at: string) => at && showTime(at).split(",")[0];

/** Every customer the list shows, over all of its pages. */
export async function GET(request: Request) {
  if ((await requireStaff()).blocked?.includes("export")) return new Response("An admin switched off downloads for you.", { status: 403 });
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const people: Awaited<ReturnType<typeof customersOf>>["people"] = [];
  for (let page = 0; ; page++) {
    const found = await customersOf(query, { page, per: PER });
    people.push(...found.people);
    if (found.people.length < PER) break;
  }
  return csvFile("customers", [
    ["Name", "Email", "Phone", "Address", "City", "State", "PIN code", "Labels", "Wants news and offers", "Bookings", "Spent (INR)", "Usual group", "Customer since", "Last booked", "Events", "Came", "Didn't come", "Bookings with an offer", "Offers used"],
    ...people.map((p) => {
      const kept = p.list.filter((x) => x.status === "paid"), { labels, news, came, missed, deals } = p.about;
      return [
        p.name, p.email, p.phone, p.list[0].address, p.city, p.list[0].state, p.list[0].postal, labels.join(", "), news === null ? "Not asked" : news ? "Yes" : "No", p.count, p.spent / 100, p.usual,
        day(p.joined), p.last && showTime(p.last), [...new Set(kept.map((x) => x.event))].join(", "), came, missed, deals, [...new Set(kept.flatMap((x) => x.offers.map((o) => o.name)))].join(", "),
      ];
    }),
  ]);
}
