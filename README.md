# tp-web-temps — Contrat d'API REST

Base : `http://localhost:3000`. Format : JSON (`Content-Type: application/json`).
Ids numériques, dates `createdAt` au format ISO 8601.

## Modèles

```ts
type Status = "pending" | "preparing" | "shipped" | "delivered" | "cancelled";
interface User {
  id: number;
  name: string;
}
interface Product {
  id: number;
  name: string;
  stock: number;
}
interface OrderItem {
  productId: number;
  quantity: number;
}
interface Order {
  id: number;
  userId: number;
  items: OrderItem[];
  status: Status;
  createdAt: string;
}
```

## Routes

| Méthode | Route                | Corps                                          | Succès                                             | Erreurs       |
| ------- | -------------------- | ---------------------------------------------- | -------------------------------------------------- | ------------- |
| GET     | `/users`             | –                                              | 200 `User[]`                                       | –             |
| GET     | `/products`          | –                                              | 200 `Product[]`                                    | –             |
| GET     | `/orders`            | –                                              | 200 `Order[]`                                      | –             |
| GET     | `/orders/:id`        | –                                              | 200 `Order`                                        | 400, 404      |
| POST    | `/orders`            | `{ userId, items: [{ productId, quantity }] }` | 201 `Order` (status `preparing`, stock décrémenté) | 400, 404, 409 |
| PATCH   | `/orders/:id/status` | `{ status }`                                   | 200 `Order`                                        | 400, 404, 422 |
| POST    | `/orders/:id/cancel` | –                                              | 200 `Order` (status `cancelled`, stock restitué)   | 400, 404, 422 |
| GET     | `/orders/:id/stream` | –                                              | SSE : événement à chaque changement de statut      | 400, 404      |
| GET     | `/products/stream`   | –                                              | SSE : événement à chaque changement de stock       | –             |

## Transitions de statut autorisées

`pending → preparing → shipped → delivered`

- `pending` ou `preparing` → `cancelled` (via `/cancel`).
- Pas de retour en arrière, pas de saut d'étape.
- `shipped`, `delivered` et `cancelled` ne peuvent plus être annulés.
- `cancelled` est refusé via `PATCH status` (utiliser `/cancel`).

## Erreurs

Format : `{ "error": { "code": string, "message": string } }`

| HTTP | code                 | Cas                                                                                          |
| ---- | -------------------- | -------------------------------------------------------------------------------------------- |
| 400  | `INVALID_INPUT`      | Corps mal formé, id non numérique, quantité ≤ 0 ou non entière, `items` vide, statut inconnu |
| 404  | `NOT_FOUND`          | Commande, utilisateur ou produit inexistant                                                  |
| 409  | `INSUFFICIENT_STOCK` | Stock insuffisant (aucune modification effectuée)                                            |
| 422  | `INVALID_TRANSITION` | Transition de statut interdite ou commande non annulable                                     |

## Exemples

`POST /orders`

```json
{ "userId": 1, "items": [{ "productId": 2, "quantity": 3 }] }
```

→ 201

```json
{
  "id": 1,
  "userId": 1,
  "items": [{ "productId": 2, "quantity": 3 }],
  "status": "preparing",
  "createdAt": "2026-12-01T10:00:00.000Z"
}
```

`PATCH /orders/1/status` `{ "status": "shipped" }` depuis `pending` → 422

```json
{
  "error": {
    "code": "INVALID_TRANSITION",
    "message": "pending -> shipped interdit"
  }
}
```

## Flux temps réel (SSE)

`Content-Type: text/event-stream`. Chaque événement : `data: <JSON>\n\n`

- `/orders/:id/stream` : `Order` complet à la connexion puis à chaque changement.
- `/products/stream` : `Product[]` à la connexion puis à chaque changement de stock.
