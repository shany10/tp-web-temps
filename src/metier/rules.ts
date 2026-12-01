import type { Order, OrderItem, Product, Status } from "../types";
import { ApiError } from "./errors";

export const NEXT_STATUS: Record<string, string> = {
  preparing: "shipped",
  shipped: "delivered",
};

const STATUSES: Status[] = [
  "pending",
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
];

export function aggregateItems(items: OrderItem[]): Map<number, number> {
  const requested = new Map<number, number>();
  for (const it of items)
    requested.set(
      it.productId,
      (requested.get(it.productId) ?? 0) + it.quantity,
    );
  return requested;
}

export function checkStock(
  products: Product[],
  requested: Map<number, number>,
): void {
  for (const [productId, qty] of requested) {
    const p = products.find((x) => x.id === productId);
    if (!p)
      throw new ApiError(404, "NOT_FOUND", `Produit ${productId} introuvable`);
    if (p.stock < qty)
      throw new ApiError(
        409,
        "INSUFFICIENT_STOCK",
        `Stock insuffisant pour ${p.name} (${p.stock} < ${qty})`,
      );
  }
}

export function decrementStock(
  products: Product[],
  requested: Map<number, number>,
): Product[] {
  return products.map((p) => {
    const qty = requested.get(p.id);
    return qty ? { ...p, stock: p.stock - qty } : p;
  });
}

export function restoreStock(
  products: Product[],
  items: OrderItem[],
): Product[] {
  const requested = aggregateItems(items);
  return products.map((p) => {
    const qty = requested.get(p.id);
    return qty ? { ...p, stock: p.stock + qty } : p;
  });
}

export function nextOrderId(orders: Order[]): number {
  return orders.reduce((m, o) => Math.max(m, o.id), 0) + 1;
}

export function parseStatus(body: unknown): Status {
  const status =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).status
      : undefined;
  if (typeof status !== "string" || !STATUSES.includes(status as Status))
    throw new ApiError(400, "INVALID_INPUT", "Statut inconnu");
  return status as Status;
}

export function assertTransition(current: Status, target: Status): void {
  if (target === "cancelled") {
    if (current !== "preparing")
      throw new ApiError(
        409,
        "INVALID_TRANSITION",
        `Annulation impossible depuis ${current}`,
      );
  } else if (NEXT_STATUS[current] !== target) {
    throw new ApiError(
      409,
      "INVALID_TRANSITION",
      `Transition ${current} -> ${target} interdite`,
    );
  }
}
