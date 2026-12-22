import Link from "next/link";
import { Notice, Page } from "@/components/Layout";

export default function NotFound() {
  return (
    <Page>
      <Notice title="We couldn't find that page." actions={<Link href="/" className="btn solid">See Events</Link>}>
        Please check the address, or start again from our events.
      </Notice>
    </Page>
  );
}
