import { db } from "./db";
import type { User, Product, Order } from "./types";

async function seed(): Promise<void> {
  const users: User[] = [
    { id: 1, name: "Alice" },
    { id: 2, name: "Bob" },
    { id: 3, name: "Chloé" },
  ];
  const products: Product[] = [
    { id: 1, name: "Clavier", stock: 10 },
    { id: 2, name: "Souris", stock: 25 },
    { id: 3, name: "Écran", stock: 5 },
    { id: 4, name: "Webcam", stock: 0 },
  ];
  const orders: Order[] = [];

  await db.push("/users", users);
  await db.push("/products", products);
  await db.push("/orders", orders);
  console.log(
    `Seed OK : ${users.length} utilisateurs, ${products.length} produits, ${orders.length} commandes`,
  );
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
