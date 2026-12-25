import { useEffect, useRef, useState } from "react";
import { Trash2, Upload, X } from "~/components/Icons";
import { Modal } from "~/components/Modal";
import { uploadResizedStoreImage } from "~/lib/imageResize";
import type { Id } from "../../convex/_generated/dataModel";

export const STORE_COLOR_PALETTE = [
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

export function AddStoreModal({
  onClose,
  onSubmit,
  generateUploadUrl,
}: {
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    color?: string;
    imageId?: Id<"_storage">;
  }) => Promise<void>;
  generateUploadUrl: () => Promise<string>;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<string | undefined>(undefined);
  const [imageId, setImageId] = useState<Id<"_storage"> | undefined>(undefined);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const handleFileChange = async (file: File) => {
    setIsUploading(true);
    try {
      const result = await uploadResizedStoreImage(file, generateUploadUrl);
      setImageId(result.storageId as Id<"_storage">);
      setImagePreview(result.previewUrl);
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || isUploading) return;
    await onSubmit({
      name: name.trim(),
      color,
      imageId,
    });
    onClose();
  };

  return (
    <Modal onClose={onClose} title="New Store" scrollable>
      <form onSubmit={handleSubmit}>
        {/* Image upload. */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-stone-600 mb-2">
            Store Image
          </label>
          <input
            ref={inputRef}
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
          <div className="flex items-center gap-3">
            {imagePreview && (
              <div className="w-14 h-14 rounded-lg bg-white border border-stone-200 overflow-hidden flex-shrink-0">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-full h-full object-contain p-1"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={isUploading}
              className="flex-1 h-14 rounded-xl border-2 border-dashed border-stone-200 hover:border-coral-300 flex items-center justify-center gap-2 transition-colors"
            >
              {isUploading ? (
                <span className="text-sm text-stone-400">Uploading...</span>
              ) : (
                <>
                  <Upload className="w-5 h-5 text-stone-400" />
                  <span className="text-sm text-stone-400">
                    {imagePreview ? "Change" : "Upload"} image
                  </span>
                </>
              )}
            </button>
            {imagePreview && (
              <button
                type="button"
                onClick={() => {
                  setImageId(undefined);
                  setImagePreview(null);
                }}
                className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Store name. */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-stone-600 mb-2">
            Store Name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Coles, Asian Grocer"
            className="input"
            autoFocus
          />
        </div>

        {/* Color picker. */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-stone-600 mb-2">
            Color
          </label>
          <div className="flex flex-wrap gap-2">
            {STORE_COLOR_PALETTE.map((paletteColor) => (
              <button
                key={paletteColor}
                type="button"
                onClick={() => setColor(paletteColor)}
                className={`w-8 h-8 rounded-full transition-all ${
                  color === paletteColor
                    ? "ring-2 ring-offset-2 ring-stone-400 scale-110"
                    : "hover:scale-105"
                }`}
                style={{ backgroundColor: paletteColor }}
              />
            ))}
            <button
              type="button"
              onClick={() => setColor(undefined)}
              className={`w-8 h-8 rounded-full border-2 border-dashed border-stone-300 flex items-center justify-center transition-all ${
                !color
                  ? "ring-2 ring-offset-2 ring-stone-400 scale-110"
                  : "hover:scale-105"
              }`}
            >
              <X className="w-4 h-4 text-stone-400" />
            </button>
          </div>
        </div>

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
            disabled={!name.trim() || isUploading}
            className="flex-1 btn-primary"
          >
            Add Store
          </button>
        </div>
      </form>
    </Modal>
  );
}
