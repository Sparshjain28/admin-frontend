import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Clock,
  Sparkles,
  ChevronRight,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export default function SmEarningsVerification() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const userDisplayName = user?.name || 'Manju Tailor';
  const userInitials = userDisplayName
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
            <span className="font-semibold text-slate-700">Approvals Inbox</span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="text-[#0d7489] font-medium">Earnings Verification</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Approvals Inbox</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Verify lead earnings before they reach the DSA wallet. TDS is deducted automatically at credit.
          </p>
        </div>

        {/* User Identity */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-slate-200/90 rounded-xl px-3 py-1.5 shadow-xs">
            <div className="w-7 h-7 rounded-full bg-[#0d7489] text-white flex items-center justify-center text-xs font-bold">
              {userInitials}
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold text-slate-900 leading-none">{userDisplayName}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Sales Manager · Jaipur</p>
            </div>
          </div>
        </div>
      </div>

      {/* Sub Navigation Pills (Screen S2) */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => navigate('/rc-limits/bills')}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
        >
          <span>RC Payment Requests</span>
          
        </button>

        <button
          type="button"
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#0d7489] text-white shadow-xs"
        >
          <span>Earnings Verification</span>
          
        </button>

        <button
          type="button"
          onClick={() => navigate('/rc-limits/bills')}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
        >
          <span>Team Loan RC Ledger</span>
          
        </button>
      </div>

      {/* Coming Soon Notice Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-xs space-y-4 max-w-2xl mx-auto my-12">
        <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 text-[#0d7489] flex items-center justify-center mx-auto shadow-xs">
          <Clock className="w-8 h-8" />
        </div>
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-teal-100 text-[#0d7489] mb-2">
            <Sparkles className="w-3.5 h-3.5 text-[#0d7489]" />
            Coming Soon
          </div>
          <h2 className="text-xl font-bold text-slate-900">Earnings Verification Desk</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-2 max-w-md mx-auto leading-relaxed">
            Verify lead earnings before they reach the DSA wallet. TDS is deducted automatically at credit. Partner commission verification, rate subvention matrix, and PDD lock controls are currently being finalized and will be available shortly.
          </p>
        </div>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => navigate('/rc-limits/bills')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0d7489] text-white text-xs font-bold hover:bg-[#0b6173] transition shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Bills &amp; Approvals</span>
          </button>
        </div>
      </div>
    </div>
  );
}
