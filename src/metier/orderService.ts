import { db } from "../db";
import type { User, Product, Order } from "../types";
import { ApiError } from "./errors";
import { isPositiveInt, parseBody } from "./validation";
import { publishOrder, publishStock } from "./sse";
import {
  aggregateItems,
  assertTransition,
  checkStock,
  decrementStock,
  nextOrderId,
  parseStatus,
  restoreStock,
} from "./rules";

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
  const requested = aggregateItems(items);
  checkStock(products, requested);

  const updated: Product[] = decrementStock(products, requested);
  const orders = await db.getObject<Order[]>("/orders");
  const order: Order = {
    id: nextOrderId(orders),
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

export async function updateStatus(
  idParam: string,
  body: unknown,
): Promise<Order> {
  const id = Number(idParam);
  if (!isPositiveInt(id))
    throw new ApiError(400, "INVALID_INPUT", "id invalide");
  const status = parseStatus(body);

  const orders = await db.getObject<Order[]>("/orders");
  const order = orders.find((o) => o.id === id);
  if (!order)
    throw new ApiError(404, "NOT_FOUND", `Commande ${id} introuvable`);

  let restoredProducts: Product[] = [];
  assertTransition(order.status, status);
  if (status === "cancelled") {
    const products = await db.getObject<Product[]>("/products");
    const restored = restoreStock(products, order.items);
    await db.push("/products", restored);
    restoredProducts = restored.filter((p) =>
      order.items.some((i) => i.productId === p.id),
    );
  }

  const updated: Order = { ...order, status };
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
  if (updated.status === "shipped") scheduleDelivery(id);
  else cancelDelivery(id);
  return updated;
}

export const DELIVERY_DELAY_MS = 20000;
const deliveryTimers = new Map<number, NodeJS.Timeout>();

export function cancelDelivery(id: number): void {
  const t = deliveryTimers.get(id);
  if (t) clearTimeout(t);
  deliveryTimers.delete(id);
}

export function scheduleDelivery(id: number): void {
  if (deliveryTimers.has(id)) return;
  const timer = setTimeout(() => {
    deliveryTimers.delete(id);
    exclusive(async () => {
      const orders = await db.getObject<Order[]>("/orders");
      const order = orders.find((o) => o.id === id);
      if (!order || order.status !== "shipped") return;
      const updated: Order = { ...order, status: "delivered" };
      await db.push(
        "/orders",
        orders.map((o) => (o.id === id ? updated : o)),
      );
      publishOrder(id, "order-status-changed", updated);
    }).catch((e) => console.error("Livraison échouée", e));
  }, DELIVERY_DELAY_MS);
  deliveryTimers.set(id, timer);
}
