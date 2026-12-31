import { describe, expect, it } from "vitest";

import {
  filterEvents,
  filterPhotos,
  findSimilarEvents,
  gradesWithPhotos,
  groupPhotos,
  isPhotoYear,
  listYears,
  photoYears,
  sortGrades,
  yearSpan,
  type EventSummary,
  type Photo,
} from "@/lib/catalogue";
import { signParams } from "@/lib/cloudinary.server";

const ev = (id: string, title: string, years: number[] = []): EventSummary => ({
  id,
  title,
  description: null,
  photoCount: 0,
  coverUrl: null,
  years,
});

const events = [
  ev("a", "Massira", [2026, 2025]),
  ev("b", "Science Fair", [2026]),
  ev("c", "Fête de l'école", [2024]),
  ev("d", "Graduation"),
];
const ids = (list: { id: string }[]) => list.map((e) => e.id);

const ph = (id: string, year: number, grade: string): Photo => ({
  id,
  url: "",
  width: null,
  height: null,
  year,
  grade,
});
const photos = [
  ph("p1", 2025, "cp"),
  ph("p2", 2026, "3"),
  ph("p3", 2026, "maternelle"),
  ph("p4", 2025, "maternelle"),
  ph("p5", 2026, "3"),
];

describe("browsing the catalogue", () => {
  it("shows the events that have photos from the chosen year", () => {
    expect(ids(filterEvents(events, { year: 2026 }))).toEqual(["a", "b"]);
    expect(ids(filterEvents(events, { year: 2025 }))).toEqual(["a"]);
  });

  it("finds events by name, ignoring case and accents", () => {
    expect(ids(filterEvents(events, { q: "FETE" }))).toEqual(["c"]);
  });

  it("lists the years that have photos, newest first", () => {
    expect(listYears(events)).toEqual([2026, 2025, 2024]);
  });
});

describe("browsing one event's photos by year and grade", () => {
  it("shows only the chosen year, the chosen grade, or both", () => {
    expect(ids(filterPhotos(photos, { year: 2026 }))).toEqual(["p2", "p3", "p5"]);
    expect(ids(filterPhotos(photos, { grade: "maternelle" }))).toEqual(["p3", "p4"]);
    expect(ids(filterPhotos(photos, { year: 2025, grade: "maternelle" }))).toEqual(["p4"]);
    expect(filterPhotos(photos, { year: 2025, grade: "3" })).toEqual([]);
  });

  it("lists the years newest first and the grades that have photos in a year", () => {
    expect(photoYears(photos)).toEqual([2026, 2025]);
    expect([...gradesWithPhotos(photos, 2025)].sort()).toEqual(["cp", "maternelle"]);
  });

  it("groups photos by year, newest first, then by grade from Maternelle up", () => {
    expect(groupPhotos(photos).map((g) => [g.key, ids(g.photos)])).toEqual([
      ["2026-maternelle", ["p3"]],
      ["2026-3", ["p2", "p5"]],
      ["2025-maternelle", ["p4"]],
      ["2025-cp", ["p1"]],
    ]);
  });

  it("orders grades from Petite section up to the Bac", () => {
    expect(sortGrades(["2bac", "cp", "1ac", "gs", "6", "tc", "ps", "ms", "2"])).toEqual([
      "ps",
      "ms",
      "gs",
      "cp",
      "2",
      "6",
      "1ac",
      "tc",
      "2bac",
    ]);
  });

  it("writes an event's years as a span", () => {
    expect(yearSpan([2026, 2025, 2024])).toBe("2024–2026");
    expect(yearSpan([2026])).toBe("2026");
    expect(yearSpan([])).toBeNull();
  });

  it("accepts photo years from 2000 up to next year only", () => {
    expect(isPhotoYear(2026, 2026)).toBe(true);
    expect(isPhotoYear(2027, 2026)).toBe(true);
    expect(isPhotoYear(2028, 2026)).toBe(false);
    expect(isPhotoYear(1999, 2026)).toBe(false);
    expect(isPhotoYear(2025.5, 2026)).toBe(false);
  });
});

describe("avoiding the same event under two names", () => {
  it("offers existing events whose name matches what is typed, ignoring case, accents and spacing", () => {
    const list = [ev("a", "Fête de fin d'année"), ev("b", "Sports Day")];
    expect(ids(findSimilarEvents(list, "  fete de FIN "))).toEqual(["a"]);
    expect(ids(findSimilarEvents(list, "Sports day 2026"))).toEqual(["b"]);
  });

  it("offers nothing for a new name or fewer than three characters", () => {
    expect(findSimilarEvents(events, "Kermesse")).toEqual([]);
    expect(findSimilarEvents(events, "ma")).toEqual([]);
  });
});

describe("Cloudinary upload signature", () => {
  it("signs sorted parameters followed by the API secret with SHA-1", async () => {
    // Expected value computed independently: sha1("folder=school-catalogue/x&timestamp=1700000000" + "abcd")
    expect(await signParams({ timestamp: 1700000000, folder: "school-catalogue/x" }, "abcd")).toBe(
      "ef18d68bc9072d81010c97e199416ff8369e9e60",
    );
  });
});
