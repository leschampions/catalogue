import { useEffect, useRef, useState, type DragEvent, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ChevronRight, ImageIcon, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useStaff, type StaffState } from "@/hooks/use-staff";
import {
  filterEvents,
  findSimilarEvents,
  GRADE_STAGES,
  gradeLabel,
  groupPhotos,
  isGrade,
  isPhotoYear,
  MAX_UPLOAD_BYTES,
  MIN_YEAR,
  thumbUrl,
  yearSpan,
  type EventSummary,
  type GradeId,
} from "@/lib/catalogue";
import {
  createEvent,
  deleteEvent,
  deletePhoto,
  getUploadSignature,
  savePhotos,
} from "@/lib/catalogue.functions";
import { eventQueryOptions, eventsQueryOptions } from "@/lib/catalogue.queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/staff")({
  validateSearch: (search: Record<string, unknown>): { event?: string } => {
    const event = search["event"];
    return typeof event === "string" && /^[0-9a-f-]{36}$/i.test(event) ? { event } : {};
  },
  head: () => ({
    meta: [
      { title: "Staff — Groupe Scolaire Elazhari Les Champions — Photo Catalogue" },
      { name: "description", content: "Staff sign-in for adding events and uploading photos." },
      {
        property: "og:title",
        content: "Staff — Groupe Scolaire Elazhari Les Champions — Photo Catalogue",
      },
      {
        property: "og:description",
        content: "Staff sign-in for adding events and uploading photos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StaffPage,
});

type Staff = Extract<StaffState, { status: "staff" }>;
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

function StaffPage() {
  const staff = useStaff();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-2 border-b pb-8">
        <h1 className="text-3xl font-semibold tracking-tight">Staff</h1>
        <p className="max-w-xl text-sm text-muted-foreground">
          Add events, then open one to upload its photos. Only staff accounts can make changes.
        </p>
      </div>

      <div className="pt-8">
        {staff.status === "loading" ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : staff.status === "unconfigured" ? (
          <Notice
            title="Sign-in is not connected yet"
            body="Add the Supabase credentials to the project's secrets, then reload this page."
          />
        ) : staff.status === "signed-out" ? (
          <SignIn staff={staff} />
        ) : staff.status === "not-staff" ? (
          <div className="flex flex-col items-start gap-4">
            <Notice
              title="This account is not a staff account"
              body={`${staff.email} is signed in but has not been given the staff role.`}
            />
            <Button variant="outline" onClick={() => void staff.supabase.auth.signOut()}>
              Sign out
            </Button>
          </div>
        ) : (
          <Manage staff={staff} />
        )}
      </div>
    </div>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="max-w-md border border-dashed px-5 py-4">
      <p className="text-sm font-medium">{title}</p>
      <p className="pt-1 text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

function SignIn({ staff }: { staff: Extract<StaffState, { status: "signed-out" }> }) {
  const signIn = useMutation({
    mutationFn: async (v: { email: string; password: string }) => {
      const { error } = await staff.supabase.auth.signInWithPassword(v);
      if (error) throw new Error("The email or password is not correct.");
    },
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    signIn.mutate({
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    });
  };

  return (
    <form onSubmit={onSubmit} className="flex max-w-sm flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required maxLength={255} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
        />
      </div>
      {signIn.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {message(signIn.error)}
        </p>
      ) : null}
      <Button type="submit" disabled={signIn.isPending} className="self-start">
        {signIn.isPending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

const countLabel = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

function Manage({ staff }: { staff: Staff }) {
  const { event: selectedId } = Route.useSearch();

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-muted-foreground">Signed in as {staff.email}</p>
        <Button variant="outline" size="sm" onClick={() => void staff.supabase.auth.signOut()}>
          Sign out
        </Button>
      </div>

      {!staff.cloudinaryReady ? (
        <Notice
          title="Photo storage is not connected yet"
          body="Add the Cloudinary credentials to the project's secrets before uploading photos."
        />
      ) : null}

      {selectedId ? (
        <EventUpload key={selectedId} staff={staff} eventId={selectedId} />
      ) : (
        <EventList staff={staff} />
      )}
    </div>
  );
}

function EventList({ staff }: { staff: Staff }) {
  const navigate = Route.useNavigate();
  const events = useQuery(eventsQueryOptions);
  const [q, setQ] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  const list = events.data?.events ?? [];
  const visible = filterEvents(list, { q });
  const open = (id: string) => void navigate({ to: "/staff", search: { event: id } });

  return (
    <section aria-label="Events" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Events</h2>
        <p className="text-sm text-muted-foreground">
          Open an event to upload photos to it. Add a new one only if it is not in the list.
        </p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <label className="relative block max-w-sm">
          <span className="sr-only">Search events</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search events"
            className="pl-9 shadow-none"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <Dialog open={newOpen} onOpenChange={setNewOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus />
              New event
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>New event</DialogTitle>
              <DialogDescription>
                An event is added once and reused every year. You choose the year when you upload
                its photos.
              </DialogDescription>
            </DialogHeader>
            <NewEventForm
              staff={staff}
              events={list}
              onOpenExisting={open}
              onAdded={(id) => {
                setAddedId(id);
                setQ("");
                setNewOpen(false);
              }}
            />
          </DialogContent>
        </Dialog>
      </div>

      {events.isPending ? (
        <p className="text-sm text-muted-foreground">Loading events…</p>
      ) : events.isError || events.data.status !== "ok" ? (
        <Notice
          title="The events could not be loaded"
          body="Check that the catalogue tables have been created in Supabase, then reload this page."
        />
      ) : visible.length === 0 ? (
        <p className="border border-dashed px-6 py-16 text-center text-sm text-muted-foreground">
          {list.length === 0
            ? "No events yet. Add the first one with “New event”."
            : "No event with that name."}
        </p>
      ) : (
        <ul className="divide-y border">
          {visible.map((e) => {
            const span = yearSpan(e.years);
            return (
              <li key={e.id}>
                <Link
                  to="/staff"
                  search={{ event: e.id }}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-3 py-3 hover:bg-accent"
                >
                  <span className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden bg-muted text-muted-foreground">
                    {e.coverUrl ? (
                      <img
                        src={thumbUrl(e.coverUrl)}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="size-4" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">{e.title}</span>
                      {addedId === e.id ? (
                        <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="size-2 bg-brand-green" />
                          Just added
                        </span>
                      ) : null}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {e.photoCount === 0
                        ? "No photos yet"
                        : `${span ? `${span} · ` : ""}${countLabel(e.photoCount)}`}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-sm text-primary">
                    <span className="hidden sm:inline">Upload photos</span>
                    <ChevronRight className="size-4" />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function NewEventForm({
  staff,
  events,
  onAdded,
  onOpenExisting,
}: {
  staff: Staff;
  events: EventSummary[];
  onAdded: (id: string) => void;
  onOpenExisting: (id: string) => void;
}) {
  const queryClient = useQueryClient();
  const create = useServerFn(createEvent);
  const [title, setTitle] = useState("");
  const similar = findSimilarEvents(events, title).slice(0, 5);
  const mutation = useMutation({
    mutationFn: (v: { title: string; description: string }) =>
      create({ data: { token: staff.token, ...v } }),
    onSuccess: async (result, v) => {
      if (!result.ok) {
        toast.error("This event is already in the list.");
        onAdded(result.existingId);
        return;
      }
      // Show the new event in the list straight away, then confirm it with the database.
      queryClient.setQueryData(eventsQueryOptions.queryKey, (old) =>
        old && !old.events.some((e) => e.id === result.id)
          ? {
              ...old,
              events: [
                ...old.events,
                {
                  id: result.id,
                  title: v.title,
                  description: v.description === "" ? null : v.description,
                  photoCount: 0,
                  coverUrl: null,
                  years: [],
                },
              ].sort((a, b) => a.title.localeCompare(b.title)),
            }
          : old,
      );
      toast.success("Event added. Open it to upload photos.");
      onAdded(result.id);
      await queryClient.invalidateQueries({ queryKey: ["events"] });
    },
    onError: (e) => toast.error(message(e)),
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    mutation.mutate({
      title: title.trim(),
      description: String(form.get("description") ?? "").trim(),
    });
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="title">Event name</Label>
        <Input
          id="title"
          name="title"
          required
          maxLength={120}
          placeholder="Massira"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      {similar.length > 0 ? (
        <div className="border border-brand-orange px-3 py-2">
          <p className="text-sm font-medium">Already in the catalogue</p>
          <ul className="pt-1">
            {similar.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-1 text-sm">
                <span className="min-w-0 truncate">{e.title}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => onOpenExisting(e.id)}
                >
                  Open this
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description">Description (optional)</Label>
        <Textarea id="description" name="description" maxLength={500} rows={3} />
      </div>
      <Button type="submit" disabled={mutation.isPending} className="self-start">
        {mutation.isPending ? "Adding…" : "Add event"}
      </Button>
    </form>
  );
}

type Uploaded = { publicId: string; url: string; width: number | null; height: number | null };
type Staged = { id: number; file: File; preview: string };
const MAX_BATCH = 200;

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3">
      <span className="flex size-6 items-center justify-center bg-primary text-xs font-semibold text-primary-foreground">
        {n}
      </span>
      <h3 className="text-sm font-semibold leading-6">{title}</h3>
      <div className="col-start-2 min-w-0">{children}</div>
    </div>
  );
}

function EventUpload({ staff, eventId }: { staff: Staff; eventId: string }) {
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const detail = useQuery(eventQueryOptions(eventId));
  const sign = useServerFn(getUploadSignature);
  const save = useServerFn(savePhotos);
  const removePhoto = useServerFn(deletePhoto);
  const removeEvent = useServerFn(deleteEvent);

  const thisYear = new Date().getFullYear();
  const yearChoices = Array.from(
    { length: thisYear + 1 - MIN_YEAR + 1 },
    (_, i) => thisYear + 1 - i,
  );
  const [staged, setStaged] = useState<Staged[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [grade, setGrade] = useState<GradeId | "">("");
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const nextId = useRef(0);
  const stagedRef = useRef<Staged[]>([]);
  stagedRef.current = staged;

  // Free the preview images when leaving the page.
  useEffect(
    () => () => {
      for (const s of stagedRef.current) URL.revokeObjectURL(s.preview);
    },
    [],
  );

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["events"] });

  const addFiles = (list: FileList | null) => {
    const all = Array.from(list ?? []);
    const ok = all.filter((f) => f.type.startsWith("image/") && f.size <= MAX_UPLOAD_BYTES);
    if (ok.length < all.length) {
      toast.error(`${all.length - ok.length} skipped: only images up to 10 MB are accepted`);
    }
    const room = MAX_BATCH - staged.length;
    if (ok.length > room) toast.error(`Upload at most ${MAX_BATCH} photos at a time`);
    const added = ok.slice(0, Math.max(room, 0)).map((file) => ({
      id: nextId.current++,
      file,
      preview: URL.createObjectURL(file),
    }));
    if (added.length > 0) setStaged((s) => [...s, ...added]);
  };

  const unstage = (ids: Set<number>) =>
    setStaged((s) => {
      for (const item of s) if (ids.has(item.id)) URL.revokeObjectURL(item.preview);
      return s.filter((item) => !ids.has(item.id));
    });

  const upload = useMutation({
    mutationFn: async (v: { items: Staged[]; year: number; grade: GradeId }) => {
      const sig = await sign({ data: { token: staff.token, eventId } });
      const uploaded: Uploaded[] = [];
      const done = new Set<number>();
      setProgress({ done: 0, total: v.items.length });
      for (const item of v.items) {
        const body = new FormData();
        body.append("file", item.file);
        body.append("api_key", sig.apiKey);
        body.append("timestamp", String(sig.timestamp));
        body.append("folder", sig.folder);
        body.append("signature", sig.signature);
        try {
          const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
            method: "POST",
            body,
          });
          if (!res.ok) throw new Error("upload failed");
          const json = (await res.json()) as {
            public_id: string;
            secure_url: string;
            width?: number;
            height?: number;
          };
          uploaded.push({
            publicId: json.public_id,
            url: json.secure_url,
            width: json.width ?? null,
            height: json.height ?? null,
          });
          done.add(item.id);
        } catch {
          // Left in the selection so it can be tried again.
        }
        setProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
      }
      if (uploaded.length > 0) {
        await save({
          data: { token: staff.token, eventId, year: v.year, grade: v.grade, photos: uploaded },
        });
      }
      return { done, failed: v.items.length - uploaded.length };
    },
    onSuccess: async ({ done, failed }, v) => {
      unstage(done);
      await refresh();
      if (done.size > 0) {
        toast.success(`${countLabel(done.size)} added to ${gradeLabel(v.grade)}, ${v.year}`);
      }
      if (failed > 0) {
        toast.error(`${countLabel(failed)} failed to upload. They are still selected: try again.`);
      }
    },
    onError: (e) => toast.error(message(e)),
    onSettled: () => setProgress(null),
  });

  const photoDelete = useMutation({
    mutationFn: (photoId: string) => removePhoto({ data: { token: staff.token, photoId } }),
    onSuccess: async () => {
      await refresh();
      toast.success("Photo removed");
    },
    onError: (e) => toast.error(message(e)),
  });

  const eventDelete = useMutation({
    mutationFn: () => removeEvent({ data: { token: staff.token, eventId } }),
    onSuccess: async () => {
      toast.success("Event deleted");
      await navigate({ to: "/staff", search: {} });
      await refresh();
    },
    onError: (e) => toast.error(message(e)),
  });

  const back = (
    <Link
      to="/staff"
      search={{}}
      className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      All events
    </Link>
  );

  if (detail.isPending) {
    return (
      <div className="flex flex-col gap-6">
        {back}
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }
  if (!detail.data) {
    return (
      <div className="flex flex-col gap-6">
        {back}
        <p className="text-sm text-muted-foreground">This event was not found.</p>
      </div>
    );
  }
  const { event, photos } = detail.data;
  const busy = upload.isPending;
  const locked = busy || !staff.cloudinaryReady;
  const canUpload =
    !locked && staged.length > 0 && year !== null && isPhotoYear(year, thisYear) && grade !== "";
  const missing =
    staged.length === 0
      ? "Select the photos first."
      : year === null
        ? "Choose the year."
        : grade === ""
          ? "Choose the grade."
          : null;

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!locked) addFiles(e.dataTransfer.files);
  };

  return (
    <div className="flex flex-col gap-8">
      {back}

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b pb-6">
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-semibold tracking-tight">{event.title}</h2>
          <p className="pt-1 text-sm text-muted-foreground">
            {photos.length === 0 ? "No photos yet" : `${countLabel(photos.length)} in this event`}
          </p>
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" size="sm" disabled={eventDelete.isPending}>
              <Trash2 />
              Delete event
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete “{event.title}”?</AlertDialogTitle>
              <AlertDialogDescription>
                This removes the event and all {photos.length} of its photos. It cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => eventDelete.mutate()}>
                Delete event
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <section aria-label="Upload photos" className="flex flex-col gap-8">
        <h2 className="text-lg font-semibold">Upload photos</h2>

        <Step n={1} title="Select the photos">
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 border border-dashed px-6 py-10 text-center hover:bg-accent",
              dragging && "border-primary bg-accent",
              locked && "pointer-events-none opacity-60",
            )}
          >
            <Upload className="size-5 text-primary" />
            <span className="text-sm font-medium">
              {staged.length === 0
                ? "Click to select photos, or drop them here"
                : "Add more photos"}
            </span>
            <span className="text-xs text-muted-foreground">
              Select as many as you like at once · images up to 10 MB each
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              aria-label="Select photos"
              className="sr-only"
              disabled={locked}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>

          {staged.length > 0 ? (
            <div className="pt-4">
              <div className="flex items-center justify-between gap-3 pb-2 text-sm">
                <p className="font-medium">{countLabel(staged.length)} selected</p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => unstage(new Set(staged.map((s) => s.id)))}
                >
                  Clear all
                </Button>
              </div>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
                {staged.map((s) => (
                  <li key={s.id} className="relative aspect-square bg-muted">
                    <img
                      src={s.preview}
                      alt={s.file.name}
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-xs"
                      aria-label={`Remove ${s.file.name} from the selection`}
                      className="absolute right-1 top-1"
                      disabled={busy}
                      onClick={() => unstage(new Set([s.id]))}
                    >
                      <X />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Step>

        <Step n={2} title="Choose the year">
          <Select
            value={year === null ? "" : String(year)}
            onValueChange={(v) => setYear(Number(v))}
            disabled={busy}
          >
            <SelectTrigger aria-label="Year" className="w-56">
              <SelectValue placeholder="Choose a year" />
            </SelectTrigger>
            <SelectContent>
              {yearChoices.map((y) => (
                <SelectItem key={y} value={String(y)}>
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Step>

        <Step n={3} title="Choose the grade">
          <Select
            value={grade}
            onValueChange={(v) => setGrade(isGrade(v) ? v : "")}
            disabled={busy}
          >
            <SelectTrigger aria-label="Grade" className="w-56">
              <SelectValue placeholder="Choose a grade" />
            </SelectTrigger>
            <SelectContent>
              {GRADE_STAGES.map((stage) => (
                <SelectGroup key={stage.label}>
                  <SelectLabel>{stage.label}</SelectLabel>
                  {stage.grades.map((g) => (
                    <SelectItem key={g} value={g}>
                      {gradeLabel(g)}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </Step>

        <div className="flex flex-col gap-3 border-t pt-6">
          {progress ? (
            <div className="flex max-w-md flex-col gap-2">
              <p className="text-sm">
                Uploading {Math.min(progress.done + 1, progress.total)} of {progress.total}…
              </p>
              <Progress value={(progress.done / progress.total) * 100} className="h-1.5" />
            </div>
          ) : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={!canUpload}
              onClick={() => {
                if (year !== null && grade !== "") upload.mutate({ items: staged, year, grade });
              }}
            >
              <Upload />
              {busy
                ? "Uploading…"
                : staged.length > 0
                  ? `Upload ${countLabel(staged.length)}`
                  : "Upload photos"}
            </Button>
            {!busy && missing ? <p className="text-sm text-muted-foreground">{missing}</p> : null}
            {!busy && !missing && year !== null && grade !== "" ? (
              <p className="text-sm text-muted-foreground">
                They will be added to {gradeLabel(grade)}, {year}.
              </p>
            ) : null}
          </div>
        </div>
      </section>

      <section aria-label="Photos in this event" className="flex flex-col gap-6 border-t pt-8">
        <h2 className="text-lg font-semibold">Photos in this event</h2>
        {photos.length === 0 ? (
          <p className="text-sm text-muted-foreground">No photos in this event yet.</p>
        ) : (
          groupPhotos(photos).map((group) => (
            <div key={group.key}>
              <h3 className="border-b pb-2 text-sm font-semibold">
                {group.year} · {gradeLabel(group.grade)}{" "}
                <span className="font-normal text-muted-foreground">
                  {countLabel(group.photos.length)}
                </span>
              </h3>
              <ul className="grid grid-cols-2 gap-2 pt-3 sm:grid-cols-4 lg:grid-cols-6">
                {group.photos.map((photo, i) => {
                  const name = `${gradeLabel(group.grade)} ${group.year}, photo ${i + 1}`;
                  return (
                    <li key={photo.id} className="relative aspect-[4/3] bg-muted">
                      <img
                        src={thumbUrl(photo.url)}
                        alt={`${event.title}, ${name}`}
                        loading="lazy"
                        className="size-full object-cover"
                      />
                      <Button
                        variant="outline"
                        size="icon-sm"
                        aria-label={`Remove ${name}`}
                        className="absolute right-1.5 top-1.5"
                        disabled={photoDelete.isPending}
                        onClick={() => photoDelete.mutate(photo.id)}
                      >
                        <Trash2 />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
