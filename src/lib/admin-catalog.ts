import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  adminAudit,
  categories,
  newsletter,
  products,
  productVariants,
  type ColorOption,
} from "@/db/schema";
import { ensureSeeded } from "@/lib/catalog";
import { allocateStockBySizes } from "@/lib/variants";

export type AdminCategoryRow = {
  id: number;
  slug: string;
  name: string;
  description: string;
  image: string;
  productCount: number;
};

export type AdminProductRow = {
  id: number;
  slug: string;
  name: string;
  description: string;
  details: string[];
  price: number;
  compareAtPrice: number | null;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  gender: string;
  images: string[];
  sizes: string[];
  colors: ColorOption[];
  stock: number;
  variants: { size: string; stock: number }[];
  hasVariantRows: boolean;
  featured: boolean;
  isNew: boolean;
  createdAt: Date;
};

export type AdminAuditRow = {
  id: number;
  actor: string;
  action: string;
  entityType: string;
  entityId: number;
  before: unknown;
  after: unknown;
  createdAt: Date;
};

export type AdminNewsletterRow = {
  id: number;
  email: string;
  createdAt: Date;
};

async function getVariantsMap(productIds?: number[]) {
  const variantsByProduct = new Map<number, { size: string; stock: number }[]>();
  if (!db) return { variantsByProduct, tableReady: false };

  try {
    const query = db
      .select({
        productId: productVariants.productId,
        size: productVariants.size,
        stock: productVariants.stock,
      })
      .from(productVariants)
      .orderBy(asc(productVariants.id));

    const vRows = await query;
    const filterSet = productIds ? new Set(productIds) : null;
    for (const row of vRows) {
      if (filterSet && !filterSet.has(row.productId)) continue;
      const list = variantsByProduct.get(row.productId) ?? [];
      list.push({ size: row.size, stock: row.stock });
      variantsByProduct.set(row.productId, list);
    }
    return { variantsByProduct, tableReady: true };
  } catch (err) {
    if ((err as { code?: string })?.code === "42P01") {
      return { variantsByProduct, tableReady: false };
    }
    throw err;
  }
}

function hydrateAdminProduct(
  row: {
    id: number;
    slug: string;
    name: string;
    description: string;
    details: string[];
    price: number;
    compareAtPrice: number | null;
    categoryId: number;
    categoryName: string;
    categorySlug: string;
    gender: string;
    images: string[];
    sizes: string[];
    colors: ColorOption[];
    stock: number;
    featured: boolean;
    isNew: boolean;
    createdAt: Date;
  },
  dbVariants: { size: string; stock: number }[] | undefined,
): AdminProductRow {
  const hasVariantRows = Boolean(dbVariants && dbVariants.length > 0);
  const stockBySize = new Map((dbVariants ?? []).map((v) => [v.size, v.stock]));
  const variants = hasVariantRows
    ? row.sizes.map((size) => ({ size, stock: stockBySize.get(size) ?? 0 }))
    : allocateStockBySizes(row.sizes, row.stock);

  return {
    ...row,
    variants,
    hasVariantRows,
  };
}

export async function getAdminCategories(): Promise<AdminCategoryRow[]> {
  if (!db) return [];
  await ensureSeeded();

  const [catRows, prodRows] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.id)),
    db.select({ id: products.id, categoryId: products.categoryId }).from(products),
  ]);

  const countByCat = new Map<number, number>();
  for (const p of prodRows) {
    countByCat.set(p.categoryId, (countByCat.get(p.categoryId) ?? 0) + 1);
  }

  return catRows.map((c) => ({
    ...c,
    productCount: countByCat.get(c.id) ?? 0,
  }));
}

export async function getAdminProducts(): Promise<AdminProductRow[]> {
  if (!db) return [];
  await ensureSeeded();

  const [rows, { variantsByProduct }] = await Promise.all([
    db
      .select({
        id: products.id,
        slug: products.slug,
        name: products.name,
        description: products.description,
        details: products.details,
        price: products.price,
        compareAtPrice: products.compareAtPrice,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        gender: products.gender,
        images: products.images,
        sizes: products.sizes,
        colors: products.colors,
        stock: products.stock,
        featured: products.featured,
        isNew: products.isNew,
        createdAt: products.createdAt,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .orderBy(asc(products.stock), asc(products.id)),
    getVariantsMap(),
  ]);

  return rows.map((row) => hydrateAdminProduct(row, variantsByProduct.get(row.id)));
}

export async function getAdminProductById(id: number): Promise<AdminProductRow | null> {
  if (!db || !Number.isInteger(id) || id <= 0) return null;
  await ensureSeeded();

  const [row] = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      description: products.description,
      details: products.details,
      price: products.price,
      compareAtPrice: products.compareAtPrice,
      categoryId: products.categoryId,
      categoryName: categories.name,
      categorySlug: categories.slug,
      gender: products.gender,
      images: products.images,
      sizes: products.sizes,
      colors: products.colors,
      stock: products.stock,
      featured: products.featured,
      isNew: products.isNew,
      createdAt: products.createdAt,
    })
    .from(products)
    .innerJoin(categories, eq(products.categoryId, categories.id))
    .where(eq(products.id, id))
    .limit(1);

  if (!row) return null;
  const { variantsByProduct } = await getVariantsMap([row.id]);
  return hydrateAdminProduct(row, variantsByProduct.get(row.id));
}

export async function getAdminActivityData(): Promise<{
  subscribers: AdminNewsletterRow[];
  auditLogs: AdminAuditRow[];
  auditAvailable: boolean;
}> {
  if (!db) {
    return { subscribers: [], auditLogs: [], auditAvailable: false };
  }

  const subscribers = await db
    .select({
      id: newsletter.id,
      email: newsletter.email,
      createdAt: newsletter.createdAt,
    })
    .from(newsletter)
    .orderBy(desc(newsletter.createdAt))
    .limit(500);

  try {
    const auditLogs = await db
      .select({
        id: adminAudit.id,
        actor: adminAudit.actor,
        action: adminAudit.action,
        entityType: adminAudit.entityType,
        entityId: adminAudit.entityId,
        before: adminAudit.before,
        after: adminAudit.after,
        createdAt: adminAudit.createdAt,
      })
      .from(adminAudit)
      .orderBy(desc(adminAudit.createdAt))
      .limit(100);

    return { subscribers, auditLogs, auditAvailable: true };
  } catch (err) {
    if ((err as { code?: string })?.code === "42P01") {
      return { subscribers, auditLogs: [], auditAvailable: false };
    }
    throw err;
  }
}
