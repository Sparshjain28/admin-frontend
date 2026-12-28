import type { ReactNode } from "react";
import { ds } from "@/components/mobile-home/tokens";

/** White content card of the Auto Loans app journey (`JourneyCard`): 22px corners, hairline border. */
export default function JourneyCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-[22px] border p-4 ${className}`} style={{ background: ds.surface, borderColor: ds.line }}>
      {children}
    </div>
  );
}
