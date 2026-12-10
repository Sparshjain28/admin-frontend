import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { fetchLender, fetchBranches, fetchAreaBranchIds, type LenderBranch } from './lenderApi';
import { errorText } from '@/components/serviceAreaApi';
import { productDef, subproductsOf, subproductText, type ProductKey } from './productCatalog';
import {
  LenderPage, PageHeader, Panel, SectionTitle, PrimaryButton, SecondaryButton, Tag, Note, Loading, EmptyState, Crumbs, muted,
} from './lenderUi';
import { cn } from '@/lib/utils';

// Figma 04 · Product settings: tabs "Branches · N" | "Non-serviceable areas", the product's branches.

interface Props {
  lenderId: number;
  productKey: ProductKey;
  onBackToLenders: () => void;
  onBackToProducts: () => void;
  onAddBranch: () => void;
  onEditBranch: (branchId: number) => void;
  onOpenExclusions: () => void;
  onOpenExcel: () => void;
}

export const geoLimitKm = (geo: string | null | undefined) => parseInt(String(geo || '').match(/\d+/)?.[0] || '', 10) || 0;

export function coverageLabel(branch: LenderBranch, hasArea: boolean) {
  const km = geoLimitKm(branch.geo_limit);
  if (km && hasArea) return `Geolimit: ${km} km + map area`;
  if (km) return `Geolimit: ${km} km`;
  if (hasArea) return 'Map area only';
  return 'No coverage set';
}

export function TabBar({ active, branchCount, onBranches, onExclusions }: { active: 'branches' | 'exclusions'; branchCount: number | null; onBranches: () => void; onExclusions: () => void }) {
  const tab = (on: boolean) => cn('inline-flex h-9 items-center rounded-lg border px-3 text-[13px] font-semibold transition-colors',
    on ? 'border-primary/10 bg-primary/10 text-primary' : 'border-border bg-white text-foreground hover:bg-muted/60');
  return (
    <div className="flex gap-3" role="tablist">
      <button type="button" role="tab" aria-selected={active === 'branches'} className={tab(active === 'branches')} onClick={onBranches}>
        Branches{branchCount === null ? '' : ` · ${branchCount}`}
      </button>
      <button type="button" role="tab" aria-selected={active === 'exclusions'} className={tab(active === 'exclusions')} onClick={onExclusions}>
        Non-serviceable areas
      </button>
    </div>
  );
}

export default function ProductSettings(p: Props) {
  const def = productDef(p.productKey)!;
  const lender = useQuery({ queryKey: ['lender', String(p.lenderId)], queryFn: () => fetchLender(p.lenderId) });
  const branchesQuery = useQuery({ queryKey: ['lender-branches', String(p.lenderId)], queryFn: () => fetchBranches(p.lenderId) });
  const areaIds = useQuery({ queryKey: ['lender-area-branches', String(p.lenderId)], queryFn: () => fetchAreaBranchIds(p.lenderId) });
  const [search, setSearch] = useState('');

  const branches = useMemo(
    () => (branchesQuery.data || []).filter(b => subproductsOf(b.product, p.productKey).length > 0),
    [branchesQuery.data, p.productKey],
  );
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter(b => !q || `${b.branch_name} ${b.location || ''}`.toLowerCase().includes(q));
  }, [branches, search]);
  const withArea = new Set(areaIds.data || []);
  const lenderName = lender.data?.name || 'Lender';

  return (
    <LenderPage>
      <PageHeader
        title={def.label}
        subtitle={<Crumbs items={[{ label: lenderName, onClick: p.onBackToLenders }, { label: 'Products', onClick: p.onBackToProducts }, { label: 'Product settings' }]} />}
        actions={<SecondaryButton onClick={p.onBackToProducts}>Back to products</SecondaryButton>}
      />
      <TabBar active="branches" branchCount={branchesQuery.isLoading ? null : branches.length} onBranches={() => {}} onExclusions={p.onOpenExclusions} />

      <Panel className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionTitle>Branches</SectionTitle>
          <div className="flex gap-3">
            <SecondaryButton onClick={p.onOpenExcel} title="Bulk edit, import or export branches in the Excel grid">Excel view</SecondaryButton>
            <PrimaryButton onClick={p.onAddBranch}>Add branch</PrimaryButton>
          </div>
        </div>

        {branchesQuery.isLoading ? <Loading text="Loading branches…" /> : branchesQuery.error ? (
          <p className="text-sm text-destructive">{errorText(branchesQuery.error, 'Could not load branches.')}</p>
        ) : branches.length === 0 ? (
          <EmptyState title="Add your first branch" lines={[
            def.hasSubproducts ? `Choose the subproducts each branch offers for ${def.label}.` : `No subproducts are needed for ${def.label}.`,
            'Set branch coverage using a geolimit or a serviceable map area.',
          ]} />
        ) : (
          <>
            <p className={`text-[13px] ${muted}`}>Configure subproducts and service coverage for each branch.</p>
            {branches.length > 8 && (
              <label className="flex h-11 items-center gap-2 rounded-lg border border-border px-3">
                <Search size={15} className="text-muted-foreground" aria-hidden />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search branches..." aria-label="Search branches"
                  className="h-full w-full bg-transparent text-sm outline-none" />
              </label>
            )}
            <div className="divide-y divide-border">
              {shown.map(b => (
                <div key={b.id} className="flex flex-wrap items-center gap-4 py-5">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[15px] font-semibold">{b.branch_name}{b.status !== 'active' && <span className={`ml-2 text-xs font-normal ${muted}`}>(inactive)</span>}</p>
                    <p className={`text-[13px] ${muted}`}>
                      {def.hasSubproducts ? subproductText(subproductsOf(b.product, p.productKey)) : (b.location || 'Single product')}
                      {def.hasVehicleCategories && b.vehicle_categories?.length ? ` · ${b.vehicle_categories.length} vehicle categories` : ''}
                    </p>
                  </div>
                  <Tag>{coverageLabel(b, withArea.has(b.id))}</Tag>
                  <SecondaryButton className="ml-6" onClick={() => p.onEditBranch(b.id)}>Edit branch</SecondaryButton>
                </div>
              ))}
              {shown.length === 0 && <p className={`py-6 text-sm ${muted}`}>No branch matches this search.</p>}
            </div>
          </>
        )}
        <Note>Non-serviceable areas configured for this product apply across its branches.</Note>
      </Panel>
    </LenderPage>
  );
}
