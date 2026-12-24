import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { settings } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_UPLOAD_DIR = path.resolve(__dirname, "../../uploads");

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".txt",
  ".md",
  ".zip",
]);
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export async function uploadLearningFile(
  file: Express.Multer.File,
  folder = "materials"
) {
  const filename = file.originalname || "resource.bin";
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new HttpError(
      400,
      `Unsupported file type '${ext}'. Allowed: ${[...ALLOWED_EXTENSIONS].sort().join(", ")}`
    );
  }

  const content = file.buffer;
  const sizeBytes = content.length;
  if (sizeBytes === 0) {
    throw new HttpError(400, "Uploaded file is empty.");
  }
  if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    throw new HttpError(400, "File exceeds maximum allowed size of 10 MB.");
  }

  const safeName = `${crypto.randomUUID().replace(/-/g, "")}${ext}`;
  const objectPath = `${folder}/${safeName}`;

  if (settings.SUPABASE_URL && settings.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const bucket = settings.SUPABASE_STORAGE_BUCKET || "skillgen-materials";
      const base = settings.SUPABASE_URL.replace(/\/+$/, "");
      const uploadUrl = `${base}/storage/v1/object/${bucket}/${objectPath}`;
      const resp = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${settings.SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": file.mimetype || "application/octet-stream",
        },
        body: new Uint8Array(content),
        signal: AbortSignal.timeout(20_000),
      });
      if (resp.status === 200 || resp.status === 201) {
        return {
          storage: "supabase",
          file_url: `${base}/storage/v1/object/public/${bucket}/${objectPath}`,
          file_name: filename,
          file_size_bytes: sizeBytes,
        };
      }
    } catch {
      // Fall back to local disk
    }
  }

  const targetDir = path.join(LOCAL_UPLOAD_DIR, folder);
  await fs.mkdir(targetDir, { recursive: true });
  await fs.writeFile(path.join(targetDir, safeName), content);

  return {
    storage: "local_fallback",
    file_url: `/api/v1/learning/files/${folder}/${safeName}`,
    file_name: filename,
    file_size_bytes: sizeBytes,
  };
}
