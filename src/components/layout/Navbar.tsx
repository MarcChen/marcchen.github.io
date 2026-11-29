"use client";

import { useEffect, useCallback, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Sun, Moon, Globe, Palette as PaletteIcon } from "lucide-react";
import type { EnabledSection } from "@/lib/data";
import type { Author } from "@/lib/types";
import { locales, localeNames, localePath, type Locale, t } from "@/lib/i18n";
import { PALETTES, type PaletteId } from "@/lib/palettes";
import styles from "@/styles/components/Navbar.module.css";

interface NavbarProps {
  locale: Locale;
  sections: EnabledSection[];
  siteName: string;
  author: Author;
}

const COLOR_SCHEME_STORAGE_KEY = "color-scheme";
const PALETTE_STORAGE_KEY = "palette";
// Brick & Sand is the default; the others are palettes under review (temporary).
function subscribePalette(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-palette"] });
  return () => mo.disconnect();
}
const paletteSnapshot = (): PaletteId => {
  const v = document.documentElement.dataset.palette;
  return (PALETTES.find((p) => p.id === v)?.id ?? "brick") as PaletteId;
};
const paletteServer = (): PaletteId => "brick";
const swatchBg = (sw: readonly string[]) => `linear-gradient(90deg, ${sw[0]} 0 33%, ${sw[1]} 33% 66%, ${sw[2]} 66%)`;

function getSystemScheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function getRenderedScheme(): "light" | "dark" {
  const content = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')?.content?.trim();
  if (content === "light" || content === "dark") return content;
  return getSystemScheme();
}

function setMetaColorScheme(value: "light dark" | "light" | "dark") {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.appendChild(meta);
  }
  meta.content = value;
}

/**
 * Three-part header: name (left) · Portfolio / Blog / Photos (centre) ·
 * small language, theme and palette buttons (right).
 */
export default function Navbar({ locale, siteName }: NavbarProps) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [langOpen, setLangOpen] = useState(false);
  const [palOpen, setPalOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);
  const palRef = useRef<HTMLDivElement>(null);
  const palette = useSyncExternalStore(subscribePalette, paletteSnapshot, paletteServer);
  const pathname = usePathname() || "/";

  const homeHref = localePath(locale, "/");
  const blogHref = localePath(locale, "/blog/");
  const photosHref = localePath(locale, "/photos/");
  const strip = (p: string) => p.replace(/\/+$/, "");
  const inSection = (base: string) => strip(pathname).startsWith(strip(base)) && strip(base) !== "";
  const current = inSection(blogHref) ? "blog" : inSection(photosHref) ? "photos" : "home";
  // Path of this page in another language (falls back to that language's home).
  const pathFor = (loc: Locale) => {
    const rest = strip(pathname).replace(/^\/(fr|zh-cn)(?=\/|$)/, "") || "/";
    return localePath(loc, rest.endsWith("/") ? rest : `${rest}/`);
  };

  useEffect(() => {
    document.documentElement.lang = locale === "zh-cn" ? "zh-CN" : locale;
  }, [locale]);

  useEffect(() => {
    const sync = () => setTheme(getRenderedScheme());
    sync();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", sync);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== COLOR_SCHEME_STORAGE_KEY) return;
      const v = e.newValue;
      setMetaColorScheme(v === "light" || v === "dark" ? v : "light dark");
      sync();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      mq.removeEventListener("change", sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  // Close the language / palette menus on outside click / Escape.
  useEffect(() => {
    if (!langOpen && !palOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!langRef.current?.contains(e.target as Node)) setLangOpen(false);
      if (!palRef.current?.contains(e.target as Node)) setPalOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setLangOpen(false);
      setPalOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [langOpen, palOpen]);

  const toggleTheme = useCallback(() => {
    const target = getRenderedScheme() === "dark" ? "light" : "dark";
    try {
      if (target === getSystemScheme()) {
        localStorage.removeItem(COLOR_SCHEME_STORAGE_KEY);
        localStorage.removeItem("theme-scheme");
      } else {
        localStorage.setItem(COLOR_SCHEME_STORAGE_KEY, target);
      }
    } catch {
      // storage unavailable
    }
    setMetaColorScheme(target === getSystemScheme() ? "light dark" : target);
    setTheme(target);
  }, []);

  const choosePalette = useCallback((next: PaletteId) => {
    if (next !== "brick") document.documentElement.dataset.palette = next;
    else delete document.documentElement.dataset.palette;
    try {
      if (next !== "brick") localStorage.setItem(PALETTE_STORAGE_KEY, next);
      else localStorage.removeItem(PALETTE_STORAGE_KEY);
    } catch {
      // storage unavailable
    }
    setPalOpen(false);
  }, []);
  const currentPalette = PALETTES.find((p) => p.id === palette) ?? PALETTES[0];

  const links = [
    { key: "home", href: homeHref, label: t(locale, "nav_portfolio") },
    { key: "blog", href: blogHref, label: t(locale, "blog_nav") },
    { key: "photos", href: photosHref, label: t(locale, "photos_nav") },
  ];

  return (
    <header className={styles.bar}>
      <div className={`container ${styles.row}`}>
        <Link href={homeHref} className={styles.name}>
          {siteName}
        </Link>

        <nav className={styles.links} aria-label="Primary">
          {links.map((l) => (
            <Link
              key={l.key}
              href={l.href}
              className={styles.link}
              aria-current={current === l.key ? "page" : undefined}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className={styles.tools}>
          <div className={styles.lang} ref={langRef}>
            <button
              type="button"
              className={styles.tool}
              aria-label={t(locale, "switch_language")}
              aria-expanded={langOpen}
              aria-haspopup="menu"
              onClick={() => setLangOpen((o) => !o)}
            >
              <Globe size={16} aria-hidden="true" />
              <span className={styles.code}>{locale === "zh-cn" ? "中" : locale.toUpperCase()}</span>
            </button>
            {langOpen && (
              <div className={styles.menu} role="menu">
                {locales.map((loc) => (
                  <Link
                    key={loc}
                    role="menuitem"
                    href={pathFor(loc)}
                    lang={loc === "zh-cn" ? "zh-CN" : loc}
                    aria-current={loc === locale ? "true" : undefined}
                    onClick={() => setLangOpen(false)}
                  >
                    {localeNames[loc]}
                  </Link>
                ))}
              </div>
            )}
          </div>
          <button type="button" className={styles.tool} onClick={toggleTheme} aria-label={t(locale, "toggle_theme")}>
            {theme === "light" ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
          </button>
          <div className={styles.lang} ref={palRef}>
            <button
              type="button"
              className={styles.tool}
              onClick={() => setPalOpen((o) => !o)}
              aria-label={`${t(locale, "palette")}: ${currentPalette.name}`}
              aria-expanded={palOpen}
              aria-haspopup="menu"
              title={`${t(locale, "palette")}: ${currentPalette.name}`}
            >
              <PaletteIcon size={16} aria-hidden="true" />
              <i className={styles.swatch} style={{ background: swatchBg(currentPalette.swatch) }} aria-hidden="true" />
            </button>
            {palOpen && (
              <div className={`${styles.menu} ${styles.palMenu}`} role="menu">
                {PALETTES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={p.id === palette}
                    onClick={() => choosePalette(p.id)}
                  >
                    <i className={styles.swatch} style={{ background: swatchBg(p.swatch) }} aria-hidden="true" />
                    {p.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
