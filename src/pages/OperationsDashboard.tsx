import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import {
  Clock,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  RotateCcw,
  Users2,
  X,
  ChevronDown,
  Filter,
  Eye,
  Loader2,
} from 'lucide-react';
import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import TeamHierarchyCascadingFilter, { TeamHierarchyFilterState } from '@/components/TeamHierarchyCascadingFilter';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { RtoFlagBadge, istDate, istDateTime } from '@/components/rto/rtoShared';

const PDD_BUCKETS = [
  { label: '1–30 days',  key: '1-30',  min: 1,  max: 30,  color: '#22c55e', light: '#dcfce7', text: '#15803d' },
  { label: '31–45 days', key: '31-45', min: 31, max: 45,  color: '#f59e0b', light: '#fef3c7', text: '#b45309' },
  { label: '46–60 days', key: '46-60', min: 46, max: 60,  color: '#f97316', light: '#ffedd5', text: '#c2410c' },
  { label: '61–90 days', key: '61-90', min: 61, max: 90,  color: '#ef4444', light: '#fee2e2', text: '#b91c1c' },
  { label: '90+ days',   key: '90+',   min: 91, max: Infinity, color: '#7c3aed', light: '#ede9fe', text: '#6d28d9' },
];

function getPddDays(loan: any): number | null {
  if (loan.application_stage !== 'DISBURSED') return null;
  const dateStr = loan.disbursement_date;
  if (!dateStr) return null;
  const isCompleted = String(loan.pdd_status || '').toLowerCase() === 'completed';
  const endTimestamp = isCompleted
    ? new Date(loan.pdd_completed_at || loan.updated_at || Date.now()).getTime()
    : Date.now();
  const days = Math.floor((endTimestamp - new Date(dateStr).getTime()) / 86400000);
  return days >= 0 ? days : 0;
}

// ─── Loan Hierarchy Matching Function (5 Tiers including TL) ───────────────────
function matchesLoanHierarchy(loan: any, filter: TeamHierarchyFilterState): boolean {
  // 1. Sales Manager filter
  if (filter.salesManager && filter.salesManager.length > 0) {
    const smName = (loan.sales_manager_name || (loan.created_by_role === 'sales_manager' ? loan.created_by_name : '')).trim().toLowerCase();
    const matchesSm = filter.salesManager.some(sm => sm.trim().toLowerCase() === smName);
    if (!matchesSm) return false;
  }

  // 2. Branch Manager filter
  if (filter.branchManager && filter.branchManager.length > 0) {
    const bmNames = [
      loan.branch_manager_name,
      loan.sourcing_manager_name,
      loan.created_by_role === 'branch_manager' ? loan.created_by_name : '',
      loan.branch_dsa_manager_name,
    ].filter(Boolean).map((s: string) => s.trim().toLowerCase());

    const matchesBm = filter.branchManager.some(bm => bmNames.includes(bm.trim().toLowerCase()));
    if (!matchesBm) return false;
  }

  // 3. DSA filter
  if (filter.dsa && filter.dsa.length > 0) {
    const dsaNames = [
      loan.created_by_role === 'dsa' ? loan.created_by_name : '',
      loan.broker_name,
      loan.branch_dsa_manager_name && String(loan.branch_dsa_manager_name).toLowerCase().includes('dsa') ? loan.branch_dsa_manager_name : '',
    ].filter(Boolean).map((s: string) => s.trim().toLowerCase());

    const matchesDsa = filter.dsa.some(d => dsaNames.includes(d.trim().toLowerCase()));
    if (!matchesDsa) return false;
  }

  // 4. Team Leader (TL) filter
  if (filter.teamLeader && filter.teamLeader.length > 0) {
    const tlNames = [
      loan.team_leader_name,
      loan.created_by_role === 'team_leader' ? loan.created_by_name : '',
    ].filter(Boolean).map((s: string) => s.trim().toLowerCase());

    const matchesTl = filter.teamLeader.some(tl => tlNames.includes(tl.trim().toLowerCase()));
    if (!matchesTl) return false;
  }

  // 5. Executive filter
  if (filter.executive && filter.executive.length > 0) {
    const execNames = [
      loan.executive_name,
      loan.sourcing_person_name,
      loan.assigned_to_name,
      loan.created_by_role === 'executive' ? loan.created_by_name : '',
    ].filter(Boolean).map((s: string) => s.trim().toLowerCase());

    const matchesExec = filter.executive.some(ex => execNames.includes(ex.trim().toLowerCase()));
    if (!matchesExec) return false;
  }

  return true;
}

// ─── 1. PDD Ageing Buckets Donut Chart ───────────────────────────────────────
function DonutChart({
  data,
  title,
  subtitle,
  activeBucket,
  onSelectBucket,
}: {
  data: { label: string; key: string; value: number; color: string; light: string; text: string }[];
  title: string;
  subtitle?: string;
  activeBucket: string;
  onSelectBucket: (bucketKey: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);

  if (total === 0) return (
    <div className="stat-card flex flex-col items-center justify-center py-16">
      <AlertTriangle size={32} className="text-muted-foreground/30 mb-3" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground mt-1">No disbursed loans found for selected team hierarchy</p>
    </div>
  );

  const cx = 130, cy = 130, r = 105, inner = 58;
  let cumAngle = -Math.PI / 2;
  const slices = data.filter(d => d.value > 0).map(d => {
    const angle = (d.value / total) * 2 * Math.PI;
    const x1 = cx + r * Math.cos(cumAngle), y1 = cy + r * Math.sin(cumAngle);
    cumAngle += angle;
    const x2 = cx + r * Math.cos(cumAngle), y2 = cy + r * Math.sin(cumAngle);
    return { ...d, path: `M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${angle > Math.PI ? 1 : 0},1 ${x2},${y2} Z` };
  });
  const hoveredItem = hovered ? data.find(d => d.label === hovered) : null;

  return (
    <div className="stat-card flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <div>
          <p className="text-base font-bold text-foreground">{title}</p>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {activeBucket !== 'all' && (
          <button
            onClick={() => onSelectBucket('all')}
            className="text-xs text-primary font-semibold hover:underline self-start"
          >
            Clear filter
          </button>
        )}
      </div>

      <div className="flex flex-col xl:flex-row items-center gap-6 py-2 my-auto">
        <svg width="240" height="240" viewBox="0 0 260 260" className="shrink-0">
          {slices.map((s, i) => (
            <path
              key={i}
              d={s.path}
              fill={s.color}
              stroke="white"
              strokeWidth="3"
              opacity={hovered && hovered !== s.label ? 0.4 : (activeBucket !== 'all' && activeBucket !== s.key ? 0.35 : 1)}
              style={{ cursor: 'pointer', transition: 'opacity 0.2s, transform 0.2s' }}
              onMouseEnter={() => setHovered(s.label)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onSelectBucket(activeBucket === s.key ? 'all' : s.key)}
            />
          ))}
          <circle cx={cx} cy={cy} r={inner} fill="white" />
          {hoveredItem ? (
            <>
              <text x={cx} y={cy - 10} textAnchor="middle" fontSize="22" fontWeight="bold" fill="#1e293b">{hoveredItem.value}</text>
              <text x={cx} y={cy + 10} textAnchor="middle" fontSize="12" fontWeight="600" fill="#64748b">{Math.round((hoveredItem.value / total) * 100)}%</text>
              <text x={cx} y={cy + 26} textAnchor="middle" fontSize="10" fill="#94a3b8">{hoveredItem.label}</text>
            </>
          ) : (
            <>
              <text x={cx} y={cy - 6} textAnchor="middle" fontSize="26" fontWeight="bold" fill="#1e293b">{total}</text>
              <text x={cx} y={cy + 14} textAnchor="middle" fontSize="11" fontWeight="500" fill="#64748b">Total Cases</text>
            </>
          )}
        </svg>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2 w-full">
          {data.map(d => {
            const isSelected = activeBucket === d.key;
            return (
              <div
                key={d.label}
                className={`flex items-center justify-between gap-3 p-2 rounded-xl border transition-all cursor-pointer ${
                  isSelected ? 'border-primary ring-2 ring-primary/20 bg-primary/5' : 'border-border/60 hover:border-accent/50'
                }`}
                style={{ backgroundColor: isSelected ? undefined : (hovered === d.label ? d.light : 'transparent') }}
                onMouseEnter={() => setHovered(d.label)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectBucket(isSelected ? 'all' : d.key)}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: d.color }} />
                  <span className="text-xs font-medium text-foreground">{d.label}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold text-foreground">{d.value}</span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full" style={{ backgroundColor: d.light, color: d.text }}>
                    {total > 0 ? Math.round((d.value / total) * 100) : 0}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── 2. PDD Management: Red Alert & Other Pie Chart ──────────────────────────
function AlertPieChart({
  redAlertCount,
  otherCount,
  observationCount = 0,
  regularCount = 0,
  title,
  subtitle,
  onOpenAlertList,
}: {
  redAlertCount: number;
  otherCount: number;
  observationCount?: number;
  regularCount?: number;
  title: string;
  subtitle?: string;
  onOpenAlertList: (flag: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'detailed' | 'binary'>('detailed');

  const detailedData = [
    { label: 'Red Alert', key: 'RED_ALERT', value: redAlertCount, color: '#ef4444', light: '#fef2f2', text: '#b91c1c' },
    { label: 'Observation', key: 'OBSERVATION', value: observationCount, color: '#f59e0b', light: '#fffbeb', text: '#b45309' },
    { label: 'Regular (On Track)', key: 'REGULAR', value: regularCount, color: '#10b981', light: '#ecfdf5', text: '#047857' },
    { label: 'Other / Clean', key: 'OTHER', value: Math.max(0, otherCount - (observationCount + regularCount)), color: '#6366f1', light: '#eef2ff', text: '#4338ca' },
  ].filter(d => d.value > 0);

  const binaryData = [
    { label: 'Red Alert', key: 'RED_ALERT', value: redAlertCount, color: '#ef4444', light: '#fef2f2', text: '#b91c1c' },
    { label: 'Other Cases', key: 'OTHER', value: otherCount, color: '#3b82f6', light: '#eff6ff', text: '#1d4ed8' },
  ].filter(d => d.value > 0);

  const data = viewMode === 'detailed' ? detailedData : binaryData;
  const total = data.reduce((s, d) => s + d.value, 0);

  if (total === 0) return (
    <div className="stat-card flex flex-col items-center justify-center py-16">
      <CheckCircle size={32} className="text-emerald-500 mb-3" />
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground mt-1">No alerts found in system</p>
    </div>
  );

  const cx = 130, cy = 130, r = 105, inner = 58;
  let cumAngle = -Math.PI / 2;
  const slices = data.map(d => {
    const angle = (d.value / total) * 2 * Math.PI;
    const x1 = cx + r * Math.cos(cumAngle), y1 = cy + r * Math.sin(cumAngle);
    cumAngle += angle;
    const x2 = cx + r * Math.cos(cumAngle), y2 = cy + r * Math.sin(cumAngle);
    return { ...d, path: `M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${angle > Math.PI ? 1 : 0},1 ${x2},${y2} Z` };
  });
  const hoveredItem = hovered ? data.find(d => d.label === hovered) : null;

  return (
    <div className="stat-card flex flex-col h-full border-red-100/60">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <div>
          <p className="text-base font-bold text-foreground flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
            {title}
          </p>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>

        <div className="inline-flex items-center rounded-lg border border-border p-0.5 bg-muted/40 text-xs self-start">
          <button
            type="button"
            onClick={() => setViewMode('detailed')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
              viewMode === 'detailed' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Breakdown
          </button>
          <button
            type="button"
            onClick={() => setViewMode('binary')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
              viewMode === 'binary' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Red Alert vs Other
          </button>
        </div>
      </div>

      <div className="flex flex-col xl:flex-row items-center gap-6 py-2 my-auto">
        <svg width="240" height="240" viewBox="0 0 260 260" className="shrink-0">
          {slices.map((s, i) => (
            <path
              key={i}
              d={s.path}
              fill={s.color}
              stroke="white"
              strokeWidth="3"
              opacity={hovered && hovered !== s.label ? 0.45 : 1}
              style={{ cursor: 'pointer', transition: 'opacity 0.2s, transform 0.2s' }}
              onMouseEnter={() => setHovered(s.label)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onOpenAlertList(s.key)}
            />
          ))}
          <circle cx={cx} cy={cy} r={inner} fill="white" />
          {hoveredItem ? (
            <>
              <text x={cx} y={cy - 10} textAnchor="middle" fontSize="22" fontWeight="bold" fill="#1e293b">{hoveredItem.value}</text>
              <text x={cx} y={cy + 10} textAnchor="middle" fontSize="12" fontWeight="600" fill="#64748b">{Math.round((hoveredItem.value / total) * 100)}%</text>
              <text x={cx} y={cy + 26} textAnchor="middle" fontSize="10" fill="#94a3b8">{hoveredItem.label}</text>
            </>
          ) : (
            <>
              <text x={cx} y={cy - 6} textAnchor="middle" fontSize="26" fontWeight="bold" fill="#1e293b">{redAlertCount}</text>
              <text x={cx} y={cy + 14} textAnchor="middle" fontSize="11" fontWeight="600" fill="#ef4444">Red Alerts</text>
            </>
          )}
        </svg>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2 w-full">
          {data.map(d => (
            <div
              key={d.label}
              className="flex items-center justify-between gap-3 p-2 rounded-xl border border-border/60 hover:border-accent/50 transition-all cursor-pointer"
              style={{ backgroundColor: hovered === d.label ? d.light : 'transparent' }}
              onMouseEnter={() => setHovered(d.label)}
              onMouseLeave={() => setHovered(null)}
              onClick={() => onOpenAlertList(d.key)}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-3 h-3 rounded-full shrink-0 shadow-sm" style={{ backgroundColor: d.color }} />
                <span className="text-xs font-medium text-foreground">{d.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-bold text-foreground">{d.value}</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full" style={{ backgroundColor: d.light, color: d.text }}>
                  {total > 0 ? Math.round((d.value / total) * 100) : 0}%
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
export default function OperationsDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Collapsible Filter section state (hidden by default, unhides when clicked)
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // Selected Alert Modal state (for clicking Red Alert, Observation, Regular)
  const [selectedAlertFlag, setSelectedAlertFlag] = useState<string | null>(null);

  // Team Hierarchy Filter State: Sales Manager -> Branch Manager -> DSA -> Team Leader -> Executive
  const [hierarchyFilter, setHierarchyFilter] = useState<TeamHierarchyFilterState>({
    salesManager: [],
    branchManager: [],
    teamLeader: [],
    dsa: [],
    executive: [],
  });

  const [selectedBucket, setSelectedBucket] = useState('all');

  const { data: rawLoans, isLoading } = useQuery({
    queryKey: ['ops-loans-dashboard'],
    queryFn: () => api.get('/loans?view=ops&application_stage=DISBURSED'),
    enabled: !!user,
    staleTime: 0,
    refetchOnMount: true,
  });

  // Query RTO summary for Red Alert & Other Pie Chart
  const { data: rtoSummary } = useQuery({
    queryKey: ['rto-summary-dashboard'],
    queryFn: async () => (await api.get('/rto/summary')).data as { counts: Record<string, number> },
    refetchInterval: 60_000,
    enabled: !!user,
  });

  // Query flagged loans when modal is opened for a specific flag (e.g. RED_ALERT)
  const { data: flagLoanList, isLoading: isFlagListLoading } = useQuery({
    queryKey: ['rto-summary-flag-loans', selectedAlertFlag],
    queryFn: async () => (await api.get(`/rto/summary?flag=${selectedAlertFlag}`)).data.loans as any[],
    enabled: !!selectedAlertFlag && selectedAlertFlag !== 'OTHER',
  });

  const loans: any[] = Array.isArray(rawLoans) ? rawLoans : [];

  const disbursedLoans = useMemo(() =>
    loans.filter((l: any) => l.application_stage === 'DISBURSED'), [loans]);

  // Filtered loans based on Team Hierarchy Cascading Filter
  const hierarchyFilteredLoans = useMemo(() => {
    return disbursedLoans.filter((l: any) => matchesLoanHierarchy(l, hierarchyFilter));
  }, [disbursedLoans, hierarchyFilter]);

  const loansWithPdd = useMemo(() =>
    hierarchyFilteredLoans.filter((l: any) => getPddDays(l) !== null), [hierarchyFilteredLoans]);

  const totalDisbursed = hierarchyFilteredLoans.length;
  const pddTracked = loansWithPdd.length;
  const pendingOver60 = loansWithPdd.filter((l: any) => getPddDays(l)! > 60).length;

  const redAlertCount = rtoSummary?.counts?.RED_ALERT || 0;
  const observationCount = rtoSummary?.counts?.OBSERVATION || 0;
  const regularCount = rtoSummary?.counts?.REGULAR || 0;
  const otherAlertCount = Math.max(0, totalDisbursed - redAlertCount);

  const pddBucketData = useMemo(() =>
    PDD_BUCKETS.map(b => ({
      ...b,
      value: loansWithPdd.filter((l: any) => {
        const d = getPddDays(l)!;
        return d >= b.min && d <= b.max;
      }).length,
    })), [loansWithPdd]);

  const activeFilterCount =
    (hierarchyFilter.salesManager?.length || 0) +
    (hierarchyFilter.branchManager?.length || 0) +
    (hierarchyFilter.teamLeader?.length || 0) +
    (hierarchyFilter.dsa?.length || 0) +
    (hierarchyFilter.executive?.length || 0);

  const resetFilters = () => {
    setHierarchyFilter({
      salesManager: [],
      branchManager: [],
      teamLeader: [],
      dsa: [],
      executive: [],
    });
    setSelectedBucket('all');
  };

  const removeFilterItem = (tier: keyof TeamHierarchyFilterState, item: string) => {
    setHierarchyFilter(prev => ({
      ...prev,
      [tier]: (prev[tier] || []).filter(v => v !== item),
    }));
  };

  const openLeadDetail = (id: number | string) => {
    if (id) {
      navigate(`/loans/${id}`);
    }
  };

  if (isLoading) return (
    <div className="flex items-center justify-center py-20">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent" />
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Page Header with Filter Toggle Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Operations Dashboard</h1>
          <p className="text-muted-foreground text-sm mt-1">PDD tracking, alert breakdown & portfolio overview</p>
        </div>

        {/* Collapsible Filter Toggle Button */}
        <div className="flex items-center gap-2">
          {activeFilterCount > 0 && (
            <button
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground rounded-xl border border-border bg-card hover:bg-muted transition-colors shadow-sm"
            >
              <RotateCcw size={13} /> Reset
            </button>
          )}

          <button
            onClick={() => setIsFilterOpen(prev => !prev)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm border ${
              isFilterOpen || activeFilterCount > 0
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-foreground border-border hover:bg-muted'
            }`}
          >
            <Filter size={14} />
            <span>{isFilterOpen ? 'Hide Filters' : 'Filters'}</span>
            {activeFilterCount > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                isFilterOpen ? 'bg-primary-foreground text-primary' : 'bg-primary text-primary-foreground'
              }`}>
                {activeFilterCount}
              </span>
            )}
            <ChevronDown size={14} className={`transition-transform duration-200 ${isFilterOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>

      {/* Team Hierarchy Cascading Filter Section (Collapsed / Hidden by Default, Unhides on Click) */}
      {isFilterOpen && (
        <div className="bg-card border border-border rounded-2xl p-4 shadow-sm space-y-3 transition-all animate-in fade-in duration-200">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-accent/10 text-accent">
                <Users2 size={16} />
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-foreground">Team Hierarchy Filter</span>
                <p className="text-[11px] text-muted-foreground">Cascades: Sales Manager → Branch Manager / DSA → Team Leader (TL) → Executive</p>
              </div>
            </div>
            {activeFilterCount > 0 && (
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted transition-colors"
              >
                <RotateCcw size={12} /> Clear All
              </button>
            )}
          </div>

          {/* Cascading Filter Bar with all 5 Tiers: SM, BM, DSA, TL, Executive */}
          <TeamHierarchyCascadingFilter
            value={hierarchyFilter}
            onChange={newFilter => setHierarchyFilter(newFilter)}
            loans={disbursedLoans}
          />
        </div>
      )}

      {/* Active Filter Chips */}
      {activeFilterCount > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap px-3 py-2 bg-muted/30 border border-border/60 rounded-xl">
          <span className="text-[11px] text-muted-foreground font-semibold mr-1">Active Team Filters:</span>
          {hierarchyFilter.salesManager.map(sm => (
            <span key={sm} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
              SM: {sm}
              <button type="button" onClick={() => removeFilterItem('salesManager', sm)} className="hover:opacity-75"><X size={11} /></button>
            </span>
          ))}
          {hierarchyFilter.branchManager.map(bm => (
            <span key={bm} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
              BM: {bm}
              <button type="button" onClick={() => removeFilterItem('branchManager', bm)} className="hover:opacity-75"><X size={11} /></button>
            </span>
          ))}
          {hierarchyFilter.dsa.map(d => (
            <span key={d} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
              DSA: {d}
              <button type="button" onClick={() => removeFilterItem('dsa', d)} className="hover:opacity-75"><X size={11} /></button>
            </span>
          ))}
          {hierarchyFilter.teamLeader.map(tl => (
            <span key={tl} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-cyan-50 text-cyan-700 border border-cyan-200">
              TL: {tl}
              <button type="button" onClick={() => removeFilterItem('teamLeader', tl)} className="hover:opacity-75"><X size={11} /></button>
            </span>
          ))}
          {hierarchyFilter.executive.map(ex => (
            <span key={ex} className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
              Exec: {ex}
              <button type="button" onClick={() => removeFilterItem('executive', ex)} className="hover:opacity-75"><X size={11} /></button>
            </span>
          ))}
        </div>
      )}

      {/* 2 Pie/Donut Charts Grid: PDD Ageing Buckets & PDD Management Red Alert / Other */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chart 1: PDD Ageing Buckets Donut Chart */}
        <DonutChart
          data={pddBucketData}
          title={activeFilterCount > 0 ? "PDD Distribution — Filtered Team Loans" : "PDD Distribution — All Disbursed Loans"}
          subtitle={`${pddTracked} cases tracked across ${PDD_BUCKETS.length} time buckets`}
          activeBucket={selectedBucket}
          onSelectBucket={bucketKey => setSelectedBucket(bucketKey)}
        />

        {/* Chart 2: PDD Management: Red Alert & Other Pie Chart */}
        <AlertPieChart
          redAlertCount={redAlertCount}
          otherCount={otherAlertCount}
          observationCount={observationCount}
          regularCount={regularCount}
          title="PDD Management: Red Alert & Other"
          subtitle="Critical alert breakdown across portfolio"
          onOpenAlertList={flag => setSelectedAlertFlag(flag)}
        />
      </div>

      {/* Red Alert / Flagged Cases Dialog Modal */}
      <Dialog open={!!selectedAlertFlag} onOpenChange={open => !open && setSelectedAlertFlag(null)}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              {selectedAlertFlag && <RtoFlagBadge flag={selectedAlertFlag as any} />}
              <span>
                {selectedAlertFlag === 'RED_ALERT' ? 'Red Alert Cases — Immediate Attention Required' : `${selectedAlertFlag} Cases`}
              </span>
              <span className="text-xs font-normal text-muted-foreground ml-2">
                ({(flagLoanList || []).length} case{(flagLoanList || []).length === 1 ? '' : 's'})
              </span>
            </DialogTitle>
          </DialogHeader>

          {isFlagListLoading ? (
            <div className="py-16 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
              <Loader2 size={20} className="animate-spin text-primary" />
              <span>Loading alert cases…</span>
            </div>
          ) : (
            <div className="overflow-auto border border-border rounded-xl">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/90 backdrop-blur border-b border-border text-muted-foreground font-semibold">
                  <tr>
                    <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Customer / Lead</th>
                    <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Vehicle Number</th>
                    <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Lender (Case Type)</th>
                    <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Disbursed Date</th>
                    <th className="px-3.5 py-2.5 text-left whitespace-nowrap min-w-[200px]">Alert Reason</th>
                    <th className="px-3.5 py-2.5 text-left whitespace-nowrap">Last Checked</th>
                    <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {(flagLoanList || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-muted-foreground">
                        No cases found with {selectedAlertFlag} status.
                      </td>
                    </tr>
                  ) : (
                    (flagLoanList || []).map((l: any) => (
                      <tr key={l.loan_id} className="hover:bg-muted/20 transition-colors">
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <p className="font-semibold text-foreground">{l.applicant_name || '—'}</p>
                          <p className="text-[10px] text-muted-foreground font-mono">{l.loan_number}</p>
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap font-mono font-medium text-accent uppercase">
                          {l.vehicle_number}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          {l.lender || '—'}
                          {l.case_type && <span className="text-muted-foreground ml-1">({l.case_type})</span>}
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap text-muted-foreground">
                          {istDate(l.disbursement_date)}
                        </td>
                        <td className="px-3.5 py-2.5 min-w-[200px]">
                          <span className="font-medium text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded text-[11px]">
                            {l.flag_reason || 'Critical discrepancy detected'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 whitespace-nowrap text-[11px] text-muted-foreground">
                          {istDateTime(l.last_checked_at)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedAlertFlag(null);
                              openLeadDetail(l.loan_id);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                          >
                            <Eye size={13} /> View
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
