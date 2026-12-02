import type { MetadataRoute } from "next";
import { getCategories, getSitemapProducts } from "@/lib/catalog";
import { getSiteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const [categories, products] = await Promise.all([getCategories(), getSitemapProducts()]);
  const staticRouteCount = 6;
  const maxProducts = Math.max(0, 50_000 - staticRouteCount - categories.length);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "daily", priority: 1.0 },
    { url: `${siteUrl}/tienda`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/tienda?ofertas=1`, changeFrequency: "daily", priority: 0.8 },
    { url: `${siteUrl}/privacidad`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/terminos`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/cookies`, changeFrequency: "yearly", priority: 0.3 },
  ];

  const categoryRoutes: MetadataRoute.Sitemap = categories.map((c) => ({
    url: `${siteUrl}/tienda?categoria=${encodeURIComponent(c.slug)}`,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const productRoutes: MetadataRoute.Sitemap = products.slice(0, maxProducts).map((p) => ({
    url: `${siteUrl}/producto/${p.slug}`,
    lastModified: p.createdAt,
    changeFrequency: "weekly",
    priority: 0.7,
    images: p.images.map((img) => (img.startsWith("http") ? img : `${siteUrl}${img}`)),
  }));

  return [...staticRoutes, ...categoryRoutes, ...productRoutes];
}
