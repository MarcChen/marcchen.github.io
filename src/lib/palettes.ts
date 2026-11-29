/** Palettes under review, switchable from the header (temporary). Brick & Sand is the default. */
export const PALETTES = [
  { id: "brick", name: "Brick & Sand", swatch: ["#FAF5EC", "#15213B", "#E4572E"] },
  { id: "espresso", name: "Espresso", swatch: ["#FAF3E6", "#4A3324", "#B09A7C"] },
  { id: "racing", name: "Racing Green & Brass", swatch: ["#F7F3E8", "#1F3A2E", "#B8862B"] },
  { id: "cobalt", name: "Cobalt & Tomato", swatch: ["#FBF7EF", "#1C3A8C", "#E5482D"] },
  { id: "sage", name: "Sage & Terracotta", swatch: ["#F6F4EC", "#2B3A33", "#C8613D"] },
  { id: "bordeaux", name: "Bordeaux & Steel", swatch: ["#F8F2EA", "#5A1F2B", "#2E5E8C"] },
  { id: "matcha", name: "Ink & Matcha", swatch: ["#F5F3EA", "#1D2433", "#6F8F33"] },
] as const;
export type PaletteId = (typeof PALETTES)[number]["id"];
