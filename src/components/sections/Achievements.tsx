"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { Play, X } from "lucide-react";
import SectionWrapper from "@/components/ui/SectionWrapper";
import AnimatedHeading from "@/components/ui/AnimatedHeading";
import type { Achievement, AchievementsSection } from "@/lib/types";
import { t, type Locale } from "@/lib/i18n";
import { cloudinaryUrl } from "@/lib/cloudinary";
import styles from "@/styles/components/Achievements.module.css";

interface AchievementsProps {
  locale: Locale;
  data: AchievementsSection;
  alternate?: boolean;
}

export default function Achievements({ locale, data, alternate }: AchievementsProps) {
  const [activeVideo, setActiveVideo] = useState<Achievement | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const titleId = useId();

  const openVideo = useCallback((achievement: Achievement) => {
    setActiveVideo(achievement);
  }, []);

  const closeVideo = useCallback(() => {
    dialogRef.current?.close();
  }, []);

  const handleDialogClose = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    setActiveVideo(null);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !activeVideo) return;
    if (!dialog.open) {
      dialog.showModal();
    }
  }, [activeVideo]);

  // Fallback for browsers without native <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", onPointerDown);
    dialog.addEventListener("pointerup", onPointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", onPointerDown);
      dialog.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return (
    <SectionWrapper id={data.section.id} alternate={alternate}>
      <div className={styles.sectionHeader}>
        <AnimatedHeading title={data.section.name} />
      </div>

      <div className={styles.galleryGrid}>
        {data.achievements.map((achievement) => {
          const isVideoCard = Boolean(achievement.video && !achievement.url);
          const cardBody = (
            <>
              <div className={styles.imageContainer}>
                <Image
                  src={cloudinaryUrl(achievement.image)}
                  alt={achievement.title}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className={styles.achievementImage}
                />
                <div className={styles.imageOverlay} />
              </div>

              {achievement.video && (
                <span className={styles.videoBadge}>
                  <Play size={14} fill="currentColor" aria-hidden="true" />
                  <span>{achievement.videoLabel ?? t(locale, "watch_clip")}</span>
                </span>
              )}

              <div className={styles.achievementContent}>
                <h3 className={styles.achievementTitle}>
                  {achievement.title}
                </h3>
                <p className={styles.achievementSummary}>
                  {achievement.summary}
                </p>
              </div>
            </>
          );

          return (
            <div
              key={achievement.title}
              className={styles.galleryItemWrapper}
            >
              {achievement.url ? (
                <a
                  className={styles.achievementCard}
                  href={achievement.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {cardBody}
                </a>
              ) : isVideoCard ? (
                <button
                  type="button"
                  className={styles.achievementCard}
                  onClick={() => openVideo(achievement)}
                  aria-label={`${achievement.title} — ${achievement.videoLabel ?? t(locale, "watch_clip")}`}
                >
                  {cardBody}
                </button>
              ) : (
                <div className={styles.achievementCard}>
                  {cardBody}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <dialog
        ref={dialogRef}
        className={styles.videoDialog}
        aria-labelledby={titleId}
        onClose={handleDialogClose}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        {activeVideo?.video && (
          <div className={styles.dialogPanel}>
            <header className={styles.dialogHeader}>
              <h1 id={titleId} className={styles.dialogTitle}>
                {activeVideo.title}
              </h1>
              <button
                type="button"
                className={styles.dialogClose}
                onClick={closeVideo}
                autoFocus
                aria-label={t(locale, "close")}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            <div className={styles.dialogVideoWrap}>
              <video
                ref={videoRef}
                key={activeVideo.video}
                src={activeVideo.video}
                poster={cloudinaryUrl(activeVideo.image)}
                controls
                autoPlay
                playsInline
                className={styles.dialogVideo}
              />
            </div>
            <p className={styles.dialogSummary}>{activeVideo.summary}</p>
          </div>
        )}
      </dialog>
    </SectionWrapper>
  );
}
