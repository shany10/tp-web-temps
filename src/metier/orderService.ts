import { db } from "../db";
import type { User, Product, Order } from "../types";
import { ApiError } from "./errors";
import { isPositiveInt, parseBody } from "./validation";
import { publishOrder, publishStock } from "./sse";

let queue: Promise<unknown> = Promise.resolve();
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

export async function createOrder(body: unknown): Promise<Order> {
  const { userId, items } = parseBody(body);

  const users = await db.getObject<User[]>("/users");
  if (!users.some((u) => u.id === userId))
    throw new ApiError(404, "NOT_FOUND", `Utilisateur ${userId} introuvable`);

  const products = await db.getObject<Product[]>("/products");
  const requested = new Map<number, number>();
  for (const it of items)
    requested.set(
      it.productId,
      (requested.get(it.productId) ?? 0) + it.quantity,
    );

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

  const updated: Product[] = products.map((p) => {
    const qty = requested.get(p.id);
    return qty ? { ...p, stock: p.stock - qty } : p;
  });
  const orders = await db.getObject<Order[]>("/orders");
  const order: Order = {
    id: orders.reduce((m, o) => Math.max(m, o.id), 0) + 1,
    userId,
    items,
    status: "preparing",
    createdAt: new Date().toISOString(),
  };
  await db.push("/products", updated);
  await db.push("/orders", [...orders, order]);
  publishOrder(order.id, "order-created", order);
  publishStock(updated.filter((p) => requested.has(p.id)));
  return order;
}

const NEXT_STATUS: Record<string, string> = {
  preparing: "shipped",
  shipped: "delivered",
};

export async function updateStatus(
  idParam: string,
  body: unknown,
): Promise<Order> {
  const id = Number(idParam);
  if (!isPositiveInt(id))
    throw new ApiError(400, "INVALID_INPUT", "id invalide");
  const status =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>).status
      : undefined;
  if (
    typeof status !== "string" ||
    !["preparing", "shipped", "delivered", "cancelled"].includes(status)
  )
    throw new ApiError(400, "INVALID_INPUT", "Statut inconnu");

  const orders = await db.getObject<Order[]>("/orders");
  const order = orders.find((o) => o.id === id);
  if (!order)
    throw new ApiError(404, "NOT_FOUND", `Commande ${id} introuvable`);

  let restoredProducts: Product[] = [];
  if (status === "cancelled") {
    if (order.status !== "preparing")
      throw new ApiError(
        409,
        "INVALID_TRANSITION",
        `Annulation impossible depuis ${order.status}`,
      );
    const products = await db.getObject<Product[]>("/products");
    const restored = products.map((p) => {
      const qty = order.items
        .filter((i) => i.productId === p.id)
        .reduce((s, i) => s + i.quantity, 0);
      return qty ? { ...p, stock: p.stock + qty } : p;
    });
    await db.push("/products", restored);
    restoredProducts = restored.filter((p) =>
      order.items.some((i) => i.productId === p.id),
    );
  } else if (NEXT_STATUS[order.status] !== status) {
    throw new ApiError(
      409,
      "INVALID_TRANSITION",
      `Transition ${order.status} -> ${status} interdite`,
    );
  }

  const updated: Order = { ...order, status: status as Order["status"] };
  await db.push(
    "/orders",
    orders.map((o) => (o.id === id ? updated : o)),
  );
  publishOrder(
    id,
    status === "cancelled" ? "order-cancelled" : "order-status-changed",
    updated,
  );
  if (restoredProducts.length) publishStock(restoredProducts);
  return updated;
}
