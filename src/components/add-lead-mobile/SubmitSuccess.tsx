import { CheckCircle2 } from "lucide-react";
import { ds, dsFont } from "@/components/mobile-home/tokens";
import DriveButton from "./DriveButton";
import JourneyCard from "./JourneyCard";

/**
 * Shown on mobile after the loan application is created, in place of dropping the
 * partner on a generic list: confirms it, shows the Loan ID and offers the next move.
 */
export default function SubmitSuccess({
  loanNumber,
  customerName,
  vehicle,
  lender,
  onViewLoan,
  onAddAnother,
  onLeads,
}: {
  loanNumber?: string;
  customerName: string;
  vehicle: string;
  lender?: string;
  onViewLoan: () => void;
  onAddAnother: () => void;
  onLeads: () => void;
}) {
  const rows = [
    { label: "Customer", value: customerName },
    { label: "Vehicle", value: vehicle },
    ...(lender ? [{ label: "Lender", value: lender }] : []),
  ].filter((r) => r.value);

  return (
    <div className="space-y-5 px-4 pb-8 pt-10" style={{ fontFamily: dsFont }}>
      <div className="flex flex-col items-center text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full" style={{ background: "#D1FAE5", color: "#059669" }}>
          <CheckCircle2 size={44} aria-hidden />
        </span>
        <p className="mt-4 text-[13px] font-bold uppercase tracking-wide" style={{ color: ds.slate }}>
          Chequered flag
        </p>
        <h1 className="mt-1 text-[26px] font-extrabold leading-tight" style={{ color: ds.ink }}>
          Loan application created
        </h1>
        {loanNumber && (
          <span
            className="mt-3 rounded-full border px-4 py-1.5 text-[15px] font-extrabold tracking-wide"
            style={{ borderColor: ds.inkBorder, background: "#F1F6FB", color: ds.tealDark }}
          >
            Loan ID · {loanNumber}
          </span>
        )}
      </div>

      <JourneyCard>
        <dl>
          {rows.map((r, i) => (
            <div key={r.label} className={`flex items-center justify-between gap-3 py-2.5 ${i > 0 ? "border-t" : ""}`} style={{ borderColor: ds.line }}>
              <dt className="text-[14px]" style={{ color: ds.slateDark }}>
                {r.label}
              </dt>
              <dd className="min-w-0 truncate text-right text-[14px] font-bold" style={{ color: ds.ink }}>
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      </JourneyCard>

      <div className="space-y-3">
        <DriveButton label="View loan" onClick={onViewLoan} />
        <button
          type="button"
          onClick={onAddAnother}
          className="h-14 w-full rounded-[18px] border-2 text-[16px] font-bold"
          style={{ borderColor: ds.tealDark, color: ds.tealDark, background: ds.surface }}
        >
          Add another lead
        </button>
        <button type="button" onClick={onLeads} className="h-11 w-full text-[15px] font-bold" style={{ color: ds.slateDark }}>
          Go to my leads
        </button>
      </div>
    </div>
  );
}
