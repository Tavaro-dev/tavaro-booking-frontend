import { useId, type FormEvent } from "react";
import { HOLD_MINUTES, PHONE_PATTERN, POSTAL_PATTERN, TEXT_PATTERN, type Buyer } from "@tavaro/core/rules";

type Field = {
  name: keyof Buyer;
  label: string;
  type: string;
  autoComplete: string;
  full?: boolean;
  inputMode?: "numeric";
  pattern?: string;
  title?: string;
};

const TEXT = { pattern: TEXT_PATTERN, title: "Please fill in this field." };
const CONTACT: Field[] = [
  { name: "name", label: "Full Name", type: "text", autoComplete: "name", full: true, ...TEXT },
  { name: "email", label: "Email", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone", type: "tel", autoComplete: "tel", pattern: PHONE_PATTERN, title: "Please enter a phone number, e.g. +91 98765 43210" },
];
const BILLING: Field[] = [
  { name: "address", label: "Address", type: "text", autoComplete: "street-address", full: true, ...TEXT },
  { name: "city", label: "City", type: "text", autoComplete: "address-level2", ...TEXT },
  { name: "state", label: "State", type: "text", autoComplete: "address-level1", ...TEXT },
  { name: "postal", label: "Postal Code", type: "text", autoComplete: "postal-code", inputMode: "numeric", pattern: POSTAL_PATTERN, title: "Please enter a 6-digit PIN code." },
];

export function DetailsStep({
  details,
  busy,
  error,
  onSubmit,
  onBack,
}: {
  details: Buyer;
  busy: boolean;
  error: string | null;
  onSubmit: (d: Buyer) => void;
  onBack: () => void;
}) {
  // Per-instance ids so the component stays safe to mount more than once.
  const uid = useId();

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const read = (k: keyof Buyer) => String(form.get(k) ?? "");
    onSubmit({ name: read("name"), email: read("email"), phone: read("phone"), address: read("address"), city: read("city"), state: read("state"), postal: read("postal") });
  };

  const grid = (fields: Field[]) => (
    <div className="form-grid">
      {fields.map(({ name, label, full, ...input }) => (
        <div className={full ? "field full" : "field"} key={name}>
          <label htmlFor={`${uid}-${name}`}>{label}</label>
          <input id={`${uid}-${name}`} name={name} {...input} defaultValue={details[name]} required />
        </div>
      ))}
    </div>
  );

  return (
    <form onSubmit={handleSubmit}>
      <p className="eyebrow">Step 3</p>
      <h1 className="display-2 step-title">Enter your details</h1>
      <p className="lede step-lede">Next, we&apos;ll hold your tickets for {HOLD_MINUTES} minutes while you pay.</p>

      <p className="order-summary-label">Personal &amp; Contact</p>
      {grid(CONTACT)}

      <p className="order-summary-label">Billing Address</p>
      {grid(BILLING)}

      {error && (
        <div className="checkout-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      <div className="step-actions center">
        <button type="button" className="btn" onClick={onBack} disabled={busy}>
          Back
        </button>
        <button type="submit" className="btn solid" disabled={busy}>
          {busy ? "Holding your tickets..." : "Continue to Payment"}
        </button>
      </div>
    </form>
  );
}
