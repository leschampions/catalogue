export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };

export function cloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env["CLOUDINARY_CLOUD_NAME"];
  const apiKey = process.env["CLOUDINARY_API_KEY"];
  const apiSecret = process.env["CLOUDINARY_API_SECRET"];
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

export function requireCloudinary(): CloudinaryConfig {
  const cfg = cloudinaryConfig();
  if (!cfg) throw new Error("Cloudinary is not connected yet.");
  return cfg;
}

/** Folder that holds one event's photos. */
export const eventFolder = (eventId: string) => `school-catalogue/${eventId}`;

async function sha1Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Cloudinary request signature: sorted key=value pairs joined by &, then the API secret, SHA-1. */
export async function signParams(
  params: Record<string, string | number>,
  apiSecret: string,
): Promise<string> {
  const toSign = Object.keys(params)
    .sort()
    .map((k) => `${k}=${String(params[k])}`)
    .join("&");
  return sha1Hex(toSign + apiSecret);
}

export async function destroyImage(cfg: CloudinaryConfig, publicId: string): Promise<void> {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = await signParams({ public_id: publicId, timestamp }, cfg.apiSecret);
  const body = new URLSearchParams({
    public_id: publicId,
    timestamp: String(timestamp),
    api_key: cfg.apiKey,
    signature,
  });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/destroy`, {
    method: "POST",
    body,
  });
  if (!res.ok) {
    console.error("Cloudinary destroy failed", res.status);
    throw new Error("The image could not be removed from storage.");
  }
}

/** Removes every image in an event's folder (up to 1000 per call, repeated until none are left). */
export async function destroyFolder(cfg: CloudinaryConfig, folder: string): Promise<void> {
  const auth = `Basic ${btoa(`${cfg.apiKey}:${cfg.apiSecret}`)}`;
  for (let i = 0; i < 10; i++) {
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cfg.cloudName}/resources/image/upload?prefix=${encodeURIComponent(`${folder}/`)}`,
      { method: "DELETE", headers: { Authorization: auth } },
    );
    if (!res.ok) {
      console.error("Cloudinary folder delete failed", res.status);
      throw new Error("The event's images could not be removed from storage.");
    }
    const json = (await res.json()) as { partial?: boolean };
    if (json.partial !== true) return;
  }
}
