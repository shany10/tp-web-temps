import { Router } from "express";
import { subscribeOrder, subscribeStock } from "../metier/sse";
import { sendError, ApiError } from "../metier/errors";
import { db } from "../db";
import type { Order } from "../types";
import { exclusive, createOrder, updateStatus } from "../metier/orderService";

export const ordersRouter = Router();

ordersRouter.get("/stock/events", (_req, res) => {
  subscribeStock(res);
});

ordersRouter.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0)
      throw new ApiError(400, "INVALID_INPUT", "id invalide");
    const orders = await db.getObject<Order[]>("/orders");
    const order = orders.find((o) => o.id === id);
    if (!order)
      throw new ApiError(404, "NOT_FOUND", `Commande ${id} introuvable`);
    res.json(order);
  } catch (err) {
    sendError(res, err);
  }
});

ordersRouter.get("/:id/events", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "INVALID_INPUT", message: "id invalide" });
    return;
  }
  const orders = await db.getObject<Order[]>("/orders");
  const order = orders.find((o) => o.id === id);
  const finished =
    order?.status === "delivered" || order?.status === "cancelled";
  const lastEventId = req.header("Last-Event-ID");
  subscribeOrder(id, res, lastEventId, finished);
});

ordersRouter.patch("/:id/status", async (req, res) => {
  try {
    res.json(await exclusive(() => updateStatus(req.params.id, req.body)));
  } catch (err) {
    sendError(res, err);
  }
});

ordersRouter.post("/", async (req, res) => {
  try {
    const order = await exclusive(() => createOrder(req.body));
    res.status(201).json(order);
  } catch (err) {
    sendError(res, err);
  }
});
