import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { isPositiveInt, parseBody } from "../metier/validation";
import { ApiError } from "../metier/errors";
import {
  aggregateItems,
  assertTransition,
  checkStock,
  decrementStock,
  nextOrderId,
  parseStatus,
  restoreStock,
} from "../metier/rules";
import type { Order, Product } from "../types";

const products: Product[] = [
  { id: 1, name: "A", stock: 5 },
  { id: 2, name: "B", stock: 1 },
];

const isApi = (status: number, code: string) => (e: unknown) =>
  e instanceof ApiError && e.status === status && e.code === code;

describe("validation", () => {
  test("isPositiveInt", () => {
    assert.equal(isPositiveInt(1), true);
    for (const v of [0, -1, 1.5, "1", null, undefined, NaN])
      assert.equal(isPositiveInt(v), false);
  });

  test("parseBody valide", () => {
    assert.deepEqual(
      parseBody({ userId: 1, items: [{ productId: 2, quantity: 3 }] }),
      { userId: 1, items: [{ productId: 2, quantity: 3 }] },
    );
  });

  test("parseBody invalide", () => {
    const bad = [
      null,
      "x",
      {},
      { userId: 0, items: [{ productId: 1, quantity: 1 }] },
      { userId: 1, items: [] },
      { userId: 1, items: "x" },
      { userId: 1, items: [null] },
      { userId: 1, items: [{ productId: 0, quantity: 1 }] },
      { userId: 1, items: [{ productId: 1, quantity: 0 }] },
    ];
    for (const b of bad)
      assert.throws(() => parseBody(b), isApi(400, "INVALID_INPUT"));
  });
});

describe("aggregateItems", () => {
  test("additionne les quantités d'un même produit", () => {
    const m = aggregateItems([
      { productId: 1, quantity: 2 },
      { productId: 1, quantity: 3 },
      { productId: 2, quantity: 1 },
    ]);
    assert.equal(m.get(1), 5);
    assert.equal(m.get(2), 1);
  });
});

describe("checkStock", () => {
  test("ok si stock suffisant", () => {
    assert.doesNotThrow(() => checkStock(products, new Map([[1, 5]])));
  });
  test("404 produit inconnu", () => {
    assert.throws(
      () => checkStock(products, new Map([[99, 1]])),
      isApi(404, "NOT_FOUND"),
    );
  });
  test("409 stock insuffisant", () => {
    assert.throws(
      () => checkStock(products, new Map([[2, 2]])),
      isApi(409, "INSUFFICIENT_STOCK"),
    );
  });
});

describe("decrementStock / restoreStock", () => {
  test("décrémente sans muter l'original", () => {
    const res = decrementStock(products, new Map([[1, 2]]));
    assert.equal(res[0]?.stock, 3);
    assert.equal(res[1]?.stock, 1);
    assert.equal(products[0]?.stock, 5);
  });
  test("restaure le stock", () => {
    const res = restoreStock(products, [
      { productId: 1, quantity: 2 },
      { productId: 1, quantity: 1 },
    ]);
    assert.equal(res[0]?.stock, 8);
    assert.equal(res[1]?.stock, 1);
  });
});

describe("nextOrderId", () => {
  test("1 si vide", () => assert.equal(nextOrderId([]), 1));
  test("max + 1", () => {
    const orders = [{ id: 3 }, { id: 7 }, { id: 2 }] as Order[];
    assert.equal(nextOrderId(orders), 8);
  });
});

describe("parseStatus", () => {
  test("statut valide", () =>
    assert.equal(parseStatus({ status: "shipped" }), "shipped"));
  test("statut invalide", () => {
    for (const b of [{ status: "foo" }, { status: 1 }, {}, null, undefined])
      assert.throws(() => parseStatus(b), isApi(400, "INVALID_INPUT"));
  });
});

describe("assertTransition", () => {
  test("transitions valides", () => {
    assert.doesNotThrow(() => assertTransition("preparing", "shipped"));
    assert.doesNotThrow(() => assertTransition("shipped", "delivered"));
    assert.doesNotThrow(() => assertTransition("preparing", "cancelled"));
  });
  test("transitions interdites", () => {
    const bad: [Order["status"], Order["status"]][] = [
      ["preparing", "delivered"],
      ["shipped", "preparing"],
      ["delivered", "shipped"],
      ["cancelled", "preparing"],
    ];
    for (const [a, b] of bad)
      assert.throws(() => assertTransition(a, b), isApi(409, "INVALID_TRANSITION"));
  });
  test("annulation impossible hors preparing", () => {
    assert.throws(
      () => assertTransition("shipped", "cancelled"),
      isApi(409, "INVALID_TRANSITION"),
    );
  });
});
