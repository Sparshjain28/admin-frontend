export interface BranchOption {
  id: number;
  branch_name: string;
  location: string | null;
  distance_km: number | null;
  on_application: boolean;
  manager_key: string;
  sales_manager_name: string | null;
  sales_manager_mobile: string | null;
  sales_manager_email: string | null;
  area_sales_manager_name: string | null;
  area_sales_manager_mobile: string | null;
  area_sales_manager_email: string | null;
}

/** One entry per Sales Manager, however many branches they cover. */
export function listManagers(branches: BranchOption[]) {
  const keys = [...new Set(branches.map(b => b.manager_key))];
  return keys.map((key) => {
    const own = branches.filter(b => b.manager_key === key);
    const named = own.find(b => b.sales_manager_name);
    const label = named?.sales_manager_name || (key ? key : 'Manager not added');
    return { key, label, count: own.length };
  });
}

/** What is already selected when the list opens: the only branch, or the one on the application. */
export function initialChoice(branches: BranchOption[]): { managerKey: string | null; branchId: number | null } {
  const branch = branches.length === 1 ? branches[0] : branches.find(b => b.on_application);
  if (branch) return { managerKey: branch.manager_key, branchId: branch.id };
  const managers = listManagers(branches);
  return { managerKey: managers.length === 1 ? managers[0].key : null, branchId: null };
}

/** After the list is read again, the branch already picked stays picked, so a retry cannot change recipient. */
export function keepOrChoose(branches: BranchOption[], currentId: number | null) {
  const current = branches.find(b => b.id === currentId);
  return current ? { managerKey: current.manager_key, branchId: current.id } : initialChoice(branches);
}
