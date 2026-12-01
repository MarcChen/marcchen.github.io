"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/styles/components/SectionDots.module.css";

interface SectionDotsProps {
  items: { id: string; label: string }[];
  label: string;
}

/** Distance (px) over which a dot still reacts to the pointer. */
const REACH = 90;

/**
 * Vertical dot navigation for long pages (home, blog posts, photos).
 * The current section's dot is filled. Hovering the column reveals every
 * section name; the dots and names closest to the pointer swell (dock-style
 * magnification), names growing from small to normal.
 */
export default function SectionDots({ items, label }: SectionDotsProps) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (items.length < 2) return;
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    // Current = the last section whose top has passed 40% of the viewport;
    // at the very bottom of the page, the last section.
    const update = () => {
      const line = window.innerHeight * 0.4;
      let id = els[0].id;
      for (const el of els) if (el.getBoundingClientRect().top <= line) id = el.id;
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) id = els[els.length - 1].id;
      setActive(id);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [items]);

  if (items.length < 2) return null;

  // Proximity: each row gets --p in [0, 1] (1 = right under the pointer).
  const onMove = (e: React.PointerEvent) => {
    const rows = listRef.current?.children;
    if (!rows) return;
    for (const row of Array.from(rows) as HTMLElement[]) {
      const dot = row.querySelector<HTMLElement>(`.${styles.dot}`);
      if (!dot) continue;
      const r = dot.getBoundingClientRect();
      const d = Math.abs(e.clientY - (r.top + r.height / 2));
      const p = Math.max(0, 1 - d / REACH);
      row.style.setProperty("--p", (p * p * (3 - 2 * p)).toFixed(3));
    }
  };
  const onLeave = () => {
    for (const row of Array.from(listRef.current?.children ?? []) as HTMLElement[]) row.style.setProperty("--p", "0");
  };

  return (
    <nav className={styles.dots} aria-label={label} onPointerMove={onMove} onPointerLeave={onLeave}>
      <ul ref={listRef}>
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} aria-current={active === i.id ? "true" : undefined} className={styles.link}>
              <span className={styles.label}>{i.label}</span>
              <span className={styles.dot} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
