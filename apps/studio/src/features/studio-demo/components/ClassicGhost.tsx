import styles from "./ClassicGhost.module.css";

/** Traced from "Clásico" in the brand's ghost style sheet. */
const BODY =
  "M0 47.5A47.5 47.5 0 0 1 95 47.5V152a5.5 5.5 0 0 1-11 0V126a5 5 0 0 0-10 0V144a5 5 0 0 1-10 0V127a5 5 0 0 0-10 0V152a6 6 0 0 1-12 0V127a5.5 5.5 0 0 0-11 0V144a5.5 5.5 0 0 1-11 0V126a4.5 4.5 0 0 0-9 0V152a5.5 5.5 0 0 1-11 0Z";

function Drawing({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="-2 -2 99 162" aria-hidden="true">
      <path className={styles.body} d={BODY} />
      <g className={styles.eyes}>
        <circle cx="29.5" cy="59" r="9.3" />
        <circle cx="66" cy="59" r="9.3" />
      </g>
      {/* The right eye drops like a musical note. */}
      <path className={styles.stem} d="M66.5 66 68 86" />
      <ellipse className={styles.note} cx="67.8" cy="88" rx="5.4" ry="6" />
    </svg>
  );
}

/**
 * Brik, flat. With `split`, the part right of `--mix` (0 to 1, inherited) is
 * drawn as an unlit outline: that side is the original, the lit one the master.
 */
export default function ClassicGhost({ split = false, label, className = "" }: {
  split?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={`${styles.ghost} ${className}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {split && <Drawing className={styles.unlit} />}
      <Drawing className={split ? styles.lit : styles.whole} />
    </span>
  );
}
