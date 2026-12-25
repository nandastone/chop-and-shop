import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Package, Pencil, Plus } from "~/components/Icons";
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
const EditIngredientModal = lazy(() =>
  import("~/components/EditIngredientModal").then((m) => ({
    default: m.EditIngredientModal,
  }))
);
const ConfirmModal = lazy(() =>
  import("~/components/Modal").then((m) => ({ default: m.ConfirmModal }))
);

export const Route = createFileRoute("/$profileId/ingredients")({
  component: IngredientsPage,
  validateSearch: (search: Record<string, unknown>) => ({
    store: (search.store as string) || undefined,
  }),
});

function IngredientsPage() {
  const profileId = useProfileId();
  const { store: storeFilter } = Route.useSearch();
  const navigate = useNavigate();

  const ingredients = useWarmQuery(api.ingredients.list, { profileId });
  const stores = useWarmQuery(api.stores.listSummary, { profileId });
  const shoppingList = useWarmQuery(api.shoppingList.get, { profileId });

  const createIngredient = useMutation(api.ingredients.create);
  const updateIngredient = useMutation(api.ingredients.update);
  const deleteIngredient = useMutation(api.ingredients.remove);
  const addToList = useMutation(api.shoppingList.addManualIngredient);
  const setQuantity = useMutation(api.shoppingList.setManualIngredientQuantity);

  const [search, setSearch] = useState("");

  const setStoreFilter = (store: string | undefined) => {
    navigate({
      to: "/$profileId/ingredients",
      params: { profileId },
      search: { store },
      replace: true,
    });
  };

  const selectedChipRef = useRef<HTMLButtonElement>(null);

  // Scroll selected chip into view.
  useEffect(() => {
    if (storeFilter && selectedChipRef.current) {
      selectedChipRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [storeFilter]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<{
    id: Id<"ingredients">;
    name: string;
    storeId?: Id<"stores">;
  } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<Id<"ingredients"> | null>(
    null
  );

  if (!ingredients || !stores || !shoppingList) {
    return (
      <main className="p-4 pb-24">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-stone-800">Ingredients</h1>
        </div>
      </main>
    );
  }

  // Build a map of manual ingredient quantities.
  const manualQuantities = new Map<Id<"ingredients">, number>(
    (shoppingList.manualIngredients || []).map(
      (i: { ingredientId: Id<"ingredients">; quantity: number }) => [
        i.ingredientId,
        i.quantity,
      ]
    )
  );

  const filteredIngredients = ingredients
    .filter((ing) => {
      // Filter by search.
      if (search && !ing.name.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      // Filter by store.
      if (storeFilter === "none") {
        return !ing.storeId;
      }
      if (storeFilter && ing.storeId !== storeFilter) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  // Count ingredients per store for filter chips.
  const ingredientCountByStore = new Map<string | null, number>();
  for (const ing of ingredients) {
    const key = ing.storeId || null;
    ingredientCountByStore.set(key, (ingredientCountByStore.get(key) || 0) + 1);
  }

  const handleCreate = async ({
    name,
    storeId,
  }: {
    name: string;
    storeId?: Id<"stores">;
  }) => {
    await createIngredient({ profileId, name, storeId });
    toast.success(`Added "${name}"`);
  };

  const handleUpdate = async ({
    id,
    name,
    storeId,
  }: {
    id: Id<"ingredients">;
    name: string;
    storeId?: Id<"stores">;
  }) => {
    await updateIngredient({
      profileId,
      id,
      name,
      storeId,
    });
    toast.success("Ingredient updated");
  };

  const handleDelete = async (id: Id<"ingredients">) => {
    await deleteIngredient({ profileId, id });
    setDeleteConfirm(null);
  };

  return (
    <main className="p-4 pb-24">
      {/* Header. */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-800">Ingredients</h1>
          <p className="text-sm text-stone-500">
            {ingredients.length} ingredient{ingredients.length !== 1 ? "s" : ""}
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span>Add</span>
        </button>
      </div>

      {/* Search. */}
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search ingredients..."
        className="mb-3"
      />

      {/* Store filter chips. */}
      <div className="flex gap-2 overflow-x-auto pb-3 mb-3 -mx-4 px-4">
        <button
          onClick={() => setStoreFilter(undefined)}
          className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            !storeFilter
              ? "bg-coral-500 text-white"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200"
          }`}
        >
          All ({ingredients.length})
        </button>
        {stores.map((store) => {
          const count = ingredientCountByStore.get(store._id) || 0;
          if (count === 0) return null;
          const isSelected = storeFilter === store._id;
          const storeColor = store.color;
          return (
            <button
              key={store._id}
              ref={isSelected ? selectedChipRef : undefined}
              onClick={() => setStoreFilter(store._id)}
              className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors flex items-center gap-1.5 ${
                isSelected
                  ? "text-white"
                  : "text-stone-600 hover:opacity-80"
              }`}
              style={{
                backgroundColor: isSelected
                  ? storeColor || "#f97352"
                  : storeColor
                    ? `${storeColor}20`
                    : "#f5f5f4",
                color: isSelected ? "white" : storeColor || "#57534e",
              }}
            >
              {storeColor && !isSelected && (
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: storeColor }}
                />
              )}
              {store.name} ({count})
            </button>
          );
        })}
        {(ingredientCountByStore.get(null) || 0) > 0 && (
          <button
            ref={storeFilter === "none" ? selectedChipRef : undefined}
            onClick={() => setStoreFilter("none")}
            className={`flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              storeFilter === "none"
                ? "bg-coral-500 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
            }`}
          >
            No store ({ingredientCountByStore.get(null)})
          </button>
        )}
      </div>

      {/* Ingredient grid. */}
      {filteredIngredients.length === 0 ? (
        <EmptyState
          searchQuery={search}
          onAdd={() => setShowAddModal(true)}
        />
      ) : (
        <div className="grid grid-cols-3 gap-0.5">
          {filteredIngredients.map((ingredient) => {
            const inListQuantity = manualQuantities.get(ingredient._id) || 0;
            return (
              <IngredientCard
                key={ingredient._id}
                name={ingredient.name}
                quantity={inListQuantity}
                onIncrement={() =>
                  addToList({ profileId, ingredientId: ingredient._id })
                }
                onDecrement={() =>
                  setQuantity({
                    profileId,
                    ingredientId: ingredient._id,
                    quantity: inListQuantity - 1,
                  })
                }
                overlay={
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingIngredient({
                        id: ingredient._id,
                        name: ingredient.name,
                        storeId: ingredient.storeId,
                      });
                    }}
                    className="absolute top-0.5 left-1 w-5 h-5 bg-stone-400 text-white rounded-full flex items-center justify-center shadow hover:bg-stone-600 z-10"
                  >
                    <Pencil className="w-2.5 h-2.5" />
                  </button>
                }
              />
            );
          })}
        </div>
      )}

      {/* Add modal. */}
      {showAddModal && (
        <Suspense fallback={null}>
          <AddIngredientModal
            initialName={search}
            ingredients={ingredients}
            stores={stores}
            onClose={() => setShowAddModal(false)}
            onSubmit={handleCreate}
          />
        </Suspense>
      )}

      {/* Edit modal. */}
      {editingIngredient && (
        <Suspense fallback={null}>
          <EditIngredientModal
            ingredient={editingIngredient}
            ingredients={ingredients}
            stores={stores}
            onClose={() => setEditingIngredient(null)}
            onSave={handleUpdate}
            onRequestDelete={(id) => setDeleteConfirm(id)}
          />
        </Suspense>
      )}

      {/* Delete confirmation. */}
      {deleteConfirm && (
        <Suspense fallback={null}>
          <ConfirmModal
            title="Delete Ingredient?"
            message="This will remove the ingredient from all dishes that use it."
            confirmLabel="Delete"
            onClose={() => setDeleteConfirm(null)}
            onConfirm={() => handleDelete(deleteConfirm)}
          />
        </Suspense>
      )}
    </main>
  );
}

function EmptyState({
  searchQuery,
  onAdd,
}: {
  searchQuery: string;
  onAdd: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 bg-coral-100 rounded-full flex items-center justify-center mb-4">
        <Package className="w-8 h-8 text-coral-500" />
      </div>
      {searchQuery ? (
        <>
          <h3 className="font-semibold text-stone-700 mb-1">
            No ingredients found
          </h3>
          <p className="text-sm text-stone-500 mb-4">
            No ingredients found for "{searchQuery}"
          </p>
          <button onClick={onAdd} className="btn-primary">
            Add ingredient
          </button>
        </>
      ) : (
        <>
          <h3 className="font-semibold text-stone-700 mb-1">
            No ingredients yet
          </h3>
          <p className="text-sm text-stone-500 mb-4">
            Add ingredients to build your library
          </p>
          <button onClick={onAdd} className="btn-primary">
            Add your first ingredient
          </button>
        </>
      )}
    </div>
  );
}
