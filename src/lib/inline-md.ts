import { assetPath } from "@/lib/paths";

/** Escape HTML, then turn `[label](url)` into links (internal ones get the basePath). For short YAML strings only. */
export function inlineMarkdown(text: string): string {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  return escaped.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/g, (_m, label: string, url: string) => {
    const external = url.startsWith("http");
    return `<a href="${external ? url : assetPath(url)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
  });
}
