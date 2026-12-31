import { useCallback, useEffect, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  buildPhotoSearch,
  filterPhotos,
  gradeLabel,
  gradesWithPhotos,
  groupPhotos,
  largeUrl,
  photoYears,
  sortGrades,
  thumbUrl,
  type PhotoFilter,
} from "@/lib/catalogue";
import { cn } from "@/lib/utils";
import { eventQueryOptions } from "@/lib/catalogue.queries";

const isUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const filterLink =
  "border-b-2 border-transparent px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground";
const filterLinkActive = "border-primary font-medium text-foreground";

export const Route = createFileRoute("/events/$eventId")({
  validateSearch: (search: Record<string, unknown>): PhotoFilter => {
    const year = Number(search["year"]);
    const grade = search["grade"];
    return buildPhotoSearch({
      year: Number.isInteger(year) && year > 1900 && year < 3000 ? year : undefined,
      grade: typeof grade === "string" && /^[a-z0-9]{1,12}$/.test(grade) ? grade : undefined,
    });
  },
  loader: async ({ context, params }) => {
    if (!isUuid(params.eventId)) throw notFound();
    const detail = await context.queryClient.ensureQueryData(eventQueryOptions(params.eventId));
    if (!detail) throw notFound();
    return { title: detail.event.title, cover: detail.event.coverUrl };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "Event — Groupe Scolaire Elazhari Les Champions — Photo Catalogue" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const description = `Photos from ${loaderData.title}.`;
    return {
      meta: [
        { title: `${loaderData.title} — Groupe Scolaire Elazhari Les Champions — Photo Catalogue` },
        { name: "description", content: description },
        { property: "og:title", content: loaderData.title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData.cover
          ? [
              { property: "og:image", content: largeUrl(loaderData.cover) },
              { name: "twitter:image", content: largeUrl(loaderData.cover) },
            ]
          : []),
      ],
    };
  },
  component: EventPage,
  errorComponent: () => <Message title="This event could not be loaded" />,
  notFoundComponent: () => <Message title="This event does not exist" />,
});

function Message({ title }: { title: string }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
      <p className="text-sm font-medium">{title}</p>
      <Link to="/" className="mt-2 inline-block text-sm text-primary hover:underline">
        Back to all events
      </Link>
    </div>
  );
}

function EventPage() {
  const { eventId } = Route.useParams();
  const search = Route.useSearch();
  const { data } = useSuspenseQuery(eventQueryOptions(eventId));
  const [open, setOpen] = useState<number | null>(null);

  const all = data?.photos ?? [];
  const groups = groupPhotos(filterPhotos(all, search));
  const photos = groups.flatMap((g) => g.photos);
  const count = photos.length;
  const step = useCallback(
    (by: number) => setOpen((i) => (i === null || count === 0 ? i : (i + by + count) % count)),
    [count],
  );

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  if (!data) return <Message title="This event does not exist" />;
  const { event } = data;
  const current = open === null ? undefined : photos[open];
  const years = photoYears(all);
  const activeGrades = gradesWithPhotos(all, search.year);
  const eventGrades = sortGrades([
    ...gradesWithPhotos(all),
    ...(search.grade === undefined ? [] : [search.grade]),
  ]);
  const hasFilter = search.year !== undefined || search.grade !== undefined;
  const label = (p: { year: number; grade: string }) => `${gradeLabel(p.grade)}, ${p.year}`;
  let offset = 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        All events
      </Link>

      <div className="flex flex-col gap-2 pb-6 pt-6">
        <h1 className="text-3xl font-semibold tracking-tight">{event.title}</h1>
        {event.description ? (
          <p className="max-w-2xl text-sm text-muted-foreground">{event.description}</p>
        ) : null}
        <p className="text-sm text-muted-foreground">
          {count} {count === 1 ? "photo" : "photos"}
          {hasFilter ? ` of ${all.length}` : ""}
        </p>
      </div>

      {all.length > 0 ? (
        <div className="flex flex-col gap-3 border-y py-4">
          <nav aria-label="Year" className="flex flex-wrap items-center gap-x-1 gap-y-1">
            <span className="w-16 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Year
            </span>
            <Link
              to="/events/$eventId"
              params={{ eventId }}
              search={buildPhotoSearch({ grade: search.grade })}
              className={cn(filterLink, search.year === undefined && filterLinkActive)}
            >
              All
            </Link>
            {years.map((y) => (
              <Link
                key={y}
                to="/events/$eventId"
                params={{ eventId }}
                search={buildPhotoSearch({ year: y, grade: search.grade })}
                className={cn(filterLink, search.year === y && filterLinkActive)}
              >
                {y}
              </Link>
            ))}
          </nav>
          <nav aria-label="Grade" className="flex flex-wrap items-center gap-x-1 gap-y-1">
            <span className="w-16 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Grade
            </span>
            <Link
              to="/events/$eventId"
              params={{ eventId }}
              search={buildPhotoSearch({ year: search.year })}
              className={cn(filterLink, search.grade === undefined && filterLinkActive)}
            >
              All
            </Link>
            {eventGrades.map((g) =>
              activeGrades.has(g) || search.grade === g ? (
                <Link
                  key={g}
                  to="/events/$eventId"
                  params={{ eventId }}
                  search={buildPhotoSearch({ year: search.year, grade: g })}
                  className={cn(filterLink, search.grade === g && filterLinkActive)}
                >
                  {gradeLabel(g)}
                </Link>
              ) : (
                <span key={g} className={cn(filterLink, "opacity-40 hover:text-muted-foreground")}>
                  {gradeLabel(g)}
                </span>
              ),
            )}
          </nav>
        </div>
      ) : null}

      {count === 0 ? (
        <p className="py-16 text-center text-sm text-muted-foreground">
          {all.length === 0
            ? "No photos have been added to this event yet."
            : "No photos for this year and grade."}
        </p>
      ) : (
        <div className="flex flex-col gap-10 pt-8">
          {groups.map((group) => {
            const start = offset;
            offset += group.photos.length;
            return (
              <section key={group.key}>
                <h2 className="flex items-center gap-3 border-b pb-3 text-sm font-semibold">
                  <span className="size-2.5 shrink-0 bg-primary" />
                  {group.year} · {gradeLabel(group.grade)}
                  <span className="font-normal text-muted-foreground">
                    {group.photos.length} {group.photos.length === 1 ? "photo" : "photos"}
                  </span>
                </h2>
                <ul className="grid grid-cols-2 gap-2 pt-4 sm:grid-cols-3 lg:grid-cols-4">
                  {group.photos.map((photo, j) => {
                    const i = start + j;
                    return (
                      <li key={photo.id}>
                        <button
                          type="button"
                          onClick={() => setOpen(i)}
                          aria-label={`Open photo ${i + 1} of ${count}`}
                          className="block aspect-[4/3] w-full cursor-zoom-in overflow-hidden bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <img
                            src={thumbUrl(photo.url)}
                            alt={`${event.title}, ${label(photo)}, photo ${j + 1}`}
                            width={640}
                            height={480}
                            loading={i < 4 ? "eager" : "lazy"}
                            className="size-full object-cover transition-opacity hover:opacity-90"
                          />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <Dialog open={current !== undefined} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-5xl gap-3 border p-3 sm:p-4">
          <DialogTitle className="pr-8 text-sm font-medium">
            {event.title}
            {current ? (
              <span className="font-normal text-muted-foreground"> · {label(current)}</span>
            ) : null}
          </DialogTitle>
          <DialogDescription className="sr-only">
            Photo {(open ?? 0) + 1} of {count}
          </DialogDescription>
          {current ? (
            <img
              src={largeUrl(current.url)}
              alt={`${event.title}, ${label(current)}`}
              className="max-h-[75vh] w-full bg-muted object-contain"
            />
          ) : null}
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              onClick={() => step(-1)}
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="size-4" />
              Previous
            </button>
            <span className="text-muted-foreground" aria-hidden="true">
              {(open ?? 0) + 1} / {count}
            </span>
            <button
              type="button"
              onClick={() => step(1)}
              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            >
              Next
              <ChevronRight className="size-4" />
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
