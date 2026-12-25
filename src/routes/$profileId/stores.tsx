import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation } from "convex/react";
import {
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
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

// Predefined color palette for inline store editing.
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
  const [editingStoreId, setEditingStoreId] = useState<Id<"stores"> | null>(
    null
  );
  const [deleteConfirm, setDeleteConfirm] = useState<Id<"stores"> | null>(null);

  const storesRef = useRef(stores);
  storesRef.current = stores;

  const handleAddStore = useCallback(
    async (data: {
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
    },
    [profileId, createStore]
  );

  const handleUpdateStore = useCallback(
    async (data: {
      id: Id<"stores">;
      name: string;
      color?: string;
      imageId?: Id<"_storage">;
    }) => {
      await updateStore(data);
      setEditingStoreId(null);
    },
    [updateStore]
  );

  const handleDeleteStore = useCallback(
    async (id: Id<"stores">) => {
      await removeStore({ id, profileId });
      setDeleteConfirm(null);
    },
    [profileId, removeStore]
  );

  const handleMoveUp = useCallback(
    async (index: number) => {
      const current = storesRef.current;
      if (!current || index === 0) return;
      const newOrder = [...current];
      [newOrder[index - 1], newOrder[index]] = [
        newOrder[index],
        newOrder[index - 1],
      ];
      await reorderStores({ orderedIds: newOrder.map((s) => s._id) });
    },
    [reorderStores]
  );

  const handleMoveDown = useCallback(
    async (index: number) => {
      const current = storesRef.current;
      if (!current || index === current.length - 1) return;
      const newOrder = [...current];
      [newOrder[index], newOrder[index + 1]] = [
        newOrder[index + 1],
        newOrder[index],
      ];
      await reorderStores({ orderedIds: newOrder.map((s) => s._id) });
    },
    [reorderStores]
  );

  const handleRequestUploadUrl = useCallback(
    () => generateUploadUrl(),
    [generateUploadUrl]
  );

  const handleCancelEdit = useCallback(() => {
    setEditingStoreId(null);
  }, []);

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

  return (
    <main className="p-4">
      {/* Header. */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-stone-800">Stores</h1>
          <p className="text-sm text-stone-500">Manage where you shop</p>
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
            generateUploadUrl={handleRequestUploadUrl}
          />
        </Suspense>
      )}

      {/* Store list. */}
      {stores.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-stone-400 mb-2">
            Tap to view ingredients. Shopping list items are grouped by store
            order.
          </p>
          {stores.map((store, index) => (
            <div key={store._id}>
              {editingStoreId === store._id ? (
                <StoreEditCard
                  store={store}
                  onSave={handleUpdateStore}
                  onCancel={handleCancelEdit}
                  generateUploadUrl={handleRequestUploadUrl}
                />
              ) : (
                <StoreRow
                  profileId={profileId}
                  id={store._id}
                  name={store.name}
                  color={store.color}
                  imageUrl={store.imageUrl}
                  ingredientCount={store.ingredientCount}
                  index={index}
                  isFirst={index === 0}
                  isLast={index === stores.length - 1}
                  onMoveUp={handleMoveUp}
                  onMoveDown={handleMoveDown}
                  onEdit={setEditingStoreId}
                  onDelete={setDeleteConfirm}
                />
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

const StoreRow = memo(function StoreRowComponent({
  profileId,
  id,
  name,
  color,
  imageUrl,
  ingredientCount,
  index,
  isFirst,
  isLast,
  onMoveUp,
  onMoveDown,
  onEdit,
  onDelete,
}: {
  profileId: string;
  id: Id<"stores">;
  name: string;
  color?: string;
  imageUrl: string | null;
  ingredientCount: number;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onEdit: (id: Id<"stores">) => void;
  onDelete: (id: Id<"stores">) => void;
}) {
  return (
    <Link
      to="/$profileId/ingredients"
      params={{ profileId }}
      search={{ store: id }}
      className="card flex items-center gap-3 hover:bg-stone-50 transition-colors"
    >
      {/* Reorder buttons. */}
      <div className="flex flex-col gap-0.5" onClick={(e) => e.preventDefault()}>
        <button
          onClick={(e) => {
            e.preventDefault();
            onMoveUp(index);
          }}
          disabled={isFirst}
          className="p-1 text-stone-300 hover:text-stone-500 disabled:opacity-30"
          aria-label="Move store up"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
        <button
          onClick={(e) => {
            e.preventDefault();
            onMoveDown(index);
          }}
          disabled={isLast}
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
          backgroundColor: imageUrl
            ? "#ffffff"
            : color
              ? `${color}20`
              : "#ffebe5",
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={name}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-contain p-1"
          />
        ) : (
          <Store className="w-6 h-6" style={{ color: color || "#f97352" }} />
        )}
      </div>

      {/* Store info. */}
      <div className="flex-1 min-w-0">
        <span className="font-medium text-stone-700 block truncate">
          {name}
        </span>
        {ingredientCount > 0 && (
          <div className="flex items-center gap-1 text-xs text-stone-400 mt-0.5">
            <Package className="w-3 h-3" />
            <span>
              {ingredientCount} ingredient{ingredientCount !== 1 ? "s" : ""}
            </span>
          </div>
        )}
      </div>

      {/* Color indicator dot. */}
      {color && (
        <div
          className="w-3 h-3 rounded-full flex-shrink-0"
          style={{ backgroundColor: color }}
        />
      )}

      {/* Edit button. */}
      <button
        onClick={(e) => {
          e.preventDefault();
          onEdit(id);
        }}
        className="p-2 rounded-xl text-stone-400 hover:text-stone-600 hover:bg-stone-100"
      >
        <Pencil className="w-4 h-4" />
      </button>

      {/* Delete button. */}
      <button
        onClick={(e) => {
          e.preventDefault();
          onDelete(id);
        }}
        className="p-2 rounded-xl text-stone-400 hover:text-red-500 hover:bg-red-50"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </Link>
  );
});

const StoreEditCard = memo(function StoreEditCardComponent({
  store,
  onSave,
  onCancel,
  generateUploadUrl,
}: {
  store: {
    _id: Id<"stores">;
    name: string;
    color?: string;
    imageId?: Id<"_storage">;
    imageUrl: string | null;
  };
  onSave: (data: {
    id: Id<"stores">;
    name: string;
    color?: string;
    imageId?: Id<"_storage">;
  }) => Promise<void>;
  onCancel: () => void;
  generateUploadUrl: () => Promise<string>;
}) {
  const [name, setName] = useState(store.name);
  const [color, setColor] = useState<string | undefined>(store.color);
  const [imageId, setImageId] = useState<Id<"_storage"> | undefined>(
    store.imageId
  );
  const [existingImageUrl, setExistingImageUrl] = useState<string | null>(
    store.imageUrl
  );
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileChange = async (file: File) => {
    setIsUploading(true);
    try {
      const { uploadResizedStoreImage } = await import("~/lib/imageResize");
      const result = await uploadResizedStoreImage(file, generateUploadUrl);
      setImageId(result.storageId as Id<"_storage">);
      setPreviewUrl(result.previewUrl);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isUploading) return;
    await onSave({
      id: store._id,
      name: name.trim(),
      color,
      imageId,
    });
  };

  const activePreview = previewUrl || existingImageUrl;

  return (
    <div className="card">
      <form onSubmit={handleSubmit}>
        {/* Image upload for edit. */}
        <div className="mb-3 flex items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                handleFileChange(file);
              }
            }}
          />
          {activePreview && (
            <div className="w-12 h-12 rounded-lg bg-white border border-stone-200 overflow-hidden flex-shrink-0">
              <img
                src={activePreview}
                alt="Preview"
                className="w-full h-full object-contain p-1"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            className="flex-1 h-12 rounded-xl border-2 border-dashed border-stone-200 hover:border-coral-300 flex items-center justify-center gap-2 transition-colors"
          >
            {isUploading ? (
              <span className="text-sm text-stone-400">Uploading...</span>
            ) : (
              <>
                <Upload className="w-4 h-4 text-stone-400" />
                <span className="text-sm text-stone-400">
                  {activePreview ? "Change" : "Upload"} image
                </span>
              </>
            )}
          </button>
          {activePreview && (
            <button
              type="button"
              onClick={() => {
                setImageId(undefined);
                setExistingImageUrl(null);
                setPreviewUrl(null);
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
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="input py-2 mb-3"
          autoFocus
        />

        {/* Color picker. */}
        <div className="mb-3">
          <div className="flex flex-wrap gap-2">
            {COLOR_PALETTE.map((paletteColor) => (
              <button
                key={paletteColor}
                type="button"
                onClick={() => setColor(paletteColor)}
                className={`w-6 h-6 rounded-full transition-all ${
                  color === paletteColor
                    ? "ring-2 ring-offset-1 ring-stone-400 scale-110"
                    : "hover:scale-105"
                }`}
                style={{ backgroundColor: paletteColor }}
              />
            ))}
            <button
              type="button"
              onClick={() => setColor(undefined)}
              className={`w-6 h-6 rounded-full border-2 border-dashed border-stone-300 flex items-center justify-center transition-all ${
                !color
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
            disabled={isUploading}
            className="p-2 rounded-xl bg-sage-100 text-sage-600"
          >
            <Check className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-xl hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </form>
    </div>
  );
});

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
