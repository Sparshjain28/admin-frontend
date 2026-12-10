import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchLender, fetchBranches, fetchBranchArea, saveBranch, saveBranchArea, type LenderBranch } from './lenderApi';
import { errorText } from '@/components/serviceAreaApi';
import { EMPTY_AREA, normalizeArea, type ServiceArea } from '@/components/serviceAreaUtils';
import { productDef, subproductsOf, SUBPRODUCT_ORDER, SUBPRODUCT_LABELS, VEHICLE_CATEGORIES, type ProductKey, type SubproductKey } from './productCatalog';
import BranchContacts, { EMPTY_CONTACTS, contactErrors, type Contacts } from './BranchContacts';
import CoverageEditor from './CoverageEditor';
import { geoLimitKm } from './ProductSettings';
import {
  LenderPage, PageHeader, Panel, SectionTitle, TextField, FieldLabel, Chip, Note, Tag, PrimaryButton, SecondaryButton, Loading, Crumbs, muted,
} from './lenderUi';
import { hasIncludeArea, includeSummary, coverageSummary, coverageProblem } from './branchCoverage';

// Figma 05 / 07 / 08 / 10 / 11 · Add / Edit branch inside a product. The serviceable map area opens
// in place (Figma 06) and is saved together with the branch.

interface Props {
  lenderId: number;
  productKey: ProductKey;
  branchId: number | null;
  onBackToLenders: () => void;
  onBackToProducts: () => void;
  onDone: () => void;
}

const fromBranch = (b: LenderBranch): Contacts => ({
  sales_manager_name: b.sales_manager_name || '', sales_manager_mobile: b.sales_manager_mobile || '', sales_manager_email: b.sales_manager_email || '',
  area_sales_manager_name: b.area_sales_manager_name || '', area_sales_manager_mobile: b.area_sales_manager_mobile || '', area_sales_manager_email: b.area_sales_manager_email || '',
});

export default function BranchForm({ lenderId, productKey, branchId, onBackToLenders, onBackToProducts, onDone }: Props) {
  const def = productDef(productKey)!;
  const queryClient = useQueryClient();
  const lender = useQuery({ queryKey: ['lender', String(lenderId)], queryFn: () => fetchLender(lenderId) });
  const branchesQuery = useQuery({ queryKey: ['lender-branches', String(lenderId)], queryFn: () => fetchBranches(lenderId) });

  const [targetId, setTargetId] = useState<number | null>(branchId);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [subs, setSubs] = useState<SubproductKey[]>(def.hasSubproducts ? [] : ['purchase']);
  const [categories, setCategories] = useState<string[]>([]);
  const [geoOn, setGeoOn] = useState(true);
  const [km, setKm] = useState('50');
  const [contacts, setContacts] = useState<Contacts>(EMPTY_CONTACTS);
  const [area, setArea] = useState<ServiceArea>(EMPTY_AREA);
  const [areaDirty, setAreaDirty] = useState(false);
  const [areaLoading, setAreaLoading] = useState(false);
  const [editingArea, setEditingArea] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);

  const branches = branchesQuery.data || [];
  const current = branches.find(b => b.id === targetId) || null;
  // Branches of this lender not yet serving this product: can be added to it instead of a new one.
  const reusable = useMemo(() => branches.filter(b => subproductsOf(b.product, productKey).length === 0), [branches, productKey]);

  // Fill the form from the branch being edited (or the existing branch picked).
  useEffect(() => {
    if (!current) return;
    setName(current.branch_name || '');
    setLocation(current.location || '');
    const own = subproductsOf(current.product, productKey);
    setSubs(def.hasSubproducts ? own : ['purchase']);
    setCategories(current.vehicle_categories || []);
    const limit = geoLimitKm(current.geo_limit);
    setGeoOn(branchId ? limit > 0 : true);
    setKm(limit > 0 ? String(limit) : '50');
    setContacts(fromBranch(current));
    setAreaLoading(true);
    let cancelled = false;
    fetchBranchArea(lenderId, current.id)
      .then(d => { if (!cancelled) { setArea(normalizeArea(d.area)); setAreaDirty(false); } })
      .catch(e => toast.error(errorText(e, 'Could not load the branch map area.')))
      .finally(() => { if (!cancelled) setAreaLoading(false); });
    return () => { cancelled = true; };
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const kmValue = geoOn ? Number(km) || 0 : 0;
  const hasArea = hasIncludeArea(area);
  const problems = {
    name: !name.trim() ? 'Enter the branch name.' : null,
    location: !location.trim() ? 'Enter the branch location.' : null,
    subs: def.hasSubproducts && subs.length === 0 ? 'Select at least one subproduct.' : null,
    categories: def.hasVehicleCategories && categories.length === 0 ? 'Select at least one vehicle category.' : null,
    coverage: coverageProblem(kmValue, hasArea),
  };
  const contactProblems = contactErrors(contacts);
  const invalid = Object.values(problems).some(Boolean) || Object.keys(contactProblems).length > 0;

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

  const save = async () => {
    setShowErrors(true);
    if (invalid) { toast.error('Fix the highlighted fields first.'); return; }
    setSaving(true);
    try {
      const saved = await saveBranch(lenderId, targetId, {
        branch_name: name.trim(), location: location.trim(), state: current?.state ?? null,
        geo_limit: kmValue > 0 ? `${kmValue} km` : '', status: current?.status || 'active',
        product_key: productKey, subproducts: def.hasSubproducts ? subs : ['purchase'],
        ...(def.hasVehicleCategories ? { vehicle_categories: categories } : {}),
        ...contacts,
      });
      if (areaDirty) await saveBranchArea(lenderId, saved.id, area);
      await Promise.all(['lender-branches', 'lender-area-branches', 'lender'].map(key => queryClient.invalidateQueries({ queryKey: [key, String(lenderId)] })));
      await queryClient.invalidateQueries({ queryKey: ['lenders'] });
      toast.success(targetId ? 'Branch saved.' : `Branch added to ${def.label}.`);
      onDone();
    } catch (e) {
      toast.error(errorText(e, 'Could not save the branch.'));
    } finally {
      setSaving(false);
    }
  };

  const lenderName = lender.data?.name || 'Lender';
  const crumbs = (last: string) => <Crumbs items={[{ label: lenderName, onClick: onBackToLenders }, { label: def.label, onClick: onBackToProducts }, { label: last }]} />;

  if (branchesQuery.isLoading) return <LenderPage><Loading /></LenderPage>;
  if (branchId && !current) {
    return <LenderPage><p className="text-sm text-destructive">Branch not found.</p><SecondaryButton onClick={onDone}>Back to branches</SecondaryButton></LenderPage>;
  }

  if (editingArea) {
    const lat = Number(current?.latitude), lng = Number(current?.longitude);
    const pin = current && Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) ? { lat, lng, name: current.branch_name, radiusKm: kmValue } : null;
    return (
      <CoverageEditor
        kind="include" heading="Branch coverage" crumbs={crumbs('Serviceable area')}
        title="Select serviceable area" subtitle={`${name || 'New branch'} · ${def.label}`}
        backLabel="Back to branch" primaryLabel="Use selected areas" initial={area}
        defaultState={(current?.state || '').toLowerCase() || (/rajasthan/i.test(location) ? 'rajasthan' : '')}
        branchPin={pin} requireOne={kmValue === 0}
        testRequest={a => (current
          ? { bankId: lenderId, body: { scope: 'branch', branch_id: current.id, area: a, product_key: productKey } }
          : { bankId: lenderId, body: { scope: 'branch', area: a, product_key: productKey, branch_draft: { branch_name: name.trim() || 'New branch', geo_limit: kmValue > 0 ? `${kmValue} km` : '' } } })}
        onCancel={() => setEditingArea(false)}
        onDone={a => { setArea(a); setAreaDirty(true); setEditingArea(false); }}
      />
    );
  }

  const err = (msg: string | null) => (showErrors ? msg : null);
  return (
    <LenderPage>
      <PageHeader title={branchId ? 'Edit branch' : 'Add branch'} subtitle={crumbs(branchId ? name || 'Branch' : 'New branch')} />
      <Panel className="space-y-5">
        {!branchId && reusable.length > 0 && (
          <div className="max-w-[480px] space-y-2">
            <FieldLabel htmlFor="existing-branch">Branch</FieldLabel>
            <select id="existing-branch" value={targetId ?? ''} onChange={e => {
              const id = e.target.value ? Number(e.target.value) : null;
              setTargetId(id);
              if (id === null) { // back to a new branch: start empty again
                setName(''); setLocation(''); setSubs(def.hasSubproducts ? [] : ['purchase']); setCategories([]);
                setGeoOn(true); setKm('50'); setContacts(EMPTY_CONTACTS); setArea(EMPTY_AREA); setAreaDirty(false);
              }
            }}
              className="h-[46px] w-full rounded-lg border border-border bg-white px-3 text-sm outline-none focus:border-primary">
              <option value="">New branch</option>
              {reusable.map(b => <option key={b.id} value={b.id}>{b.branch_name}{b.location ? ` — ${b.location}` : ''}</option>)}
            </select>
            <p className={`text-xs ${muted}`}>Pick a branch this lender already has (for another product), or add a new one.</p>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <TextField id="branch-name" label="Branch name *" value={name} maxLength={255} placeholder="e.g. Jaipur Main" onChange={e => setName(e.target.value)} error={err(problems.name)} />
          <TextField id="branch-location" label="Branch location *" value={location} maxLength={255} placeholder="e.g. Mansarovar, Jaipur, Rajasthan" onChange={e => setLocation(e.target.value)} error={err(problems.location)} />
        </div>

        {def.hasSubproducts ? (
          <div className="space-y-2.5">
            <FieldLabel>Select subproducts *</FieldLabel>
            <div className="flex flex-wrap gap-4">
              {SUBPRODUCT_ORDER.filter(s => def.subproducts[s]).map(s => (
                <Chip key={s} selected={subs.includes(s)} onClick={() => setSubs(v => toggle(v, s))}>{SUBPRODUCT_LABELS[s]}</Chip>
              ))}
            </div>
            {err(problems.subs) && <p className="text-xs text-destructive">{problems.subs}</p>}
          </div>
        ) : <Note>{def.label} has no subproducts.</Note>}

        {def.hasVehicleCategories && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-4">
              <FieldLabel>Vehicle categories *</FieldLabel>
              <button type="button" className="text-[13px] font-semibold text-primary hover:underline"
                onClick={() => setCategories(categories.length === VEHICLE_CATEGORIES.length ? [] : [...VEHICLE_CATEGORIES])}>
                {categories.length === VEHICLE_CATEGORIES.length ? 'Clear all' : 'Select all'}
              </button>
            </div>
            <div className="flex flex-wrap gap-3">
              {VEHICLE_CATEGORIES.map(c => <Chip key={c} selected={categories.includes(c)} onClick={() => setCategories(v => toggle(v, c))}>{c}</Chip>)}
            </div>
            {err(problems.categories) && <p className="text-xs text-destructive">{problems.categories}</p>}
          </div>
        )}

        <SectionTitle>Service coverage</SectionTitle>
        <p className={`-mt-3 text-[13px] ${muted}`}>Choose a geolimit, a serviceable map area, or both. At least one is required.</p>

        <div className="divide-y divide-border rounded-xl border border-border">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="space-y-1">
              <p className="text-[15px] font-semibold">Geolimit</p>
              <p className={`text-[13px] ${muted}`}>Distance from the branch location</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {geoOn && (
                <label className="inline-flex items-center gap-2">
                  <input value={km} onChange={e => setKm(e.target.value.replace(/[^\d]/g, '').slice(0, 4))} inputMode="numeric" aria-label="Geolimit in km"
                    className="h-9 w-20 rounded-lg border border-border px-2 text-center text-base font-semibold text-primary outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
                  <span className={`text-sm ${muted}`}>km</span>
                </label>
              )}
              <div className="inline-flex gap-2">
                <Chip selected={geoOn} onClick={() => setGeoOn(true)}>Yes</Chip>
                <Chip selected={!geoOn} onClick={() => setGeoOn(false)}>No</Chip>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="space-y-1">
              <p className="text-[15px] font-semibold">Serviceable area{kmValue === 0 ? ' *' : ''}</p>
              {areaLoading ? <p className={`text-[13px] ${muted}`}>Loading…</p>
                : hasArea ? <p className="text-[13px] text-emerald-700">{includeSummary(area)}</p>
                  : kmValue === 0 ? <p className="text-[13px] text-destructive">No area selected</p>
                    : <p className={`text-[13px] ${muted}`}>Optional when a geolimit is set</p>}
            </div>
            {kmValue === 0 && !hasArea
              ? <PrimaryButton onClick={() => setEditingArea(true)} disabled={areaLoading}>Select on map</PrimaryButton>
              : <SecondaryButton onClick={() => setEditingArea(true)} disabled={areaLoading}>{hasArea ? 'Edit map area' : 'Select on map'}</SecondaryButton>}
          </div>
        </div>

        {hasArea && kmValue === 0 && <Note>Map area selected. A km limit is not required for this branch.</Note>}
        {!problems.coverage && (
          <div className="flex flex-wrap items-center gap-4">
            <span className={`text-[13px] font-semibold ${muted}`}>Coverage summary</span>
            <Tag>{coverageSummary(kmValue, hasArea, name.trim() || 'the branch')}</Tag>
          </div>
        )}
        {def.hasVehicleCategories && subs.length > 0 && categories.length > 0 && (
          <Note>Selected: {subs.map(s => SUBPRODUCT_LABELS[s]).join(', ')} · {categories.length} vehicle categor{categories.length === 1 ? 'y' : 'ies'}{kmValue ? ` · ${kmValue} km radius` : ''}</Note>
        )}

        <BranchContacts value={contacts} onChange={setContacts} showErrors={showErrors} />

        {problems.coverage && <Note tone="error">{problems.coverage}</Note>}
        <div className="flex justify-end gap-4 border-t border-border pt-5">
          <SecondaryButton onClick={onDone} disabled={saving}>Cancel</SecondaryButton>
          <PrimaryButton onClick={save} busy={saving} disabled={Boolean(problems.coverage) || areaLoading}>Save branch</PrimaryButton>
        </div>
      </Panel>
    </LenderPage>
  );
}
