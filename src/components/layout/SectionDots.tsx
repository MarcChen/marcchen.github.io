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
  const dotCentersRef = useRef<Array<{ row: HTMLElement; centerY: number }>>([]);

  useEffect(() => {
    if (items.length < 2) return;
    const els = items
      .map((i) => document.getElementById(i.id))
      .filter((e): e is HTMLElement => !!e);
    if (!els.length) return;

    let rafId = 0;

    // rAF-throttled scroll tracker: reads layout at most once per animation frame
    const computeActive = () => {
      rafId = 0;
      const line = window.innerHeight * 0.4;
      let id = els[0].id;
      for (const el of els) {
        if (el.getBoundingClientRect().top <= line) id = el.id;
      }
      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4
      ) {
        id = els[els.length - 1].id;
      }
      setActive((prev) => (prev === id ? prev : id));
    };

    const scheduleUpdate = () => {
      if (!rafId) rafId = requestAnimationFrame(computeActive);
    };

    const onResize = () => {
      dotCentersRef.current = [];
      scheduleUpdate();
    };

    computeActive();
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", onResize);
    };
  }, [items]);

  if (items.length < 2) return null;

  // Batch all DOM reads once on pointerenter so pointermove does zero forced layouts.
  const cacheDotCenters = () => {
    const rows = listRef.current?.children;
    if (!rows) return;
    const measured: Array<{ row: HTMLElement; centerY: number }> = [];
    for (const row of Array.from(rows) as HTMLElement[]) {
      const dot = row.querySelector<HTMLElement>(`.${styles.dot}`);
      if (!dot) continue;
      const r = dot.getBoundingClientRect();
      measured.push({ row, centerY: r.top + r.height / 2 });
    }
    dotCentersRef.current = measured;
  };

  // Proximity: each row gets --p in [0, 1] (1 = right under the pointer).
  const onMove = (e: React.PointerEvent) => {
    if (!dotCentersRef.current.length) cacheDotCenters();
    const y = e.clientY;
    for (const { row, centerY } of dotCentersRef.current) {
      const d = Math.abs(y - centerY);
      const p = Math.max(0, 1 - d / REACH);
      row.style.setProperty("--p", (p * p * (3 - 2 * p)).toFixed(3));
    }
  };

  const onLeave = () => {
    for (const row of Array.from(listRef.current?.children ?? []) as HTMLElement[]) {
      row.style.setProperty("--p", "0");
    }
  };

  return (
    <nav
      className={styles.dots}
      aria-label={label}
      onPointerEnter={cacheDotCenters}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <ul ref={listRef}>
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? "true" : undefined}
              className={styles.link}
            >
              <span className={styles.label}>{i.label}</span>
              <span className={styles.dot} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
