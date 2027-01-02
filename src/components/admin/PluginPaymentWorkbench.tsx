import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  AlertTriangle,
  Building2,
  Clock,
  ShieldCheck,
  Check,
  X,
  CreditCard,
  Lock,
  Search,
  RotateCw,
  KeyRound,
  Layers,
  Send,
  AlertCircle,
  Plug,
  Zap,
  Timer,
  Mail,
  LogOut,
  Radio,
  Download,
  FileText
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { toggleTallyConnection } from '@/components/rc-bills/api';
import TallyVoucherPreviewModal from './TallyVoucherPreviewModal';

interface PluginPaymentWorkbenchProps {
  onSwitchToBatches?: () => void;
}

export default function PluginPaymentWorkbench({ onSwitchToBatches }: PluginPaymentWorkbenchProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isTogglingAgent, setIsTogglingAgent] = useState(false);

  const { data: tallyStatus } = useQuery({
    queryKey: ['accountant-tally-status'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/tally/config');
        return res?.data || res || { connected: false };
      } catch {
        return { connected: false };
      }
    },
    refetchInterval: 15000,
  });

  const isAgentStopped = Boolean(tallyStatus?.isStopped);

  const handleToggleAgentWorkflow = async () => {
    if (isTogglingAgent) return;
    setIsTogglingAgent(true);
    try {
      const res = await toggleTallyConnection(!isAgentStopped);
      if (res.success) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['accountant-tally-status'] }),
          queryClient.invalidateQueries({ queryKey: ['admin-plugin-payments'] }),
        ]);
        if (res.isStopped) {
          toast.warning('VM Agent workflow stopped by Admin');
        } else {
          toast.success('VM Agent workflow resumed');
        }
      } else {
        toast.error(res.message || 'Failed to update VM Agent state');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to toggle VM Agent');
    } finally {
      setIsTogglingAgent(false);
    }
  };

  // 1. Fetch payments
  const {
    data: rawPayments = [],
    refetch: refetchPayments,
    isFetching: isFetchingPayments,
  } = useQuery({
    queryKey: ['admin-plugin-payments'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/payments?status=all');
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
    refetchInterval: 3000,
  });

  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [viewFilter, setViewFilter] = useState<'pending' | 'submitted' | 'approved_payment'>('pending');

  // YES Tally Plugin Config State (Option A)
  const [transferMode, setTransferMode] = useState<'NEFT' | 'RTGS'>('NEFT');
  const [batchKeepRowMode, setBatchKeepRowMode] = useState(true);
  const [debitAccount, setDebitAccount] = useState('Yes Bank');
  const [debitAccountNo, setDebitAccountNo] = useState('048363700002651');

  const { data: configuredBankAccounts = [] } = useQuery({
    queryKey: ['accountant-bank-accounts-plugin'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/bank-accounts');
        return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      } catch {
        return [];
      }
    },
  });

  useEffect(() => {
    if (Array.isArray(configuredBankAccounts) && configuredBankAccounts.length > 0) {
      const primary = configuredBankAccounts[0];
      if (primary?.bank_name) setDebitAccount(String(primary.bank_name));
      if (primary?.account_number) setDebitAccountNo(String(primary.account_number));
    }
  }, [configuredBankAccounts]);
  const [approvalRemarks, setApprovalRemarks] = useState('');

  // 4-Digit YES Tally Plugin MPIN State (not hardcoded)
  const [otp, setOtp] = useState<string[]>(['', '', '', '']);
  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // 6-Digit Admin Security PIN State
  const [adminPin, setAdminPin] = useState<string[]>(['', '', '', '', '', '']);
  const adminPinInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  // Modals State
  const [submitModalItem, setSubmitModalItem] = useState<any | null>(null);
  const [pluginSyncModalItem, setPluginSyncModalItem] = useState<any | null>(null);
  const [isBatchPluginSyncModalOpen, setIsBatchPluginSyncModalOpen] = useState(false);
  const [cancelModalItem, setCancelModalItem] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBatchSubmitModalOpen, setIsBatchSubmitModalOpen] = useState(false);

  // Bank Payment Confirmation & Statement Reconciliation State
  const [confirmingBankId, setConfirmingBankId] = useState<string | null>(null);
  const [pendingBankConfirmIds, setPendingBankConfirmIds] = useState<string[]>([]);
  const [bankConfirmModalItem, setBankConfirmModalItem] = useState<any | null>(null);
  const [bankConfirmNote, setBankConfirmNote] = useState('');
  const [isStatementSyncing, setIsStatementSyncing] = useState(false);
  const [showStatementPanel, setShowStatementPanel] = useState(false);
  const [showTallyPreview, setShowTallyPreview] = useState(false);
  const statementFileInputRef = useRef<HTMLInputElement | null>(null);

  const formatSyncError = (rawError: string | null | undefined) => {
    const msg = String(rawError || '').trim();
    if (!msg) return { title: 'Sync Error', detail: 'VM submission failed' };
    const lower = msg.toLowerCase();
    if (lower.includes('7. bank') || lower.includes('bank name')) {
      return { title: 'Bank Name Error', detail: msg };
    }
    if (lower.includes('ifsc') || lower.includes('credit account')) {
      return { title: 'Account / IFSC Error', detail: msg };
    }
    if (lower.includes('bill-wise') || lower.includes('on account') || lower.includes('new ref') || lower.includes('agst ref')) {
      return { title: 'Bill-wise Error', detail: msg };
    }
    if (lower.includes('transfer mode')) {
      return { title: 'Transfer Mode Error', detail: msg };
    }
    if (lower.includes('not respond') || lower.includes('timeout') || lower.includes('frozen')) {
      return { title: 'Tally Not Responding', detail: msg };
    }
    if (lower.includes('mpin') || lower.includes('login')) {
      return { title: 'Plugin Auth Required', detail: msg };
    }
    return { title: 'Sync Failed', detail: msg };
  };

  const { data: statementReconData, refetch: refetchStatementRecon } = useQuery({
    queryKey: ['tally-plugin-bank-statement'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/tally-plugin/bank-statement');
        return res?.data || res || { imports: [], entries: [] };
      } catch {
        return { imports: [], entries: [] };
      }
    },
    enabled: showStatementPanel || viewFilter === 'submitted' || viewFilter === 'approved_payment',
    refetchInterval: isStatementSyncing ? 3000 : false,
  });

  const handleConfirmBankPayment = async (paymentId: string, confirmed: boolean, customNote?: string) => {
    setConfirmingBankId(paymentId);
    try {
      const note =
        customNote !== undefined
          ? customNote
          : confirmed
            ? ''
            : (window.prompt('Optional reason why payment was NOT done:') || '');
      const res = await api.post(`/accountant/payments/${paymentId}/confirm-bank-payment`, {
        confirmed,
        note,
      });
      if (res?.success || res?.data?.success) {
        toast.success(
          confirmed
            ? 'Confirmed: Payment Done. Will auto-match UTR when Bank Statement syncs.'
            : 'Marked as Not Done in Bank Console.'
        );
        setBankConfirmModalItem(null);
        setBankConfirmNote('');
        await Promise.all([refetchPayments(), refetchStatementRecon()]);
      } else {
        toast.error(res?.error || res?.data?.error || 'Failed to update confirmation');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error confirming payment');
    } finally {
      setConfirmingBankId(null);
    }
  };

  // Auto-open Bank Payment Confirmation popup when a synced F10 job finishes (SUBMITTED)
  useEffect(() => {
    if (pendingBankConfirmIds.length === 0 || !Array.isArray(rawPayments) || bankConfirmModalItem) return;
    const byId = new Map<string, any>();
    for (const p of rawPayments) byId.set(String(p.id), p);

    for (const id of pendingBankConfirmIds) {
      const item = byId.get(String(id));
      if (!item) continue;
      const st = String(item.plugin_job_status || '').toUpperCase();
      if (st === 'SUBMITTED') {
        setPendingBankConfirmIds((prev) => prev.filter((x) => x !== id));
        if (item.admin_payment_confirmed === null || item.admin_payment_confirmed === undefined) {
          setBankConfirmNote('');
          setBankConfirmModalItem(item);
          break;
        }
      } else if (st === 'FAILED') {
        setPendingBankConfirmIds((prev) => prev.filter((x) => x !== id));
        toast.error(`${item.request_id || `RCP-${item.id}`} sync failed: ${item.plugin_error || 'Check Queue column'}`);
      }
    }
  }, [rawPayments, pendingBankConfirmIds, bankConfirmModalItem]);

  const handleSyncBankStatement = async () => {
    setIsStatementSyncing(true);
    setShowStatementPanel(true);
    try {
      const res = await api.post('/accountant/tally-plugin/bank-statement/sync');
      if (res?.success || res?.data?.success) {
        toast.success('Bank Statement download queued for VM Agent. Refreshing shortly...');
        setTimeout(() => {
          void refetchStatementRecon();
          void refetchPayments();
          setIsStatementSyncing(false);
        }, 8000);
      } else {
        toast.error(res?.error || res?.data?.error || 'Failed to trigger statement download');
        setIsStatementSyncing(false);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error triggering statement download');
      setIsStatementSyncing(false);
    }
  };

  const handleManualStatementUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsStatementSyncing(true);
    setShowStatementPanel(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await api.post('/accountant/tally-plugin/bank-statement/upload', formData);
      const payload = res?.data || res;
      if (payload?.success) {
        toast.success(
          `Statement parsed: ${payload.matchedRows ?? 0} matched UTRs, ${payload.unmatchedRows ?? 0} unmatched`
        );
        await Promise.all([refetchStatementRecon(), refetchPayments()]);
      } else {
        toast.error(payload?.error || 'Failed to parse bank statement');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error uploading statement');
    } finally {
      setIsStatementSyncing(false);
    }
  };

  // Interactive YES Tally Plugin Session State (Login + MPIN + Pre-F10 + Close Window Timer)
  const [sessionWindowPreset, setSessionWindowPreset] = useState<'15' | '30' | '60' | 'custom'>('30');
  const [customWindowMins, setCustomWindowMins] = useState('45');
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [isSessionActionBusy, setIsSessionActionBusy] = useState(false);
  const [sessionLoginEmail, setSessionLoginEmail] = useState('');
  const [sessionLoginPassword, setSessionLoginPassword] = useState('');
  const [sessionMpinDigits, setSessionMpinDigits] = useState<string[]>(['', '', '', '']);
  const sessionMpinRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [countdownSeconds, setCountdownSeconds] = useState(0);
  const [forceFreshCredentials, setForceFreshCredentials] = useState(false);

  const { data: sessionApiRes, refetch: refetchSession } = useQuery({
    queryKey: ['tally-plugin-session'],
    queryFn: async () => {
      try {
        const res = await api.get('/accountant/tally-plugin/session');
        return res?.data || res || null;
      } catch {
        return null;
      }
    },
    refetchInterval: (query) => {
      const st = String((query?.state?.data as any)?.session?.state || 'DISCONNECTED');
      const activeHandshake = [
        'CONNECTING',
        'NEEDS_LOGIN',
        'SUBMITTING_LOGIN',
        'NEEDS_MPIN',
        'SUBMITTING_MPIN',
        'EXECUTING_PRE_F10',
        'CLOSING',
      ].includes(st);
      return activeHandshake || isSessionModalOpen ? 1500 : 5000;
    },
  });

  const pluginSession = sessionApiRes?.session || {
    state: 'DISCONNECTED',
    windowMinutes: 30,
    remainingSeconds: 0,
    vmOnline: false,
  };
  const sessionState = String(pluginSession.state || 'DISCONNECTED').toUpperCase();
  const isSessionConnected = sessionState === 'CONNECTED';
  const isSessionVmOnline = Boolean(pluginSession.vmOnline);
  const isSessionBusy = [
    'CONNECTING',
    'NEEDS_LOGIN',
    'SUBMITTING_LOGIN',
    'NEEDS_MPIN',
    'SUBMITTING_MPIN',
    'EXECUTING_PRE_F10',
    'CLOSING',
  ].includes(sessionState);

  useEffect(() => {
    if (!isSessionConnected || !pluginSession.expiresAt) {
      setCountdownSeconds(0);
      return;
    }
    const updateRemaining = () => {
      const diff = Math.max(0, Math.floor((new Date(pluginSession.expiresAt).getTime() - Date.now()) / 1000));
      setCountdownSeconds(diff);
      if (diff === 0) {
        void refetchSession();
      }
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [isSessionConnected, pluginSession.expiresAt, refetchSession]);

  useEffect(() => {
    if (sessionState === 'NEEDS_LOGIN' || sessionState === 'NEEDS_MPIN') {
      setIsSessionModalOpen(true);
    }
    if (sessionState === 'NEEDS_MPIN') {
      setTimeout(() => sessionMpinRefs.current[0]?.focus(), 120);
    }
  }, [sessionState]);

  const formatCountdown = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const resolvedWindowMinutes = useMemo(() => {
    if (sessionWindowPreset === 'custom') {
      const parsed = parseInt(customWindowMins, 10);
      return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, 480) : 30;
    }
    return parseInt(sessionWindowPreset, 10) || 30;
  }, [sessionWindowPreset, customWindowMins]);

  const handleOpenConnectSessionModal = () => {
    if (isAgentStopped) {
      toast.error('VM Agent workflow is paused by Admin. Click Resume Agent first.');
      return;
    }
    setForceFreshCredentials(false);
    setSessionLoginEmail('');
    setSessionLoginPassword('');
    setSessionMpinDigits(['', '', '', '']);
    setIsSessionModalOpen(true);
  };

  const handleRetryPreF10Only = async () => {
    if (isAgentStopped) {
      toast.error('VM Agent workflow is paused by Admin. Click Resume Agent first.');
      return;
    }
    setIsSessionActionBusy(true);
    try {
      const res = await api.post('/accountant/tally-plugin/session/start', {
        windowMinutes: resolvedWindowMinutes,
        retryPreF10: true,
      });
      if (res.success || res?.data?.success) {
        setIsSessionModalOpen(true);
        await refetchSession();
        toast.info(`Completing F6 -> Yes Bank -> Date Range (${resolvedWindowMinutes}m timer) without re-login...`);
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to complete F6 setup');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Failed to complete F6 setup');
    } finally {
      setIsSessionActionBusy(false);
    }
  };

  const handleStartPluginSession = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isAgentStopped) {
      toast.error('VM Agent workflow is paused by Admin. Click Resume Agent first.');
      return;
    }
    const cleanEmail = sessionLoginEmail.trim();
    const cleanPass = sessionLoginPassword;
    const cleanMpin = sessionMpinDigits.join('').replace(/\D/g, '');
    if (cleanEmail && !cleanEmail.includes('@')) {
      toast.error('Enter a valid Gmail / Email (or leave blank to auto-pick listed user)');
      return;
    }
    if (!cleanPass) {
      toast.error('Enter your YES Plugin Password');
      return;
    }
    if (!/^\d{4}$/.test(cleanMpin)) {
      toast.error('MPIN must be strictly 4 digits');
      return;
    }

    setIsSessionActionBusy(true);
    try {
      const res = await api.post('/accountant/tally-plugin/session/start', {
        windowMinutes: resolvedWindowMinutes,
        email: cleanEmail,
        password: cleanPass,
        mpin: cleanMpin,
      });
      setSessionLoginEmail('');
      setSessionLoginPassword('');
      setSessionMpinDigits(['', '', '', '']);
      if (res.success || res?.data?.success) {
        setIsSessionModalOpen(true);
        await refetchSession();
        toast.info(`Connecting YES Tally Plugin on Remote VM (${resolvedWindowMinutes}m timer)...`);
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to start Plugin session');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Failed to start Plugin session');
    } finally {
      setIsSessionActionBusy(false);
    }
  };

  const handleSubmitSessionLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = sessionLoginEmail.trim();
    if (cleanEmail && !cleanEmail.includes('@')) {
      toast.error('Enter a valid Gmail / Email (or leave blank if already shown in Tally)');
      return;
    }
    if (!sessionLoginPassword) {
      toast.error('Enter the YES Tally Plugin Password');
      return;
    }
    setIsSessionActionBusy(true);
    try {
      const res = await api.post('/accountant/tally-plugin/session/credentials', {
        sessionId: pluginSession.sessionId,
        type: 'LOGIN',
        email: cleanEmail,
        password: sessionLoginPassword,
      });
      setSessionLoginEmail('');
      setSessionLoginPassword('');
      if (res.success || res?.data?.success) {
        await refetchSession();
        toast.success('Login credentials sent transiently to Remote VM...');
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to submit Login credentials');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Failed to submit Login credentials');
    } finally {
      setIsSessionActionBusy(false);
    }
  };

  const handleSubmitSessionMpin = async (e: React.FormEvent) => {
    e.preventDefault();
    const entered = sessionMpinDigits.join('');
    if (!/^\d{4}$/.test(entered)) {
      toast.error('Enter the 4-digit YES Tally Plugin MPIN');
      return;
    }
    setIsSessionActionBusy(true);
    try {
      const res = await api.post('/accountant/tally-plugin/session/credentials', {
        sessionId: pluginSession.sessionId,
        type: 'MPIN',
        mpin: entered,
      });
      setSessionMpinDigits(['', '', '', '']);
      if (res.success || res?.data?.success) {
        await refetchSession();
        toast.success('MPIN sent transiently. Executing Pre-F10 setup...');
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to submit MPIN');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Failed to submit MPIN');
    } finally {
      setIsSessionActionBusy(false);
    }
  };

  const handleClosePluginSession = async (reason = 'Closed manually by Admin') => {
    setIsSessionActionBusy(true);
    try {
      const res = await api.post('/accountant/tally-plugin/session/close', { reason });
      setSessionLoginEmail('');
      setSessionLoginPassword('');
      setSessionMpinDigits(['', '', '', '']);
      setIsSessionModalOpen(false);
      await refetchSession();
      if (res.success || res?.data?.success) {
        toast.info('Plugin session close queued for Remote VM.');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Failed to close Plugin session');
    } finally {
      setIsSessionActionBusy(false);
    }
  };

  const handleDigitInputChange = (
    values: string[],
    setValues: React.Dispatch<React.SetStateAction<string[]>>,
    refs: React.MutableRefObject<(HTMLInputElement | null)[]>,
    index: number,
    val: string
  ) => {
    const digit = val.replace(/\D/g, '').slice(-1);
    const next = [...values];
    next[index] = digit;
    setValues(next);
    if (digit && index < values.length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleDigitInputKeyDown = (
    values: string[],
    refs: React.MutableRefObject<(HTMLInputElement | null)[]>,
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace' && !values[index] && index > 0) {
      refs.current[index - 1]?.focus();
    }
  };

  const resetModalInputs = () => {
    setOtp(['', '', '', '']);
    setAdminPin(['', '', '', '', '', '']);
    setTransferMode('NEFT');
    setApprovalRemarks('');
    setTimeout(() => {
      otpInputsRef.current[0]?.focus();
    }, 150);
  };

  const openSubmitModal = (item: any) => {
    setSubmitModalItem(item);
    resetModalInputs();
  };

  const openPluginSyncModal = (item: any) => {
    setPluginSyncModalItem(item);
    setAdminPin(['', '', '', '', '', '']);
    const itemMode = String(item?.transfer_mode || '').toUpperCase();
    setTransferMode(itemMode === 'RTGS' ? 'RTGS' : 'NEFT');
    setApprovalRemarks('');
    setTimeout(() => {
      adminPinInputsRef.current[0]?.focus();
    }, 150);
  };

  const openBatchSubmitModal = () => {
    setIsBatchSubmitModalOpen(true);
    resetModalInputs();
  };

  const openBatchPluginSyncModal = () => {
    if (selectedItems.length === 0) return;
    if (!isSessionConnected) {
      toast.error('Connect YES Plugin Session first (Gmail, Password & MPIN) before Batch Plugin Sync.');
      return;
    }
    setIsBatchPluginSyncModalOpen(true);
    setAdminPin(['', '', '', '', '', '']);
    setBatchKeepRowMode(true);
    setTransferMode('NEFT');
    setApprovalRemarks('');
    setTimeout(() => {
      adminPinInputsRef.current[0]?.focus();
    }, 150);
  };

  const isFullySyncedViaPlugin = (p: any) => {
    const jobStatus = String(p?.plugin_job_status || '').toUpperCase();
    const tallySt = String(p?.tally_status || '').toUpperCase();
    const pStatus = String(p?.status || '').toLowerCase();
    return (
      jobStatus === 'SUBMITTED' &&
      (Boolean(p?.tally_synced) ||
        pStatus === 'completed' ||
        tallySt === 'SUBMITTED_IN_PLUGIN' ||
        tallySt === 'SYNCED')
    );
  };

  // Filter for accountant-approved requests (ready/queued/failed), submitted, or fully plugin-synced items
  const readyRequests = useMemo(() => {
    if (!Array.isArray(rawPayments)) return [];
    const list = rawPayments.filter((p: any) => {
      const jobStatus = String(p.plugin_job_status || '').toUpperCase();
      if (viewFilter === 'approved_payment') {
        if (!isFullySyncedViaPlugin(p)) return false;
      } else if (viewFilter === 'submitted') {
        if (jobStatus !== 'SUBMITTED') return false;
      } else {
        const isApproved =
          p.status === 'accountant_approval' ||
          p.status === 'admin_approval' ||
          p.status === 'verified';
        if (!isApproved) return false;
        if (jobStatus === 'SUBMITTED') return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const code = String(p.request_id || `RCP-${p.id}`).toLowerCase();
      const payee = String(p.payee_name || p.account_holder_name || '').toLowerCase();
      const bill = String(p.bill_number || '').toLowerCase();
      const purpose = String(p.purpose || p.txn_type || '').toLowerCase();
      return code.includes(q) || payee.includes(q) || bill.includes(q) || purpose.includes(q);
    });

    if (viewFilter === 'approved_payment') {
      return [...list].sort((a: any, b: any) => {
        const ta = new Date(a.tally_synced_at || a.plugin_submitted_at || a.created_at || 0).getTime();
        const tb = new Date(b.tally_synced_at || b.plugin_submitted_at || b.created_at || 0).getTime();
        return tb - ta;
      });
    }

    return list;
  }, [rawPayments, searchQuery, viewFilter]);

  const submittedCount = useMemo(() => {
    if (!Array.isArray(rawPayments)) return 0;
    return rawPayments.filter((p: any) => String(p.plugin_job_status || '').toUpperCase() === 'SUBMITTED').length;
  }, [rawPayments]);

  const approvedPaymentCount = useMemo(() => {
    if (!Array.isArray(rawPayments)) return 0;
    return rawPayments.filter((p: any) => isFullySyncedViaPlugin(p)).length;
  }, [rawPayments]);

  const totalReadyAmount = useMemo(() => {
    return readyRequests.reduce((sum: number, r: any) => sum + parseFloat(r.payout_amount || r.amount || 0), 0);
  }, [readyRequests]);

  const selectedTotalAmount = useMemo(() => {
    return readyRequests
      .filter((r: any) => selectedItems.includes(String(r.id)))
      .reduce((sum: number, r: any) => sum + parseFloat(r.payout_amount || r.amount || 0), 0);
  }, [readyRequests, selectedItems]);

  // Exact Admin FIFO selection sequence (1st clicked -> 2nd clicked -> ...)
  const selectedFifoRequests = useMemo(() => {
    const byId = new Map<string, any>();
    for (const r of readyRequests) {
      byId.set(String(r.id), r);
    }
    return selectedItems.map((id) => byId.get(id)).filter(Boolean);
  }, [readyRequests, selectedItems]);

  const previewSelectedItems = useMemo(() => {
    const selectedSet = new Set(selectedItems);
    return readyRequests
      .filter((p: any) => selectedSet.has(String(p.id)))
      .map((p: any) => {
        const acct = String(p.account_number || '');
        const masked = acct.length >= 4 ? `••${acct.slice(-4)}` : '••••';
        const amt = parseFloat(p.payout_amount || p.amount || 0) || 0;
        return {
          id: String(p.id),
          code: p.request_id || `RCP-${p.id}`,
          type: String(p.purpose || p.entry_type || 'RC PAYMENT').toUpperCase(),
          typeColor: 'bg-teal-50 text-teal-700 border-teal-200',
          payee: p.payee_name || p.account_holder_name || 'Beneficiary',
          payeeMask: `${p.bank_name || 'Bank'} ${masked}`,
          matchScore: Number(p.name_match_score || 100),
          amount: amt,
          verifiedBy: p.accountant_approved_by_name || 'Accountant',
          verifiedTime: '',
          date: '',
          time: '',
          leadInfo: p.bill_number || '',
          loanId: p.loan_id,
          vchNumber: p.vch_number || p.tally_voucher_number || '',
        };
      });
  }, [readyRequests, selectedItems]);

  const handleExportCsv = () => {
    const rows = readyRequests.map((p: any) => [
      p.request_id || `RCP-${p.id}`,
      p.purpose || p.entry_type || '',
      p.bill_number || '',
      p.payee_name || p.account_holder_name || '',
      p.account_number || '',
      p.ifsc_code || '',
      parseFloat(p.payout_amount || p.amount || 0).toFixed(2),
      p.plugin_job_status || 'READY',
      p.utr_reference || '',
    ]);
    const header = ['Request ID', 'Purpose', 'Bill Number', 'Payee', 'Account No', 'IFSC', 'Amount', 'Plugin Status', 'UTR'];
    const csv = [header, ...rows]
      .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `release-desk-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Release Desk list exported to CSV');
  };

  // Live VM FIFO queue (PROCESSING first, then QUEUED ordered by plugin_queued_at ASC, id ASC)
  const activeFifoQueue = useMemo(() => {
    if (!Array.isArray(rawPayments)) return [];
    return rawPayments
      .filter((p: any) => {
        const st = String(p.plugin_job_status || '').toUpperCase();
        return st === 'PROCESSING' || st === 'QUEUED';
      })
      .sort((a: any, b: any) => {
        const stA = String(a.plugin_job_status || '').toUpperCase();
        const stB = String(b.plugin_job_status || '').toUpperCase();
        if (stA !== stB) return stA === 'PROCESSING' ? -1 : 1;
        const tsA = new Date(a.plugin_queued_at || a.created_at || 0).getTime();
        const tsB = new Date(b.plugin_queued_at || b.created_at || 0).getTime();
        if (tsA !== tsB) return tsA - tsB;
        return Number(a.id) - Number(b.id);
      });
  }, [rawPayments]);

  const queuedFifoIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    let seq = 1;
    for (const item of activeFifoQueue) {
      if (String(item.plugin_job_status || '').toUpperCase() === 'QUEUED') {
        map.set(String(item.id), seq);
        seq += 1;
      }
    }
    return map;
  }, [activeFifoQueue]);

  // Selection handlers
  const selectableRequests = useMemo(
    () =>
      readyRequests.filter((r: any) => {
        const st = String(r.plugin_job_status || '').toUpperCase();
        return st !== 'QUEUED' && st !== 'PROCESSING' && st !== 'SUBMITTED';
      }),
    [readyRequests]
  );

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedItems(selectableRequests.map((r: any) => String(r.id)));
    } else {
      setSelectedItems([]);
    }
  };

  const handleSelectItem = (id: string) => {
    setSelectedItems((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const readEnteredAdminPin = () => {
    const enteredAdminPin = adminPin.join('');
    if (!/^\d{6}$/.test(enteredAdminPin)) {
      toast.error('Please enter the complete 6-digit Admin Security PIN');
      return null;
    }
    return enteredAdminPin;
  };

  const validateApprovalPins = () => {
    const enteredMpin = otp.join('');
    if (!/^\d{4}$/.test(enteredMpin)) {
      toast.error('Please enter the 4-digit YES Tally Plugin MPIN');
      return null;
    }
    const enteredAdminPin = readEnteredAdminPin();
    if (!enteredAdminPin) return null;
    return { enteredMpin, enteredAdminPin };
  };

  // Queue single payment for YES Tally Plugin VM Agent (Option A)
  const handleConfirmSubmit = async () => {
    if (!submitModalItem) return;
    const pins = validateApprovalPins();
    if (!pins) return;

    setIsSubmitting(true);
    try {
      const res = await api.post(`/accountant/payments/${submitModalItem.id}/plugin-submit`, {
        transfer_mode: transferMode,
        debit_account: debitAccount.trim() || 'Yes Bank',
        debit_account_no: debitAccountNo.trim() || '048363700002651',
        plugin_mpin: pins.enteredMpin,
        admin_pin: pins.enteredAdminPin,
        remarks: approvalRemarks.trim() || undefined,
      });
      if (res.success || res?.data?.success) {
        toast.success(`Payment ${submitModalItem.request_id || `RCP-${submitModalItem.id}`} approved via ${transferMode} and queued for YES Tally Plugin!`);
        const queuedId = String(submitModalItem.id);
        setPendingBankConfirmIds((prev) => (prev.includes(queuedId) ? prev : [...prev, queuedId]));
        setSubmitModalItem(null);
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to queue payment for Tally Plugin');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error queuing request for Tally Plugin');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Queue single payment in F10_ONLY mode using connected YES Plugin session (no MPIN/Login needed)
  const handleConfirmPluginSync = async () => {
    if (!pluginSyncModalItem) return;
    if (!isSessionConnected) {
      toast.error('YES Plugin session is not connected. Connect session first.');
      return;
    }
    const enteredAdminPin = readEnteredAdminPin();
    if (!enteredAdminPin) return;

    setIsSubmitting(true);
    try {
      const res = await api.post(`/accountant/payments/${pluginSyncModalItem.id}/plugin-sync`, {
        transfer_mode: transferMode,
        debit_account: debitAccount.trim() || 'Yes Bank',
        debit_account_no: debitAccountNo.trim() || '048363700002651',
        admin_pin: enteredAdminPin,
        remarks: approvalRemarks.trim() || undefined,
      });
      if (res.success || res?.data?.success) {
        toast.success(
          `F10 Plugin Sync queued for ${pluginSyncModalItem.request_id || `RCP-${pluginSyncModalItem.id}`} (${transferMode})!`
        );
        const queuedId = String(pluginSyncModalItem.id);
        setPendingBankConfirmIds((prev) => (prev.includes(queuedId) ? prev : [...prev, queuedId]));
        setPluginSyncModalItem(null);
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to trigger F10 Plugin Sync');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error triggering F10 Plugin Sync');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Queue multiple selected requests in F10_ONLY mode using connected YES Plugin session
  const handleConfirmBatchPluginSync = async () => {
    if (selectedItems.length === 0) return;
    if (!isSessionConnected) {
      toast.error('YES Plugin session is not connected. Connect session first.');
      return;
    }
    const enteredAdminPin = readEnteredAdminPin();
    if (!enteredAdminPin) return;

    const effectiveMode = batchKeepRowMode ? 'KEEP_EXISTING' : transferMode;
    const modeToastLabel = batchKeepRowMode ? 'each request mode' : transferMode;
    setIsSubmitting(true);
    try {
      const res = await api.post('/accountant/payments/plugin-batch-sync', {
        payment_ids: selectedItems,
        transfer_mode: effectiveMode,
        debit_account: debitAccount.trim() || 'Yes Bank',
        debit_account_no: debitAccountNo.trim() || '048363700002651',
        admin_pin: enteredAdminPin,
        remarks: approvalRemarks.trim() || undefined,
      });
      if (res.success || res?.data?.success) {
        toast.success(
          `Queued ${selectedItems.length} requests in FIFO order for F10 Plugin Sync (${modeToastLabel})!`
        );
        const queuedIds = [...selectedItems];
        setPendingBankConfirmIds((prev) => Array.from(new Set([...prev, ...queuedIds])));
        setIsBatchPluginSyncModalOpen(false);
        setSelectedItems([]);
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to trigger Batch F10 Plugin Sync');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error triggering Batch F10 Plugin Sync');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Queue batch payments for YES Tally Plugin VM Agent (Option A)
  const handleConfirmBatchSubmit = async () => {
    if (selectedItems.length === 0) return;
    const pins = validateApprovalPins();
    if (!pins) return;

    setIsSubmitting(true);
    try {
      const res = await api.post('/accountant/payments/plugin-batch-submit', {
        payment_ids: selectedItems,
        transfer_mode: transferMode,
        debit_account: debitAccount.trim() || 'Yes Bank',
        debit_account_no: debitAccountNo.trim() || '048363700002651',
        plugin_mpin: pins.enteredMpin,
        admin_pin: pins.enteredAdminPin,
        remarks: approvalRemarks.trim() || undefined,
      });
      if (res.success || res?.data?.success) {
        toast.success(`Batch of ${selectedItems.length} payments approved via ${transferMode} and queued for YES Tally Plugin!`);
        const queuedIds = [...selectedItems];
        setPendingBankConfirmIds((prev) => Array.from(new Set([...prev, ...queuedIds])));
        setIsBatchSubmitModalOpen(false);
        setSelectedItems([]);
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to queue batch');
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || 'Error queuing batch');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Cancel Request & Void Remote Tally Day Book Voucher (NO Action)
  const handleConfirmCancel = async () => {
    if (!cancelModalItem) return;
    if (!cancelReason.trim() || cancelReason.trim().length < 5) {
      toast.error('Mandatory cancellation reason (min 5 characters) is required');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await api.post(`/accountant/payments/${cancelModalItem.id}/plugin-cancel`, {
        reason: cancelReason.trim(),
      });
      if (res.success || res?.data?.success) {
        const tallyMsg = res.tallyCancelled || res?.data?.tallyCancelled
          ? 'Day Book voucher marked as (cancelled) in Remote Tally.'
          : 'Remote Tally voucher voided.';
        toast.success(`Payment RCP-${cancelModalItem.id} cancelled. Bill limit restored. ${tallyMsg}`);
        setCancelModalItem(null);
        setCancelReason('');
        await refetchPayments();
      } else {
        toast.error(res.error || res?.data?.error || 'Failed to cancel payment');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error cancelling payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderAdminPinPanel = (title = 'Admin Security PIN (6-Digit) *', helperText = 'Enter the 6-digit Admin Security PIN to authorize.') => (
    <div className="bg-amber-50/60 p-3.5 rounded-xl border border-amber-200 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 font-bold text-amber-900">
          <Lock className="w-3.5 h-3.5 text-amber-700" />
          <span>{title}</span>
        </div>
      </div>
      <p className="text-[11px] text-slate-600">{helperText}</p>
      <div className="flex gap-2 justify-center pt-1">
        {adminPin.map((digit, idx) => (
          <input
            key={idx}
            ref={(el) => (adminPinInputsRef.current[idx] = el)}
            type="password"
            name={`admin_sec_pin_${idx}`}
            autoComplete="one-time-code"
            data-lpignore="true"
            data-form-type="other"
            inputMode="numeric"
            maxLength={1}
            value={digit}
            onChange={(e) => handleDigitInputChange(adminPin, setAdminPin, adminPinInputsRef, idx, e.target.value)}
            onKeyDown={(e) => handleDigitInputKeyDown(adminPin, adminPinInputsRef, idx, e)}
            className="h-10 w-10 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
          />
        ))}
      </div>
    </div>
  );

  const renderMpinPanel = (subtitle?: string) => (
    <div className="space-y-3">
      {/* Step 1: 4-Digit YES Tally Plugin MPIN (not hardcoded) */}
      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <KeyRound className="w-3.5 h-3.5 text-[#0d7489]" />
            <span>1. YES Tally Plugin 4-Digit MPIN *</span>
          </div>
        </div>
        {subtitle && <p className="text-[11px] text-slate-600">{subtitle}</p>}
        <div className="flex gap-2.5 justify-center pt-1">
          {otp.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => (otpInputsRef.current[idx] = el)}
              type="password"
              name={`plugin_mpin_${idx}`}
              autoComplete="one-time-code"
              data-lpignore="true"
              data-form-type="other"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              onChange={(e) => handleDigitInputChange(otp, setOtp, otpInputsRef, idx, e.target.value)}
              onKeyDown={(e) => handleDigitInputKeyDown(otp, otpInputsRef, idx, e)}
              className="h-10 w-11 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900 shadow-2xs"
            />
          ))}
        </div>
      </div>

      {/* Step 2: 6-Digit Admin Security PIN */}
      {renderAdminPinPanel(
        '2. Admin Security PIN (6-Digit) *',
        'Enter the 6-digit Admin Security PIN after MPIN to authorize and push to Tally Plugin.'
      )}
    </div>
  );

  const renderTransferConfigPanel = (footerNote?: string, allowKeepExisting = false) => (
    <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-3 flex flex-col justify-between">
      <div className="space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200/70">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <KeyRound className="w-3.5 h-3.5 text-[#0d7489]" />
            <span>Tally Ad-hoc Payment Parameters</span>
          </div>
          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            YES TALLY PLUGIN
          </span>
        </div>

        <div>
          <label className="block text-[10.5px] font-bold text-slate-700 mb-1.5">
            Transfer Mode (Required) *
          </label>
          {allowKeepExisting && (
            <button
              type="button"
              onClick={() => setBatchKeepRowMode(true)}
              className={`w-full mb-2 py-1.5 px-3 rounded-lg border text-xs font-bold transition cursor-pointer ${batchKeepRowMode
                  ? 'bg-[#0d7489] text-white border-[#0d7489] shadow-xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                }`}
            >
              Keep Each Request&apos;s Existing Mode (NEFT / RTGS)
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            {(['NEFT', 'RTGS'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  if (allowKeepExisting) setBatchKeepRowMode(false);
                  setTransferMode(mode);
                }}
                className={`py-2 px-3 rounded-lg border text-xs font-bold transition cursor-pointer ${(!allowKeepExisting || !batchKeepRowMode) && transferMode === mode
                    ? 'bg-[#0d7489] text-white border-[#0d7489] shadow-xs'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              Tally Bank Ledger *
            </label>
            <input
              type="text"
              value={debitAccount}
              onChange={(e) => setDebitAccount(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
              Debit Account No. *
            </label>
            <input
              type="text"
              value={debitAccountNo}
              onChange={(e) => setDebitAccountNo(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-mono focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
            Approval Remarks (Optional)
          </label>
          <input
            type="text"
            value={approvalRemarks}
            onChange={(e) => setApprovalRemarks(e.target.value)}
            placeholder="Optional note for Ad-hoc Voucher"
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs focus:ring-1 focus:ring-[#0d7489] focus:outline-none"
          />
        </div>
      </div>

      {footerNote && (
        <div className="bg-teal-50/60 p-2.5 rounded-lg border border-teal-200 text-[11px] text-[#0d7489] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{footerNote}</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-2">
      {/* 1. Unified Compact Header + YES Plugin Session Bar */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs divide-y divide-slate-100">
        <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#0d7489]" />
            <h2 className="text-sm font-bold text-slate-900">Release Desk</h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-baseline gap-1.5 text-xs">
              <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Ready Volume</span>
              <span className="text-sm font-bold text-slate-900">
                ₹{totalReadyAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="h-5 w-px bg-slate-200" />
            <button
              type="button"
              onClick={() => refetchPayments()}
              className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
              title="Refresh"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isFetchingPayments ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="inline-flex items-center gap-1 font-bold text-slate-700">
              <Plug className="w-3.5 h-3.5 text-[#0d7489]" />
              <span>YES Plugin:</span>
            </div>

            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${isSessionVmOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
            >
              <Radio className={`w-3 h-3 ${isSessionVmOnline ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>{isSessionVmOnline ? 'VM Online' : 'VM Offline'}</span>
            </span>

            {isSessionConnected ? (
              <>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>Pre-F10 Ready</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-teal-50 text-[#0d7489] border border-teal-200 font-mono">
                  <Timer className="w-3 h-3" />
                  <span>{formatCountdown(countdownSeconds)}</span>
                </span>
              </>
            ) : isSessionBusy ? (
              <button
                type="button"
                onClick={() => setIsSessionModalOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-300 cursor-pointer hover:bg-amber-100"
              >
                <RotateCw className="w-3 h-3 animate-spin" />
                <span>
                  {sessionState === 'NEEDS_LOGIN'
                    ? 'Enter Login'
                    : sessionState === 'NEEDS_MPIN'
                      ? 'Enter MPIN'
                      : sessionState === 'CLOSING'
                        ? 'Closing...'
                        : pluginSession.lastPrompt || sessionState}
                </span>
              </button>
            ) : sessionState === 'ERROR' ? (
              <span
                title={pluginSession.errorMessage || 'Session error'}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 max-w-sm truncate"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span className="truncate">{pluginSession.errorMessage || 'Session error'}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                <Clock className="w-3 h-3" />
                <span>Disconnected</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isSessionConnected && !isSessionBusy && (
              <>
                <div className="inline-flex items-center gap-0.5 bg-white border border-slate-200 rounded-lg p-0.5 text-[11px]">
                  <span className="px-1.5 font-semibold text-slate-400">Timer:</span>
                  {(['15', '30', '60'] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setSessionWindowPreset(mins)}
                      className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${sessionWindowPreset === mins
                          ? 'bg-[#0d7489] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                        }`}
                    >
                      {mins}m
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSessionWindowPreset('custom')}
                    className={`px-2 py-0.5 rounded-md font-bold transition cursor-pointer ${sessionWindowPreset === 'custom'
                        ? 'bg-[#0d7489] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                      }`}
                  >
                    Custom
                  </button>
                  {sessionWindowPreset === 'custom' && (
                    <input
                      type="number"
                      min={1}
                      max={480}
                      value={customWindowMins}
                      onChange={(e) => setCustomWindowMins(e.target.value)}
                      className="w-12 px-1 py-0.5 rounded border border-slate-300 bg-white text-slate-900 text-[11px] font-bold text-center"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleOpenConnectSessionModal}
                  disabled={isSessionActionBusy || isAgentStopped}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plug className="w-3.5 h-3.5" />
                  <span>{isSessionActionBusy ? 'Connecting...' : 'Connect Session'}</span>
                </button>
              </>
            )}

            {isSessionBusy && (
              <>
                {(sessionState === 'NEEDS_LOGIN' || sessionState === 'NEEDS_MPIN') && (
                  <button
                    type="button"
                    onClick={() => setIsSessionModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{sessionState === 'NEEDS_LOGIN' ? 'Enter Login' : 'Enter MPIN'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleClosePluginSession('Cancelled by Admin')}
                  disabled={isSessionActionBusy || sessionState === 'CLOSING'}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{sessionState === 'CLOSING' ? 'Closing...' : 'Close Session'}</span>
                </button>
              </>
            )}

            {isSessionConnected && (
              <button
                type="button"
                onClick={() => handleClosePluginSession('Closed manually by Admin')}
                disabled={isSessionActionBusy}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Close Session</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {isAgentStopped && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-rose-900">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
            <span>VM Agent paused — resume to process queued requests.</span>
          </div>
          <button
            type="button"
            onClick={handleToggleAgentWorkflow}
            disabled={isTogglingAgent}
            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0 cursor-pointer"
          >
            Resume Agent
          </button>
        </div>
      )}

      {/* 2. Unified Requests Card (Toolbar + Table in 1 Container) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        {/* Table Toolbar Header */}
        <div className="px-2.5 py-1.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => { setViewFilter('pending'); setSelectedItems([]); }}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${viewFilter === 'pending' ? 'bg-[#0d7489] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Pending ({viewFilter === 'pending' ? readyRequests.length : Math.max(0, rawPayments.filter((p: any) => (p.status === 'accountant_approval' || p.status === 'admin_approval' || p.status === 'verified') && String(p.plugin_job_status || '').toUpperCase() !== 'SUBMITTED').length)})
              </button>
              <button
                type="button"
                onClick={() => { setViewFilter('submitted'); setSelectedItems([]); }}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${viewFilter === 'submitted' ? 'bg-[#0d7489] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                Submitted ({submittedCount})
              </button>
              <button
                type="button"
                onClick={() => { setViewFilter('approved_payment'); setSelectedItems([]); }}
                className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${viewFilter === 'approved_payment' ? 'bg-emerald-700 text-white' : 'text-emerald-700 hover:bg-emerald-50'
                  }`}
              >
                Approved Payment ({approvedPaymentCount})
              </button>
            </div>
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
              <input
                type="search"
                name="plugin_requests_filter"
                autoComplete="off"
                data-lpignore="true"
                data-form-type="other"
                placeholder="Search ID, payee, bill..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-1 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-[#0d7489]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  title="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {viewFilter !== 'pending' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={statementFileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.html,.htm"
                className="hidden"
                onChange={handleManualStatementUpload}
              />
              <button
                type="button"
                disabled={isStatementSyncing || !isSessionVmOnline}
                onClick={handleSyncBankStatement}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                title={isSessionVmOnline ? 'Ask VM Agent to export Bank Statement from Tally and match UTRs' : 'VM Agent is offline'}
              >
                <RotateCw className={`w-3.5 h-3.5 ${isStatementSyncing ? 'animate-spin' : ''}`} />
                <span>{isStatementSyncing ? 'Syncing Statement...' : 'Download Statement (VM)'}</span>
              </button>
              <button
                type="button"
                disabled={isStatementSyncing}
                onClick={() => statementFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                <span>Upload Statement (.xlsx/.csv)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowStatementPanel((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                <span>{showStatementPanel ? 'Hide UTR Matches' : 'View UTR Matches'}</span>
              </button>
            </div>
          )}

          {viewFilter === 'pending' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              {selectedItems.length > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => setShowTallyPreview(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#0d7489]/40 bg-teal-50 hover:bg-teal-100 text-[#0d7489] text-xs font-semibold transition cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Preview Vouchers ({selectedItems.length})</span>
                  </button>
                  <span className="text-xs font-semibold text-[#0d7489]">
                    {selectedItems.length} selected (₹{selectedTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })})
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedItems([])}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={selectableRequests.length === 0}
                  onClick={() => setSelectedItems(selectableRequests.map((r: any) => String(r.id)))}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:text-[#0d7489] hover:border-[#0d7489]/40 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Select All ({selectableRequests.length})
                </button>
              )}
              <button
                type="button"
                disabled={selectedItems.length === 0 || !isSessionConnected || isAgentStopped}
                onClick={openBatchPluginSyncModal}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0d7489] text-white text-xs font-bold hover:bg-[#0b6375] shadow-2xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Batch F10 Sync ({selectedItems.length})</span>
              </button>
            </div>
          )}
        </div>

        {/* Live FIFO Queue Progress Bar */}
        {activeFifoQueue.length > 0 && (
          <div className="px-3 py-1.5 bg-amber-50/70 border-b border-amber-200 flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold text-amber-900">
              <RotateCw className="w-3 h-3 animate-spin text-[#0d7489]" />
              <span>FIFO Queue ({activeFifoQueue.length}):</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {activeFifoQueue.map((qItem: any) => {
                const qStatus = String(qItem.plugin_job_status || '').toUpperCase();
                const qReqCode = qItem.request_id || `RCP-${qItem.id}`;
                const qPos = queuedFifoIndexMap.get(String(qItem.id));
                return (
                  <span
                    key={qItem.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${qStatus === 'PROCESSING'
                        ? 'bg-blue-100 text-blue-900 border-blue-300'
                        : 'bg-white text-amber-900 border-amber-300'
                      }`}
                  >
                    {qStatus === 'PROCESSING' ? `NOW: ${qReqCode}` : `#${qPos} ${qReqCode}`}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Failed Sync Errors Summary Banner (Admin sees exact failure without opening VM) */}
        {viewFilter === 'pending' && readyRequests.some((p: any) => String(p.plugin_job_status || '').toUpperCase() === 'FAILED') && (
          <div className="px-3 py-2 bg-rose-50 border-b border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                <strong>
                  {readyRequests.filter((p: any) => String(p.plugin_job_status || '').toUpperCase() === 'FAILED').length}
                </strong>{' '}
                request(s) failed to sync to Tally. Check the exact reason in the <strong>Queue</strong> column below and click <strong>Retry</strong> after fixing.
              </span>
            </div>
          </div>
        )}

        {/* Requests Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="px-2 py-1.5 w-8">
                  <input
                    type="checkbox"
                    disabled={viewFilter !== 'pending' || selectableRequests.length === 0}
                    checked={selectableRequests.length > 0 && selectedItems.length === selectableRequests.length}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489]"
                  />
                </th>
                <th className="px-2 py-1.5">Request</th>
                <th className="px-2 py-1.5">Purpose &amp; Bill</th>
                <th className="px-2 py-1.5">Payee &amp; Bank</th>
                <th className="px-2 py-1.5 text-center whitespace-nowrap">RC Ledger</th>
                <th className="px-2 py-1.5 text-right">Amount</th>
                <th className="px-2 py-1.5">Verification</th>
                <th className="px-2 py-1.5">Queue</th>
                <th className="px-2 py-1.5 text-center">Plugin Sync</th>
                <th className="px-2 py-1.5 text-center">{viewFilter === 'approved_payment' ? 'Synced Info' : 'Action'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {readyRequests.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-slate-400">
                    <AlertCircle className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    <p className="font-semibold text-slate-700">
                      {viewFilter === 'approved_payment'
                        ? 'No requests synced fully via Plugin Payment yet'
                        : viewFilter === 'submitted'
                          ? 'No payments submitted via YES Tally Plugin yet'
                          : 'No Accountant-verified requests waiting for plugin payout'}
                    </p>
                    <p className="text-[11px] mt-0.5">
                      {viewFilter === 'approved_payment'
                        ? 'Requests submitted and synced completely through the YES Bank Tally Plugin will appear here.'
                        : viewFilter === 'submitted'
                          ? 'Payments submitted in Tally Ad-hoc Voucher will appear here.'
                          : 'Requests approved by Accountant will appear here ready for YES Tally Plugin.'}
                    </p>
                  </td>
                </tr>
              ) : (
                readyRequests.map((p: any) => {
                  const reqCode = p.request_id || `RCP-${p.id}`;
                  const payeeName = p.payee_name || p.account_holder_name || '—';
                  const acctNo = p.account_number || '••••';
                  const ifsc = p.ifsc_code || '—';
                  const bank = p.bank_name || p.account_bank_name || 'Bank';
                  const amt = parseFloat(p.payout_amount || p.amount || 0);
                  const jobStatus = String(p.plugin_job_status || '').toUpperCase();
                  const isBusy = jobStatus === 'QUEUED' || jobStatus === 'PROCESSING';
                  const isDone = jobStatus === 'SUBMITTED';
                  const isSelected = selectedItems.includes(String(p.id));
                  const selectedFifoPos = isSelected ? selectedItems.indexOf(String(p.id)) + 1 : null;
                  const queuedFifoPos = queuedFifoIndexMap.get(String(p.id)) || null;

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-slate-50/80 transition ${isSelected ? 'bg-teal-50/40' : ''}`}
                    >
                      <td className="px-2 py-1.5">
                        <div className="flex items-center gap-1">
                          <input
                            type="checkbox"
                            disabled={isBusy || isDone}
                            checked={isSelected}
                            onChange={() => handleSelectItem(String(p.id))}
                            className="rounded border-slate-300 text-[#0d7489] focus:ring-[#0d7489] disabled:opacity-40"
                          />
                          {selectedFifoPos !== null && (
                            <span className="px-1 py-0.5 rounded bg-[#0d7489] text-white text-[9.5px] font-bold">
                              #{selectedFifoPos}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Request Code & Date */}
                      <td className="px-2 py-1.5 whitespace-nowrap">
                        <div className="font-bold text-slate-900">{reqCode}</div>
                        <div className="text-[10px] text-slate-400">
                          {p.created_at ? new Date(p.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '—'}
                        </div>
                      </td>

                      {/* Type & Purpose */}
                      <td className="px-2 py-1.5">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {p.purpose || p.txn_type || 'PAYMENT'}
                        </span>
                        {p.bill_number && (
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            Bill: <span className="font-semibold text-slate-700">{p.bill_number}</span>
                          </div>
                        )}
                      </td>

                      {/* Payee Details */}
                      <td className="px-3 py-2">
                        <div className="font-bold text-slate-900">{payeeName}</div>
                        <div className="text-[11px] text-slate-500">
                          {bank} · A/C {acctNo.length > 4 ? `••${acctNo.slice(-4)}` : acctNo}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          IFSC: {ifsc}
                        </div>
                      </td>

                      {/* RC Ledger */}
                      <td className="px-2 py-1.5 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {p.loan_public_id || p.loan_id || p.linked_loan_id ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/rc-limits/bills/ledger/${p.loan_public_id || p.loan_id || p.linked_loan_id}`)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 text-[#0d7489] hover:text-[#0b6173] border border-teal-300 hover:border-teal-400 text-[11px] font-bold transition shadow-2xs cursor-pointer group"
                            title={`Open RC Bill Ledger for Loan #${p.loan_id || p.loan_public_id || p.linked_loan_id}`}
                          >
                            <FileText className="w-3 h-3 text-[#0d7489] group-hover:scale-110 transition-transform" />
                            <span>RC Ledger</span>
                          </button>
                        ) : (
                          <span className="text-slate-300 text-xs font-medium">—</span>
                        )}
                      </td>

                      {/* Amount */}
                      <td className="px-2 py-1.5 text-right whitespace-nowrap">
                        <div className="font-bold text-slate-900 text-xs tabular-nums">
                          ₹{amt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </div>
                        {p.transfer_mode && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-teal-50 text-[#0d7489] border border-teal-200">
                            {p.transfer_mode}
                          </span>
                        )}
                      </td>

                      {/* Accountant Review (Accountant remark by default; full DSA/SM/Acct trail on hover) */}
                      <td className="px-2 py-1.5">
                        <div className="relative inline-block group">
                          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 cursor-default">
                            <Check className="w-3 h-3" />
                            <span>Verified</span>
                          </div>
                          {p.accountant_remarks && (
                            <div className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[150px]">
                              &ldquo;{p.accountant_remarks}&rdquo;
                            </div>
                          )}

                          {(p.remarks || p.description || p.sales_manager_remarks || p.accountant_remarks) && (
                            <div className="hidden group-hover:block absolute left-0 top-full mt-1 z-30 w-64 rounded-lg border border-slate-200 bg-white p-2.5 shadow-lg text-[11px] text-slate-700 space-y-1.5">
                              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 border-b border-slate-100 pb-1">
                                Approval Remarks Trail
                              </div>
                              <div>
                                <span className="font-semibold text-slate-800">DSA:</span>{' '}
                                <span className="text-slate-600">{p.remarks || p.description || '—'}</span>
                              </div>
                              <div>
                                <span className="font-semibold text-blue-700">Sales Manager:</span>{' '}
                                <span className="text-slate-600">{p.sales_manager_remarks || '—'}</span>
                              </div>
                              <div>
                                <span className="font-semibold text-emerald-700">Accountant:</span>{' '}
                                <span className="text-slate-600">{p.accountant_remarks || '—'}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Tally Plugin Queue Status */}
                      <td className="px-2 py-1.5">
                        {jobStatus === 'SUBMITTED' ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Submitted</span>
                          </span>
                        ) : jobStatus === 'PROCESSING' ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                            <RotateCw className="w-3 h-3 animate-spin" />
                            <span>Syncing...</span>
                          </span>
                        ) : jobStatus === 'QUEUED' ? (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                            <Clock className="w-3 h-3" />
                            <span>{queuedFifoPos ? `Queue #${queuedFifoPos}` : 'Queued'}</span>
                          </span>
                        ) : jobStatus === 'FAILED' ? (
                          (() => {
                            const rawErr = p.plugin_error || p.tally_sync_error || '';
                            const errInfo = formatSyncError(rawErr);
                            return (
                              <div className="space-y-0.5 max-w-[200px]">
                                <span
                                  title={errInfo.detail}
                                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-rose-800 bg-rose-50 px-2 py-0.5 rounded border border-rose-200"
                                >
                                  <AlertTriangle className="w-3 h-3 shrink-0" />
                                  <span>{errInfo.title}</span>
                                </span>
                                {rawErr && (
                                  <div
                                    className="text-[10px] text-rose-700 leading-snug line-clamp-2 break-words"
                                    title={errInfo.detail}
                                  >
                                    {errInfo.detail}
                                  </div>
                                )}
                              </div>
                            );
                          })()
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                            <Layers className="w-3 h-3" />
                            <span>Ready</span>
                          </span>
                        )}
                      </td>

                      {/* Plugin Sync (F10 Ad-hoc Voucher using active session) */}
                      <td className="px-2 py-1.5 text-center">
                        {isDone ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{isFullySyncedViaPlugin(p) ? 'Synced Fully' : 'Synced'}</span>
                            </span>
                            {(p.tally_synced_at || p.plugin_submitted_at) && (
                              <span className="text-[9.5px] text-slate-500">
                                {new Date(p.tally_synced_at || p.plugin_submitted_at).toLocaleString('en-IN', {
                                  day: '2-digit',
                                  month: 'short',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!isSessionConnected || isAgentStopped || isBusy}
                            onClick={() => openPluginSyncModal(p)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-bold text-xs shadow-2xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${isSessionConnected && !isAgentStopped && !isBusy
                                ? 'bg-[#0d7489] hover:bg-[#0b6375] text-white'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>{jobStatus === 'FAILED' ? 'Retry' : 'Sync'}</span>
                          </button>
                        )}
                      </td>

                      {/* Decision Controls: Mark YES or NO (or Bank Payment Confirmation after F10 Submit) */}
                      <td className="px-2 py-1.5 text-center">
                        {isDone ? (
                          <div className="inline-flex flex-col items-center gap-1">
                            {p.admin_payment_confirmed === true ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{p.bank_reconciled ? 'Confirmed + UTR' : 'Confirmed Done'}</span>
                              </span>
                            ) : p.admin_payment_confirmed === false ? (
                              <div className="inline-flex items-center gap-1">
                                <span
                                  title={p.admin_payment_note || 'Marked Not Done by Admin'}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-rose-50 text-rose-800 border border-rose-200"
                                >
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Not Done</span>
                                </span>
                                <button
                                  type="button"
                                  disabled={confirmingBankId === String(p.id)}
                                  onClick={() => handleConfirmBankPayment(String(p.id), true)}
                                  className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Mark Done
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={confirmingBankId === String(p.id)}
                                  onClick={() => handleConfirmBankPayment(String(p.id), true)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Payment Done</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={confirmingBankId === String(p.id)}
                                  onClick={() => handleConfirmBankPayment(String(p.id), false)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <X className="w-3 h-3" />
                                  <span>Not Done</span>
                                </button>
                              </div>
                            )}
                            {p.utr_reference && (
                              <span className="text-[10px] font-mono text-slate-600">
                                UTR: {p.utr_reference}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!isSessionConnected || isAgentStopped || isBusy}
                              onClick={() => openPluginSyncModal(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-2xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{jobStatus === 'FAILED' ? 'Retry' : 'YES'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setCancelModalItem(p);
                                setCancelReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-bold text-xs transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>NO</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bank Statement Reconciliation & UTR Cross-Check Panel */}
      {showStatementPanel && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Bank Statement &amp; UTR Cross-Check
              </h4>
              <p className="text-xs text-slate-500">
                Matches bank statement debits against F10 Remarks (Request ID) and saves UTRs automatically.
              </p>
            </div>
            {(statementReconData?.imports || [])[0] && (
              <span className="text-xs text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                Latest: <strong>{statementReconData.imports[0].file_name}</strong> ({statementReconData.imports[0].matched_rows} matched / {statementReconData.imports[0].unmatched_rows} unmatched)
              </span>
            )}
          </div>
          <div className="overflow-x-auto max-h-72 border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 uppercase text-[10.5px] sticky top-0">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Remarks / Request ID</th>
                  <th className="px-3 py-2 text-right">Debit Amt</th>
                  <th className="px-3 py-2">UTR / Trx.ID</th>
                  <th className="px-3 py-2">Payee</th>
                  <th className="px-3 py-2">Match Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {((statementReconData?.entries || []) as any[]).length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                      No bank statement entries imported yet. Click &quot;Download Statement (VM)&quot; or upload an .xlsx/.csv statement.
                    </td>
                  </tr>
                ) : (
                  ((statementReconData?.entries || []) as any[]).slice(0, 50).map((entry: any) => (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 whitespace-nowrap text-slate-600">{entry.txn_date || '—'}</td>
                      <td className="px-3 py-2 max-w-xs truncate" title={entry.remarks}>
                        <div className="font-mono text-[11px] font-semibold text-slate-800">
                          {entry.extracted_request_id || 'No Request ID'}
                        </div>
                        <div className="text-[10.5px] text-slate-500 truncate">{entry.remarks}</div>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-800">
                        {Number(entry.debit_amount || 0) > 0
                          ? `₹${Number(entry.debit_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                          : '—'}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-700">
                        {entry.trx_id || entry.inst_no || '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-700">{entry.payee_name || '—'}</td>
                      <td className="px-3 py-2">
                        <span
                          title={entry.match_note || ''}
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-semibold border ${
                            entry.match_status === 'MATCHED'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : entry.match_status === 'AMOUNT_MISMATCH'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {entry.match_status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. MODAL: Single Approval via YES Tally Plugin (Option A) */}
      {submitModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-emerald-700">
                <CreditCard className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    Approve &amp; Queue for YES Tally Plugin (Ad-hoc Voucher)
                  </h3>
                  <p className="text-[11px] text-slate-500 font-normal">
                    Select Transfer Mode (NEFT / RTGS) and enter the 4-digit Plugin MPIN to submit on Remote Tally.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubmitModalItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Landscape Two-Column Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* LEFT COLUMN: Bill Summary & 4-Digit MPIN */}
              <div className="space-y-3.5 flex flex-col justify-between">
                {/* Bill Summary */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 font-medium">Request Code:</span>
                    <span className="font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {submitModalItem.request_id || `RCP-${submitModalItem.id}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Beneficiary / Payee:</span>
                    <span className="font-bold text-slate-900">
                      {submitModalItem.payee_name || submitModalItem.account_holder_name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Bank Details:</span>
                    <span className="font-semibold text-slate-800">
                      {submitModalItem.account_number || '••••'} ({submitModalItem.ifsc_code})
                    </span>
                  </div>
                  {submitModalItem.bill_number && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 font-medium">Bill Number:</span>
                      <span className="font-semibold text-slate-700 bg-white px-1.5 py-0.2 rounded border border-slate-200 text-[11px]">
                        {submitModalItem.bill_number}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                    <span className="text-slate-700">Disbursement Amount:</span>
                    <span className="text-emerald-700 font-bold">
                      ₹{parseFloat(submitModalItem.payout_amount || submitModalItem.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {renderMpinPanel('Entered in YES Tally Plugin login prompt when the VM Agent submits this Ad-hoc Voucher.')}
              </div>

              {/* RIGHT COLUMN: Transfer Mode (NEFT / RTGS) & Debit Bank */}
              {renderTransferConfigPanel(
                `VM Agent will open YES Tally Plugin, fill Ad-hoc Voucher (${transferMode}), and press Enter to submit.`
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-between pt-3 border-t border-slate-100">
              <div className="text-xs">
                {otp.join('').length === 4 && adminPin.join('').length === 6 ? (
                  <span className="font-semibold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>MPIN &amp; Admin PIN Ready · Mode: {transferMode}</span>
                  </span>
                ) : (
                  <span className="text-slate-400 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Enter 4-digit MPIN &amp; 6-digit Admin PIN</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSubmitModalItem(null)}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting || otp.join('').length < 4 || adminPin.join('').length < 6}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  <span>{isSubmitting ? 'Queuing for Tally Plugin...' : `Approve (${transferMode}) & Queue`}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL: Batch Approval via YES Tally Plugin (Option A) */}
      {isBatchSubmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#0d7489]">
                <Send className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    Batch Approve &amp; Queue for YES Tally Plugin
                  </h3>
                  <p className="text-[11px] text-slate-500 font-normal">
                    Choose Transfer Mode (NEFT / RTGS) and enter 4-digit Plugin MPIN to queue selected requests.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchSubmitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* LEFT: Batch Summary & 4-Digit MPIN */}
              <div className="space-y-3.5 flex flex-col justify-between">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Selected Payments:</span>
                    <span className="font-bold text-slate-800">{selectedItems.length} items</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold border-t border-slate-200 pt-2">
                    <span className="text-slate-700">Total Batch Value:</span>
                    <span className="text-[#0d7489]">
                      ₹{selectedTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {renderMpinPanel()}
              </div>

              {/* RIGHT: Transfer Mode & Debit Bank */}
              {renderTransferConfigPanel(
                `VM Agent will submit each selected payment in YES Tally Plugin (${transferMode}) sequentially.`
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsBatchSubmitModalOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchSubmit}
                disabled={isSubmitting || otp.join('').length < 4 || adminPin.join('').length < 6}
                className="px-4 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Queuing Batch...' : `Approve Batch (${transferMode} · ${selectedItems.length})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL: Cancel Request & Void Day Book Voucher in Remote Tally (NO Action) */}
      {cancelModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-center justify-between border-b border-rose-100 pb-3">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-bold text-base text-slate-900">
                  Cancel Request &amp; Void Day Book Entry
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCancelModalItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-rose-50/60 p-3 rounded-xl border border-rose-200 text-xs text-rose-800 space-y-1">
              <p className="font-bold">Notice on Automatic Day Book Cancellation:</p>
              <p className="text-[11px] leading-relaxed text-slate-700">
                Marking <strong>NO</strong> will reject request{' '}
                <strong className="font-mono text-slate-900">{cancelModalItem.request_id || `RCP-${cancelModalItem.id}`}</strong>, release{' '}
                <strong>₹{parseFloat(cancelModalItem.payout_amount || cancelModalItem.amount || 0).toLocaleString('en-IN')}</strong> back to the bill's available balance, and <strong>immediately cancel / mark as (cancelled) the voucher in Remote Tally Prime Day Book</strong>.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                Mandatory Reason for Cancellation *
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Explain why this request is being cancelled (e.g., duplicate request, customer cancelled, wrong payee details)..."
                rows={3}
                className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 focus:outline-none"
              />
              <span className="text-[10px] text-slate-400 block mt-1">
                Minimum 5 characters required (entered: {cancelReason.trim().length})
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setCancelModalItem(null)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Keep Request
              </button>
              <button
                type="button"
                onClick={handleConfirmCancel}
                disabled={isSubmitting || cancelReason.trim().length < 5}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <X className="w-4 h-4" />
                <span>{isSubmitting ? 'Voiding in Tally...' : 'Confirm Cancel & Void in Tally'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. MODAL: Interactive YES Tally Plugin Session Auth (Gmail/Password -> MPIN -> Pre-F10) */}
      {isSessionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#0d7489]">
                <Plug className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900">YES Tally Plugin Session Login</h3>
                  <p className="text-[11px] text-slate-500">
                    Window Timer: {pluginSession.windowMinutes || resolvedWindowMinutes} minutes
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSessionModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {sessionState === 'ERROR' && pluginSession?.authCompleted && !forceFreshCredentials ? (
              <div className="space-y-3">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>MPIN Verified — YES Plugin Already Logged In</span>
                  </div>
                  <p className="text-emerald-800">
                    Your Username, Password &amp; MPIN are already verified in Tally. Click below to finish <strong>F6 → Yes Bank → Today Date Range</strong> without re-entering credentials.
                  </p>
                  {pluginSession?.errorMessage ? (
                    <p className="text-rose-700 font-medium pt-1">Note: {pluginSession.errorMessage}</p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setForceFreshCredentials(true)}
                    disabled={isSessionActionBusy}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 underline cursor-pointer"
                  >
                    Re-enter Fresh Credentials
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsSessionModalOpen(false)}
                      disabled={isSessionActionBusy}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleRetryPreF10Only}
                      disabled={isSessionActionBusy}
                      className="px-4 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {isSessionActionBusy ? 'Opening F6...' : `Complete F6 & Connect (${resolvedWindowMinutes}m)`}
                    </button>
                  </div>
                </div>
              </div>
            ) : sessionState === 'DISCONNECTED' || sessionState === 'ERROR' ? (
              <form onSubmit={handleStartPluginSession} className="space-y-3" autoComplete="off">
                {sessionState === 'ERROR' ? (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold">
                      <AlertTriangle className="w-4 h-4 text-rose-600" />
                      <span>Previous Connection Error — Re-enter Credentials</span>
                    </div>
                    <p>{pluginSession.errorMessage || 'Failed to connect YES Plugin session on Remote VM.'}</p>
                  </div>
                ) : (
                  <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-3 text-xs text-[#0d7489]">
                    Enter your <strong>YES TALLY PLUGIN</strong> credentials below. VM Agent will sign in on Remote Tally, open <strong>F6 → Yes Bank → Today Date Range</strong>, and park ready for <strong>Plugin Sync</strong> &amp; <strong>Batch Plugin Sync</strong>.
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    YES Plugin Gmail / Email (Optional if shown in Tally)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      name="yes_plugin_connect_email"
                      autoComplete="off"
                      data-lpignore="true"
                      data-form-type="other"
                      value={sessionLoginEmail}
                      onChange={(e) => setSessionLoginEmail(e.target.value)}
                      placeholder="Leave blank to auto-pick listed Gmail, or type Gmail"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-[#0d7489]/20 focus:border-[#0d7489] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    YES Plugin Password *
                  </label>
                  <input
                    type="password"
                    name="yes_plugin_connect_password"
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-form-type="other"
                    value={sessionLoginPassword}
                    onChange={(e) => setSessionLoginPassword(e.target.value)}
                    placeholder="Enter YES Plugin Password"
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-[#0d7489]/20 focus:border-[#0d7489] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    4-Digit YES Plugin MPIN *
                  </label>
                  <div className="flex gap-2.5 justify-center">
                    {sessionMpinDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => (sessionMpinRefs.current[idx] = el)}
                        type="password"
                        name={`connect_mpin_${idx}`}
                        autoComplete="one-time-code"
                        data-lpignore="true"
                        data-form-type="other"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) =>
                          handleDigitInputChange(sessionMpinDigits, setSessionMpinDigits, sessionMpinRefs, idx, e.target.value)
                        }
                        onKeyDown={(e) => handleDigitInputKeyDown(sessionMpinDigits, sessionMpinRefs, idx, e)}
                        className="h-10 w-11 text-center text-base font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900"
                      />
                    ))}
                  </div>
                </div>

                <p className="text-[10.5px] text-slate-500">
                  Credentials are held transiently in RAM only until entered into Tally, never saved to DB.
                </p>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsSessionModalOpen(false)}
                    disabled={isSessionActionBusy}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSessionActionBusy || sessionMpinDigits.join('').length < 4}
                    className="px-4 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSessionActionBusy ? 'Connecting...' : `Connect & Sign In (${resolvedWindowMinutes}m)`}
                  </button>
                </div>
              </form>
            ) : sessionState === 'NEEDS_LOGIN' ? (
              <form onSubmit={handleSubmitSessionLogin} className="space-y-3" autoComplete="off">
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                  Remote Tally is displaying the <strong>YES TALLY PLUGIN Login Screen</strong>. Enter your Gmail / Email and Password to sign in.
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    YES Plugin Gmail / Email (Optional if shown in Tally)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      name="yes_plugin_login_email"
                      autoComplete="off"
                      data-lpignore="true"
                      data-form-type="other"
                      value={sessionLoginEmail}
                      onChange={(e) => setSessionLoginEmail(e.target.value)}
                      placeholder="Leave blank to auto-pick listed Gmail, or type Gmail"
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-[#0d7489]/20 focus:border-[#0d7489] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    YES Plugin Password *
                  </label>
                  <input
                    type="password"
                    name="yes_plugin_login_password"
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-form-type="other"
                    value={sessionLoginPassword}
                    onChange={(e) => setSessionLoginPassword(e.target.value)}
                    placeholder="Enter YES Plugin Password"
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs focus:ring-2 focus:ring-[#0d7489]/20 focus:border-[#0d7489] focus:outline-none"
                  />
                </div>

                <p className="text-[10.5px] text-slate-500">
                  Credentials are held transiently in RAM only until entered into Tally, never saved to DB.
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleClosePluginSession('Cancelled by Admin during login')}
                    disabled={isSessionActionBusy}
                    className="px-3 py-2 rounded-lg border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                  >
                    Abort Session
                  </button>
                  <button
                    type="submit"
                    disabled={isSessionActionBusy}
                    className="px-4 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSessionActionBusy ? 'Sending...' : 'Sign In to Tally Plugin'}
                  </button>
                </div>
              </form>
            ) : sessionState === 'NEEDS_MPIN' ? (
              <form onSubmit={handleSubmitSessionMpin} className="space-y-4" autoComplete="off">
                <div className="bg-teal-50 border border-teal-200 rounded-xl p-3 text-xs text-[#0d7489]">
                  Remote Tally is prompting for your <strong>4-digit YES TALLY PLUGIN MPIN</strong>. Once verified, VM Agent will open <strong>F6 → Yes Bank → Today Date Range</strong> and park ready for <strong>F10 Plugin Sync</strong>.
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-2 text-center">
                    Enter 4-Digit YES Plugin MPIN *
                  </label>
                  <div className="flex gap-2.5 justify-center">
                    {sessionMpinDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => (sessionMpinRefs.current[idx] = el)}
                        type="password"
                        name={`session_mpin_${idx}`}
                        autoComplete="one-time-code"
                        data-lpignore="true"
                        data-form-type="other"
                        inputMode="numeric"
                        maxLength={1}
                        value={digit}
                        onChange={(e) =>
                          handleDigitInputChange(sessionMpinDigits, setSessionMpinDigits, sessionMpinRefs, idx, e.target.value)
                        }
                        onKeyDown={(e) => handleDigitInputKeyDown(sessionMpinDigits, sessionMpinRefs, idx, e)}
                        className="h-11 w-12 text-center text-lg font-bold rounded-lg border-2 border-slate-300 focus:border-[#0d7489] focus:ring-1 focus:ring-[#0d7489] bg-white text-slate-900"
                      />
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleClosePluginSession('Cancelled by Admin during MPIN')}
                    disabled={isSessionActionBusy}
                    className="px-3 py-2 rounded-lg border border-rose-200 text-rose-700 bg-rose-50 hover:bg-rose-100 text-xs font-semibold cursor-pointer"
                  >
                    Abort Session
                  </button>
                  <button
                    type="submit"
                    disabled={isSessionActionBusy || sessionMpinDigits.join('').length < 4}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {isSessionActionBusy ? 'Submitting...' : 'Submit MPIN & Connect'}
                  </button>
                </div>
              </form>
            ) : isSessionConnected ? (
              <div className="space-y-4">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-xs text-emerald-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>YES Plugin Connected &amp; Ready!</span>
                  </div>
                  <p>
                    Remote TallyPrime is authenticated and parked inside <strong>YESBANKPL Initiate Payment</strong> (Pre-F10 ready). Use the <strong>Plugin Sync</strong> column on any row to execute <strong>F10</strong> directly.
                  </p>
                  <p className="font-mono font-bold text-[#0d7489]">
                    Session Auto-Closes In: {formatCountdown(countdownSeconds)}
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setIsSessionModalOpen(false)}
                    className="px-4 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold cursor-pointer"
                  >
                    Start Using Plugin Sync
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center space-y-3">
                <RotateCw className="w-8 h-8 mx-auto text-[#0d7489] animate-spin" />
                <div className="text-sm font-bold text-slate-800">
                  {pluginSession.lastPrompt || 'Communicating with Remote VM Agent...'}
                </div>
                <p className="text-xs text-slate-500">
                  {!isSessionVmOnline
                    ? 'Waiting for Remote VM Agent heartbeat — make sure Start-TallyPluginAgent.ps1 is running on the Tally VM.'
                    : 'Remote VM is updating TallyPrime screen state...'}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleClosePluginSession('Cancelled while connecting')}
                    className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 bg-rose-50 text-xs font-semibold cursor-pointer"
                  >
                    Cancel Connection
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. MODAL: Lightweight F10 Plugin Sync (Uses Already-Connected Session — No MPIN/Gmail Needed) */}
      {pluginSyncModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#0d7489]">
                <Zap className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    F10 Plugin Sync (Instant Ad-hoc Voucher)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Uses your open YES Plugin session (parked before F10). No Gmail, Password, or MPIN required.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPluginSyncModalItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2 text-xs text-emerald-900 flex items-center justify-between">
              <span className="font-semibold">
                Active YES Plugin Session — Ready for direct F10 Voucher Autofill
              </span>
              <span className="font-mono font-bold text-[#0d7489]">
                Closes in {formatCountdown(countdownSeconds)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3.5 flex flex-col justify-between">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 font-medium">Request Code (Remarks):</span>
                    <span className="font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                      {pluginSyncModalItem.request_id || `RCP-${pluginSyncModalItem.id}`}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Beneficiary / Payee:</span>
                    <span className="font-bold text-slate-900">
                      {pluginSyncModalItem.payee_name || pluginSyncModalItem.account_holder_name}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Bank Details:</span>
                    <span className="font-semibold text-slate-800">
                      {pluginSyncModalItem.account_number || '••••'} ({pluginSyncModalItem.ifsc_code})
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                    <span className="text-slate-700">Disbursement Amount:</span>
                    <span className="text-emerald-700 font-bold">
                      ₹{parseFloat(pluginSyncModalItem.payout_amount || pluginSyncModalItem.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {renderAdminPinPanel(
                  'Admin Security PIN (6-Digit) *',
                  'Confirm with 6-digit Admin PIN to execute F10 Ad-hoc Voucher immediately.'
                )}
              </div>

              {renderTransferConfigPanel()}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setPluginSyncModalItem(null)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmPluginSync}
                disabled={isSubmitting || !isSessionConnected}
                className="px-5 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-sm transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Zap className="w-4 h-4" />
                <span>{isSubmitting ? 'Submitting Payment...' : `Confirm & Pay (${transferMode})`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. MODAL: Batch Multi-Select F10 Plugin Sync (Sequential Execution Using Active Session) */}
      {isBatchPluginSyncModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#0d7489]">
                <Zap className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    Batch F10 Plugin Sync ({selectedItems.length} Requests Selected)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Executes F10 Ad-hoc Voucher sequentially for all selected requests using your open YES Plugin session.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBatchPluginSyncModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2 text-xs text-emerald-900 flex items-center justify-between">
              <span className="font-semibold">
                Active YES Plugin Session — Ready for Batch F10 Sync (No Gmail/MPIN re-entry needed)
              </span>
              <span className="font-mono font-bold text-[#0d7489]">
                Closes in {formatCountdown(countdownSeconds)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-3.5 flex flex-col justify-between">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">FIFO Queue Sequence:</span>
                    <span className="font-bold text-slate-800">{selectedFifoRequests.length} items (First-In, First-Out)</span>
                  </div>
                  <div className="text-[11px] text-slate-700 max-h-28 overflow-y-auto bg-white p-2 rounded border border-slate-200 space-y-1">
                    {selectedFifoRequests.map((r: any, idx: number) => {
                      const code = r.request_id || `RCP-${r.id}`;
                      const payee = r.payee_name || r.account_holder_name || 'Beneficiary';
                      const rowAmt = parseFloat(r.payout_amount || r.amount || 0);
                      const rowMode = String(r.transfer_mode || '').toUpperCase() === 'RTGS' ? 'RTGS' : 'NEFT';
                      return (
                        <div key={r.id} className="flex items-center justify-between gap-2 font-mono text-[10.5px]">
                          <span className="truncate">
                            <strong className="text-[#0d7489]">#{idx + 1}</strong> {code} · {payee}
                          </span>
                          <span className="shrink-0 text-slate-600">
                            ₹{rowAmt.toLocaleString('en-IN')} ({batchKeepRowMode ? rowMode : transferMode})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-sm font-bold border-t border-slate-200 pt-2">
                    <span className="text-slate-700">Total Batch Value:</span>
                    <span className="text-[#0d7489]">
                      ₹{selectedTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                {renderAdminPinPanel(
                  'Admin Security PIN (6-Digit) *',
                  'Confirm with 6-digit Admin PIN to execute Batch F10 Sync in strict FIFO order.'
                )}
              </div>

              {renderTransferConfigPanel(
                `VM Agent will execute F10 Ad-hoc Voucher (${batchKeepRowMode ? 'per-request mode' : transferMode}) in exact FIFO order #1 -> #${selectedFifoRequests.length}, returning to the Bank Console after each submit.`,
                true
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsBatchPluginSyncModalOpen(false)}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmBatchPluginSync}
                disabled={isSubmitting || !isSessionConnected || adminPin.join('').length < 6}
                className="px-5 py-2 rounded-lg bg-[#0d7489] hover:bg-[#0b6375] text-white text-xs font-bold shadow-sm transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Zap className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Queuing Batch F10...'
                    : `Execute Batch F10 Sync (${batchKeepRowMode ? 'FIFO' : transferMode} · ${selectedFifoRequests.length})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Tally Voucher Preview Modal (Merged from Release Desk) */}
      <TallyVoucherPreviewModal
        isOpen={showTallyPreview}
        onClose={() => setShowTallyPreview(false)}
        selectedItems={previewSelectedItems}
        batchAmount={selectedTotalAmount}
        onDone={() => {
          setSelectedItems([]);
        }}
      />

      {/* Auto-Popup: Confirm YES Bank Console Payment Done / Not Done */}
      {bankConfirmModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-[#0d7489]">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div>
                  <h3 className="font-bold text-base text-slate-900 leading-tight">
                    F10 Sync Complete — Confirm Bank Payment
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Did you complete this payment (with OTP) in the YES Bank Console?
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBankConfirmModalItem(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Request ID (Remarks):</span>
                <span className="font-bold text-slate-900">
                  {bankConfirmModalItem.request_id || `RCP-${bankConfirmModalItem.id}`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payee:</span>
                <span className="font-semibold text-slate-900">
                  {bankConfirmModalItem.payee_name || bankConfirmModalItem.account_holder_name || '—'}
                </span>
              </div>
              {bankConfirmModalItem.bill_number && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Bill Number:</span>
                  <span className="font-semibold text-[#0d7489]">{bankConfirmModalItem.bill_number}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-bold">
                <span className="text-slate-700">Amount:</span>
                <span className="text-emerald-700">
                  ₹{parseFloat(bankConfirmModalItem.payout_amount || bankConfirmModalItem.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Optional Note / Reason (if Not Done)
              </label>
              <input
                type="text"
                value={bankConfirmNote}
                onChange={(e) => setBankConfirmNote(e.target.value)}
                placeholder="e.g. OTP approved, or reason if failed..."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-1 focus:ring-[#0d7489]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setBankConfirmModalItem(null)}
                disabled={confirmingBankId === String(bankConfirmModalItem.id)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Ask Later
              </button>
              <button
                type="button"
                disabled={confirmingBankId === String(bankConfirmModalItem.id)}
                onClick={() => handleConfirmBankPayment(String(bankConfirmModalItem.id), false, bankConfirmNote)}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <X className="w-3.5 h-3.5" />
                <span>No, Not Done</span>
              </button>
              <button
                type="button"
                disabled={confirmingBankId === String(bankConfirmModalItem.id)}
                onClick={() => handleConfirmBankPayment(String(bankConfirmModalItem.id), true, bankConfirmNote)}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Yes, Payment Done</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
