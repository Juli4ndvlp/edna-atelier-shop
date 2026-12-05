import type { MetadataRoute } from "next";
import { getSitemapProducts } from "@/lib/catalog";
import { getSiteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const products = await getSitemapProducts();
  const staticRouteCount = 5;
  const maxProducts = Math.max(0, 50_000 - staticRouteCount);

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "daily", priority: 1.0 },
    { url: `${siteUrl}/tienda`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/privacidad`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/terminos`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${siteUrl}/cookies`, changeFrequency: "yearly", priority: 0.3 },
  ];

  const productRoutes: MetadataRoute.Sitemap = products.slice(0, maxProducts).map((p) => ({
    url: `${siteUrl}/producto/${p.slug}`,
    lastModified: p.createdAt,
    changeFrequency: "weekly",
    priority: 0.7,
    images: p.images.map((img) => (img.startsWith("http") ? img : `${siteUrl}${img}`)),
  }));

  return [...staticRoutes, ...productRoutes];
}
