/** Distribuye de forma determinista el stock total entre las tallas disponibles. */
export function allocateStockBySizes(
  sizes: readonly string[],
  totalStock: number,
): { size: string; stock: number }[] {
  if (sizes.length === 0) return [];
  const safeTotal = Math.max(0, Math.floor(totalStock));
  const base = Math.floor(safeTotal / sizes.length);
  const remainder = safeTotal % sizes.length;
  // Prioriza tallas centrales (index 1, 2...) al repartir el residuo.
  const priorityOrder = [...sizes.keys()].sort((a, b) => {
    const mid = (sizes.length - 1) / 2;
    const diff = Math.abs(a - mid) - Math.abs(b - mid);
    return diff !== 0 ? diff : a - b;
  });
  const extraSet = new Set(priorityOrder.slice(0, remainder));

  return sizes.map((size, index) => ({
    size,
    stock: base + (extraSet.has(index) ? 1 : 0),
  }));
}
