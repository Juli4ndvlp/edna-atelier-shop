import { z } from "zod";
import type { ColorOption } from "@/db/schema";

export const PRODUCT_GENDERS = ["mujer", "hombre", "unisex"] as const;
export type ProductGender = (typeof PRODUCT_GENDERS)[number];

export const DEFAULT_SIZES_MUJER = ["XS", "S", "M", "L", "XL"] as const;
export const DEFAULT_SIZES_HOMBRE = ["S", "M", "L", "XL", "XXL"] as const;
export const PRESET_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "Única"] as const;

export const WORKSHOP_COLOR_PRESETS: readonly ColorOption[] = [
  { name: "Negro carbón", hex: "#141414" },
  { name: "Blanco puro", hex: "#F7F7F7" },
  { name: "Gris jaspe", hex: "#6B7280" },
  { name: "Azul noche", hex: "#1E2A44" },
  { name: "Verde bosque", hex: "#445E53" },
  { name: "Verde salvia", hex: "#A3B39F" },
  { name: "Champán marfil", hex: "#E5D8C5" },
  { name: "Rosa empolvado", hex: "#E7BDC4" },
  { name: "Lavanda floral", hex: "#B9A5D8" },
  { name: "Coral", hex: "#D9482B" },
  { name: "Durazno suave", hex: "#F6AA87" },
  { name: "Borgoña atelier", hex: "#712B3B" },
] as const;

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;
export const LOCAL_MEDIA_PATH_PATTERN = /^\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g|avif)$/i;

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export function isValidLocalMediaPath(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return false;
  if (trimmed.includes("..") || trimmed.includes("\\")) return false;
  return LOCAL_MEDIA_PATH_PATTERN.test(trimmed);
}

export function normalizeSizesList(sizes: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of sizes) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean.slice(0, 10));
  }
  return out;
}

export function reconcileVariantsForSizes(
  sizes: readonly string[],
  inputVariants: readonly { size: string; stock: number }[],
  existingVariants: readonly { size: string; stock: number }[] = [],
): { size: string; stock: number }[] {
  const inputMap = new Map<string, number>();
  for (const v of inputVariants) {
    const cleanSize = v.size.trim();
    if (cleanSize) {
      inputMap.set(cleanSize, Math.max(0, Math.min(1_000_000, Math.floor(v.stock))));
    }
  }
  const existingMap = new Map<string, number>();
  for (const v of existingVariants) {
    const cleanSize = v.size.trim();
    if (cleanSize) {
      existingMap.set(cleanSize, Math.max(0, Math.min(1_000_000, Math.floor(v.stock))));
    }
  }
  return normalizeSizesList(sizes).map((size) => ({
    size,
    stock: inputMap.get(size) ?? existingMap.get(size) ?? 0,
  }));
}

export function computeTotalStockFromVariants(
  variants: readonly { stock: number }[],
  fallbackStock = 0,
): number {
  if (variants.length === 0) return Math.max(0, Math.floor(fallbackStock));
  return variants.reduce((sum, item) => sum + Math.max(0, Math.floor(item.stock)), 0);
}

export const colorOptionSchema = z.object({
  name: z.string().trim().min(1, "El color necesita un nombre").max(40, "Máximo 40 caracteres"),
  hex: z
    .string()
    .trim()
    .regex(HEX_COLOR_PATTERN, "El código hexadecimal debe tener el formato #RRGGBB")
    .transform((v) => v.toUpperCase()),
});

export const variantInputSchema = z.object({
  size: z.string().trim().min(1, "Talla vacía").max(10, "Talla demasiado larga"),
  stock: z.coerce
    .number()
    .int("La cantidad debe ser un número entero")
    .min(0, "La cantidad no puede ser negativa")
    .max(1_000_000, "Cantidad máxima superada"),
});

export const productPayloadSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "El nombre debe tener al menos 2 caracteres")
      .max(120, "Máximo 120 caracteres"),
    slug: z
      .string()
      .trim()
      .min(2, "El slug debe tener al menos 2 caracteres")
      .max(100, "Máximo 100 caracteres")
      .regex(SLUG_PATTERN, "El slug solo puede usar minúsculas, números y guiones"),
    description: z
      .string()
      .trim()
      .min(5, "La descripción debe tener al menos 5 caracteres")
      .max(2000, "Máximo 2000 caracteres"),
    details: z
      .array(z.string().trim().min(1).max(240))
      .max(20, "Máximo 20 detalles de confección"),
    price: z.coerce
      .number()
      .int("El precio debe ser un entero en pesos COP")
      .min(100, "El precio mínimo es $100 COP")
      .max(50_000_000, "Precio máximo superado"),
    compareAtPrice: z
      .union([
        z.literal("").transform(() => null),
        z.null(),
        z.coerce
          .number()
          .int("El precio anterior debe ser un entero en pesos COP")
          .min(100, "El precio anterior mínimo es $100 COP")
          .max(50_000_000, "Precio máximo superado"),
      ])
      .optional()
      .transform((v) => (v === undefined ? null : v)),
    categoryId: z.coerce.number().int().positive("Selecciona una categoría válida"),
    gender: z.enum(PRODUCT_GENDERS, { error: "Selecciona un género válido" }),
    images: z
      .array(
        z
          .string()
          .trim()
          .refine(
            isValidLocalMediaPath,
            "Las imágenes deben ser rutas locales válidas (ej. /collections/foto.webp)",
          ),
      )
      .min(1, "Agrega al menos una fotografía de la prenda")
      .max(12, "Máximo 12 imágenes por prenda"),
    sizes: z
      .array(z.string().trim().min(1).max(10))
      .min(1, "Selecciona al menos una talla")
      .max(16, "Máximo 16 tallas"),
    colors: z
      .array(colorOptionSchema)
      .min(1, "Agrega al menos un color disponible")
      .max(12, "Máximo 12 colores por prenda"),
    variants: z.array(variantInputSchema).min(1, "Indica cantidades para las tallas"),
    featured: z.boolean().default(false),
    isNew: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.compareAtPrice !== null && data.compareAtPrice <= data.price) {
      ctx.addIssue({
        code: "custom",
        path: ["compareAtPrice"],
        message: "El precio anterior (remate) debe ser mayor al precio actual",
      });
    }
    const colorNames = new Set<string>();
    for (const color of data.colors) {
      const normalized = color.name.toLowerCase();
      if (colorNames.has(normalized)) {
        ctx.addIssue({
          code: "custom",
          path: ["colors"],
          message: `El color «${color.name}» está repetido`,
        });
        break;
      }
      colorNames.add(normalized);
    }
  });

export type ProductPayload = z.infer<typeof productPayloadSchema>;

export const batchInventorySchema = z.object({
  productId: z.coerce.number().int().positive(),
  variants: z.array(variantInputSchema).max(16),
  fallbackStock: z.coerce.number().int().min(0).max(1_000_000).optional(),
});

export const quickProductUpdateSchema = z
  .object({
    productId: z.coerce.number().int().positive(),
    price: z.coerce
      .number()
      .int("El precio debe ser entero")
      .min(100, "Precio mínimo $100")
      .max(50_000_000),
    compareAtPrice: z
      .union([
        z.literal("").transform(() => null),
        z.null(),
        z.coerce.number().int("El precio anterior debe ser entero").min(100).max(50_000_000),
      ])
      .optional()
      .transform((v) => (v === undefined ? null : v)),
    featured: z.boolean(),
    isNew: z.boolean(),
  })
  .superRefine((data, ctx) => {
    if (data.compareAtPrice !== null && data.compareAtPrice <= data.price) {
      ctx.addIssue({
        code: "custom",
        path: ["compareAtPrice"],
        message: "El precio anterior debe superar al precio actual",
      });
    }
  });

export const categoryPayloadSchema = z.object({
  name: z.string().trim().min(2, "Nombre muy corto").max(80, "Máximo 80 caracteres"),
  slug: z
    .string()
    .trim()
    .min(2, "Slug muy corto")
    .max(60, "Máximo 60 caracteres")
    .regex(SLUG_PATTERN, "El slug solo puede usar minúsculas, números y guiones"),
  description: z.string().trim().max(400, "Máximo 400 caracteres").default(""),
  image: z
    .string()
    .trim()
    .min(1, "Selecciona una imagen de portada para la categoría")
    .refine(
      isValidLocalMediaPath,
      "La imagen debe ser una ruta local válida (ej. /collections/foto.webp)",
    ),
});

export const orderNotesSchema = z.object({
  id: z.coerce.number().int().positive(),
  notes: z.string().trim().max(500, "Máximo 500 caracteres"),
});

export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const needsPrefix = /^[=+\-@\t\r]/.test(raw);
  const safe = needsPrefix ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  const headerLine = headers.map((h) => sanitizeCsvCell(h)).join(",");
  const bodyLines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(","));
  return `\uFEFF${[headerLine, ...bodyLines].join("\r\n")}\r\n`;
}
