import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

// Get all dishes.
export const list = query({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("dishes")
      .withIndex("by_profile", (q) => q.eq("profileId", args.profileId))
      .collect();
  },
});

// Get a single dish by ID.
export const get = query({
  args: { id: v.id("dishes") },
  handler: async (ctx, args) => {
    return await ctx.db.get("dishes", args.id);
  },
});

// Get dishes with their ingredient names (point-reads only referenced ingredients).
export const listWithIngredients = query({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    const dishes = await ctx.db
      .query("dishes")
      .withIndex("by_profile", (q) => q.eq("profileId", args.profileId))
      .collect();

    if (dishes.length === 0) return [];

    // Collect only unique ingredient IDs actually referenced by dishes.
    const ingredientIds = new Set<Id<"ingredients">>();
    for (const dish of dishes) {
      for (const item of dish.items) {
        ingredientIds.add(item.ingredientId);
      }
    }

    const uniqueIds = Array.from(ingredientIds);
    const ingredientDocs = await Promise.all(
      uniqueIds.map((id) => ctx.db.get("ingredients", id))
    );
    const ingredientNameMap = new Map<Id<"ingredients">, string>();
    for (let i = 0; i < uniqueIds.length; i++) {
      const doc = ingredientDocs[i];
      if (doc) ingredientNameMap.set(uniqueIds[i], doc.name);
    }

    return dishes
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((dish) => ({
        _id: dish._id,
        name: dish.name,
        items: dish.items.map((item) => ({
          ingredientId: item.ingredientId,
          quantity: item.quantity,
          ingredientName: ingredientNameMap.get(item.ingredientId),
        })),
      }));
  },
});

// Create a new dish.
export const create = mutation({
  args: {
    profileId: v.string(),
    name: v.string(),
    items: v.array(
      v.object({
        ingredientId: v.id("ingredients"),
        quantity: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("dishes", {
      profileId: args.profileId,
      name: args.name,
      items: args.items,
    });
  },
});

// Update a dish.
export const update = mutation({
  args: {
    id: v.id("dishes"),
    name: v.string(),
    items: v.array(
      v.object({
        ingredientId: v.id("ingredients"),
        quantity: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch("dishes", args.id, {
      name: args.name,
      items: args.items,
    });
  },
});

// Delete a dish.
export const remove = mutation({
  args: { id: v.id("dishes") },
  handler: async (ctx, args) => {
    await ctx.db.delete("dishes", args.id);
  },
});
