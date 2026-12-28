import { Icon } from "./fields";
import ui from "./ui.module.css";
import styles from "./tickets.module.css";

/* What the ticket pages are drawn with: a ticket, a kind to choose, and an empty tab. */

/** One thing to sell or give, drawn as a ticket: what it is, and what it costs on the torn-off end. `full` is the share sold, from 0 to 1. */
export function Stub({
  name,
  line,
  facts,
  full,
  was,
  big,
  small,
  children,
  ...actions
}: {
  name: string;
  line: string;
  facts: (string | false)[];
  full?: number;
  was?: string;
  big: string;
  small?: string;
  children?: React.ReactNode;
  remove?: string;
  onEdit: () => void;
  onCopy?: () => void;
  onRemove: () => void;
}) {
  return (
    <li className={styles.ticket}>
      <div className={styles.body}>
        <h2>{name}</h2>
        <p>{line}</p>
        {full !== undefined && (
          <span className={styles.meter} aria-hidden="true">
            <i style={{ width: `${Math.min(100, full * 100)}%` }} />
          </span>
        )}
        <ul className={styles.facts}>
          {facts.filter(Boolean).map((f) => (
            <li key={String(f)}>{f}</li>
          ))}
        </ul>
        <div className={styles.tools}>
          <Actions name={name} {...actions} />
          {children}
        </div>
      </div>
      <div className={styles.stub}>
        {was && <s>{was}</s>}
        <strong>{big}</strong>
        {small && <small>{small}</small>}
      </div>
    </li>
  );
}

export function Actions({
  name,
  remove = "Remove",
  onEdit,
  onCopy,
  onRemove,
}: {
  name: string;
  remove?: string;
  onEdit: () => void;
  onCopy?: () => void;
  onRemove: () => void;
}) {
  return (
    <span className={ui.actions}>
      <button type="button" className={ui.link} aria-label={`Edit ${name}`} onClick={onEdit}>
        Edit
      </button>
      {onCopy && (
        <button type="button" className={ui.link} aria-label={`Copy ${name}`} onClick={onCopy}>
          Copy
        </button>
      )}
      <button type="button" className={ui.link} aria-label={`${remove} ${name}`} onClick={onRemove}>
        {remove}
      </button>
    </span>
  );
}

export function PickTicket({
  icon,
  title,
  text,
  disabled,
  onClick,
}: {
  icon: string;
  title: string;
  text: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`${styles.ticket} ${styles.pick}`} disabled={disabled} onClick={onClick}>
      <span className={styles.body}>
        <strong>{title}</strong>
        <span>{text}</span>
      </span>
      <span className={styles.stub}>
        <Icon of={icon} />
      </span>
    </button>
  );
}

export function Blank({
  icon,
  title,
  text,
  button,
  disabled,
  onClick,
}: {
  icon: string;
  title: string;
  text: string;
  button: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <section className={ui.blank}>
      <Icon of={icon} />
      <h2>{title}</h2>
      <p>{text}</p>
      <button type="button" className="btn solid sm" disabled={disabled} onClick={onClick}>
        {button}
      </button>
    </section>
  );
}
