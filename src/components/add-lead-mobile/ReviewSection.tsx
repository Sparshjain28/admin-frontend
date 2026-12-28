import type { ReactNode } from "react";
import { ds, dsFont } from "@/components/mobile-home/tokens";

export type ReviewRow = { label: string; value: ReactNode };

/** One block of the app's "Final lap" review: title, an Edit link, then label / value rows. */
export default function ReviewSection({
  title,
  rows,
  onEdit,
  children,
}: {
  title: string;
  rows?: ReviewRow[];
  onEdit?: () => void;
  children?: ReactNode;
}) {
  return (
    <section className="rounded-[22px] border p-4" style={{ background: ds.surface, borderColor: ds.line, fontFamily: dsFont }}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-extrabold uppercase" style={{ color: ds.ink }}>
          {title}
        </h3>
        {onEdit && (
          <button type="button" onClick={onEdit} className="text-[14px] font-bold" style={{ color: ds.tealDark }}>
            Edit
          </button>
        )}
      </div>
      {rows && rows.length > 0 && (
        <dl className="mt-2">
          {rows.map((r, i) => (
            <div key={`${r.label}-${i}`} className={`flex justify-between gap-3 py-2.5 ${i > 0 ? "border-t" : ""}`} style={{ borderColor: ds.line }}>
              <dt className="shrink-0 text-[13px]" style={{ color: ds.slateDark }}>
                {r.label}
              </dt>
              <dd className="min-w-0 break-words text-right text-[14px] font-bold" style={{ color: ds.ink }}>
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {children}
    </section>
  );
}
