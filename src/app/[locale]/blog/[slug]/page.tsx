import Link from "next/link";
import { notFound } from "next/navigation";
import { isValidLocale, localePath, locales, t, type Locale } from "@/lib/i18n";
import { getPost, getAllPostSlugs } from "@/lib/mdx";
import CommentsWrapper from "@/components/blog/CommentsWrapper";
import SectionDots from "@/components/layout/SectionDots";
import { cloudinaryUrl } from "@/lib/cloudinary";
import styles from "@/styles/components/BlogPost.module.css";

export function generateStaticParams() {
  const slugs = getAllPostSlugs();
  const params = [];
  for (const locale of locales) {
    for (const slug of slugs) {
      params.push({ locale, slug });
    }
  }
  return params;
}

interface BlogPostPageProps {
  params: Promise<{ locale: string; slug: string }>;
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { locale: rawLocale, slug } = await params;
  const locale: Locale = isValidLocale(rawLocale) ? rawLocale : "en";

  const post = getPost(slug, locale);
  if (!post) notFound();

  const { frontmatter, content } = post;

  const { html: htmlContent, headings } = simpleMarkdownToHtml(content, slug);

  const h2Headings = headings.filter((h) => h.level === 2);
  const tocHeadings = h2Headings.length >= 2 ? h2Headings : headings.filter((h) => h.level === 2 || h.level === 3);
  const dots = [
    { id: "post-top", label: t(locale, "nav_intro") },
    ...tocHeadings.map(({ id, label }) => ({ id, label })),
    { id: "comments", label: t(locale, "comments") },
  ];

  return (
    <div className={styles.postPage}>
      <div className={styles.readingProgress} aria-hidden="true" />
      <SectionDots items={dots} label={t(locale, "table_of_contents")} />
      <div className={styles.postContainer}>
        <Link href={localePath(locale, "/blog/")} className={styles.backLink}>
          {t(locale, "back_to_blog")}
        </Link>

        <header id="post-top" className={styles.postHeader}>
          <h1 className={styles.postTitle}>{frontmatter.title}</h1>
          <div className={styles.postMeta}>
            <span className={styles.postDate}>
              {new Date(frontmatter.date).toLocaleDateString(
                locale === "zh-cn" ? "zh-CN" : locale,
                {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                }
              )}
            </span>
          </div>
          {frontmatter.tags && (
            <div className={styles.postTags}>
              {frontmatter.tags.map((tag) => (
                <span key={tag} className="tag">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </header>

        <article
          className={styles.prose}
          dangerouslySetInnerHTML={{ __html: htmlContent }}
        />

        <div id="comments" className={styles.comments}>
          <h3 className={styles.commentsTitle}>{t(locale, "comments")}</h3>
          <CommentsWrapper locale={locale} />
        </div>
      </div>
    </div>
  );
}

interface MarkdownHeading {
  level: number;
  id: string;
  label: string;
}

/**
 * Simple Markdown → HTML converter.
 * Handles headings (with unique slug IDs for SectionDots), paragraphs, links,
 * bold, italic, code blocks, inline code, images, lists, blockquotes, and rules.
 */
function simpleMarkdownToHtml(md: string, slug: string): { html: string; headings: MarkdownHeading[] } {
  const codeBlocks: string[] = [];
  let html = md;

  // Code blocks (fenced) — stash so inner `#` lines are not parsed as headings
  html = html.replace(
    /```(\w*)\n([\s\S]*?)```/g,
    (_, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre><code class="language-${lang || "text"}">${escapeHtml(code.trim())}</code></pre>`);
      return `@@CODE_BLOCK_${idx}@@`;
    }
  );

  // Inline code
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");

  // Images (supports optional Markdown title: ![alt](src "title"))
  html = html.replace(
    /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
    (_, alt, src, title) => {
      let finalSrc = src;
      if (!src.startsWith("http") && !src.startsWith("/")) {
        finalSrc = `/images/posts/${slug}/${src}`;
      }
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : "";
      return `<img src="${cloudinaryUrl(finalSrc)}" alt="${escapeHtml(alt)}"${titleAttr} loading="lazy" decoding="async" style="max-width:100%;height:auto;" />`;
    }
  );

  // YouTube Shortcode
  html = html.replace(
    /\{\{\<\s*youtube\s+([\w-]+)\s*\>\}\}/g,
    (_, id) => `<div style="position: relative; aspect-ratio: 16 / 9; overflow: hidden; max-width: 100%;"><iframe src="https://www.youtube.com/embed/${id}" style="position: absolute; inset: 0; width: 100%; height: 100%; border: 0;" allowfullscreen loading="lazy" referrerpolicy="strict-origin-when-cross-origin" title="YouTube video"></iframe></div>`
  );

  // Image Shortcode (Hugo {{< img >}})
  html = html.replace(
    /\{\{\<\s*img\s+([^>]+)\s*\>\}\}/g,
    (_, attrs) => {
      const srcMatch = attrs.match(/src="([^"]+)"/);
      const altMatch = attrs.match(/title="([^"]+)"/);
      const heightMatch = attrs.match(/height="(\d+)"/);
      const widthMatch = attrs.match(/width="(\d+)"/);
      const alignMatch = attrs.match(/align="([^"]+)"/);

      const src = srcMatch ? srcMatch[1] : "";
      const alt = altMatch ? altMatch[1] : "";
      const height = heightMatch ? ` height="${heightMatch[1]}"` : "";
      const width = widthMatch ? ` width="${widthMatch[1]}"` : "";
      const align = alignMatch ? ` align="${alignMatch[1]}"` : "";

      let finalSrc = src;
      if (!src.startsWith("http") && !src.startsWith("/")) {
        finalSrc = `/images/posts/${slug}/${src}`;
      }
      // Fix path: /posts/bike/images/... → /images/posts/bike-images/...
      if (finalSrc.startsWith("/posts/")) {
        finalSrc = finalSrc.replace(/^\/posts\/([^/]+)\/images\//, "/images/posts/$1-images/");
      }

      return `<img src="${cloudinaryUrl(finalSrc)}" alt="${alt}"${height}${width}${align} loading="lazy" decoding="async" style="max-width:100%;height:auto;" />`;
    }
  );

  // Instagram Shortcode
  html = html.replace(
    /\{\{\<\s*instagram\s+([\w-]+)\s*\>\}\}/g,
    (_, id) => `<iframe src="https://www.instagram.com/p/${id}/embed" title="Instagram post" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" width="400" height="480" style="border:1px solid var(--border-color); border-radius:var(--radius-lg);"></iframe>`
  );

  // Links (with target=_blank for external)
  html = html.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_, text, href) => {
      const isExternal = href.startsWith("http");
      return `<a href="${href}"${isExternal ? ' target="_blank" rel="noopener noreferrer"' : ""}>${text}</a>`;
    }
  );

  // Bold
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

  // Italic
  html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");

  // Headings (extract IDs + clean labels for right-side SectionDots)
  const headings: MarkdownHeading[] = [];
  const usedIds = new Set<string>(["post-top", "comments"]);
  html = html.replace(/^(#{1,4}) (.+)$/gm, (_, hashes: string, rawText: string) => {
    const level = hashes.length;
    const plain = rawText.replace(/<[^>]+>/g, "").trim();
    const base = slugifyHeading(plain) || `section-${headings.length + 1}`;
    let id = base;
    let n = 2;
    while (usedIds.has(id)) {
      id = `${base}-${n++}`;
    }
    usedIds.add(id);
    headings.push({ level, id, label: plain });
    return `<h${level} id="${id}">${rawText}</h${level}>`;
  });

  // Horizontal rules
  html = html.replace(/^---$/gm, "<hr />");

  // Blockquotes
  html = html.replace(
    /^> (.+)$/gm,
    "<blockquote><p>$1</p></blockquote>"
  );

  // Unordered lists (basic)
  html = html.replace(
    /^[\-\*] (.+)$/gm,
    "<li>$1</li>"
  );
  // Wrap consecutive <li> in <ul>
  html = html.replace(
    /(<li>[\s\S]*?<\/li>\n?)+/g,
    (match) => `<ul>${match}</ul>`
  );

  // Paragraphs (wrap remaining lines)
  const lines = html.split("\n");
  const result: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (
      line === "" ||
      line.startsWith("@@CODE_BLOCK_") ||
      line.startsWith("<h") ||
      line.startsWith("<pre") ||
      line.startsWith("<ul") ||
      line.startsWith("<ol") ||
      line.startsWith("<li") ||
      line.startsWith("</") ||
      line.startsWith("<blockquote") ||
      line.startsWith("<hr") ||
      line.startsWith("<img") ||
      line.startsWith("<div")
    ) {
      result.push(lines[i]);
    } else {
      result.push(`<p>${line}</p>`);
    }
  }

  const finalHtml = result
    .join("\n")
    .replace(/@@CODE_BLOCK_(\d+)@@/g, (_, idx) => codeBlocks[Number(idx)] ?? "");

  return { html: finalHtml, headings };
}

function slugifyHeading(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
