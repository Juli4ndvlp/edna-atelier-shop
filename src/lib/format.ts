export const FREE_SHIPPING_THRESHOLD = 180000; // $180.000 COP
export const SHIPPING_COST = 12000; // $12.000 COP envío estándar Bogotá / Colombia
export const WHOLESALE_MIN_UNITS = 6;
export const WHOLESALE_DISCOUNT_RATE = 0.15;

const COP_FORMATTER = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

export function formatPrice(pesos: number): string {
  return COP_FORMATTER.format(pesos);
}

export function calcShipping(subtotal: number): number {
  if (subtotal === 0) return 0;
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_COST;
}

export function calcWholesaleUnitPrice(unitPrice: number, wholesaleApplied: boolean): number {
  if (!wholesaleApplied) return unitPrice;
  return Math.max(0, Math.round((unitPrice * (1 - WHOLESALE_DISCOUNT_RATE)) / 100) * 100);
}

export type QuoteLineInput = {
  productId: number;
  unitPrice: number;
  quantity: number;
};

export type QuoteResult = {
  totalUnits: number;
  wholesaleApplied: boolean;
  regularSubtotal: number;
  subtotal: number;
  wholesaleSavings: number;
  shipping: number;
  total: number;
  lines: { productId: number; regularUnitPrice: number; unitPrice: number; quantity: number }[];
};

export function quoteOrderLines(items: readonly QuoteLineInput[]): QuoteResult {
  const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
  const wholesaleApplied = totalUnits >= WHOLESALE_MIN_UNITS;

  const lines = items.map((item) => {
    const unitPrice = calcWholesaleUnitPrice(item.unitPrice, wholesaleApplied);
    return {
      productId: item.productId,
      regularUnitPrice: item.unitPrice,
      unitPrice,
      quantity: item.quantity,
    };
  });

  const regularSubtotal = lines.reduce(
    (sum, line) => sum + line.regularUnitPrice * line.quantity,
    0,
  );
  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const wholesaleSavings = Math.max(0, regularSubtotal - subtotal);
  const shipping = calcShipping(subtotal);
  const total = subtotal + shipping;

  return {
    totalUnits,
    wholesaleApplied,
    regularSubtotal,
    subtotal,
    wholesaleSavings,
    shipping,
    total,
    lines,
  };
}

export function discountPercent(price: number, compareAt: number | null) {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

export const ORDER_STATUSES = [
  "pendiente",
  "pagado",
  "whatsapp",
  "enviado",
  "entregado",
  "devuelto",
  "cancelado",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pendiente: ["whatsapp", "pagado", "enviado", "cancelado"],
  whatsapp: ["pendiente", "pagado", "enviado", "cancelado"],
  // Un pedido pagado no se cancela sin registrar reembolso; solo se devuelve.
  pagado: ["enviado", "devuelto"],
  enviado: ["entregado", "devuelto"],
  entregado: ["devuelto"],
  devuelto: [],
  cancelado: [],
};
