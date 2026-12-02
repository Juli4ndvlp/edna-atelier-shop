-- Additive schema migration for per-size stock tracking (`product_variants`).
-- Review the target database before applying. Does not drop or reset existing product totals.

CREATE TABLE IF NOT EXISTS "product_variants" (
  "id" serial PRIMARY KEY NOT NULL,
  "product_id" integer NOT NULL REFERENCES "products"("id") ON DELETE cascade,
  "size" text NOT NULL,
  "stock" integer NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS "product_variants_product_size_uidx"
  ON "product_variants" USING btree ("product_id", "size");

CREATE INDEX IF NOT EXISTS "product_variants_product_idx"
  ON "product_variants" USING btree ("product_id");

-- Backfill each product's stock across its declared sizes only if no variants exist yet.
INSERT INTO "product_variants" ("product_id", "size", "stock")
SELECT
  p.id,
  s.size_name,
  (p.stock / array_length(p.sizes, 1))
    + CASE WHEN s.ord <= (p.stock % array_length(p.sizes, 1)) THEN 1 ELSE 0 END
FROM "products" p
CROSS JOIN LATERAL unnest(p.sizes) WITH ORDINALITY AS s(size_name, ord)
WHERE array_length(p.sizes, 1) > 0
  AND NOT EXISTS (
    SELECT 1 FROM "product_variants" pv WHERE pv.product_id = p.id
  )
ON CONFLICT ("product_id", "size") DO NOTHING;
