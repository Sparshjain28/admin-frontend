import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BankImportModal } from '@/components/BankImportModal';
import { BranchFormTable } from '@/components/BranchFormTable';
import LenderList from '@/components/lenders/LenderList';
import LenderForm from '@/components/lenders/LenderForm';
import LenderProducts from '@/components/lenders/LenderProducts';
import ProductSettings from '@/components/lenders/ProductSettings';
import ProductExclusions from '@/components/lenders/ProductExclusions';
import BranchForm from '@/components/lenders/BranchForm';
import { fetchLender } from '@/components/lenders/lenderApi';
import { isProductKey, productDef, type ProductKey } from '@/components/lenders/productCatalog';
import { LenderPage, Loading, SecondaryButton } from '@/components/lenders/lenderUi';

// Banks / NBFC: Lender → Product → Branch (Figma "Finonest — Lender, Products & Serviceability").
// One page; the step is in the URL so Back works and a step can be linked:
//   /banks                                   lenders
//   /banks?lender=new                        add lender
//   /banks?lender=12                         lender products
//   /banks?lender=12&view=edit               edit lender (+ rates & tenures)
//   /banks?lender=12&product=used_car        product settings (branches)
//   /banks?lender=12&product=used_car&view=exclusions   non-serviceable areas
//   /banks?lender=12&product=used_car&branch=new|34     add / edit branch

type Step = { lender?: string; product?: ProductKey; view?: string; branch?: string };

function EditLender({ lenderId, onCancel, onSaved }: { lenderId: number; onCancel: () => void; onSaved: () => void }) {
  const lender = useQuery({ queryKey: ['lender', String(lenderId)], queryFn: () => fetchLender(lenderId) });
  if (lender.isLoading) return <LenderPage><Loading /></LenderPage>;
  if (!lender.data) return <LenderPage><p className="text-sm text-destructive">Lender not found.</p><SecondaryButton onClick={onCancel}>Back</SecondaryButton></LenderPage>;
  return <LenderForm lender={lender.data} onCancel={onCancel} onSaved={onSaved} />;
}

export default function BankManagement() {
  const [params, setParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [importOpen, setImportOpen] = useState(false);
  const [excelLenderId, setExcelLenderId] = useState<number | null>(null);

  const lenderParam = params.get('lender') || undefined;
  const productParam = params.get('product');
  const product = isProductKey(productParam) ? productParam : undefined;
  const view = params.get('view') || undefined;
  const branch = params.get('branch') || undefined;
  const lenderId = lenderParam && /^\d+$/.test(lenderParam) ? Number(lenderParam) : null;

  const go = (step: Step) => {
    const next = new URLSearchParams();
    Object.entries(step).forEach(([k, v]) => { if (v) next.set(k, v); });
    setParams(next);
  };
  useEffect(() => { window.scrollTo({ top: 0 }); }, [lenderParam, productParam, view, branch]);

  const toLenders = () => go({});
  const toProducts = () => go({ lender: lenderParam });
  const toBranches = () => go({ lender: lenderParam, product });
  const refreshAll = () => queryClient.invalidateQueries();

  let screen;
  if (lenderParam === 'new') {
    screen = <LenderForm lender={null} onCancel={toLenders} onSaved={id => go({ lender: String(id) })} />;
  } else if (lenderId === null) {
    screen = <LenderList onOpen={id => go({ lender: String(id) })} onAdd={() => go({ lender: 'new' })} onImport={() => setImportOpen(true)} />;
  } else if (view === 'edit') {
    screen = <EditLender lenderId={lenderId} onCancel={toProducts} onSaved={toProducts} />;
  } else if (!product || !productDef(product)) {
    screen = <LenderProducts lenderId={lenderId} onBack={toLenders} onEditLender={() => go({ lender: lenderParam, view: 'edit' })}
      onOpenProduct={key => go({ lender: lenderParam, product: key })} />;
  } else if (branch) {
    screen = <BranchForm key={`${lenderId}-${product}-${branch}`} lenderId={lenderId} productKey={product}
      branchId={/^\d+$/.test(branch) ? Number(branch) : null} onBackToLenders={toLenders} onBackToProducts={toProducts} onDone={toBranches} />;
  } else if (view === 'exclusions') {
    screen = <ProductExclusions lenderId={lenderId} productKey={product} onBackToLenders={toLenders} onBackToProducts={toProducts} onBackToBranches={toBranches} />;
  } else {
    screen = <ProductSettings lenderId={lenderId} productKey={product} onBackToLenders={toLenders} onBackToProducts={toProducts}
      onAddBranch={() => go({ lender: lenderParam, product, branch: 'new' })}
      onEditBranch={id => go({ lender: lenderParam, product, branch: String(id) })}
      onOpenExclusions={() => go({ lender: lenderParam, product, view: 'exclusions' })}
      onOpenExcel={() => setExcelLenderId(lenderId)} />;
  }

  return (
    <div className="min-h-full">
      {screen}
      <BankImportModal open={importOpen} onClose={() => setImportOpen(false)} onSuccess={refreshAll} />
      {excelLenderId !== null && (
        <BranchFormTable branch={{ bank_id: excelLenderId }} showExcelActions
          banks={[queryClient.getQueryData(['lender', String(excelLenderId)]) || { id: excelLenderId }]}
          onClose={() => setExcelLenderId(null)} onSuccess={refreshAll} />
      )}
    </div>
  );
}
