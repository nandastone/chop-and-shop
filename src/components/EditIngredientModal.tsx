import { useState } from "react";
import { Trash2 } from "~/components/Icons";
import { Modal } from "~/components/Modal";
import type { Id } from "../../convex/_generated/dataModel";

export function EditIngredientModal({
  ingredient,
  ingredients,
  stores,
  onClose,
  onSave,
  onRequestDelete,
}: {
  ingredient: {
    id: Id<"ingredients">;
    name: string;
    storeId?: Id<"stores">;
  };
  ingredients: ReadonlyArray<{ _id: Id<"ingredients">; name: string }>;
  stores: ReadonlyArray<{ _id: Id<"stores">; name: string }>;
  onClose: () => void;
  onSave: (data: {
    id: Id<"ingredients">;
    name: string;
    storeId?: Id<"stores">;
  }) => Promise<void>;
  onRequestDelete: (id: Id<"ingredients">) => void;
}) {
  const [name, setName] = useState(ingredient.name);
  const [storeId, setStoreId] = useState<Id<"stores"> | undefined>(
    ingredient.storeId
  );

  const trimmedName = name.trim();
  const editDuplicate = trimmedName
    ? ingredients.find(
        (i) =>
          i._id !== ingredient.id &&
          i.name.toLowerCase() === trimmedName.toLowerCase()
      )
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName || editDuplicate) return;
    await onSave({
      id: ingredient.id,
      name: trimmedName,
      storeId,
    });
    onClose();
  };

  return (
    <Modal onClose={onClose} title="Edit Ingredient">
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ingredient name"
          className={`input mb-3 ${editDuplicate ? "border-red-500" : ""}`}
          autoFocus
        />
        {editDuplicate && (
          <p className="text-red-500 text-sm mb-3 -mt-2">
            "{editDuplicate.name}" already exists silly billy
          </p>
        )}
        <select
          value={storeId || ""}
          onChange={(e) =>
            setStoreId(
              e.target.value ? (e.target.value as Id<"stores">) : undefined
            )
          }
          className="input mb-4"
        >
          <option value="">No store</option>
          {stores.map((store) => (
            <option key={store._id} value={store._id}>
              {store.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              onRequestDelete(ingredient.id);
              onClose();
            }}
            className="p-2.5 rounded-xl text-red-500 hover:bg-red-50"
          >
            <Trash2 className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!trimmedName || !!editDuplicate}
            className="flex-1 btn-primary"
          >
            Save
          </button>
        </div>
      </form>
    </Modal>
  );
}
