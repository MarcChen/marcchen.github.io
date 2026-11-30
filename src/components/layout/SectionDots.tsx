"use client";

import { useEffect, useState } from "react";
import styles from "@/styles/components/SectionDots.module.css";

interface SectionDotsProps {
  items: { id: string; label: string }[];
  label: string;
}

/** Vertical dot navigation on the right edge of the home page: one dot per section,
 *  the current one filled; the section name shows on hover / focus. */
export default function SectionDots({ items, label }: SectionDotsProps) {
  const [active, setActive] = useState(items[0]?.id ?? "");

  useEffect(() => {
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

  return (
    <nav className={styles.dots} aria-label={label}>
      <ul>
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
