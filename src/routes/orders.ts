import { Router } from "express";
import { sendError } from "../metier/errors";
import { exclusive, createOrder, updateStatus } from "../metier/orderService";

export const ordersRouter = Router();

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
