import { isValidLocale, locales, t, type Locale } from "@/lib/i18n";
import { getGalleryItems } from "@/lib/gallery";
import { getAchievements } from "@/lib/data";
import PhotoSwipeGallery from "@/components/photos/PhotoSwipeGallery";
import Achievements from "@/components/sections/Achievements";
import SectionDots from "@/components/layout/SectionDots";
import styles from "@/styles/components/Gallery.module.css";

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

interface PhotosPageProps {
  params: Promise<{ locale: string }>;
}

export default async function PhotosPage({ params }: PhotosPageProps) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isValidLocale(rawLocale) ? rawLocale : "en";

  const items = getGalleryItems();
  const achievements = getAchievements(locale);
  const hasAchievements =
    achievements.section.enable && achievements.achievements.length > 0;

  const dots = [
    { id: "gallery", label: t(locale, "gallery_title") },
    ...(hasAchievements
      ? [{ id: achievements.section.id, label: achievements.section.name }]
      : []),
  ];

  return (
    <div className={styles.galleryPage}>
      <SectionDots items={dots} label={t(locale, "section_nav")} />
      <div id="gallery" className="container">
        <h1 className={`section-title ${styles.galleryTitle}`}>
          {t(locale, "photos_nav")}
        </h1>
        <PhotoSwipeGallery items={items} />
      </div>
      {hasAchievements && (
        <Achievements locale={locale} data={achievements} />
      )}
    </div>
  );
}
