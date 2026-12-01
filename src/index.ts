import express from "express";
import path from "path";
import { db, initDb } from "./db";
import { ordersRouter } from "./routes/orders";

const app = express();
app.use(express.json());
app.use("/orders", ordersRouter);
app.get("/users", async (_req, res) => {
  res.json(await db.getObject("/users"));
});
app.get("/products", async (_req, res) => {
  res.json(await db.getObject("/products"));
});
app.use(express.static(path.join(__dirname, "..", "public")));

const port = process.env.PORT ?? 3000;
initDb().then(() => {
  app.listen(port, () => console.log(`Serveur sur http://localhost:${port}`));
});
