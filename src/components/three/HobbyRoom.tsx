"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Move3d, RotateCcw } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { assetPath } from "@/lib/paths";
import { getHobbies } from "@/lib/hobbies";
import type { HobbyId, RoomController } from "@/components/three/hobbyRoom";
import styles from "@/styles/components/HobbyRoom.module.css";


function isDarkScheme() {
  const meta = document.querySelector('meta[name="color-scheme"]')?.getAttribute("content");
  return meta === "dark" || (meta !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
}

/** Interactive 3D room of hobbies. three.js and the scene load after first paint. */
export default function HobbyRoom({ locale }: { locale: Locale }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const ctrl = useRef<RoomController | null>(null);
  const [hover, setHover] = useState<{ id: HobbyId; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<HobbyId | null>(null);
  const [score, setScore] = useState<{ made: number; shots: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [touch, setTouch] = useState(false);
  const [moved, setMoved] = useState(false);
  const hobbies = getHobbies(locale);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let started = false;
    let cleanup = () => {};
    let cancelDeferred = () => {};
    if (window.matchMedia("(hover: none)").matches) setTouch(true);

    const loadRoom = async () => {
      if (disposed || started) return;
      started = true;
      const [THREE, { createHobbyRoom }, { OrbitControls }, { RoundedBoxGeometry }, { RoomEnvironment }] = await Promise.all([
        import("three"),
        import("@/components/three/hobbyRoom"),
        import("three/examples/jsm/controls/OrbitControls.js"),
        import("three/examples/jsm/geometries/RoundedBoxGeometry.js"),
        import("three/examples/jsm/environments/RoomEnvironment.js"),
      ]);
      if (disposed) return;
      try {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const room = createHobbyRoom(THREE, host, {
          addons: { OrbitControls, RoundedBoxGeometry, RoomEnvironment },
          fujiUrl: assetPath("/videos/timelapse-mtfuji-poster.jpg"),
          dark: isDarkScheme(),
          reducedMotion: reduced,
          onHover: (id, x, y) => setHover(id ? { id, x, y } : null),
          onSelect: (id) => setSelected(id),
          onScore: (made, shots) => setScore({ made, shots }),
          onMoved: setMoved,
        });
        ctrl.current = room;
        const repaint = () => room.setDark(isDarkScheme());
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        mq.addEventListener("change", repaint);
        const meta = document.querySelector('meta[name="color-scheme"]');
        const mo = new MutationObserver(repaint);
        if (meta) mo.observe(meta, { attributes: true });
        cleanup = () => {
          mq.removeEventListener("change", repaint);
          mo.disconnect();
          room.dispose();
          ctrl.current = null;
        };
      } catch {
        setFailed(true);
      }
    };

    // Defer Three.js (665 KB) until the room card is near the viewport and main thread is idle.
    const scheduleIdleLoad = () => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof win.requestIdleCallback === "function") {
        const id = win.requestIdleCallback(() => void loadRoom(), { timeout: 300 });
        cancelDeferred = () => win.cancelIdleCallback?.(id);
      } else {
        const id = window.setTimeout(() => void loadRoom(), 150);
        cancelDeferred = () => window.clearTimeout(id);
      }
    };

    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                io?.disconnect();
                scheduleIdleLoad();
              }
            },
            { rootMargin: "120px 0px" }
          )
        : null;

    if (io) {
      io.observe(host);
    } else {
      scheduleIdleLoad();
    }

    return () => {
      disposed = true;
      io?.disconnect();
      cancelDeferred();
      cleanup();
    };
  }, []);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const back = () => {
    setSelected(null);
    ctrl.current?.focus(null);
  };
  const reset = () => {
    setSelected(null);
    ctrl.current?.reset();
  };

  const info = selected ? hobbies[selected] : null;
  const hoverInfo = hover && hover.id !== selected ? hobbies[hover.id] : null;

  return (
    <div ref={hostRef} className={styles.room} role="img" aria-label={t(locale, "room_label")} data-failed={failed || undefined}>
      {hoverInfo && hover && (
        <span className={styles.tip} style={{ left: hover.x, top: hover.y }} aria-hidden="true">
          {hoverInfo.name}
        </span>
      )}

      {!selected && (
        <span className={styles.hint} aria-hidden="true">
          <Move3d size={14} />
          {t(locale, touch ? "room_hint_touch" : "room_hint")}
        </span>
      )}

      {moved && !selected && (
        <button type="button" className={styles.reset} onClick={reset}>
          <RotateCcw size={14} aria-hidden="true" />
          {t(locale, "room_reset")}
        </button>
      )}

      {score && (
        <span className={styles.score} aria-live="polite">
          {t(locale, "room_shots")} {score.made}/{score.shots}
        </span>
      )}

      {info && (
        <div className={styles.panel} role="dialog" aria-label={info.name}>
          <span className={styles.kind}>{info.kind}</span>
          <h3 className={styles.name}>{info.name}</h3>
          <p className={styles.text}>{info.text}</p>
          {info.play && <p className={styles.play}>{info.play}</p>}
          <div className={styles.actions}>
            <button type="button" className={styles.back} onClick={back}>
              <ArrowLeft size={14} aria-hidden="true" />
              {t(locale, "room_back")}
            </button>
            {info.link && (
              <Link href={info.link.href} className={styles.link}>
                {info.link.label}
                <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
