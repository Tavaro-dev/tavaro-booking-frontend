// Global styles first: every CSS Module must load after them to override them.
import "@tavaro/ui/globals.css";
import type { Metadata } from "next";
import { Shell } from "@tavaro/ui/Shell";
import { Footer, Header } from "@/components/Layout";

export const metadata: Metadata = {
  title: "Tickets | Tavaro Experiences",
  description: "Book tickets for experiences at Tavaro, Hyderabad.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <Shell>
      <Header />
      <main>{children}</main>
      <Footer />
    </Shell>
  );
}
