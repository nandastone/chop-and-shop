import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import { Suspense, lazy, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Package,
  Pencil,
  Plus,
  Store,
  Trash2,
  Upload,
  X,
} from "~/components/Icons";
import { useProfileId } from "~/contexts/ProfileContext";
import { useWarmQuery } from "~/lib/convexWarmQuery";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

const AddStoreModal = lazy(() =>
  import("~/components/AddStoreModal").then((m) => ({
    default: m.AddStoreModal,
  }))
);
const ConfirmModal = lazy(() =>
  import("~/components/Modal").then((m) => ({ default: m.ConfirmModal }))
);

// Predefined color palette for stores.
const COLOR_PALETTE = [
  "#f97352", // coral
  "#63a348", // sage
  "#e9a36e", // warm
  "#6366f1", // indigo
  "#ec4899", // pink
  "#8b5cf6", // violet
  "#14b8a6", // teal
  "#f59e0b", // amber
  "#ef4444", // red
  "#3b82f6", // blue
];

export const Route = createFileRoute("/$profileId/stores")({
  component: StoresPage,
});

function StoresPage() {
  const profileId = useProfileId();
  const stores = useWarmQuery(api.stores.listWithCounts, { profileId });

  const createStore = useMutation(api.stores.create);
  const updateStore = useMutation(api.stores.update);
  const removeStore = useMutation(api.stores.remove);
  const reorderStores = useMutation(api.stores.reorder);
  const generateUploadUrl = useMutation(api.stores.generateUploadUrl);

  const [showAddForm, setShowAddForm] = useState(false);

  const [editingStore, setEditingStore] = useState<{
    id: Id<"stores">;
    name: string;
    color?: string;
    imageId?: Id<"_storage">;
    imageUrl?: string | null;
  } | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);
  const [isUploadingEdit, setIsUploadingEdit] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<Id<"stores"> | null>(null);

  const editImageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (editImagePreview) URL.revokeObjectURL(editImagePreview);
    };
  }, [editImagePreview]);

  if (!stores) {
    return (
      <main className="p-4">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-stone-800">Stores</h1>
            <p className="text-sm text-stone-500">Manage where you shop</p>
          </div>
        </div>
      </main>
    );
  }

  const handleEditImageUpload = async (file: File) => {
    setIsUploadingEdit(true);
    try {
      const { uploadResizedStoreImage } = await import("~/lib/imageResize");
      const result = await uploadResizedStoreImage(file, () =>
        generateUploadUrl()
      );
      setEditingStore((prev) =>
        prev
          ? { ...prev, imageId: result.storageId as Id<"_storage"> }
          : null
      );
      setEditImagePreview(result.previewUrl);
    } finally {
      setIsUploadingEdit(false);
    }
  };

  const handleAddStore = async (data: {
    name: string;
    color?: string;
    imageId?: Id<"_storage">;
  }) => {
    await createStore({
      profileId,
      name: data.name,
      color: data.color,
      imageId: data.imageId,
    });
  };

  const handleUpdateStore = async () => {
    if (!editingStore || !editingStore.name.trim()) return;
    await updateStore({
      id: editingStore.id,
      name: editingStore.name.trim(),
      color: editingStore.color,
      imageId: editingStore.imageId,
    });
    setEditingStore(null);
    setEditImagePreview(null);
  };

  const handleDeleteStore = async (id: Id<"stores">) => {
    await removeStore({ id, profileId });
    setDeleteConfirm(null);
  };

  const handleMoveUp = async (index: number) => {
    if (index === 0) return;
    const newOrder = [...stores];
    [newOrder[index - 1], newOrder[index]] = [
      newOrder[index],
      newOrder[index - 1],
    ];
    await reorderStores({ orderedIds: newOrder.map((s) => s._id) });
  };

  const handleMoveDown = async (index: number) => {
    if (index === stores.length - 1) return;
    const newOrder = [...stores];
    [newOrder[index], newOrder[index + 1]] = [
      newOrder[index + 1],
      newOrder[index],
    ];
    await reorderStores({ orderedIds: newOrder.map((s) => s._id) });
  };

  const startEditing = (store: (typeof stores)[0]) => {
    setEditingStore({
      id: store._id,
      name: store.name,
      color: store.color,
      imageId: store.imageId,
      imageUrl: store.imageUrl,
    });
    setEditImagePreview(null);
  };

  return (
    <main className="p-4">
      {/* Header. */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-stone-800">Stores</h1>
          <p className="text-sm text-stone-500">
            Manage where you shop
          </p>
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="btn-primary flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span>Add</span>
        </button>
      </div>

      {/* Add form modal. */}
      {showAddForm && (
        <Suspense fallback={null}>
          <AddStoreModal
            onClose={() => setShowAddForm(false)}
            onSubmit={handleAddStore}
            generateUploadUrl={() => generateUploadUrl()}
          />
        </Suspense>
      )}

      {/* Store list. */}
      {stores.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-stone-400 mb-2">
            Tap to view ingredients. Shopping list items are grouped by store order.
          </p>
          {stores.map((store, index) => (
            <div key={store._id}>
              {editingStore?.id === store._id ? (
                <div className="card">
                  {/* Edit form inline. */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleUpdateStore();
                    }}
                  >
                    {/* Image upload for edit. */}
                    <div className="mb-3 flex items-center gap-3">
                      <input
                        ref={editImageInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handleEditImageUpload(file);
                          }
                        }}
                      />
                      {/* Thumbnail preview. */}
                      {(editImagePreview || editingStore.imageUrl) && (
                        <div className="w-12 h-12 rounded-lg bg-white border border-stone-200 overflow-hidden flex-shrink-0">
                          <img
                            src={editImagePreview || editingStore.imageUrl || ""}
                            alt="Preview"
                            className="w-full h-full object-contain p-1"
                          />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => editImageInputRef.current?.click()}
                        disabled={isUploadingEdit}
                        className="flex-1 h-12 rounded-xl border-2 border-dashed border-stone-200 hover:border-coral-300 flex items-center justify-center gap-2 transition-colors"
                      >
                        {isUploadingEdit ? (
                          <span className="text-sm text-stone-400">Uploading...</span>
                        ) : (
                          <>
                            <Upload className="w-4 h-4 text-stone-400" />
                            <span className="text-sm text-stone-400">
                              {editImagePreview || editingStore.imageUrl ? "Change" : "Upload"} image
                            </span>
                          </>
                        )}
                      </button>
                      {(editImagePreview || editingStore.imageUrl) && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStore({ ...editingStore, imageId: undefined, imageUrl: null });
                            setEditImagePreview(null);
                          }}
                          className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {/* Name input. */}
                    <input
                      type="text"
                      value={editingStore.name}
                      onChange={(e) =>
                        setEditingStore({ ...editingStore, name: e.target.value })
                      }
                      className="input py-2 mb-3"
                      autoFocus
                    />

                    {/* Color picker. */}
                    <div className="mb-3">
                      <div className="flex flex-wrap gap-2">
                        {COLOR_PALETTE.map((color) => (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setEditingStore({ ...editingStore, color })}
                            className={`w-6 h-6 rounded-full transition-all ${
                              editingStore.color === color
                                ? "ring-2 ring-offset-1 ring-stone-400 scale-110"
                                : "hover:scale-105"
                            }`}
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        <button
                          type="button"
                          onClick={() => setEditingStore({ ...editingStore, color: undefined })}
                          className={`w-6 h-6 rounded-full border-2 border-dashed border-stone-300 flex items-center justify-center transition-all ${
                            !editingStore.color
                              ? "ring-2 ring-offset-1 ring-stone-400 scale-110"
                              : "hover:scale-105"
                          }`}
                        >
                          <X className="w-3 h-3 text-stone-400" />
                        </button>
                      </div>
                    </div>

                    {/* Buttons. */}
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={isUploadingEdit}
                        className="p-2 rounded-xl bg-sage-100 text-sage-600"
                      >
                        <Check className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStore(null);
                          setEditImagePreview(null);
                        }}
                        className="p-2 rounded-xl hover:bg-stone-100"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <Link
                  to="/$profileId/ingredients"
                  params={{ profileId }}
                  search={{ store: store._id }}
                  className="card flex items-center gap-3 hover:bg-stone-50 transition-colors"
                >
                  {/* Reorder buttons. */}
                  <div
                    className="flex flex-col gap-0.5"
                    onClick={(e) => e.preventDefault()}
                  >
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        handleMoveUp(index);
                      }}
                      disabled={index === 0}
                      className="p-1 text-stone-300 hover:text-stone-500 disabled:opacity-30"
                      aria-label="Move store up"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        handleMoveDown(index);
                      }}
                      disabled={index === stores.length - 1}
                      className="p-1 text-stone-300 hover:text-stone-500 disabled:opacity-30"
                      aria-label="Move store down"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Store image/icon. */}
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center overflow-hidden flex-shrink-0 bg-white"
                    style={{
                      backgroundColor: store.imageUrl ? "#ffffff" : (store.color ? `${store.color}20` : "#ffebe5"),
                    }}
                  >
                    {store.imageUrl ? (
                      <img
                        src={store.imageUrl}
                        alt={store.name}
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <Store
                        className="w-6 h-6"
                        style={{ color: store.color || "#f97352" }}
                      />
                    )}
                  </div>

                  {/* Store info. */}
                  <div className="flex-1 min-w-0">
                    <span className="font-medium text-stone-700 block truncate">
                      {store.name}
                    </span>
                    {store.ingredientCount > 0 && (
                      <div className="flex items-center gap-1 text-xs text-stone-400 mt-0.5">
                        <Package className="w-3 h-3" />
                        <span>
                          {store.ingredientCount} ingredient
                          {store.ingredientCount !== 1 ? "s" : ""}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Color indicator dot. */}
                  {store.color && (
                    <div
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: store.color }}
                    />
                  )}

                  {/* Edit button. */}
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      startEditing(store);
                    }}
                    className="p-2 rounded-xl text-stone-400 hover:text-stone-600 hover:bg-stone-100"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>

                  {/* Delete button. */}
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      setDeleteConfirm(store._id);
                    }}
                    className="p-2 rounded-xl text-stone-400 hover:text-red-500 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </Link>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Delete confirmation. */}
      {deleteConfirm && (
        <Suspense fallback={null}>
          <ConfirmModal
            title="Delete Store?"
            message="Ingredients assigned to this store will become unassigned."
            confirmLabel="Delete"
            onClose={() => setDeleteConfirm(null)}
            onConfirm={() => handleDeleteStore(deleteConfirm)}
          />
        </Suspense>
      )}
    </main>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 bg-coral-100 rounded-full flex items-center justify-center mb-4">
        <Store className="w-8 h-8 text-coral-500" />
      </div>
      <h3 className="font-semibold text-stone-700 mb-1">No stores yet</h3>
      <p className="text-sm text-stone-500">
        Add stores to organize your shopping list by location
      </p>
    </div>
  );
}
