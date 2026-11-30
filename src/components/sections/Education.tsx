"use client";

import { useState } from "react";
import Image from "next/image";
import * as ToggleGroup from "@radix-ui/react-toggle-group";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, ChevronDown, FileText, X } from "lucide-react";
import SectionWrapper from "@/components/ui/SectionWrapper";
import AnimatedHeading from "@/components/ui/AnimatedHeading";
import type { EducationSection } from "@/lib/types";
import type { Locale } from "@/lib/i18n";
import { t } from "@/lib/i18n";
import { assetPath } from "@/lib/paths";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { inlineMarkdown } from "@/lib/inline-md";
import styles from "@/styles/components/Education.module.css";

interface EducationProps {
  locale: Locale;
  data: EducationSection;
  alternate?: boolean;
}

const fileHref = (url: string) => (url.startsWith("http") ? url : assetPath(url));

/** Every school as a transcript sheet: grade as the headline (when there is
 *  one), the school's website and the PDF. Each sheet's "Courses" toggle (Radix
 *  ToggleGroup, one open at a time) opens a single full-width panel under the
 *  sheets with the courses as a chip grid and the activities as cards. */
export default function Education({ locale, data, alternate }: EducationProps) {
  const [open, setOpen] = useState("");
  const openIdx = open === "" ? -1 : Number(open);
  const od = openIdx >= 0 ? data.degrees[openIdx] : undefined;
  const odCourses = od?.takenCourses?.courses ?? [];
  const odExtras = od?.extracurricularActivities ?? [];
  const hostOf = (url: string) => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch {
      return url;
    }
  };

  return (
    <SectionWrapper id={data.section.id} alternate={alternate}>
      <AnimatedHeading title={data.section.name} />
      <ToggleGroup.Root
        type="single"
        value={open}
        onValueChange={setOpen}
        className={styles.sheets}
        aria-label={t(locale, "courses")}
        style={{ "--open": openIdx } as React.CSSProperties}
      >
        {data.degrees.map((d, i) => {
          const courses = d.takenCourses?.courses ?? [];
          const extras = d.extracurricularActivities ?? [];
          return (
            <article key={d.institution.name + d.name} className={styles.sheet} style={{ "--i": i } as React.CSSProperties}>
              <header className={styles.head}>
                <span className={styles.year}>{d.timeframe}</span>
                {d.institution.logo && (
                  <span className={styles.logo}>
                    <Image src={cloudinaryUrl(d.institution.logo)} alt="" width={54} height={54} />
                  </span>
                )}
              </header>
              <h3 className={styles.school}>
                {d.institution.url ? (
                  <a href={d.institution.url} target="_blank" rel="noopener noreferrer">
                    {d.institution.name}
                  </a>
                ) : (
                  d.institution.name
                )}
              </h3>
              <p className={styles.degree}>{d.name}</p>

              {d.grade && (
                <div className={styles.grade}>
                  <b>{d.grade.achieved}</b>
                  <span>/ {d.grade.outOf}</span>
                  <em>{d.grade.scale}</em>
                </div>
              )}

              {d.institution.url && (
                <a
                  href={d.institution.url}
                  className={styles.site}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {hostOf(d.institution.url)}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              )}

              {d.gradesReport && (
                <a
                  href={fileHref(d.gradesReport.url)}
                  className={styles.pdf}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <FileText size={15} aria-hidden="true" />
                  {t(locale, "open_transcript")}
                </a>
              )}

              {(courses.length > 0 || extras.length > 0) && (
                <ToggleGroup.Item value={String(i)} className={styles.toggle} aria-controls="education-courses">
                  <span>
                    {t(locale, "courses")} <b>{courses.length}</b>
                    {extras.length > 0 && (
                      <>
                        {" "}· {t(locale, "activities")} <b>{extras.length}</b>
                      </>
                    )}
                  </span>
                  <ChevronDown size={16} aria-hidden="true" className={styles.chev} />
                </ToggleGroup.Item>
              )}
            </article>
          );
        })}

        <AnimatePresence initial={false} mode="wait">
          {od && (
            <motion.section
              key={open}
              id="education-courses"
              className={styles.panel}
              aria-label={`${od.institution.name}: ${t(locale, "courses")}`}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className={styles.panelInner}>
                <header className={styles.panelHead}>
                  <div>
                    <h4>{od.institution.name}</h4>
                    <p>{od.name}</p>
                  </div>
                  <button type="button" className={styles.close} onClick={() => setOpen("")} aria-label={t(locale, "close")}>
                    <X size={16} aria-hidden="true" />
                  </button>
                </header>
                {odCourses.length > 0 && (
                  <>
                    <p className={styles.subhead}>
                      {t(locale, "courses")} · {odCourses.length}
                    </p>
                    <ul className={styles.chips}>
                      {odCourses.map((c) => (
                        <li key={c.name}>
                          <span>{c.name}</span>
                          {od.takenCourses?.showGrades && c.achieved != null && (
                            <span className={styles.cg}>
                              {c.achieved}
                              {c.outOf ? ` / ${c.outOf}` : ""}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {odExtras.length > 0 && (
                  <>
                    <p className={styles.subhead}>
                      {t(locale, "extracurricular_activities")} · {odExtras.length}
                    </p>
                    <ul className={styles.activities}>
                      {odExtras.map((x) => (
                        <li key={x} dangerouslySetInnerHTML={{ __html: inlineMarkdown(x) }} />
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </ToggleGroup.Root>

    </SectionWrapper>
  );
}
