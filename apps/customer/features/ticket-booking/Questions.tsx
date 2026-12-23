import type { Answer, asked } from "@tavaro/core/offer";
import styles from "./ticket-booking.module.css";

const nameOf = (id: string, n: number) => `q:${id}:${n}`;

/** What was filled in, by question. Several choices go one on each line. */
export function readQuestions(list: ReturnType<typeof asked>, form: FormData) {
  return list.map(({ q, n }) => ({ id: q.id, n, value: form.getAll(nameOf(q.id, n)).join("\n").trim() })).filter((a) => a.value);
}

/** The event's own questions, as plain form fields. */
export function Questions({ list, given = [] }: { list: ReturnType<typeof asked>; given?: (Pick<Answer, "id" | "n" | "value">)[] }) {
  return (
    <div className="form-grid">
      {list.map(({ q, n, of }) => {
        const name = nameOf(q.id, n);
        const label = `${q.text}${of > 1 ? `, ticket ${n + 1}` : ""}${q.required ? "" : " (optional)"}`;
        const was = given.find((a) => a.id === q.id && a.n === n)?.value ?? "";
        const same = { name, required: q.required };
        const choices = q.kind === "yesno" ? ["Yes", "No"] : q.choices;
        if (q.kind === "agree") return <label key={name} className={`field full ${styles.pick}`}><input type="checkbox" value="Yes" defaultChecked={was === "Yes"} {...same} />{label}</label>;
        if (q.kind === "many") {
          return (
            <fieldset key={name} className={`field full ${styles.picks}`}>
              <legend>{label}</legend>
              {choices.map((c) => <label key={c} className={styles.pick}><input type="checkbox" name={name} value={c} defaultChecked={was.split(/\n|, /).includes(c)} />{c}</label>)}
            </fieldset>
          );
        }
        return (
          <div className="field full" key={name}>
            <label htmlFor={name}>{label}</label>
            {q.kind === "one" || q.kind === "yesno" ? (
              <select id={name} defaultValue={was} {...same}><option value="">Choose</option>{choices.map((c) => <option key={c}>{c}</option>)}</select>
            ) : q.kind === "long" ? <textarea id={name} rows={4} maxLength={1000} defaultValue={was} {...same} />
            : <input id={name} type={q.kind === "number" ? "number" : q.kind === "date" ? "date" : "text"} step="any" maxLength={300} defaultValue={was} {...same} />}
          </div>
        );
      })}
    </div>
  );
}
