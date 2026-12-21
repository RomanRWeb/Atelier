import styles from "./Workspace.module.css";

type PriceBlockProps = {
  eyebrow: string;
  price: string;
  summary: string;
  note?: string;
  footnote?: string;
  className?: string;
  compact?: boolean;
};

export function PriceBlock({
  eyebrow,
  price,
  summary,
  note = "итого",
  footnote,
  className,
  compact = false,
}: PriceBlockProps) {
  return (
    <div
      className={`${styles.priceBlock} ${
        compact ? styles.priceBlockCompact : ""
      } ${className ?? ""}`}
    >
      <p className={styles.eyebrow}>{eyebrow}</p>
      <div className={styles.priceRow}>
        <span className={styles.price} aria-live="polite" aria-atomic="true">
          {price}
        </span>
        <span className={styles.priceNote}>{note}</span>
      </div>
      <p className={styles.summary}>{summary}</p>
      {footnote ? <p className={styles.footnote}>{footnote}</p> : null}
    </div>
  );
}
