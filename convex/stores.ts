import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

// Get all stores sorted by sortOrder, with image URLs.
export const list = query({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    const stores = await ctx.db
      .query("stores")
      .withIndex("by_profile_and_sortOrder", (q) =>
        q.eq("profileId", args.profileId)
      )
      .collect();
    return await Promise.all(
      stores.map(async (store) => ({
        ...store,
        imageUrl: store.imageId ? await ctx.storage.getUrl(store.imageId) : null,
      }))
    );
  },
});

// Lightweight store list without storage URL lookups (for filters & dropdowns).
export const listSummary = query({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    const stores = await ctx.db
      .query("stores")
      .withIndex("by_profile_and_sortOrder", (q) =>
        q.eq("profileId", args.profileId)
      )
      .collect();
    return stores.map((store) => ({
      _id: store._id,
      name: store.name,
      sortOrder: store.sortOrder,
      color: store.color,
    }));
  },
});

// Get stores with image URLs and server-computed ingredient counts.
export const listWithCounts = query({
  args: { profileId: v.string() },
  handler: async (ctx, args) => {
    const [stores, ingredients] = await Promise.all([
      ctx.db
        .query("stores")
        .withIndex("by_profile_and_sortOrder", (q) =>
          q.eq("profileId", args.profileId)
        )
        .collect(),
      ctx.db
        .query("ingredients")
        .withIndex("by_profile_and_store", (q) =>
          q.eq("profileId", args.profileId)
        )
        .collect(),
    ]);

    const countByStore = new Map<Id<"stores">, number>();
    for (const ing of ingredients) {
      if (ing.storeId) {
        countByStore.set(ing.storeId, (countByStore.get(ing.storeId) ?? 0) + 1);
      }
    }

    return await Promise.all(
      stores.map(async (store) => ({
        _id: store._id,
        name: store.name,
        sortOrder: store.sortOrder,
        color: store.color,
        imageId: store.imageId,
        imageUrl: store.imageId ? await ctx.storage.getUrl(store.imageId) : null,
        ingredientCount: countByStore.get(store._id) ?? 0,
      }))
    );
  },
});

// Generate an upload URL for store images.
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    return await ctx.storage.generateUploadUrl();
  },
});

// Create a new store.
export const create = mutation({
  args: {
    profileId: v.string(),
    name: v.string(),
    color: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const lastStore = await ctx.db
      .query("stores")
      .withIndex("by_profile_and_sortOrder", (q) =>
        q.eq("profileId", args.profileId)
      )
      .order("desc")
      .first();
    const nextOrder = lastStore ? lastStore.sortOrder + 1 : 0;
    return await ctx.db.insert("stores", {
      profileId: args.profileId,
      name: args.name,
      sortOrder: nextOrder,
      color: args.color,
      imageId: args.imageId,
    });
  },
});

// Update a store.
export const update = mutation({
  args: {
    id: v.id("stores"),
    name: v.string(),
    color: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch("stores", id, updates);
  },
});

// Update store color only.
export const updateColor = mutation({
  args: {
    id: v.id("stores"),
    color: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch("stores", args.id, { color: args.color });
  },
});

// Update store image only.
export const updateImage = mutation({
  args: {
    id: v.id("stores"),
    imageId: v.optional(v.id("_storage")),
  },
  handler: async (ctx, args) => {
    // Delete old image if exists.
    const store = await ctx.db.get("stores", args.id);
    if (store?.imageId && args.imageId !== store.imageId) {
      await ctx.storage.delete(store.imageId);
    }
    await ctx.db.patch("stores", args.id, { imageId: args.imageId });
  },
});

// Remove store image.
export const removeImage = mutation({
  args: { id: v.id("stores") },
  handler: async (ctx, args) => {
    const store = await ctx.db.get("stores", args.id);
    if (store?.imageId) {
      await ctx.storage.delete(store.imageId);
      await ctx.db.patch("stores", args.id, { imageId: undefined });
    }
  },
});

// Delete a store.
export const remove = mutation({
  args: { id: v.id("stores"), profileId: v.string() },
  handler: async (ctx, args) => {
    const [store, storeIngredients] = await Promise.all([
      ctx.db.get("stores", args.id),
      ctx.db
        .query("ingredients")
        .withIndex("by_profile_and_store", (q) =>
          q.eq("profileId", args.profileId).eq("storeId", args.id)
        )
        .collect(),
    ]);

    const ops: Array<Promise<unknown>> = storeIngredients.map((ingredient) =>
      ctx.db.patch("ingredients", ingredient._id, { storeId: undefined })
    );

    if (store?.imageId) {
      ops.push(ctx.storage.delete(store.imageId));
    }

    ops.push(ctx.db.delete("stores", args.id));
    await Promise.all(ops);
  },
});

// Reorder stores (patch only stores whose sortOrder actually changed).
export const reorder = mutation({
  args: { orderedIds: v.array(v.id("stores")) },
  handler: async (ctx, args) => {
    const existing = await Promise.all(
      args.orderedIds.map((id) => ctx.db.get("stores", id))
    );
    const patches: Array<Promise<void>> = [];
    for (let i = 0; i < args.orderedIds.length; i++) {
      const store = existing[i];
      if (store && store.sortOrder !== i) {
        patches.push(ctx.db.patch("stores", args.orderedIds[i], { sortOrder: i }));
      }
    }
    if (patches.length > 0) {
      await Promise.all(patches);
    }
  },
});
