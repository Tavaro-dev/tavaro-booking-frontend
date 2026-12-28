import { useId, type FormEvent } from "react";
import type { asked } from "@tavaro/core/offer";
import { PHONE_PATTERN, POSTAL_PATTERN, TEXT_PATTERN, type Buyer } from "@tavaro/core/rules";
import { Questions, readQuestions } from "./Questions";
import styles from "./ticket-booking.module.css";

export type Given = ReturnType<typeof readQuestions>;

type Field = {
  name: Exclude<keyof Buyer, "news">;
  label: string;
  type: string;
  autoComplete: string;
  size?: "half" | "long"; // of the row; a third if left out
  inputMode?: "numeric";
  pattern?: string;
  maxLength?: number;
  title: string; // what to fix, shown under the field
  hint?: string;
};

const FIELDS: Field[] = [
  { name: "name", label: "Full name", size: "half", type: "text", autoComplete: "name", maxLength: 100, pattern: TEXT_PATTERN, title: "Enter your name." },
  { name: "email", label: "Email", size: "half", type: "email", autoComplete: "email", maxLength: 100, title: "Enter it like name@example.com.", hint: "We send your tickets here." },
  { name: "phone", label: "Phone", type: "tel", autoComplete: "tel", pattern: PHONE_PATTERN, title: "Enter a valid phone number." },
  { name: "address", label: "Billing address", size: "long", type: "text", autoComplete: "street-address", maxLength: 300, pattern: TEXT_PATTERN, title: "Enter your address." },
  { name: "city", label: "City", type: "text", autoComplete: "address-level2", maxLength: 100, pattern: TEXT_PATTERN, title: "Enter your city." },
  { name: "state", label: "State", type: "text", autoComplete: "address-level1", maxLength: 100, pattern: TEXT_PATTERN, title: "Enter your state." },
  { name: "postal", label: "PIN code", type: "text", autoComplete: "postal-code", inputMode: "numeric", pattern: POSTAL_PATTERN, title: "Enter all 6 digits." },
];

export function DetailsStep({
  details,
  questions,
  given,
  note,
  minutes,
  free,
  busy,
  error,
  onKeep,
  onSubmit,
  onBack,
}: {
  details: Buyer;
  questions: ReturnType<typeof asked>;
  given: Given;
  note: string;
  minutes: number;
  free: boolean;
  busy: boolean;
  error: string | null;
  /** Called as fields change, so nothing typed is lost by going back a step. */
  onKeep: (d: Buyer, answers: Given) => void;
  onSubmit: (d: Buyer, answers: Given) => void;
  onBack: () => void;
}) {
  // Per-instance ids so the component stays safe to mount more than once.
  const uid = useId();

  const readForm = (el: HTMLFormElement): [Buyer, Given] => {
    const form = new FormData(el);
    const read = (k: Field["name"]) => String(form.get(k) ?? "");
    return [{ name: read("name"), email: read("email"), phone: read("phone"), address: read("address"), city: read("city"), state: read("state"), postal: read("postal"), news: form.has("news") }, readQuestions(questions, form)];
  };
  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit(...readForm(e.currentTarget));
  };

  return (
    <form className={styles.details} onSubmit={handleSubmit} onChange={(e) => onKeep(...readForm(e.currentTarget))}>
      <h1 className={`display-2 ${styles.title}`}>Enter your details</h1>
      <p className="lede step-lede">{free ? "There is nothing to pay. Your tickets are ready as soon as you book." : `Next, we'll hold your tickets for ${minutes} minutes while you pay.`}</p>

      <div className={styles.fields}>
        {FIELDS.map(({ name, label, size, hint, ...input }) => (
          <div className="field" data-size={size} key={name}>
            <label htmlFor={`${uid}-${name}`}>{label}</label>
            <input id={`${uid}-${name}`} name={name} {...input} defaultValue={details[name]} required onInvalid={(e) => e.currentTarget.setCustomValidity(input.title)} onInput={(e) => e.currentTarget.setCustomValidity("")} aria-describedby={`${uid}-${name}-help`} />
            <span id={`${uid}-${name}-help`} className={styles.help}>
              {hint && <span>{hint}</span>}
              <span className={styles.fix}>{input.title}</span>
            </span>
          </div>
        ))}
      </div>

      {questions.length > 0 && (
        <>
          <p className="order-summary-label">About your visit</p>
          {note && <p className="order-summary-muted">{note}</p>}
          <Questions list={questions} given={given} />
        </>
      )}

      <label className={`field ${styles.pick} ${styles.news}`}><input type="checkbox" name="news" defaultChecked={!!details.news} />Send me news and offers about other events (optional)</label>

      {error && (
        <div className="checkout-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      <div className={`step-actions ${styles.bar}`}>
        <button type="button" className="btn" onClick={onBack} disabled={busy}>
          Back
        </button>
        <button type="submit" className="btn solid" disabled={busy}>
          {busy ? "Holding your tickets..." : free ? "Book now" : "Continue to payment"}
        </button>
      </div>
    </form>
  );
}
