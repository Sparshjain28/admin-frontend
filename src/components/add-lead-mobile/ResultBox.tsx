import type { LucideIcon } from "lucide-react";
import { dsFont } from "@/components/mobile-home/tokens";

/** Green "found it" box under a lookup (app: "NAME AS PER PAN"). */
export default function ResultBox({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div
      role="status"
      className="mt-3 flex items-center gap-3 rounded-[14px] border px-3.5 py-3"
      style={{ background: "#E8F8F0", borderColor: "#A7E3C4", fontFamily: dsFont }}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white" style={{ background: "#10B981" }}>
        <Icon size={18} strokeWidth={2.2} aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-extrabold uppercase tracking-wide" style={{ color: "#059669" }}>
          {label}
        </span>
        <span className="block truncate text-[15px] font-extrabold uppercase" style={{ color: "#065F46" }}>
          {value}
        </span>
      </span>
    </div>
  );
}
