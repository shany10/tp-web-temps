import type { OrderItem } from "../types";
import { ApiError } from "./errors";

export function isPositiveInt(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v > 0;
}

export function parseBody(body: unknown): {
  userId: number;
  items: OrderItem[];
} {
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
