/* ============================================================
   TypeScript interfaces mirroring the YAML data structures
   from the existing Hugo / Toha theme.
   ============================================================ */

// ---- Shared ----

export interface SectionConfig {
  name: string;
  id: string;
  enable: boolean;
  weight: number;
  showOnNavbar: boolean;
  hideTitle?: boolean;
  template?: string;
  filter?: boolean;
}

// ---- Author & Site ----

export interface ContactInfo {
  email: string;
  github: string;
  linkedin: string;
}

export interface Author {
  name: string;
  nickname: string;
  greeting: string;
  image: string;
  contactInfo: ContactInfo;
  summary: string[];
}

export interface SiteConfig {
  copyright: string;
  description: string;
}

// ---- About section ----

export interface SocialLink {
  name: string;
  icon: string;
  url: string;
}

export interface Badge {
  type: "soft-skill-indicator" | "certification";
  name: string;
  percentage?: number;
  color?: string;
  url?: string;
  badge?: string; // image url for certifications
  ring?: string; // short label written around the certification seal
}

export interface ResourceLink {
  title: string;
  url: string;
}

export interface AboutSection {
  section: SectionConfig;
  designation: string;
  company?: { name: string; url: string };
  resourceLinks: ResourceLink[];
  summary: string;
  socialLinks: SocialLink[];
  badges: Badge[];
}

// ---- Skills section ----

export interface FilterButton {
  name: string;
  filter: string;
}

export interface Skill {
  name: string;
  /** One- to three-letter "element" symbol for the periodic-table tile. */
  symbol?: string;
  logo: string;
  summary: string;
  categories: string[];
  /** Where I used it (job, school, homelab…), shown as chips. */
  where?: string[];
  url?: string;
}

export interface SkillsSection {
  section: SectionConfig;
  buttons: FilterButton[];
  skills: Skill[];
}

// ---- Experiences section ----

export interface Company {
  name: string;
  url: string;
  location: string;
  logo: string;
  overview?: string;
  darkLogo?: string;
}

export interface Position {
  designation: string;
  start: string;
  end?: string;
  responsibilities: string[];
}

export interface Experience {
  company: Company;
  positions: Position[];
}

export interface ExperiencesSection {
  section: SectionConfig;
  experiences: Experience[];
}

// ---- Education section ----

export interface Institution {
  name: string;
  url?: string;
  logo: string;
  darkLogo?: string;
}

export interface Grade {
  scale: string;
  achieved: number;
  outOf: number;
}

export interface Course {
  name: string;
  outOf?: number;
  achieved?: number;
}

export interface TakenCourses {
  showGrades?: boolean;
  hideScale?: boolean;
  collapseAfter?: number;
  courses: Course[];
}

export interface GradesReport {
  name: string;
  url: string;
}

export interface Degree {
  name: string;
  icon: string;
  timeframe: string;
  institution: Institution;
  grade?: Grade;
  takenCourses?: TakenCourses;
  gradesReport?: GradesReport;
  extracurricularActivities?: string[];
  publications?: { title: string; url?: string }[];
  customSections?: { name: string; content: string }[];
}

export interface EducationSection {
  section: SectionConfig;
  degrees: Degree[];
}

// ---- Projects section ----

export interface Project {
  name: string;
  logo?: string;
  image?: string;
  role: string;
  timeline: string;
  repo?: string;
  url?: string;
  summary: string;
  tags: string[];
}

export interface ProjectsSection {
  section: SectionConfig;
  buttons: FilterButton[];
  projects: Project[];
}

// ---- Accomplishments section ----

export interface Accomplishment {
  name: string;
  timeline: string;
  organization: {
    name: string;
    url: string;
  };
  courseOverview: string;
  certificateURL?: string;
}

export interface AccomplishmentsSection {
  section: SectionConfig;
  accomplishments: Accomplishment[];
}

// ---- Achievements section ----

export interface Achievement {
  title: string;
  image: string;
  summary: string;
  url?: string;
  video?: string;
  videoLabel?: string;
}

export interface AchievementsSection {
  section: SectionConfig;
  achievements: Achievement[];
}

// ---- Featured Posts section ----

export interface FeaturedPostsSection {
  section: SectionConfig;
  posts: string[]; // slug references
}

// ---- Recent Posts section ----

export interface RecentPostsSection {
  section: SectionConfig;
}

// ---- Blog Post ----

export interface PostFrontmatter {
  title: string;
  date: string;
  description: string;
  hero?: string;
  tags?: string[];
  menu?: {
    sidebar: {
      name: string;
      identifier: string;
      parent?: string;
      weight: number;
    };
  };
}

export interface PostMeta extends PostFrontmatter {
  slug: string;
  locale: string;
}

// ---- Photos / Gallery ----

export interface PhotoItem {
  id: string;
  src: string;
  width: number;
  height: number;
  msrc?: string;
  alt: string;
  title?: string;
  caption?: string;
  copyright?: string;
  tags?: string[];
}

// ---- Timelapse ----

export interface TimelapseItem {
  id: string;
  /** Full-length clip, opened in the lightbox. */
  src: string;
  /** Short silent loop used for the grid tile. */
  loop: string;
  poster: string;
  width: number;
  height: number;
  alt: string;
  title?: string;
  caption?: string;
  copyright?: string;
  tags?: string[];
  /** Human-readable runtime, e.g. "00:15". */
  duration?: string;
}

/** A tile on the /photos gallery: either a still or a timelapse. */
export type GalleryItem = PhotoItem | TimelapseItem;

// ---- Section union ----

export type SectionData =
  | AboutSection
  | SkillsSection
  | ExperiencesSection
  | EducationSection
  | ProjectsSection
  | AccomplishmentsSection
  | AchievementsSection
  | FeaturedPostsSection
  | RecentPostsSection;
