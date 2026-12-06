"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

const Comments = dynamic(() => import("@/components/blog/Comments"), { ssr: false });

interface CommentsWrapperProps {
  locale: string;
}

/**
 * Lazy-mounts Giscus only once the reader scrolls within 300px of the comments
 * block, avoiding eager third-party iframe and JS loading on blog posts.
 */
export default function CommentsWrapper({ locale }: CommentsWrapperProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [shouldLoad, setShouldLoad] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || shouldLoad) return;
    if (typeof IntersectionObserver === "undefined") {
      const id = requestAnimationFrame(() => setShouldLoad(true));
      return () => cancelAnimationFrame(id);
    }

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shouldLoad]);

  return (
    <div ref={hostRef} style={{ minHeight: shouldLoad ? undefined : 200 }}>
      {shouldLoad ? <Comments locale={locale} /> : null}
    </div>
  );
}
