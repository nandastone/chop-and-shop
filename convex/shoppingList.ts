import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

// Default empty list for queries when no list exists yet.
const emptyList = {
  selectedDishes: [] as Array<{ dishId: Id<"dishes">; count: number }>,
  manualIngredients: [] as Array<{
    ingredientId: Id<"ingredients">;
    quantity: number;
  }>,
  excludedIngredientIds: [] as Array<Id<"ingredients">>,
  checkedIngredientIds: [] as Array<Id<"ingredients">>,
  miscItems: [] as Array<{
    id: string;
    name: string;
    storeId?: Id<"stores">;
    checked: boolean;
  }>,
};

// Get the shopping list for reading (queries).
async function getListForRead(ctx: QueryCtx, profileId: string) {
  const existing = await ctx.db
    .query("shoppingList")
    .withIndex("by_profile", (q) => q.eq("profileId", profileId))
    .first();
  return existing || { _id: null, profileId, ...emptyList };
}

// Get or create the shopping list for writing (mutations).
async function getOrCreateList(
  ctx: MutationCtx,
  profileId: string
): Promise<Doc<"shoppingList">> {
  const existing = await ctx.db
    .query("shoppingList")
    .withIndex("by_profile", (q) => q.eq("profileId", profileId))
    .first();
  if (existing) return existing;

  const id = await ctx.db.insert("shoppingList", {
    profileId,
    selectedDishes: [],
    manualIngredients: [],
    excludedIngredientIds: [],
    checkedIngredientIds: [],
    miscItems: [],
  });
  const created = await ctx.db.get("shoppingList", id);
  if (!created) {
    throw new Error("Failed to create shopping list");
  }
  return created;
}

// Get the current shopping list.
export const get = query({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    return await getListForRead(ctx, args.profileId);
  },
});

// Get the aggregated shopping list with point-reads and a normalized slim payload.
export const getAggregated = query({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    const [list, stores] = await Promise.all([
      getListForRead(ctx, args.profileId),
      ctx.db
        .query("stores")
        .withIndex("by_profile_and_sortOrder", (q) =>
          q.eq("profileId", args.profileId)
        )
        .collect(),
    ]);

    const slimStores = stores.map((s) => ({
      _id: s._id,
      name: s.name,
      sortOrder: s.sortOrder,
      color: s.color,
    }));

    const manualIngredients = list.manualIngredients ?? [];

    // Early return when the list is empty — skip all dish and ingredient reads.
    if (
      list.selectedDishes.length === 0 &&
      manualIngredients.length === 0 &&
      list.miscItems.length === 0
    ) {
      return {
        selectedDishes: [] as Array<{
          dish: { _id: Id<"dishes">; name: string } | null;
          count: number;
        }>,
        items: [] as Array<{
          ingredientId: Id<"ingredients">;
          name: string;
          storeId: Id<"stores"> | null;
          totalCount: number;
          manualQuantity: number;
          isExcluded: boolean;
          isChecked: boolean;
        }>,
        miscItems: [] as Array<{
          id: string;
          name: string;
          storeId: Id<"stores"> | null;
          checked: boolean;
        }>,
        stores: slimStores,
      };
    }

    // Wave 2: point-read only selected dishes and manual ingredients in parallel.
    const uniqueDishIds = Array.from(
      new Set(list.selectedDishes.map((d) => d.dishId))
    );
    const uniqueManualIngredientIds = Array.from(
      new Set(manualIngredients.map((i) => i.ingredientId))
    );

    const [dishDocs, manualIngredientDocs] = await Promise.all([
      Promise.all(uniqueDishIds.map((id) => ctx.db.get("dishes", id))),
      Promise.all(
        uniqueManualIngredientIds.map((id) => ctx.db.get("ingredients", id))
      ),
    ]);

    const dishMap = new Map<Id<"dishes">, Doc<"dishes">>();
    for (let i = 0; i < uniqueDishIds.length; i++) {
      const doc = dishDocs[i];
      if (doc) dishMap.set(uniqueDishIds[i], doc);
    }

    const ingredientMap = new Map<Id<"ingredients">, Doc<"ingredients">>();
    for (let i = 0; i < uniqueManualIngredientIds.length; i++) {
      const doc = manualIngredientDocs[i];
      if (doc) ingredientMap.set(uniqueManualIngredientIds[i], doc);
    }

    // Wave 3: point-read only remaining ingredients referenced by selected dishes.
    const remainingIngredientIds = new Set<Id<"ingredients">>();
    for (const dish of dishMap.values()) {
      for (const item of dish.items) {
        if (!ingredientMap.has(item.ingredientId)) {
          remainingIngredientIds.add(item.ingredientId);
        }
      }
    }

    if (remainingIngredientIds.size > 0) {
      const ids = Array.from(remainingIngredientIds);
      const docs = await Promise.all(
        ids.map((id) => ctx.db.get("ingredients", id))
      );
      for (let i = 0; i < ids.length; i++) {
        const doc = docs[i];
        if (doc) ingredientMap.set(ids[i], doc);
      }
    }

    const storeOrderMap = new Map<Id<"stores">, number>();
    for (const store of slimStores) {
      storeOrderMap.set(store._id, store.sortOrder);
    }

    const excludedSet = new Set(list.excludedIngredientIds);
    const checkedSet = new Set(list.checkedIngredientIds);

    // Aggregate ingredients from selected dishes.
    const aggregated = new Map<
      Id<"ingredients">,
      {
        ingredientId: Id<"ingredients">;
        name: string;
        storeId: Id<"stores"> | null;
        totalCount: number;
        manualQuantity: number;
      }
    >();

    for (const { dishId, count } of list.selectedDishes) {
      const dish = dishMap.get(dishId);
      if (!dish) continue;

      for (const item of dish.items) {
        const ingredient = ingredientMap.get(item.ingredientId);
        if (!ingredient) continue;

        const totalForDish = item.quantity * count;
        const existing = aggregated.get(item.ingredientId);

        if (existing) {
          existing.totalCount += totalForDish;
        } else {
          const validStoreId =
            ingredient.storeId && storeOrderMap.has(ingredient.storeId)
              ? ingredient.storeId
              : null;
          aggregated.set(item.ingredientId, {
            ingredientId: item.ingredientId,
            name: ingredient.name,
            storeId: validStoreId,
            totalCount: totalForDish,
            manualQuantity: 0,
          });
        }
      }
    }

    // Add manually added ingredients.
    for (const { ingredientId, quantity } of manualIngredients) {
      const ingredient = ingredientMap.get(ingredientId);
      if (!ingredient) continue;

      const existing = aggregated.get(ingredientId);
      if (existing) {
        existing.totalCount += quantity;
        existing.manualQuantity += quantity;
      } else {
        const validStoreId =
          ingredient.storeId && storeOrderMap.has(ingredient.storeId)
            ? ingredient.storeId
            : null;
        aggregated.set(ingredientId, {
          ingredientId,
          name: ingredient.name,
          storeId: validStoreId,
          totalCount: quantity,
          manualQuantity: quantity,
        });
      }
    }

    // Convert to array and add status.
    const items = Array.from(aggregated.values()).map((item) => ({
      ...item,
      isExcluded: excludedSet.has(item.ingredientId),
      isChecked: checkedSet.has(item.ingredientId),
    }));

    // Sort by store order, then by name.
    items.sort((a, b) => {
      const aOrder = a.storeId ? (storeOrderMap.get(a.storeId) ?? 999) : 999;
      const bOrder = b.storeId ? (storeOrderMap.get(b.storeId) ?? 999) : 999;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.name.localeCompare(b.name);
    });

    return {
      selectedDishes: list.selectedDishes.map(({ dishId, count }) => {
        const dish = dishMap.get(dishId);
        return {
          dish: dish ? { _id: dish._id, name: dish.name } : null,
          count,
        };
      }),
      items,
      miscItems: list.miscItems.map((item) => ({
        id: item.id,
        name: item.name,
        storeId:
          item.storeId && storeOrderMap.has(item.storeId) ? item.storeId : null,
        checked: item.checked,
      })),
      stores: slimStores,
    };
  },
});

// Add a dish to the list.
export const addDish = mutation({
  args: { profileId: v.string(), dishId: v.id("dishes") },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const existing = list.selectedDishes.find((d) => d.dishId === args.dishId);

    if (existing) {
      // Increment count.
      const updated = list.selectedDishes.map((d) =>
        d.dishId === args.dishId ? { ...d, count: d.count + 1 } : d
      );
      await ctx.db.patch("shoppingList", list._id, { selectedDishes: updated });
    } else {
      // Add new.
      await ctx.db.patch("shoppingList", list._id, {
        selectedDishes: [
          ...list.selectedDishes,
          { dishId: args.dishId, count: 1 },
        ],
      });
    }
  },
});

// Remove a dish from the list.
export const removeDish = mutation({
  args: { profileId: v.string(), dishId: v.id("dishes") },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const updated = list.selectedDishes.filter((d) => d.dishId !== args.dishId);
    if (updated.length !== list.selectedDishes.length) {
      await ctx.db.patch("shoppingList", list._id, { selectedDishes: updated });
    }
  },
});

// Set dish count.
export const setDishCount = mutation({
  args: { profileId: v.string(), dishId: v.id("dishes"), count: v.number() },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    if (args.count <= 0) {
      const updated = list.selectedDishes.filter(
        (d) => d.dishId !== args.dishId
      );
      await ctx.db.patch("shoppingList", list._id, { selectedDishes: updated });
    } else {
      const existing = list.selectedDishes.find(
        (d) => d.dishId === args.dishId
      );
      if (existing) {
        const updated = list.selectedDishes.map((d) =>
          d.dishId === args.dishId ? { ...d, count: args.count } : d
        );
        await ctx.db.patch("shoppingList", list._id, {
          selectedDishes: updated,
        });
      } else {
        await ctx.db.patch("shoppingList", list._id, {
          selectedDishes: [
            ...list.selectedDishes,
            { dishId: args.dishId, count: args.count },
          ],
        });
      }
    }
  },
});

// Exclude an ingredient (already have it).
export const excludeIngredient = mutation({
  args: { profileId: v.string(), ingredientId: v.id("ingredients") },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    if (!list.excludedIngredientIds.includes(args.ingredientId)) {
      await ctx.db.patch("shoppingList", list._id, {
        excludedIngredientIds: [
          ...list.excludedIngredientIds,
          args.ingredientId,
        ],
      });
    }
  },
});

// Include an ingredient (undo exclude).
export const includeIngredient = mutation({
  args: { profileId: v.string(), ingredientId: v.id("ingredients") },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const updated = list.excludedIngredientIds.filter(
      (id) => id !== args.ingredientId
    );
    if (updated.length !== list.excludedIngredientIds.length) {
      await ctx.db.patch("shoppingList", list._id, {
        excludedIngredientIds: updated,
      });
    }
  },
});

// Check an item (bought).
export const checkItem = mutation({
  args: { profileId: v.string(), ingredientId: v.id("ingredients") },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    if (!list.checkedIngredientIds.includes(args.ingredientId)) {
      await ctx.db.patch("shoppingList", list._id, {
        checkedIngredientIds: [...list.checkedIngredientIds, args.ingredientId],
      });
    }
  },
});

// Uncheck an item.
export const uncheckItem = mutation({
  args: { profileId: v.string(), ingredientId: v.id("ingredients") },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const updated = list.checkedIngredientIds.filter(
      (id) => id !== args.ingredientId
    );
    if (updated.length !== list.checkedIngredientIds.length) {
      await ctx.db.patch("shoppingList", list._id, {
        checkedIngredientIds: updated,
      });
    }
  },
});

// Toggle item checked state.
export const toggleItem = mutation({
  args: { profileId: v.string(), ingredientId: v.id("ingredients") },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const isChecked = list.checkedIngredientIds.includes(args.ingredientId);
    if (isChecked) {
      await ctx.db.patch("shoppingList", list._id, {
        checkedIngredientIds: list.checkedIngredientIds.filter(
          (id) => id !== args.ingredientId
        ),
      });
    } else {
      await ctx.db.patch("shoppingList", list._id, {
        checkedIngredientIds: [...list.checkedIngredientIds, args.ingredientId],
      });
    }
  },
});

// Add a misc item.
export const addMiscItem = mutation({
  args: {
    profileId: v.string(),
    name: v.string(),
    storeId: v.optional(v.id("stores")),
  },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const id = crypto.randomUUID();
    await ctx.db.patch("shoppingList", list._id, {
      miscItems: [
        ...list.miscItems,
        { id, name: args.name, storeId: args.storeId, checked: false },
      ],
    });
    return id;
  },
});

// Remove a misc item.
export const removeMiscItem = mutation({
  args: { profileId: v.string(), itemId: v.string() },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const updated = list.miscItems.filter((item) => item.id !== args.itemId);
    if (updated.length !== list.miscItems.length) {
      await ctx.db.patch("shoppingList", list._id, {
        miscItems: updated,
      });
    }
  },
});

// Toggle misc item checked.
export const toggleMiscItem = mutation({
  args: { profileId: v.string(), itemId: v.string() },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    await ctx.db.patch("shoppingList", list._id, {
      miscItems: list.miscItems.map((item) =>
        item.id === args.itemId ? { ...item, checked: !item.checked } : item
      ),
    });
  },
});

// Add a manual ingredient to the list.
export const addManualIngredient = mutation({
  args: {
    profileId: v.string(),
    ingredientId: v.id("ingredients"),
    quantity: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const manualIngredients = list.manualIngredients || [];
    const existing = manualIngredients.find(
      (i) => i.ingredientId === args.ingredientId
    );

    if (existing) {
      // Increment quantity.
      const updated = manualIngredients.map((i) =>
        i.ingredientId === args.ingredientId
          ? { ...i, quantity: i.quantity + (args.quantity || 1) }
          : i
      );
      await ctx.db.patch("shoppingList", list._id, {
        manualIngredients: updated,
      });
    } else {
      // Add new.
      await ctx.db.patch("shoppingList", list._id, {
        manualIngredients: [
          ...manualIngredients,
          { ingredientId: args.ingredientId, quantity: args.quantity || 1 },
        ],
      });
    }
  },
});

// Remove a manual ingredient from the list.
export const removeManualIngredient = mutation({
  args: { profileId: v.string(), ingredientId: v.id("ingredients") },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const manualIngredients = list.manualIngredients || [];
    const updated = manualIngredients.filter(
      (i) => i.ingredientId !== args.ingredientId
    );
    if (updated.length !== manualIngredients.length) {
      await ctx.db.patch("shoppingList", list._id, {
        manualIngredients: updated,
      });
    }
  },
});

// Set manual ingredient quantity.
export const setManualIngredientQuantity = mutation({
  args: {
    profileId: v.string(),
    ingredientId: v.id("ingredients"),
    quantity: v.number(),
  },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    const manualIngredients = list.manualIngredients || [];

    if (args.quantity <= 0) {
      // Remove if quantity is 0 or less.
      const updated = manualIngredients.filter(
        (i) => i.ingredientId !== args.ingredientId
      );
      await ctx.db.patch("shoppingList", list._id, {
        manualIngredients: updated,
      });
    } else {
      const existing = manualIngredients.find(
        (i) => i.ingredientId === args.ingredientId
      );
      if (existing) {
        const updated = manualIngredients.map((i) =>
          i.ingredientId === args.ingredientId
            ? { ...i, quantity: args.quantity }
            : i
        );
        await ctx.db.patch("shoppingList", list._id, {
          manualIngredients: updated,
        });
      } else {
        await ctx.db.patch("shoppingList", list._id, {
          manualIngredients: [
            ...manualIngredients,
            { ingredientId: args.ingredientId, quantity: args.quantity },
          ],
        });
      }
    }
  },
});

// Clear the entire list.
export const clear = mutation({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    const list = await getOrCreateList(ctx, args.profileId);
    if (
      list.selectedDishes.length === 0 &&
      (list.manualIngredients?.length ?? 0) === 0 &&
      list.excludedIngredientIds.length === 0 &&
      list.checkedIngredientIds.length === 0 &&
      list.miscItems.length === 0
    ) {
      return;
    }
    await ctx.db.patch("shoppingList", list._id, {
      selectedDishes: [],
      manualIngredients: [],
      excludedIngredientIds: [],
      checkedIngredientIds: [],
      miscItems: [],
    });
  },
});
