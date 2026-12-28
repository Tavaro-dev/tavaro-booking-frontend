import styles from "./loading.module.css";

/** Shown at once while a page is on its way. Nothing for a quick one, so it doesn't flash. */
export default function Loading() {
  return (
    <div className={styles.wait} role="status">
      <span className={styles.sr}>Loading…</span>
      <i /><i /><i />
    </div>
  );
}
