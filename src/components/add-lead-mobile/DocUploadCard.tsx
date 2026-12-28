import { useRef, useState, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, FileText, ImageIcon } from "lucide-react";
import { pickValidatedFile, pickValidatedFiles } from "@/lib/fileValidation";
import DocumentPreview from "@/components/DocumentPreview";
import { ds, dsFont } from "@/components/mobile-home/tokens";

/**
 * One document slot in the app's "Docs in the dickey": icon, name, a
 * Compulsory / Optional chip, a one-line hint, the picked files, and an
 * "Upload …" button that opens a bottom sheet (photo, or PDF / file). Files go
 * through the website's own checks (`pickValidatedFile(s)`: type and 10 MB).
 */
export default function DocUploadCard({
  title,
  hint,
  compulsory,
  multiple = false,
  files,
  existingCount,
  onAdd,
  onRemove,
}: {
  title: string;
  hint?: string;
  compulsory: boolean;
  multiple?: boolean;
  files: File[];
  existingCount: number;
  onAdd: (files: File[]) => void;
  onRemove: (index: number) => void;
}) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const loaded = files.length > 0 || existingCount > 0;

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = multiple ? pickValidatedFiles(e) : [pickValidatedFile(e)].filter((f): f is File => !!f);
    e.target.value = ""; // so the same file can be picked again
    setSheetOpen(false);
    if (picked.length > 0) onAdd(picked);
  };

  return (
    <div className="rounded-[22px] border p-4" style={{ background: ds.surface, borderColor: loaded ? ds.teal : ds.line, fontFamily: dsFont }}>
      <div className="flex gap-3">
        <span
          aria-hidden
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px]"
          style={{ background: loaded ? ds.teal : "#EAF4FB", color: loaded ? ds.ink : ds.tealDark }}
        >
          {loaded ? <CheckCircle2 size={20} /> : <FileText size={20} />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[16px] font-bold" style={{ color: ds.ink }}>
              {title}
            </span>
            <span
              className="rounded-md px-2 py-0.5 text-[11px] font-bold"
              style={compulsory ? { background: "#FEE2E2", color: "#B91C1C" } : { background: "#F1F5F9", color: ds.slateDark }}
            >
              {compulsory ? "Compulsory" : "Optional"}
            </span>
          </div>
          {hint && (
            <p className="mt-1 text-[13px] leading-snug" style={{ color: ds.slateDark }}>
              {hint}
            </p>
          )}
        </div>
      </div>

      {files.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {files.map((file, i) => (
            <DocumentPreview key={`${file.name}-${i}`} file={file} onRemove={() => onRemove(i)} />
          ))}
        </div>
      )}
      {files.length === 0 && existingCount > 0 && (
        <p className="mt-2 flex items-center gap-1 text-[12px] font-semibold text-green-700">
          <CheckCircle2 size={13} aria-hidden /> {existingCount} existing document{existingCount > 1 ? "s" : ""} attached
        </p>
      )}

      {(multiple || files.length === 0) && (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="mt-3 h-12 w-full rounded-[14px] border-2 text-[15px] font-bold"
          style={{ borderColor: ds.tealDark, color: ds.tealDark, background: ds.surface }}
        >
          {files.length > 0 ? `Add more ${title}` : `Upload ${title}`}
        </button>
      )}

      <input ref={photoRef} type="file" accept="image/*" multiple={multiple} className="hidden" onChange={pick} />
      <input ref={fileRef} type="file" accept="image/*,.pdf" multiple={multiple} className="hidden" onChange={pick} />

      {/* Portalled to <body> so the sheet sits above the app's bottom nav and page layers. */}
      {sheetOpen && createPortal(
        <div className="fixed inset-0 z-[200] flex items-end" role="dialog" aria-modal="true" aria-label={title}>
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setSheetOpen(false)} />
          <div className="relative w-full rounded-t-[26px] bg-white px-5 pb-8 pt-3" style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 28px)" }}>
            <span className="mx-auto mb-4 block h-1.5 w-12 rounded-full bg-slate-200" aria-hidden />
            <p className="mb-3 text-[17px] font-extrabold uppercase" style={{ color: ds.ink }}>
              {title}
            </p>
            {[
              { label: "Choose a photo", icon: ImageIcon, ref: photoRef },
              { label: "Choose a PDF or file", icon: FileText, ref: fileRef },
            ].map(({ label, icon: Icon, ref }) => (
              <button
                key={label}
                type="button"
                onClick={() => ref.current?.click()}
                className="flex w-full items-center gap-4 rounded-[14px] py-3 text-left text-[17px] font-bold"
                style={{ color: ds.ink }}
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-[12px]" style={{ background: "#EAF4FB", color: ds.tealDark }}>
                  <Icon size={20} aria-hidden />
                </span>
                {label}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
