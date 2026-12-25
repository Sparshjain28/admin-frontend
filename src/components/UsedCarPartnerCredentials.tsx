import { useEffect, useState } from 'react';
import { Check, ChevronsUpDown, Copy, Key, Loader2, MoreHorizontal } from 'lucide-react';
import { api } from '@/lib/api';
import { toast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import UsedCarPartnerApiDocumentation from './UsedCarPartnerApiDocumentation';

const endpoint = '/admin/used-car-partners';

const PARTNER_SCOPES = [
  { id: 'used_car:auth:read', label: 'Auth check', hint: 'GET /auth/check' },
  { id: 'used_car:lead:write', label: 'Leads write', hint: 'Create & update lead' },
  { id: 'used_car:lead:read', label: 'Leads read', hint: 'Review / resume page' },
  { id: 'used_car:bureau', label: 'Bureau & OTP', hint: 'CIBIL score & OTP' },
  { id: 'used_car:vehicle', label: 'Vehicle RC/IDV', hint: 'RC & IDV lookup' },
  { id: 'used_car:offers', label: 'Offers', hint: 'Bank offers & select' },
  { id: 'used_car:document:write', label: 'Documents write', hint: 'Upload KYC / RC' },
  { id: 'used_car:document:read', label: 'Documents read', hint: 'Scan status only' },
  { id: 'used_car:submit', label: 'Loan submit', hint: 'Convert lead to loan' },
  { id: 'used_car:loan:read', label: 'Loan status', hint: 'Track loan (planned)' },
] as const;

const DEFAULT_SELECTED_SCOPES = [
  'used_car:auth:read',
  'used_car:lead:write',
  'used_car:bureau',
  'used_car:vehicle',
  'used_car:offers',
  'used_car:document:write',
  'used_car:submit',
];
interface PartnerKey {
  partner_id: string;
  partner_name: string;
  disabled_at: string | null;
  assigned_user_id: number | null;
  assigned_user_name?: string | null;
  assigned_user_code?: string | null;
  assigned_user_active: boolean;
  id: number | null;
  name: string | null;
  key_prefix: string | null;
  scopes: string[] | null;
  expires_at: string | null;
  revoked_at: string | null;
}

interface AssignableUser {
  id: number;
  full_name: string | null;
  user_id: string | null;
  role: string;
}

interface NewKey {
  secret: string;
  owner: string;
  replacement: boolean;
  partnerId: string;
  keyId: number;
}

function showError(error: unknown) {
  toast({ title: 'Partner API request failed', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
}

function userLabel(user: AssignableUser) {
  return `${user.full_name || user.user_id || 'User'}${user.user_id ? ` (${user.user_id})` : ''} · ${user.role}`;
}

function CrmUserSelect({ id, value, onChange, disabled }: {
  id: string;
  value: AssignableUser | null;
  onChange: (user: AssignableUser) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<AssignableUser[]>([]);
  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    async function load() {
      try {
        const result = await api.get(`${endpoint}/assignable-users?search=${encodeURIComponent(search)}&offset=${offset}`);
        if (cancelled) return;
        setUsers(previous => offset ? [...previous, ...result.users] : result.users);
        setNextOffset(result.nextOffset);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    const timer = window.setTimeout(() => void load(), search && !offset ? 200 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [open, search, offset]);

  return <Popover open={open} onOpenChange={nextOpen => {
    setOpen(nextOpen);
    if (nextOpen) { setSearch(''); setOffset(0); setUsers([]); setNextOffset(null); setLoading(true); }
  }}>
    <PopoverTrigger asChild>
      <Button id={id} variant="outline" role="combobox" aria-expanded={open} disabled={disabled} className="w-full justify-between font-normal">
        <span className="truncate">{value ? userLabel(value) : 'Select active CRM user'}</span><ChevronsUpDown size={16} className="ml-2 shrink-0 opacity-50" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
      <Command shouldFilter={false}>
        <CommandInput placeholder="Search name, user code or role" maxLength={120} value={search} onValueChange={nextSearch => {
          setSearch(nextSearch); setOffset(0); setUsers([]); setNextOffset(null); setLoading(true);
        }} />
        <CommandList>
          {loading && <p className="p-3 text-sm text-muted-foreground">Loading users…</p>}
          {error && <p role="alert" className="p-3 text-sm text-destructive">Unable to load users. Close and reopen to retry.</p>}
          {!loading && !error && users.length === 0 && <p className="p-3 text-sm text-muted-foreground">No matching active CRM users.</p>}
          {users.map(user => <CommandItem key={user.id} value={String(user.id)} onSelect={() => { onChange(user); setOpen(false); }}>
            <Check size={16} className={`mr-2 shrink-0 ${value?.id === user.id ? 'opacity-100' : 'opacity-0'}`} />{userLabel(user)}
          </CommandItem>)}
        </CommandList>
        {nextOffset !== null && <Button variant="ghost" size="sm" className="w-full" disabled={loading || error} onClick={() => setOffset(nextOffset)}>Load more users</Button>}
      </Command>
    </PopoverContent>
  </Popover>;
}

function ownerLabel(row: PartnerKey) {
  return row.assigned_user_name || row.assigned_user_code || (row.assigned_user_id ? `User ${row.assigned_user_id}` : 'Unassigned');
}

function keyStatus(row: PartnerKey) {
  if (row.revoked_at) return 'Revoked';
  if (row.disabled_at) return 'Disabled';
  if (!row.id) return 'No key';
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return 'Expired';
  if (row.scopes?.includes('used_car:lead:write') && !row.assigned_user_active) return 'Owner unavailable';
  return 'Active';
}

export default function UsedCarPartnerCredentials() {
  const [environment, setEnvironment] = useState('');
  const [createOwner, setCreateOwner] = useState<AssignableUser | null>(null);
  const [partnerName, setPartnerName] = useState('');
  const [ttlDays, setTtlDays] = useState('90');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(DEFAULT_SELECTED_SCOPES);
  const [keys, setKeys] = useState<PartnerKey[]>([]);
  const [newKey, setNewKey] = useState<NewKey | null>(null);
  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [changeOwnerRow, setChangeOwnerRow] = useState<PartnerKey | null>(null);
  const [nextOwner, setNextOwner] = useState<AssignableUser | null>(null);

  async function loadKeys(pageOffset = 0) {
    setLoading(true);
    setLoadError('');
    try {
      const result = await api.get(`${endpoint}/keys?offset=${pageOffset}`);
      setEnvironment(result.environment);
      setKeys(result.keys);
      setOffset(pageOffset);
      setNextOffset(result.nextOffset);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load API keys.');
    } finally { setLoading(false); }
  }

  useEffect(() => { void loadKeys(); }, []);

  async function mutate(action: () => Promise<void>, pageOffset = offset) {
    setBusy(true);
    try {
      await action();
      await loadKeys(pageOffset);
    } catch (error) { showError(error); }
    finally { setBusy(false); }
  }

  function toggleScope(scope: string) {
    setSelectedScopes(prev =>
      prev.includes(scope) ? prev.filter(item => item !== scope) : [...prev, scope]
    );
  }

  async function generateKey() {
    if (!createOwner || selectedScopes.length === 0) return;
    const orderedScopes = PARTNER_SCOPES.map(s => s.id).filter(id => selectedScopes.includes(id));
    await mutate(async () => {
      setNewKey(null);
      const result = await api.post(`${endpoint}/generate-key`, {
        assigned_user_id: createOwner.id,
        ...(partnerName.trim() ? { name: partnerName.trim() } : {}),
        scopes: orderedScopes,
        ttlDays: Number(ttlDays),
      });
      setNewKey({ secret: result.apiKey, owner: result.partner.assigned_user_name || userLabel(createOwner), replacement: false,
        partnerId: result.partner.id, keyId: result.key.id });
      setCreateOwner(null);
      setPartnerName('');
      setTtlDays('90');
      setSelectedScopes(DEFAULT_SELECTED_SCOPES);
    }, 0);
  }

  async function rotateKey(row: PartnerKey) {
    const hasLeadWrite = Boolean(row.scopes?.includes('used_car:lead:write'));
    const enableBureau = hasLeadWrite && !row.scopes?.includes('used_car:bureau');
    const enableVehicle = hasLeadWrite && !row.scopes?.includes('used_car:vehicle');
    const enableOffers = hasLeadWrite && !row.scopes?.includes('used_car:offers');
    const enableDocuments = hasLeadWrite && !row.scopes?.includes('used_car:document:write');
    const enableSubmit = hasLeadWrite && !row.scopes?.includes('used_car:submit');
    const additions = [
      enableBureau ? 'OTP verification' : null,
      enableVehicle ? 'RC/IDV lookup' : null,
      enableOffers ? 'bank offers' : null,
      enableDocuments ? 'document upload' : null,
      enableSubmit ? 'loan submit' : null,
    ].filter(Boolean);
    const message = additions.length
      ? `Generate a replacement key with ${additions.join(' and ')} permission?`
      : 'Generate a replacement key?';
    if (!row.id || !window.confirm(`${message} Update the website with the new key, then revoke the old one.`)) return;
    const payload = {
      ...(enableBureau ? { enableBureau: true } : {}),
      ...(enableVehicle ? { enableVehicle: true } : {}),
      ...(enableOffers ? { enableOffers: true } : {}),
      ...(enableDocuments ? { enableDocuments: true } : {}),
      ...(enableSubmit ? { enableSubmit: true } : {}),
    };
    await mutate(async () => {
      setNewKey(null);
      const result = await api.post(`${endpoint}/${row.partner_id}/keys/${row.id}/rotate`, payload);
      setNewKey({ secret: result.apiKey, owner: ownerLabel(row), replacement: true, partnerId: row.partner_id, keyId: result.key.id });
    }, 0);
  }

  async function issueFirstKey(row: PartnerKey) {
    await mutate(async () => {
      setNewKey(null);
      const result = await api.post(`${endpoint}/${row.partner_id}/keys`, {});
      setNewKey({ secret: result.apiKey, owner: ownerLabel(row), replacement: false, partnerId: row.partner_id, keyId: result.key.id });
    }, 0);
  }

  async function revokeKey(row: PartnerKey) {
    if (!row.id || !window.confirm(`Revoke ${row.key_prefix}…? This key will stop working immediately.`)) return;
    await mutate(async () => {
      await api.delete(`${endpoint}/${row.partner_id}/keys/${row.id}`);
      setNewKey(previous => previous?.keyId === row.id ? null : previous);
      toast({ title: 'API key revoked' });
    });
  }

  async function deleteKey(row: PartnerKey) {
    if (!row.id || !window.confirm(`Permanently delete ${row.key_prefix}…? This removes it from the list. Audit logs are retained.`)) return;
    await mutate(async () => {
      await api.delete(`${endpoint}/${row.partner_id}/keys/${row.id}/permanent`);
      setNewKey(previous => previous?.keyId === row.id ? null : previous);
      toast({ title: 'API key deleted' });
    });
  }

  async function disablePartner(row: PartnerKey) {
    if (!window.confirm(`Disable ${row.partner_name}? All of its API keys will stop working.`)) return;
    await mutate(async () => {
      await api.post(`${endpoint}/${row.partner_id}/disable`, {});
      setNewKey(previous => previous?.partnerId === row.partner_id ? null : previous);
      toast({ title: 'Website keys disabled' });
    });
  }

  async function updateAssignment() {
    if (!changeOwnerRow || !nextOwner) return;
    await mutate(async () => {
      await api.patch(`${endpoint}/${changeOwnerRow.partner_id}/assignment`, { assigned_user_id: nextOwner.id });
      setNewKey(previous => previous?.partnerId === changeOwnerRow.partner_id ? null : previous);
      setChangeOwnerRow(null);
      setNextOwner(null);
      toast({ title: 'Lead assignment updated', description: 'Future leads will use the selected CRM user.' });
    });
  }

  async function copyKey() {
    if (!newKey) return;
    try {
      await navigator.clipboard.writeText(newKey.secret);
      toast({ title: 'API key copied' });
    } catch { toast({ title: 'Unable to copy key', description: 'Select the key and copy it manually.', variant: 'destructive' }); }
  }

  const locked = busy || loading;
  const ttlValid = Number.isInteger(Number(ttlDays)) && Number(ttlDays) >= 1 && Number(ttlDays) <= 365;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Key size={18} /> Used Car Partner API V2 {environment && <Badge variant="outline">{environment}</Badge>}</CardTitle>
          <CardDescription>Generate an API key for a CRM user. Leads created through the key are assigned to that user.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {loadError && <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-sm text-destructive">{loadError}</p>
            <Button variant="outline" disabled={locked} onClick={() => void loadKeys(offset)}>Retry</Button>
          </div>}
          {environment && <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_120px_auto] xl:items-end">
              <div className="space-y-1.5">
                <label htmlFor="ucl-create-owner" className="text-sm font-medium">Select user</label>
                <CrmUserSelect id="ucl-create-owner" value={createOwner} onChange={setCreateOwner} disabled={locked} />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ucl-partner-name" className="text-sm font-medium">Website name <span className="font-normal text-muted-foreground">(optional)</span></label>
                <Input id="ucl-partner-name" maxLength={120} value={partnerName} disabled={locked} onChange={e => setPartnerName(e.target.value)} placeholder="e.g. Finonest Website" />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ucl-generation-ttl" className="text-sm font-medium">Expiry (days)</label>
                <Input id="ucl-generation-ttl" type="number" min={1} max={365} value={ttlDays} disabled={locked} onChange={e => setTtlDays(e.target.value)} />
              </div>
              <Button className="self-end" disabled={locked || !createOwner || !ttlValid || selectedScopes.length === 0} onClick={() => void generateKey()}>
                <Key size={16} className="mr-2" /> Generate API key
              </Button>
            </div>
            <div className="rounded-md border bg-muted/20 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">API permissions <span className="font-normal text-muted-foreground">({selectedScopes.length} selected)</span></p>
                  <p className="text-xs text-muted-foreground">Choose only the endpoints this API key should be allowed to call.</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button type="button" variant="ghost" size="sm" disabled={locked} onClick={() => setSelectedScopes(DEFAULT_SELECTED_SCOPES)}>Defaults</Button>
                  <Button type="button" variant="ghost" size="sm" disabled={locked} onClick={() => setSelectedScopes(PARTNER_SCOPES.map(s => s.id))}>Select all</Button>
                  <Button type="button" variant="ghost" size="sm" disabled={locked} onClick={() => setSelectedScopes([])}>Clear</Button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {PARTNER_SCOPES.map(scope => {
                  const checked = selectedScopes.includes(scope.id);
                  return (
                    <label
                      key={scope.id}
                      className={`flex items-start gap-2 rounded-md border p-2 text-xs cursor-pointer transition-colors ${checked ? 'border-primary/40 bg-background' : 'border-border/60 bg-transparent opacity-75'}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-primary"
                        checked={checked}
                        disabled={locked}
                        onChange={() => toggleScope(scope.id)}
                      />
                      <span className="min-w-0">
                        <span className="block font-medium leading-tight">{scope.label}</span>
                        <span className="block truncate text-[11px] text-muted-foreground" title={scope.id}>{scope.hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {selectedScopes.length === 0 && (
                <p role="alert" className="text-xs text-destructive">Select at least one permission to generate an API key.</p>
              )}
            </div>
            {newKey && <div className="rounded-md border border-emerald-500/40 bg-emerald-500/5 p-3 space-y-2">
              <p className="text-sm font-medium">New API key for {newKey.owner}</p>
              <code className="block break-all text-xs select-all">{newKey.secret}</code>
              <p className="text-xs text-muted-foreground">Copy the key to your website backend. It is displayed only once.{newKey.replacement && ' After updating the website, revoke the old key.'}</p>
              <div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => void copyKey()}><Copy size={14} className="mr-2" /> Copy key</Button><Button variant="ghost" size="sm" onClick={() => setNewKey(null)}>Dismiss</Button></div>
            </div>}
            <div className="space-y-2 border-t pt-4">
              <h3 className="text-sm font-medium">Issued API keys</h3>
              <div className="rounded-md border">
                <Table className="min-w-[720px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead><TableHead>API key / website</TableHead><TableHead>Expiry</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {keys.map(row => {
                      const status = keyStatus(row);
                      const ownerAvailable = row.assigned_user_active || (row.id !== null && !row.scopes?.includes('used_car:lead:write'));
                      return <TableRow key={row.id ?? row.partner_id}>
                        <TableCell>
                          <p className="font-medium">{ownerLabel(row)}</p>
                          {row.assigned_user_name && row.assigned_user_code && <p className="text-xs text-muted-foreground">{row.assigned_user_code}</p>}
                        </TableCell>
                        <TableCell className="max-w-[240px]">
                          <code className="text-xs">{row.key_prefix ? `${row.key_prefix}…` : '—'}</code>
                          <p className="truncate text-xs text-muted-foreground" title={row.partner_name}>{row.partner_name}</p>
                          {row.name && row.name !== row.partner_name && <p className="truncate text-xs text-muted-foreground">{row.name}</p>}
                          {row.scopes && row.scopes.length > 0 && (
                            <p className="truncate text-[11px] text-muted-foreground" title={row.scopes.join(', ')}>
                              {row.scopes.map(s => s.replace('used_car:', '')).join(' · ')}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">{row.expires_at ? new Date(row.expires_at).toLocaleDateString() : '—'}</TableCell>
                        <TableCell><Badge variant={status === 'Active' ? 'default' : status === 'Owner unavailable' ? 'destructive' : 'secondary'} className="whitespace-nowrap">{status}</Badge></TableCell>
                        <TableCell>
                          <div className="flex justify-end gap-1.5 whitespace-nowrap">
                            {row.id === null ? (
                              <Button size="sm" variant="outline" disabled={locked || !!row.disabled_at || !ownerAvailable} onClick={() => void issueFirstKey(row)}>Generate</Button>
                            ) : <>
                              <Button size="sm" variant="outline" disabled={locked || !!row.disabled_at || !!row.revoked_at || !ownerAvailable} onClick={() => void rotateKey(row)}>Rotate</Button>
                              {(row.revoked_at || status === 'Expired') ? (
                                <Button size="sm" variant="destructive" disabled={locked} onClick={() => void deleteKey(row)}>Delete</Button>
                              ) : (
                                <Button size="sm" variant="outline" disabled={locked} onClick={() => void revokeKey(row)}>Revoke</Button>
                              )}
                            </>}
                            {!row.disabled_at && <DropdownMenu>
                              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" disabled={locked} aria-label={`More actions for ${ownerLabel(row)}`}><MoreHorizontal size={18} /></Button></DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onSelect={() => { setChangeOwnerRow(row); setNextOwner(null); }}>Change lead owner</DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => void disablePartner(row)}>Disable website keys</DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>}
                          </div>
                        </TableCell>
                      </TableRow>;
                    })}
                    {!loading && !loadError && keys.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No API keys issued yet.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </div>
              {(offset > 0 || nextOffset !== null) && <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">{offset + 1}–{offset + keys.length}</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={locked || offset === 0} onClick={() => void loadKeys(Math.max(0, offset - 100))}>Previous</Button>
                  <Button size="sm" variant="outline" disabled={locked || nextOffset === null} onClick={() => { if (nextOffset !== null) void loadKeys(nextOffset); }}>Next</Button>
                </div>
              </div>}
            </div>
          </>}
          {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 size={16} className="animate-spin" /> Loading API keys…</p>}
        </CardContent>
      </Card>
      <Dialog open={!!changeOwnerRow} onOpenChange={open => { if (!open && !busy) setChangeOwnerRow(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change lead owner</DialogTitle>
            <DialogDescription>All API keys for this website will assign future leads to the new user. Existing leads retain their assignment.</DialogDescription>
          </DialogHeader>
          <CrmUserSelect id="ucl-change-owner" value={nextOwner} onChange={setNextOwner} disabled={locked} />
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setChangeOwnerRow(null)}>Cancel</Button>
            <Button disabled={locked || !nextOwner || nextOwner.id === changeOwnerRow?.assigned_user_id} onClick={() => void updateAssignment()}>Save assignment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <UsedCarPartnerApiDocumentation />
    </div>
  );
}
