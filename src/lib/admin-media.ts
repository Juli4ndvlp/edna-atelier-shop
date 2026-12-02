import "server-only";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

const ALLOWED_IMAGE_EXT = /\.(webp|png|jpe?g|avif)$/i;

async function listFolderImages(subDir: "collections" | "images"): Promise<string[]> {
  try {
    const dir = join(process.cwd(), "public", subDir);
    const entries = await readdir(dir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && ALLOWED_IMAGE_EXT.test(entry.name))
      .map((entry) => `/${subDir}/${entry.name}`)
      .sort((a, b) => a.localeCompare(b, "es"));
  } catch {
    return [];
  }
}

/** Lista las fotografías locales disponibles en `public/collections` y `public/images`. */
export async function listWorkshopMediaPaths(): Promise<string[]> {
  const [collections, images] = await Promise.all([
    listFolderImages("collections"),
    listFolderImages("images"),
  ]);
  return [...collections, ...images];
}
