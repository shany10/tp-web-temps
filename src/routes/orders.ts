import { Router } from "express";
import { subscribeOrder, subscribeStock } from "../metier/sse";
import { sendError } from "../metier/errors";
import { exclusive, createOrder, updateStatus } from "../metier/orderService";

export const ordersRouter = Router();

ordersRouter.get("/stock/events", (_req, res) => {
  subscribeStock(res);
});

ordersRouter.get("/:id/events", (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "INVALID_INPUT", message: "id invalide" });
    return;
  }
  subscribeOrder(id, res);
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
