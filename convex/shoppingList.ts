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

// Get the aggregated shopping list with all details.
export const getAggregated = query({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    const list = await getListForRead(ctx, args.profileId);
    const dishes = await ctx.db
      .query("dishes")
      .withIndex("by_profile", (q) => q.eq("profileId", args.profileId))
      .collect();
    const ingredients = await ctx.db
      .query("ingredients")
      .withIndex("by_profile", (q) => q.eq("profileId", args.profileId))
      .collect();
    const stores = await ctx.db
      .query("stores")
      .withIndex("by_profile", (q) => q.eq("profileId", args.profileId))
      .collect();

    const dishMap = new Map(dishes.map((d) => [d._id, d]));
    const ingredientMap = new Map(ingredients.map((i) => [i._id, i]));
    const storeMap = new Map(stores.map((s) => [s._id, s]));

    // Aggregate ingredients from selected dishes.
    const aggregated = new Map<
      Id<"ingredients">,
      {
        ingredientId: Id<"ingredients">;
        ingredient: Doc<"ingredients">;
        totalCount: number;
        quantities: Array<number>;
        fromDishes: Array<string>;
        manualQuantity: number; // Manually added quantity (not from dishes).
      }
    >();

    for (const { dishId, count } of list.selectedDishes) {
      const dish = dishMap.get(dishId);
      if (!dish) continue;

      for (const item of dish.items) {
        const existing = aggregated.get(item.ingredientId);
        const ingredient = ingredientMap.get(item.ingredientId);
        if (!ingredient) continue;

        const totalForDish = item.quantity * count;

        if (existing) {
          existing.totalCount += totalForDish;
          for (let i = 0; i < count; i++) {
            existing.quantities.push(item.quantity);
          }
          if (!existing.fromDishes.includes(dish.name)) {
            existing.fromDishes.push(dish.name);
          }
        } else {
          aggregated.set(item.ingredientId, {
            ingredientId: item.ingredientId,
            ingredient,
            totalCount: totalForDish,
            quantities: Array<number>(count).fill(item.quantity),
            fromDishes: [dish.name],
            manualQuantity: 0,
          });
        }
      }
    }

    // Add manually added ingredients.
    const manualIngredients = list.manualIngredients || [];
    for (const { ingredientId, quantity } of manualIngredients) {
      const existing = aggregated.get(ingredientId);
      const ingredient = ingredientMap.get(ingredientId);
      if (!ingredient) continue;

      if (existing) {
        existing.totalCount += quantity;
        existing.manualQuantity += quantity;
      } else {
        aggregated.set(ingredientId, {
          ingredientId,
          ingredient,
          totalCount: quantity,
          quantities: [],
          fromDishes: [],
          manualQuantity: quantity,
        });
      }
    }

    // Convert to array and add status.
    const items = Array.from(aggregated.values()).map((item) => ({
      ...item,
      store: item.ingredient.storeId
        ? (storeMap.get(item.ingredient.storeId) ?? null)
        : null,
      isExcluded: list.excludedIngredientIds.includes(item.ingredientId),
      isChecked: list.checkedIngredientIds.includes(item.ingredientId),
    }));

    // Sort by store order, then by name.
    items.sort((a, b) => {
      const aOrder = a.store?.sortOrder ?? 999;
      const bOrder = b.store?.sortOrder ?? 999;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.ingredient.name.localeCompare(b.ingredient.name);
    });

    // Group by store.
    const byStore = new Map<Id<"stores"> | null, typeof items>();
    for (const item of items) {
      const storeKey = item.store?._id ?? null;
      const existing = byStore.get(storeKey) ?? [];
      existing.push(item);
      byStore.set(storeKey, existing);
    }

    // Enrich misc items with store details.
    const miscItemsWithStore = list.miscItems.map((item) => ({
      ...item,
      store: item.storeId ? (storeMap.get(item.storeId) ?? null) : null,
    }));

    return {
      selectedDishes: list.selectedDishes.map(({ dishId, count }) => ({
        dish: dishMap.get(dishId),
        count,
      })),
      items,
      byStore: Array.from(byStore.entries()).map(([storeId, storeItems]) => ({
        store: storeId ? (storeMap.get(storeId) ?? null) : null,
        items: storeItems,
      })),
      miscItems: miscItemsWithStore,
      stores: stores.sort((a, b) => a.sortOrder - b.sortOrder),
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
    await ctx.db.patch("shoppingList", list._id, { selectedDishes: updated });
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
    await ctx.db.patch("shoppingList", list._id, {
      excludedIngredientIds: list.excludedIngredientIds.filter(
        (id) => id !== args.ingredientId
      ),
    });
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
    await ctx.db.patch("shoppingList", list._id, {
      checkedIngredientIds: list.checkedIngredientIds.filter(
        (id) => id !== args.ingredientId
      ),
    });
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
    await ctx.db.patch("shoppingList", list._id, {
      miscItems: list.miscItems.filter((item) => item.id !== args.itemId),
    });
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
    await ctx.db.patch("shoppingList", list._id, {
      manualIngredients: updated,
    });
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
    await ctx.db.patch("shoppingList", list._id, {
      selectedDishes: [],
      manualIngredients: [],
      excludedIngredientIds: [],
      checkedIngredientIds: [],
      miscItems: [],
    });
  },
});
