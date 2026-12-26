import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { Suspense, lazy, useCallback, useMemo, useState } from "react";
import { ArrowLeft, Package, Plus } from "~/components/Icons";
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

export const Route = createFileRoute("/$profileId/dish/new")({
  component: NewDishPage,
});

function NewDishPage() {
  const profileId = useProfileId();
  const navigate = useNavigate();
  const allIngredients = useWarmQuery(api.ingredients.list, { profileId });
  const stores = useWarmQuery(api.stores.listSummary, { profileId });

  const createDish = useMutation(api.dishes.create);
  const createIngredient = useMutation(api.ingredients.create);
  const addDishToList = useMutation(api.shoppingList.addDish);

  const [name, setName] = useState("");
  const [items, setItems] = useState<
    Map<Id<"ingredients">, { name: string; quantity: number }>
  >(() => new Map());
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleCreateIngredient = useCallback(
    async ({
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
    },
    [profileId, createIngredient]
  );

  const handleTapIngredient = useCallback(
    (ingredientId: Id<"ingredients">, ingredientName: string) => {
      setItems((prev) => {
        const existing = prev.get(ingredientId);
        const next = new Map(prev);
        next.set(ingredientId, {
          name: ingredientName,
          quantity: existing ? existing.quantity + 1 : 1,
        });
        return next;
      });
    },
    []
  );

  const handleDecrementIngredient = useCallback(
    (ingredientId: Id<"ingredients">) => {
      setItems((prev) => {
        const existing = prev.get(ingredientId);
        if (!existing) return prev;
        const next = new Map(prev);
        if (existing.quantity <= 1) {
          next.delete(ingredientId);
        } else {
          next.set(ingredientId, {
            ...existing,
            quantity: existing.quantity - 1,
          });
        }
        return next;
      });
    },
    []
  );

  const sortedIngredients = useMemo(() => {
    if (!allIngredients) return [];
    return [...allIngredients].sort((a, b) => a.name.localeCompare(b.name));
  }, [allIngredients]);

  const filteredIngredients = useMemo(() => {
    if (!searchQuery) return sortedIngredients;
    const lower = searchQuery.toLowerCase();
    return sortedIngredients.filter((ing) =>
      ing.name.toLowerCase().includes(lower)
    );
  }, [sortedIngredients, searchQuery]);

  const totalItems = useMemo(() => {
    let sum = 0;
    for (const item of items.values()) {
      sum += item.quantity;
    }
    return sum;
  }, [items]);

  if (!allIngredients || !stores) {
    return (
      <main className="p-4 pb-24">
        <div className="flex items-center gap-3 mb-6">
          <h1 className="text-xl font-bold text-stone-800">New Dish</h1>
        </div>
      </main>
    );
  }

  const handleSave = async () => {
    if (!name.trim() || items.size === 0 || isSaving) return;
    setIsSaving(true);
    try {
      const dishId = await createDish({
        profileId,
        name: name.trim(),
        items: Array.from(items.entries()).map(
          ([ingredientId, { quantity }]) => ({
            ingredientId,
            quantity,
          })
        ),
      });
      // Auto-add the new dish to the shopping list.
      await addDishToList({ profileId, dishId });
      toast.success(`"${name.trim()}" added to list`);
      await navigate({ to: "/$profileId", params: { profileId } });
    } finally {
      setIsSaving(false);
    }
  };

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
        <h1 className="text-xl font-bold text-stone-800">New Dish</h1>
      </div>

      {/* Dish name. */}
      <div className="mb-4">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Dish name (e.g., Burritos)"
          className="input text-lg font-medium"
          autoFocus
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

      {/* Ingredient grid. */}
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
          <div className="grid grid-cols-3 gap-0.5">
            {filteredIngredients.map((ingredient) => (
              <IngredientCard
                key={ingredient._id}
                id={ingredient._id}
                name={ingredient.name}
                quantity={items.get(ingredient._id)?.quantity || 0}
                onIncrement={handleTapIngredient}
                onDecrement={handleDecrementIngredient}
              />
            ))}
          </div>
        )}
      </div>

      {/* Save button. */}
      <button
        onClick={handleSave}
        disabled={!name.trim() || items.size === 0 || isSaving}
        className="w-full btn-primary flex items-center justify-center gap-2"
      >
        <span>Save Dish</span>
        {items.size > 0 && (
          <span className="bg-white/30 px-2 py-0.5 rounded-full text-sm">
            {totalItems}
          </span>
        )}
      </button>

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
