import type { CSSProperties } from "react";
import styles from "./Workspace.module.css";

export type SwatchOption = {
  id: string;
  label: string;
  hex: string;
};

type SwatchesProps = {
  label: string;
  options: SwatchOption[];
  activeId: string;
  caption: string;
  onSelect: (id: string) => void;
  className?: string;
};

export function Swatches({
  label,
  options,
  activeId,
  caption,
  onSelect,
  className,
}: SwatchesProps) {
  return (
    <fieldset className={`${styles.group} ${className ?? ""}`}>
      <legend className={styles.legend}>{label}</legend>
      <div className={styles.swatches}>
        {options.map((option) => {
          const active = option.id === activeId;

          return (
            <button
              key={option.id}
              type="button"
              className={`${styles.swatch} ${
                active ? styles.swatchActive : ""
              }`}
              style={{ background: option.hex } as CSSProperties}
              aria-label={option.label}
              aria-pressed={active}
              title={option.label}
              onClick={() => onSelect(option.id)}
            />
          );
        })}
      </div>
      <p className={styles.caption}>{caption}</p>
    </fieldset>
  );
}
