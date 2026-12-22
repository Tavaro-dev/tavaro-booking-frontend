/** One place in the room. `s` is what it counts: 0 booked before, 1 new, 2 kept aside, 3 free. */
export type Dot = { x: number; y: number; s: 0 | 1 | 2 | 3 };
const [INNER, OUTER, CX, CY] = [122, 284, 300, 300];

/** The event's places as rows round a stage, filled from the front, in a 600 by 315 box. A big event has several places to a dot (`each`). */
export function room(capacity: number, before: number, fresh: number, aside: number): { rows: Dot[][]; r: number; each: number } {
  if (!(capacity > 0)) return { rows: [], r: 0, each: 1 };
  const each = [1, 2, 5].flatMap((m) => [1, 10, 100, 1000, 10_000, 100_000].map((t) => m * t)).sort((a, b) => a - b).find((x) => capacity / x <= 400) ?? Math.ceil(capacity / 400);
  const n = Math.ceil(capacity / each);
  // Anything above zero shows, and a room with places left never looks full.
  const dots = (v: number) => (v > 0 ? Math.max(1, Math.round(v / each)) : 0);
  const spare = before + fresh + aside < capacity ? 1 : 0;
  const b = Math.min(dots(fresh), n - spare);
  const c = Math.min(dots(aside), n - spare - b);
  const a = Math.min(dots(before), n - spare - b - c);
  // As many rows as leave the same gap between rows as between neighbours.
  const radii = (count: number) => (count === 1 ? [200] : Array.from({ length: count }, (_, i) => INNER + ((OUTER - INNER) * i) / (count - 1)));
  const gaps = (count: number) => { const rs = radii(count); return [count === 1 ? OUTER - INNER : (OUTER - INNER) / (count - 1), (Math.PI * rs.reduce((x, y) => x + y, 0)) / n]; };
  let best = 1;
  for (let k = 2; k <= 20; k++) { const off = (q: number) => { const [x, y] = gaps(q); return Math.abs(Math.log(x / y)); }; if (off(k) < off(best)) best = k; }
  const rs = radii(best);
  const whole = rs.reduce((x, y) => x + y, 0);
  let sum = 0, i = 0;
  const rows = rs.map((radius) => {
    sum += radius;
    const count = Math.round((sum / whole) * n) - i;
    return Array.from({ length: count }, (_, j): Dot => {
      const angle = count === 1 ? Math.PI / 2 : Math.PI * (1 - j / (count - 1));
      const at = i++;
      return { x: Math.round((CX + radius * Math.cos(angle)) * 10) / 10, y: Math.round((CY - radius * Math.sin(angle)) * 10) / 10, s: at < a ? 0 : at < a + b ? 1 : at >= n - c ? 2 : 3 };
    });
  });
  return { rows, r: Math.min(13, Math.min(...gaps(best)) * 0.37), each };
}
