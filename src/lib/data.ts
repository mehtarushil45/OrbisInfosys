import type { SupabaseClient } from "@supabase/supabase-js";
import { STORAGE_BUCKET } from "./constants";
import { sanitizeStorageFileName } from "./format";
import type { HardwareAttachment, HardwareEntry } from "./types";
import { validateUploadFile } from "./validators";

export async function createSignedUrlMap(
  supabase: SupabaseClient,
  filePaths: string[],
  expiresInSeconds = 3600
): Promise<Map<string, string>> {
  const uniquePaths = Array.from(new Set(filePaths.filter(Boolean)));
  const map = new Map<string, string>();
  if (uniquePaths.length === 0) return map;

  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrls(uniquePaths, expiresInSeconds);

  if (error || !data) {
    return map;
  }

  for (const item of data) {
    if (item.path && item.signedUrl) {
      map.set(item.path, item.signedUrl);
    }
  }
  return map;
}

export async function attachSignedUrls(
  supabase: SupabaseClient,
  entries: HardwareEntry[]
): Promise<HardwareEntry[]> {
  const paths: string[] = [];
  for (const entry of entries) {
    for (const att of entry.hardware_attachments ?? []) {
      paths.push(att.file_path);
    }
  }
  if (paths.length === 0) return entries;

  const urlMap = await createSignedUrlMap(supabase, paths);
  return entries.map((entry) => ({
    ...entry,
    hardware_attachments: (entry.hardware_attachments ?? []).map((att) => ({
      ...att,
      signed_url: urlMap.get(att.file_path) ?? null,
    })),
  }));
}

export async function uploadHardwareAttachments(
  supabase: SupabaseClient,
  hardwareId: string,
  files: File[],
  uploadedByEmail: string | null
): Promise<{ uploaded: HardwareAttachment[]; errors: string[] }> {
  const uploaded: HardwareAttachment[] = [];
  const errors: string[] = [];

  for (const file of files) {
    const validationError = validateUploadFile(file);
    if (validationError) {
      errors.push(validationError);
      continue;
    }

    const safeName = sanitizeStorageFileName(file.name);
    const uniqueId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    const filePath = `${hardwareId}/${Date.now()}-${uniqueId}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      errors.push(`Failed to upload "${file.name}": ${uploadError.message}`);
      continue;
    }

    const { data: inserted, error: dbError } = await supabase
      .from("hardware_attachments")
      .insert({
        hardware_id: hardwareId,
        file_name: file.name,
        file_path: filePath,
        file_type: file.type,
        file_size: file.size,
        uploaded_by_email: uploadedByEmail,
      })
      .select()
      .single();

    if (dbError || !inserted) {
      await supabase.storage.from(STORAGE_BUCKET).remove([filePath]);
      errors.push(
        `Could not save record for "${file.name}": ${dbError?.message ?? "Unknown error"}`
      );
      continue;
    }

    uploaded.push(inserted as HardwareAttachment);
  }

  return { uploaded, errors };
}

export async function deleteSingleAttachment(
  supabase: SupabaseClient,
  attachment: Pick<HardwareAttachment, "id" | "file_path">
): Promise<void> {
  const { error: dbError } = await supabase
    .from("hardware_attachments")
    .delete()
    .eq("id", attachment.id);

  if (dbError) {
    throw new Error(dbError.message);
  }

  await supabase.storage.from(STORAGE_BUCKET).remove([attachment.file_path]);
}

export async function deleteHardwareWithFiles(
  supabase: SupabaseClient,
  hardwareId: string
): Promise<void> {
  const { data: attachments } = await supabase
    .from("hardware_attachments")
    .select("file_path")
    .eq("hardware_id", hardwareId);

  const filePaths = (attachments ?? [])
    .map((row) => row.file_path as string)
    .filter(Boolean);

  const { error } = await supabase
    .from("hardware_entries")
    .delete()
    .eq("id", hardwareId);

  if (error) {
    throw new Error(error.message);
  }

  if (filePaths.length > 0) {
    await supabase.storage.from(STORAGE_BUCKET).remove(filePaths);
  }
}

export async function deleteClientWithFiles(
  supabase: SupabaseClient,
  clientId: string
): Promise<void> {
  const { data: entries } = await supabase
    .from("hardware_entries")
    .select("id")
    .eq("client_id", clientId);

  const entryIds = (entries ?? []).map((row) => row.id as string);
  let filePaths: string[] = [];

  if (entryIds.length > 0) {
    const { data: attachments } = await supabase
      .from("hardware_attachments")
      .select("file_path")
      .in("hardware_id", entryIds);

    filePaths = (attachments ?? [])
      .map((row) => row.file_path as string)
      .filter(Boolean);
  }

  const { error } = await supabase.from("clients").delete().eq("id", clientId);
  if (error) {
    throw new Error(error.message);
  }

  if (filePaths.length > 0) {
    await supabase.storage.from(STORAGE_BUCKET).remove(filePaths);
  }
}
