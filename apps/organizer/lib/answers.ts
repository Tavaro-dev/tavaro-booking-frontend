import type { Question } from "@tavaro/core/offer";
import type { Booking } from "@tavaro/core/organizer";

type Answered = Pick<Booking, "answers">;

/** How often each choice was given, in the form's order. Null when guests write their own answer. */
function countsOf(q: Question, values: string[]): [string, number][] | null {
  const choices = q.kind === "yesno" ? ["Yes", "No"] : q.kind === "agree" ? ["Yes"] : q.kind === "one" || q.kind === "many" ? q.choices : null;
  if (!choices) return null;
  const n = new Map(choices.map((c) => [c, 0]));
  const add = (c: string) => n.set(c, (n.get(c) ?? 0) + 1);
  if (q.kind !== "many") values.forEach(add); // a choice since renamed still shows, at the end
  // Several choices are stored as "a, b". A choice may have a comma of its own, so the longest are taken out first.
  else for (const value of values) [...choices].sort((a, b) => b.length - a.length).reduce((left, c) => {
    if (!left.includes(`, ${c}, `)) return left;
    add(c);
    return left.replace(`, ${c}, `, () => ", ");
  }, `, ${value}, `);
  return [...n];
}

/** What guests who are still coming answered: the form's questions first, then those taken off it. */
export function answersOf<B extends Answered & Pick<Booking, "status">>(questions: Question[], bookings: B[]) {
  const paid = bookings.filter((x) => x.status === "paid");
  const all = paid.flatMap((booking) => booking.answers.map((a) => ({ ...a, booking })));
  const gone = [...new Map(all.filter((a) => !questions.some((q) => q.id === a.id)).map((a) => [a.id, a.question]))];
  const part = (id: string, text: string, q?: Question) => {
    const list = all.filter((a) => a.id === id);
    return { id, text, gone: !q, list, answered: new Set(list.map((a) => a.booking)).size, of: q?.to ? null : paid.length, counts: q ? countsOf(q, list.map((a) => a.value)) : null };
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
