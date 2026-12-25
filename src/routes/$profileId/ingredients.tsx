import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Package, Plus } from "~/components/Icons";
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
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingIngredient, setEditingIngredient] = useState<{
    id: Id<"ingredients">;
    name: string;
    storeId?: Id<"stores">;
  } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<Id<"ingredients"> | null>(
    null
  );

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

  const setStoreFilter = useCallback(
    (store: string | undefined) => {
      navigate({
        to: "/$profileId/ingredients",
        params: { profileId },
        search: { store },
        replace: true,
      });
    },
    [navigate, profileId]
  );

  // Sort ingredients once when the list changes instead of on every search/tap.
  const sortedIngredients = useMemo(() => {
    if (!ingredients) return [];
    return [...ingredients].sort((a, b) => a.name.localeCompare(b.name));
  }, [ingredients]);

  const ingredientById = useMemo(() => {
    const map = new Map<
      Id<"ingredients">,
      { _id: Id<"ingredients">; name: string; storeId?: Id<"stores"> }
    >();
    if (!ingredients) return map;
    for (const ing of ingredients) {
      map.set(ing._id, ing);
    }
    return map;
  }, [ingredients]);

  // Count ingredients per store for filter chips.
  const ingredientCountByStore = useMemo(() => {
    const counts = new Map<string | null, number>();
    if (!ingredients) return counts;
    for (const ing of ingredients) {
      const key = ing.storeId || null;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    return counts;
  }, [ingredients]);

  // Build a map of manual ingredient quantities.
  const rawManualIngredients = shoppingList?.manualIngredients;
  const manualQuantities = useMemo(() => {
    const map = new Map<Id<"ingredients">, number>();
    if (!rawManualIngredients) return map;
    for (const item of rawManualIngredients) {
      map.set(item.ingredientId, item.quantity);
    }
    return map;
  }, [rawManualIngredients]);

  const filteredIngredients = useMemo(() => {
    if (!search && !storeFilter) return sortedIngredients;
    const lowerSearch = search.toLowerCase();
    return sortedIngredients.filter((ing) => {
      if (lowerSearch && !ing.name.toLowerCase().includes(lowerSearch)) {
        return false;
      }
      if (storeFilter === "none") {
        return !ing.storeId;
      }
      if (storeFilter && ing.storeId !== storeFilter) {
        return false;
      }
      return true;
    });
  }, [sortedIngredients, search, storeFilter]);

  const handleIncrement = useCallback(
    (ingredientId: Id<"ingredients">) => {
      addToList({ profileId, ingredientId });
    },
    [profileId, addToList]
  );

  const handleDecrement = useCallback(
    (ingredientId: Id<"ingredients">, currentQuantity: number) => {
      setQuantity({
        profileId,
        ingredientId,
        quantity: currentQuantity - 1,
      });
    },
    [profileId, setQuantity]
  );

  const handleEdit = useCallback(
    (ingredientId: Id<"ingredients">) => {
      const ingredient = ingredientById.get(ingredientId);
      if (!ingredient) return;
      setEditingIngredient({
        id: ingredient._id,
        name: ingredient.name,
        storeId: ingredient.storeId,
      });
    },
    [ingredientById]
  );

  const handleCreate = useCallback(
    async ({ name, storeId }: { name: string; storeId?: Id<"stores"> }) => {
      await createIngredient({ profileId, name, storeId });
      toast.success(`Added "${name}"`);
    },
    [profileId, createIngredient]
  );

  const handleUpdate = useCallback(
    async ({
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
    },
    [profileId, updateIngredient]
  );

  const handleDelete = useCallback(
    async (id: Id<"ingredients">) => {
      await deleteIngredient({ profileId, id });
      setDeleteConfirm(null);
    },
    [profileId, deleteIngredient]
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
                isSelected ? "text-white" : "text-stone-600 hover:opacity-80"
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
        <EmptyState searchQuery={search} onAdd={() => setShowAddModal(true)} />
      ) : (
        <div className="grid grid-cols-3 gap-0.5">
          {filteredIngredients.map((ingredient) => (
            <IngredientCard
              key={ingredient._id}
              id={ingredient._id}
              name={ingredient.name}
              quantity={manualQuantities.get(ingredient._id) || 0}
              onIncrement={handleIncrement}
              onDecrement={handleDecrement}
              onEdit={handleEdit}
            />
          ))}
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
