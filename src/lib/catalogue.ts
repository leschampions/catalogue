export type EventSummary = {
  id: string;
  title: string;
  description: string | null;
  photoCount: number;
  coverUrl: string | null;
  /** Years that have photos in this event, newest first. */
  years: number[];
};

export type Photo = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  /** The year the photo was taken: an event such as a yearly parade has photos from many years. */
  year: number;
  grade: string;
};

/** The school's grades, in the order they are shown, from Petite section up to the Bac. */
export const GRADE_IDS = [
  "ps",
  "ms",
  "gs",
  "cp",
  "2",
  "3",
  "4",
  "5",
  "6",
  "1ac",
  "2ac",
  "3ac",
  "tc",
  "1bac",
  "2bac",
] as const;
export type GradeId = (typeof GRADE_IDS)[number];

const GRADE_LABELS: Record<GradeId, string> = {
  ps: "Petite section",
  ms: "Moyenne section",
  gs: "Grande section",
  cp: "CP",
  "2": "2ème",
  "3": "3ème",
  "4": "4ème",
  "5": "5ème",
  "6": "6ème",
  "1ac": "1ère collège",
  "2ac": "2ème collège",
  "3ac": "3ème collège",
  tc: "Tronc commun",
  "1bac": "1ère Bac",
  "2bac": "2ème Bac",
};

/** The grades grouped by school stage, for the grade picker. */
export const GRADE_STAGES: { label: string; grades: GradeId[] }[] = [
  { label: "Maternelle", grades: ["ps", "ms", "gs"] },
  { label: "Primaire", grades: ["cp", "2", "3", "4", "5", "6"] },
  { label: "Collège", grades: ["1ac", "2ac", "3ac"] },
  { label: "Lycée", grades: ["tc", "1bac", "2bac"] },
];

/** Photos added before the Maternelle sections existed are kept under "Maternelle". */
const LEGACY_GRADE = "maternelle";

export const isGrade = (v: unknown): v is GradeId =>
  typeof v === "string" && (GRADE_IDS as readonly string[]).includes(v);

export const gradeLabel = (id: string): string =>
  isGrade(id) ? GRADE_LABELS[id] : id === LEGACY_GRADE ? "Maternelle" : id;

const gradeOrder = (id: string): number => {
  if (id === LEGACY_GRADE) return -1;
  const i = (GRADE_IDS as readonly string[]).indexOf(id);
  return i === -1 ? GRADE_IDS.length : i;
};

/** Grades in school order, youngest first. */
export const sortGrades = (ids: Iterable<string>): string[] =>
  [...new Set(ids)].sort((a, b) => gradeOrder(a) - gradeOrder(b));

/** "2024–2026" for an event's years (given newest first), or null when it has no photos. */
export function yearSpan(years: number[]): string | null {
  const first = years[years.length - 1];
  const last = years[0];
  if (first === undefined || last === undefined) return null;
  return first === last ? String(last) : `${first}–${last}`;
}

export const MIN_YEAR = 2000;
export const isPhotoYear = (y: number, thisYear: number) =>
  Number.isInteger(y) && y >= MIN_YEAR && y <= thisYear + 1;

export type CatalogueFilter = { year?: number; q?: string };

/** Keeps only the fields that are set, so empty filters stay out of the URL. */
export function buildSearch(f: {
  year?: number | undefined;
  q?: string | undefined;
}): CatalogueFilter {
  const out: CatalogueFilter = {};
  if (f.year !== undefined) out.year = f.year;
  if (f.q !== undefined && f.q.trim() !== "") out.q = f.q;
  return out;
}

/** Events by name, and by year: an event matches a year when it has photos from that year. */
export function filterEvents(events: EventSummary[], f: CatalogueFilter): EventSummary[] {
  const q = normalizeTitle(f.q ?? "");
  return events.filter((e) => {
    if (f.year !== undefined && !e.years.includes(f.year)) return false;
    if (q !== "" && !normalizeTitle(e.title).includes(q)) return false;
    return true;
  });
}

/** Years that have photos in at least one event, newest first. */
export function listYears(events: EventSummary[]): number[] {
  return [...new Set(events.flatMap((e) => e.years))].sort((a, b) => b - a);
}

export type PhotoFilter = { year?: number; grade?: string };

export function buildPhotoSearch(f: {
  year?: number | undefined;
  grade?: string | undefined;
}): PhotoFilter {
  const out: PhotoFilter = {};
  if (f.year !== undefined) out.year = f.year;
  if (f.grade !== undefined) out.grade = f.grade;
  return out;
}

export function filterPhotos(photos: Photo[], f: PhotoFilter): Photo[] {
  return photos.filter(
    (p) =>
      (f.year === undefined || p.year === f.year) && (f.grade === undefined || p.grade === f.grade),
  );
}

/** Years that have photos, newest first. */
export function photoYears(photos: Photo[]): number[] {
  return [...new Set(photos.map((p) => p.year))].sort((a, b) => b - a);
}

/** Grades that have photos, within one year when given. */
export function gradesWithPhotos(photos: Photo[], year?: number): Set<string> {
  return new Set(photos.filter((p) => year === undefined || p.year === year).map((p) => p.grade));
}

export type PhotoGroup = { key: string; year: number; grade: string; photos: Photo[] };

/** Groups photos by year (newest first), then by grade in school order. */
export function groupPhotos(photos: Photo[]): PhotoGroup[] {
  const groups = new Map<string, PhotoGroup>();
  for (const p of photos) {
    const key = `${p.year}-${p.grade}`;
    let group = groups.get(key);
    if (!group) {
      group = { key, year: p.year, grade: p.grade, photos: [] };
      groups.set(key, group);
    }
    group.photos.push(p);
  }
  return [...groups.values()].sort(
    (a, b) => b.year - a.year || gradeOrder(a.grade) - gradeOrder(b.grade),
  );
}

/** Asks Cloudinary for a resized copy of an uploaded image. Other URLs pass through. */
export function resizedUrl(url: string, transform: string): string {
  const marker = "/image/upload/";
  const i = url.indexOf(marker);
  if (i === -1 || !url.startsWith("https://res.cloudinary.com/")) return url;
  return `${url.slice(0, i + marker.length)}${transform}/${url.slice(i + marker.length)}`;
}

export const thumbUrl = (url: string) => resizedUrl(url, "c_fill,w_640,h_480,q_auto,f_auto");
export const largeUrl = (url: string) => resizedUrl(url, "c_limit,w_1800,h_1800,q_auto,f_auto");

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Lowercase, no accents, no punctuation, single spaces: "  Fête de l'école " -> "fete de l ecole". */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();
}

/** Existing events whose name contains what was typed, or the other way round (3+ characters). */
export function findSimilarEvents(events: EventSummary[], title: string): EventSummary[] {
  const typed = normalizeTitle(title);
  if (typed.length < 3) return [];
  return events.filter((e) => {
    const existing = normalizeTitle(e.title);
    return existing !== "" && (existing.includes(typed) || typed.includes(existing));
  });
}
