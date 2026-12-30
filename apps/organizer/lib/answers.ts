import type { Question } from "@tavaro/core/offer";
import type { Booking } from "@tavaro/core/organizer";

type Answered = Pick<Booking, "answers">;

/** Who gave each choice, in the form's order. Null when guests write their own answer. */
function groupsOf<A extends { value: string }>(q: Question, list: A[]): [string, A[]][] | null {
  const choices = q.kind === "yesno" ? ["Yes", "No"] : q.kind === "agree" ? ["Yes"] : q.kind === "one" || q.kind === "many" ? q.choices : null;
  if (!choices) return null;
  const by = new Map<string, A[]>(choices.map((c) => [c, []]));
  const add = (c: string, a: A) => by.set(c, [...(by.get(c) ?? []), a]);
  if (q.kind !== "many") for (const a of list) add(a.value, a); // a choice since renamed still shows, at the end
  // Several choices are stored as "a, b". A choice may have a comma of its own, so the longest are taken out first.
  else for (const a of list) [...choices].sort((x, y) => y.length - x.length).reduce((left, c) => {
    if (!left.includes(`, ${c}, `)) return left;
    add(c, a);
    return left.replace(`, ${c}, `, () => ", ");
  }, `, ${a.value}, `);
  return [...by];
}

/** What guests who are still coming answered: the form's questions first, then those taken off it. `quiet` are the bookings asked that haven't answered. */
export function answersOf<B extends Answered & Pick<Booking, "status">>(questions: Question[], bookings: B[]) {
  const paid = bookings.filter((x) => x.status === "paid");
  const all = paid.flatMap((booking) => booking.answers.map((a) => ({ ...a, booking })));
  const gone = [...new Map(all.filter((a) => !questions.some((q) => q.id === a.id)).map((a) => [a.id, a.question]))];
  const part = (id: string, text: string, q?: Question) => {
    const list = all.filter((a) => a.id === id);
    const did = new Set(list.map((a) => a.booking));
    const everyone = q && !q.to; // others were only asked of some tickets, or are no longer asked
    return { id, text, gone: !q, list, answered: did.size, of: q?.to ? null : paid.length, quiet: everyone ? paid.filter((x) => !did.has(x)) : [], groups: q ? groupsOf(q, list) : null };
  };
  return [...questions.map((q) => part(q.id, q.text, q)), ...gone.map(([id, text]) => part(id, text))];
}

/** One column for each question, for the download. */
export function answerColumns(bookings: Answered[]) {
  const texts = new Map<string, string>();
  for (const a of bookings.flatMap((x) => x.answers)) if (!texts.has(a.id)) texts.set(a.id, a.question);
  return {
    heads: [...texts.values()],
    cells: (x: Answered) => [...texts.keys()].map((id) => {
      const own = x.answers.filter((a) => a.id === id);
      return own.map((a) => (own.length > 1 ? `Ticket ${a.n + 1}: ${a.value}` : a.value)).join("; ");
    }),
  };
}
