import Image from "next/image";
import styles from "@/features/ticket-booking/ticket-booking.module.css";

export function EventPhoto({ src, alt }: { src: string; alt: string }) {
  return (
    <div className={styles["event-photo"]}>
      <Image src={src} alt={alt} fill sizes="(min-width: 1081px) 30vw, 90vw" />
    </div>
  );
}
