import { memo, useCallback } from "react";
import { Package, Pencil } from "~/components/Icons";
import { QuantityStepper } from "./QuantityStepper";
import type { Id } from "../../convex/_generated/dataModel";

// Grid-style ingredient card with tap-to-add and inline stepper.
export const IngredientCard = memo(function IngredientCardComponent({
  id,
  name,
  quantity,
  onIncrement,
  onDecrement,
  onEdit,
}: {
  id: Id<"ingredients">;
  name: string;
  quantity: number;
  onIncrement: (id: Id<"ingredients">, name: string) => void;
  onDecrement: (id: Id<"ingredients">, quantity: number) => void;
  onEdit?: (id: Id<"ingredients">) => void;
}) {
  const isSelected = quantity > 0;

  const handleIncrement = useCallback(() => {
    onIncrement(id, name);
  }, [id, name, onIncrement]);

  const handleDecrement = useCallback(() => {
    onDecrement(id, quantity);
  }, [id, quantity, onDecrement]);

  return (
    <div className="relative pt-1.5 px-1.5">
      {onEdit && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(id);
          }}
          className="absolute top-0.5 left-1 w-5 h-5 bg-stone-400 text-white rounded-full flex items-center justify-center shadow hover:bg-stone-600 z-10"
        >
          <Pencil className="w-2.5 h-2.5" />
        </button>
      )}

      <div
        className={`w-full flex flex-col items-center rounded-xl transition-all shadow-sm ${
          isSelected ? "bg-coral-50 ring-2 ring-coral-500" : "bg-white"
        }`}
      >
        {/* Tappable card body. */}
        <button
          type="button"
          onClick={handleIncrement}
          className="w-full flex flex-col items-center p-2 pb-1"
        >
          <div
            className={`w-9 h-9 rounded-lg mb-1 flex items-center justify-center flex-shrink-0 ${
              isSelected
                ? "bg-coral-200"
                : "bg-gradient-to-br from-coral-100 to-warm-200"
            }`}
          >
            <Package
              className={`w-4 h-4 ${isSelected ? "text-coral-500" : "text-coral-300"}`}
            />
          </div>
          <span
            className={`text-[11px] font-medium text-center truncate w-full ${
              isSelected ? "text-coral-700" : "text-stone-700"
            }`}
          >
            {name}
          </span>
        </button>

        {/* Stepper — always takes space, controls visible when selected. */}
        <QuantityStepper
          quantity={quantity}
          onIncrement={handleIncrement}
          onDecrement={handleDecrement}
          visible={isSelected}
        />
      </div>
    </div>
  );
});
