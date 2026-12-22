export const [MIN, MAX] = [10, 500];
export const CHOICES = [10, 20, 50];

/** A typed or saved number of rows, kept between MIN and MAX. Anything that isn't a number gives MIN. */
export const rowsOf = (text: string | null) => Math.min(MAX, Math.max(MIN, Math.floor(Number(text)) || MIN));

/** The part of a list on page `at`, counted from 0. A page past the end gives the last one. */
export function pageOf(total: number, per: number, at: number) {
  const pages = Math.max(1, Math.ceil(total / per));
  const page = Math.min(at, pages - 1);
  return { page, pages, from: page * per, to: Math.min(total, (page + 1) * per) };
}
