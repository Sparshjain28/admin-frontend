import { useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Building2,
  MapPin,
  Users,
  Phone,
  UserPlus,
  Loader2,
  Search,
  X,
  TrendingUp,
  ShieldCheck,
  Wallet,
  Settings2,
  Edit3,
  CheckSquare,
  Square,
  Layers,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { RoleAssignModal } from '@/components/RoleAssignModal';

interface StaffMember {
  id: number;
  full_name: string;
  phone: string;
  role: string;
}

interface StaffListResponse {
  loanOperations: StaffMember[];
  accountants: StaffMember[];
  operations: StaffMember[];
}

function getInitials(name?: string) {
  if (!name) return 'BM';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export default function BranchManagers() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [showAddUser, setShowAddUser] = useState(false);

  // Single assign modal
  const [selectedMgr, setSelectedMgr] = useState<any>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formLoanOpsId, setFormLoanOpsId] = useState<string>('');
  const [formAccountantId, setFormAccountantId] = useState<string>('');
  const [formOperationsId, setFormOperationsId] = useState<string>('');

  // Bulk assign
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkUpdateLoanOps, setBulkUpdateLoanOps] = useState(true);
  const [bulkUpdateAccountant, setBulkUpdateAccountant] = useState(true);
  const [bulkUpdateOperations, setBulkUpdateOperations] = useState(true);
  const [bulkLoanOpsId, setBulkLoanOpsId] = useState<string>('');
  const [bulkAccountantId, setBulkAccountantId] = useState<string>('');
  const [bulkOperationsId, setBulkOperationsId] = useState<string>('');

  const { data, isLoading, isError } = useQuery({
    queryKey: ['branch-managers', id],
    enabled: !!id,
    queryFn: () => api.get(`/branches/${id}/managers`),
  });

  const { data: staff } = useQuery<StaffListResponse>({
    queryKey: ['assignable-staff'],
    queryFn: () => api.get('/brokers/assignable-staff'),
  });

  const branch = data?.branch;
  const managers: any[] = data?.managers || [];

  const assignMutation = useMutation({
    mutationFn: ({ mgrId, payload }: { mgrId: number; payload: any }) =>
      api.put(`/brokers/dsa/${mgrId}/assign-team`, payload),
    onSuccess: () => {
      toast.success('Branch Manager team mapping updated!');
      queryClient.invalidateQueries({ queryKey: ['branch-managers', id] });
      setIsModalOpen(false);
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to update mapping'),
  });

  const bulkAssignMutation = useMutation({
    mutationFn: (payload: any) => api.post('/brokers/bulk-assign-team', payload),
    onSuccess: (res: any) => {
      toast.success(res?.message || 'Bulk team mapping applied!');
      queryClient.invalidateQueries({ queryKey: ['branch-managers', id] });
      setIsBulkModalOpen(false);
      setSelectedIds(new Set());
    },
    onError: (err: any) => toast.error(err?.message || 'Failed to bulk assign'),
  });

  const openAssignModal = (mgr: any) => {
    setSelectedMgr(mgr);
    setFormLoanOpsId(mgr.assigned_loan_ops_id ? String(mgr.assigned_loan_ops_id) : '');
    setFormAccountantId(mgr.assigned_accountant_id ? String(mgr.assigned_accountant_id) : '');
    setFormOperationsId(mgr.assigned_operations_id ? String(mgr.assigned_operations_id) : '');
    setIsModalOpen(true);
  };

  const handleSaveAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMgr) return;
    assignMutation.mutate({
      mgrId: selectedMgr.id,
      payload: {
        assigned_loan_ops_id: formLoanOpsId ? Number(formLoanOpsId) : null,
        assigned_accountant_id: formAccountantId ? Number(formAccountantId) : null,
        assigned_operations_id: formOperationsId ? Number(formOperationsId) : null,
      },
    });
  };

  const handleSaveBulkAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkUpdateLoanOps && !bulkUpdateAccountant && !bulkUpdateOperations) {
      toast.error('Please select at least one role to update');
      return;
    }
    bulkAssignMutation.mutate({
      dsaIds: Array.from(selectedIds),
      update_loan_ops: bulkUpdateLoanOps,
      assigned_loan_ops_id: bulkLoanOpsId ? Number(bulkLoanOpsId) : null,
      update_accountant: bulkUpdateAccountant,
      assigned_accountant_id: bulkAccountantId ? Number(bulkAccountantId) : null,
      update_operations: bulkUpdateOperations,
      assigned_operations_id: bulkOperationsId ? Number(bulkOperationsId) : null,
    });
  };

  const filteredManagers = useMemo(() => {
    return managers.filter((mgr) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        mgr.full_name?.toLowerCase().includes(q) ||
        mgr.phone?.toLowerCase().includes(q) ||
        mgr.user_id?.toLowerCase().includes(q) ||
        mgr.loan_ops_name?.toLowerCase().includes(q) ||
        mgr.accountant_name?.toLowerCase().includes(q) ||
        mgr.operations_name?.toLowerCase().includes(q);
      if (!matchesSearch) return false;
      const isFullyAssigned = !!(
        mgr.assigned_loan_ops_id &&
        mgr.assigned_accountant_id &&
        mgr.assigned_operations_id
      );
      if (filterStatus === 'assigned') return isFullyAssigned;
      if (filterStatus === 'unassigned') return !isFullyAssigned;
      return true;
    });
  }, [managers, search, filterStatus]);

  const allFilteredSelected =
    filteredManagers.length > 0 && filteredManagers.every((m) => selectedIds.has(m.id));

  const toggleSelectAll = () => {
    const next = new Set(selectedIds);
    if (allFilteredSelected) {
      filteredManagers.forEach((m) => next.delete(m.id));
    } else {
      filteredManagers.forEach((m) => next.add(m.id));
    }
    setSelectedIds(next);
  };

  const toggleSelectMgr = (mgrId: number) => {
    const next = new Set(selectedIds);
    next.has(mgrId) ? next.delete(mgrId) : next.add(mgrId);
    setSelectedIds(next);
  };

  const assignedBadge =
    'inline-flex items-center gap-1.5 bg-muted text-foreground px-2.5 py-1.5 rounded-lg border border-border text-[12px] max-w-[190px]';
  const unassignedBtn =
    'inline-flex items-center gap-1 text-[12px] text-muted-foreground bg-transparent hover:bg-muted px-2.5 py-1.5 rounded-lg border border-dashed border-border font-medium transition-colors';

  return (
    <div className="space-y-5 pb-36 lg:pb-20">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            onClick={() => navigate('/branches')}
            className="mt-0.5 p-2 rounded-xl border border-border bg-card hover:bg-muted text-foreground transition-colors"
            title="Back to Branches"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="p-2 rounded-lg bg-accent/10 text-accent shrink-0">
                <Building2 size={18} />
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-foreground">
                {branch?.name || 'Branch Managers'}
              </h1>
              {branch?.code && (
                <span className="font-mono text-xs font-semibold px-2.5 py-1 rounded bg-muted text-foreground">
                  {branch.code}
                </span>
              )}
              {branch && (
                <span
                  className={`inline-flex items-center text-xs font-medium px-2.5 py-0.5 rounded-full ${
                    branch.is_active
                      ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                      : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400'
                  }`}
                >
                  {branch.is_active ? 'Active' : 'Inactive'}
                </span>
              )}
            </div>
            {branch && (
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 flex items-center gap-1.5">
                <MapPin size={14} className="shrink-0" />
                <span>
                  {[branch.address, branch.city, branch.state].filter(Boolean).join(', ')}
                  {branch.pincode ? ` - ${branch.pincode}` : ''}
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {selectedIds.size > 0 && (
            <button
              onClick={() => setIsBulkModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-foreground text-background font-semibold rounded-xl text-sm hover:opacity-85 transition-opacity animate-in fade-in"
            >
              <Layers size={15} />
              Bulk Assign ({selectedIds.size})
            </button>
          )}
          {branch && (
            <button
              onClick={() => setShowAddUser(true)}
              className="flex items-center justify-center gap-2 bg-accent text-accent-foreground font-semibold py-2 px-4 rounded-xl hover:opacity-90 transition-opacity text-sm"
            >
              <UserPlus size={16} /> Add User
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Bar (BrokerManagement style) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search manager, phone, mapped staff..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-9 py-2 rounded-xl border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-foreground/10"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex items-center bg-muted/50 p-1 rounded-xl border border-border">
            {(
              [
                { key: 'all', label: `All (${managers.length})` },
                {
                  key: 'assigned',
                  label: `Mapped (${managers.filter((m) => m.assigned_loan_ops_id && m.assigned_accountant_id && m.assigned_operations_id).length})`,
                },
                {
                  key: 'unassigned',
                  label: `Unmapped (${managers.filter((m) => !(m.assigned_loan_ops_id && m.assigned_accountant_id && m.assigned_operations_id)).length})`,
                },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setFilterStatus(key)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  filterStatus === key
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Managers Table (Exact BrokerManagement UI) */}
      <div className="bg-card rounded-xl border border-border shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="py-16 flex items-center justify-center gap-2 text-muted-foreground text-sm">
            <Loader2 size={18} className="animate-spin" /> Loading branch managers...
          </div>
        ) : isError ? (
          <div className="py-16 text-center text-destructive text-sm">
            Failed to load branch managers.
          </div>
        ) : filteredManagers.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm">
            {search || filterStatus !== 'all'
              ? 'No branch managers match your filter.'
              : 'No branch managers assigned to this branch yet.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                  <th className="py-3 px-4 w-10 text-center">
                    <button
                      onClick={toggleSelectAll}
                      className="p-1 hover:text-foreground transition-colors"
                      title={allFilteredSelected ? 'Deselect all' : 'Select all'}
                    >
                      {allFilteredSelected ? (
                        <CheckSquare size={16} className="text-foreground" />
                      ) : (
                        <Square size={16} />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-4">Branch Manager</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-3 text-center">Team</th>
                  <th className="py-3 px-3 text-center">Files</th>
                  <th className="py-3 px-4">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck size={12} /> Loan Operations
                    </span>
                  </th>
                  <th className="py-3 px-4">
                    <span className="inline-flex items-center gap-1.5">
                      <Wallet size={12} /> Accountant Ops
                    </span>
                  </th>
                  <th className="py-3 px-4">
                    <span className="inline-flex items-center gap-1.5">
                      <Settings2 size={12} /> RTO Ops
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredManagers.map((mgr: any) => {
                  const isSelected = selectedIds.has(mgr.id);
                  return (
                    <tr
                      key={mgr.id}
                      className={`hover:bg-muted/20 transition-colors ${
                        isSelected ? 'bg-muted/30' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3.5 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => toggleSelectMgr(mgr.id)}
                          className="p-1 hover:text-foreground transition-colors text-muted-foreground"
                        >
                          {isSelected ? (
                            <CheckSquare size={16} className="text-foreground" />
                          ) : (
                            <Square size={16} />
                          )}
                        </button>
                      </td>

                      {/* Branch Manager Info (Clickable -> Performance Page) */}
                      <td
                        className="py-3.5 px-4 cursor-pointer group"
                        onClick={() => navigate(`/brokers/${mgr.id}/performance`)}
                        title="Click to view branch manager performance analytics"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-xl bg-muted text-foreground font-bold flex items-center justify-center text-[11px] shrink-0 border border-border group-hover:border-primary/50 group-hover:bg-primary/10 transition-colors">
                            {getInitials(mgr.full_name)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-foreground text-[13px] truncate group-hover:text-primary transition-colors">
                                {mgr.full_name || '(No name)'}
                              </p>
                              <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-primary flex items-center gap-0.5 font-bold">
                                <TrendingUp size={11} />
                              </span>
                            </div>
                            <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                              View Stats <span className="group-hover:translate-x-0.5 transition-transform">→</span>
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Contact */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="flex items-center gap-1.5 text-[12px] text-foreground font-medium">
                          <Phone size={11} className="text-muted-foreground shrink-0" />
                          {mgr.phone || '—'}
                        </span>
                      </td>

                      {/* Team Size */}
                      <td
                        className="py-3.5 px-3 text-center whitespace-nowrap cursor-pointer group"
                        onClick={() => navigate(`/brokers/${mgr.id}/performance`)}
                        title="Click to view team hierarchy"
                      >
                        <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-foreground group-hover:text-primary transition-colors">
                          <Users size={12} className="text-muted-foreground" />
                          {mgr.team_count ?? 0}
                        </span>
                      </td>

                      {/* Files (Clickable -> Performance Page) */}
                      <td
                        className="py-3.5 px-3 text-center cursor-pointer group"
                        onClick={() => navigate(`/brokers/${mgr.id}/performance`)}
                        title="Click to view performance"
                      >
                        <span className="inline-flex flex-col items-center group-hover:scale-105 transition-transform">
                          <span className="font-bold text-foreground text-[13px] group-hover:text-primary">
                            {mgr.total_cases ?? 0}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            ({mgr.disbursed_cases ?? 0} done)
                          </span>
                        </span>
                      </td>

                      {/* Loan Operations */}
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        {mgr.assigned_loan_ops_id ? (
                          <div className={assignedBadge}>
                            <span className="w-1.5 h-1.5 rounded-full bg-foreground/50 shrink-0" />
                            <p className="font-semibold truncate min-w-0">{mgr.loan_ops_name}</p>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openAssignModal(mgr);
                              }}
                              className="ml-auto p-0.5 hover:text-foreground text-muted-foreground transition-colors shrink-0"
                              title="Change"
                            >
                              <Edit3 size={11} />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openAssignModal(mgr);
                            }}
                            className={unassignedBtn}
                          >
                            <UserPlus size={11} /> Assign Loan Ops
                          </button>
                        )}
                      </td>

                      {/* Accountant */}
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        {mgr.assigned_accountant_id ? (
                          <div className={assignedBadge}>
                            <span className="w-1.5 h-1.5 rounded-full bg-foreground/50 shrink-0" />
                            <p className="font-semibold truncate min-w-0">{mgr.accountant_name}</p>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openAssignModal(mgr);
                              }}
                              className="ml-auto p-0.5 hover:text-foreground text-muted-foreground transition-colors shrink-0"
                              title="Change"
                            >
                              <Edit3 size={11} />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openAssignModal(mgr);
                            }}
                            className={unassignedBtn}
                          >
                            <UserPlus size={11} /> Assign Accountant Ops
                          </button>
                        )}
                      </td>

                      {/* Operations */}
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        {mgr.assigned_operations_id ? (
                          <div className={assignedBadge}>
                            <span className="w-1.5 h-1.5 rounded-full bg-foreground/50 shrink-0" />
                            <p className="font-semibold truncate min-w-0">{mgr.operations_name}</p>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openAssignModal(mgr);
                              }}
                              className="ml-auto p-0.5 hover:text-foreground text-muted-foreground transition-colors shrink-0"
                              title="Change"
                            >
                              <Edit3 size={11} />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openAssignModal(mgr);
                            }}
                            className={unassignedBtn}
                          >
                            <UserPlus size={11} /> Assign RTO Ops
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Floating Bulk Bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 bg-foreground text-background px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl shadow-2xl flex items-center justify-between sm:justify-start gap-2.5 sm:gap-4 max-w-[calc(100vw-1.5rem)] w-auto whitespace-nowrap animate-in slide-in-from-bottom-4">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="w-2 h-2 rounded-full bg-background/60 animate-pulse" />
            <span className="text-xs sm:text-sm font-bold">
              {selectedIds.size} {selectedIds.size === 1 ? 'Manager' : 'Managers'} Selected
            </span>
          </div>
          <div className="h-4 w-px bg-background/20 shrink-0" />
          <button
            onClick={() => setIsBulkModalOpen(true)}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 bg-background text-foreground text-xs font-bold rounded-xl hover:opacity-85 transition-opacity shrink-0 cursor-pointer shadow-sm"
          >
            <Layers size={13} /> Bulk Assign Team
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="text-xs opacity-60 hover:opacity-100 underline transition-opacity shrink-0 cursor-pointer px-1"
          >
            Clear
          </button>
        </div>
      )}

      {/* Single Assign Modal */}
      {isModalOpen && selectedMgr && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/20">
              <div>
                <h2 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                  <Settings2 size={17} className="text-muted-foreground" />
                  Map Team — {selectedMgr.full_name}
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Manager ID: #{selectedMgr.user_id || selectedMgr.id} &bull; Phone:{' '}
                  {selectedMgr.phone || 'N/A'}
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSaveAssignment} className="p-5 space-y-4">
              {[
                {
                  icon: ShieldCheck,
                  label: 'Loan Operations Officer',
                  hint: 'Responsible for reviewing and advancing loan application stages.',
                  value: formLoanOpsId,
                  onChange: setFormLoanOpsId,
                  options: staff?.loanOperations || [],
                  placeholder: '— No Loan Operations Assigned —',
                },
                {
                  icon: Wallet,
                  label: 'Assigned Accountant Ops',
                  hint: 'Handles disbursement ledger, billing, and payout calculations.',
                  value: formAccountantId,
                  onChange: setFormAccountantId,
                  options: staff?.accountants || [],
                  placeholder: '— No Accountant Ops Assigned —',
                },
                {
                  icon: Settings2,
                  label: 'RTO Ops Team Member',
                  hint: 'Oversees PDD collection, verification calls, and general operations.',
                  value: formOperationsId,
                  onChange: setFormOperationsId,
                  options: staff?.operations || [],
                  placeholder: '— No RTO Ops Assigned —',
                },
              ].map(({ icon: Icon, label, hint, value, onChange, options, placeholder }) => (
                <div key={label}>
                  <label className="block text-[12px] font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                    <Icon size={13} className="text-muted-foreground" />
                    {label}
                  </label>
                  <select
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-foreground/10 focus:border-foreground/30 transition-all"
                  >
                    <option value="">{placeholder}</option>
                    {options.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.full_name} {u.phone ? `(${u.phone})` : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-muted-foreground mt-1">{hint}</p>
                </div>
              ))}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground hover:bg-muted text-sm font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assignMutation.isPending}
                  className="px-5 py-2 rounded-xl bg-foreground text-background text-sm font-semibold hover:opacity-85 transition-opacity disabled:opacity-40"
                >
                  {assignMutation.isPending ? 'Saving…' : 'Save Team Mapping'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Assign Modal */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/20">
              <div>
                <h2 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                  <Layers size={17} className="text-muted-foreground" />
                  Bulk Assign — {selectedIds.size} Managers Selected
                </h2>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Select which roles to update across all chosen Branch Managers
                </p>
              </div>
              <button
                onClick={() => setIsBulkModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSaveBulkAssignment} className="p-5 space-y-4">
              <div className="p-3 bg-muted/40 rounded-xl text-[12px] space-y-1 border border-border">
                <p className="font-semibold text-foreground flex items-center gap-1.5">
                  <Sparkles size={12} className="text-muted-foreground" />
                  Selected Managers ({selectedIds.size})
                </p>
                <p className="text-muted-foreground truncate">
                  {managers
                    .filter((m) => selectedIds.has(m.id))
                    .map((m) => m.full_name)
                    .join(', ')}
                </p>
              </div>

              {[
                {
                  icon: ShieldCheck,
                  label: 'Update Loan Operations',
                  checked: bulkUpdateLoanOps,
                  onCheck: setBulkUpdateLoanOps,
                  value: bulkLoanOpsId,
                  onChange: setBulkLoanOpsId,
                  options: staff?.loanOperations || [],
                  placeholder: '— Remove / Clear Loan Operations —',
                },
                {
                  icon: Wallet,
                  label: 'Update Accountant Ops',
                  checked: bulkUpdateAccountant,
                  onCheck: setBulkUpdateAccountant,
                  value: bulkAccountantId,
                  onChange: setBulkAccountantId,
                  options: staff?.accountants || [],
                  placeholder: '— Remove / Clear Accountant Ops —',
                },
                {
                  icon: Settings2,
                  label: 'Update RTO Ops',
                  checked: bulkUpdateOperations,
                  onCheck: setBulkUpdateOperations,
                  value: bulkOperationsId,
                  onChange: setBulkOperationsId,
                  options: staff?.operations || [],
                  placeholder: '— Remove / Clear RTO Ops —',
                },
              ].map(({ icon: Icon, label, checked, onCheck, value, onChange, options, placeholder }) => (
                <div key={label} className="p-3.5 rounded-xl border border-border bg-muted/10 space-y-2.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-[12px] font-bold text-foreground flex items-center gap-2">
                      <Icon size={14} className="text-muted-foreground" />
                      {label}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => onCheck(e.target.checked)}
                      className="rounded border-border text-foreground focus:ring-0"
                    />
                  </label>
                  {checked && (
                    <select
                      value={value}
                      onChange={(e) => onChange(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-foreground/10"
                    >
                      <option value="">{placeholder}</option>
                      {options.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.full_name} {u.phone ? `(${u.phone})` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-border text-foreground hover:bg-muted text-sm font-medium transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkAssignMutation.isPending}
                  className="px-5 py-2 rounded-xl bg-foreground text-background text-sm font-semibold hover:opacity-85 transition-opacity disabled:opacity-40"
                >
                  {bulkAssignMutation.isPending ? 'Applying…' : `Apply to ${selectedIds.size} Managers`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <RoleAssignModal
        open={showAddUser}
        onClose={() => setShowAddUser(false)}
        onSuccess={() => {
          setShowAddUser(false);
          queryClient.invalidateQueries({ queryKey: ['branch-managers', id] });
          queryClient.invalidateQueries({ queryKey: ['branches'] });
        }}
        user={null}
        defaultBranchId={branch?.id}
      />
    </div>
  );
}
