import styles from "./ui.module.css";

/** The step you're on is a small ticket; the path behind it is filled in. With `onStep`, finished steps can be opened again. */
export function Stepper({ steps, current, onStep }: { steps: readonly string[]; current: number; onStep?: (step: number) => void }) {
  return (
    <ol className={styles.steps} aria-label="Booking steps">
      {steps.map((label, i) => {
        const n = i + 1;
        return (
          <li key={label} data-reached={n <= current || undefined} aria-current={n === current ? "step" : undefined}>
            {onStep && n < current ? <button type="button" aria-label={`Back to ${label}`} onClick={() => onStep(n)}>{label}</button> : <span>{label}{n < current && <span className="tw:sr-only">, done</span>}</span>}
          </li>
        );
      })}
    </ol>
  );
}
