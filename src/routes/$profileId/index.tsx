import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { Suspense, lazy, memo, useCallback, useMemo, useState } from "react";
import {
  Check,
  Home,
  Minus,
  Plus,
  Printer,
  ShoppingCart,
  Trash2,
  X,
} from "~/components/Icons";
import { useProfileId } from "~/contexts/ProfileContext";
import { useWarmQuery } from "~/lib/convexWarmQuery";
import { groupShoppingListByStore } from "~/lib/shoppingListUtils";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

const ConfirmModal = lazy(() =>
  import("~/components/Modal").then((m) => ({ default: m.ConfirmModal }))
);

export const Route = createFileRoute("/$profileId/")({
  component: ShoppingListPage,
});

function ShoppingListPage() {
  const profileId = useProfileId();
  const data = useWarmQuery(api.shoppingList.getAggregated, { profileId });

  const removeDish = useMutation(api.shoppingList.removeDish);
  const addDish = useMutation(api.shoppingList.addDish);
  const setDishCount = useMutation(api.shoppingList.setDishCount);
  const checkItem = useMutation(api.shoppingList.checkItem);
  const uncheckItem = useMutation(api.shoppingList.uncheckItem);
  const excludeIngredient = useMutation(api.shoppingList.excludeIngredient);
  const includeIngredient = useMutation(api.shoppingList.includeIngredient);
  const removeManualIngredient = useMutation(
    api.shoppingList.removeManualIngredient
  );
  const setManualIngredientQuantity = useMutation(
    api.shoppingList.setManualIngredientQuantity
  );
  const addManualIngredient = useMutation(api.shoppingList.addManualIngredient);
  const addMiscItem = useMutation(api.shoppingList.addMiscItem);
  const toggleMiscItem = useMutation(api.shoppingList.toggleMiscItem);
  const removeMiscItem = useMutation(api.shoppingList.removeMiscItem);
  const clearList = useMutation(api.shoppingList.clear);

  const [showMiscInput, setShowMiscInput] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const handleAddDish = useCallback(
    (dishId: Id<"dishes">) => {
      addDish({ profileId, dishId });
    },
    [profileId, addDish]
  );

  const handleSetDishCount = useCallback(
    (dishId: Id<"dishes">, count: number) => {
      setDishCount({ profileId, dishId, count });
    },
    [profileId, setDishCount]
  );

  const handleRemoveDish = useCallback(
    (dishId: Id<"dishes">) => {
      removeDish({ profileId, dishId });
    },
    [profileId, removeDish]
  );

  const handleToggleItem = useCallback(
    (ingredientId: Id<"ingredients">, isChecked: boolean) => {
      if (isChecked) {
        uncheckItem({ profileId, ingredientId });
      } else {
        checkItem({ profileId, ingredientId });
      }
    },
    [profileId, uncheckItem, checkItem]
  );

  const handleToggleExclude = useCallback(
    (ingredientId: Id<"ingredients">, isExcluded: boolean) => {
      if (isExcluded) {
        includeIngredient({ profileId, ingredientId });
      } else {
        excludeIngredient({ profileId, ingredientId });
      }
    },
    [profileId, includeIngredient, excludeIngredient]
  );

  const handleIncrementItem = useCallback(
    (ingredientId: Id<"ingredients">) => {
      addManualIngredient({ profileId, ingredientId, quantity: 1 });
    },
    [profileId, addManualIngredient]
  );

  const handleDecrementItem = useCallback(
    (ingredientId: Id<"ingredients">, manualQuantity: number) => {
      const newQty = manualQuantity - 1;
      if (newQty <= 0) {
        removeManualIngredient({ profileId, ingredientId });
      } else {
        setManualIngredientQuantity({
          profileId,
          ingredientId,
          quantity: newQty,
        });
      }
    },
    [profileId, removeManualIngredient, setManualIngredientQuantity]
  );

  const handleToggleMisc = useCallback(
    (itemId: string) => {
      toggleMiscItem({ profileId, itemId });
    },
    [profileId, toggleMiscItem]
  );

  const handleRemoveMisc = useCallback(
    (itemId: string) => {
      removeMiscItem({ profileId, itemId });
    },
    [profileId, removeMiscItem]
  );

  const handleAddMiscItem = useCallback(
    async (name: string, storeId?: Id<"stores">) => {
      setShowMiscInput(false);
      await addMiscItem({ profileId, name, storeId });
    },
    [profileId, addMiscItem]
  );

  const handleCloseMiscInput = useCallback(() => {
    setShowMiscInput(false);
  }, []);

  const { sections, totalItems, checkedItems } = useMemo(() => {
    if (!data) {
      return { sections: [], totalItems: 0, checkedItems: 0 };
    }
    return groupShoppingListByStore(data.stores, data.items, data.miscItems);
  }, [data]);

  if (!data) {
    return (
      <main className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-stone-800">Shopping List</h1>
        </div>
      </main>
    );
  }

  const isEmpty =
    data.selectedDishes.length === 0 &&
    data.items.length === 0 &&
    data.miscItems.length === 0;

  return (
    <main className="p-4">
      {/* Header. */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-800">Shopping List</h1>
          {!isEmpty && (
            <p className="text-sm text-stone-500">
              {checkedItems} of {totalItems} items
            </p>
          )}
        </div>
        {!isEmpty && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => window.print()}
              className="p-2 rounded-xl text-stone-400 hover:text-coral-500 hover:bg-coral-50 no-print"
              title="Print list"
            >
              <Printer className="w-5 h-5" />
            </button>
            <button
              onClick={() => setShowClearConfirm(true)}
              className="p-2 rounded-xl text-stone-400 hover:text-red-500 hover:bg-red-50 no-print"
              title="Clear list"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>

      {isEmpty ? (
        <EmptyState profileId={profileId} />
      ) : (
        <div className="space-y-6">
          {/* Selected dishes. */}
          <section className="no-print">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-stone-500 uppercase tracking-wide">
                Dishes ({data.selectedDishes.length})
              </h2>
              <Link
                to="/$profileId/dishes"
                params={{ profileId }}
                className="text-coral-500 text-sm font-medium flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {data.selectedDishes.map(({ dish, count }) =>
                dish ? (
                  <SelectedDishChip
                    key={dish._id}
                    dishId={dish._id}
                    name={dish.name}
                    count={count}
                    onIncrement={handleAddDish}
                    onSetCount={handleSetDishCount}
                    onRemove={handleRemoveDish}
                  />
                ) : null
              )}
            </div>
          </section>

          {/* Shopping items by store. */}
          <section>
            <div className="flex items-center justify-between mb-3 no-print">
              <h2 className="text-sm font-semibold text-stone-500 uppercase tracking-wide">
                Items to Buy
              </h2>
              <button
                onClick={() => setShowMiscInput(true)}
                className="text-coral-500 text-sm font-medium flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add Item
              </button>
            </div>

            {showMiscInput && (
              <AddMiscItemForm
                stores={data.stores}
                onAdd={handleAddMiscItem}
                onCancel={handleCloseMiscInput}
              />
            )}

            {/* Render all stores (in order) plus "Other" for no-store items. */}
            <div className="print-list">
              {sections.map(({ store, items, miscItems }) => {
                const storeId = store?._id ?? null;
                const storeColor = store?.color;

                return (
                  <div
                    key={storeId || "no-store"}
                    className="mb-4 store-section"
                  >
                    <div
                      className="store-header mb-2 flex items-center gap-2"
                      style={{
                        backgroundColor: storeColor
                          ? `${storeColor}20`
                          : undefined,
                        color: storeColor || undefined,
                      }}
                    >
                      {storeColor && (
                        <span
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: storeColor }}
                        />
                      )}
                      {store?.name || "Other"}
                    </div>
                    <div className="space-y-1">
                      {items.map((item) => (
                        <ShoppingItem
                          key={item.ingredientId}
                          ingredientId={item.ingredientId}
                          name={item.name}
                          totalCount={item.totalCount}
                          manualQuantity={item.manualQuantity}
                          isChecked={item.isChecked}
                          isExcluded={item.isExcluded}
                          onToggle={handleToggleItem}
                          onToggleExclude={handleToggleExclude}
                          onIncrement={handleIncrementItem}
                          onDecrement={handleDecrementItem}
                        />
                      ))}
                      {miscItems.map((item) => (
                        <MiscItemComponent
                          key={item.id}
                          id={item.id}
                          name={item.name}
                          checked={item.checked}
                          onToggle={handleToggleMisc}
                          onRemove={handleRemoveMisc}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Clear confirmation modal. */}
      {showClearConfirm && (
        <Suspense fallback={null}>
          <ConfirmModal
            title="Clear List?"
            message="This will remove all dishes and items from your shopping list."
            confirmLabel="Clear"
            onClose={() => setShowClearConfirm(false)}
            onConfirm={() => {
              clearList({ profileId });
              setShowClearConfirm(false);
            }}
          />
        </Suspense>
      )}
    </main>
  );
}

const AddMiscItemForm = memo(function AddMiscItemFormComponent({
  stores,
  onAdd,
  onCancel,
}: {
  stores: ReadonlyArray<{ _id: Id<"stores">; name: string }>;
  onAdd: (name: string, storeId?: Id<"stores">) => Promise<void>;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [storeId, setStoreId] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const selectedStoreId = storeId ? (storeId as Id<"stores">) : undefined;
    setName("");
    setStoreId("");
    await onAdd(trimmed, selectedStoreId);
  };

  return (
    <form onSubmit={handleSubmit} className="card mb-4 no-print">
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Item name"
        className="input mb-2"
        autoFocus
      />
      <select
        value={storeId}
        onChange={(e) => setStoreId(e.target.value)}
        className="input mb-2"
      >
        <option value="">Select store (optional)</option>
        {stores.map((store) => (
          <option key={store._id} value={store._id}>
            {store.name}
          </option>
        ))}
      </select>
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="flex-1 btn-secondary">
          Cancel
        </button>
        <button
          type="submit"
          disabled={!name.trim()}
          className="flex-1 btn-primary"
        >
          Add
        </button>
      </div>
    </form>
  );
});

const SelectedDishChip = memo(function SelectedDishChipComponent({
  dishId,
  name,
  count,
  onIncrement,
  onSetCount,
  onRemove,
}: {
  dishId: Id<"dishes">;
  name: string;
  count: number;
  onIncrement: (dishId: Id<"dishes">) => void;
  onSetCount: (dishId: Id<"dishes">, count: number) => void;
  onRemove: (dishId: Id<"dishes">) => void;
}) {
  return (
    <div className="chip flex items-center gap-2">
      <span>{name}</span>
      <div className="flex items-center bg-white/50 rounded-full">
        <button
          onClick={() => onSetCount(dishId, Math.max(0, count - 1))}
          className="p-2 rounded-full hover:bg-white"
        >
          <Minus className="w-4 h-4" />
        </button>
        <span className="text-sm font-bold w-5 text-center">{count}</span>
        <button
          onClick={() => onIncrement(dishId)}
          className="p-2 rounded-full hover:bg-white"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
      <button
        onClick={() => onRemove(dishId)}
        className="p-1.5 rounded-full hover:bg-white"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
});

const ShoppingItem = memo(function ShoppingItemComponent({
  ingredientId,
  name,
  totalCount,
  manualQuantity,
  isChecked,
  isExcluded,
  onToggle,
  onToggleExclude,
  onIncrement,
  onDecrement,
}: {
  ingredientId: Id<"ingredients">;
  name: string;
  totalCount: number;
  manualQuantity: number;
  isChecked: boolean;
  isExcluded: boolean;
  onToggle: (ingredientId: Id<"ingredients">, isChecked: boolean) => void;
  onToggleExclude: (ingredientId: Id<"ingredients">, isExcluded: boolean) => void;
  onIncrement: (ingredientId: Id<"ingredients">) => void;
  onDecrement: (ingredientId: Id<"ingredients">, manualQuantity: number) => void;
}) {
  const isDimmed = isChecked || isExcluded;
  const dishCount = totalCount - manualQuantity;
  const hasManual = manualQuantity > 0;

  return (
    <div
      className={`print-item flex items-center gap-3 p-3 bg-white rounded-xl transition-opacity ${
        isDimmed ? "opacity-40" : ""
      }`}
    >
      <button
        onClick={() => onToggle(ingredientId, isChecked)}
        className={`checkbox ${isChecked ? "checkbox-checked" : ""}`}
      >
        {isChecked && <Check className="w-4 h-4" />}
      </button>
      <span
        className={`flex-1 font-medium ${
          isDimmed ? "line-through text-stone-400" : "text-stone-700"
        }`}
      >
        {name}
        {totalCount > 1 && (
          <span className={isDimmed ? "text-stone-400" : "text-coral-500"}>
            {" "}
            ({totalCount})
          </span>
        )}
      </span>
      {/* Quantity stepper for extras. */}
      <div className="flex items-center gap-1 no-print">
        <button
          onClick={() => onDecrement(ingredientId, manualQuantity)}
          disabled={!hasManual}
          className={`p-2 rounded-full transition-colors ${
            hasManual
              ? "text-stone-500 hover:bg-stone-100 hover:text-stone-700"
              : "text-stone-200 cursor-not-allowed"
          }`}
          title="Remove one extra"
        >
          <Minus className="w-4 h-4" />
        </button>
        <span
          className={`w-6 text-center text-sm font-semibold ${
            hasManual ? "text-sage-600" : "text-stone-300"
          }`}
          title={
            hasManual
              ? `${manualQuantity} extra${manualQuantity !== 1 ? "s" : ""} (${dishCount} from dishes)`
              : "No extras added"
          }
        >
          {manualQuantity}
        </span>
        <button
          onClick={() => onIncrement(ingredientId)}
          className="p-2 rounded-full text-stone-500 hover:bg-sage-100 hover:text-sage-700 transition-colors"
          title="Add one extra"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
      <button
        onClick={() => onToggleExclude(ingredientId, isExcluded)}
        className={`p-1.5 rounded-lg transition-colors no-print ${
          isExcluded
            ? "text-coral-500 bg-coral-50"
            : "text-stone-300 hover:text-stone-500 hover:bg-stone-100"
        }`}
        title={isExcluded ? "Add back to list" : "Have it at home"}
      >
        <Home className="w-4 h-4" />
      </button>
    </div>
  );
});

const MiscItemComponent = memo(function MiscItemRow({
  id,
  name,
  checked,
  onToggle,
  onRemove,
}: {
  id: string;
  name: string;
  checked: boolean;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div
      className={`print-item flex items-center gap-3 p-3 bg-white rounded-xl transition-opacity ${
        checked ? "opacity-50" : ""
      }`}
    >
      <button
        onClick={() => onToggle(id)}
        className={`checkbox ${checked ? "checkbox-checked" : ""}`}
      >
        {checked && <Check className="w-4 h-4" />}
      </button>
      <span
        className={`flex-1 font-medium ${
          checked ? "line-through text-stone-400" : "text-stone-700"
        }`}
      >
        {name}
      </span>
      <button
        onClick={() => onRemove(id)}
        className="p-1.5 rounded-lg text-stone-300 hover:text-red-500 hover:bg-red-50 no-print"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
});

function EmptyState({ profileId }: { profileId: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 bg-coral-100 rounded-full flex items-center justify-center mb-4">
        <ShoppingCart className="w-8 h-8 text-coral-500" />
      </div>
      <h3 className="font-semibold text-stone-700 mb-1">List is empty</h3>
      <p className="text-sm text-stone-500 mb-4">
        Add dishes to start building your shopping list
      </p>
      <Link
        to="/$profileId/dishes"
        params={{ profileId }}
        className="btn-primary inline-block"
      >
        Add dishes
      </Link>
    </div>
  );
}
