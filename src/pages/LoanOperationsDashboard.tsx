import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { API_URL, getAuthHeaders } from '@/lib/api';
import { useNavigate } from 'react-router-dom';
import { getLoanUrlId } from '@/lib/resourceUrl';
import {
  FileText, Search, RefreshCw, Layers,
  Filter, Sparkles, ChevronRight
} from 'lucide-react';
import { ScrollSection } from '@/components/ScrollSection';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const caseTypes = [
  { value: 'all', label: 'All Case Types' },
  { value: 'used_car_purchase', label: 'Used Car Purchase' },
  { value: 'refinance', label: 'Refinance' },
  { value: 'bt', label: 'BT' },
  { value: 'top_up', label: 'Top Up' },
];

export default function LoanOperationsDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [burstTableData, setBurstTableData] = useState<{
    SUBMITTED: any[];
    LOGIN: any[];
    IN_PROCESS: any[];
  }>({
    SUBMITTED: [],
    LOGIN: [],
    IN_PROCESS: []
  });

  const [viewedLeadIds, setViewedLeadIds] = useState<number[]>(() => {
    try {
      const stored = localStorage.getItem(`loan_ops_viewed_leads_${user?.id}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [caseTypeFilter, setCaseTypeFilter] = useState('all');
  const hasCaseTypeFilter = caseTypeFilter !== 'all';
  const [mobileStage, setMobileStage] = useState<'NEW' | 'SUBMITTED' | 'LOGIN' | 'IN_PROCESS'>('NEW');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [timerEnabled, setTimerEnabled] = useState(true);

  // Real-time clock for SLA timers
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch timer system config
  useEffect(() => {
    const fetchTimerConfig = async () => {
      try {
        const response = await fetch(`${API_URL}/config/key/login_stage_enabled`, { headers: getAuthHeaders() });
        if (response.ok) {
          const config = await response.json();
          setTimerEnabled(config.config_value === 'true' || config.config_value === true);
        }
      } catch {
        setTimerEnabled(true);
      }
    };
    fetchTimerConfig();
  }, []);

  // Fetch burst-table data for loan operations
  const fetchBurstTable = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`${API_URL}/loans/burst-table`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        const grouped = {
          SUBMITTED: data.filter((loan: any) => loan.application_stage === 'SUBMITTED'),
          LOGIN: data.filter((loan: any) => loan.application_stage === 'LOGIN'),
          IN_PROCESS: data.filter((loan: any) => loan.application_stage === 'IN_PROCESS')
        };
        setBurstTableData(grouped);
      }
    } catch (error) {
      console.error('Error fetching loan ops burst table:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBurstTable();
  }, []);

  // Mark lead as viewed and navigate to details
  const handleLeadClick = (loan: any) => {
    setViewedLeadIds(prev => {
      if (prev.includes(loan.id)) return prev;
      const updated = [...prev, loan.id];
      try {
        localStorage.setItem(`loan_ops_viewed_leads_${user?.id}`, JSON.stringify(updated));
      } catch (e) {
        console.error('Failed to save viewed lead state:', e);
      }
      return updated;
    });
    navigate(`/loans/${getLoanUrlId(loan)}`);
  };

  // Timer elapsed display
  const getTimeElapsed = (createdAt: string, stage: string) => {
    if (stage === 'IN_PROCESS' || !timerEnabled) return '';
    const created = new Date(createdAt);
    const diff = currentTime.getTime() - created.getTime();
    const twentyFourHours = 24 * 60 * 60 * 1000;
    const remaining = twentyFourHours - diff;

    if (remaining <= 0) return '00:00:00';

    const remainingHours = Math.floor(remaining / (1000 * 60 * 60));
    const remainingMinutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
    const remainingSeconds = Math.floor((remaining % (1000 * 60)) / 1000);

    return `${remainingHours.toString().padStart(2, '0')}:${remainingMinutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const getTimerColor = (createdAt: string, stage: string) => {
    if (stage === 'IN_PROCESS' || !timerEnabled) return 'text-muted-foreground';
    const created = new Date(createdAt);
    const diff = currentTime.getTime() - created.getTime();
    const totalHours = diff / (1000 * 60 * 60);
    const remaining = 24 - totalHours;

    if (remaining <= 0) return 'text-red-700 dark:text-red-500 font-bold animate-pulse';
    if (remaining <= 4) return 'text-red-600 dark:text-red-400 font-semibold';
    if (remaining <= 8) return 'text-orange-600 dark:text-orange-400 font-semibold';
    if (remaining <= 16) return 'text-amber-600 dark:text-amber-400';
    return 'text-emerald-600 dark:text-emerald-400';
  };

  // Filtered lists based on search & case type
  const filterList = (list: any[]) => {
    return list.filter((loan: any) => {
      const matchesSearch =
        !searchTerm ||
        (loan.loan_number || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (loan.applicant_name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (loan.vehicle_number || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (loan.case_type || '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchesCaseType =
        caseTypeFilter === 'all' ||
        (loan.case_type || '').toLowerCase().replace(/[\s-_]/g, '') === caseTypeFilter.toLowerCase().replace(/[\s-_]/g, '');

      return matchesSearch && matchesCaseType;
    });
  };

  // New Leads are converted leads in SUBMITTED stage that have not yet been clicked/viewed
  const newLeads = useMemo(() => {
    return burstTableData.SUBMITTED.filter((loan: any) => !viewedLeadIds.includes(loan.id));
  }, [burstTableData.SUBMITTED, viewedLeadIds]);

  const filteredNewLeads = useMemo(() => filterList(newLeads), [newLeads, searchTerm, caseTypeFilter]);
  const filteredSubmitted = useMemo(() => filterList(burstTableData.SUBMITTED), [burstTableData.SUBMITTED, searchTerm, caseTypeFilter]);
  const filteredLogin = useMemo(() => filterList(burstTableData.LOGIN), [burstTableData.LOGIN, searchTerm, caseTypeFilter]);
  const filteredInProcess = useMemo(() => filterList(burstTableData.IN_PROCESS), [burstTableData.IN_PROCESS, searchTerm, caseTypeFilter]);

  const formatCaseType = (ct?: string) => {
    if (!ct) return 'N/A';
    return ct.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const renderMobileCards = (
    list: any[],
    emptyText: string,
    stage: 'NEW' | 'SUBMITTED' | 'LOGIN' | 'IN_PROCESS',
  ) => {
    if (isLoading) {
      return <div className="py-10 px-4 text-center text-muted-foreground text-xs">Loading cases...</div>;
    }
    if (list.length === 0) {
      return <div className="py-10 px-4 text-center text-muted-foreground text-xs">{emptyText}</div>;
    }
    return (
      <div className="divide-y divide-border/40">
        {list.map((loan: any) => {
          const isUnviewed = !viewedLeadIds.includes(loan.id);
          const onTap = () =>
            stage === 'NEW' || stage === 'SUBMITTED'
              ? handleLeadClick(loan)
              : navigate(`/loans/${getLoanUrlId(loan)}`);
          return (
            <div
              key={loan.id}
              onClick={onTap}
              className="p-3.5 active:bg-muted/40 hover:bg-muted/20 transition-colors cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {stage === 'NEW' && (
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  )}
                  <span className="text-foreground font-mono text-xs font-bold">
                    {loan.loan_number || `LOAN-${loan.id}`}
                  </span>
                  {stage === 'SUBMITTED' && isUnviewed && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                      NEW
                    </span>
                  )}
                  {timerEnabled && stage !== 'IN_PROCESS' && (
                    <span
                      className={`ml-auto text-[11px] font-mono font-semibold ${getTimerColor(
                        loan.created_at,
                        stage === 'LOGIN' ? 'LOGIN' : 'SUBMITTED',
                      )}`}
                    >
                      {getTimeElapsed(loan.created_at, stage === 'LOGIN' ? 'LOGIN' : 'SUBMITTED')}
                    </span>
                  )}
                </div>
                <p className="text-foreground font-medium text-xs mt-1 truncate">
                  {loan.applicant_name || 'N/A'}
                </p>
                <p className="text-muted-foreground text-[11px] mt-0.5 truncate">
                  RC: {loan.vehicle_number || 'N/A'} • {formatCaseType(loan.case_type)}
                </p>
              </div>
              <ChevronRight size={16} className="text-muted-foreground/60 shrink-0" />
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5 pb-24 lg:pb-12">
      {/* Top Header */}
      <div className="flex items-start sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-500/10 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Layers size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold text-foreground tracking-tight truncate">
              Loan Operations Dashboard
            </h1>
            <p className="text-muted-foreground text-[11px] sm:text-sm mt-0.5 line-clamp-1 sm:line-clamp-none">
              Active pipeline tracking — Submitted, Login, and In-Process stages
            </p>
          </div>
        </div>

        <button
          onClick={fetchBurstTable}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 bg-background border border-border/80 hover:bg-muted text-foreground text-xs font-semibold rounded-xl shadow-sm transition-colors disabled:opacity-50 shrink-0"
          title="Refresh pipeline data"
        >
          <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>


      {/* Search and Filters Bar */}
      <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            type="search"
            aria-label="Search by loan number, applicant name, or RC number"
            placeholder="Search loan no., name, or RC"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-2.5 text-base text-foreground placeholder:text-sm placeholder:text-muted-foreground focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-800/60 sm:text-sm"
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={hasCaseTypeFilter
                ? `Filter by case type: ${caseTypes.find(({ value }) => value === caseTypeFilter)?.label}`
                : 'Filter by case type'}
              title="Filter by case type"
              className={`flex size-11 shrink-0 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                hasCaseTypeFilter
                  ? 'border-blue-500/50 bg-blue-50 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400'
                  : 'border-slate-200 bg-slate-50 text-muted-foreground hover:bg-muted dark:border-slate-700 dark:bg-slate-800/60'
              }`}
            >
              <Filter size={18} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-48 overflow-y-auto">
            <DropdownMenuLabel>Case Type</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={caseTypeFilter} onValueChange={setCaseTypeFilter}>
              {caseTypes.map(({ value, label }) => (
                <DropdownMenuRadioItem key={value} value={value} className="min-h-11">
                  {label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            {(searchTerm || hasCaseTypeFilter) && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="min-h-11" onSelect={() => {
                  setSearchTerm('');
                  setCaseTypeFilter('all');
                }}>
                  Reset filters
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Main Block: Loans by Stage */}
      <ScrollSection delay={0.1} className="w-full">
        <div className="bg-white dark:bg-gray-900/40 rounded-xl border border-border/50 shadow-sm overflow-hidden">
          {/* Card Header */}
          <div className="px-4 py-3 border-b border-border/50 bg-gray-50/30 dark:bg-gray-800/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileText size={16} className="text-primary" />
              <h3 className="font-bold text-sm text-foreground">Loans by Stage</h3>
            </div>
          </div>

          {/* Mobile Stage Selector Tabs */}
          <div className="md:hidden border-b border-border/50 bg-slate-50/70 dark:bg-slate-900/50 p-2">
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  {
                    key: 'NEW',
                    label: 'New',
                    count: filteredNewLeads.length,
                    activeCls: 'bg-emerald-600 text-white shadow-sm',
                  },
                  {
                    key: 'SUBMITTED',
                    label: 'Submitted',
                    count: filteredSubmitted.length,
                    activeCls: 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 shadow-sm',
                  },
                  {
                    key: 'LOGIN',
                    label: 'Login',
                    count: filteredLogin.length,
                    activeCls: 'bg-blue-600 text-white shadow-sm',
                  },
                  {
                    key: 'IN_PROCESS',
                    label: 'Process',
                    count: filteredInProcess.length,
                    activeCls: 'bg-amber-600 text-white shadow-sm',
                  },
                ] as const
              ).map((tab) => {
                const isActive = mobileStage === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setMobileStage(tab.key)}
                    className={`py-2 px-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all ${
                      isActive
                        ? tab.activeCls
                        : 'bg-white dark:bg-slate-800 text-muted-foreground border border-border/50'
                    }`}
                  >
                    <span className="truncate max-w-full">{tab.label}</span>
                    <span className={`text-[10px] font-extrabold ${isActive ? 'opacity-90' : 'text-foreground'}`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile Single-Stage List */}
          <div className="md:hidden">
            {mobileStage === 'NEW' && renderMobileCards(filteredNewLeads, 'No unread new leads', 'NEW')}
            {mobileStage === 'SUBMITTED' && renderMobileCards(filteredSubmitted, 'No submitted loans', 'SUBMITTED')}
            {mobileStage === 'LOGIN' && renderMobileCards(filteredLogin, 'No login cases', 'LOGIN')}
            {mobileStage === 'IN_PROCESS' && renderMobileCards(filteredInProcess, 'No in-process cases', 'IN_PROCESS')}
          </div>

          {/* Desktop/Tablet Burst Table Columns Grid — 4 Columns */}
          <div className="hidden md:block p-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2 md:gap-4">
              
              {/* 1. NEW LEADS Column (Only unviewed converted leads) */}
              <div>
                <div className="bg-emerald-100 dark:bg-emerald-900/30 px-4 h-12 flex items-center justify-between font-semibold text-xs text-emerald-800 dark:text-emerald-300 border-b">
                  <div className="flex items-center gap-1.5">
                    <Sparkles size={14} className="text-emerald-600 dark:text-emerald-400" />
                    <span>NEW LEADS ({newLeads.length})</span>
                  </div>
                  {filteredNewLeads.length !== newLeads.length && (
                    <span className="text-[10px] font-normal text-emerald-600 dark:text-emerald-400">({filteredNewLeads.length} filtered)</span>
                  )}
                </div>
                <div className="max-h-[520px] overflow-y-auto">
                  {isLoading ? (
                    <div className="py-8 px-4 text-center text-muted-foreground text-xs">Loading cases...</div>
                  ) : filteredNewLeads.length === 0 ? (
                    <div className="py-8 px-4 text-center text-muted-foreground text-xs">No unread new leads</div>
                  ) : (
                    filteredNewLeads.map((loan: any) => (
                      <div
                        key={loan.id}
                        onClick={() => handleLeadClick(loan)}
                        className="border-b border-border/30 hover:bg-muted/30 transition-colors cursor-pointer p-3 group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-foreground font-mono text-xs font-semibold group-hover:text-emerald-600 transition-colors">
                              {loan.loan_number || `LOAN-${loan.id}`}
                            </span>
                          </div>
                          {timerEnabled && (
                            <div className={`text-xs font-mono font-semibold ${getTimerColor(loan.created_at, 'SUBMITTED')}`}>
                              {getTimeElapsed(loan.created_at, 'SUBMITTED')}
                            </div>
                          )}
                        </div>
                        <div className="text-muted-foreground text-xs mt-1">
                          {loan.applicant_name || 'N/A'}
                        </div>
                        <div className="text-muted-foreground text-xs mt-0.5">
                          RC: {loan.vehicle_number || 'N/A'} • {loan.case_type || 'N/A'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 2. SUBMITTED Column (Always has all submitted files) */}
              <div>
                <div className="bg-gray-100 dark:bg-gray-800 px-4 h-12 flex items-center justify-between font-semibold text-xs text-gray-700 dark:text-gray-300 border-b">
                  <span>SUBMITTED ({burstTableData.SUBMITTED.length})</span>
                  {filteredSubmitted.length !== burstTableData.SUBMITTED.length && (
                    <span className="text-[10px] font-normal text-muted-foreground">({filteredSubmitted.length} filtered)</span>
                  )}
                </div>
                <div className="max-h-[520px] overflow-y-auto">
                  {isLoading ? (
                    <div className="py-8 px-4 text-center text-muted-foreground text-xs">Loading cases...</div>
                  ) : filteredSubmitted.length === 0 ? (
                    <div className="py-8 px-4 text-center text-muted-foreground text-xs">No submitted loans</div>
                  ) : (
                    filteredSubmitted.map((loan: any) => (
                      <div
                        key={loan.id}
                        onClick={() => handleLeadClick(loan)}
                        className="border-b border-border/30 hover:bg-muted/30 transition-colors cursor-pointer p-3 group"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <span className="text-foreground font-mono text-xs font-semibold group-hover:text-blue-600 transition-colors">
                              {loan.loan_number || `LOAN-${loan.id}`}
                            </span>
                            {!viewedLeadIds.includes(loan.id) && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                                NEW
                              </span>
                            )}
                          </div>
                          {timerEnabled && (
                            <div className={`text-xs font-mono font-semibold ${getTimerColor(loan.created_at, 'SUBMITTED')}`}>
                              {getTimeElapsed(loan.created_at, 'SUBMITTED')}
                            </div>
                          )}
                        </div>
                        <div className="text-muted-foreground text-xs mt-1">
                          {loan.applicant_name || 'N/A'}
                        </div>
                        <div className="text-muted-foreground text-xs mt-0.5">
                          RC: {loan.vehicle_number || 'N/A'} • {loan.case_type || 'N/A'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 3. LOGIN Column */}
              <div>
                <div className="bg-blue-100 dark:bg-blue-900/30 px-4 h-12 flex items-center justify-between font-semibold text-xs text-blue-700 dark:text-blue-300 border-b">
                  <span>LOGIN ({burstTableData.LOGIN.length})</span>
                  {filteredLogin.length !== burstTableData.LOGIN.length && (
                    <span className="text-[10px] font-normal text-blue-500 dark:text-blue-400">({filteredLogin.length} filtered)</span>
                  )}
                </div>
                <div className="max-h-[520px] overflow-y-auto">
                  {isLoading ? (
                    <div className="py-8 px-4 text-center text-muted-foreground text-xs">Loading cases...</div>
                  ) : filteredLogin.length === 0 ? (
                    <div className="py-8 px-4 text-center text-muted-foreground text-xs">No login cases</div>
                  ) : (
                    filteredLogin.map((loan: any) => (
                      <div
                        key={loan.id}
                        onClick={() => navigate(`/loans/${getLoanUrlId(loan)}`)}
                        className="border-b border-border/30 hover:bg-muted/30 transition-colors cursor-pointer p-3 group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-foreground font-mono text-xs font-semibold group-hover:text-blue-600 transition-colors">
                            {loan.loan_number || `LOAN-${loan.id}`}
                          </span>
                          {timerEnabled && (
                            <div className={`text-xs font-mono font-semibold ${getTimerColor(loan.created_at, 'LOGIN')}`}>
                              {getTimeElapsed(loan.created_at, 'LOGIN')}
                            </div>
                          )}
                        </div>
                        <div className="text-muted-foreground text-xs mt-1">
                          {loan.applicant_name || 'N/A'}
                        </div>
                        <div className="text-muted-foreground text-xs mt-0.5">
                          RC: {loan.vehicle_number || 'N/A'} • {loan.case_type || 'N/A'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 4. IN PROCESS Column */}
              <div>
                <div className="bg-yellow-100 dark:bg-yellow-900/30 px-4 h-12 flex items-center justify-between font-semibold text-xs text-yellow-700 dark:text-yellow-300 border-b">
                  <span>IN PROCESS ({burstTableData.IN_PROCESS.length})</span>
                  {filteredInProcess.length !== burstTableData.IN_PROCESS.length && (
                    <span className="text-[10px] font-normal text-yellow-600 dark:text-yellow-400">({filteredInProcess.length} filtered)</span>
                  )}
                </div>
                <div className="max-h-[520px] overflow-y-auto">
                  {isLoading ? (
                    <div className="py-8 px-4 text-center text-muted-foreground text-xs">Loading cases...</div>
                  ) : filteredInProcess.length === 0 ? (
                    <div className="py-8 px-4 text-center text-muted-foreground text-xs">No in-process cases</div>
                  ) : (
                    filteredInProcess.map((loan: any) => (
                      <div
                        key={loan.id}
                        onClick={() => navigate(`/loans/${getLoanUrlId(loan)}`)}
                        className="border-b border-border/30 hover:bg-muted/30 transition-colors cursor-pointer p-3 group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-foreground font-mono text-xs font-semibold group-hover:text-amber-600 transition-colors">
                            {loan.loan_number || `LOAN-${loan.id}`}
                          </span>
                        </div>
                        <div className="text-muted-foreground text-xs mt-1">
                          {loan.applicant_name || 'N/A'}
                        </div>
                        <div className="text-muted-foreground text-xs mt-0.5">
                          RC: {loan.vehicle_number || 'N/A'} • {loan.case_type || 'N/A'}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>
      </ScrollSection>
    </div>
  );
}
