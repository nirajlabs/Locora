import { supabase } from "./supabaseClient";

export const VENDOR_DOCS_BUCKET = "vendor-docs";
export const MAX_VENDOR_DOCUMENT_SIZE = 1024 * 1024;
export const ACCEPTED_VENDOR_DOCUMENT_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
];

export function validateVendorDocument(file, label) {
  if (!file || file.size === 0) {
    throw new Error(`Please upload your ${label.toLowerCase()}.`);
  }
  if (!ACCEPTED_VENDOR_DOCUMENT_TYPES.includes(file.type)) {
    throw new Error(`${label} must be a PDF, JPG, or PNG file.`);
  }
  if (file.size > MAX_VENDOR_DOCUMENT_SIZE) {
    throw new Error(`${label} must be 1 MB or smaller.`);
  }
}

export async function uploadVendorDocument(userId, file, documentType) {
  const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${userId}/${documentType}-${crypto.randomUUID()}-${safeFileName}`;
  const { error } = await supabase.storage
    .from(VENDOR_DOCS_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });

  if (error) {
    throw new Error(`Unable to upload ${documentType}: ${error.message}`);
  }

  const { data } = supabase.storage.from(VENDOR_DOCS_BUCKET).getPublicUrl(path);
  if (!data.publicUrl) {
    throw new Error(`Unable to get the uploaded ${documentType} URL.`);
  }

  return { path, url: data.publicUrl };
}

export async function removeVendorDocuments(paths) {
  if (paths.length === 0) {
    return;
  }

  const { error } = await supabase.storage.from(VENDOR_DOCS_BUCKET).remove(paths);
  if (error) {
    throw error;
  }
}
