import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ImageIcon, Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import {
  buildSearch,
  filterEvents,
  listYears,
  thumbUrl,
  yearSpan,
  type CatalogueFilter,
  type EventSummary,
} from "@/lib/catalogue";
import { eventsQueryOptions } from "@/lib/catalogue.queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): CatalogueFilter => {
    const year = Number(search["year"]);
    const q = search["q"];
    return buildSearch({
      year: Number.isInteger(year) && year > 1900 && year < 3000 ? year : undefined,
      q: typeof q === "string" ? q.slice(0, 80) : undefined,
    });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(eventsQueryOptions),
  head: () => ({
    meta: [
      { title: "Groupe Scolaire Elazhari Les Champions — Photo Catalogue" },
      {
        name: "description",
        content:
          "Look through photos from Groupe Scolaire Elazhari Les Champions, organised by event, year and grade.",
      },
      { property: "og:title", content: "Groupe Scolaire Elazhari Les Champions — Photo Catalogue" },
      {
        property: "og:description",
        content:
          "Look through photos from Groupe Scolaire Elazhari Les Champions, organised by event, year and grade.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CataloguePage,
  errorComponent: () => (
    <p className="mx-auto max-w-6xl px-4 py-16 text-sm text-muted-foreground sm:px-6">
      The catalogue could not be loaded. Please refresh the page.
    </p>
  ),
  notFoundComponent: () => (
    <p className="mx-auto max-w-6xl px-4 py-16 text-sm text-muted-foreground sm:px-6">
      Nothing here.
    </p>
  ),
});

const filterLink =
  "block border-l-2 border-transparent px-3 py-1 text-sm text-muted-foreground hover:text-foreground";
const filterLinkActive = "border-primary font-medium text-foreground";

function CataloguePage() {
  const { data } = useSuspenseQuery(eventsQueryOptions);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const years = listYears(data.events);
  const visible = filterEvents(data.events, search);
  const hasFilter = search.year !== undefined || !!search.q;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-2 border-b pb-8">
        <h1 className="text-3xl font-semibold tracking-tight">School photos</h1>
        <p className="max-w-xl text-sm text-muted-foreground">
          Pick an event to see its photos, year by year and grade by grade.
        </p>
      </div>

      <div className="grid gap-10 pt-8 md:grid-cols-[11rem_minmax(0,1fr)]">
        <aside className="flex flex-col gap-8">
          <label className="relative block">
            <span className="sr-only">Search events</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search events"
              className="pl-9 shadow-none"
              value={search.q ?? ""}
              onChange={(e) =>
                void navigate({
                  to: ".",
                  search: buildSearch({ ...search, q: e.target.value }),
                  replace: true,
                })
              }
            />
          </label>

          <nav aria-label="Year">
            <h2 className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Year
            </h2>
            <ul className="flex flex-wrap md:block">
              <li>
                <Link
                  to="/"
                  search={buildSearch({ ...search, year: undefined })}
                  className={cn(filterLink, search.year === undefined && filterLinkActive)}
                >
                  All years
                </Link>
              </li>
              {years.map((y) => (
                <li key={y}>
                  <Link
                    to="/"
                    search={buildSearch({ ...search, year: y })}
                    className={cn(filterLink, search.year === y && filterLinkActive)}
                  >
                    {y}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        <section aria-label="Events" className="min-w-0">
          {data.status === "unconfigured" ? (
            <EmptyState
              title="The catalogue is not connected yet"
              body="Add the Supabase and Cloudinary credentials to the project's secrets and the events will appear here."
            />
          ) : data.status === "error" ? (
            <EmptyState
              title="The events could not be loaded"
              body="Check that the catalogue tables have been created in Supabase, then refresh."
            />
          ) : visible.length === 0 ? (
            <EmptyState
              title={hasFilter ? "No events match" : "No events yet"}
              body={
                hasFilter
                  ? "Try another year, or clear the search."
                  : "Photos will appear here once staff add the first event."
              }
            />
          ) : (
            <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((event, i) => (
                <li key={event.id}>
                  <EventCard event={event} eager={i < 3} year={search.year} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function EventCard({
  event,
  eager,
  year,
}: {
  event: EventSummary;
  eager: boolean;
  year: number | undefined;
}) {
  const span = yearSpan(event.years);
  return (
    <Link
      to="/events/$eventId"
      params={{ eventId: event.id }}
      search={year === undefined ? {} : { year }}
      className="group block"
    >
      <div className="aspect-[4/3] overflow-hidden border bg-muted">
        {event.coverUrl ? (
          <img
            src={thumbUrl(event.coverUrl)}
            alt={event.title}
            width={640}
            height={480}
            loading={eager ? "eager" : "lazy"}
            {...(eager ? { fetchPriority: "high" as const } : {})}
            className="size-full object-cover transition-opacity group-hover:opacity-90"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <ImageIcon className="size-6" />
          </div>
        )}
      </div>
      <h3 className="pt-3 text-sm font-medium group-hover:text-primary">{event.title}</h3>
      <p className="pt-0.5 text-xs text-muted-foreground">
        {span ? `${span} · ` : ""}
        {event.photoCount} {event.photoCount === 1 ? "photo" : "photos"}
      </p>
    </Link>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="border border-dashed px-6 py-16 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="mx-auto max-w-sm pt-1 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}
