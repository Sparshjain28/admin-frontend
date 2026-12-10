import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchLender, fetchProductArea, saveProductArea } from './lenderApi';
import { errorText } from '@/components/serviceAreaApi';
import { EMPTY_AREA, normalizeArea } from '@/components/serviceAreaUtils';
import { productDef, type ProductKey } from './productCatalog';
import CoverageEditor from './CoverageEditor';
import { LenderPage, Loading, Crumbs, SecondaryButton } from './lenderUi';

// Figma 09 · Product restrictions: a product's non-serviceable areas, applied at every branch of it.

interface Props {
  lenderId: number;
  productKey: ProductKey;
  onBackToLenders: () => void;
  onBackToProducts: () => void;
  onBackToBranches: () => void;
}

export default function ProductExclusions({ lenderId, productKey, onBackToLenders, onBackToProducts, onBackToBranches }: Props) {
  const def = productDef(productKey)!;
  const queryClient = useQueryClient();
  const lender = useQuery({ queryKey: ['lender', String(lenderId)], queryFn: () => fetchLender(lenderId) });
  const areaQuery = useQuery({
    queryKey: ['product-area', String(lenderId), productKey],
    queryFn: async () => normalizeArea((await fetchProductArea(lenderId, productKey)).area),
  });

  if (areaQuery.isLoading) return <LenderPage><Loading /></LenderPage>;
  if (areaQuery.error) {
    return (
      <LenderPage>
        <p className="text-sm text-destructive">{errorText(areaQuery.error, 'Could not load the non-serviceable areas.')}</p>
        <SecondaryButton onClick={onBackToBranches}>Back to branches</SecondaryButton>
      </LenderPage>
    );
  }

  const lenderName = lender.data?.name || 'Lender';
  return (
    <CoverageEditor
      kind="exclude" heading="Product restrictions"
      crumbs={<Crumbs items={[{ label: lenderName, onClick: onBackToLenders }, { label: def.label, onClick: onBackToProducts }, { label: 'Non-serviceable areas' }]} />}
      title="Non-serviceable areas" subtitle={`${def.label} · Applies across this product's branches`}
      backLabel="Back to branches" primaryLabel="Save exclusions" initial={areaQuery.data || EMPTY_AREA}
      testRequest={area => ({ bankId: lenderId, body: { scope: 'product', product_key: productKey, area } })}
      onCancel={onBackToBranches}
      onDone={async area => {
        try {
          const data = await saveProductArea(lenderId, productKey, {
            exclude_pincodes: area.exclude_pincodes, exclude_polygons: area.exclude_polygons, exclude_cities: area.exclude_cities,
          });
          (data?.warnings || []).forEach((w: { message: string }) => toast.warning(w.message));
          await queryClient.invalidateQueries({ queryKey: ['product-area', String(lenderId), productKey] });
          toast.success(data?.cleared ? `No areas are excluded for ${def.label} now.` : `Non-serviceable areas saved for ${def.label}.`);
          onBackToBranches();
        } catch (e) {
          toast.error(errorText(e, 'Could not save the non-serviceable areas.'));
        }
      }}
    />
  );
}
