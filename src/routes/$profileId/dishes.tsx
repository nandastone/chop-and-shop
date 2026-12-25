import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { memo, useCallback, useMemo, useState } from "react";
import { ChefHat, Minus, Pencil, Plus } from "~/components/Icons";
import { SearchInput } from "~/components/SearchInput";
import { useProfileId } from "~/contexts/ProfileContext";
import { useWarmQuery } from "~/lib/convexWarmQuery";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

export const Route = createFileRoute("/$profileId/dishes")({
  component: DishesPage,
});

function DishesPage() {
  const profileId = useProfileId();
  const navigate = useNavigate();
  const dishes = useWarmQuery(api.dishes.listWithIngredients, { profileId });
  const shoppingList = useWarmQuery(api.shoppingList.get, { profileId });
  const addDish = useMutation(api.shoppingList.addDish);
  const setDishCount = useMutation(api.shoppingList.setDishCount);
  const [search, setSearch] = useState("");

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

  const handleEditDish = useCallback(
    (dishId: Id<"dishes">) => {
      navigate({
        to: "/$profileId/dish/$id",
        params: { profileId, id: dishId },
      });
    },
    [navigate, profileId]
  );

  // Build a map of dish ID -> count in shopping list.
  const selectedDishes = shoppingList?.selectedDishes;
  const dishCounts = useMemo(() => {
    if (!selectedDishes) return new Map<Id<"dishes">, number>();
    return new Map<Id<"dishes">, number>(
      selectedDishes.map(
        (d: { dishId: Id<"dishes">; count: number }) => [d.dishId, d.count]
      )
    );
  }, [selectedDishes]);

  const filteredDishes = useMemo(() => {
    if (!dishes) return [];
    if (!search) return dishes;
    const lower = search.toLowerCase();
    return dishes.filter((dish) => dish.name.toLowerCase().includes(lower));
  }, [dishes, search]);

  if (!dishes || !shoppingList) {
    return (
      <main className="p-4">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-stone-800">Dishes</h1>
            <p className="text-sm text-stone-500">Your meal library</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="p-4">
      {/* Header. */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-stone-800">Dishes</h1>
          <p className="text-sm text-stone-500">Your meal library</p>
        </div>
        <Link
          to="/$profileId/dish/new"
          params={{ profileId }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span>Add</span>
        </Link>
      </div>

      {/* Search. */}
      <SearchInput
        value={search}
        onChange={setSearch}
        placeholder="Search dishes..."
        className="mb-4"
      />

      {/* Dish list. */}
      {filteredDishes.length === 0 ? (
        <EmptyState hasSearch={search.length > 0} profileId={profileId} />
      ) : (
        <div className="space-y-3">
          {filteredDishes.map((dish) => (
            <DishCard
              key={dish._id}
              dish={dish}
              listCount={dishCounts.get(dish._id) || 0}
              onAdd={handleAddDish}
              onSetCount={handleSetDishCount}
              onEdit={handleEditDish}
            />
          ))}
        </div>
      )}
    </main>
  );
}

const VISIBLE_INGREDIENT_LIMIT = 6;

const DishCard = memo(function DishCardComponent({
  dish,
  listCount,
  onAdd,
  onSetCount,
  onEdit,
}: {
  dish: {
    _id: Id<"dishes">;
    name: string;
    items: Array<{
      ingredientId: Id<"ingredients">;
      quantity: number;
      ingredientName?: string;
    }>;
  };
  listCount: number;
  onAdd: (dishId: Id<"dishes">) => void;
  onSetCount: (dishId: Id<"dishes">, count: number) => void;
  onEdit: (dishId: Id<"dishes">) => void;
}) {
  const isInList = listCount > 0;
  const [expanded, setExpanded] = useState(false);

  const visibleItems = expanded
    ? dish.items
    : dish.items.slice(0, VISIBLE_INGREDIENT_LIMIT);
  const hiddenCount = dish.items.length - VISIBLE_INGREDIENT_LIMIT;

  return (
    <div
      className={`card relative transition-all ${isInList ? "ring-2 ring-coral-500 bg-coral-50" : ""}`}
    >
      {/* Edit button. */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEdit(dish._id);
        }}
        className="absolute -top-2 -left-2 w-6 h-6 bg-stone-400 text-white rounded-full flex items-center justify-center shadow hover:bg-stone-600 z-10"
      >
        <Pencil className="w-3 h-3" />
      </button>

      <div className="flex items-start gap-3">
        {/* Clickable card content. */}
        <button
          type="button"
          onClick={() => onAdd(dish._id)}
          className="flex-1 text-left"
        >
          <h3 className="font-semibold text-stone-800 mb-1">{dish.name}</h3>
          <p className="text-sm text-stone-500">
            {dish.items.length} ingredient{dish.items.length !== 1 ? "s" : ""}
          </p>
        </button>

        {/* Stepper. */}
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isInList ? (
            <>
              <button
                type="button"
                onClick={() => onSetCount(dish._id, listCount - 1)}
                className="w-7 h-7 rounded-full bg-coral-500 text-white flex items-center justify-center hover:bg-coral-600"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-sm font-bold text-coral-700 min-w-[1.25rem] text-center">
                {listCount}
              </span>
              <button
                type="button"
                onClick={() => onAdd(dish._id)}
                className="w-7 h-7 rounded-full bg-coral-500 text-white flex items-center justify-center hover:bg-coral-600"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onAdd(dish._id)}
              className="w-7 h-7 rounded-full bg-coral-500 text-white flex items-center justify-center hover:bg-coral-600"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Ingredient chips — full width. */}
      {dish.items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {visibleItems.map((item) => (
            <span
              key={item.ingredientId}
              className={`text-xs px-2 py-0.5 rounded-full ${
                isInList
                  ? "bg-coral-200 text-coral-800"
                  : "bg-warm-100 text-stone-600"
              }`}
            >
              {item.ingredientName || "Unknown"}
            </span>
          ))}
          {!expanded && hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className={`text-xs font-medium px-2 py-0.5 ${
                isInList ? "text-coral-600" : "text-stone-400"
              }`}
            >
              +{hiddenCount} more
            </button>
          )}
        </div>
      )}
    </div>
  );
});

function EmptyState({
  hasSearch,
  profileId,
}: {
  hasSearch: boolean;
  profileId: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 bg-coral-100 rounded-full flex items-center justify-center mb-4">
        <ChefHat className="w-8 h-8 text-coral-500" />
      </div>
      {hasSearch ? (
        <>
          <h3 className="font-semibold text-stone-700 mb-1">No dishes found</h3>
          <p className="text-sm text-stone-500">Try a different search term</p>
        </>
      ) : (
        <>
          <h3 className="font-semibold text-stone-700 mb-1">No dishes yet</h3>
          <p className="text-sm text-stone-500 mb-4">
            Add your first dish to get started
          </p>
          <Link
            to="/$profileId/dish/new"
            params={{ profileId }}
            className="btn-primary"
          >
            Add your first dish
          </Link>
        </>
      )}
    </div>
  );
}
