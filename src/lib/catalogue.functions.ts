import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { GRADE_IDS, MIN_YEAR, normalizeTitle, type EventSummary, type Photo } from "./catalogue";
import {
  cloudinaryConfig,
  destroyFolder,
  destroyImage,
  eventFolder,
  requireCloudinary,
  signParams,
} from "./cloudinary.server";
import { checkStaff, getSupabase, requireStaff, supabaseConfig } from "./supabase.server";

type SummaryRow = {
  id: string;
  title: string;
  description: string | null;
  photo_count: number | null;
  cover_url: string | null;
  years: number[] | null;
};
type PhotoRow = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  year: number;
  grade: string;
};

const toSummary = (r: SummaryRow): EventSummary => ({
  id: r.id,
  title: r.title,
  description: r.description,
  photoCount: r.photo_count ?? 0,
  coverUrl: r.cover_url,
  years: r.years ?? [],
});

const SUMMARY_COLUMNS = "id,title,description,photo_count,cover_url,years";

export type EventList = {
  status: "ok" | "unconfigured" | "error";
  events: EventSummary[];
};

export const listEvents = createServerFn({ method: "GET" }).handler(
  async (): Promise<EventList> => {
    const supabase = getSupabase();
    if (!supabase) return { status: "unconfigured", events: [] };
    const { data, error } = await supabase
      .from("event_summaries")
      .select(SUMMARY_COLUMNS)
      .order("title", { ascending: true });
    if (error) {
      console.error("listEvents failed", error.message);
      return { status: "error", events: [] };
    }
    return { status: "ok", events: (data as SummaryRow[]).map(toSummary) };
  },
);

export type EventDetail = { event: EventSummary; photos: Photo[] } | null;

export const getEvent = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }): Promise<EventDetail> => {
    const supabase = getSupabase();
    if (!supabase) return null;
    const { data: row, error } = await supabase
      .from("event_summaries")
      .select(SUMMARY_COLUMNS)
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error("The event could not be loaded.");
    if (!row) return null;
    const { data: photos, error: photosError } = await supabase
      .from("photos")
      .select("id,url,width,height,year,grade")
      .eq("event_id", data.id)
      .order("year", { ascending: false })
      .order("created_at", { ascending: true });
    if (photosError) throw new Error("The photos could not be loaded.");
    return { event: toSummary(row as SummaryRow), photos: photos as PhotoRow[] };
  });

/** What the browser needs to sign staff in. Both values are safe to show publicly. */
export const getPublicConfig = createServerFn({ method: "GET" }).handler(async () => {
  const cfg = supabaseConfig();
  return {
    supabase: cfg ? { url: cfg.url, publishableKey: cfg.key } : null,
    cloudinaryReady: cloudinaryConfig() !== null,
  };
});

const tokenSchema = z.string().min(20).max(8000);

export const getStaffStatus = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: tokenSchema }).parse(d))
  .handler(async ({ data }) => {
    const check = await checkStaff(data.token);
    return { isStaff: check.ok };
  });

export const createEvent = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token: tokenSchema,
        title: z.string().trim().min(1).max(120),
        description: z.string().trim().max(500),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabase } = await requireStaff(data.token);
    // An event exists once, whatever the year: same name ignoring case, accents and spacing.
    const { data: all, error: lookupError } = await supabase.from("events").select("id,title");
    if (lookupError) {
      console.error("createEvent lookup failed", lookupError.message);
      throw new Error("The event could not be saved.");
    }
    const wanted = normalizeTitle(data.title);
    const existing = (all as { id: string; title: string }[]).find(
      (e) => normalizeTitle(e.title) === wanted,
    );
    if (existing) return { ok: false as const, existingId: existing.id };
    const { data: row, error } = await supabase
      .from("events")
      .insert({
        title: data.title,
        description: data.description === "" ? null : data.description,
      })
      .select("id")
      .single();
    if (error) {
      console.error("createEvent failed", error.message);
      throw new Error("The event could not be saved.");
    }
    return { ok: true as const, id: (row as { id: string }).id };
  });

export const getUploadSignature = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: tokenSchema, eventId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    await requireStaff(data.token);
    const cfg = requireCloudinary();
    const folder = eventFolder(data.eventId);
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = await signParams({ folder, timestamp }, cfg.apiSecret);
    return { cloudName: cfg.cloudName, apiKey: cfg.apiKey, folder, timestamp, signature };
  });

export const savePhotos = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        token: tokenSchema,
        eventId: z.string().uuid(),
        year: z.number().int().min(MIN_YEAR).max(2200),
        grade: z.enum(GRADE_IDS),
        photos: z
          .array(
            z.object({
              publicId: z.string().min(1).max(300),
              url: z.string().url().max(600),
              width: z.number().int().positive().nullable(),
              height: z.number().int().positive().nullable(),
            }),
          )
          .min(1)
          .max(200),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabase } = await requireStaff(data.token);
    const cfg = requireCloudinary();
    const folder = `${eventFolder(data.eventId)}/`;
    const urlPrefix = `https://res.cloudinary.com/${cfg.cloudName}/image/upload/`;
    // Only accept images that were uploaded to this school's storage, in this event's folder.
    for (const p of data.photos) {
      if (!p.publicId.startsWith(folder) || !p.url.startsWith(urlPrefix)) {
        throw new Error("One of the photos did not come from this event's upload.");
      }
    }
    const { error } = await supabase.from("photos").insert(
      data.photos.map((p) => ({
        event_id: data.eventId,
        public_id: p.publicId,
        url: p.url,
        year: data.year,
        grade: data.grade,
        width: p.width,
        height: p.height,
      })),
    );
    if (error) {
      console.error("savePhotos failed", error.message);
      throw new Error("The photos were uploaded but could not be saved to the catalogue.");
    }
    return { saved: data.photos.length };
  });

export const deletePhoto = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: tokenSchema, photoId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabase } = await requireStaff(data.token);
    const cfg = requireCloudinary();
    const { data: row, error } = await supabase
      .from("photos")
      .select("public_id")
      .eq("id", data.photoId)
      .maybeSingle();
    if (error) throw new Error("The photo could not be found.");
    if (!row) return { deleted: false };
    await destroyImage(cfg, (row as { public_id: string }).public_id);
    const { error: deleteError } = await supabase.from("photos").delete().eq("id", data.photoId);
    if (deleteError) throw new Error("The photo could not be removed from the catalogue.");
    return { deleted: true };
  });

export const deleteEvent = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ token: tokenSchema, eventId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabase } = await requireStaff(data.token);
    const cfg = requireCloudinary();
    await destroyFolder(cfg, eventFolder(data.eventId));
    const { error } = await supabase.from("events").delete().eq("id", data.eventId);
    if (error) throw new Error("The event could not be deleted.");
    return { deleted: true };
  });
