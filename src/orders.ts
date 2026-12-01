import { Router, Response } from "express";
import { db } from "./db";
import type { User, Product, Order, OrderItem } from "./types";

export const ordersRouter = Router();

class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

function sendError(res: Response, err: unknown): void {
  if (err instanceof ApiError) {
    res
      .status(err.status)
      .json({ error: { code: err.code, message: err.message } });
    return;
  }
  console.error(err);
  res
    .status(500)
    .json({ error: { code: "INTERNAL", message: "Erreur interne" } });
}

function isPositiveInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0;
}

function parseBody(body: unknown): { userId: number; items: OrderItem[] } {
  const invalid = (m: string) => new ApiError(400, "INVALID_INPUT", m);
  if (typeof body !== "object" || body === null)
    throw invalid("Corps invalide");
  const { userId, items } = body as Record<string, unknown>;
  if (!isPositiveInt(userId)) throw invalid("userId invalide");
  if (!Array.isArray(items) || items.length === 0)
    throw invalid("items doit être un tableau non vide");
  const parsed: OrderItem[] = items.map((it: unknown) => {
    if (typeof it !== "object" || it === null) throw invalid("item invalide");
    const { productId, quantity } = it as Record<string, unknown>;
    if (!isPositiveInt(productId)) throw invalid("productId invalide");
    if (!isPositiveInt(quantity))
      throw invalid("quantity doit être un entier > 0");
    return { productId, quantity };
  });
  return { userId, items: parsed };
}

let queue: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function createOrder(body: unknown): Promise<Order> {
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
  return order;
}

ordersRouter.post("/", async (req, res) => {
  try {
    const order = await exclusive(() => createOrder(req.body));
    res.status(201).json(order);
  } catch (err) {
    sendError(res, err);
  }
});
