import { X } from 'lucide-react';

/** Small thumbnail of a picked upload (image preview, or a "PDF/Doc" tile), with an optional remove button. */
export default function DocumentPreview({ file, onRemove }: { file: File | null; onRemove?: () => void }) {
  if (!file) return null;
  return (
    <div className="mt-2 relative inline-block rounded-md overflow-hidden border border-gray-200">
      {file.type?.startsWith('image/') ? (
        <img src={URL.createObjectURL(file)} alt="preview" className="h-16 w-auto object-cover" />
      ) : (
        <div className="h-16 w-16 bg-gray-50 flex items-center justify-center text-xs text-gray-400">
          PDF/Doc
        </div>
      )}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="Remove file" className="absolute top-1 right-1 p-1 bg-red-600 hover:bg-red-700 text-white rounded-full transition-colors shadow">
          <X size={12} />
        </button>
      )}
    </div>
  );
}
