import ui from "./ui.module.css";
import styles from "./page.module.css";

type Part = { id: string; label: string };
/** The top of a step that is split into short parts: what this one is, and on small screens the way to the others. */
export function PartTop({ title, text, parts, now, onPart, onPreview }: { title: string; text: string; parts: readonly Part[]; now: string; onPart: (id: string) => void; onPreview: () => void }) {
  return (
    <>
      <div className={ui.topbar}>
        <header className={styles.head}><h1 className="display-3">{title}</h1><p>{text}</p></header>
        <div><button type="button" className="btn outline sm" onClick={onPreview}>Preview</button></div>
      </div>
      <div className={`${ui.tabs} ${styles.tabs}`} role="group" aria-label="Parts of this step">{parts.map((p) => <button key={p.id} type="button" aria-pressed={p.id === now} onClick={() => onPart(p.id)}>{p.label.split(" ")[0]}</button>)}</div>
    </>
  );
}
