import { mkdir, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { isAdmin } from "@/lib/admin-auth";
import { slugify } from "@/lib/admin-validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

function detectImageExtension(buf: Uint8Array): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ".jpg";
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return ".png";
  // WEBP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return ".webp";
  }
  // AVIF: ....ftypavif or ....ftypavis
  if (
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70 &&
    buf[8] === 0x61 &&
    buf[9] === 0x76 &&
    buf[10] === 0x69 &&
    (buf[11] === 0x66 || buf[11] === 0x73)
  ) {
    return ".avif";
  }
  return null;
}

export async function POST(request: Request) {
  if (!(await isAdmin())) {
    return Response.json({ error: "No autorizado" }, { status: 401 });
  }
  if (process.env.NODE_ENV === "production") {
    return Response.json(
      {
        error:
          "En producción los archivos de public/collections son estáticos; súbelos al repositorio para desplegar nuevas fotos.",
      },
      { status: 403 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return Response.json({ error: "Solicitud multipart inválida" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Selecciona un archivo de imagen" }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_FILE_BYTES) {
    return Response.json({ error: "La imagen debe pesar máximo 5 MB" }, { status: 400 });
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const detectedExt = detectImageExtension(buffer);
  if (!detectedExt) {
    return Response.json(
      { error: "Formato no permitido. Usa únicamente WebP, JPG, PNG o AVIF." },
      { status: 400 },
    );
  }

  const rawBase = file.name.slice(0, file.name.length - extname(file.name).length);
  const safeBase = slugify(rawBase) || "prenda-atelier";
  const fileName = `${safeBase}-${Date.now().toString(36)}${detectedExt}`;

  const targetDir = join(process.cwd(), "public", "collections");
  await mkdir(targetDir, { recursive: true });
  await writeFile(join(targetDir, fileName), buffer);

  return Response.json({ ok: true, path: `/collections/${fileName}` }, { status: 201 });
}
