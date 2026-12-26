import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// Resolve extensionless relative imports used inside convex/*.ts under Node ESM.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier.startsWith(".") &&
      !/\.[a-z]+$/i.test(specifier) &&
      context.parentURL
    ) {
      const base = resolve(
        dirname(fileURLToPath(context.parentURL)),
        specifier
      );
      for (const ext of [".ts", ".js"]) {
        if (existsSync(base + ext)) {
          return nextResolve(pathToFileURL(base + ext).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const shoppingList = await import("../convex/shoppingList.ts");
const dishes = await import("../convex/dishes.ts");
const stores = await import("../convex/stores.ts");
const ingredients = await import("../convex/ingredients.ts");

type TableName = "stores" | "ingredients" | "dishes" | "shoppingList";

interface MockRow {
  _id: string;
  _creationTime: number;
  [key: string]: unknown;
}

interface ConvexHandler<TArgs, TResult> {
  _handler: (ctx: unknown, args: TArgs) => Promise<TResult>;
}

function invoke<TArgs, TResult>(
  fn: unknown,
  ctx: unknown,
  args: TArgs
): Promise<TResult> {
  return (fn as ConvexHandler<TArgs, TResult>)._handler(ctx, args);
}

const VALID_INDEXES: Record<TableName, ReadonlyArray<string>> = {
  stores: ["by_profile_and_sortOrder"],
  ingredients: ["by_profile_and_store"],
  dishes: ["by_profile"],
  shoppingList: ["by_profile"],
};

function createHouseholdFixture() {
  const profileId = "prof1234";
  const tables: Record<TableName, Array<MockRow>> = {
    stores: [],
    ingredients: [],
    dishes: [],
    shoppingList: [],
  };

  for (let i = 0; i < 8; i++) {
    tables.stores.push({
      _id: `store_${i}`,
      _creationTime: 1000 + i,
      profileId,
      name: `Store ${i}`,
      sortOrder: i,
      color: "#f97352",
      imageId: i < 6 ? `storage_${i}` : undefined,
    });
  }

  for (let i = 0; i < 200; i++) {
    tables.ingredients.push({
      _id: `ing_${i}`,
      _creationTime: 2000 + i,
      profileId,
      name: `Ingredient ${String(i).padStart(3, "0")}`,
      storeId: i < 180 ? `store_${i % 8}` : undefined,
    });
  }

  for (let i = 0; i < 60; i++) {
    const items = [];
    for (let j = 0; j < 8; j++) {
      items.push({
        ingredientId: `ing_${(i * 5 + j) % 200}`,
        quantity: (j % 3) + 1,
      });
    }
    tables.dishes.push({
      _id: `dish_${i}`,
      _creationTime: 3000 + i,
      profileId,
      name: `Dish ${String(i).padStart(2, "0")}`,
      items,
    });
  }

  tables.shoppingList.push({
    _id: "list_1",
    _creationTime: 4000,
    profileId,
    selectedDishes: [0, 1, 2, 3, 4].map((i) => ({
      dishId: `dish_${i}`,
      count: i === 0 ? 2 : 1,
    })),
    manualIngredients: [
      { ingredientId: "ing_190", quantity: 2 },
      { ingredientId: "ing_191", quantity: 1 },
      { ingredientId: "ing_0", quantity: 1 },
    ],
    excludedIngredientIds: ["ing_1", "ing_2"],
    checkedIngredientIds: ["ing_3", "ing_4", "ing_5"],
    miscItems: [
      { id: "m1", name: "Paper towels", storeId: "store_0", checked: false },
      { id: "m2", name: "Dish soap", storeId: "store_1", checked: true },
      { id: "m3", name: "Batteries", storeId: undefined, checked: false },
      { id: "m4", name: "Foil", storeId: "store_0", checked: false },
    ],
  });

  return { profileId, tables };
}

function createMockConvexCtx(tables: Record<TableName, Array<MockRow>>) {
  const stats = {
    queries: 0,
    docsRead: 0,
    gets: 0,
    patches: 0,
    inserts: 0,
    deletes: 0,
    storageUrls: 0,
    storageDeletes: 0,
  };

  const ctx = {
    db: {
      get: (table: TableName, id: string) => {
        stats.gets += 1;
        stats.docsRead += 1;
        return Promise.resolve(tables[table].find((d) => d._id === id) ?? null);
      },
      insert: (table: TableName, doc: Record<string, unknown>) => {
        stats.inserts += 1;
        const _id = `${table}_new_${stats.inserts}`;
        tables[table].push({ _id, _creationTime: Date.now(), ...doc });
        return Promise.resolve(_id);
      },
      patch: (
        table: TableName,
        id: string,
        patch: Record<string, unknown>
      ) => {
        stats.patches += 1;
        const doc = tables[table].find((d) => d._id === id);
        if (doc) Object.assign(doc, patch);
        return Promise.resolve();
      },
      delete: (table: TableName, id: string) => {
        stats.deletes += 1;
        const idx = tables[table].findIndex((d) => d._id === id);
        if (idx !== -1) tables[table].splice(idx, 1);
        return Promise.resolve();
      },
      query: (table: TableName) => {
        stats.queries += 1;
        let rows = [...tables[table]];
        const builder = {
          withIndex: (
            indexName: string,
            cb?: (q: { eq: (field: string, value: unknown) => unknown }) => void
          ) => {
            assert.ok(
              VALID_INDEXES[table].includes(indexName),
              `Unexpected index ${indexName} on table ${table}`
            );
            if (cb) {
              const filters: Array<[string, unknown]> = [];
              const q = {
                eq: (field: string, val: unknown) => {
                  filters.push([field, val]);
                  return q;
                },
              };
              cb(q);
              rows = rows.filter((r) =>
                filters.every(([f, v]) => r[f] === v)
              );
            }
            if (indexName === "by_profile_and_sortOrder") {
              rows.sort(
                (a, b) => Number(a.sortOrder) - Number(b.sortOrder)
              );
            }
            return builder;
          },
          order: (dir: "asc" | "desc") => {
            if (dir === "desc") rows = [...rows].reverse();
            return builder;
          },
          collect: () => {
            stats.docsRead += rows.length;
            return Promise.resolve(rows);
          },
          first: () => {
            if (rows.length > 0) stats.docsRead += 1;
            return Promise.resolve(rows[0] ?? null);
          },
        };
        return builder;
      },
    },
    storage: {
      getUrl: (id: string) => {
        stats.storageUrls += 1;
        return Promise.resolve(
          `https://example.convex.cloud/api/storage/${id}`
        );
      },
      delete: () => {
        stats.storageDeletes += 1;
        return Promise.resolve();
      },
      generateUploadUrl: () => Promise.resolve("https://upload.example.com"),
    },
  };

  return { ctx, stats };
}

describe("Convex shoppingList optimizations", () => {
  it("point-reads only active dishes & ingredients and returns a slim payload", async () => {
    const { profileId, tables } = createHouseholdFixture();
    const { ctx, stats } = createMockConvexCtx(tables);

    const res = await invoke<
      { profileId: string },
      {
        selectedDishes: Array<{
          dish: { _id: string; name: string } | null;
          count: number;
        }>;
        items: Array<{
          ingredientId: string;
          name: string;
          storeId: string | null;
          totalCount: number;
          manualQuantity: number;
          isExcluded: boolean;
          isChecked: boolean;
        }>;
        miscItems: Array<{
          id: string;
          name: string;
          storeId: string | null;
          checked: boolean;
        }>;
        stores: Array<{ _id: string; name: string; sortOrder: number }>;
      }
    >(shoppingList.getAggregated, ctx, { profileId });

    // 1 list + 8 stores + 5 dishes + 30 unique ingredients = 44 reads (down from 269).
    assert.equal(stats.docsRead, 44);
    assert.equal(stats.queries, 2);

    // Payload should remain compact (no duplicate byStore or nested full docs).
    const payloadBytes = Buffer.byteLength(JSON.stringify(res), "utf8");
    assert.ok(
      payloadBytes < 6000,
      `Expected slim payload < 6000 B, got ${payloadBytes} B`
    );

    // Verify aggregation accuracy: ing_0 is in dish_0 (qty 1 * count 2) + manual qty 1 = 3.
    const ing0 = res.items.find((i) => i.ingredientId === "ing_0");
    assert.ok(ing0);
    assert.equal(ing0.totalCount, 3);
    assert.equal(ing0.manualQuantity, 1);

    // Verify excluded and checked flags.
    const ing1 = res.items.find((i) => i.ingredientId === "ing_1");
    assert.equal(ing1?.isExcluded, true);
    const ing3 = res.items.find((i) => i.ingredientId === "ing_3");
    assert.equal(ing3?.isChecked, true);

    // Verify stores are sorted by sortOrder.
    assert.deepEqual(
      res.stores.map((s) => s.sortOrder),
      [0, 1, 2, 3, 4, 5, 6, 7]
    );
  });

  it("short-circuits empty shopping lists with zero dish or ingredient reads", async () => {
    const { profileId, tables } = createHouseholdFixture();
    tables.shoppingList = [];
    const { ctx, stats } = createMockConvexCtx(tables);

    const res = await invoke<
      { profileId: string },
      {
        selectedDishes: Array<unknown>;
        items: Array<unknown>;
        miscItems: Array<unknown>;
        stores: Array<unknown>;
      }
    >(shoppingList.getAggregated, ctx, { profileId });

    assert.equal(stats.docsRead, 8);
    assert.equal(stats.gets, 0);
    assert.equal(res.selectedDishes.length, 0);
    assert.equal(res.items.length, 0);
    assert.equal(res.miscItems.length, 0);
    assert.equal(res.stores.length, 8);
  });

  it("maps dangling store references to null (Other)", async () => {
    const { profileId, tables } = createHouseholdFixture();
    tables.ingredients[0].storeId = "store_deleted";
    tables.shoppingList[0].miscItems = [
      { id: "m_orphan", name: "Soap", storeId: "store_deleted", checked: false },
    ];
    const { ctx } = createMockConvexCtx(tables);

    const res = await invoke<
      { profileId: string },
      {
        items: Array<{ ingredientId: string; storeId: string | null }>;
        miscItems: Array<{ id: string; storeId: string | null }>;
      }
    >(shoppingList.getAggregated, ctx, { profileId });

    assert.equal(
      res.items.find((i) => i.ingredientId === "ing_0")?.storeId,
      null
    );
    assert.equal(res.miscItems[0].storeId, null);
  });

  it("skips no-op database patches in shoppingList mutations", async () => {
    const { profileId, tables } = createHouseholdFixture();
    const { ctx, stats } = createMockConvexCtx(tables);

    await invoke(shoppingList.removeDish, ctx, { profileId, dishId: "dish_59" });
    await invoke(shoppingList.includeIngredient, ctx, {
      profileId,
      ingredientId: "ing_99",
    });
    await invoke(shoppingList.uncheckItem, ctx, {
      profileId,
      ingredientId: "ing_99",
    });
    await invoke(shoppingList.removeMiscItem, ctx, {
      profileId,
      itemId: "nonexistent",
    });
    await invoke(shoppingList.removeManualIngredient, ctx, {
      profileId,
      ingredientId: "ing_99",
    });

    assert.equal(stats.patches, 0);

    await invoke(shoppingList.clear, ctx, { profileId });
    assert.equal(stats.patches, 1);

    // Calling clear again on an already-empty list is a no-op.
    await invoke(shoppingList.clear, ctx, { profileId });
    assert.equal(stats.patches, 1);
  });
});

describe("Convex dishes optimizations", () => {
  it("point-reads only referenced ingredients and returns sorted slim dishes", async () => {
    const { profileId, tables } = createHouseholdFixture();
    // Keep only 3 dishes referencing ~18 unique ingredients out of 200.
    tables.dishes = tables.dishes.slice(0, 3).reverse();
    const { ctx, stats } = createMockConvexCtx(tables);

    const res = await invoke<
      { profileId: string },
      Array<{
        _id: string;
        name: string;
        items: Array<{
          ingredientId: string;
          quantity: number;
          ingredientName?: string;
        }>;
      }>
    >(dishes.listWithIngredients, ctx, { profileId });

    assert.deepEqual(
      res.map((d) => d.name),
      ["Dish 00", "Dish 01", "Dish 02"]
    );
    assert.equal(res[0].items[0].ingredientName, "Ingredient 000");
    // 3 dishes + 18 unique ingredients = 21 reads (instead of 203).
    assert.equal(stats.docsRead, 21);
  });

  it("skips ingredient reads entirely when profile has no dishes", async () => {
    const { profileId, tables } = createHouseholdFixture();
    tables.dishes = [];
    const { ctx, stats } = createMockConvexCtx(tables);

    const res = await invoke<{ profileId: string }, Array<unknown>>(
      dishes.listWithIngredients,
      ctx,
      { profileId }
    );
    assert.deepEqual(res, []);
    assert.equal(stats.docsRead, 0);
    assert.equal(stats.gets, 0);
  });
});

describe("Convex stores optimizations", () => {
  it("listSummary skips storage URL generation", async () => {
    const { profileId, tables } = createHouseholdFixture();
    const { ctx, stats } = createMockConvexCtx(tables);

    const res = await invoke<
      { profileId: string },
      Array<{ _id: string; sortOrder: number }>
    >(stores.listSummary, ctx, { profileId });

    assert.equal(res.length, 8);
    assert.equal(stats.storageUrls, 0);
    assert.deepEqual(
      res.map((s) => s.sortOrder),
      [0, 1, 2, 3, 4, 5, 6, 7]
    );
  });

  it("listWithCounts computes accurate counts server-side in one query", async () => {
    const { profileId, tables } = createHouseholdFixture();
    const { ctx, stats } = createMockConvexCtx(tables);

    const res = await invoke<
      { profileId: string },
      Array<{ _id: string; ingredientCount: number; imageUrl: string | null }>
    >(stores.listWithCounts, ctx, { profileId });

    assert.equal(res.length, 8);
    assert.equal(res[0].ingredientCount, 23);
    assert.equal(res[7].ingredientCount, 22);
    assert.equal(stats.storageUrls, 6);
    assert.ok(res[0].imageUrl?.includes("storage_0"));
    assert.equal(res[7].imageUrl, null);
  });

  it("create reads only the single highest-order store via index", async () => {
    const { profileId, tables } = createHouseholdFixture();
    const { ctx, stats } = createMockConvexCtx(tables);

    const newId = await invoke<
      { profileId: string; name: string },
      string
    >(stores.create, ctx, { profileId, name: "Aldi" });

    assert.equal(stats.docsRead, 1);
    const inserted = tables.stores.find((s) => s._id === newId);
    assert.equal(inserted?.sortOrder, 8);
  });

  it("remove uses by_profile_and_store index instead of scanning all ingredients", async () => {
    const { profileId, tables } = createHouseholdFixture();
    const { ctx, stats } = createMockConvexCtx(tables);

    await invoke(stores.remove, ctx, { profileId, id: "store_0" });

    // 1 store get + 23 ingredients in store_0 = 24 reads (down from 201).
    assert.equal(stats.docsRead, 24);
    assert.equal(stats.patches, 23);
    assert.equal(stats.storageDeletes, 1);
    assert.equal(stats.deletes, 1);
    assert.equal(
      tables.ingredients.filter((i) => i.storeId === "store_0").length,
      0
    );
  });

  it("reorder patches only stores whose sortOrder changed", async () => {
    const { tables } = createHouseholdFixture();
    const { ctx, stats } = createMockConvexCtx(tables);

    await invoke(stores.reorder, ctx, {
      orderedIds: [
        "store_1",
        "store_0",
        "store_2",
        "store_3",
        "store_4",
        "store_5",
        "store_6",
        "store_7",
      ],
    });

    assert.equal(stats.patches, 2);
    assert.equal(
      tables.stores.find((s) => s._id === "store_1")?.sortOrder,
      0
    );
    assert.equal(
      tables.stores.find((s) => s._id === "store_0")?.sortOrder,
      1
    );

    // Repeating same order performs zero patches.
    const beforePatches = stats.patches;
    await invoke(stores.reorder, ctx, {
      orderedIds: [
        "store_1",
        "store_0",
        "store_2",
        "store_3",
        "store_4",
        "store_5",
        "store_6",
        "store_7",
      ],
    });
    assert.equal(stats.patches, beforePatches);
  });
});

describe("Convex ingredients mutations", () => {
  it("enforces case-insensitive uniqueness and cleans dishes on remove", async () => {
    const { profileId, tables } = createHouseholdFixture();
    const { ctx } = createMockConvexCtx(tables);

    await assert.rejects(
      () =>
        invoke(ingredients.create, ctx, {
          profileId,
          name: "  ingredient 000  ",
        }),
      /already exists/
    );

    await invoke(ingredients.remove, ctx, { profileId, id: "ing_0" });
    assert.equal(
      tables.ingredients.some((i) => i._id === "ing_0"),
      false
    );
    for (const dish of tables.dishes) {
      const items = dish.items as Array<{ ingredientId: string }>;
      assert.equal(
        items.some((item) => item.ingredientId === "ing_0"),
        false
      );
    }
  });
});
