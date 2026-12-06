"use client";

import { useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import dynamic from "next/dynamic";

const Plasma = dynamic(() => import("./Plasma"), { ssr: false });

const LAYER_STYLE: CSSProperties = {
  position: "fixed",
  inset: 0,
  width: "100vw",
  height: "100vh",
  zIndex: 0,
  pointerEvents: "none",
  overflow: "hidden",
};

function getDarkSchemeSnapshot(): boolean | null {
  if (typeof document === "undefined") return null;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  const content = meta?.content?.trim();
  if (content === "dark") return true;
  if (content === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getServerSnapshot(): boolean | null {
  return null;
}

function subscribeToColorScheme(onStoreChange: () => void): () => void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const mo = meta ? new MutationObserver(onStoreChange) : null;
  if (meta && mo) {
    mo.observe(meta, { attributes: true, attributeFilter: ["content"] });
  }

  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onStoreChange);

  return () => {
    mo?.disconnect();
    mq.removeEventListener("change", onStoreChange);
  };
}

/**
 * Site-wide fixed WebGL2 Plasma background (ReactBits) tuned to Marc Chen's
 * Racing Green & Brass tokens and aggressively throttled for smooth scrolling:
 * - Light mode: warm brass wash (#B8862B, opacity 0.34) over cream (#F7F3E8).
 * - Dark mode: forest racing-green wash (#2F6950, opacity 0.45) over #12241C.
 * - Runs at quality=0.35, dpr=1, 20fps cap, no pointermove listeners, pauses
 *   while scrolling, yields while the 3D HobbyRoom WebGL canvas is in view,
 *   and auto-freezes to a static composed frame on slow/software GPUs or
 *   `prefers-reduced-motion: reduce`.
 */
export default function SiteBackground() {
  const isDark = useSyncExternalStore(
    subscribeToColorScheme,
    getDarkSchemeSnapshot,
    getServerSnapshot
  );
  const [hobbyVisible, setHobbyVisible] = useState(false);

  useEffect(() => {
    const onHobbyVisibility = (event: Event) => {
      const detail = (event as CustomEvent<{ visible?: boolean }>).detail;
      setHobbyVisible(Boolean(detail?.visible));
    };
    window.addEventListener("hobbyroom:visibility", onHobbyVisibility);
    return () => {
      window.removeEventListener("hobbyroom:visibility", onHobbyVisibility);
    };
  }, []);

  if (isDark === null) return null;

  return (
    <div aria-hidden="true" style={LAYER_STYLE}>
      <Plasma
        color={isDark ? "#2F6950" : "#B8862B"}
        lightMode={!isDark}
        speed={0.5}
        scale={1.15}
        softness={1.15}
        brightness={isDark ? 0.92 : 0.95}
        grain={0.14}
        opacity={isDark ? 0.45 : 0.34}
        quality={0.35}
        dpr={1}
        maxFps={20}
        mouseInteractive={false}
        paused={hobbyVisible}
        intro={false}
      />
    </div>
  );
}
