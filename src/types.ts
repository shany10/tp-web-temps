export type Status =
  | "pending"
  | "preparing"
  | "shipped"
  | "delivered"
  | "cancelled";

export interface User {
  id: number;
  name: string;
}

export interface Product {
  id: number;
  name: string;
  stock: number;
}

export interface OrderItem {
  productId: number;
  quantity: number;
}

export interface Order {
  id: number;
  userId: number;
  items: OrderItem[];
  status: Status;
  createdAt: string;
}
