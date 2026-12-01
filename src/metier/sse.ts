import type { Response } from "express";

export type SseEvent =
  | "order-created"
  | "order-status-changed"
  | "order-cancelled"
  | "stock-updated";

const orderSubs = new Map<number, Set<Response>>();
const stockSubs = new Set<Response>();

function format(event: SseEvent, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function open(res: Response): void {
  res.status(200).set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();
  res.write(": connected\n\n");
}

export function subscribeOrder(orderId: number, res: Response): void {
  open(res);
  let set = orderSubs.get(orderId);
  if (!set) orderSubs.set(orderId, (set = new Set()));
  set.add(res);
  const ping = setInterval(() => res.write(": ping\n\n"), 25000);
  res.on("close", () => {
    clearInterval(ping);
    set!.delete(res);
    if (set!.size === 0) orderSubs.delete(orderId);
  });
}

export function subscribeStock(res: Response): void {
  open(res);
  stockSubs.add(res);
  const ping = setInterval(() => res.write(": ping\n\n"), 25000);
  res.on("close", () => {
    clearInterval(ping);
    stockSubs.delete(res);
  });
}

export function publishOrder(
  orderId: number,
  event: SseEvent,
  data: unknown,
): void {
  const payload = format(event, data);
  for (const res of orderSubs.get(orderId) ?? []) res.write(payload);
}

export function publishStock(data: unknown): void {
  const payload = format("stock-updated", data);
  for (const res of stockSubs) res.write(payload);
}
