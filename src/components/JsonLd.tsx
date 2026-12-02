export function JsonLd({ data, nonce }: { data: unknown; nonce?: string }) {
  const serialized = (JSON.stringify(data) ?? "{}").replace(/</g, "\\u003c");
  return (
    <script
      nonce={nonce}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serialized }}
    />
  );
}
