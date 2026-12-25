import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { ArrowLeft, Package, Plus, Trash2 } from "~/components/Icons";
import { IngredientCard } from "~/components/IngredientCard";
import { SearchInput } from "~/components/SearchInput";
import { useProfileId } from "~/contexts/ProfileContext";
import { useWarmQuery } from "~/lib/convexWarmQuery";
import { toast } from "~/lib/toastStore";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

const AddIngredientModal = lazy(() =>
  import("~/components/AddIngredientModal").then((m) => ({
    default: m.AddIngredientModal,
  }))
);
const ConfirmModal = lazy(() =>
  import("~/components/Modal").then((m) => ({ default: m.ConfirmModal }))
);

export const Route = createFileRoute("/$profileId/dish/$id")({
  component: EditDishPage,
});

function EditDishPage() {
  const profileId = useProfileId();
  const { id } = Route.useParams();
  const navigate = useNavigate();

  const dish = useWarmQuery(api.dishes.get, { id: id as Id<"dishes"> });
  const allIngredients = useWarmQuery(api.ingredients.list, { profileId });
  const stores = useWarmQuery(api.stores.listSummary, { profileId });

  const updateDish = useMutation(api.dishes.update);
  const deleteDish = useMutation(api.dishes.remove);
  const createIngredient = useMutation(api.ingredients.create);

  const [name, setName] = useState("");
  const [items, setItems] = useState<
    Map<Id<"ingredients">, { name: string; quantity: number }>
  >(new Map());
  const [searchQuery, setSearchQuery] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  // Track which dish ID was initialized so live ingredient updates (like creating a new ingredient) don't wipe edits.
  const initializedDishId = useRef<Id<"dishes"> | null>(null);
  // Track which ingredient IDs were originally in the dish so sections stay stable while editing.
  const initialIngredientIds = useRef<Set<Id<"ingredients">> | null>(null);

  useEffect(() => {
    if (!dish || !allIngredients || initializedDishId.current === dish._id) {
      return;
    }
    initializedDishId.current = dish._id;
    setName(dish.name);
    const ingredientMap = new Map(allIngredients.map((i) => [i._id, i.name]));
    const nextItems = new Map<
      Id<"ingredients">,
      { name: string; quantity: number }
    >();
    for (const item of dish.items) {
      const ingredientName = ingredientMap.get(item.ingredientId) || "Unknown";
      nextItems.set(item.ingredientId, {
        name: ingredientName,
        quantity: item.quantity,
      });
    }
    setItems(nextItems);
    initialIngredientIds.current = new Set(
      dish.items.map((i) => i.ingredientId)
    );
  }, [dish, allIngredients]);

  const handleCreateIngredient = async ({
    name: ingredientName,
    storeId,
  }: {
    name: string;
    storeId?: Id<"stores">;
  }) => {
    const newId = await createIngredient({
      profileId,
      name: ingredientName,
      storeId,
    });
    // Auto-select the new ingredient.
    setItems((prev) => {
      const next = new Map(prev);
      next.set(newId, { name: ingredientName, quantity: 1 });
      return next;
    });
  };

  if (dish === undefined || !allIngredients || !stores) {
    return (
      <main className="p-4 pb-24">
        <div className="flex items-center gap-3 mb-6">
          <h1 className="text-xl font-bold text-stone-800 flex-1">Edit Dish</h1>
        </div>
      </main>
    );
  }

  if (!dish) {
    return (
      <main className="p-4">
        <p className="text-stone-500">Dish not found</p>
      </main>
    );
  }

  const handleSave = async () => {
    if (!name.trim() || items.size === 0) return;
    await updateDish({
      id: id as Id<"dishes">,
      name: name.trim(),
      items: Array.from(items.entries()).map(([ingredientId, { quantity }]) => ({
        ingredientId,
        quantity,
      })),
    });
    toast.success("Dish updated");
    navigate({ to: "/$profileId/dishes", params: { profileId } });
  };

  const handleDelete = async () => {
    await deleteDish({ id: id as Id<"dishes"> });
    toast.success("Dish deleted");
    navigate({ to: "/$profileId/dishes", params: { profileId } });
  };

  const handleTapIngredient = (
    ingredientId: Id<"ingredients">,
    ingredientName: string
  ) => {
    setItems((prev) => {
      const existing = prev.get(ingredientId);
      const next = new Map(prev);
      next.set(ingredientId, {
        name: ingredientName,
        quantity: existing ? existing.quantity + 1 : 1,
      });
      return next;
    });
  };

  const handleDecrementIngredient = (ingredientId: Id<"ingredients">) => {
    setItems((prev) => {
      const existing = prev.get(ingredientId);
      if (!existing) return prev;
      const next = new Map(prev);
      if (existing.quantity <= 1) {
        next.delete(ingredientId);
      } else {
        next.set(ingredientId, { ...existing, quantity: existing.quantity - 1 });
      }
      return next;
    });
  };

  const filteredIngredients = allIngredients
    .filter((ing) => ing.name.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  const dishIngredients = filteredIngredients.filter((ing) =>
    initialIngredientIds.current?.has(ing._id)
  );
  const otherIngredients = filteredIngredients.filter(
    (ing) => !initialIngredientIds.current?.has(ing._id)
  );

  const totalItems = Array.from(items.values()).reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  return (
    <main className="p-4 pb-24">
      {/* Header. */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() =>
            navigate({ to: "/$profileId/dishes", params: { profileId } })
          }
          className="p-2 -ml-2 rounded-xl hover:bg-stone-100"
        >
          <ArrowLeft className="w-6 h-6 text-stone-600" />
        </button>
        <h1 className="text-xl font-bold text-stone-800 flex-1">Edit Dish</h1>
        <button
          onClick={() => setShowDeleteConfirm(true)}
          className="p-2 rounded-xl text-red-500 hover:bg-red-50"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      </div>

      {/* Dish name. */}
      <div className="mb-4">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Dish name (e.g., Burritos)"
          className="input text-lg font-medium"
        />
      </div>

      {/* Search + add row. */}
      <div className="flex gap-2 mb-4">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search ingredients..."
          className="flex-1"
        />
        <button
          onClick={() => setShowAddModal(true)}
          className="px-3 rounded-xl bg-coral-500 text-white hover:bg-coral-600 text-sm font-medium flex items-center gap-1"
        >
          <Plus className="w-4 h-4" />
          <span>New</span>
        </button>
      </div>

      {/* Ingredient sections — split by initial dish membership for stability. */}
      <div className="mb-6">
        {filteredIngredients.length === 0 ? (
          <div className="text-center py-8">
            <Package className="w-12 h-12 text-stone-300 mx-auto mb-3" />
            <p className="text-stone-500 mb-4">
              {searchQuery
                ? `No ingredients found for "${searchQuery}"`
                : "No ingredients yet"}
            </p>
            <button
              onClick={() => setShowAddModal(true)}
              className="btn-primary"
            >
              Add ingredient
            </button>
          </div>
        ) : (
          <>
            {dishIngredients.length > 0 && (
              <>
                <h3 className="text-sm font-semibold text-stone-500 uppercase tracking-wide mb-2">
                  In this dish
                </h3>
                <div className="grid grid-cols-3 gap-0.5">
                  {dishIngredients.map((ingredient) => {
                    const selected = items.get(ingredient._id);
                    return (
                      <IngredientCard
                        key={ingredient._id}
                        name={ingredient.name}
                        quantity={selected?.quantity || 0}
                        onIncrement={() =>
                          handleTapIngredient(ingredient._id, ingredient.name)
                        }
                        onDecrement={() =>
                          handleDecrementIngredient(ingredient._id)
                        }
                      />
                    );
                  })}
                </div>
              </>
            )}
            {otherIngredients.length > 0 && (
              <>
                {dishIngredients.length > 0 && (
                  <hr className="my-4 border-stone-200" />
                )}
                <h3 className="text-sm font-semibold text-stone-500 uppercase tracking-wide mb-2">
                  Other ingredients
                </h3>
                <div className="grid grid-cols-3 gap-0.5">
                  {otherIngredients.map((ingredient) => {
                    const selected = items.get(ingredient._id);
                    return (
                      <IngredientCard
                        key={ingredient._id}
                        name={ingredient.name}
                        quantity={selected?.quantity || 0}
                        onIncrement={() =>
                          handleTapIngredient(ingredient._id, ingredient.name)
                        }
                        onDecrement={() =>
                          handleDecrementIngredient(ingredient._id)
                        }
                      />
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Save button. */}
      <button
        onClick={handleSave}
        disabled={!name.trim() || items.size === 0}
        className="w-full btn-primary flex items-center justify-center gap-2"
      >
        <span>Save Changes</span>
        {items.size > 0 && (
          <span className="bg-white/30 px-2 py-0.5 rounded-full text-sm">
            {totalItems}
          </span>
        )}
      </button>

      {/* Delete confirmation modal. */}
      {showDeleteConfirm && (
        <Suspense fallback={null}>
          <ConfirmModal
            title="Delete Dish?"
            message={`Are you sure you want to delete "${name}"? This action cannot be undone.`}
            confirmLabel="Delete"
            onClose={() => setShowDeleteConfirm(false)}
            onConfirm={handleDelete}
          />
        </Suspense>
      )}

      {/* Add ingredient modal. */}
      {showAddModal && (
        <Suspense fallback={null}>
          <AddIngredientModal
            initialName={searchQuery}
            ingredients={allIngredients}
            stores={stores}
            onClose={() => setShowAddModal(false)}
            onSubmit={handleCreateIngredient}
          />
        </Suspense>
      )}
    </main>
  );
}
