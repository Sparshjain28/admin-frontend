import React, { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import MultiSelectDropdown from './MultiSelectDropdown';

interface User {
  id: string;
  full_name: string;
  role: string;
  reporting_to?: string;
}

export interface HierarchyFilterState {
  salesManager: string[];
  branchManager: string[];
  teamLeader: string[];
  executive: string[];
}

interface HierarchyCascadingFilterProps {
  value: HierarchyFilterState;
  onChange: (value: HierarchyFilterState) => void;
  className?: string;
}

export default function HierarchyCascadingFilter({ value, onChange, className }: HierarchyCascadingFilterProps) {
  const { user } = useAuth();
  const isLoanOps = user?.role === 'loan_operations';
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true);
      try {
        if (isLoanOps) {
          const res = await api.request('/users/my-team/hierarchy');
          const tree = Array.isArray(res) ? res : (res?.data || []);
          const flat: User[] = [];
          const seen = new Set<string>();
          const walk = (nodes: any[], parentId?: string) => {
            (nodes || []).forEach((u: any) => {
              const idStr = String(u.id);
              if (!seen.has(idStr)) {
                seen.add(idStr);
                const parentRef = u.reporting_to ?? u.dsa_id ?? parentId;
                flat.push({
                  id: idStr,
                  full_name: (u.full_name || '').trim(),
                  role: u.role === 'manager' ? 'sales_manager' : u.role,
                  reporting_to: parentRef != null ? String(parentRef) : undefined,
                });
              }
              if (Array.isArray(u.team_members) && u.team_members.length > 0) {
                walk(u.team_members, idStr);
              }
            });
          };
          walk(tree);
          setAllUsers(flat);
        } else {
          const res = await api.request('/users/hierarchy');
          const raw = Array.isArray(res) ? res : (res?.data || []);
          const normalized: User[] = raw.map((u: any) => ({
            id: String(u.id),
            full_name: (u.full_name || '').trim(),
            role: u.role === 'manager' ? 'sales_manager' : u.role,
            reporting_to: u.reporting_to != null ? String(u.reporting_to) : undefined,
          }));
          setAllUsers(normalized);
        }
      } catch (e) {
        console.error('Failed to fetch hierarchy', e);
      } finally {
        setLoading(false);
      }
    };
    fetchUsers();
  }, [isLoanOps]);

  const salesManagers = allUsers.filter(u => u.role === 'sales_manager');

  const selectedSmIds = (value.salesManager && value.salesManager.length > 0)
    ? salesManagers
        .filter(s => value.salesManager.some(sm => sm.trim().toLowerCase() === s.full_name.toLowerCase()))
        .map(s => String(s.id))
    : [];

  const branchManagers = selectedSmIds.length > 0
    ? allUsers.filter(u => {
        if (u.role !== 'branch_manager' && u.role !== 'dsa') return false;
        return u.reporting_to && selectedSmIds.includes(String(u.reporting_to));
      })
    : allUsers.filter(u => u.role === 'branch_manager' || u.role === 'dsa');

  const selectedBmIds = (value.branchManager && value.branchManager.length > 0)
    ? branchManagers
        .filter(b => value.branchManager.some(bm => bm.trim().toLowerCase() === b.full_name.toLowerCase()))
        .map(b => String(b.id))
    : [];

  const teamLeaders = selectedBmIds.length > 0
    ? allUsers.filter(u => {
        if (u.role !== 'team_leader') return false;
        return u.reporting_to && selectedBmIds.includes(String(u.reporting_to));
      })
    : selectedSmIds.length > 0
      ? allUsers.filter(u => {
          if (u.role !== 'team_leader') return false;
          if (u.reporting_to && selectedSmIds.includes(String(u.reporting_to))) return true;
          const bm = allUsers.find(b => String(b.id) === String(u.reporting_to));
          return bm && bm.reporting_to && selectedSmIds.includes(String(bm.reporting_to));
        })
      : allUsers.filter(u => u.role === 'team_leader');

  const selectedTlIds = (value.teamLeader && value.teamLeader.length > 0)
    ? teamLeaders
        .filter(t => value.teamLeader.some(tl => tl.trim().toLowerCase() === t.full_name.toLowerCase()))
        .map(t => String(t.id))
    : [];

  const executives = selectedTlIds.length > 0
    ? allUsers.filter(u => {
        if (u.role !== 'executive') return false;
        return u.reporting_to && selectedTlIds.includes(String(u.reporting_to));
      })
    : selectedBmIds.length > 0
      ? allUsers.filter(u => {
          if (u.role !== 'executive') return false;
          if (u.reporting_to && selectedBmIds.includes(String(u.reporting_to))) return true;
          const tl = allUsers.find(t => String(t.id) === String(u.reporting_to));
          return tl && tl.reporting_to && selectedBmIds.includes(String(tl.reporting_to));
        })
      : selectedSmIds.length > 0
        ? allUsers.filter(u => {
            if (u.role !== 'executive') return false;
            if (u.reporting_to && selectedSmIds.includes(String(u.reporting_to))) return true;
            const parent = allUsers.find(t => String(t.id) === String(u.reporting_to));
            if (parent) {
              if (parent.reporting_to && selectedSmIds.includes(String(parent.reporting_to))) return true;
              const grandParent = allUsers.find(b => String(b.id) === String(parent.reporting_to));
              if (grandParent && grandParent.reporting_to && selectedSmIds.includes(String(grandParent.reporting_to))) return true;
            }
            return false;
          })
        : allUsers.filter(u => u.role === 'executive');

  const handleSMChange = (val: string[]) => {
    onChange({ salesManager: val, branchManager: [], teamLeader: [], executive: [] });
  };

  const handleBMChange = (val: string[]) => {
    onChange({ ...value, branchManager: val, teamLeader: [], executive: [] });
  };

  const handleTLChange = (val: string[]) => {
    onChange({ ...value, teamLeader: val, executive: [] });
  };

  const handleExecChange = (val: string[]) => {
    onChange({ ...value, executive: val });
  };

  const uniqueSms = Array.from(new Set(salesManagers.map(sm => sm.full_name)));
  const uniqueBms = Array.from(new Set(branchManagers.map(bm => bm.full_name)));
  const uniqueTls = Array.from(new Set(teamLeaders.map(tl => tl.full_name)));
  const uniqueExs = Array.from(new Set(executives.map(ex => ex.full_name)));

  return (
    <>
      {/* Sales Manager */}
      {!isLoanOps && (
        <div className="w-full sm:w-[220px]">
          <MultiSelectDropdown
            options={uniqueSms.map(name => ({ value: name, label: name }))}
            value={value.salesManager || []}
            onChange={handleSMChange}
            placeholder={loading ? 'Loading...' : 'All Sales Managers'}
          />
        </div>
      )}

      {/* Branch Manager */}
      <div className="w-full sm:w-[220px]">
        <MultiSelectDropdown
          options={uniqueBms.map(name => ({ value: name, label: name }))}
          value={value.branchManager || []}
          onChange={handleBMChange}
          placeholder={loading ? 'Loading...' : 'All Branch Managers'}
        />
      </div>

      {/* Team Leader */}
      <div className="w-full sm:w-[220px]">
        <MultiSelectDropdown
          options={uniqueTls.map(name => ({ value: name, label: name }))}
          value={value.teamLeader || []}
          onChange={handleTLChange}
          placeholder="All Team Leaders"
        />
      </div>

      {/* Executive */}
      <div className="w-full sm:w-[220px]">
        <MultiSelectDropdown
          options={uniqueExs.map(name => ({ value: name, label: name }))}
          value={value.executive || []}
          onChange={handleExecChange}
          placeholder="All Executives"
        />
      </div>
    </>
  );
}
