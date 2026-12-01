import type { Response } from "express";

export type SseEvent =
  | "order-created"
  | "order-status-changed"
  | "order-cancelled"
  | "stock-updated";

const orderSubs = new Map<number, Set<Response>>();
const stockSubs = new Set<Response>();

const RETRY_MS = 5000;
const KEEPALIVE_MS = 15000;
const MAX_HISTORY = 100;

let nextId = 1;
const history = new Map<number, { id: number; payload: string }[]>();

function format(event: SseEvent, data: unknown, id?: number): string {
  const idLine = id !== undefined ? `id: ${id}\n` : "";
  return `${idLine}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function open(res: Response): void {
  res.status(200).set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders();
  res.write(`retry: ${RETRY_MS}\n\n`);
  res.write(": connected\n\n");
}

export function subscribeOrder(
  orderId: number,
  res: Response,
  lastEventId?: string,
  finished = false,
): void {
  open(res);

  const last = Number(lastEventId);
  if (lastEventId !== undefined && Number.isFinite(last)) {
    for (const h of history.get(orderId) ?? [])
      if (h.id > last) res.write(h.payload);
  }

  if (finished) {
    res.end();
    return;
  }
  let set = orderSubs.get(orderId);
  if (!set) orderSubs.set(orderId, (set = new Set()));
  set.add(res);
  const ping = setInterval(() => res.write(": ping\n\n"), KEEPALIVE_MS);
  res.on("close", () => {
    clearInterval(ping);
    set!.delete(res);
    if (set!.size === 0) orderSubs.delete(orderId);
  });
}

export function subscribeStock(res: Response): void {
  open(res);
  stockSubs.add(res);
  const ping = setInterval(() => res.write(": ping\n\n"), KEEPALIVE_MS);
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
  const id = nextId++;
  const payload = format(event, data, id);
  let list = history.get(orderId);
  if (!list) history.set(orderId, (list = []));
  list.push({ id, payload });
  if (list.length > MAX_HISTORY) list.shift();
  const subs = orderSubs.get(orderId);
  for (const res of subs ?? []) res.write(payload);

  const status = (data as { status?: string } | null)?.status;
  if (subs && (status === "delivered" || status === "cancelled")) {
    for (const res of [...subs]) res.end();
  }
}

export function publishStock(data: unknown): void {
  const payload = format("stock-updated", data);
  for (const res of stockSubs) res.write(payload);
}
