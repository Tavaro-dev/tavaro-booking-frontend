import { useId } from "react";
import boxes from "./fields.module.css";
import ui from "./ui.module.css";

/* The boxes, switches and small pictures the forms of this app are made of. */

const ICONS: Record<string, React.ReactNode> = {
  close: <path d="M6 6l12 12M18 6 6 18" />,
  paid: (
    <>
      <path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" />
      <path d="M14 6v2.5M14 11v2M14 15.500V18" />
    </>
  ),
  free: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m8.500 12.200 2.400 2.400 4.600-5" />
    </>
  ),
  donation: <path d="M12 19s-7-4.400-7-9.400A3.900 3.900 0 0 1 12 7.300a3.900 3.900 0 0 1 7 2.300C19 14.600 12 19 12 19z" />,
  addon: (
    <>
      <path d="M5 9h14l-1 10H6z" />
      <path d="M9 9V7.500a3 3 0 0 1 6 0V9" />
    </>
  ),
  hold: (
    <>
      <rect x="6" y="11" width="12" height="8" />
      <path d="M9 11V8.500a3 3 0 0 1 6 0V11" />
    </>
  ),
  code: (
    <>
      <path d="M9 7 4 12l5 5M15 7l5 5-5 5" />
    </>
  ),
  standard: (
    <>
      <path d="M4 5h7l9 9-6 6-9-9z" />
      <circle cx="8.500" cy="9" r="1" />
    </>
  ),
  quantity: (
    <>
      <circle cx="9" cy="9" r="3" />
      <path d="M3.500 19a5.500 5.500 0 0 1 11 0M15 6.500a3 3 0 0 1 0 5.200M17 14.500a5.500 5.500 0 0 1 3.500 4.500" />
    </>
  ),
  bxgy: (
    <>
      <rect x="5" y="10" width="14" height="9" />
      <path d="M4 7h16v3H4zM12 7v12M12 7c-4 0-4-3.500-2-3.500S12 7 12 7s0-3.500 2-3.500S16 7 12 7z" />
    </>
  ),
};
export const Icon = ({ of }: { of: string }) => (
  <svg
    className={ui.icon}
    viewBox="0 0 24 24"
    width="28"
    height="28"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {ICONS[of]}
  </svg>
);

/** One part of a page: what it is on the left, its boxes on the right. */
export function Part({
  id,
  title,
  text,
  optional,
  children,
}: {
  id: string;
  title: string;
  text: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={ui.part} aria-labelledby={`${id}-title`}>
      <header>
        <h2 id={`${id}-title`}>{title}</h2>
        <p>
          {text}
          {optional && " Optional."}
        </p>
      </header>
      <div>{children}</div>
    </section>
  );
}

type Wrong = string | false;
/** For a box whose problem is written somewhere else, such as at the foot of a side panel. */
export type Tied = { "aria-invalid"?: boolean; "aria-describedby"?: string };

/** What is wrong, said out loud as it appears. */
export const Problem = ({ text, id }: { text?: Wrong; id?: string }) =>
  text ? (
    <p id={id} className={ui.warn} role="alert">
      {text}
    </p>
  ) : null;

/** Ties what is wrong to its box, so a screen reader says it again when someone comes back to the box. */
const tie = (error: Wrong | undefined, id: string) => (error ? { "aria-invalid": true, "aria-describedby": id } : {});

export const Pair = ({ children }: { children: React.ReactNode }) => <div className={boxes.pair}>{children}</div>;

export function Field({
  label,
  value,
  set,
  max,
  number,
  money,
  hint,
  error,
  ...rest
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  max?: number;
  number?: boolean;
  money?: boolean;
  hint?: string;
  error?: Wrong;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  type?: string;
  readOnly?: boolean;
} & Tied) {
  const id = useId();
  return (
    <>
      <label className={boxes.field}>
        <span className={boxes.top}>
          {label}
          {max && (
            <i>
              {value.length}/{max}
            </i>
          )}
        </span>
        <input
          value={value}
          maxLength={max}
          inputMode={number ? "numeric" : money ? "decimal" : undefined}
          autoComplete="off"
          onChange={(e) => set(e.target.value)}
          {...tie(error, id)}
          {...rest}
        />
        {hint && <small className={boxes.help}>{hint}</small>}
      </label>
      <Problem id={id} text={error} />
    </>
  );
}
export function Area({
  label,
  value,
  max,
  set,
  placeholder,
  error,
}: {
  label: string;
  value: string;
  max: number;
  set: (v: string) => void;
  placeholder?: string;
  error?: Wrong;
}) {
  const id = useId();
  return (
    <>
      <label className={boxes.field}>
        <span className={boxes.top}>
          {label}
          <i>
            {value.length}/{max}
          </i>
        </span>
        <textarea rows={3} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} {...tie(error, id)} />
      </label>
      <Problem id={id} text={error} />
    </>
  );
}
export function Select({
  label,
  value,
  set,
  options,
  error,
  ...rest
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  options: (readonly [string, string] | string[])[];
  error?: Wrong;
} & Tied) {
  const id = useId();
  return (
    <>
      <label className={boxes.field}>
        {label}
        <select value={value} onChange={(e) => set(e.target.value)} {...tie(error, id)} {...rest}>
          {options.map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <Problem id={id} text={error} />
    </>
  );
}
export const Moment = ({ label, value, set, hint, ...rest }: { label: string; value: string; set: (v: string) => void; hint: string } & Tied) => (
  <label className={boxes.field}>
    {label}
    <input type="datetime-local" value={value} onChange={(e) => set(e.target.value)} {...rest} />
    <small className={boxes.help}>{hint}</small>
  </label>
);
export const Check = ({ label, hint, on, set, ...rest }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void } & Tied) => (
  <label className={boxes.check}>
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} {...rest} />
    <span>
      {label}
      {hint && <small>{hint}</small>}
    </span>
  </label>
);
export const Switch = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => (
  <label className={boxes.switch}>
    <span>{label}</span>
    <input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} />
  </label>
);
export function Radios<V extends string>({
  label,
  value,
  set,
  options,
  row,
}: {
  label: string;
  value: V;
  set: (v: V) => void;
  options: [V, string, string?][];
  row?: boolean;
}) {
  return (
    <fieldset className={boxes.radios} data-row={row ? "" : undefined}>
      <legend>{label}</legend>
      {options.map(([v, t, hint]) => (
        <label key={v} className={boxes.check}>
          <input type="radio" name={label} checked={value === v} onChange={() => set(v)} />
          <span>
            {t}
            {hint && <small>{hint}</small>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
