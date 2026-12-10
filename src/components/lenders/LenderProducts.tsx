import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchLender, fetchBranches, saveLender, type LenderBranch } from './lenderApi';
import { errorText } from '@/components/serviceAreaApi';
import {
  PRODUCTS, lenderHasProduct, subproductsOf, subproductText, SUBPRODUCT_ORDER, type ProductDef, type ProductKey,
} from './productCatalog';
import {
  LenderPage, PageHeader, Panel, SectionTitle, Chip, PrimaryButton, SecondaryButton, StatusBadge, Note, Loading, EmptyState, Crumbs, muted,
} from './lenderUi';

// Figma 03 / 03a / 03b · Lender products (step 2 of 2): add Used Car / New Car / CV-CE, then edit each.

interface Props {
  lenderId: number;
  onBack: () => void;
  onEditLender: () => void;
  onOpenProduct: (key: ProductKey) => void;
}

// What the product's branches offer, for the card's second line.
function productSummary(def: ProductDef, branches: LenderBranch[]) {
  if (!def.hasSubproducts) return 'Single product · No subproducts';
  const serving = branches.filter(b => subproductsOf(b.product, def.key).length > 0);
  if (serving.length === 0) return 'No branches yet';
  const subs = new Set(serving.flatMap(b => subproductsOf(b.product, def.key)));
  const text = subproductText(SUBPRODUCT_ORDER.filter(s => subs.has(s)));
  if (!def.hasVehicleCategories) return text;
  const categories = new Set(serving.flatMap(b => b.vehicle_categories || []));
  return `${text} · ${categories.size} vehicle categor${categories.size === 1 ? 'y' : 'ies'}`;
}

export default function LenderProducts({ lenderId, onBack, onEditLender, onOpenProduct }: Props) {
  const queryClient = useQueryClient();
  const lenderQuery = useQuery({ queryKey: ['lender', String(lenderId)], queryFn: () => fetchLender(lenderId) });
  const branchesQuery = useQuery({ queryKey: ['lender-branches', String(lenderId)], queryFn: () => fetchBranches(lenderId) });
  const [choice, setChoice] = useState<ProductKey | null>(null);
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const lender = lenderQuery.data;
  const active = useMemo(() => PRODUCTS.filter(p => lenderHasProduct(lender?.subcategory, p.key)), [lender]);
  const available = PRODUCTS.filter(p => !active.some(a => a.key === p.key));
  const picked = choice && available.some(p => p.key === choice) ? choice : available[0]?.key ?? null;

  const addProduct = async () => {
    const def = PRODUCTS.find(p => p.key === picked);
    if (!lender || !def) return;
    setAdding(true);
    try {
      await saveLender(lender.id, { subcategory: [...(lender.subcategory || []), def.label] });
      await queryClient.invalidateQueries({ queryKey: ['lender', String(lenderId)] });
      await queryClient.invalidateQueries({ queryKey: ['lenders'] });
      setJustAdded(def.label);
      setChoice(null);
    } catch (e) {
      toast.error(errorText(e, 'Could not add the product.'));
    } finally {
      setAdding(false);
    }
  };

  if (lenderQuery.isLoading) return <LenderPage><Loading /></LenderPage>;
  if (!lender) {
    return (
      <LenderPage>
        <p className="text-sm text-destructive">{errorText(lenderQuery.error, 'Lender not found.')}</p>
        <SecondaryButton onClick={onBack}>Back to lenders</SecondaryButton>
      </LenderPage>
    );
  }

  const branches = branchesQuery.data || [];
  return (
    <LenderPage>
      <PageHeader
        title={lender.name}
        subtitle={<Crumbs items={[{ label: 'Lenders', onClick: onBack }, {
          label: active.length ? 'Step 2 of 2 · Add products, then configure each product.' : 'Lender created · Add a product to begin.',
        }]} />}
        badge={<StatusBadge status={lender.status} />}
        actions={<SecondaryButton onClick={onEditLender}>Edit lender</SecondaryButton>}
      />

      <Panel className="space-y-5">
        <SectionTitle size="md">Add a product</SectionTitle>
        {available.length === 0 ? (
          <p className={`text-[13px] ${muted}`}>All products are added. Edit a product below to set up its branches.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-4">
              {available.map(p => <Chip key={p.key} selected={picked === p.key} onClick={() => setChoice(p.key)}>{p.label}</Chip>)}
              <PrimaryButton onClick={addProduct} busy={adding} disabled={!picked}>Add product</PrimaryButton>
            </div>
            {active.length > 0 && <p className={`text-[13px] ${muted}`}>Select a product and press Add. Added products appear below.</p>}
          </>
        )}
      </Panel>

      {active.length === 0 ? (
        <Panel>
          <SectionTitle size="md">Active products</SectionTitle>
          <EmptyState title="No products added yet" lines={['Select a product above and press Add product.']} />
        </Panel>
      ) : (
        <div className="space-y-4">
          <h2 className="text-[21px] font-semibold">Active products</h2>
          {active.map(def => (
            <div key={def.key} className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-white px-6 py-6">
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[18px] font-semibold">{def.label}</p>
                <p className={`text-[13px] ${muted}`}>{branchesQuery.isLoading ? 'Loading…' : productSummary(def, branches)}</p>
              </div>
              <StatusBadge status="active" />
              <PrimaryButton className="ml-6" onClick={() => onOpenProduct(def.key)}>Edit product</PrimaryButton>
            </div>
          ))}
          {justAdded && <Note>{justAdded} has been added to active products.</Note>}
        </div>
      )}
    </LenderPage>
  );
}
