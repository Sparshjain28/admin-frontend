import React, { useState, useEffect, useMemo } from 'react';
import { api } from '@/lib/api';
import MultiSelectDropdown from './MultiSelectDropdown';
import { Briefcase, Building2, UserCheck, Users, UserCircle } from 'lucide-react';

interface User {
  id: string;
  full_name: string;
  role: string;
  reporting_to?: string;
  dsa_id?: string;
}

export interface TeamHierarchyFilterState {
  salesManager: string[];
  branchManager: string[];
  teamLeader: string[];
  dsa: string[];
  executive: string[];
}

interface TeamHierarchyCascadingFilterProps {
  value: TeamHierarchyFilterState;
  onChange: (value: TeamHierarchyFilterState) => void;
  loans?: any[];
  className?: string;
}

export default function TeamHierarchyCascadingFilter({
  value,
  onChange,
  loans = [],
  className = '',
}: TeamHierarchyCascadingFilterProps) {
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    const fetchUsers = async () => {
      setLoading(true);
      try {
        const res = await api.request('/users/hierarchy');
        const data = Array.isArray(res) ? res : (res?.data || []);
        if (mounted && Array.isArray(data) && data.length > 0) {
          const normalized: User[] = data.map((u: any) => ({
            id: String(u.id),
            full_name: (u.full_name || '').trim(),
            role: u.role === 'manager' ? 'sales_manager' : u.role,
            reporting_to: u.reporting_to != null ? String(u.reporting_to) : undefined,
            dsa_id: u.dsa_id != null ? String(u.dsa_id) : undefined,
          }));
          setAllUsers(normalized);
        }
      } catch (e) {
        console.error('Failed to fetch team hierarchy:', e);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    fetchUsers();
    return () => {
      mounted = false;
    };
  }, []);

  // Merge users from loans as well to ensure the list is NEVER empty
  const mergedUsers = useMemo(() => {
    const map = new Map<string, User>();
    allUsers.forEach(u => {
      if (u.full_name) {
        map.set(u.full_name.trim().toLowerCase(), {
          ...u,
          id: String(u.id),
          full_name: u.full_name.trim(),
          reporting_to: u.reporting_to != null ? String(u.reporting_to) : undefined,
          dsa_id: u.dsa_id != null ? String(u.dsa_id) : undefined,
        });
      }
    });

    // Supplement from loans ONLY if missing from allUsers
    loans.forEach(l => {
      if (l.sales_manager_name) {
        const name = l.sales_manager_name.trim();
        const key = name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { id: key, full_name: name, role: 'sales_manager' });
        }
      }
      if (l.branch_manager_name) {
        const name = l.branch_manager_name.trim();
        const key = name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { id: key, full_name: name, role: 'branch_manager' });
        }
      }
      if (l.team_leader_name) {
        const name = l.team_leader_name.trim();
        const key = name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { id: key, full_name: name, role: 'team_leader' });
        }
      }
      if (l.created_by_role === 'dsa' && l.created_by_name) {
        const name = l.created_by_name.trim();
        const key = name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { id: key, full_name: name, role: 'dsa' });
        }
      }
      if (l.broker_name) {
        const name = l.broker_name.trim();
        const key = name.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { id: key, full_name: name, role: 'dsa' });
        }
      }
      const execName = (l.executive_name || l.sourcing_person_name || l.assigned_to_name || '').trim();
      if (execName) {
        const key = execName.toLowerCase();
        if (!map.has(key)) {
          map.set(key, { id: key, full_name: execName, role: 'executive' });
        }
      }
    });

    return Array.from(map.values());
  }, [allUsers, loans]);

  // 1. Sales Managers
  const salesManagers = useMemo(() => {
    return mergedUsers.filter(u => u.role === 'sales_manager' || u.role === 'manager');
  }, [mergedUsers]);

  const selectedSmIds = useMemo(() => {
    if (!value.salesManager || value.salesManager.length === 0) return [];
    const smNameSet = new Set(value.salesManager.map(s => s.trim().toLowerCase()));
    return salesManagers
      .filter(sm => smNameSet.has(sm.full_name.trim().toLowerCase()))
      .map(sm => String(sm.id));
  }, [salesManagers, value.salesManager]);

  // 2. Branch Managers (cascading from selected Sales Managers)
  const branchManagers = useMemo(() => {
    const bms = mergedUsers.filter(u => u.role === 'branch_manager');
    if (selectedSmIds.length === 0) return bms;
    const smIdSet = new Set(selectedSmIds);
    const smNameSet = new Set(value.salesManager.map(s => s.trim().toLowerCase()));

    return bms.filter(bm => {
      if (bm.reporting_to && smIdSet.has(String(bm.reporting_to))) return true;
      return loans.some(l => {
        const matchesSm = smNameSet.has((l.sales_manager_name || '').trim().toLowerCase());
        const matchesBm = (l.branch_manager_name || '').trim().toLowerCase() === bm.full_name.trim().toLowerCase();
        return matchesSm && matchesBm;
      });
    });
  }, [mergedUsers, selectedSmIds, loans, value.salesManager]);

  const selectedBmIds = useMemo(() => {
    if (!value.branchManager || value.branchManager.length === 0) return [];
    const bmNameSet = new Set(value.branchManager.map(b => b.trim().toLowerCase()));
    return branchManagers
      .filter(bm => bmNameSet.has(bm.full_name.trim().toLowerCase()))
      .map(bm => String(bm.id));
  }, [branchManagers, value.branchManager]);

  // 3. DSAs (cascading from selected Sales Managers)
  const dsas = useMemo(() => {
    const dsaList = mergedUsers.filter(u => u.role === 'dsa');
    if (selectedSmIds.length === 0) return dsaList;
    const smIdSet = new Set(selectedSmIds);
    const smNameSet = new Set(value.salesManager.map(s => s.trim().toLowerCase()));

    return dsaList.filter(d => {
      if (d.reporting_to && smIdSet.has(String(d.reporting_to))) return true;
      return loans.some(l => {
        const matchesSm = smNameSet.has((l.sales_manager_name || '').trim().toLowerCase());
        const dName = (l.broker_name || (l.created_by_role === 'dsa' ? l.created_by_name : '') || '').trim().toLowerCase();
        return matchesSm && dName === d.full_name.trim().toLowerCase();
      });
    });
  }, [mergedUsers, selectedSmIds, loans, value.salesManager]);

  const selectedDsaIds = useMemo(() => {
    if (!value.dsa || value.dsa.length === 0) return [];
    const dsaNameSet = new Set(value.dsa.map(d => d.trim().toLowerCase()));
    return dsas
      .filter(d => dsaNameSet.has(d.full_name.trim().toLowerCase()))
      .map(d => String(d.id));
  }, [dsas, value.dsa]);

  // 4. Team Leaders (TL) (cascading from selected Branch Managers or Sales Managers)
  const teamLeaders = useMemo(() => {
    const tlList = mergedUsers.filter(u => u.role === 'team_leader');

    // STRICT: When Branch Manager is selected, ONLY return TLs reporting to that BM!
    if (selectedBmIds.length > 0) {
      const bmIdSet = new Set(selectedBmIds);
      const bmNameSet = new Set(value.branchManager.map(b => b.trim().toLowerCase()));

      return tlList.filter(tl => {
        if (tl.reporting_to && bmIdSet.has(String(tl.reporting_to))) return true;
        return loans.some(l => {
          const matchesBm = bmNameSet.has((l.branch_manager_name || '').trim().toLowerCase());
          const matchesTl = (l.team_leader_name || '').trim().toLowerCase() === tl.full_name.trim().toLowerCase();
          return matchesBm && matchesTl;
        });
      });
    }

    // When only Sales Manager is selected
    if (selectedSmIds.length > 0) {
      const smIdSet = new Set(selectedSmIds);
      const smNameSet = new Set(value.salesManager.map(s => s.trim().toLowerCase()));

      return tlList.filter(tl => {
        if (tl.reporting_to && smIdSet.has(String(tl.reporting_to))) return true;
        const parent = mergedUsers.find(u => String(u.id) === String(tl.reporting_to));
        if (parent && parent.reporting_to && smIdSet.has(String(parent.reporting_to))) return true;
        return loans.some(l => {
          const matchesSm = smNameSet.has((l.sales_manager_name || '').trim().toLowerCase());
          return matchesSm && (l.team_leader_name || '').trim().toLowerCase() === tl.full_name.trim().toLowerCase();
        });
      });
    }

    return tlList;
  }, [mergedUsers, selectedBmIds, selectedSmIds, loans, value.branchManager, value.salesManager]);

  const selectedTlIds = useMemo(() => {
    if (!value.teamLeader || value.teamLeader.length === 0) return [];
    const tlNameSet = new Set(value.teamLeader.map(t => t.trim().toLowerCase()));
    return teamLeaders
      .filter(tl => tlNameSet.has(tl.full_name.trim().toLowerCase()))
      .map(tl => String(tl.id));
  }, [teamLeaders, value.teamLeader]);

  // 5. Executives (cascading down from Team Leaders, Branch Managers, DSAs, or Sales Managers)
  const executives = useMemo(() => {
    const execList = mergedUsers.filter(u => u.role === 'executive');

    // A. If specific Team Leaders are selected: ONLY show Executives reporting to that TL!
    if (selectedTlIds.length > 0) {
      const tlIdSet = new Set(selectedTlIds);
      const tlNameSet = new Set(value.teamLeader.map(t => t.trim().toLowerCase()));

      return execList.filter(e => {
        if (e.reporting_to && tlIdSet.has(String(e.reporting_to))) return true;
        return loans.some(l => {
          const matchesTl = tlNameSet.has((l.team_leader_name || '').trim().toLowerCase());
          const execName = (l.executive_name || l.sourcing_person_name || l.assigned_to_name || '').trim().toLowerCase();
          return matchesTl && execName === e.full_name.trim().toLowerCase();
        });
      });
    }

    // B. If specific Branch Managers or DSAs are selected (and no specific TL):
    if (selectedBmIds.length > 0 || selectedDsaIds.length > 0) {
      const allowedBmSet = new Set(selectedBmIds);
      const allowedDsaSet = new Set(selectedDsaIds);
      const bmNameSet = new Set(value.branchManager.map(b => b.trim().toLowerCase()));
      const dsaNameSet = new Set(value.dsa.map(d => d.trim().toLowerCase()));

      // TL IDs that belong to the selected BMs
      const subordinateTlIds = new Set(
        mergedUsers
          .filter(u => u.role === 'team_leader' && u.reporting_to && allowedBmSet.has(String(u.reporting_to)))
          .map(u => String(u.id))
      );

      return execList.filter(e => {
        // Direct under BM
        if (e.reporting_to && allowedBmSet.has(String(e.reporting_to))) return true;
        // Direct under DSA
        if (e.reporting_to && allowedDsaSet.has(String(e.reporting_to))) return true;
        if (e.dsa_id && allowedDsaSet.has(String(e.dsa_id))) return true;
        // Under a TL that reports to the selected BM
        if (e.reporting_to && subordinateTlIds.has(String(e.reporting_to))) return true;

        // Loans match
        return loans.some(l => {
          const execName = (l.executive_name || l.sourcing_person_name || l.assigned_to_name || '').trim().toLowerCase();
          if (execName !== e.full_name.trim().toLowerCase()) return false;
          const matchesBm = bmNameSet.has((l.branch_manager_name || '').trim().toLowerCase());
          const dName = (l.broker_name || (l.created_by_role === 'dsa' ? l.created_by_name : '') || '').trim().toLowerCase();
          const matchesDsa = dsaNameSet.has(dName);
          return matchesBm || matchesDsa;
        });
      });
    }

    // C. If only Sales Manager is selected
    if (selectedSmIds.length > 0) {
      const smIdSet = new Set(selectedSmIds);
      const smNameSet = new Set(value.salesManager.map(s => s.trim().toLowerCase()));

      return execList.filter(e => {
        if (e.reporting_to && smIdSet.has(String(e.reporting_to))) return true;
        const parent = mergedUsers.find(u => String(u.id) === String(e.reporting_to));
        if (parent) {
          if (parent.reporting_to && smIdSet.has(String(parent.reporting_to))) return true;
          const grandParent = mergedUsers.find(u => String(u.id) === String(parent.reporting_to));
          if (grandParent && grandParent.reporting_to && smIdSet.has(String(grandParent.reporting_to))) return true;
        }
        return loans.some(l => {
          const matchesSm = smNameSet.has((l.sales_manager_name || '').trim().toLowerCase());
          const execName = (l.executive_name || l.sourcing_person_name || l.assigned_to_name || '').trim().toLowerCase();
          return matchesSm && execName === e.full_name.trim().toLowerCase();
        });
      });
    }

    return execList;
  }, [mergedUsers, selectedTlIds, selectedBmIds, selectedDsaIds, selectedSmIds, loans, value.teamLeader, value.branchManager, value.dsa, value.salesManager]);

  // Handlers for cascading change
  const handleSMChange = (val: string[]) => {
    onChange({
      salesManager: val,
      branchManager: [],
      teamLeader: [],
      dsa: [],
      executive: [],
    });
  };

  const handleBMChange = (val: string[]) => {
    onChange({
      ...value,
      branchManager: val,
      teamLeader: [],
      executive: [],
    });
  };

  const handleDsaChange = (val: string[]) => {
    onChange({
      ...value,
      dsa: val,
      executive: [],
    });
  };

  const handleTLChange = (val: string[]) => {
    onChange({
      ...value,
      teamLeader: val,
      executive: [],
    });
  };

  const handleExecChange = (val: string[]) => {
    onChange({
      ...value,
      executive: val,
    });
  };

  const uniqueSms = Array.from(new Set(salesManagers.map(sm => sm.full_name).filter(Boolean))).sort();
  const uniqueBms = Array.from(new Set(branchManagers.map(bm => bm.full_name).filter(Boolean))).sort();
  const uniqueDsas = Array.from(new Set(dsas.map(d => d.full_name).filter(Boolean))).sort();
  const uniqueTls = Array.from(new Set(teamLeaders.map(tl => tl.full_name).filter(Boolean))).sort();
  const uniqueExecs = Array.from(new Set(executives.map(ex => ex.full_name).filter(Boolean))).sort();

  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 ${className}`}>
      {/* 1. Sales Manager */}
      <div className="space-y-1">
        <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
          <Briefcase size={12} className="text-indigo-500" /> Sales Manager
        </label>
        <MultiSelectDropdown
          options={uniqueSms.map(name => ({ value: name, label: name }))}
          value={value.salesManager || []}
          onChange={handleSMChange}
          placeholder={loading ? 'Loading...' : `All Sales Managers (${uniqueSms.length})`}
        />
      </div>

      {/* 2. Branch Manager */}
      <div className="space-y-1">
        <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
          <Building2 size={12} className="text-emerald-500" /> Branch Manager
        </label>
        <MultiSelectDropdown
          options={uniqueBms.map(name => ({ value: name, label: name }))}
          value={value.branchManager || []}
          onChange={handleBMChange}
          placeholder={loading ? 'Loading...' : `All Branch Managers (${uniqueBms.length})`}
        />
      </div>

      {/* 3. DSA */}
      <div className="space-y-1">
        <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
          <UserCheck size={12} className="text-amber-500" /> DSA
        </label>
        <MultiSelectDropdown
          options={uniqueDsas.map(name => ({ value: name, label: name }))}
          value={value.dsa || []}
          onChange={handleDsaChange}
          placeholder={loading ? 'Loading...' : `All DSAs (${uniqueDsas.length})`}
        />
      </div>

      {/* 4. Team Leader (TL) */}
      <div className="space-y-1">
        <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
          <Users size={12} className="text-cyan-500" /> Team Leader (TL)
        </label>
        <MultiSelectDropdown
          options={uniqueTls.map(name => ({ value: name, label: name }))}
          value={value.teamLeader || []}
          onChange={handleTLChange}
          placeholder={loading ? 'Loading...' : `All Team Leaders (${uniqueTls.length})`}
        />
      </div>

      {/* 5. Executive */}
      <div className="space-y-1">
        <label className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
          <UserCircle size={12} className="text-blue-500" /> Executive
        </label>
        <MultiSelectDropdown
          options={uniqueExecs.map(name => ({ value: name, label: name }))}
          value={value.executive || []}
          onChange={handleExecChange}
          placeholder={loading ? 'Loading...' : `All Executives (${uniqueExecs.length})`}
        />
      </div>
    </div>
  );
}
