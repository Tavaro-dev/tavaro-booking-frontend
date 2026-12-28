export const [MIN, USUAL, MAX] = [5, 10, 500];
export const CHOICES = [5, 10, 20, 50];

/** A typed or saved number of rows, kept between MIN and MAX. Anything that isn't a number gives USUAL. */
export const rowsOf = (text: string | null) => Math.min(MAX, Math.max(MIN, Math.floor(Number(text)) || USUAL));

/** The cookie with that choice, so the server knows how many to send. */
export const ROWS = "tavaro-rows";

/** The part of a list on page `at`, counted from 0. A page past the end gives the last one. */
export function pageOf(total: number, per: number, at: number) {
  const pages = Math.max(1, Math.ceil(total / per));
  const page = Math.min(at, pages - 1);
  return { page, pages, from: page * per, to: Math.min(total, (page + 1) * per) };
}
