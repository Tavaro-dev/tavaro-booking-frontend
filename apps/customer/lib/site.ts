/** The landing site: event photos, details and every other Tavaro page. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? "https://tavaro.in" : "http://localhost:3002")
).replace(/\/+$/, "");

export const CONTACT = { phone: "+91 998 998 3029", phoneHref: "tel:+919989983029", email: "exp@tavaro.in" } as const;
