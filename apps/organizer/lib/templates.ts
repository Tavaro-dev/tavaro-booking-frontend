import type { Draft } from "@/components/EventBuilder";

// Starting points for the event builder (front end only).
export const TEMPLATES: Record<string, Partial<Draft>> = {
  blank: {},
  concert: { title: "Live in Concert", summary: "One night, one stage, the whole crowd singing along.", overview: "Doors open early so you can find your spot. Food and drinks are available all evening.", age: "All ages allowed", lineup: ["Headline act", "Opening act"] },
  workshop: { title: "Hands-on Workshop", summary: "Learn by doing, in a small group.", overview: "Everything you need is provided. Come curious. No experience needed.", age: "18 and over", agenda: [{ time: "10:00", title: "Welcome and set-up" }, { time: "10:30", title: "Guided session" }] },
  party: { title: "Rooftop Evening", summary: "Music, lights and the best view in the city.", overview: "Dress smart. The terrace is open air, so bring a light layer.", age: "21 and over", parking: "Paid parking" },
};
