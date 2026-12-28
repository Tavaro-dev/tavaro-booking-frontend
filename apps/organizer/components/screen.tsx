import type { ReactNode } from "react";
import type { Draft } from "@/lib/draft";
import type { Step } from "@/lib/publish";
import ui from "./ui.module.css";
import styles from "./guests.module.css";

/* What the pages of one event share: the heading, the message after a change, and the note before it is published. */

export type Page = { d: Draft; onChange: (part: Partial<Draft>) => void; onGo: (step: Step, tab?: string) => void };

export const Head = ({ title, text, children }: { title: string; text: string; children?: ReactNode }) => (
  <div className={`${ui.topbar} no-print`}>
    <div className={`${ui.heading} ${styles.head}`}><h1 className="display-3">{title}</h1><p>{text}</p></div>
    {children && <div>{children}</div>}
  </div>
);

export const Said = ({ text }: { text: string }) => <p className={`${ui.said} ${styles.said} no-print`} role="status" data-on={text ? "" : undefined}>{text}</p>;

export const NotLive = ({ title, text, onGo }: { title: string; text: string; onGo: Page["onGo"] }) => (
  <div className={ui.main}>
    <h1 className="display-3">{title}</h1>
    <section className={ui.blank}><h2>Publish the event first</h2><p>{text}</p><button type="button" className="btn solid sm" onClick={() => onGo("publish")}>Go to Publish</button></section>
  </div>
);
