import type { EventAdmin } from "@tavaro/core/organizer";
import { saveEventAction } from "@/app/actions";
import { ActionForm, FormField } from "@tavaro/ui/ActionForm";
import { Part } from "./fields";
import site from "./site.module.css";

export function EventForm({ event }: { event?: EventAdmin }) {
  return (
    <ActionForm action={saveEventAction} id={event?.id ?? ""} submit={event ? "Save details" : "Create draft"} small className={`${site.form} ${site.details}`}>
      {event?.version && <input type="hidden" name="version" value={event.version} />}
      <Part id="photo" title="Photo" text="JPEG, PNG or WebP, up to 5 MB. Landscape works best.">
        {event?.imageId && (
          // eslint-disable-next-line @next/next/no-img-element -- a private preview, already in the page
          <img src={`/photos/${event.imageId}`} alt={event.imageAlt} />
        )}
        <FormField label={event?.imageId ? "Choose a new photo" : "Choose a photo"} name="photo" type="file" accept="image/jpeg,image/png,image/webp" />
        <FormField label="What the photo shows" name="imageAlt" required maxLength={200} defaultValue={event?.imageAlt} hint="Read aloud to guests who can't see it" />
      </Part>
      <Part id="words" title="Name and words" text="What guests read before they book.">
        <FormField label="Title" name="title" required maxLength={120} defaultValue={event?.title} hint={event ? `Web address: /events/${event.id}` : "The web address is made from this and won't change later"} />
        <FormField label="Short description" name="description" required maxLength={300} defaultValue={event?.description} hint="One or two sentences, shown on the event's card" />
        <FormField label="About" name="about" required maxLength={5000} defaultValue={event?.about} area hint="The full description. Leave an empty line between paragraphs." />
      </Part>
      <Part id="where" title="Place and type" text="Where it is, how long it lasts and where it is listed.">
        <FormField label="Venue" name="venue" required maxLength={120} defaultValue={event?.venue ?? "Tavaro Resorts, Kokapet"} />
        <FormField label="Category" name="category" required maxLength={60} defaultValue={event?.category} placeholder="Social & Cultural" />
        <FormField label="How long it lasts (optional)" name="duration" maxLength={60} defaultValue={event?.duration ?? ""} placeholder="2 hours" />
      </Part>
    </ActionForm>
  );
}
