export type MediaItem =
  | {
      kind: "image";
      src: string;
      alt?: string;
      role?: "model" | "garment" | "detail";
    }
  | {
      kind: "video";
      src: string;
      webmSrc?: string;
      poster: string;
      alt?: string;
      role?: "model" | "runway";
    };

export type LookbookVideo = {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  src: string;
  poster: string;
  href: string;
  cta: string;
};

const PRODUCT_VIDEO_BY_SLUG: Record<string, { src: string; poster: string; alt: string }> = {
  "pijama-satin-botanica-azul": {
    src: "/videos/trio-pijamas-lookbook.mp4",
    poster: "/collections/trio-pijamas-atelier.webp",
    alt: "Lookbook en movimiento de la Pijama Satín Botánica Azul en EDNA ATELIER",
  },
  "pijama-rayas-coral": {
    src: "/videos/pijama-naranja-rayas.mp4",
    poster: "/collections/pijama-botanica-coral-modelo.webp",
    alt: "Video con modelo de la Pijama Satín Rayas Coral",
  },
  "pijama-satin-encaje": {
    src: "/videos/lookbook-atelier-edna.mp4",
    poster: "/collections/duo-pijamas-atelier.webp",
    alt: "Pasarela de Pijama Satín y Encaje EDNA ATELIER",
  },
  "pijama-camisera-lavanda": {
    src: "/videos/pijama-blanca-rosas.mp4",
    poster: "/collections/pijama-botanica-lavanda-modelo.webp",
    alt: "Video con modelo de la Pijama Camisera Lavanda",
  },
  "pijama-algodon-botanica-verde": {
    src: "/videos/coleccion-completa-edna.mp4",
    poster: "/collections/pijama-botanica-verde-modelo.webp",
    alt: "Colección botánica en algodón de EDNA ATELIER",
  },
  "pijama-hombre-gris": {
    src: "/videos/pijama-hombre-gris.mp4",
    poster: "/collections/pijama-hombre-gris-atelier.webp",
    alt: "Video de la Pijama Punto Hombre Gris Carbón",
  },
  "hoodie-perchado-verde-bosque": {
    src: "/videos/buzo-sudadera-verde.mp4",
    poster: "/collections/buzo-hoodie-verde-modelo.webp",
    alt: "Video con modelo del Hoodie Perchado Verde Bosque",
  },
  "sudadera-clasica-rosa": {
    src: "/videos/sudadera-rosa-mujer.mp4",
    poster: "/collections/sudadera-rosa-mujer-atelier.webp",
    alt: "Video urbano de la Sudadera Clásica Rosa",
  },
  "sudadera-cuello-alto-atelier": {
    src: "/videos/sudadera-rosa-hombre.mp4",
    poster: "/collections/sudadera-completa-rosa-hombre-modelo.webp",
    alt: "Video con modelo de la Sudadera Cuello Alto Atelier",
  },
  "chaqueta-bomber-urbana": {
    src: "/videos/chaqueta-negra-urbana.mp4",
    poster: "/collections/chaqueta-negra-urbana-modelo.webp",
    alt: "Video con modelo de la Chaqueta Bomber Urbana",
  },
};

export const LOOKBOOK_VIDEOS: LookbookVideo[] = [
  {
    id: "coleccion-completa",
    tag: "Colección Atelier",
    title: "Cápsula Completa Bogotá",
    subtitle: "Pijamas botánicas, satín y conjuntos perchados hechos en nuestro taller.",
    src: "/videos/coleccion-completa-edna.mp4",
    poster: "/collections/duo-pijamas-atelier.webp",
    href: "/tienda",
    cta: "Ver colección",
  },
  {
    id: "trio-pijamas",
    tag: "Línea Pijamas",
    title: "Satín & Botánica en Movimiento",
    subtitle: "Caída ligera y acabados de taller listos para pedido por WhatsApp.",
    src: "/videos/trio-pijamas-lookbook.mp4",
    poster: "/collections/trio-pijamas-atelier.webp",
    href: "/tienda?categoria=pijamas",
    cta: "Explorar pijamas",
  },
  {
    id: "hoodie-verde",
    tag: "Buzos Perchados",
    title: "Hoodie Perchado Verde Bosque",
    subtitle: "Algodón perchado grueso para el frío bogotano, corte relajado.",
    src: "/videos/buzo-sudadera-verde.mp4",
    poster: "/collections/buzo-hoodie-verde-modelo.webp",
    href: "/producto/hoodie-perchado-verde-bosque",
    cta: "Ver prenda",
  },
  {
    id: "chaqueta-negra",
    tag: "Edición Urbana",
    title: "Chaqueta Bomber Urbana",
    subtitle: "Abrigo liviano cuello alto con cierre completo y bolsillos frontales.",
    src: "/videos/chaqueta-negra-urbana.mp4",
    poster: "/collections/chaqueta-negra-urbana-modelo.webp",
    href: "/producto/chaqueta-bomber-urbana",
    cta: "Ver chaqueta",
  },
];

export function getProductVideo(slug: string) {
  return PRODUCT_VIDEO_BY_SLUG[slug];
}

type ProductForMedia = {
  slug?: string;
  name: string;
  images: string[];
  media?: MediaItem[];
};

function cleanAlt(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function defaultImageAlts(name: string): string[] {
  return [
    cleanAlt(`${name} - vista principal`),
    cleanAlt(`${name} - detalle de tela y confección`),
    cleanAlt(`${name} - vista de la prenda puesta`),
  ];
}

export function resolveProductMedia(product: ProductForMedia): MediaItem[] {
  if (product.media && product.media.length > 0) return product.media;

  const defaultAlts = defaultImageAlts(product.name);
  const imageItems: MediaItem[] = product.images
    .filter(Boolean)
    .map((src, index) => ({
      kind: "image" as const,
      src,
      alt: defaultAlts[index] ?? cleanAlt(`${product.name} - vista ${index + 1}`),
      role: index === 0 ? ("model" as const) : ("garment" as const),
    }));

  const video = product.slug ? getProductVideo(product.slug) : undefined;
  if (!video) return imageItems;

  const videoItem: MediaItem = {
    kind: "video",
    src: video.src,
    poster: video.poster || product.images[0] || "/placeholder.svg",
    alt: cleanAlt(video.alt),
    role: "model",
  };

  if (imageItems.length === 0) return [videoItem];
  return [imageItems[0], videoItem, ...imageItems.slice(1)];
}

export function getPrimaryImage(product: { images: string[]; media?: MediaItem[] }): string {
  const firstMedia = product.media?.[0];
  if (firstMedia) {
    return firstMedia.kind === "video" ? firstMedia.poster : firstMedia.src;
  }
  return product.images[0] ?? "/placeholder.svg";
}
