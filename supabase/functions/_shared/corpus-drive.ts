import { HttpError, serviceClient } from "./corpus-auth.ts";

const GATEWAY = "https://connector-gateway.lovable.dev/google_drive";
const FOLDER_MIME = "application/vnd.google-apps.folder";
export const ROOT_FOLDER_NAME = "ExamBriefs Corpus";

function headers() {
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const connectionKey = Deno.env.get("GOOGLE_DRIVE_API_KEY");
  if (!lovableKey || !connectionKey) {
    throw new HttpError(503, "Google Drive is not connected for this project");
  }
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": connectionKey,
  };
}

async function driveFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${GATEWAY}${path}`, {
    ...init,
    headers: { ...headers(), ...(init.headers as Record<string, string> | undefined) },
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Drive request failed [${res.status}] ${path}: ${body}`);
    throw new HttpError(res.status, `Google Drive error (${res.status}): ${body.slice(0, 500)}`);
  }
  return res;
}

/** Folder/file names in Drive must not break the query language or nest unexpectedly. */
export function safeName(raw: string, fallback: string): string {
  const cleaned = (raw || "")
    .replace(/[\\/]+/g, "-")
    .replace(/['"]/g, "")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

async function findChildFolder(name: string, parentId: string | null): Promise<string | null> {
  const q = [
    `name = '${name.replace(/'/g, "\\'")}'`,
    `mimeType = '${FOLDER_MIME}'`,
    "trashed = false",
    parentId ? `'${parentId}' in parents` : "'root' in parents",
  ].join(" and ");
  const res = await driveFetch(
    `/drive/v3/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent("files(id,name)")}&pageSize=1`,
  );
  const json = await res.json();
  return json?.files?.[0]?.id ?? null;
}

async function createFolder(name: string, parentId: string | null): Promise<string> {
  const res = await driveFetch("/drive/v3/files?fields=id", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      mimeType: FOLDER_MIME,
      ...(parentId ? { parents: [parentId] } : {}),
    }),
  });
  const json = await res.json();
  if (!json?.id) throw new HttpError(502, "Drive did not return a folder id");
  return json.id as string;
}

/**
 * Resolves (and creates when missing) the Exam / Subject / Chapter chain under the corpus root.
 * Folder ids are cached in corpus_drive_folders so repeat uploads skip the Drive round-trips.
 */
export async function ensureFolderPath(segments: string[]): Promise<{ folderId: string; path: string }> {
  const db = serviceClient();
  const parts = [ROOT_FOLDER_NAME, ...segments.filter(Boolean)];

  let parentId: string | null = null;
  let path = "";

  for (const name of parts) {
    path = path ? `${path}/${name}` : name;

    const { data: cached } = await db
      .from("corpus_drive_folders")
      .select("drive_folder_id")
      .eq("path", path)
      .maybeSingle();

    if (cached?.drive_folder_id) {
      parentId = cached.drive_folder_id as string;
      continue;
    }

    const found = (await findChildFolder(name, parentId)) ?? (await createFolder(name, parentId));

    await db
      .from("corpus_drive_folders")
      .upsert(
        { path, name, drive_folder_id: found, parent_drive_id: parentId },
        { onConflict: "path" },
      );

    parentId = found;
  }

  return { folderId: parentId as string, path };
}

export async function uploadToDrive(opts: {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  folderId: string;
}): Promise<{ id: string; webViewLink: string; name: string }> {
  const boundary = `corpus${crypto.randomUUID().replace(/-/g, "")}`;
  const metadata = JSON.stringify({ name: opts.fileName, parents: [opts.folderId] });
  const encoder = new TextEncoder();

  const head = encoder.encode(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: ${opts.mimeType}\r\n\r\n`,
  );
  const tail = encoder.encode(`\r\n--${boundary}--\r\n`);

  const body = new Uint8Array(head.length + opts.bytes.length + tail.length);
  body.set(head);
  body.set(opts.bytes, head.length);
  body.set(tail, head.length + opts.bytes.length);

  const res = await driveFetch(
    "/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
    {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    },
  );
  const json = await res.json();
  if (!json?.id) throw new HttpError(502, "Drive did not return a file id");
  return { id: json.id, webViewLink: json.webViewLink ?? "", name: json.name ?? opts.fileName };
}

export async function downloadFromDrive(fileId: string): Promise<Uint8Array> {
  const res = await driveFetch(`/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
  return new Uint8Array(await res.arrayBuffer());
}
