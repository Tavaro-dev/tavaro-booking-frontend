import styles from "./sure.module.css";

/**
 * Asks before a change, in our own pop-up instead of the browser's.
 * The first line of `text` is the question; anything after a line break explains it. `danger` is for what can't be undone.
 */
export function sure(text: string, yes: string, danger = false): Promise<boolean> {
  const [question, ...more] = text.split("\n");
  const box = document.createElement("dialog");
  box.className = styles.box;
  box.role = "alertdialog";
  box.setAttribute("closedby", "any"); // a click outside means no
  box.setAttribute("aria-labelledby", "sure-title");
  box.setAttribute("aria-describedby", "sure-text");
  box.innerHTML = `<form method="dialog"><h2 id="sure-title"></h2><p id="sure-text"></p><div><button value="" autofocus>Go back</button><button value="yes"></button></div></form>`;
  // Names people typed go in as text, never as HTML.
  box.querySelector("h2")!.textContent = question;
  box.querySelector("p")!.textContent = more.join(" ");
  const go = box.querySelector<HTMLButtonElement>("[value=yes]")!;
  go.textContent = yes;
  go.toggleAttribute("data-danger", danger);
  document.body.append(box);
  box.showModal();
  return new Promise((answer) => {
    const leave = () => box.close(); // the browser's Back button
    window.addEventListener("popstate", leave);
    box.addEventListener("close", () => {
      window.removeEventListener("popstate", leave);
      box.remove();
      answer(box.returnValue === "yes");
    });
  });
}
