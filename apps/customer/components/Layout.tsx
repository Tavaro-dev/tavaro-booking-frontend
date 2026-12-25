import { CONTACT, SITE_URL } from "@/lib/site";
import { ThemeToggle } from "@tavaro/ui/ThemeToggle";
import styles from "@tavaro/ui/layout.module.css";
import ui from "./ui.module.css";

export function Header() {
  return (
    <header className="site-header nav-visible no-hero">
      <a href={SITE_URL} className="logo" aria-label="Tavaro home">
        <span className="logo-art" aria-hidden="true" />
      </a>
      <nav className={styles.nav}>
        <a href={`${SITE_URL}/experiences`} className="text-link">
          Experiences
        </a>
        <ThemeToggle />
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className={styles["site-footer"]}>
      <div className={`container ${styles["footer-row"]}`}>
        <p>© {new Date().getFullYear()} Tavaro Group. All rights reserved.</p>
        <p>
          Need help? <a href={CONTACT.phoneHref}>{CONTACT.phone}</a> · <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a>
        </p>
      </div>
    </footer>
  );
}

/** A page with one message and what to do next. */
export function Notice({ eyebrow = "Tavaro Tickets", title, children, actions }: { eyebrow?: string; title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="center-col tw:py-[60px]">
      <p className="eyebrow center no-line tw:flex tw:justify-center">{eyebrow}</p>
      <h1 className="display-2 italic step-title">{title}</h1>
      <div className="lede step-lede narrow">{children}</div>
      <div className="step-actions center">{actions}</div>
    </div>
  );
}

export function Page({ children }: { children: React.ReactNode }) {
  return (
    <section className={`section on-dark ${ui.flow} tw:min-h-[80vh] tw:pt-[104px] tw:md:pt-[136px]`}>
      <div className="container">{children}</div>
    </section>
  );
}
