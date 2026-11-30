import React, { useState, useEffect } from 'react';
import {
  X,
  Server,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Send,
  Link2,
  Building2,
  Terminal,
  Copy,
  Check,
} from 'lucide-react';
import { fetchTallyConfig, updateTallyConfig, syncPendingTally } from '../rc-bills/api';
import type { TallyConfigInfo } from '../rc-bills/types';
import { toast } from 'sonner';

interface TallyCloudConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnectionSuccess?: () => void;
}

export const TallyCloudConnectionModal: React.FC<TallyCloudConnectionModalProps> = ({
  isOpen,
  onClose,
  onConnectionSuccess,
}) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tallyConfig, setTallyConfig] = useState<TallyConfigInfo | null>(null);
  const [tallyUrlInput, setTallyUrlInput] = useState('');
  const [companyNameInput, setCompanyNameInput] = useState('');

  const loadConfig = async (showToast = false) => {
    setLoading(true);
    try {
      const data = await fetchTallyConfig();
      setTallyConfig(data);
      if (data?.config?.tallyUrl) {
        setTallyUrlInput(data.config.tallyUrl);
      }
      if (data?.config?.companyName) {
        setCompanyNameInput(data.config.companyName);
      }
      if (showToast) {
        if (data.connected) {
          toast.success('Tally Prime is connected!');
        } else {
          toast.error('Tally is offline on the remote server.');
        }
      }
      if (data.connected && onConnectionSuccess) {
        onConnectionSuccess();
      }
    } catch (err: any) {
      if (showToast) {
        toast.error('Tally is offline on the remote server');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadConfig(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!tallyUrlInput.trim()) {
      toast.error('Please enter a valid Tally Tunnel or Gateway URL');
      return;
    }
    setSaving(true);
    try {
      const res = await updateTallyConfig({
        tally_url: tallyUrlInput.trim(),
        company_name: companyNameInput.trim() || undefined,
      });
      if (res.connected) {
        toast.success(res.message || 'Connected to Tally Prime!');
      } else {
        toast.warning('Saved, but Tally is offline on the remote server.');
      }
      await loadConfig(false);
      if (res.connected && onConnectionSuccess) {
        onConnectionSuccess();
      }
    } catch (err: any) {
      toast.error('Failed to update: ' + (err.message || 'Tally offline'));
    } finally {
      setSaving(false);
    }
  };

  const handleSyncPending = async () => {
    setSyncing(true);
    try {
      const res = await syncPendingTally();
      if (res.success) {
        toast.success(res.message);
        if (onConnectionSuccess) onConnectionSuccess();
        await loadConfig(false);
      } else {
        toast.error(res.message || 'Sync failed');
      }
    } catch (err: any) {
      toast.error(err.message || 'Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const copyCommand = () => {
    void navigator.clipboard.writeText('cloudflared.exe tunnel --url http://localhost:9005');
    setCopied(true);
    toast.success('Tunnel command copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const isConnected = tallyConfig?.connected === true;

  const formatReason = (reason?: string) => {
    if (!reason) return 'Tally is offline on the remote server';
    if (/502|bad gateway|html|offline|blocked|unreachable|econnrefused|etimedout/i.test(reason)) {
      return 'Tally is offline on the remote server (port 9005 or tunnel disconnected).';
    }
    return reason;
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150"
    >
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-xl border ${
                isConnected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                  : 'bg-amber-50 border-amber-200 text-amber-600'
              }`}
            >
              <Server className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">Tally Cloud Connection</h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] uppercase tracking-wider ${
                    isConnected
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-100 text-amber-800 border border-amber-200'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isConnected ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
                    }`}
                  />
                  {isConnected ? 'Online' : 'Offline'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Remote Cloudflare Tunnel &amp; Live Voucher Dispatch Monitor
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
          {/* Main Status Display */}
          <div
            className={`p-3.5 rounded-xl border flex items-start gap-3 transition ${
              isConnected
                ? 'bg-emerald-50/70 border-emerald-200/90 text-emerald-950'
                : 'bg-amber-50/70 border-amber-200/90 text-amber-950'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border mt-0.5 ${
                isConnected
                  ? 'bg-emerald-100 border-emerald-300 text-emerald-700'
                  : 'bg-amber-100 border-amber-300 text-amber-700'
              }`}
            >
              {isConnected ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-600" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-xs">
                  {isConnected ? 'Tally Prime is Connected' : 'Tally is offline on the remote server'}
                </span>
                {tallyConfig?.companyFound && (
                  <span className="text-[10px] font-semibold text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                    {tallyConfig.companyFound}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                {isConnected
                  ? 'Ready to synchronize approved vouchers and folios into Tally Day Book.'
                  : formatReason(tallyConfig?.connectionReason)}
              </p>
            </div>
          </div>

          {/* Active Configuration Inputs */}
          <form onSubmit={handleSaveConfig} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#0d7489]" />
                  Tunnel URL or Gateway Address
                </label>
                <span className="text-[10px] font-semibold text-slate-400">Cloudflare Tunnel</span>
              </div>
              <input
                type="text"
                value={tallyUrlInput}
                onChange={(e) => setTallyUrlInput(e.target.value)}
                placeholder="https://tally.finonest.tech or http://127.0.0.1:9005"
                className="w-full text-xs font-mono px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#0d7489]/25 focus:border-[#0d7489] text-slate-900"
              />

              {/* Tunnel Command Snippet Box */}
              <div className="mt-2 p-2 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-between gap-2 text-[10.5px] text-slate-600">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Terminal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span className="shrink-0 text-slate-500 font-medium">VM Command:</span>
                  <code className="bg-white px-1.5 py-0.5 rounded border border-slate-200 font-mono text-[10px] text-teal-800 font-semibold truncate select-all">
                    cloudflared.exe tunnel --url http://localhost:9005
                  </code>
                </div>
                <button
                  type="button"
                  onClick={copyCommand}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-[10px] font-medium transition shrink-0 cursor-pointer"
                  title="Copy command to clipboard"
                >
                  {copied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span className="text-emerald-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-slate-500" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-800 mb-1 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#0d7489]" />
                Tally Company Name
              </label>
              <input
                type="text"
                value={companyNameInput}
                onChange={(e) => setCompanyNameInput(e.target.value)}
                placeholder="e.g. Dummy"
                className="w-full text-xs px-3 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-[#0d7489]/25 focus:border-[#0d7489] text-slate-900"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Must match the exact company name currently opened in Tally Prime.
              </p>
            </div>
          </form>

          {/* Quick Stats Banner */}
          {tallyConfig?.pendingBillsCount !== undefined && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 px-3.5 flex justify-between items-center text-xs">
              <span className="text-slate-600 font-medium">Pending Bills Waiting for Sync</span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-800 font-mono font-bold text-xs">
                {tallyConfig.pendingBillsCount} bill(s)
              </span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          {/* Left: Re-check Connection */}
          <button
            type="button"
            onClick={() => loadConfig(true)}
            disabled={loading}
            className="py-1.5 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold shadow-2xs flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                loading ? 'animate-spin text-[#0d7489]' : 'text-slate-500'
              }`}
            />
            <span>{loading ? 'Testing...' : 'Re-check Connection'}</span>
          </button>

          {/* Right: Close, Sync Pending, and Save & Test */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer"
            >
              Close
            </button>

            {isConnected && (tallyConfig?.pendingBillsCount || 0) > 0 && (
              <button
                type="button"
                onClick={handleSyncPending}
                disabled={syncing}
                className="py-1.5 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer"
              >
                {syncing ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Sync Pending ({tallyConfig?.pendingBillsCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSaveConfig}
              disabled={saving || !tallyUrlInput.trim()}
              className="py-1.5 px-4 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-xs flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Connecting...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save &amp; Test Connection</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
