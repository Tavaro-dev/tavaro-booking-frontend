import type { EventAdmin } from "@tavaro/core/organizer";
import { saveEventAction } from "@/app/actions";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import styles from "@tavaro/ui/admin.module.css";

export function EventForm({ event }: { event?: EventAdmin }) {
  return (
    <ActionForm action={saveEventAction} id={event?.id ?? ""} submit={event ? "Save Details" : "Create Draft"}>
      {event?.imageId && (
        // eslint-disable-next-line @next/next/no-img-element -- a private preview, already in the page
        <img src={`/photos/${event.imageId}`} alt={event.imageAlt} className={styles.photo} />
      )}
      <div className="form-grid">
        <Field label="Title" name="title" required maxLength={120} defaultValue={event?.title} full hint={event ? `Web address: /events/${event.id}` : "The web address is made from this and won't change later."} />
        <Field label="Category" name="category" required maxLength={60} defaultValue={event?.category} placeholder="Social & Cultural" />
        <Field label="Duration (optional)" name="duration" maxLength={60} defaultValue={event?.duration ?? ""} placeholder="2 hours" />
        <Field label="Venue" name="venue" required maxLength={120} defaultValue={event?.venue ?? "Tavaro Resorts, Kokapet"} full />
        <Field label="Short description" name="description" required maxLength={300} defaultValue={event?.description} full hint="One or two sentences, shown on the event's card." />
        <Field label="About" name="about" required maxLength={5000} defaultValue={event?.about} full area hint="The full description. Leave an empty line between paragraphs." />
        <Field label={event?.imageId ? "Replace photo (optional)" : "Photo"} name="photo" type="file" accept="image/jpeg,image/png,image/webp" hint="JPEG, PNG or WebP, up to 5 MB. Landscape works best." />
        <Field label="What the photo shows" name="imageAlt" required maxLength={200} defaultValue={event?.imageAlt} hint="Read aloud to guests who can't see it." />
      </div>
    </ActionForm>
  );
}
