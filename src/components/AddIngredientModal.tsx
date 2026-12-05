import { useState } from "react";
import { Modal } from "~/components/Modal";
import type { Id } from "../../convex/_generated/dataModel";

export function AddIngredientModal({
  initialName = "",
  ingredients,
  stores,
  onClose,
  onSubmit,
}: {
  initialName?: string;
  ingredients: ReadonlyArray<{ name: string }>;
  stores: ReadonlyArray<{ _id: Id<"stores">; name: string }>;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    storeId?: Id<"stores">;
  }) => Promise<void> | void;
}) {
  const [name, setName] = useState(initialName);
  const [storeId, setStoreId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmedName = name.trim();
  const duplicate = trimmedName
    ? ingredients.find(
        (i) => i.name.toLowerCase() === trimmedName.toLowerCase()
      )
    : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName || duplicate || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        storeId: storeId ? (storeId as Id<"stores">) : undefined,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal onClose={onClose} title="New Ingredient">
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ingredient name"
          className={`input mb-3 ${duplicate ? "border-red-500" : ""}`}
          autoFocus
        />
        {duplicate && (
          <p className="text-red-500 text-sm mb-3 -mt-2">
            "{duplicate.name}" already exists silly billy
          </p>
        )}
        <select
          value={storeId}
          onChange={(e) => setStoreId(e.target.value)}
          className="input mb-4"
        >
          <option value="">Select store (optional)</option>
          {stores.map((store) => (
            <option key={store._id} value={store._id}>
              {store.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 btn-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!trimmedName || !!duplicate || isSubmitting}
            className="flex-1 btn-primary"
          >
            Create
          </button>
        </div>
      </form>
    </Modal>
  );
}
