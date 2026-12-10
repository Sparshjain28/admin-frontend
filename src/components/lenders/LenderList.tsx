import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { fetchLenders, logoUrl, type Lender } from './lenderApi';
import { lenderProducts } from './productCatalog';
import { LenderPage, PageHeader, Panel, PrimaryButton, SecondaryButton, StatusBadge, Loading, muted } from './lenderUi';
import { errorText } from '@/components/serviceAreaApi';

// Figma 01 · Lenders: search, one card per lender, Add lender.

interface Props {
  onOpen: (lenderId: number) => void;
  onAdd: () => void;
  onImport: () => void;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Bank logo in a fixed 44px box; shows the bank's initials when there is no logo or it fails to load. */
// Uploaded logos live on the production server's disk; a local backend usually doesn't have the files,
// so a logo that fails to load is tried once more from there before falling back to initials.
const LOGO_FALLBACK_ORIGIN = import.meta.env.VITE_LOGO_FALLBACK_ORIGIN || 'https://appbackend.finonest.com';

function LenderLogo({ path, name }: { path: string | null; name: string }) {
  const [attempt, setAttempt] = useState(0);
  const primary = logoUrl(path);
  const fallback = path && !/^https?:/.test(path) ? `${LOGO_FALLBACK_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}` : null;
  const src = attempt === 0 ? primary : attempt === 1 && fallback && fallback !== primary ? fallback : null;
  return (
    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white">
      {src
        ? <img src={src} alt="" className="h-full w-full object-contain p-1" onError={() => setAttempt(a => a + 1)} />
        : <span className="text-xs font-bold text-primary" aria-hidden>{name.trim().substring(0, 2).toUpperCase()}</span>}
    </div>
  );
}

export default function LenderList({ onOpen, onAdd, onImport }: Props) {
  const [search, setSearch] = useState('');
  const { data: lenders = [], isLoading, error } = useQuery({ queryKey: ['lenders'], queryFn: fetchLenders });

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (lenders as Lender[]).filter(l => !q || l.name.toLowerCase().includes(q));
  }, [lenders, search]);

  return (
    <LenderPage>
      <PageHeader
        title="Lender management"
        subtitle="Set up lenders, their products and branch coverage."
        actions={<>
          <SecondaryButton onClick={onImport}>Import Excel</SecondaryButton>
          <PrimaryButton onClick={onAdd}>Add lender</PrimaryButton>
        </>}
      />

      <Panel className="p-0">
        <label className="flex h-12 items-center gap-3 px-4">
          <Search size={16} className="text-muted-foreground" aria-hidden />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search lenders..." aria-label="Search lenders"
            className="h-full w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
        </label>
      </Panel>

      {isLoading ? <Loading text="Loading lenders…" /> : error ? (
        <p className="text-sm text-destructive">{errorText(error, 'Could not load lenders.')}</p>
      ) : shown.length === 0 ? (
        <p className={`py-10 text-center text-sm ${muted}`}>{search ? 'No lender matches this search.' : 'No lenders yet. Add the first one.'}</p>
      ) : (
        <div className="space-y-3">
          {shown.map(lender => {
            const products = lenderProducts(lender.subcategory).length;
            return (
              <div key={lender.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-white px-4 py-3 sm:flex-nowrap sm:gap-4 sm:px-5">
                <LenderLogo path={lender.logo_url} name={lender.name} />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate text-base font-semibold">{lender.name}</p>
                  <p className={`text-[13px] ${muted}`}>
                    {plural(products, 'active product')} · {plural(lender.branch_count ?? 0, 'branch', 'branches')}
                  </p>
                </div>
                <StatusBadge status={lender.status} />
                <PrimaryButton className="h-9 w-[120px] px-4 text-[13px] sm:ml-2" onClick={() => onOpen(lender.id)}>View lender</PrimaryButton>
              </div>
            );
          })}
        </div>
      )}
    </LenderPage>
  );
}
