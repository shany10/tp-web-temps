import express from "express";
import path from "path";
import { initDb } from "./db";
import { ordersRouter } from "./routes/orders";

const app = express();
app.use(express.json());
app.use("/orders", ordersRouter);
app.use(express.static(path.join(__dirname, "..", "public")));

const port = process.env.PORT ?? 3000;
initDb().then(() => {
  app.listen(port, () => console.log(`Serveur sur http://localhost:${port}`));
});
