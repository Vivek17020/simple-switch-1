import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { HttpError, requireAdmin, serviceClient } from "../_shared/corpus-auth.ts";
import {
  downloadFromDrive,
  ensureFolderPath,
  safeName,
  uploadToDrive,
} from "../_shared/corpus-drive.ts";
import { docxToPages } from "../_shared/corpus-docx.ts";

/** Registers an admin corpus PDF. Admin-only, hash-deduped, server-owned fields. */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { userId } = await requireAdmin(req);
    const contentType = req.headers.get("content-type") || "";

    // Google Drive bridge: multipart upload into Exam/Subject/Chapter folders.
    if (contentType.includes("multipart/form-data")) {
      return await handleDriveUpload(req);
    }

    const body = await req.json().catch(() => ({}));

    // Google Drive bridge: fetch stored bytes back for a retry.
    if (body?.action === "fetch") {
      if (typeof body.drive_file_id !== "string" || !body.drive_file_id) {
        throw new HttpError(400, "Missing drive_file_id");
      }
      const bytes = await downloadFromDrive(body.drive_file_id);
      return json({ base64: toBase64(bytes), size: bytes.length });
    }

    const required = ["file_name", "document_hash"] as const;
    for (const key of required) {
      if (typeof body?.[key] !== "string" || !body[key].trim()) {
        throw new HttpError(400, `Missing ${key}`);
      }
    }
    if (!body.storage_path && !body.drive_file_id) {
      throw new HttpError(400, "Missing drive_file_id");
    }

    const db = serviceClient();

    const { data: existing } = await db
      .from("user_pdf_documents")
      .select("id, title, file_name, status, processing_stage, drive_web_link")
      .eq("ownership_type", "admin_corpus")
      .eq("document_hash", body.document_hash)
      .maybeSingle();

    if (existing) {
      return json({ duplicate: true, document: existing });
    }

    const { data, error } = await db
      .from("user_pdf_documents")
      .insert({
        // Server-derived, never trusted from the client.
        user_id: userId,
        uploaded_by_admin: userId,
        ownership_type: "admin_corpus",
        tenant_id: null,
        status: "uploaded",
        processing_stage: "registering",
        // Client-supplied metadata.
        file_name: body.file_name,
        storage_path: body.storage_path || null,
        drive_file_id: body.drive_file_id || null,
        drive_web_link: body.drive_web_link || null,
        drive_folder_path: body.drive_folder_path || null,
        ingestion_mode: body.ingestion_mode || null,
        file_size: Number.isFinite(body.file_size) ? body.file_size : null,
        document_hash: body.document_hash,
        title: body.title || body.file_name,
        subject: body.subject || null,
        exam_category_id: body.exam_category_id || null,
        chapter_id: body.chapter_id || null,
        description: body.description || null,
        document_type: body.document_type || null,
        source_label: body.source_label || null,
        academic_year: body.academic_year || null,
        language: body.language || "en",
        page_count: Number.isFinite(body.page_count) ? body.page_count : null,
      })
      .select("id, title, file_name, status, processing_stage, drive_web_link")
      .single();

    if (error) throw new HttpError(500, error.message);

    return json({ duplicate: false, document: data });
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Registration failed";
    if (status >= 500) console.error("corpus-register", message);
    return json({ error: message }, status);
  }
});

async function handleDriveUpload(req: Request) {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Missing file");

  const exam = safeName(String(form.get("exam") || ""), "Unsorted Exam");
  const subject = safeName(String(form.get("subject") || ""), "General Subject");
  const chapter = safeName(String(form.get("chapter") || ""), "General");
  const fileName = safeName(String(form.get("file_name") || file.name), "document");
  const wantsDocxText = String(form.get("extract_docx") || "") === "true";

  const { folderId, path } = await ensureFolderPath([exam, subject, chapter]);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const uploaded = await uploadToDrive({
    bytes,
    fileName,
    mimeType: file.type || "application/octet-stream",
    folderId,
  });

  const pages = wantsDocxText ? await docxToPages(bytes) : undefined;

  return json({
    drive_file_id: uploaded.id,
    drive_web_link: uploaded.webViewLink,
    drive_folder_path: path,
    file_name: uploaded.name,
    ...(pages ? { pages } : {}),
  });
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
