import "server-only";

function config() {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SECRET_KEY;
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "key-photos";
  if (!base || !key) throw new Error("Photo storage is not configured.");
  return { base, key, bucket };
}

export function getPhotoStorage() {
  const { base, key, bucket } = config();
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const objectUrl = (name: string) => `${base}/storage/v1/object/${encodeURIComponent(bucket)}/${name.split("/").map(encodeURIComponent).join("/")}`;
  return {
    async get(name: string) {
      const response = await fetch(objectUrl(name), { headers, cache: "no-store" });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("Unable to load photo.");
      return { body: response.body, httpMetadata: { contentType: response.headers.get("content-type") || "application/octet-stream" } };
    },
    async put(name: string, stream: ReadableStream<Uint8Array>, options: { httpMetadata: { contentType: string } }) {
      const body = await new Response(stream).arrayBuffer();
      const response = await fetch(objectUrl(name), {
        method: "POST", headers: { ...headers, "Content-Type": options.httpMetadata.contentType, "x-upsert": "false" }, body,
      });
      if (!response.ok) throw new Error("Unable to save photo.");
    },
    async delete(names: string[]) {
      const response = await fetch(`${base}/storage/v1/object/${encodeURIComponent(bucket)}`, {
        method: "DELETE", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: names }),
      });
      if (!response.ok) throw new Error("Unable to delete photo.");
    },
  };
}
