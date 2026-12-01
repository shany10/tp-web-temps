# tp-web-temps — API de commandes avec suivi temps réel# tp-web-temps — Contrat d'API REST



Dépôt Git : https://github.com/shany10/tp-web-tempsBase : `http://localhost:3000`. Format : JSON (`Content-Type: application/json`).

Ids numériques, dates `createdAt` au format ISO 8601.

## Lancement avec Docker

## Modèles

```bash

docker compose up --build -d   # construit et démarre sur http://localhost:3000```ts

docker compose logs -f app     # logstype Status = "pending" | "preparing" | "shipped" | "delivered" | "cancelled";

docker compose down            # arrêt (la base est conservée dans le volume db-data)interface User {

```  id: number;

  name: string;

- Interface : `http://localhost:3000/` et `http://localhost:3000/suivi.html`}

- `node_modules` est exclu du dépôt (`.gitignore`) et du contexte Docker (`.dockerignore`).interface Product {

  id: number;

## Modèles  name: string;

  stock: number;

```ts}

type Status = "pending" | "preparing" | "shipped" | "delivered" | "cancelled";interface OrderItem {

interface Order { id: number; userId: number; items: { productId: number; quantity: number }[]; status: Status; createdAt: string }  productId: number;

interface Product { id: number; name: string; stock: number }  quantity: number;

```}

interface Order {

## Routes  id: number;

  userId: number;

Base : `http://localhost:3000`, JSON.  items: OrderItem[];

  status: Status;

### POST `/orders`  createdAt: string;

}

- Corps : `{ "userId": 1, "items": [{ "productId": 2, "quantity": 3 }] }````

- 201 : `Order` (stock décrémenté).

- Erreurs : 400 `INVALID_INPUT` (corps mal formé, `items` vide, quantité ≤ 0 ou non entière) ; 404 `NOT_FOUND` (utilisateur ou produit) ; 409 `INSUFFICIENT_STOCK` (aucune modification).## Routes



### GET `/orders/:id`| Méthode | Route                | Corps                                          | Succès                                             | Erreurs       |

| ------- | -------------------- | ---------------------------------------------- | -------------------------------------------------- | ------------- |

- Corps : aucun. 200 : `Order`.| GET     | `/users`             | –                                              | 200 `User[]`                                       | –             |

- Erreurs : 400 `INVALID_INPUT` (id non numérique) ; 404 `NOT_FOUND`.| GET     | `/products`          | –                                              | 200 `Product[]`                                    | –             |

| GET     | `/orders`            | –                                              | 200 `Order[]`                                      | –             |

### PATCH `/orders/:id/status`| GET     | `/orders/:id`        | –                                              | 200 `Order`                                        | 400, 404      |

| POST    | `/orders`            | `{ userId, items: [{ productId, quantity }] }` | 201 `Order` (status `preparing`, stock décrémenté) | 400, 404, 409 |

- Corps : `{ "status": "shipped" }`. 200 : `Order` mis à jour.| PATCH   | `/orders/:id/status` | `{ status }`                                   | 200 `Order`                                        | 400, 404, 422 |

- `{ "status": "cancelled" }` annule la commande et restitue le stock.| POST    | `/orders/:id/cancel` | –                                              | 200 `Order` (status `cancelled`, stock restitué)   | 400, 404, 422 |

- Passer à `shipped` programme une livraison automatique (`delivered`) après 20 s.| GET     | `/orders/:id/stream` | –                                              | SSE : événement à chaque changement de statut      | 400, 404      |

- Erreurs : 400 `INVALID_INPUT` (id ou statut inconnu) ; 404 `NOT_FOUND` ; 422 `INVALID_TRANSITION`.| GET     | `/products/stream`   | –                                              | SSE : événement à chaque changement de stock       | –             |



Transitions : `pending → preparing → shipped → delivered` ; `pending`/`preparing` → `cancelled`. Pas de retour en arrière ni de saut.## Transitions de statut autorisées



### GET `/orders/:id/events` (SSE)`pending → preparing → shipped → delivered`



Flux du statut d'une commande. 400 si id invalide.- `pending` ou `preparing` → `cancelled` (via `/cancel`).

- Pas de retour en arrière, pas de saut d'étape.

### GET `/orders/stock/events` (SSE)- `shipped`, `delivered` et `cancelled` ne peuvent plus être annulés.

- `cancelled` est refusé via `PATCH status` (utiliser `/cancel`).

Flux des changements de stock.

## Erreurs

### Format des erreurs

Format : `{ "error": { "code": string, "message": string } }`

`{ "error": { "code": string, "message": string } }`

| HTTP | code                 | Cas                                                                                          |

| HTTP | code                 || ---- | -------------------- | -------------------------------------------------------------------------------------------- |

| ---- | -------------------- || 400  | `INVALID_INPUT`      | Corps mal formé, id non numérique, quantité ≤ 0 ou non entière, `items` vide, statut inconnu |

| 400  | `INVALID_INPUT`      || 404  | `NOT_FOUND`          | Commande, utilisateur ou produit inexistant                                                  |

| 404  | `NOT_FOUND`          || 409  | `INSUFFICIENT_STOCK` | Stock insuffisant (aucune modification effectuée)                                            |

| 409  | `INSUFFICIENT_STOCK` || 422  | `INVALID_TRANSITION` | Transition de statut interdite ou commande non annulable                                     |

| 422  | `INVALID_TRANSITION` |

## Exemples

## Événements SSE

`POST /orders`

`Content-Type: text/event-stream`. Format : `id: <n>\nevent: <nom>\ndata: <JSON>\n\n`.

Le serveur envoie `retry: 5000`, un commentaire `: ping` toutes les 15 s, et gère `Last-Event-ID` (rejeu des 100 derniers événements d'une commande).```json

{ "userId": 1, "items": [{ "productId": 2, "quantity": 3 }] }

| Événement              | Flux     | Contenu (`data`)                                |```

| ---------------------- | -------- | ----------------------------------------------- |

| `order-created`        | commande | `Order` complet                                 |→ 201

| `order-status-changed` | commande | `Order` complet avec le nouveau statut          |

| `order-cancelled`      | commande | `Order` complet (`status: "cancelled"`)         |```json

| `stock-updated`        | stock    | `Product[]` des produits dont le stock a changé |{

  "id": 1,

Le flux d'une commande est fermé par le serveur après `delivered` ou `cancelled`.  "userId": 1,

  "items": [{ "productId": 2, "quantity": 3 }],

## État des fonctionnalités  "status": "preparing",

  "createdAt": "2026-12-01T10:00:00.000Z"

> Les intitulés F/B sont à rapprocher de l'énoncé du TP ; l'état reflète le code réel.}

```

| Id    | Fonctionnalité                                   | État    |

| ----- | ------------------------------------------------ | ------- |`PATCH /orders/1/status` `{ "status": "shipped" }` depuis `pending` → 422

| F1    | Modèles et base de données (`data/db.json`)      | Terminé |

| F2    | Création de commande (`POST /orders`)            | Terminé |```json

| F3    | Consultation d'une commande (`GET /orders/:id`)  | Terminé |{

| F4    | Validation des entrées                           | Terminé |  "error": {

| F5    | Gestion du stock                                 | Terminé |    "code": "INVALID_TRANSITION",

| F6    | Transitions de statut                            | Terminé |    "message": "pending -> shipped interdit"

| F7    | Annulation avec restitution du stock             | Terminé (via PATCH `cancelled`) |  }

| F8    | Flux SSE d'une commande                          | Terminé |}

| F9    | Page de suivi (`suivi.html`)                     | Terminé |```

| F10   | Tests (`src/tests`)                              | Terminé |

| B1–B4 | Livraison automatique, flux de stock SSE, `Last-Event-ID`, keep-alive | Terminé |## Flux temps réel (SSE)



Non implémentés : `GET /users`, `GET /products`, `GET /orders`, `POST /orders/:id/cancel`.`Content-Type: text/event-stream`. Chaque événement : `data: <JSON>\n\n`



## Rendu- `/orders/:id/stream` : `Order` complet à la connexion puis à chaque changement.

- `/products/stream` : `Product[]` à la connexion puis à chaque changement de stock.

```bash
git archive --format=zip -o rendu.zip HEAD   # exclut .git et node_modules
unzip rendu.zip -d /tmp/rendu && cd /tmp/rendu && docker compose up --build -d
```
