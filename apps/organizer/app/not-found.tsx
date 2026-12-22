import Link from "next/link";

export default function NotFound() {
  return (
    <>
      <h1 className="display-3">We couldn&apos;t find that page.</h1>
      <div className="step-actions"><Link href="/" className="btn solid">Back to Events</Link></div>
    </>
  );
}
