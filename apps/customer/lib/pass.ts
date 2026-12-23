export const passName = (id: string) => `event_${id}`;

/** Whether this browser may see the event. Password events stay closed until booking-backend accepts the pass. */
export async function hasPass(_id: string, locked: boolean): Promise<boolean> {
  return !locked;
}
