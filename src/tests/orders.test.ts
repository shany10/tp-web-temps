import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "tp-db-"));
process.env.DB_FILE = path.join(tmp, "db");

let server: Server;
let base = "";

before(async () => {
  const express = (await import("express")).default;
  const { initDb } = await import("../db");
  const { ordersRouter } = await import("../routes/orders");
  await initDb();
  const app = express();
  app.use(express.json());
  app.use("/orders", ordersRouter);
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => resolve());
  });
  const addr = server.address();
  if (addr && typeof addr === "object") base = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  fs.rmSync(tmp, { recursive: true, force: true });
});

const post = (body: unknown) =>
  fetch(`${base}/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const patch = (id: number | string, status: unknown) =>
  fetch(`${base}/orders/${id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status }),
  });

async function readEvents(
  url: string,
  count: number,
  trigger: () => Promise<unknown>,
) {
  const ctrl = new AbortController();
  const res = await fetch(url, { signal: ctrl.signal });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /text\/event-stream/);
  assert.match(res.headers.get("cache-control") ?? "", /no-cache/);
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  await trigger();
  let buf = "";
  const timer = setTimeout(() => ctrl.abort(), 1500);
  try {
    while ((buf.match(/\n\n/g) ?? []).length < count + 1) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value);
    }
  } catch {
  } finally {
    clearTimeout(timer);
    ctrl.abort();
  }
  return buf
    .split("\n\n")
    .map((b) => b.split("\n").find((l) => l.startsWith("event:")))
    .filter((l): l is string => !!l)
    .map((l) => l.slice(7));
}

test("POST /orders crée une commande (201)", async () => {
  const res = await post({ userId: 1, items: [{ productId: 1, quantity: 2 }] });
  assert.equal(res.status, 201);
  const order = (await res.json()) as { id: number; status: string };
  assert.equal(order.status, "preparing");
});

test("POST /orders refuse un corps invalide (400)", async () => {
  assert.equal((await post({})).status, 400);
  assert.equal((await post({ userId: 1, items: [] })).status, 400);
  assert.equal(
    (await post({ userId: 1, items: [{ productId: 1, quantity: 0 }] })).status,
    400,
  );
});

test("POST /orders utilisateur ou produit inconnu (404)", async () => {
  assert.equal(
    (await post({ userId: 99, items: [{ productId: 1, quantity: 1 }] })).status,
    404,
  );
  assert.equal(
    (await post({ userId: 1, items: [{ productId: 99, quantity: 1 }] })).status,
    404,
  );
});

test("POST /orders stock insuffisant (409)", async () => {
  const res = await post({
    userId: 1,
    items: [{ productId: 3, quantity: 999 }],
  });
  assert.equal(res.status, 409);
});

test("PATCH status : transitions valides puis interdites", async () => {
  const { id } = (await (
    await post({ userId: 2, items: [{ productId: 2, quantity: 1 }] })
  ).json()) as { id: number };

  assert.equal((await patch(id, "delivered")).status, 409);
  assert.equal((await patch(id, "shipped")).status, 200);
  assert.equal((await patch(id, "delivered")).status, 200);
  assert.equal((await patch(id, "cancelled")).status, 409);
});

test("PATCH status : erreurs 400 et 404", async () => {
  assert.equal((await patch("abc", "shipped")).status, 400);
  assert.equal((await patch(1, "inconnu")).status, 400);
  assert.equal((await patch(9999, "shipped")).status, 404);
});

test("annulation depuis preparing (200) puis impossible (409)", async () => {
  const { id } = (await (
    await post({ userId: 1, items: [{ productId: 2, quantity: 1 }] })
  ).json()) as { id: number };
  assert.equal((await patch(id, "cancelled")).status, 200);
  assert.equal((await patch(id, "cancelled")).status, 409);
});

test("SSE : id invalide (400)", async () => {
  const res = await fetch(`${base}/orders/abc/events`);
  assert.equal(res.status, 400);
});

test("SSE : un abonné ne reçoit que les événements de sa commande", async () => {
  const a = (await (
    await post({ userId: 1, items: [{ productId: 2, quantity: 1 }] })
  ).json()) as { id: number };
  const b = (await (
    await post({ userId: 1, items: [{ productId: 2, quantity: 1 }] })
  ).json()) as { id: number };

  const events = await readEvents(
    `${base}/orders/${a.id}/events`,
    1,
    async () => {
      await patch(b.id, "shipped");
      await patch(a.id, "shipped");
    },
  );
  assert.deepEqual(events, ["order-status-changed"]);
});

test("SSE : order-cancelled sur le flux de la commande", async () => {
  const a = (await (
    await post({ userId: 1, items: [{ productId: 2, quantity: 1 }] })
  ).json()) as { id: number };
  const events = await readEvents(`${base}/orders/${a.id}/events`, 1, () =>
    patch(a.id, "cancelled"),
  );
  assert.deepEqual(events, ["order-cancelled"]);
});

test("SSE : flux de stock distinct", async () => {
  const events = await readEvents(`${base}/orders/stock/events`, 1, () =>
    post({ userId: 1, items: [{ productId: 2, quantity: 1 }] }),
  );
  assert.deepEqual(events, ["stock-updated"]);
});
