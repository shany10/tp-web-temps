import { JsonDB, Config } from "node-json-db";
import type { User, Product, Order } from "./types";

export const db = new JsonDB(
  new Config(process.env.DB_FILE ?? "data/db", true, true, "/"),
);

async function initPath<T>(path: string, defaults: T): Promise<void> {
  if (!(await db.exists(path))) {
    await db.push(path, defaults);
  }
}

export async function initDb(): Promise<void> {
  const users: User[] = [
    { id: 1, name: "Alice" },
    { id: 2, name: "Bob" },
  ];
  const products: Product[] = [
    { id: 1, name: "Clavier", stock: 10 },
    { id: 2, name: "Souris", stock: 25 },
    { id: 3, name: "Écran", stock: 5 },
  ];
  const orders: Order[] = [];

  await initPath("/users", users);
  await initPath("/products", products);
  await initPath("/orders", orders);
}
