"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./Workspace.module.css";

export type ProductId = "chair" | "desk";

const PRODUCTS: Array<{ id: ProductId; href: string; label: string }> = [
  { id: "chair", href: "/", label: "Кресло" },
  { id: "desk", href: "/desk", label: "Стол" },
];

type WorkspaceProps = {
  active: ProductId;
  title: string;
  hint?: string;
  canvas: ReactNode;
  panel: ReactNode;
  panelWithBar?: boolean;
};

export function Workspace({
  active,
  title,
  hint,
  canvas,
  panel,
  panelWithBar = false,
}: WorkspaceProps) {
  const panelRef = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const top = panel.scrollTop;
      const canCollapse =
        top < 8 && panel.scrollHeight > panel.clientHeight + 8;
      setCompact((current) => {
        const next = top > 32 ? true : canCollapse ? false : current;
        return next === current ? current : next;
      });
    };
    const onScroll = () => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(update);
    };

    panel.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (frame !== 0) cancelAnimationFrame(frame);
      panel.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brandGroup}>
          <Link href="/" className={styles.brand}>
            Atelier <em>19</em>
          </Link>
          <span className={styles.divider} aria-hidden />
          <nav className={styles.nav} aria-label="Продукты">
            {PRODUCTS.map((product) => {
              const isActive = product.id === active;

              return (
                <Link
                  key={product.id}
                  href={product.href}
                  className={`${styles.navLink} ${
                    isActive ? styles.navLinkActive : ""
                  }`}
                  aria-current={isActive ? "page" : undefined}
                >
                  {product.label}
                </Link>
              );
            })}
          </nav>
          <span className={styles.title}>{title}</span>
        </div>
        <span className={styles.status}>
          <span className={styles.dot} aria-hidden />
          WebGL · real-time
        </span>
      </header>

      <div
        className={`${styles.layout} ${
          compact ? styles.layoutCompact : ""
        }`}
        data-app-layout
      >
        <main className={styles.stage}>
          <div className={styles.canvas}>{canvas}</div>
          {hint ? <p className={styles.hint}>{hint}</p> : null}
        </main>

        <aside
          ref={panelRef}
          className={`${styles.panel} ${
            panelWithBar ? styles.panelWithBar : ""
          }`}
          aria-label={title}
        >
          {panel}
        </aside>
      </div>
      <div
        className={styles.bootMessage}
        data-boot-message
        aria-hidden="true"
      >
        Загружаем конфигурацию…
      </div>
    </div>
  );
}
