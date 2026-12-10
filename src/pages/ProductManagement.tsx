import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, Plus, X, Upload, Trash2, ChevronDown, PackageSearch, CheckCircle, AlertCircle, Shield, Lock, Download, Eye, Building2, Pencil, LayoutList, LayoutGrid, Loader2 } from 'lucide-react';
import { downloadWorkbook, parseSpreadsheetFile } from '@/lib/spreadsheet';
import { toast } from 'sonner';
import { BranchFormTable } from '@/components/BranchFormTable';
import { API_URL, API_BASE_URL, getAuthHeaders } from '@/lib/api';

const API = API_URL;
const API_BASE = API_BASE_URL;
const authHeader = () => getAuthHeaders();

interface Bank {
  id: number;
  name: string;
  logo_url?: string | null;
  category?: string[] | string | null;
  subcategory?: string[] | null;
}

interface LoanBanker {
  id: string;
  name: string;
  contact?: string;
  region?: string;
  territory?: string;
  geoLimit?: string;
}

interface AddProductForm {
  category: 'Loan' | '';
  subcategory: string;
  bankId: string;
  branchId: string;
  productName: string;
  processType: 'digital' | 'offline' | '';
  uclDocuments: { [key: string]: File | boolean };
  bankRedirectUrl: string;
  payoutSource: string;
  pinCodes: string;           // comma-separated pin codes
  pinInputMode: 'excel' | 'paste';
  companyCategories: string[];
  companyCategoryInput: string;
  // T&C and policy
  rewardTerms: string;
  recommendationPolicy: string;
  loginProcess: string;
  // Loan Login Process UI
  centralBanker: LoanBanker | null;
  centralBankerNameInput: string;
  centralBankerContactInput: string;
  regionBankers: LoanBanker[];
  regionNameInput: string;
  regionBankerNameInput: string;
  regionBankerContactInput: string;
  territoryBankers: LoanBanker[];
  territoryNameInput: string;
  territoryGeoLimitInput: string;
  territoryBankerNameInput: string;
  territoryBankerContactInput: string;
}

const emptyForm = (): AddProductForm => ({
  category: '',
  subcategory: '',
  bankId: '',
  branchId: '',
  productName: '',
  processType: '',
  uclDocuments: {},
  bankRedirectUrl: '',
  payoutSource: '',
  pinCodes: '',
  pinInputMode: 'paste',
  companyCategories: [],
  companyCategoryInput: '',
  rewardTerms: '',
  recommendationPolicy: '',
  loginProcess: '',
  centralBanker: null,
  centralBankerNameInput: '',
  centralBankerContactInput: '',
  regionBankers: [],
  regionNameInput: '',
  regionBankerNameInput: '',
  regionBankerContactInput: '',
  territoryBankers: [],
  territoryNameInput: '',
  territoryGeoLimitInput: '',
  territoryBankerNameInput: '',
  territoryBankerContactInput: '',
});

// Colours come from the app theme (src/index.css), same as the /banks lender screens:
// primary (Ocean Blue), foreground, muted-foreground, border, destructive; emerald only for the Active status.
// Fixed sizes: inputs & main buttons h-11 (44px), small buttons / icon buttons h-9 (36px), chips h-6 (24px).
const fld = 'h-11 w-full rounded-lg border border-border bg-white px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15';
const txtArea = 'w-full resize-none rounded-lg border border-border bg-white px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary focus:ring-2 focus:ring-primary/15';
const btnPrimary = 'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-primary/40';
const btnSecondary = 'inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border bg-white px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50';
const btnSmall = 'inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-border bg-white px-3 text-[13px] font-semibold text-primary transition-colors hover:bg-muted/60';
const btnSmallPrimary = 'inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-[13px] font-semibold text-white transition-colors hover:bg-primary/90';
const iconBtn = 'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-white text-muted-foreground transition-colors hover:bg-muted/60 hover:text-primary';
const iconBtnDanger = 'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-white text-muted-foreground transition-colors hover:border-destructive/30 hover:bg-destructive/10 hover:text-destructive';
const chipBase = 'inline-flex h-6 max-w-full items-center truncate rounded-md px-2.5 text-xs font-semibold';
const sectionTitle = 'text-[13px] font-semibold uppercase tracking-wide text-muted-foreground';

const isActiveStatus = (status: unknown) => !status || status === 'active';

const toAssetUrl = (url?: string | null) =>
  url ? (url.startsWith('http') ? url : `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`) : '';

// Credit Card and Personal Loan are no longer managed on this page (UI only; DB rows are untouched).
const normalizeLabel = (val: unknown) => String(val ?? '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
const isPersonalLoanSubcategory = (val: unknown) => {
  const v = normalizeLabel(val);
  return v === 'pl' || v.includes('personal loan');
};
const isRemovedProductType = (p: any) =>
  normalizeLabel(p?.category) === 'credit card' || isPersonalLoanSubcategory(p?.subcategory);

/** Bank logo in a fixed square box; falls back to the bank's initials. */
// Uploaded logos live on the production server's disk; a local backend usually doesn't have the files,
// so a logo that fails to load is tried once more from there before falling back to initials.
const LOGO_FALLBACK_ORIGIN = import.meta.env.VITE_LOGO_FALLBACK_ORIGIN || 'https://appbackend.finonest.com';

function BankLogo({ url, name, size = 'md' }: { url?: string | null; name?: string | null; size?: 'md' | 'lg' }) {
  const [attempt, setAttempt] = useState(0);
  const primary = toAssetUrl(url);
  const fallback = url && !url.startsWith('http') ? `${LOGO_FALLBACK_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}` : '';
  const src = attempt === 0 ? primary : attempt === 1 && fallback && fallback !== primary ? fallback : '';
  const box = size === 'lg' ? 'h-12 w-12' : 'h-11 w-11';
  return (
    <div className={`${box} flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white`}>
      {src ? (
        <img src={src} alt={name || 'Bank'} className="h-full w-full object-contain p-1" onError={() => setAttempt(a => a + 1)} />
      ) : (
        <span className="text-xs font-bold text-primary">{(name || 'BK').substring(0, 2).toUpperCase()}</span>
      )}
    </div>
  );
}

/** Active / Inactive pill; clicking it toggles the status. Fixed width so rows line up. */
function StatusPill({ status, onClick }: { status: unknown; onClick?: () => void }) {
  const active = isActiveStatus(status);
  return (
    <button
      type="button"
      onClick={onClick}
      title={active ? 'Active — click to set Inactive' : 'Inactive — click to set Active'}
      className={`inline-flex h-8 w-[92px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${active
        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
        : 'bg-muted text-muted-foreground hover:bg-secondary'
        }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-emerald-700' : 'bg-muted-foreground/70'}`} />
      {active ? 'Active' : 'Inactive'}
    </button>
  );
}

/** Category + subcategory chips. */
function ProductChips({ product }: { product: any }) {
  const showSub = product.subcategory && product.subcategory.trim().toLowerCase() !== (product.category || '').trim().toLowerCase();
  return (
    <>
      {product.category && <span className={`${chipBase} bg-primary/10 text-primary`}>{product.category}</span>}
      {showSub && <span className={`${chipBase} bg-muted text-foreground`}>{product.subcategory}</span>}
    </>
  );
}

// Label + field row of the Add / Edit form — defined outside the component to prevent remount on every render
function Row({ label, hint, children, alignTop = false }: { n?: number; label: string; hint?: string; children: React.ReactNode; alignTop?: boolean }) {
  return (
    <div className={`flex flex-col gap-2 sm:flex-row sm:gap-4 ${alignTop ? 'sm:items-start' : 'sm:items-center'}`}>
      <div className={`w-full shrink-0 sm:w-[168px] ${alignTop ? 'sm:pt-3' : ''}`}>
        <span className="block whitespace-pre-line text-[13px] font-semibold leading-snug text-foreground">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-muted-foreground/70">{hint}</span>}
      </div>
      <div className="w-full min-w-0 sm:flex-1">{children}</div>
    </div>
  );
}

interface CustomDropdownProps {
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
  disabled?: boolean;
  searchable?: boolean;
}

function CustomDropdown({ value, onChange, options, placeholder, disabled = false, searchable = true }: CustomDropdownProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (open && searchable && searchInputRef.current) {
      searchInputRef.current.focus();
    }
    if (!open) {
      setSearchQuery('');
    }
  }, [open, searchable]);

  const selectedOption = options.find(o => o.value === value);

  const filteredOptions = options.filter(opt =>
    opt.label.toLowerCase().includes(searchQuery.toLowerCase().trim())
  );

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen(prev => !prev)}
        className={`flex h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm outline-none transition-colors ${disabled
          ? 'cursor-not-allowed border-border bg-muted/40'
          : `cursor-pointer bg-white hover:bg-muted/30 ${open ? 'border-primary ring-2 ring-primary/15' : 'border-border'}`
          }`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className={`truncate ${selectedOption ? 'font-medium text-foreground' : 'text-muted-foreground/70'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {disabled && (
            <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-md bg-primary/10 px-1.5 text-[11px] font-semibold text-primary">
              <Lock size={10} />
              Locked
            </span>
          )}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180 text-primary' : ''}`} />
      </button>

      {open && !disabled && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 flex max-h-64 flex-col overflow-hidden rounded-lg border border-border bg-white shadow-[0_12px_32px_-12px_hsl(var(--foreground)/0.3)]">
          {searchable && (
            <div className="sticky top-0 z-10 border-b border-border bg-white p-2">
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground/70" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search..."
                  className="h-9 w-full rounded-md border border-border bg-white pl-8 pr-2.5 text-[13px] text-foreground outline-none placeholder:text-muted-foreground/70 focus:border-primary"
                  onClick={e => e.stopPropagation()}
                />
              </div>
            </div>
          )}

          <div className="max-h-52 overflow-y-auto py-1">
            <div
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className="flex h-9 cursor-pointer items-center px-3 text-[13px] text-muted-foreground/70 transition-colors hover:bg-muted/60"
            >
              {placeholder}
            </div>
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-center text-[13px] text-muted-foreground/70">
                No matching results
              </div>
            ) : (
              filteredOptions.map(opt => (
                <div
                  key={opt.value}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex h-9 cursor-pointer items-center truncate px-3 text-[13px] transition-colors ${value === opt.value
                    ? 'bg-primary/10 font-semibold text-primary'
                    : 'font-medium text-foreground hover:bg-muted/60'
                    }`}
                >
                  {opt.label}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function formatBullets(value: string): string {
  if (!value) return '';

  const lines = value.split('\n');
  const formatted = lines.map((line, idx) => {
    const cleanText = line.replace(/^[•\s\-\*]+/, '');

    if (cleanText.length > 0) {
      return `• ${cleanText}`;
    }
    if (idx < lines.length - 1 || line.startsWith('•')) {
      return '• ';
    }
    return '';
  });

  return formatted.join('\n');
}

function handleBulletKeyDown(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  currentVal: string,
  setVal: (v: string) => void
) {
  if (e.key === 'Backspace') {
    const target = e.currentTarget;
    const { selectionStart, selectionEnd } = target;
    if (selectionStart === selectionEnd) {
      const textBeforeCursor = currentVal.substring(0, selectionStart);
      if (textBeforeCursor.endsWith('\n• ') || textBeforeCursor === '• ') {
        e.preventDefault();
        const textAfterCursor = currentVal.substring(selectionEnd);
        const charsToRemove = textBeforeCursor.endsWith('\n• ') ? 3 : 2;
        const newText = textBeforeCursor.slice(0, -charsToRemove) + textAfterCursor;
        const newCursorPos = selectionStart - charsToRemove;
        setVal(newText);
        setTimeout(() => {
          target.setSelectionRange(newCursorPos, newCursorPos);
        }, 0);
      }
    }
  }
}

function AddProductModal({ onClose, onSuccess, initialBankId, productToEdit, banks: externalBanks }: { onClose: () => void; onSuccess?: () => void; initialBankId?: string; productToEdit?: any; banks?: Bank[] }) {
  const [form, setForm] = useState<AddProductForm>(() => {
    if (productToEdit) {
      const parseJson = (val: any, def: any = []) => {
        if (!val) return def;
        if (typeof val === 'object') return val;
        try { return JSON.parse(val); } catch { return def; }
      };

      const bankers = parseJson(productToEdit.bankers_data, {});
      const companyCats = parseJson(productToEdit.company_categories, []);

      return {
        ...emptyForm(),
        category: productToEdit.category || '',
        subcategory: productToEdit.subcategory || '',
        bankId: productToEdit.bank_id ? String(productToEdit.bank_id) : (initialBankId ?? ''),
        branchId: productToEdit.branch_id ? String(productToEdit.branch_id) : '',
        productName: productToEdit.product_name || '',
        bankRedirectUrl: productToEdit.bank_redirect_url || '',
        payoutSource: productToEdit.payout_source || '',
        pinCodes: productToEdit.pin_codes || '',
        companyCategories: companyCats,
        rewardTerms: productToEdit.reward_terms || '',
        recommendationPolicy: productToEdit.current_bre_policy || '',
        loginProcess: productToEdit.login_process || '',
        centralBanker: bankers.centralBanker || null,
        regionBankers: bankers.regionBankers || [],
        territoryBankers: bankers.territoryBankers || [],
      };
    }
    return {
      ...emptyForm(),
      bankId: initialBankId ?? '',
    };
  });

  const [banks, setBanks] = useState<Bank[]>(() => (externalBanks && externalBanks.length > 0 ? externalBanks : []));
  const [banksLoading, setBanksLoading] = useState(false);
  const [branches, setBranches] = useState<any[]>([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [showViewBranchModal, setShowViewBranchModal] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const pinExcelRef = useRef<HTMLInputElement>(null);
  const companyExcelRef = useRef<HTMLInputElement>(null);
  const breJsonRef = useRef<HTMLInputElement>(null);

  const handleSaveProduct = async () => {
    if (!form.category) {
      toast.error('Please select Category.');
      return;
    }
    if (form.category === 'Loan' && !form.subcategory) {
      toast.error('Please select Subcategory.');
      return;
    }
    if (!form.bankId) {
      toast.error('Please select Bank.');
      return;
    }
    if (!form.productName.trim()) {
      toast.error('Please enter Product Name.');
      return;
    }

    setSavingProduct(true);
    try {
      const formData = new FormData();
      formData.append('category', form.category);
      formData.append('subcategory', form.subcategory || '');
      formData.append('bank_id', form.bankId);
      if (form.branchId) formData.append('branch_id', form.branchId);
      formData.append('product_name', form.productName);
      if (form.bankRedirectUrl) formData.append('bank_redirect_url', form.bankRedirectUrl);
      if (form.payoutSource) formData.append('payout_source', form.payoutSource);
      if (form.pinCodes) formData.append('pin_codes', form.pinCodes);
      if (form.companyCategories && form.companyCategories.length > 0) {
        formData.append('company_categories', JSON.stringify(form.companyCategories));
      }
      if (form.rewardTerms) formData.append('reward_terms', form.rewardTerms);
      if (form.recommendationPolicy) formData.append('current_bre_policy', form.recommendationPolicy);
      if (form.loginProcess) formData.append('login_process', form.loginProcess);

      const bankersData = {
        centralBanker: form.centralBanker,
        regionBankers: form.regionBankers,
        territoryBankers: form.territoryBankers
      };
      formData.append('bankers_data', JSON.stringify(bankersData));

      const isEditing = Boolean(productToEdit?.id);
      const url = isEditing ? `${API}/products/${productToEdit.id}` : `${API}/products`;
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: authHeader().Authorization
        },
        body: formData
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(isEditing ? 'Product updated successfully!' : 'Product saved successfully!');
        if (onSuccess) onSuccess();
        onClose();
      } else {
        throw new Error(data.error || (isEditing ? 'Failed to update product' : 'Failed to save product'));
      }
    } catch (error: any) {
      console.error('Error saving product:', error);
      toast.error(error.message || 'Error saving product');
    } finally {
      setSavingProduct(false);
    }
  };

  const fetchBranches = useCallback(() => {
    if (!form.bankId) {
      setBranches([]);
      return;
    }
    setBranchesLoading(true);
    fetch(`${API}/banks/${form.bankId}/branches`, { headers: authHeader() })
      .then(r => r.json())
      .then(data => setBranches(Array.isArray(data) ? data : []))
      .catch(() => setBranches([]))
      .finally(() => setBranchesLoading(false));
  }, [form.bankId]);

  useEffect(() => {
    if (showViewBranchModal) {
      fetchBranches();
    }
  }, [showViewBranchModal, fetchBranches]);

  const downloadCompanyCategoryTemplate = () => {
    const data = [
      { 'CAT SA': 'TCS', 'CAT A': 'Infosys', 'CAT B': 'Wipro', 'CAT C': 'HCL', 'CAT D': 'Tech Mahindra', 'CAT G': 'Government' }
    ];
    void downloadWorkbook({ name: 'CompanyCategories', objects: data }, 'Company_Category_Template.xlsx');
  };

  const handleCompanyExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const data = await parseSpreadsheetFile(file);
      const categories: string[] = [];
      data.forEach(row => {
        Object.entries(row).forEach(([key, val]) => {
          if (val !== undefined && val !== null) {
            const strVal = String(val).trim();
            if (strVal) {
              const headerKey = key.trim();
              if (headerKey.toUpperCase().startsWith('CAT') || headerKey.toLowerCase().includes('category') || headerKey.toLowerCase().includes('company')) {
                categories.push(`${headerKey}: ${strVal}`);
              } else {
                categories.push(strVal);
              }
            }
          }
        });
      });
      if (categories.length > 0) {
        setForm(prev => ({
          ...prev,
          companyCategories: Array.from(new Set([...prev.companyCategories, ...categories])),
        }));
        toast.success(`Loaded ${categories.length} company categories from Excel.`);
      } else {
        toast.error('No company categories found in the uploaded file.');
      }
    } catch {
      toast.error('Failed to parse Excel file.');
    } finally {
      if (companyExcelRef.current) companyExcelRef.current.value = '';
    }
  };

  const handleBreJsonUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = evt => {
      try {
        const content = evt.target?.result as string;
        const parsed = JSON.parse(content);
        const formatted = JSON.stringify(parsed, null, 2);
        setForm(prev => ({ ...prev, recommendationPolicy: formatted }));
      } catch {
        alert('Invalid JSON file format.');
      }
    };
    reader.readAsText(file);
    if (breJsonRef.current) breJsonRef.current.value = '';
  };

  useEffect(() => {
    if (externalBanks && externalBanks.length > 0) {
      setBanks(externalBanks);
      return;
    }
    setBanksLoading(true);
    fetch(`${API}/banks`, { headers: authHeader() })
      .then(r => r.json())
      .then(data => setBanks(Array.isArray(data) ? data : []))
      .catch(() => setBanks([]))
      .finally(() => setBanksLoading(false));
  }, [externalBanks]);

  const isLenderLocked = Boolean(initialBankId && String(initialBankId).trim() !== '');

  useEffect(() => {
    if (initialBankId && banks.length > 0) {
      const matchedBank = banks.find(b => String(b.id) === String(initialBankId));
      if (matchedBank) {
        setForm(prev => ({
          ...prev,
          bankId: String(matchedBank.id),
        }));
      }
    }
  }, [initialBankId, banks]);

  // Helper: normalise category field to lowercase string array
  const getBankCats = (bank: Bank): string[] => {
    if (Array.isArray(bank.category)) return bank.category.map(c => c.toLowerCase());
    if (bank.category) return [bank.category.toLowerCase()];
    return [];
  };

  const selectedBank = banks.find(b => String(b.id) === form.bankId) ?? null;

  // Dynamically compute available categories strictly from selected lender data
  const availableCategories = useMemo(() => {
    if (!selectedBank) return [];
    const cats = getBankCats(selectedBank);
    const result: 'Loan'[] = [];
    if (cats.some(c => c === 'loan')) result.push('Loan');
    return result;
  }, [selectedBank]);

  const ALL_LOAN_SUBCATEGORIES = useMemo(() => [
    { value: 'Business Loan', label: 'Business Loan' },
    { value: 'New Car Loan', label: 'New Car Loan' },
  ], []);

  // Dynamically compute available subcategories strictly from selected lender data
  const availableSubcategories = useMemo(() => {
    if (!selectedBank || form.category !== 'Loan') return [];

    let bankSubs: string[] = [];
    if (Array.isArray(selectedBank.subcategory)) {
      bankSubs = selectedBank.subcategory.map(s => String(s).trim().toLowerCase()).filter(Boolean);
    } else if (selectedBank.subcategory && typeof selectedBank.subcategory === 'string') {
      bankSubs = [String(selectedBank.subcategory).trim().toLowerCase()].filter(Boolean);
    }

    if (bankSubs.length === 0) {
      return [];
    }

    const result: { value: string; label: string }[] = [];

    for (const bs of bankSubs) {
      if (isPersonalLoanSubcategory(bs)) continue;
      const match = ALL_LOAN_SUBCATEGORIES.find(sub => {
        const valLower = sub.value.toLowerCase();
        if (bs === valLower) return true;
        if (valLower === 'used car loan' && (bs === 'ucl' || bs.includes('used car'))) return true;
        if (valLower === 'loan against property' && (bs === 'lap' || bs.includes('property'))) return true;
        return bs.includes(valLower) || valLower.includes(bs);
      });

      if (match) {
        if (!result.some(r => r.value === match.value)) {
          result.push(match);
        }
      } else {
        const capitalized = bs.charAt(0).toUpperCase() + bs.slice(1);
        if (!result.some(r => r.value === capitalized)) {
          result.push({ value: capitalized, label: capitalized });
        }
      }
    }

    return result;
  }, [selectedBank, form.category, ALL_LOAN_SUBCATEGORIES]);

  const handleBankChange = (val: string) => {
    setForm(prev => {
      if (prev.bankId === val) return prev;
      return {
        ...prev,
        bankId: val,
        category: '',
        subcategory: '',
      };
    });
  };

  const handleCategoryChange = (val: 'Loan' | '') => {
    setForm(prev => ({
      ...prev,
      category: val,
      subcategory: '',
    }));
  };

  const handleSubcategoryChange = (val: string) => {
    setForm(prev => ({
      ...prev,
      subcategory: val,
    }));
  };

  // PIN codes — automatic 6-digit comma separation when pasting or typing
  const handlePinCodesChange = (raw: string) => {
    const isTrailingDelimiter = /[\s,]$/.test(raw);
    const cleaned = raw.replace(/,/g, ' ');
    const parts = cleaned.split(/\s+/).filter(Boolean);
    const result: string[] = [];

    for (let part of parts) {
      while (part.length >= 6) {
        result.push(part.slice(0, 6));
        part = part.slice(6);
      }
      if (part.length > 0) {
        result.push(part);
      }
    }

    let formatted = result.join(', ');
    if (isTrailingDelimiter && formatted && !formatted.endsWith(', ')) {
      formatted += ', ';
    }

    setForm(prev => ({ ...prev, pinCodes: formatted }));
  };

  // Company categories
  const addCompanyCategory = () => {
    const val = form.companyCategoryInput.trim();
    if (!val) return;
    setForm(prev => ({
      ...prev,
      companyCategories: [...prev.companyCategories, val],
      companyCategoryInput: '',
    }));
  };

  const removeCompanyCategory = (idx: number) =>
    setForm(prev => ({ ...prev, companyCategories: prev.companyCategories.filter((_, i) => i !== idx) }));

  const isLoan = form.category === 'Loan';
  const isNewCarLoan = isLoan && form.subcategory === 'New Car Loan';

  const hasCategoryOptions = availableCategories.length > 0;
  const isCategoryComplete = hasCategoryOptions && form.category !== '';

  const hasSubcategoryOptions = availableSubcategories.length > 0;
  const isSubcategoryComplete = isLoan && hasSubcategoryOptions && form.subcategory !== '';

  // Step 0: Lender selection complete (requires valid Category & Subcategory selection)
  const step0_LenderSelected = form.bankId !== '' && isCategoryComplete && isSubcategoryComplete;

  // Show all remaining applicable product fields together at once after step0_LenderSelected is true
  const showProductName = step0_LenderSelected;

  const showProcessType = false;

  const showBankRedirectUrl = step0_LenderSelected && isLoan && !isNewCarLoan && form.processType === 'digital';
  const showUclDocumentFlow = step0_LenderSelected && isLoan && !isNewCarLoan && form.processType === 'offline';

  // UCL Required Document list
  const uclDocList = [
    { key: 'aadhar_front', label: 'Aadhar Front', required: true },
    { key: 'aadhar_back', label: 'Aadhar Back', required: true },
    { key: 'pan_card', label: 'PAN Card', required: true },
    { key: 'rc_front', label: 'RC (Registration Certificate) Front', required: true },
    { key: 'rc_back', label: 'RC Back', required: true },
    { key: 'bank_statement', label: 'Bank Statement (6 Months)', required: false },
    { key: 'loan_statement', label: 'Loan Account Statement (1 Year)', required: false },
    { key: 'valuation_report', label: 'Vehicle Valuation Report', required: false },
    { key: 'insurance_copy', label: 'Insurance Policy Copy', required: false },
    { key: 'noc_form', label: 'Form 29 / Form 30 / NOC', required: false },
  ];

  const requiredUclDocs = uclDocList.filter(doc => doc.required);
  const isUclDocsCompleted = requiredUclDocs.every(doc => Boolean(form.uclDocuments[doc.key]));

  const showPayoutAndPincodes = step0_LenderSelected;
  const showLoanLoginProcess = step0_LenderSelected && isLoan && !isNewCarLoan;

  const showFinalPolicyFields = step0_LenderSelected;



  const handleAddCentralBanker = () => {
    if (!form.centralBankerNameInput.trim()) return;
    setForm(prev => ({
      ...prev,
      centralBanker: {
        id: String(Date.now()),
        name: prev.centralBankerNameInput.trim(),
        contact: prev.centralBankerContactInput.trim(),
      },
      centralBankerNameInput: '',
      centralBankerContactInput: '',
    }));
  };

  const handleAddRegionBanker = () => {
    if (!form.regionBankerNameInput.trim() || !form.regionNameInput.trim()) return;
    setForm(prev => ({
      ...prev,
      regionBankers: [
        ...prev.regionBankers,
        {
          id: String(Date.now()),
          name: prev.regionBankerNameInput.trim(),
          contact: prev.regionBankerContactInput.trim(),
          region: prev.regionNameInput.trim(),
        },
      ],
      regionBankerNameInput: '',
      regionBankerContactInput: '',
      regionNameInput: '',
    }));
  };

  const handleAddTerritoryBanker = () => {
    if (!form.territoryBankerNameInput.trim() || !form.territoryNameInput.trim()) return;
    setForm(prev => ({
      ...prev,
      territoryBankers: [
        ...prev.territoryBankers,
        {
          id: String(Date.now()),
          name: prev.territoryBankerNameInput.trim(),
          contact: prev.territoryBankerContactInput.trim(),
          territory: prev.territoryNameInput.trim(),
          geoLimit: prev.territoryGeoLimitInput.trim(),
        },
      ],
      territoryBankerNameInput: '',
      territoryBankerContactInput: '',
      territoryNameInput: '',
      territoryGeoLimitInput: '',
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-3 pb-20 backdrop-blur-[2px] sm:p-4">
      <div className="flex max-h-[86vh] w-full max-w-[760px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[90vh]">
        {/* Header */}
        <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border px-5 sm:px-6">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold text-foreground">{productToEdit ? 'Edit Product' : 'Add Product'}</h2>
            <p className="truncate text-xs text-muted-foreground">{productToEdit ? productToEdit.product_name : 'Select a bank, then fill in the product details'}</p>
          </div>
          <button type="button" onClick={onClose} className={iconBtn} aria-label="Close"><X size={18} /></button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Select Bank */}
          <Row label="Select Bank" hint={isLenderLocked ? 'Locked to this lender' : 'Logo is attached automatically'}>
            <div className="flex w-full items-center gap-3">
              <div className="min-w-0 flex-1">
                {banksLoading ? (
                  <div className={`${fld} flex items-center text-muted-foreground/70`}>Loading banks…</div>
                ) : banks.length === 0 ? (
                  <div className={`${fld} flex items-center text-muted-foreground/70`}>No lenders found</div>
                ) : (
                  <CustomDropdown
                    value={form.bankId}
                    onChange={handleBankChange}
                    options={banks.map(b => ({ value: String(b.id), label: b.name }))}
                    placeholder="Select Bank"
                    disabled={isLenderLocked}
                  />
                )}
              </div>
              <BankLogo url={selectedBank?.logo_url} name={selectedBank?.name} />
            </div>
          </Row>

          {/* Category */}
          {form.bankId !== '' && (
            <Row label="Category">
              {availableCategories.length > 0 ? (
                <CustomDropdown
                  value={form.category}
                  onChange={val => handleCategoryChange(val as 'Loan' | '')}
                  options={availableCategories.map(cat => ({ value: cat, label: cat }))}
                  placeholder="Select Category"
                  searchable={false}
                />
              ) : (
                <div className="flex h-11 items-center gap-2 rounded-lg bg-destructive/10 px-3 text-[13px] font-semibold text-destructive">
                  <AlertCircle size={15} className="shrink-0" />
                  No category available for this bank
                </div>
              )}
            </Row>
          )}

          {/* Subcategory — Loan only */}
          {form.bankId !== '' && availableCategories.length > 0 && form.category === 'Loan' && (
            <Row label="Subcategory">
              {availableSubcategories.length > 0 ? (
                <CustomDropdown
                  value={form.subcategory}
                  onChange={handleSubcategoryChange}
                  options={availableSubcategories}
                  placeholder="Select Subcategory"
                  searchable={false}
                />
              ) : (
                <div className="flex h-11 items-center gap-2 rounded-lg bg-destructive/10 px-3 text-[13px] font-semibold text-destructive">
                  <AlertCircle size={15} className="shrink-0" />
                  No subcategory available for this bank
                </div>
              )}
            </Row>
          )}

          {/* Product Name */}
          {showProductName && (
            <Row label="Product Name">
              <input type="text" className={fld} placeholder="Enter Product Name" value={form.productName} onChange={e => setForm(prev => ({ ...prev, productName: e.target.value }))} />
            </Row>
          )}

          {/* Process Type (Loan) */}
          {showProcessType && (
            <Row label="Process Type">
              <div className="flex h-11 items-center gap-6">
                {(['digital', 'offline'] as const).map(type => (
                  <label key={type} className="flex cursor-pointer select-none items-center gap-2 text-sm text-foreground">
                    <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${form.processType === type ? 'border-primary' : 'border-primary/30'}`}>
                      {form.processType === type && <span className="block h-2 w-2 rounded-full bg-primary" />}
                    </span>
                    <input type="radio" className="sr-only" name="processType" value={type} checked={form.processType === type} onChange={() => setForm(prev => ({ ...prev, processType: type }))} />
                    {type === 'digital' ? 'Digital Process' : 'Offline Process'}
                  </label>
                ))}
              </div>
            </Row>
          )}

          {/* Bank Redirect URL (Digital Process) */}
          {showBankRedirectUrl && (
            <Row label="Bank Redirect URL" hint="Lead ID placement is preset" alignTop>
              <input type="url" className={fld} placeholder="https://bank.com/apply?lead_id={LEAD_ID}" value={form.bankRedirectUrl} onChange={e => setForm(prev => ({ ...prev, bankRedirectUrl: e.target.value }))} />
            </Row>
          )}

          {/* UCL Document Flow UI (Offline Process) */}
          {showUclDocumentFlow && (
            <Row n={6} label={"Used Car Loan (UCL)\nDocument Flow"} alignTop>
              <div className="p-4 bg-white border border-gray-200 rounded-xl space-y-4 shadow-xs">
                {/* Header status bar */}
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <Shield size={16} className="text-primary" />
                    <span className="text-xs font-bold text-foreground uppercase tracking-wider">
                      UCL Document Checklist
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1.5 ${isUclDocsCompleted
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-amber-50 text-amber-700 border-amber-300'
                      }`}
                  >
                    {isUclDocsCompleted ? (
                      <>
                        <CheckCircle size={12} />
                        Completed ({requiredUclDocs.filter(d => Boolean(form.uclDocuments[d.key])).length}/{requiredUclDocs.length} Required)
                      </>
                    ) : (
                      <>
                        <AlertCircle size={12} />
                        Incomplete ({requiredUclDocs.filter(d => Boolean(form.uclDocuments[d.key])).length}/{requiredUclDocs.length} Required)
                      </>
                    )}
                  </span>
                </div>

                {!isUclDocsCompleted && (
                  <p className="text-[11px] text-amber-700 font-medium bg-amber-50 border border-amber-200/80 rounded-lg p-2.5 flex items-center gap-1.5 leading-snug">
                    <AlertCircle size={14} className="shrink-0 text-amber-600" />
                    Upload all mandatory documents marked with (<span className="text-red-500 font-bold">*</span>) to complete the flow.
                  </p>
                )}

                {/* Section 1: Required Documents */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-red-600 flex items-center gap-1 uppercase tracking-wide">
                      <span>Required Documents</span>
                      <span className="text-red-500 font-bold">*</span>
                    </h4>
                    <span className="text-[10px] text-gray-500 font-semibold">
                      {requiredUclDocs.filter(d => Boolean(form.uclDocuments[d.key])).length} of {requiredUclDocs.length} uploaded
                    </span>
                  </div>
                  <div className="bg-red-50/20 border border-red-100 rounded-xl divide-y divide-red-100/60 px-3">
                    {requiredUclDocs.map((doc, idx) => {
                      const docVal = form.uclDocuments[doc.key];
                      const isUploaded = Boolean(docVal);
                      const fileName = docVal instanceof File ? docVal.name : null;

                      return (
                        <div key={doc.key} className="flex items-center justify-between py-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <span className="font-semibold text-gray-400 shrink-0">{idx + 1}.</span>
                            <span className="font-semibold text-foreground truncate">
                              {doc.label} <span className="text-red-500 font-bold ml-0.5">*</span>
                            </span>
                            {fileName && (
                              <span className="text-[10px] text-emerald-600 font-semibold truncate max-w-[150px]">
                                ({fileName})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isUploaded && (
                              <button
                                type="button"
                                onClick={() => {
                                  setForm(prev => {
                                    const updatedDocs = { ...prev.uclDocuments };
                                    delete updatedDocs[doc.key];
                                    return { ...prev, uclDocuments: updatedDocs };
                                  });
                                }}
                                className="p-1 text-red-500 hover:text-red-700 hover:bg-red-100 rounded transition-colors"
                                title="Remove File"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                            <label
                              className={`cursor-pointer px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 ${isUploaded
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                : 'bg-white text-primary border-primary/40 hover:bg-muted/60 shadow-xs'
                                }`}
                            >
                              <Upload size={11} />
                              {isUploaded ? 'Uploaded ✓' : 'Upload File'}
                              <input
                                type="file"
                                className="hidden"
                                accept="image/*,.pdf"
                                onChange={e => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    setForm(prev => ({
                                      ...prev,
                                      uclDocuments: { ...prev.uclDocuments, [doc.key]: file },
                                    }));
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: Optional Documents */}
                <div className="space-y-2 pt-2 border-t border-gray-100">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-gray-600 flex items-center gap-1 uppercase tracking-wide">
                      <span>Optional Documents</span>
                      <span className="text-[10px] text-gray-400 font-normal normal-case">(Optional)</span>
                    </h4>
                  </div>
                  <div className="bg-gray-50/40 border border-gray-200 rounded-xl divide-y divide-gray-100 px-3">
                    {uclDocList
                      .filter(doc => !doc.required)
                      .map((doc, idx) => {
                        const docVal = form.uclDocuments[doc.key];
                        const isUploaded = Boolean(docVal);
                        const fileName = docVal instanceof File ? docVal.name : null;

                        return (
                          <div key={doc.key} className="flex items-center justify-between py-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              <span className="font-semibold text-gray-400 shrink-0">{idx + 1}.</span>
                              <span className="font-medium text-foreground truncate">{doc.label}</span>
                              <span className="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded shrink-0">
                                Optional
                              </span>
                              {fileName && (
                                <span className="text-[10px] text-emerald-600 font-semibold truncate max-w-[150px]">
                                  ({fileName})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isUploaded && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setForm(prev => {
                                      const updatedDocs = { ...prev.uclDocuments };
                                      delete updatedDocs[doc.key];
                                      return { ...prev, uclDocuments: updatedDocs };
                                    });
                                  }}
                                  className="p-1 text-red-500 hover:text-red-700 hover:bg-red-100 rounded transition-colors"
                                  title="Remove File"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                              <label
                                className={`cursor-pointer px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all flex items-center gap-1 ${isUploaded
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                  : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50 shadow-xs'
                                  }`}
                              >
                                <Upload size={11} />
                                {isUploaded ? 'Uploaded ✓' : 'Upload File'}
                                <input
                                  type="file"
                                  className="hidden"
                                  accept="image/*,.pdf"
                                  onChange={e => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      setForm(prev => ({
                                        ...prev,
                                        uclDocuments: { ...prev.uclDocuments, [doc.key]: file },
                                      }));
                                    }
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            </Row>
          )}

          {/* Payout Source, Serviceable PIN Codes & Company Category */}
          {showPayoutAndPincodes && (
            <>
              <Row label="Payout Source" hint="DSA Code">
                <input
                  type="text"
                  className={fld}
                  placeholder="Enter DSA Code / Payout Source"
                  value={form.payoutSource}
                  onChange={e => setForm(prev => ({ ...prev, payoutSource: e.target.value }))}
                />
              </Row>

              <Row label="Serviceable Pin Codes" hint="Optional" alignTop>
                <div className="space-y-2">
                  <label htmlFor="pincode-excel-upload" className={`${btnSmall} w-fit`}>
                    <Upload size={14} /> Import Excel
                  </label>
                  <input ref={pinExcelRef} id="pincode-excel-upload" type="file" accept=".xlsx,.xls,.csv" className="hidden" />
                  <textarea
                    className={txtArea}
                    rows={3}
                    placeholder={"Paste or type pincodes here...\n(Pressing Space or typing 6 digits auto adds comma)"}
                    value={form.pinCodes}
                    onChange={e => handlePinCodesChange(e.target.value)}
                  />
                </div>
              </Row>

              {!(isLoan && (form.subcategory === 'Business Loan' || isNewCarLoan)) && (
                <Row label="Company Categories" hint="Optional" alignTop>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor="company-excel-upload" className={btnSmall}>
                        <Upload size={14} /> Upload Excel
                      </label>
                      <input
                        ref={companyExcelRef}
                        id="company-excel-upload"
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        className="hidden"
                        onChange={handleCompanyExcelUpload}
                      />
                      <button type="button" onClick={downloadCompanyCategoryTemplate} className={`${btnSmall} text-muted-foreground`}>
                        <Download size={14} /> Template
                      </button>
                    </div>
                    {form.companyCategories.length > 0 && (
                      <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border bg-muted/40 p-2">
                        {form.companyCategories.slice(0, 100).map((cat, i) => (
                          <span key={i} className="inline-flex h-7 items-center gap-1.5 rounded-md bg-primary/10 px-2.5 text-xs font-semibold text-primary">
                            {cat}
                            <button type="button" onClick={() => removeCompanyCategory(i)} className="cursor-pointer transition-colors hover:text-destructive" aria-label={`Remove ${cat}`}>
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                        {form.companyCategories.length > 100 && (
                          <span className="inline-flex h-7 items-center rounded-md bg-muted px-2.5 text-xs font-semibold text-muted-foreground">
                            +{form.companyCategories.length - 100} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </Row>
              )}
            </>
          )}

          {/* Loan Login Process */}
          {showLoanLoginProcess && (
            <Row label="Login Process">
              <CustomDropdown
                value={form.loginProcess}
                onChange={val => setForm(prev => ({ ...prev, loginProcess: val }))}
                options={[
                  { value: 'centrally', label: 'Centrally' },
                  { value: 'region', label: 'Region' },
                  { value: 'territory', label: 'Territory' },
                ]}
                placeholder="Select Login Process"
                searchable={false}
              />
            </Row>
          )}

          {/* Reward Terms & Conditions | BRE Policy */}
          {showFinalPolicyFields && (
            <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex h-9 items-center">
                  <label className="text-[13px] font-semibold text-foreground">Reward Terms &amp; Conditions</label>
                </div>
                <textarea
                  className={`${txtArea} h-32`}
                  placeholder={"• Reward terms\n• Rewards conditions"}
                  value={form.rewardTerms}
                  onKeyDown={e => handleBulletKeyDown(e, form.rewardTerms, val => setForm(prev => ({ ...prev, rewardTerms: val })))}
                  onChange={e => {
                    const formatted = formatBullets(e.target.value);
                    setForm(prev => ({ ...prev, rewardTerms: formatted }));
                  }}
                />
              </div>

              <div className="space-y-2">
                <div className="flex h-9 items-center justify-between gap-2">
                  <label className="text-[13px] font-semibold text-foreground">BRE Policy</label>
                  <label htmlFor="bre-json-upload" className={btnSmall}>
                    <Upload size={14} /> Upload JSON
                  </label>
                  <input ref={breJsonRef} id="bre-json-upload" type="file" accept=".json" className="hidden" onChange={handleBreJsonUpload} />
                </div>
                <textarea
                  className={`${txtArea} h-32 font-mono text-xs`}
                  placeholder={'{\n  "rule": "value"\n}'}
                  value={form.recommendationPolicy}
                  onChange={e => setForm(prev => ({ ...prev, recommendationPolicy: e.target.value }))}
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex h-[72px] shrink-0 items-center justify-end gap-3 border-t border-border bg-white px-5 sm:px-6">
          <button type="button" onClick={onClose} className={`${btnSecondary} w-[120px]`}>
            Cancel
          </button>
          <button type="button" disabled={savingProduct} onClick={handleSaveProduct} className={`${btnPrimary} w-[160px]`}>
            {savingProduct ? (productToEdit ? 'Updating…' : 'Saving…') : (productToEdit ? 'Update Product' : 'Save Product')}
          </button>
        </div>
      </div>

      {showViewBranchModal && form.bankId && (
        <BranchFormTable
          branch={{ bank_id: Number(form.bankId) }}
          banks={banks}
          onClose={() => setShowViewBranchModal(false)}
          onSuccess={() => {
            setShowViewBranchModal(false);
            fetchBranches();
          }}
          selectedSubcategory={form.productName ? `${form.productName} (${form.subcategory || form.category})` : (form.subcategory || form.category)}
          showExcelActions={true}
        />
      )}
    </div>
  );
}

function InfoItem({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`min-w-0 rounded-lg border border-border bg-muted/40 px-3.5 py-3 ${wide ? 'sm:col-span-2' : ''}`}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="mt-1 break-words text-sm font-semibold text-foreground">{children}</div>
    </div>
  );
}

function ViewProductModal({ product, banks, onClose, onToggleStatus, onEditProduct }: { product: any; banks: Bank[]; onClose: () => void; onToggleStatus?: (p: any) => void; onEditProduct?: (p: any) => void }) {
  const [showBranchTable, setShowBranchTable] = useState(false);
  if (!product) return null;

  // Parse JSON fields safely
  const parseJson = (val: any, defaultVal: any = []) => {
    if (!val) return defaultVal;
    if (typeof val === 'object') return val;
    try {
      return JSON.parse(val);
    } catch {
      return defaultVal;
    }
  };

  const bankersData = parseJson(product.bankers_data, {});
  const regionBankers: any[] = Array.isArray(bankersData.regionBankers) ? bankersData.regionBankers : [];
  const territoryBankers: any[] = Array.isArray(bankersData.territoryBankers) ? bankersData.territoryBankers : [];
  const hasCentralBanker = Boolean(bankersData.centralBanker && bankersData.centralBanker.name);
  const hasBankers = hasCentralBanker || regionBankers.length > 0 || territoryBankers.length > 0;
  const active = isActiveStatus(product.status);

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-foreground/50 p-3 pb-20 backdrop-blur-[2px] sm:p-4">
      <div className="flex max-h-[86vh] w-full max-w-[760px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[90vh]">
        {/* Header */}
        <div className="shrink-0 border-b border-border px-5 py-4 sm:px-6">
          <div className="flex items-start gap-3">
            <BankLogo url={product.bank_logo_url} name={product.bank_name} size="lg" />
            <div className="min-w-0 flex-1">
              <h3 className="break-words text-lg font-semibold leading-snug text-foreground">{product.product_name}</h3>
              <p className="truncate text-[13px] text-muted-foreground">{product.bank_name || 'Bank'}</p>
            </div>
            <button type="button" onClick={onClose} className={iconBtn} aria-label="Close"><X size={18} /></button>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusPill status={product.status} onClick={() => onToggleStatus && onToggleStatus(product)} />
              <ProductChips product={product} />
            </div>
            <div className="flex items-center gap-2">
              {onEditProduct && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditProduct(product);
                  }}
                  className={btnSmall}
                >
                  <Pencil size={14} /> Edit
                </button>
              )}
              <button type="button" onClick={() => setShowBranchTable(true)} className={btnSmallPrimary}>
                <Building2 size={14} /> View Branch
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          <section className="space-y-2.5">
            <h4 className={sectionTitle}>Details</h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <InfoItem label="Category">{product.category || 'N/A'}</InfoItem>
              <InfoItem label="Subcategory">{product.subcategory || 'N/A'}</InfoItem>
              <InfoItem label="Payout Source">{product.payout_source || 'N/A'}</InfoItem>
              <InfoItem label="Version">v{product.version || 1}</InfoItem>
              {product.category === 'Loan' && product.login_process && (
                <InfoItem label="Login Process"><span className="capitalize">{product.login_process}</span></InfoItem>
              )}
              {product.bank_redirect_url && (
                <InfoItem label="Redirect URL" wide>
                  <a href={product.bank_redirect_url} target="_blank" rel="noreferrer" className="break-all text-primary hover:underline">
                    {product.bank_redirect_url}
                  </a>
                </InfoItem>
              )}
            </div>
          </section>

          {product.reward_terms && (
            <section className="space-y-2.5">
              <h4 className={sectionTitle}>Reward Terms &amp; Conditions</h4>
              <p className="whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 px-3.5 py-3 text-[13px] leading-relaxed text-foreground">
                {product.reward_terms}
              </p>
            </section>
          )}

          {product.category === 'Loan' && hasBankers && (
            <section className="space-y-2.5">
              <h4 className={sectionTitle}>Bankers</h4>
              <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
                {hasCentralBanker && (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-3 text-[13px]">
                    <span className="min-w-0 break-words font-semibold text-foreground">
                      {bankersData.centralBanker.name}
                      {bankersData.centralBanker.contact && <span className="font-normal text-muted-foreground"> · {bankersData.centralBanker.contact}</span>}
                    </span>
                    <span className={`${chipBase} shrink-0 bg-primary/10 text-primary`}>Central</span>
                  </div>
                )}
                {regionBankers.map((b: any, i: number) => (
                  <div key={`r-${i}`} className="flex items-center justify-between gap-3 px-3.5 py-3 text-[13px]">
                    <span className="min-w-0 break-words font-semibold text-foreground">
                      {b.name}
                      {b.contact && <span className="font-normal text-muted-foreground"> · {b.contact}</span>}
                    </span>
                    <span className={`${chipBase} shrink-0 bg-muted text-foreground`}>Region: {b.region}</span>
                  </div>
                ))}
                {territoryBankers.map((b: any, i: number) => (
                  <div key={`t-${i}`} className="flex items-center justify-between gap-3 px-3.5 py-3 text-[13px]">
                    <span className="min-w-0 break-words font-semibold text-foreground">
                      {b.name}
                      {b.contact && <span className="font-normal text-muted-foreground"> · {b.contact}</span>}
                    </span>
                    <span className={`${chipBase} shrink-0 bg-muted text-foreground`}>
                      {b.territory}{b.geoLimit ? ` · ${b.geoLimit} km` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {product.current_bre_policy && (
            <section className="space-y-2.5">
              <h4 className={sectionTitle}>BRE Policy</h4>
              <pre className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 px-3.5 py-3 font-mono text-xs leading-relaxed text-foreground">
                {product.current_bre_policy}
              </pre>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex h-[72px] shrink-0 items-center justify-between gap-3 border-t border-border bg-white px-5 sm:px-6">
          <button
            type="button"
            onClick={() => onToggleStatus && onToggleStatus(product)}
            className={`${btnSecondary} px-4 ${active ? 'text-destructive hover:bg-destructive/10' : 'text-emerald-700 hover:bg-emerald-50'}`}
          >
            {active ? 'Set Inactive' : 'Set Active'}
          </button>
          <button type="button" onClick={onClose} className={`${btnSecondary} w-[120px]`}>
            Close
          </button>
        </div>
      </div>

      {showBranchTable && (
        <BranchFormTable
          branch={{ bank_id: Number(product.bank_id) }}
          banks={banks}
          onClose={() => setShowBranchTable(false)}
          onSuccess={() => {
            setShowBranchTable(false);
            toast.success('Branch details updated');
          }}
          selectedSubcategory={product.subcategory}
          showExcelActions={true}
          productId={product.id}
        />
      )}
    </div>
  );
}

export default function ProductManagement() {
  const location = useLocation();
  const incomingBankId = (location.state as any)?.bankId ? String((location.state as any).bankId) : '';
  const [lenderName, setLenderName] = useState<string>(() => (location.state as any)?.bankName ? String((location.state as any).bankName) : '');

  const [banks, setBanks] = useState<Bank[]>([]);

  useEffect(() => {
    fetch(`${API}/banks`, { headers: authHeader() })
      .then(r => r.json())
      .then(data => setBanks(Array.isArray(data) ? data : []))
      .catch(() => setBanks([]));
  }, []);

  useEffect(() => {
    if (incomingBankId && !lenderName) {
      fetch(`${API}/banks`, { headers: authHeader() })
        .then(r => r.json())
        .then(data => {
          if (Array.isArray(data)) {
            const found = data.find((b: any) => String(b.id) === incomingBankId);
            if (found?.name) setLenderName(found.name);
          }
        })
        .catch(() => { });
    }
  }, [incomingBankId, lenderName]);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterLender, setFilterLender] = useState<string>(() => incomingBankId || 'all');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedProductForView, setSelectedProductForView] = useState<any | null>(null);
  const [productToEdit, setProductToEdit] = useState<any | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  const formatCreatedDate = (dateVal: any) => {
    if (!dateVal) return 'N/A';
    try {
      if (typeof dateVal === 'number') {
        const d = new Date(dateVal);
        if (!isNaN(d.getTime())) return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      }
      let str = String(dateVal).trim();
      if (str.includes(' ') && !str.includes('T')) {
        str = str.replace(' ', 'T');
      }
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      }
      return 'N/A';
    } catch {
      return 'N/A';
    }
  };

  const getDisplayCommission = (p: any) => {
    const payout = p.payout_amount ?? p.dsa_payout ?? p.base_payout ?? p.commission ?? p.dsa_commission;
    if (payout !== undefined && payout !== null && payout !== '') {
      const num = Number(payout);
      if (!isNaN(num) && num > 0) {
        return `₹${num.toLocaleString('en-IN')}`;
      }
      if (String(payout).startsWith('₹')) return String(payout);
      return `₹${payout}`;
    }
    return '₹0';
  };

  const [products, setProducts] = useState<any[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const fetchProducts = useCallback((showLoader = true) => {
    if (showLoader) setLoadingProducts(true);
    fetch(`${API}/products`, { headers: authHeader() })
      .then(r => r.json())
      .then(data => {
        if (data.success && Array.isArray(data.data)) {
          setProducts(data.data);
        } else if (Array.isArray(data)) {
          setProducts(data);
        } else {
          setProducts([]);
        }
      })
      .catch(() => setProducts([]))
      .finally(() => {
        if (showLoader) setLoadingProducts(false);
      });
  }, []);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  const handleToggleStatus = async (product: any) => {
    const currentStatus = product.status || 'active';
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';

    // Optimistic UI update: instantly update state without screen loading flicker
    setProducts(prev => prev.map(p => p.id === product.id ? { ...p, status: newStatus } : p));
    if (selectedProductForView && selectedProductForView.id === product.id) {
      setSelectedProductForView({ ...selectedProductForView, status: newStatus });
    }

    try {
      const res = await fetch(`${API}/products/${product.id}`, {
        method: 'PUT',
        headers: {
          ...authHeader(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ status: newStatus })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(`Product status updated to ${newStatus}`);
        // Silent background sync without showing full-page loader
        fetchProducts(false);
      } else {
        // Rollback on failure
        setProducts(prev => prev.map(p => p.id === product.id ? { ...p, status: currentStatus } : p));
        if (selectedProductForView && selectedProductForView.id === product.id) {
          setSelectedProductForView({ ...selectedProductForView, status: currentStatus });
        }
        throw new Error(data.error || 'Failed to update status');
      }
    } catch (err: any) {
      // Rollback on error
      setProducts(prev => prev.map(p => p.id === product.id ? { ...p, status: currentStatus } : p));
      if (selectedProductForView && selectedProductForView.id === product.id) {
        setSelectedProductForView({ ...selectedProductForView, status: currentStatus });
      }
      toast.error(err.message || 'Error updating product status');
    }
  };

  const handleDeleteProduct = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    try {
      const res = await fetch(`${API}/products/${id}`, {
        method: 'DELETE',
        headers: authHeader()
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success('Product deleted successfully');
        fetchProducts();
      } else {
        throw new Error(data.error || 'Delete failed');
      }
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete product');
    }
  };

  const filteredProducts = useMemo(() => {
    return products.filter((p: any) => {
      if (isRemovedProductType(p)) return false;

      const matchesSearch = searchQuery === '' ||
        (p.product_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.bank_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.subcategory || '').toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType = filterType === 'all' ||
        (filterType === 'loan' && p.category === 'Loan') ||
        (p.subcategory || '').toLowerCase().replace(/\s+/g, '_').includes(filterType.toLowerCase());

      const matchesStatus = filterStatus === 'all' || (p.status || 'active') === filterStatus;

      const matchesLender = filterLender === 'all' || String(p.bank_id) === String(filterLender);

      return matchesSearch && matchesType && matchesStatus && matchesLender;
    });
  }, [products, searchQuery, filterType, filterStatus, filterLender]);

  const visibleProductCount = useMemo(() => products.filter((p: any) => !isRemovedProductType(p)).length, [products]);
  const hasActiveFilters = searchQuery !== '' || filterType !== 'all' || filterStatus !== 'all' || filterLender !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setFilterType('all');
    setFilterStatus('all');
    setFilterLender('all');
    setLenderName('');
  };

  const selectCls = 'h-11 w-full cursor-pointer appearance-none truncate rounded-lg border border-border bg-white pl-3 pr-9 text-sm font-medium text-foreground outline-none transition-colors hover:bg-muted/30 focus:border-primary focus:ring-2 focus:ring-primary/15';
  const listCols = 'lg:grid-cols-[minmax(0,1fr)_170px_110px_110px_92px_124px]';

  const renderActions = (p: any) => (
    <div className="flex items-center gap-2 lg:justify-end">
      <button type="button" onClick={() => setSelectedProductForView(p)} className={iconBtn} title="View Product" aria-label="View Product">
        <Eye size={16} />
      </button>
      <button type="button" onClick={() => setProductToEdit(p)} className={iconBtn} title="Edit Product" aria-label="Edit Product">
        <Pencil size={16} />
      </button>
      <button type="button" onClick={() => handleDeleteProduct(p.id)} className={iconBtnDanger} title="Delete Product" aria-label="Delete Product">
        <Trash2 size={16} />
      </button>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[1180px] space-y-5 pb-10 text-foreground">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-bold leading-tight">
            Product Management
            {lenderName && <span className="font-semibold text-muted-foreground"> — {lenderName}</span>}
          </h1>
          <p className="text-sm text-muted-foreground">
            {loadingProducts
              ? 'Loading products…'
              : hasActiveFilters
                ? `Showing ${filteredProducts.length} of ${visibleProductCount} products`
                : `${visibleProductCount} ${visibleProductCount === 1 ? 'product' : 'products'}`}
          </p>
        </div>
        <button type="button" onClick={() => setShowAddModal(true)} className={`${btnPrimary} w-full sm:w-auto`}>
          <Plus size={16} />
          Add Product
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-white p-3 sm:p-4 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/70" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search product, bank or subcategory"
            className={`${fld} pl-9`}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:flex lg:shrink-0">
          <div className="relative lg:w-[190px]">
            <select
              value={filterLender}
              onChange={e => {
                const val = e.target.value;
                setFilterLender(val);
                if (val === 'all') {
                  setLenderName('');
                } else {
                  const found = banks.find(b => String(b.id) === String(val));
                  if (found) setLenderName(found.name);
                }
              }}
              className={selectCls}
              aria-label="Filter by lender"
            >
              <option value="all">All Lenders</option>
              {banks.map(b => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          </div>

          <div className="relative lg:w-[170px]">
            <select value={filterType} onChange={e => setFilterType(e.target.value)} className={selectCls} aria-label="Filter by type">
              <option value="all">All Types</option>
              <option value="loan">Loan</option>
              <option value="business_loan">Business Loan</option>
              <option value="new_car_loan">New Car Loan</option>
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          </div>

          <div className="relative lg:w-[150px]">
            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className={selectCls} aria-label="Filter by status">
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 lg:justify-start">
          {hasActiveFilters ? (
            <button type="button" onClick={clearFilters} className="h-11 cursor-pointer px-1 text-[13px] font-semibold text-primary hover:underline lg:hidden">
              Clear filters
            </button>
          ) : <span className="lg:hidden" />}
          <div className="flex h-11 shrink-0 items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-md transition-colors ${viewMode === 'list' ? 'bg-white text-primary shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
              title="List view"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
            >
              <LayoutList size={16} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-md transition-colors ${viewMode === 'grid' ? 'bg-white text-primary shadow-xs' : 'text-muted-foreground hover:text-foreground'}`}
              title="Grid view"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
            >
              <LayoutGrid size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Products */}
      {loadingProducts ? (
        <div className="flex h-[240px] items-center justify-center gap-2 rounded-xl border border-border bg-white text-sm text-muted-foreground">
          <Loader2 size={16} className="animate-spin" /> Loading products…
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-primary/30 bg-white px-4 py-14 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <PackageSearch size={28} />
          </div>
          <h3 className="text-lg font-semibold">No products found</h3>
          <p className="mt-1 max-w-md text-[13px] text-muted-foreground">
            {hasActiveFilters
              ? 'No products match your search or filters.'
              : 'No products added yet. Add your first product to get started.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {hasActiveFilters && (
              <button type="button" onClick={clearFilters} className={btnSecondary}>
                Clear filters
              </button>
            )}
            <button type="button" onClick={() => setShowAddModal(true)} className={btnPrimary}>
              <Plus size={16} />
              Add Product
            </button>
          </div>
        </div>
      ) : viewMode === 'list' ? (
        <div className="overflow-hidden rounded-xl border border-border bg-white">
          <div className={`hidden h-11 items-center gap-4 border-b border-border bg-muted/40 px-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground lg:grid ${listCols}`}>
            <span>Product</span>
            <span>Bank</span>
            <span>Commission</span>
            <span>Created</span>
            <span>Status</span>
            <span className="text-right">Actions</span>
          </div>
          <div className="divide-y divide-border">
            {filteredProducts.map((p: any) => (
              <div key={p.id} className={`flex flex-col gap-3 px-4 py-4 transition-colors hover:bg-muted/30 sm:px-5 lg:grid lg:min-h-[76px] lg:items-center lg:gap-4 lg:py-3 ${listCols}`}>
                {/* Product */}
                <div className="flex min-w-0 items-center gap-3">
                  <BankLogo url={p.bank_logo_url} name={p.bank_name} />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setSelectedProductForView(p)}
                      className="block max-w-full cursor-pointer truncate text-left text-[15px] font-semibold text-foreground hover:text-primary hover:underline"
                      title={p.product_name}
                    >
                      {p.product_name}
                    </button>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <ProductChips product={p} />
                    </div>
                  </div>
                </div>

                {/* Meta: 3 columns on mobile, table cells on desktop */}
                <div className="grid grid-cols-3 gap-3 rounded-lg bg-muted/40 px-3 py-2.5 lg:contents">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-muted-foreground/70 lg:hidden">Bank</p>
                    <p className="truncate text-[13px] font-medium" title={p.bank_name}>{p.bank_name || 'N/A'}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-muted-foreground/70 lg:hidden">Commission</p>
                    <p className="truncate text-[13px] font-semibold text-emerald-700">{getDisplayCommission(p)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-muted-foreground/70 lg:hidden">Created</p>
                    <p className="truncate text-[13px] text-muted-foreground">{formatCreatedDate(p.created_at)}</p>
                  </div>
                </div>

                {/* Status + actions */}
                <div className="flex items-center justify-between gap-3 lg:contents">
                  <div><StatusPill status={p.status} onClick={() => handleToggleStatus(p)} /></div>
                  {renderActions(p)}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredProducts.map((p: any) => {
            const branchCount = Number(p.branch_count || 0);
            return (
              <div key={p.id} className="flex h-full flex-col rounded-xl border border-border bg-white p-5 transition-shadow hover:shadow-[0_10px_28px_-16px_hsl(var(--primary)/0.45)]">
                <div className="flex items-start gap-3">
                  <BankLogo url={p.bank_logo_url} name={p.bank_name} />
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setSelectedProductForView(p)}
                      className="block w-full cursor-pointer truncate text-left text-[15px] font-semibold text-foreground hover:text-primary hover:underline"
                      title={p.product_name}
                    >
                      {p.product_name}
                    </button>
                    <p className="truncate text-[13px] text-muted-foreground">{p.bank_name || 'N/A'}</p>
                  </div>
                  <span className={`${chipBase} shrink-0 bg-muted text-muted-foreground`}>v{p.version || 1}</span>
                </div>

                <div className="mt-3 flex h-6 flex-wrap gap-1.5 overflow-hidden">
                  <ProductChips product={p} />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-muted/40 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-muted-foreground/70">Commission</p>
                    <p className="truncate text-[13px] font-semibold text-emerald-700">{getDisplayCommission(p)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-muted-foreground/70">Branches</p>
                    <p className="truncate text-[13px] font-semibold" title={p.branch_name || undefined}>
                      {p.branch_name ? p.branch_name : branchCount}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-muted-foreground/70">Created</p>
                    <p className="truncate text-[13px] text-muted-foreground">{formatCreatedDate(p.created_at)}</p>
                  </div>
                </div>

                <div className="mb-4 mt-3 h-[34px] overflow-hidden">
                  {p.current_bre_policy ? (
                    <p className="line-clamp-2 break-all font-mono text-[11px] leading-[17px] text-muted-foreground">
                      <span className="font-sans font-semibold text-primary">BRE: </span>
                      {p.current_bre_policy}
                    </p>
                  ) : (
                    <p className="text-[12px] text-muted-foreground/70">No BRE policy added</p>
                  )}
                </div>

                <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-4">
                  <StatusPill status={p.status} onClick={() => handleToggleStatus(p)} />
                  {renderActions(p)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showAddModal && (
        <AddProductModal
          onClose={() => setShowAddModal(false)}
          onSuccess={fetchProducts}
          initialBankId={filterLender !== 'all' ? filterLender : incomingBankId}
          banks={banks}
        />
      )}

      {productToEdit && (
        <AddProductModal
          productToEdit={productToEdit}
          onClose={() => setProductToEdit(null)}
          onSuccess={fetchProducts}
          initialBankId={incomingBankId}
          banks={banks}
        />
      )}

      {selectedProductForView && (
        <ViewProductModal
          product={selectedProductForView}
          banks={banks}
          onClose={() => setSelectedProductForView(null)}
          onToggleStatus={handleToggleStatus}
          onEditProduct={(p) => {
            setSelectedProductForView(null);
            setProductToEdit(p);
          }}
        />
      )}
    </div>
  );
}
